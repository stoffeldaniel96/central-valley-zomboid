// Bounded co-occupancy encounter reference. No all-pairs enumeration,
// per-citizen allocation, or inference from intended route segments.
import {intersectMembers} from "./membership-locality.mjs";
import {stratifiedRanges} from "./selection.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,pos=x=>nat(x)&&x>0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const min=(a,b)=>a<b?a:b,size=xs=>xs.reduce((n,r)=>n+r.end-r.start,0n);
function union(xs){
 const out=[];
 for(const r of [...xs].sort((a,b)=>cmp(a.start,b.start)||cmp(a.end,b.end))){
  if(!nat(r.start)||!pos(r.end)||r.end<=r.start)throw Error("Invalid encounter interval");
  const last=out.at(-1);if(last&&r.start<=last.end){if(r.end>last.end)last.end=r.end}else out.push({start:r.start,end:r.end});
 }
 return out;
}
function remove(xs,ys){
 const out=[];let i=0;
 for(const r of xs){
  let start=r.start;
  while(i<ys.length&&ys[i].end<=start)i++;
  while(i<ys.length&&ys[i].start<r.end){
   const y=ys[i];if(y.start>start)out.push({start,end:y.start});start=y.end>start?y.end:start;
   if(y.end<=r.end)i++;else break;
  }
  if(start<r.end)out.push({start,end:r.end});
 }
 return out;
}
function capture(world,region,template){
 if(world.summary(region).children.length)throw Error("Encounter requires leaf occupancy");
 return {world:world.id,region,template,at:world.time,cursor:world.eventCount,members:union([...world.ranges(region,undefined,template)])};
}
class SpatialEncounterSampler{
 #world;#config;#window;#cursor;
 constructor({world,region,template="human",state="susceptible",ratePerTick=10000n,maxPairs=1000n,minimumOverlap=1n}){
  if(!world||![region,template,state].every(token)||!nat(ratePerTick)||ratePerTick>U||!pos(maxPairs)||!pos(minimumOverlap))throw Error("Invalid encounter configuration");
  this.#world=world;this.#config={version:1,region,template,state,ratePerTick,maxPairs,minimumOverlap};
  this.#window=capture(world,region,template);this.#cursor=this.#window.cursor;
 }
 configuration(){return structuredClone(this.#config)}
 checkpoint(){return structuredClone({version:1,configuration:this.#config,window:this.#window,cursor:this.#cursor})}
 restore(raw){
  const w=this.#world,c=this.#config,b=raw?.window;
  if(raw?.version!==1||!raw.configuration||Object.keys(c).some(k=>raw.configuration[k]!==c[k])||!b||b.world!==w.id||b.region!==c.region||b.template!==c.template||!nat(b.at)||b.at>w.time||!Number.isSafeInteger(b.cursor)||b.cursor<0||!Number.isSafeInteger(raw.cursor)||raw.cursor<b.cursor||raw.cursor>w.eventCount||!Array.isArray(b.members)||b.members.length>1000000)throw Error("Invalid encounter checkpoint");
  const members=union(b.members);
  if(members.length!==b.members.length||members.some((r,i)=>r.start!==b.members[i].start||r.end!==b.members[i].end||r.end>w.total))throw Error("Invalid encounter checkpoint membership");
  this.#window=structuredClone(b);this.#cursor=raw.cursor;return this;
 }
 // Bounded event replay removes everyone who departed after the opening
 // capture, even if they later returned. New arrivals cannot join this
 // continuous-overlap window until its next opening. No path assumptions.
 sample({expectedRevision,eventBudget=10000}){
  const w=this.#world,c=this.#config,b=this.#window;
  if(w.revision!==expectedRevision)throw Error("Stale encounter revision");
  if(!Number.isSafeInteger(eventBudget)||eventBudget<0||eventBudget>100000||w.summary(c.region).children.length)throw Error("Invalid encounter boundary");
  if(w.time-b.at<c.minimumOverlap)return {status:"overlap-too-short",work:0};
  const page=w.events(this.#cursor,eventBudget);
  const departed=[];
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Encounter event gap");this.#cursor=e.id;
   if(e.kind==="transfer"&&e.from===c.region)departed.push(...e.ranges);
  }
  if(departed.length)b.members=remove(b.members,union(departed));
  if(this.#cursor!==w.eventCount)return {status:"work-budget",work:page.length,cursor:this.#cursor};
  const eligible=intersectMembers([...w.ranges(c.region,c.state,c.template)],b.members),total=size(eligible),elapsed=w.time-b.at;
  // Constant illustrative opportunity rate: at most one encounter per
  // participant in a sample window. No empirical contact-rate claim.
  const pairs=min(c.maxPairs,min(total/2n,total*min(U,c.ratePerTick*elapsed)/(2n*U)));
  if(!pairs){this.#window=capture(w,c.region,c.template);this.#cursor=this.#window.cursor;return {status:"no-encounter",work:page.length,eligible:total,pairs:0n}}
  const selected=union(stratifiedRanges(eligible,2n*pairs,{seed:JSON.stringify([w.id,c.region,c.template,c.state,String(b.at),String(w.time),b.cursor])}));
  // Stable rank pairing: first half with second half. This is a compressed
  // model of paired contacts, not evidence of awareness or conversation.
  const first=[],second=[];let left=pairs;
  for(const r of selected){
   const n=min(left,r.end-r.start);
   if(n)first.push({start:r.start,end:r.start+n});
   if(r.start+n<r.end)second.push({start:r.start+n,end:r.end});left-=n;
  }
  if(left||size(second)!==pairs)throw Error("Encounter selection mismatch");
  const opening={at:b.at,eventCursor:b.cursor},closing={at:w.time,eventCursor:this.#cursor};
  const e=w.commitInteraction({expectedRevision,region:c.region,interactionId:"reference.spatial-encounter.v1",batches:pairs,roles:[{id:"first",template:c.template,state:c.state,count:pairs,ranges:first},{id:"second",template:c.template,state:c.state,count:pairs,ranges:second}],observation:true,reason:"Modeled contact from continuous coarse co-occupancy",evidence:{spatialEncounter:{version:1,classification:"modeled-coarse-contact",opening,closing,eligible:total,pairs,ratePerTick:c.ratePerTick,minimumOverlap:c.minimumOverlap,pairing:"parallel-role-rank"}}});
  this.#window=capture(w,c.region,c.template);this.#cursor=this.#window.cursor;
  return {status:"committed",eventId:e.id,work:page.length,eligible:total,pairs};
 }
}
// Resolve a rank-paired peer directly from compressed ranges. The contact
// event is an opportunity, not a semantic interaction or evidence of awareness.
function encounterPeer(world,{eventId,actor}){
 if(!Number.isSafeInteger(eventId)||eventId<1||eventId>world.eventCount||!nat(actor)||actor>=world.total)throw Error("Invalid encounter inspection");
 const e=world.events(eventId-1,1)[0],p=e?.evidence?.spatialEncounter;
 if(e?.kind!=="interaction"||e.interactionId!=="reference.spatial-encounter.v1"||e.observation!==true||p?.version!==1||p.pairing!=="parallel-role-rank"||e.participants?.length!==2||e.participants[0].id!=="first"||e.participants[1].id!=="second"||e.participants.some(r=>r.count!==e.batches||size(r.ranges)!==e.batches))throw Error("Invalid spatial encounter event");
 for(let i=0;i<2;i++){
  let rank=0n,found=false;
  for(const r of e.participants[i].ranges){if(r.start<=actor&&actor<r.end){rank+=actor-r.start;found=true;break}rank+=r.end-r.start}
  if(!found)continue;
  for(const r of e.participants[1-i].ranges){const n=r.end-r.start;if(rank<n)return {classification:"modeled-coarse-contact-peer",eventId,actor,other:r.start+rank,region:e.region,at:e.at};rank-=n}
  throw Error("Invalid encounter pair rank");
 }
 return null;
}
function installSpatialEncounters(scheduler,{id="reference.spatial-encounters",sites,seed=true,priority=0,eventBudget=2048,agency=null}){
 const w=scheduler.world;
 if(!token(id)||!Array.isArray(sites)||!sites.length||sites.length>100000||!Number.isSafeInteger(priority)||!Number.isSafeInteger(eventBudget)||eventBudget<1||eventBudget>100000||typeof seed!=="boolean")throw Error("Invalid spatial encounter scheduler");
 if(agency!==null&&(typeof agency.dispatch!=="function"||typeof agency.configuration!=="function"))throw Error("Invalid encounter agency binding");
 const entries=new Map();
 for(const site of sites){
  if(!token(site.id)||entries.has(site.id)||!pos(site.every)||site.every<(site.minimumOverlap??1n))throw Error("Invalid encounter site");
  const sampler=new SpatialEncounterSampler({world:w,...site}),due=w.time+site.every;
  entries.set(site.id,{sampler,every:site.every,due});
 }
 const configuration=()=>[...entries].map(([key,e])=>({key,every:e.every,configuration:e.sampler.configuration()})).sort((a,b)=>cmp(a.key,b.key));
 const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
 const task=(key,at)=>({key,at,priority,payload:key});
 scheduler.register({id,saveState:()=>({version:1,configuration:configuration(),priority,eventBudget,agency:agency?.configuration()??null,sites:[...entries].map(([key,e])=>({key,due:e.due,sampler:e.sampler.checkpoint()}))}),loadState(raw){
  if(raw?.version!==1||raw.priority!==priority||raw.eventBudget!==eventBudget||!same(raw.agency,agency?.configuration()??null)||!same(raw.configuration,configuration())||!Array.isArray(raw.sites)||raw.sites.length!==entries.size)throw Error("Incompatible encounter scheduler checkpoint");
  const seen=new Set();
  for(const r of raw.sites){const e=entries.get(r.key);if(!e||seen.has(r.key)||!nat(r.due)||r.due<w.time)throw Error("Invalid encounter scheduler site");seen.add(r.key);e.sampler.restore(r.sampler);e.due=r.due}
 },execute({world,time,activation,schedule}){
  const e=entries.get(activation.key);
  if(world!==w||!e||activation.payload!==activation.key||activation.source!=="explicit"||activation.priority!==priority||e.due!==time)throw Error("Invalid encounter activation");
  const r=e.sampler.sample({expectedRevision:w.revision,eventBudget});
  if(r.status!=="work-budget")e.due=time+e.every;
  schedule(id,task(activation.key,e.due));
  if(r.status==="committed"&&agency)agency.dispatch({world,time,eventId:r.eventId,schedule});
 }});
 if(seed)for(const [key,e] of entries)scheduler.schedule(id,task(key,e.due));
 return {checkpoint:key=>entries.get(key)?.sampler.checkpoint()??null};
}
export {SpatialEncounterSampler,encounterPeer,installSpatialEncounters};
