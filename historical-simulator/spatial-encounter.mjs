// Bounded co-occupancy encounter reference. No all-pairs enumeration,
// per-citizen allocation, or inference from intended route segments.
import {directedContactPeer} from "./directed-contact.mjs";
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
// Contextual sites use explicit compatible role pairs. Role membership is
// compressed and never expanded into an identity-by-identity candidate graph.
const sameContext=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
const ratio=x=>nat(x)&&x<=U;
function roleConfig(r){
 if(!r||![r.id,r.template,r.state,r.activity,r.mode].every(token)||r.group!==undefined&&!token(r.group))throw Error("Invalid contextual encounter role");
 return {id:r.id,template:r.template,state:r.state,activity:r.activity,mode:r.mode,...(r.group===undefined?{}:{group:r.group})};
}
function roleMembers(w,region,r){
 const runs=r.group===undefined?[...w.ranges(region,r.state,r.template)]:w.groupRanges(r.group,{region,template:r.template,state:r.state});
 return union(runs);
}
function contextualCapture(w,c){
 if(w.summary(c.region).children.length)throw Error("Encounter requires leaf occupancy");
 return {world:w.id,region:c.region,at:w.time,cursor:w.eventCount,members:c.roles.map(r=>roleMembers(w,c.region,r))};
}
// Maximum disjoint matching cardinality for two (possibly overlapping)
// sets is min(|A|,|B|,floor(|A union B|/2)). Prefer exclusive candidates;
// only draw from the intersection for the remaining quota. This is a
// deterministic reference allocation, not an IID or fair matching claim.
function contextualPairs(a,b,pairs,seed){
 const aOnly=remove(a,b),bOnly=remove(b,a),shared=remove(a,aOnly);
 const pick=(runs,count,suffix)=>union(stratifiedRanges(runs,count,{seed:JSON.stringify([seed,suffix])}));
 const ac=min(size(aOnly),pairs),bc=min(size(bOnly),pairs);
 const firstShared=pick(shared,pairs-ac,"first-shared");
 const secondShared=pick(remove(shared,firstShared),pairs-bc,"second-shared");
 return [union([...pick(aOnly,ac,"first-exclusive"),...firstShared]),union([...pick(bOnly,bc,"second-exclusive"),...secondShared])];
}
// A rank rotation is a bijection on the selected disjoint role sets.
// Triangular closing-clock phase avoids the simple odd/even alias at
// two-tick work cadences. It is not an IID or universal fairness claim.
function rankRotation(at,pairs){return (at*(at-1n)/2n)%pairs}
class ContextualSpatialEncounterSampler{
 #world;#config;#window;#cursor;
 constructor({world,region,roles,ratePerTick=10000n,maxPairs=1000n,minimumOverlap=1n,areaSquareMeters,saturationDensity,spatialOverlap=U,activityCompatibility=U,modeCompatibility=U,pairing="parallel-role-rank"}){
  if(!world||!token(region)||!Array.isArray(roles)||roles.length!==2||!ratio(ratePerTick)||!pos(maxPairs)||!pos(minimumOverlap)||!pos(areaSquareMeters)||!pos(saturationDensity)||![spatialOverlap,activityCompatibility,modeCompatibility].every(ratio))throw Error("Invalid contextual encounter configuration");
  if(!["parallel-role-rank","triangular-role-rank-v1"].includes(pairing))throw Error("Invalid contextual pairing policy");
  const rs=roles.map(roleConfig);
  if(rs[0].id===rs[1].id)throw Error("Duplicate contextual encounter role");
  this.#world=world;
  this.#config={version:2,region,roles:rs,ratePerTick,maxPairs,minimumOverlap,areaSquareMeters,saturationDensity,spatialOverlap,activityCompatibility,modeCompatibility,...(pairing==="parallel-role-rank"?{}:{pairing})};
  this.#window=contextualCapture(world,this.#config);this.#cursor=this.#window.cursor;
 }
 configuration(){return structuredClone(this.#config)}
 checkpoint(){return structuredClone({version:2,configuration:this.#config,window:this.#window,cursor:this.#cursor})}
 restore(raw){
  const w=this.#world,c=this.#config,b=raw?.window;
  if(raw?.version!==2||!sameContext(raw.configuration,c)||!b||b.world!==w.id||b.region!==c.region||!nat(b.at)||b.at>w.time||!Number.isSafeInteger(b.cursor)||b.cursor<0||!Number.isSafeInteger(raw.cursor)||raw.cursor<b.cursor||raw.cursor>w.eventCount||!Array.isArray(b.members)||b.members.length!==2)throw Error("Invalid contextual encounter checkpoint");
  for(const rs of b.members){
   if(!Array.isArray(rs)||rs.length>1000000)throw Error("Invalid contextual encounter membership");
   const checked=union(rs);
   if(checked.length!==rs.length||checked.some((r,i)=>r.start!==rs[i].start||r.end!==rs[i].end||r.end>w.total))throw Error("Invalid contextual encounter membership");
  }
  this.#window=structuredClone(b);this.#cursor=raw.cursor;return this;
 }
 sample({expectedRevision,eventBudget=10000,allocation=null}){
  const w=this.#world,c=this.#config,b=this.#window;
  if(w.revision!==expectedRevision)throw Error("Stale encounter revision");
  if(!Number.isSafeInteger(eventBudget)||eventBudget<0||eventBudget>100000||w.summary(c.region).children.length)throw Error("Invalid encounter boundary");
  if(allocation!==null&&(!token(allocation.pool)||!token(allocation.scheduler)||!nat(allocation.remaining)||!Array.isArray(allocation.used)||!sameContext(union(allocation.used),allocation.used)||allocation.used.some(r=>r.end>w.total)||!Array.isArray(allocation.priorEvents)||allocation.priorEvents.length>256||allocation.priorEvents.some((id,i)=>!Number.isSafeInteger(id)||id<1||id>w.eventCount||i>0&&id<=allocation.priorEvents[i-1])))throw Error("Invalid encounter allocation input");
  const elapsed=w.time-b.at;
  if(elapsed<c.minimumOverlap)return {status:"overlap-too-short",work:0};
  const page=w.events(this.#cursor,eventBudget),departed=[],roleDepartures=[[],[]];
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Encounter event gap");this.#cursor=e.id;
   if(e.kind==="transfer"&&e.from===c.region)for(const r of e.ranges)departed.push(r);
   if(e.kind==="group-change")for(let i=0;i<2;i++)if(c.roles[i].group!==undefined&&e.fromGroup===c.roles[i].group)for(const r of e.ranges)roleDepartures[i].push(r);
  }
  const gone=union(departed);
  b.members=b.members.map((rs,i)=>remove(rs,union([...gone,...roleDepartures[i]])));
  if(this.#cursor!==w.eventCount)return {status:"work-budget",work:page.length,cursor:this.#cursor};
  const gross=c.roles.map((r,i)=>union(intersectMembers(roleMembers(w,c.region,r),b.members[i])));
  const counts=gross.map(size),total=size(union(gross.flat()));
  const eligible=allocation?gross.map(rs=>remove(rs,allocation.used)):gross;
  const available=eligible.map(size),capacity=min(min(available[0],available[1]),size(union(eligible.flat()))/2n);
  // saturationDensity is micro-persons/m2; density derives from distinct
  // continuously co-located eligible identities, not a configured headcount.
  const density=total*U/c.areaSquareMeters;
  const densityFactor=min(U,total*U*U/(c.areaSquareMeters*c.saturationDensity));
  const exposure=min(U,c.ratePerTick*elapsed*densityFactor*c.spatialOverlap*c.activityCompatibility*c.modeCompatibility/(U**4n));
  const pairs=min(allocation?min(c.maxPairs,allocation.remaining):c.maxPairs,capacity*exposure/U);
  const result={work:page.length,eligible:total,roleEligible:counts,pairs};
  let eventId=null;
  if(pairs){
   const selected=contextualPairs(...eligible,pairs,JSON.stringify([w.id,c.region,c.roles.map(r=>r.id),String(b.at),String(w.time),b.cursor]));
   const e=w.commitInteraction({expectedRevision,region:c.region,interactionId:"reference.spatial-encounter.v2",batches:pairs,roles:c.roles.map((r,i)=>({id:i===0?"first":"second",template:r.template,state:r.state,count:pairs,ranges:selected[i]})),observation:true,...(allocation?{causes:allocation.priorEvents}:{}),reason:"Modeled contextual contact from continuous coarse co-occupancy",evidence:{spatialEncounter:{version:2,classification:"modeled-coarse-contact",opening:{at:b.at,eventCursor:b.cursor},closing:{at:w.time,eventCursor:this.#cursor},eligible:total,roleEligible:counts,capacity,pairs,...(allocation?{allocation:{pool:allocation.pool,scheduler:allocation.scheduler,remainingBefore:allocation.remaining,availableRoleEligible:available,priorEvents:allocation.priorEvents}}:{}),pairing:c.pairing??"parallel-role-rank",...(c.pairing?{rankOffset:rankRotation(w.time,pairs)}:{}),context:{roles:c.roles,elapsed,minimumOverlap:c.minimumOverlap,ratePerTick:c.ratePerTick,maxPairs:c.maxPairs,areaSquareMeters:c.areaSquareMeters,saturationDensity:c.saturationDensity,density,densityFactor,spatialOverlap:c.spatialOverlap,activityCompatibility:c.activityCompatibility,modeCompatibility:c.modeCompatibility,exposure}}}});
   eventId=e.id;
  }
  this.#window=contextualCapture(w,c);this.#cursor=this.#window.cursor;
  return eventId===null?{status:"no-encounter",...result}:{status:"committed",eventId,...result};
 }
}

// Resolve a rank-paired peer directly from compressed ranges. The contact
// event is an opportunity, not a semantic interaction or evidence of awareness.
function encounterPeer(world,{eventId,actor}){
 if(!Number.isSafeInteger(eventId)||eventId<1||eventId>world.eventCount||!nat(actor)||actor>=world.total)throw Error("Invalid encounter inspection");
 const e=world.events(eventId-1,1)[0],p=e?.evidence?.spatialEncounter;
 if(e?.interactionId==="agency.directed-contact.v1")return directedContactPeer(world,{eventId,actor});
 if(e?.kind!=="interaction"||![1,2].includes(p?.version)||e.interactionId!=="reference.spatial-encounter.v"+p.version||e.observation!==true||!(p.pairing==="parallel-role-rank"&&p.rankOffset===undefined||p.version===2&&p.pairing==="triangular-role-rank-v1"&&pos(e.batches)&&p.rankOffset===rankRotation(e.at,e.batches))||e.participants?.length!==2||e.participants[0].id!=="first"||e.participants[1].id!=="second"||e.participants.some(r=>r.count!==e.batches||size(r.ranges)!==e.batches))throw Error("Invalid spatial encounter event");
 if(p.version===2&&(!Array.isArray(p.context?.roles)||p.context.roles.length!==2||p.context.roles.some((r,i)=>!r||r.template!==e.participants[i].template||r.state!==e.participants[i].state||!token(r.id)||!token(r.activity)||!token(r.mode))||p.context.roles[0].id===p.context.roles[1].id))throw Error("Invalid contextual encounter roles");
 for(let i=0;i<2;i++){
  let rank=0n,found=false;
  for(const r of e.participants[i].ranges){if(r.start<=actor&&actor<r.end){rank+=actor-r.start;found=true;break}rank+=r.end-r.start}
  if(!found)continue;
  if(p.pairing==="triangular-role-rank-v1")rank=(rank+(i===0?p.rankOffset:e.batches-p.rankOffset))%e.batches;
  for(const r of e.participants[1-i].ranges){const n=r.end-r.start;if(rank<n)return {classification:"modeled-coarse-contact-peer",eventId,actor,other:r.start+rank,region:e.region,at:e.at,...(p.version===2?{role:structuredClone(p.context.roles[i]),otherRole:structuredClone(p.context.roles[1-i])}:{})};rank-=n}
  throw Error("Invalid encounter pair rank");
 }
 return null;
}
function installSpatialEncounters(scheduler,{id="reference.spatial-encounters",sites,seed=true,priority=0,eventBudget=2048,agency=null,sharedAllocation=null}){
 const w=scheduler.world;
 if(!token(id)||!Array.isArray(sites)||!sites.length||sites.length>100000||!Number.isSafeInteger(priority)||!Number.isSafeInteger(eventBudget)||eventBudget<1||eventBudget>100000||typeof seed!=="boolean")throw Error("Invalid spatial encounter scheduler");
 if(agency!==null&&(typeof agency.dispatch!=="function"||typeof agency.configuration!=="function"))throw Error("Invalid encounter agency binding");
 const entries=new Map(),pools=new Map();
 if(sharedAllocation!==null&&(!token(sharedAllocation.id)||!pos(sharedAllocation.maxPairs)||sites.some(s=>s.roles===undefined)||sites.length>256))throw Error("Invalid shared encounter allocation");
 const poolConfig=sharedAllocation===null?null:{id:sharedAllocation.id,maxPairs:sharedAllocation.maxPairs};
 let poolAt=null;
 function pool(region){if(poolAt!==w.time){pools.clear();poolAt=w.time}let p=pools.get(region);if(!p){p={used:[],pairs:0n,events:[]};pools.set(region,p)}return p}
 function addAllocation(p,eventId,region){const e=w.events(eventId-1,1)[0],a=e?.evidence?.spatialEncounter?.allocation;
  if(e?.region!==region||e.at!==poolAt||a?.pool!==poolConfig.id||a.scheduler!==id||!sameContext(a.priorEvents,p.events)||a.remainingBefore!==poolConfig.maxPairs-p.pairs||!pos(e.batches)||e.batches>poolConfig.maxPairs-p.pairs||e.causes.length!==p.events.length||!sameContext(e.causes,p.events))throw Error("Invalid shared encounter allocation history");
  const next=union([...p.used,...e.participants.flatMap(r=>r.ranges)]);if(size(next)!==size(p.used)+2n*e.batches)throw Error("Duplicate shared encounter participant");p.used=next;p.pairs+=e.batches;p.events.push(eventId);
 }
 for(const site of sites){
  if(!token(site.id)||entries.has(site.id)||!pos(site.every)||site.every<(site.minimumOverlap??1n))throw Error("Invalid encounter site");
  const Sampler=site.roles===undefined?SpatialEncounterSampler:ContextualSpatialEncounterSampler;
  const sampler=new Sampler({world:w,...site}),due=w.time+site.every;
  entries.set(site.id,{sampler,every:site.every,due});
 }
 const configuration=()=>[...entries].map(([key,e])=>({key,every:e.every,configuration:e.sampler.configuration()})).sort((a,b)=>cmp(a.key,b.key));
 const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
 const task=(key,at)=>({key,at,priority,payload:key});
 scheduler.register({id,saveState:()=>({version:1,configuration:configuration(),priority,eventBudget,agency:agency?.configuration()??null,...(poolConfig?{sharedAllocation:poolConfig,allocationAt:poolAt,allocations:[...pools].sort(([a],[b])=>cmp(a,b)).map(([region,p])=>({region,events:[...p.events]}))}:{}),sites:[...entries].map(([key,e])=>({key,due:e.due,sampler:e.sampler.checkpoint()}))}),loadState(raw){
  if(raw?.version!==1||raw.priority!==priority||raw.eventBudget!==eventBudget||!same(raw.agency,agency?.configuration()??null)||!same(raw.configuration,configuration())||!Array.isArray(raw.sites)||raw.sites.length!==entries.size)throw Error("Incompatible encounter scheduler checkpoint");
  if(!sameContext(raw.sharedAllocation??null,poolConfig))throw Error("Incompatible shared encounter allocation checkpoint");
  if(poolConfig){
   if(raw.allocationAt!==null&&(!nat(raw.allocationAt)||raw.allocationAt>w.time)||!Array.isArray(raw.allocations)||raw.allocations.length>entries.size||raw.allocationAt===null&&raw.allocations.length)throw Error("Invalid shared encounter allocation checkpoint");
   poolAt=raw.allocationAt;const regions=new Set([...entries.values()].map(e=>e.sampler.configuration().region));
   for(const r of raw.allocations){if(!regions.has(r.region)||pools.has(r.region)||!Array.isArray(r.events)||r.events.length>entries.size||r.events.some((id,i)=>!Number.isSafeInteger(id)||id<1||id>w.eventCount||i>0&&id<=r.events[i-1]))throw Error("Invalid shared encounter allocation checkpoint");const p={used:[],pairs:0n,events:[]};for(const id of r.events)addAllocation(p,id,r.region);pools.set(r.region,p)}
   // Only allocations at the current tick can constrain a resumed activation.
   // Inspect that tick's authoritative suffix once at restore, not on dispatch.
   const actual=[];
   for(let end=w.eventCount;end>0;){
    const start=Math.max(0,end-128),page=w.events(start,end-start);
    for(let j=page.length-1;j>=0;j--){const e=page[j],a=e.evidence?.spatialEncounter?.allocation;if(e.at!==w.time)break;if(a?.pool===poolConfig.id&&a.scheduler===id)actual.push(e.id)}
    if(!page.length||page[0].at!==w.time)break;end=start;
   }
   const recorded=poolAt===w.time?[...pools.values()].flatMap(p=>p.events).sort(cmp):[];
   if(!sameContext(actual.sort(cmp),recorded))throw Error("Incomplete current shared encounter allocation history");
  }
  const seen=new Set();
  for(const r of raw.sites){const e=entries.get(r.key);if(!e||seen.has(r.key)||!nat(r.due)||r.due<w.time)throw Error("Invalid encounter scheduler site");seen.add(r.key);e.sampler.restore(r.sampler);e.due=r.due}
 },execute({world,time,activation,schedule}){
  const e=entries.get(activation.key);
  if(world!==w||!e||activation.payload!==activation.key||activation.source!=="explicit"||activation.priority!==priority||e.due!==time)throw Error("Invalid encounter activation");
  const region=e.sampler.configuration().region,p=poolConfig?pool(region):null;
  const r=e.sampler.sample({expectedRevision:w.revision,eventBudget,...(p?{allocation:{pool:poolConfig.id,scheduler:id,used:p.used,remaining:poolConfig.maxPairs-p.pairs,priorEvents:[...p.events]}}:{})});
  if(p&&r.status==="committed")addAllocation(p,r.eventId,region);
  if(r.status!=="work-budget")e.due=time+e.every;
  schedule(id,task(activation.key,e.due));
  if(r.status==="committed"&&agency)agency.dispatch({world,time,eventId:r.eventId,schedule});
 }});
 if(seed)for(const [key,e] of entries)scheduler.schedule(id,task(key,e.due));
 return {checkpoint:key=>entries.get(key)?.sampler.checkpoint()??null};
}
export {SpatialEncounterSampler,ContextualSpatialEncounterSampler,encounterPeer,installSpatialEncounters};
