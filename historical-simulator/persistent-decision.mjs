// Shared bridge from committed temporal projection to pinned decision reads.
// Preparation consumes bounded history pages, never advances the world.
import {installIndividualDecision} from "./individual-decision.mjs";
function persistentObservation({world,state,field,actor,time,expectedRevision}){
 if(!state.boundTo(world)||world.revision!==expectedRevision||world.time!==time||typeof actor!=="bigint"||actor<0n)throw Error("Invalid persistent observation boundary");
 const m=state.measure(field,[{start:actor,end:actor+1n}]),s=m.segments[0];
 if(m.count!==1n||m.segments.length!==1||m.asOf!==time)throw Error("Invalid exact persistent observation");
 return {model:m.model,field:m.field,unit:m.unit,actor,at:time,revision:expectedRevision,value:s.value,anchor:{...s.anchor}};
}
// Host registry binding; no implicit catch-up during a typed read.
// event 0 denotes an implicit baseline, never a committed occurrence.
function registerPersistentReader(registry,{id,world,state,field}){
 registry.register({id,version:1,kind:"reader",authority:"PersistentModelState",inputs:{actor:"quantity"},outputs:{value:"integer",anchorAt:"tick",anchorEvent:"quantity"},run:({actor},context)=>{
  const p=persistentObservation({world,state,field,actor,...context});return {value:p.value,anchorAt:p.anchor.at,anchorEvent:BigInt(p.anchor.event??0)};
 }});
}
function installPersistentDecision(scheduler,{state,syncBudget=2048,policyKey,...config},options={}){
 if(!state.boundTo(scheduler.world)||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||typeof policyKey!=="string"||!policyKey.length)throw Error("Invalid persistent decision binding");
 const checkpointProfile=JSON.stringify({version:1,projection:state.configurationKey(),policyKey,actor:String(config.actor),firstAt:String(config.firstAt),every:String(config.every),priority:options.priority??4,syncBudget,...(config.captureReplay?{captureReplay:1}:{})});
 return installIndividualDecision(scheduler,{...config,checkpointProfile,prepare:()=>state.sync({budget:syncBudget}).complete},options);
}
export {persistentObservation,registerPersistentReader,installPersistentDecision};
