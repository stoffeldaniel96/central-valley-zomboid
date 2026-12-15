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
 // Only effects followed by their selected choice inside the requested
 // prefix can contribute. A latest-per-identity enumeration is useful for
 // reconsideration without giving the adapter a second mutable state table.
 function latest(actor,{before=world.eventCount+1}={}){
  boundary(actor,before);
  const rows=world.entityHistory(actor),seen=new Set(),result=[];
  for(let i=rows.length-1;i>=0;i--){
   const e=rows[i],v=e.evidence?.[evidenceKey];
   if(e.id+1>=before||e.activityId!==activityId||!v)continue;
   const key=identityKey(identity(v));if(seen.has(key))continue;seen.add(key);result.push(e);
  }
  return result;
 }
 function state(actor,goal,{before=world.eventCount+1,at=world.time}={}){
  boundary(actor,before);if(!nat(at))throw Error("Invalid objective projection time");
  const key=identityKey(goal),e=latest(actor,{before}).find(e=>identityKey(identity(e.evidence[evidenceKey]))===key);
  if(!e)return initial();
  const q=verifyDisposition(e,actor);
  return {status:q.status==="readopted"||q.status==="deferred"&&at>=q.until?"active":q.status,event:e.id,boundary:q.boundary,until:q.until};
 }
 return Object.freeze({boundTo:w=>w===world,state,latest,verifyDisposition});
}
export {createObjectiveLifecycle,objectiveTransitionAllowed};
