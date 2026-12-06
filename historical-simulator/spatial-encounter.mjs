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
export {SpatialEncounterSampler};
