// Bridge between actor-local persistent projections and a pinned valuation
// context. A live read is fresh at this tick; historical replay uses the
// stored observations, not a fresh read of the present-day actor.
import {persistentObservation} from "./persistent-decision.mjs";
import {normalizeRiskContext} from "./contextual-risk.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function readPersistentRiskContext({world,policy,actor,states,expectedRevision=world.revision,budget=2048}){
 if(world.revision!==expectedRevision||!Array.isArray(states)||!Number.isSafeInteger(budget)||budget<0||budget>100000)throw Error("Invalid persistent risk read boundary");
 const at=world.time,byVersion=new Map();
 for(const state of states){
  if(!state.boundTo(world)||byVersion.has(state.configurationKey()))throw Error("Invalid persistent risk source binding");
  byVersion.set(state.configurationKey(),state);
 }
 const used=new Set(policy.inputs.map(i=>byVersion.get(i.sourceVersion)));
 if(used.has(undefined))throw Error("Missing persistent risk source");
 let remaining=budget;
 for(const state of used){
  const status=state.sync({budget:remaining});remaining-=status.scanned;
  if(!status.complete)return {status:"work-budget",work:budget-remaining};
 }
 const observations=policy.inputs.map(i=>{
  const state=byVersion.get(i.sourceVersion),p=persistentObservation({world,state,actor,field:i.field,time:at,expectedRevision});
  if(p.model!==i.model||p.unit!=="micro-ratio")throw Error("Incompatible persistent risk source");
  // Conservative single-tick validity: decay can change without events.
  return {id:i.id,actor,model:p.model,field:p.field,sourceVersion:i.sourceVersion,value:p.value,observedAt:at,validUntil:at+1n,anchor:p.anchor};
 });
 const evidence=[...new Set(observations.map(o=>o.anchor.event).filter(n=>n!==null))].sort(cmp);
 const context=normalizeRiskContext(policy,{version:1,policy:policy.id,actor,asOf:at,validUntil:at+1n,observations},{actor,at,evidence});
 return {status:"ready",context,evidence,work:budget-remaining};
}
export {readPersistentRiskContext};
