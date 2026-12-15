// Domain-independent objective disposition projection over selected cognitive effects.
// The adapter owns objective identity, domain evidence and prospective appraisal.
// This module owns no need, movement, opportunity, or mutable goal authority.
import {rankIndividualChoices} from "./individual-decision.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
const nat=x=>typeof x==="bigint"&&x>=0n,eid=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const owned=(e,a)=>e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const initial=()=>({status:"active",event:null,boundary:null,until:null});
function objectiveTransitionAllowed(state,status,boundary){
 if(!eid(boundary)||!["active","deferred","abandoned"].includes(state?.status))return false;
 if(status==="readopted")return state.status==="abandoned";
 if(status==="abandoned")return state.status==="active";
 return status==="deferred"&&state.status==="active"&&state.boundary!==boundary;
}
function createObjectiveLifecycle({world,activityId,evidenceKey,operations,identity,verifyEffect}){
 if(!world||!token(activityId)||!token(evidenceKey)||typeof identity!=="function"||typeof verifyEffect!=="function"||
    !token(operations?.deferred)||!token(operations?.abandoned)||operations.readopted!==undefined&&!token(operations.readopted)||
    new Set(Object.values(operations)).size!==Object.values(operations).length||
    Object.keys(operations).some(k=>!["deferred","abandoned","readopted"].includes(k)))throw Error("Invalid objective lifecycle binding");
 const op={...operations};
 function event(id){
  if(!eid(id)||id>world.eventCount)throw Error("Invalid objective event");
  return world.events(id-1,1)[0];
 }
 function boundary(actor,before){
  if(!nat(actor)||actor>=world.total||!eid(before)||before>world.eventCount+1)throw Error("Invalid objective projection boundary");
 }
 function identityKey(value){
  if(!Array.isArray(value)||!value.length||value.length>8||value.some(k=>!token(k)))throw Error("Invalid objective identity");
  return JSON.stringify(value);
 }
 function verifyDisposition(e,actor){
  const v=e?.evidence?.[evidenceKey];
  if(!v||e.activityId!==activityId||!e.assessment||!owned(e,actor)||!same(e,event(e.id))||
     v.version!==1||v.actor!==actor||!eid(v.source)||v.source>=e.id||!eid(v.boundary)||v.boundary>=e.id||
     !Object.hasOwn(op,v.status)||v.status==="deferred"&&(!nat(v.until)||v.until<=e.at)||v.status!=="deferred"&&v.until!==null)
   throw Error("Invalid objective disposition effect");
  identityKey(identity(v));
  const d=event(e.id+1),c=d.evidence?.cognitiveChoice,operation=op[v.status];
  if(d.activityId!=="shared.cognitive-choice.v1"||!d.assessment||!owned(d,actor)||d.at!==e.at||d.region!==e.region||
     c?.actor!==actor||c.at!==e.at||c.openingEventCount!==e.id-1||c.selectedOperation!==operation||
     c.result?.effect!==e.id||c.result.status!==v.status||!same(rankIndividualChoices(c.input),c.decision))
   throw Error("Unselected objective disposition");
  const offer=c.offers.find(o=>o.id===c.decision.selected);
  if(offer?.operation!==operation||!offer.causes.includes(v.source)||!offer.causes.includes(v.boundary)||
     !e.causes.every(id=>offer.causes.includes(id))||!d.causes.includes(e.id)||
     verifyEffect(actor,offer.input,c.result,e.at)!==true)throw Error("Invalid objective disposition witness");
  return structuredClone(v);
 }
 // Sparse derived index: retain only objective event IDs and identity
 // keys. The immutable journal remains the source of every witness.
 // Do not verify adapters while ingesting: readoption verification may
 // itself query an earlier historical prefix of this same projection.
 const actors=new Map();let cursor=0,identities=0,dispositions=0;
 function sync({budget=2048,through=world.eventCount}={}){
  if(!Number.isSafeInteger(budget)||budget<1||budget>100000||
     !Number.isSafeInteger(through)||through<0||through>world.eventCount||cursor>world.eventCount)
   throw Error("Invalid objective projection budget or frontier");
  if(cursor>=through)return {cursor,complete:true,work:0};
  const page=world.events(cursor,Math.min(budget,through-cursor));
  for(const e of page){
   if(e.id!==cursor+1)throw Error("Objective projection journal gap");
   const v=e.evidence?.[evidenceKey];
   if(e.activityId===activityId&&v){
    const actor=e.ranges?.[0]?.start;
    if(!nat(actor)||actor>=world.total||!owned(e,actor)||!e.assessment)
     throw Error("Invalid objective disposition effect");
    const key=identityKey(identity(v));let goals=actors.get(actor);
    if(!goals){goals=new Map();actors.set(actor,goals)}
    let ids=goals.get(key);
    if(!ids){ids=[];goals.set(key,ids);identities++}
    ids.push(e.id);dispositions++;
   }
   cursor=e.id;
  }
  return {cursor,complete:cursor>=through,work:page.length};
 }
 function ready(before){
  while(!sync({through:before-1}).complete){}
 }
 // An effect alone is not an accepted transition. Its following selected
 // decision must be inside the prefix. Binary search even when the index
 // has already advanced beyond that historical boundary.
 function last(ids,before){
  if(!ids)return null;
  let lo=0,hi=ids.length;
  while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);
   if(ids[mid]+1<before)lo=mid+1;else hi=mid;
  }
  return lo===0?null:ids[lo-1];
 }
 function latest(actor,{before=world.eventCount+1}={}){
  boundary(actor,before);ready(before);
  const selected=[];
  for(const ids of actors.get(actor)?.values()??[]){
   const id=last(ids,before);if(id!==null)selected.push(id);
  }
  return selected.sort((a,b)=>b-a).map(event);
 }
 function state(actor,goal,{before=world.eventCount+1,at=world.time}={}){
  boundary(actor,before);if(!nat(at))throw Error("Invalid objective projection time");
  const key=identityKey(goal);ready(before);
  const id=last(actors.get(actor)?.get(key),before);
  if(id===null)return initial();
  const q=verifyDisposition(event(id),actor);
  return {status:q.status==="readopted"||q.status==="deferred"&&at>=q.until?"active":q.status,event:id,boundary:q.boundary,until:q.until};
 }
 const stats=()=>({cursor,actors:actors.size,identities,dispositions});
 return Object.freeze({boundTo:w=>w===world,state,latest,verifyDisposition,sync,stats});
}
export {createObjectiveLifecycle,objectiveTransitionAllowed};
