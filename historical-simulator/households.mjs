// H6I-A: immutable census-derived baseline plus sparse causal membership changes.
// A household ordinal is an identity namespace, not a dwelling or a current
// address. Baseline controls are reference facts; membership is synthetic.
import {homeGroup} from "./local-activity.mjs";
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const max=(a,b)=>a>b?a:b,min=(a,b)=>a<b?a:b;
function intersect(a,b){const out=[];let i=0,j=0;while(i<a.length&&j<b.length){const x=a[i],y=b[j],start=max(x.start,y.start),end=min(x.end,y.end);if(start<end)out.push({start,end});if(x.end<=y.end)i++;else j++}return out}
function slice(rs,start,end){let offset=0n;const result=[];for(const r of rs){const next=offset+r.end-r.start,a=max(start,offset),b=min(end,next);if(a<b)result.push({start:r.start+a-offset,end:r.start+b-offset});if(next>=end)break;offset=next}return result}
function rank(rs,id){let n=0n;for(const r of rs){if(id>=r.start&&id<r.end)return n+id-r.start;n+=r.end-r.start}return null}
const cut=(n,groups,index)=>index*(n/groups)+min(index,n%groups);
function bucket(n,groups,rank){const base=n/groups,extra=n%groups,limit=extra*(base+1n);return rank<limit?rank/(base+1n):extra+(rank-limit)/base}
const mechanism="household.membership.v1", eligible=["susceptible","resistant","incubating"];
const refEqual=(a,b)=>a===null||b===null?a===b:a.home===b.home&&a.index===b.index;
const key=r=>JSON.stringify([r.home,String(r.index)]);
const single=(rs,id)=>Array.isArray(rs)&&rs.length===1&&rs[0].start===id&&rs[0].end===id+1n;
class HouseholdIndex{
 #world;#referenceDate;#homes=new Map();#cursor=0;#changes=new Map();#deltas=new Map();#founded=new Map();
 constructor(world,data){
  this.#world=world;this.#referenceDate=data.referenceDate??null;
  for(const c of data.localActivity??[])if(c.version===2)for(const id of c.homes){
   const d=data.regions.find(r=>r.id===id).demographics,members=world.groupMembers(homeGroup(c,id)),adults=intersect(members,world.groupMembers("geography.adults")),minors=intersect(members,world.groupMembers("geography.minors")),a=size(adults),m=size(minors),gq=d.groupQuarters,h=d.occupiedHousing;
   if(a+m!==size(members)||gq>a+m||h>a+m-gq||!h)throw Error("Invalid household controls");
   const ga=min(gq,a>h?a-h:0n),gm=gq-ga;if(gm>m)throw Error("Insufficient household adults or group quarters");
   const na=a-ga,nm=m-gm;if(na<h)throw Error("Household pilot needs one adult per household");
   this.#homes.set(id,{id,city:c.city,source:c.source,h,ga,gm,na,nm,adults,minors});
  }
 }
 boundTo(world){return this.#world===world}
 get referenceDate(){return this.#referenceDate}
 baselineMembership(id){const b=this.#base(id);if(!b)return null;return {...b,kind:b.groupQuarters?"group-quarters":"household"}}
 baselineMembers(home,index){
  const h=this.#homes.get(home);if(!h||typeof index!=="bigint"||index<0n||index>=h.h)throw Error("Unknown baseline household");
  const ranges=this.#members(h,index);if(size(ranges)>100n)throw Error("Household detail exceeds bound");
  const members=[];for(const r of ranges)for(let id=r.start;id<r.end;id++)members.push({ordinal:id,age:this.#base(id).age});
  return members;
 }
 baselineAssetLayout(home){const h=this.#homes.get(home);if(!h)throw Error("Unknown household asset home");return {home,households:h.h,adults:slice(h.adults,h.ga,h.ga+h.na),minors:slice(h.minors,h.gm,h.gm+h.nm)}}
 controls(home){const h=this.#homes.get(home);return h?{households:h.h,householdPopulation:h.na+h.nm,groupQuarters:h.ga+h.gm,source:h.source}:null}
 #valid(ref){const h=ref&&this.#homes.get(ref.home);if(!h||typeof ref.index!=="bigint"||ref.index<0n||ref.index>=h.h&&!this.#founded.has(key(ref)))throw Error("Unknown household");return {home:ref.home,index:ref.index}}
 #members(h,index){if(index>=h.h)return [];return [...slice(h.adults,h.ga+cut(h.na,h.h,index),h.ga+cut(h.na,h.h,index+1n)),...slice(h.minors,h.gm+cut(h.nm,h.h,index),h.gm+cut(h.nm,h.h,index+1n))].sort((a,b)=>a.start<b.start?-1:1)}
 #base(id){
  for(const h of this.#homes.values()){
   const a=rank(h.adults,id),m=a===null?rank(h.minors,id):null;if(a===null&&m===null)continue;
   const age=a!==null?"adult":"minor";
   if(a!==null&&a<h.ga||m!==null&&m<h.gm)return {home:h.id,age,groupQuarters:true};
   return {home:h.id,age,index:a!==null?bucket(h.na,h.h,a-h.ga):bucket(h.nm,h.h,m-h.gm)};
  }return null;
 }
 #current(id){const base=this.#base(id);if(!base||base.groupQuarters)return null;return this.#changes.has(id)?this.#changes.get(id).to:{home:base.home,index:base.index}}
 #delta(ref){return this.#deltas.get(key(ref))}
 #count(ref){const h=this.#homes.get(ref.home),d=this.#delta(ref);return size(this.#members(h,ref.index))+BigInt(d?.added.size??0)-BigInt(d?.removed.size??0)}
 #proof(e){
  const p=e.evidence,actor=p?.actor,base=typeof actor==="bigint"?this.#base(actor):null;
  if(!base||base.groupQuarters||base.age!=="adult"||p.version!==1||!["leave","join","found"].includes(p.action))throw Error("Invalid household membership evidence");
  const from=p.from===null?null:this.#valid(p.from),to=p.action==="found"?this.#foundationRef(base,e.id):p.to===null?null:this.#valid(p.to);
  if(p.action==="found"&&(!refEqual(p.to,to)||this.#founded.has(key(to))))throw Error("Invalid household foundation identity");
  if(!refEqual(from,this.#current(actor))||refEqual(from,to)||p.action==="leave"&&(from===null||to!==null)||p.action==="join"&&(to===null||this.#count(to)>=100n))throw Error("Invalid household membership replay");
  if(p.action==="leave"||p.action==="found"){
   if(e.kind!=="activity"||e.assessment||e.template!=="human"||!eligible.includes(e.state)||p.sponsor!==null||!single(e.ranges,actor))throw Error("Invalid household departure participants");
  }else{
   const sponsor=p.sponsor,b=this.#base(sponsor),roles=e.participants??[];
   if(typeof sponsor!=="bigint"||sponsor===actor||b?.age!=="adult"||!refEqual(this.#current(sponsor),to)||e.kind!=="interaction"||!e.observation||roles.length!==2||!roles.every(r=>r.template==="human"&&eligible.includes(r.state))||!single(roles.find(r=>r.id==="member")?.ranges,actor)||!single(roles.find(r=>r.id==="sponsor")?.ranges,sponsor))throw Error("Invalid household admission participants");
  }
  const links=this.#links(actor,from,to,p.sponsor);
  if(links.some(id=>!(e.causes??[]).includes(id)))throw Error("Missing household causal predecessor");
  return {actor,base,from,to};
 }
 #foundationRef(base,event){return {home:base.home,index:this.#homes.get(base.home).h+BigInt(event)}}
 #links(actor,from,to,sponsor){
  return [...new Set([this.#changes.get(actor)?.event,from&&this.#delta(from)?.event,to&&this.#delta(to)?.event,sponsor!==null?this.#changes.get(sponsor)?.event:null].filter(Number.isSafeInteger))].sort((a,b)=>a-b);
 }
 #apply(e){
  const {actor,base,from,to}=this.#proof(e),origin={home:base.home,index:base.index};
  if(e.evidence.action==="found")this.#founded.set(key(to),{...to,event:e.id});
  for(const ref of [from,to])if(ref){
   const k=key(ref),d=this.#deltas.get(k)??{added:new Set(),removed:new Set(),event:null};
   if(refEqual(ref,origin)){if(refEqual(ref,to))d.removed.delete(actor);else d.removed.add(actor)}
   else {if(refEqual(ref,to))d.added.add(actor);else d.added.delete(actor)}
   d.event=e.id;this.#deltas.set(k,d);
  }
  this.#changes.set(actor,{to,event:e.id});
 }
 #sync(){const result=this.#world.mechanismEvents(this.#cursor,[mechanism]);for(const e of result.events){this.#apply(e);this.#cursor=e.id}this.#cursor=result.next}
 stats(){this.#sync();return {changedIdentities:this.#changes.size,touchedHouseholds:this.#deltas.size}}
 locate(id){
  const b=this.#base(id);if(!b)return null;
  if(b.groupQuarters){const h=this.#homes.get(b.home);return {home:h.id,kind:"group-quarters",id:h.id+".gq",source:h.source,groupQuartersPopulation:h.ga+h.gm}}
  this.#sync();const ref=this.#current(id);
  if(ref===null)return {kind:"unattached",id:null,home:null,source:this.#homes.get(b.home).source,lastMembershipEvent:this.#changes.get(id).event};
  return this.household(ref.home,ref.index);
 }
 household(home,index){
  this.#sync();const ref=this.#valid({home,index}),h=this.#homes.get(home),ranges=this.#members(h,index),baselineCount=size(ranges);
  const d=this.#delta(ref),count=this.#count(ref);if(count>100n||baselineCount>100n)throw Error("Household detail exceeds bound");
  const ids=[];for(const r of ranges)for(let id=r.start;id<r.end;id++)if(!d?.removed.has(id))ids.push(id);
  ids.push(...(d?.added??[]));ids.sort((a,b)=>a<b?-1:a>b?1:0);
  const members=ids.map(id=>({...this.#world.locate(id),age:this.#base(id).age}));
  return {home,kind:"household",id:home+".hh."+index,index,identityOrigin:home,source:h.source,membershipSource:"synthetic baseline with explicit committed changes",dwelling:null,tenure:null,baselineCount,count,foundingEvent:this.#founded.get(key(ref))?.event??null,lastMembershipEvent:d?.event??null,atHome:members.filter(m=>m.region===home).length,members};
 }
 page(home,after=0n,limit=20){
  const h=this.#homes.get(home);if(!h||typeof after!=="bigint"||after<0n||after>h.h||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error("Invalid household page");
  const end=min(h.h,after+BigInt(limit)),households=[];
  for(let i=after;i<end;i++)households.push(this.household(home,i));
  return {home,...this.controls(home),households,next:end,complete:end===h.h};
 }
 // Founded household identities are sparse and listed separately from census controls.
 foundedPage(home,after=0n,limit=20){
  this.#sync();if(!this.#homes.has(home)||typeof after!=="bigint"||after<0n||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error("Invalid founded household page");
  const refs=[...this.#founded.values()].filter(r=>r.home===home&&r.index>after).slice(0,limit+1),households=refs.slice(0,limit).map(r=>this.household(home,r.index));return {home,households,next:households.at(-1)?.index??after,complete:refs.length<=limit};
 }
 // Explicit trusted requests only. Joining needs an independently supplied,
 // co-located adult sponsor; this is not inferred family or legal consent.
 commit(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale household action");
  if(!request||Object.keys(request).some(k=>!["action","actor","destination","sponsor"].includes(k)))throw Error("Invalid household action");
  this.#sync();const {action,actor}=request,b=typeof actor==="bigint"?this.#base(actor):null;
  if(!b||b.groupQuarters||b.age!=="adult")throw Error("Household action requires a baseline household adult");
  const entity=w.locate(actor),from=this.#current(actor);
  if(entity.template!=="human"||!eligible.includes(entity.state))throw Error("Ineligible household actor");
  let to=null,sponsor=null,other=null;
  if(action==="leave"){
   if(from===null||request.destination!==undefined||request.sponsor!==undefined)throw Error("Invalid household departure");
  }else if(action==="found"){
   if(request.destination!==undefined||request.sponsor!==undefined)throw Error("Invalid household foundation");
   to=this.#foundationRef(b,w.eventCount+1);
  }else if(action==="join"){
   to=this.#valid(request.destination);sponsor=request.sponsor;
   if(refEqual(from,to)||this.#count(to)>=100n||typeof sponsor!=="bigint"||sponsor===actor||this.#base(sponsor)?.age!=="adult"||!refEqual(this.#current(sponsor),to))throw Error("Invalid household sponsor or destination");
   other=w.locate(sponsor);if(other.template!=="human"||other.region!==entity.region||!eligible.includes(other.state))throw Error("Household sponsor must be eligible and co-located");
  }else throw Error("Unknown household action");
  const evidence={version:1,action,actor,from,to,sponsor},causes=this.#links(actor,from,to,sponsor),ranges=[{start:actor,end:actor+1n}],common={expectedRevision,region:entity.region,reason:action==="leave"?"Individual leaves household":action==="found"?"Individual establishes household":"Individuals agree to household admission",evidence,causes};
  const event=action!=="join"?w.recordParticipation({...common,activityId:mechanism,template:"human",state:entity.state,ranges}):w.commitInteraction({...common,interactionId:mechanism,batches:1n,observation:true,roles:[{id:"member",template:"human",state:entity.state,count:1n,ranges},{id:"sponsor",template:"human",state:other.state,count:1n,ranges:[{start:sponsor,end:sponsor+1n}]}]});
  this.#sync();return {eventId:event.id,from,to,actor};
 }
}
export {HouseholdIndex};
