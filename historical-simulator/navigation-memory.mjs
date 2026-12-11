// Navigation is the first real typed memory binding. The source reader sees
// a committed accepted report, never the original observer's private state.
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {TypedMemory,installTypedMemory} from "./typed-memory.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";
const binding="he.memory.navigation-report",beliefBinding="he.belief.navigation-recalled-report",predicate="he.belief.connection-available";
function navigationReportMemoryBinding(reports,{observerThreshold=600000n,reporterThreshold=400000n}={}){
 const reportProfile=reports.configuration();
 return {id:binding,version:1,configuration:{reportProfile},fields:{topologyVersion:"id",node:"id",edge:"id",mode:"id",available:"boolean",expectedTicks:"quantity",effort:"ratio",risk:"ratio",pathKind:"id",observedAt:"quantity",observer:"nullable-actor",reporter:"nullable-actor"},forget:{observer:observerThreshold,reporter:reporterThreshold},read(world,{actor,event}){
  if(!reports.boundTo(world))throw Error("Foreign navigation memory authority");
  const r=projectAcceptedNavigationReport(world,reportProfile,event.id,actor),{confidence,...values}=r.values;
  return {content:{...values,observer:r.attribution==="named"?r.observer:null,reporter:r.reporter},confidence:r.confidence};
 }};
}
function createNavigationMemory({world,reports,attributionPolicy,...policy}){
 if(!reports.boundTo(world))throw Error("Foreign navigation memory authority");
 return new TypedMemory({...policy,world,bindings:[navigationReportMemoryBinding(reports,attributionPolicy)]});
}
function installNavigationMemory(scheduler,{reports,attributionPolicy,...policy}){
 if(!reports.boundTo(scheduler.world))throw Error("Foreign navigation memory authority");
 return installTypedMemory(scheduler,{...policy,bindings:[navigationReportMemoryBinding(reports,attributionPolicy)]});
}
// Recall is a potential source, never a fresh observation. Forgetting the
// origin prevents admission into a named-lineage fusion policy.
function recalledNavigationBeliefBinding(memory,reports){
 const reportProfile=reports.configuration(),memoryProfile=memory.configuration(),b=memoryProfile.bindings.find(x=>x.id===binding);
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
 if(!b||!same(b.configuration.reportProfile,reportProfile))throw Error("Incompatible navigation memory profile");
 return {id:beliefBinding,version:1,predicate,configuration:{memoryProfile,reportProfile},read(world,{actor,event}){
  if(!memory.boundTo(world)||!reports.boundTo(world))throw Error("Foreign recalled navigation authority");
  const r=memory.projectRecall(actor,event.id),v=r.content;
  if(r.binding!==binding||v.observer===null)throw Error("Recalled report lacks named source correlation");
  const original=projectAcceptedNavigationReport(world,reportProfile,r.sourceEvent,actor);
  if(original.attribution!=="named"||v.observer!==original.observer)throw Error("Invalid remembered source attribution");
  return {subject:{topologyVersion:v.topologyVersion,edge:v.edge,mode:v.mode},value:v.available,confidence:r.confidence,observedAt:v.observedAt,origin:original.origin,lineage:"observer."+v.observer,details:{node:v.node,expectedTicks:v.expectedTicks,effort:v.effort,risk:v.risk,pathKind:v.pathKind,kind:"reported",recalled:true}};
 }};
}
export {binding as navigationReportMemory,beliefBinding as recalledNavigationBelief,navigationReportMemoryBinding,createNavigationMemory,installNavigationMemory,recalledNavigationBeliefBinding};
