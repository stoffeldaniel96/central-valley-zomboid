// Bounded exclusive commitments for detailed agents. Reservations are
// scheduler state, not evidence of activity or a second location authority.
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const tick=x=>typeof x==="bigint"&&x>=0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
class ActivityCommitments{
 #world;#windows=new Map();#active=new Map();#channels=new Map();
 constructor(world){this.#world=world}
 // Only explicitly configured detailed people; one repeating protected
 // window per owner/actor. Overlapping windows are not an allocation.
 protect({actor,owner,first,every,duration,until}){
  if(!tick(actor)||!token(owner)||!tick(first)||!tick(every)||!tick(duration)||!tick(until)||duration===0n||every<duration||until<first+duration)throw Error("Invalid protected activity window");
  const rows=this.#windows.get(actor)??[];
  if(rows.some(x=>x.owner===owner)||rows.length>=64)throw Error("Duplicate or excessive protected windows");
  rows.push({actor,owner,first,every,duration,until});rows.sort((a,b)=>cmp(a.owner,b.owner));this.#windows.set(actor,rows);
 }
 #overlap(w,start,end){
  if(end<=w.first||start>=w.until)return false;
  const i=start<=w.first?0n:(start-w.first)/w.every;
  const a=w.first+i*w.every,b=a+w.every;
  return (a+w.duration<=w.until&&a<end&&a+w.duration>start)||(b+w.duration<=w.until&&b<end&&b+w.duration>start);
 }
 boundTo(world){return this.#world===world}
 owner(actor){return this.#active.get(actor)?.owner??(this.#channels.has(actor)?"shared:channel-commitments":null)}
 canAcquire(actor,owner,duration){
  if(!tick(actor)||!token(owner)||!tick(duration)||!duration)throw Error("Invalid activity commitment");
  const time=this.#world.time,active=this.#active.get(actor);
  if(this.#channels.has(actor))return false;
  if(active)return active.owner===owner;
  return !(this.#windows.get(actor)??[]).some(w=>w.owner!==owner&&this.#overlap(w,time,time+duration));
 }
 acquire(actor,owner,duration){
  if(!this.canAcquire(actor,owner,duration))return false;
  if(!this.#active.has(actor))this.#active.set(actor,{actor,owner,startedAt:this.#world.time,expectedUntil:this.#world.time+duration});
  return true;
 }
 release(actor,owner){if(this.#active.get(actor)?.owner!==owner)return false;this.#active.delete(actor);return true}
 // Independent exclusive channels for opt-in detailed actions. Legacy
 // whole-person commitments exclude every channel, and vice versa.
 canAcquireChannels(actor,owner,duration,channels){
  if(!tick(actor)||!token(owner)||!tick(duration)||!duration||!Array.isArray(channels)||!channels.length||channels.length>32||channels.some(c=>!token(c))||new Set(channels).size!==channels.length)throw Error("Invalid channel commitment");
  const time=this.#world.time,rows=this.#channels.get(actor);
  if(this.#active.has(actor)||rows?.has(owner)||(rows?.size??0)>=32)return false;
  if((this.#windows.get(actor)??[]).some(w=>w.owner!==owner&&this.#overlap(w,time,time+duration)))return false;
  return !(rows&&[...rows.values()].some(r=>r.channels.some(c=>channels.includes(c))));
 }
 acquireChannels(actor,owner,duration,channels){
  if(!this.canAcquireChannels(actor,owner,duration,channels))return false;
  this.#world.locate(actor);
  const rows=this.#channels.get(actor)??new Map();
  rows.set(owner,{actor,owner,startedAt:this.#world.time,expectedUntil:this.#world.time+duration,channels:[...channels].sort(cmp)});
  this.#channels.set(actor,rows);return true;
 }
 channelCommitment(actor,owner){const row=this.#channels.get(actor)?.get(owner);return row?structuredClone(row):null}
 releaseChannels(actor,owner){
  const rows=this.#channels.get(actor);if(!rows?.delete(owner))return false;
  if(!rows.size)this.#channels.delete(actor);return true;
 }
 checkpoint(){
  return {version:1,windows:[...this.#windows.values()].flat().sort((a,b)=>cmp(a.actor,b.actor)||cmp(a.owner,b.owner)),active:[...this.#active.values()].sort((a,b)=>cmp(a.actor,b.actor)),...(this.#channels.size?{channels:[...this.#channels.values()].flatMap(m=>[...m.values()]).sort((a,b)=>cmp(a.actor,b.actor)||cmp(a.owner,b.owner)).map(x=>structuredClone(x))}:{})};
 }
 restore(s){
  if(!s||s.version!==1||!Array.isArray(s.active)||!same(s.windows,this.checkpoint().windows)||this.#active.size||this.#channels.size)throw Error("Incompatible activity commitment checkpoint");
  const staged=new Map();
  for(const x of s.active){if(!tick(x.actor)||!token(x.owner)||!tick(x.startedAt)||!tick(x.expectedUntil)||x.startedAt>this.#world.time||x.expectedUntil<=x.startedAt||staged.has(x.actor))throw Error("Invalid active commitment checkpoint");this.#world.locate(x.actor);staged.set(x.actor,{actor:x.actor,owner:x.owner,startedAt:x.startedAt,expectedUntil:x.expectedUntil})}
  const channels=new Map();
  if(s.channels!==undefined&&!Array.isArray(s.channels))throw Error("Invalid channel commitment checkpoint");
  for(const x of s.channels??[]){
   if(!tick(x.actor)||!token(x.owner)||!tick(x.startedAt)||!tick(x.expectedUntil)||x.startedAt>this.#world.time||x.expectedUntil<=x.startedAt||staged.has(x.actor)||!Array.isArray(x.channels)||!x.channels.length||x.channels.length>32||new Set(x.channels).size!==x.channels.length||x.channels.some(c=>!token(c)))throw Error("Invalid channel commitment checkpoint");
   this.#world.locate(x.actor);const rows=channels.get(x.actor)??new Map();
   if(rows.size>=32||rows.has(x.owner)||[...rows.values()].some(r=>r.channels.some(c=>x.channels.includes(c))))throw Error("Conflicting channel commitment checkpoint");
   rows.set(x.owner,{actor:x.actor,owner:x.owner,startedAt:x.startedAt,expectedUntil:x.expectedUntil,channels:[...x.channels].sort(cmp)});channels.set(x.actor,rows);
  }
  this.#active=staged;this.#channels=channels;
 }
}
function installActivityCommitments(scheduler,{rule="activity.commitments"}={}){
 const c=new ActivityCommitments(scheduler.world);
 scheduler.register({id:rule,execute:()=>{throw Error("Commitment state rule has no activations")},saveState:()=>c.checkpoint(),loadState:s=>c.restore(s)});
 return c;
}
export {ActivityCommitments,installActivityCommitments};
