// Opt-in individual navigation agency for the traversal scheduler. Explicit
// scoped knowledge packets; no full graph is exposed as actor knowledge.
import {PerceivedNavigation} from "./perceived-navigation.mjs";
import {GuidedNavigation,compileGuidance,readGuidanceDependencies} from "./navigation-knowledge.mjs";
import {commitRouteDecision} from "./route-decision-history.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
function createTraversalAgency({id="reference.guided-traversal",topologyVersion,knownGraph,preference,guidanceProfile,actors,abandonAfterWaits=null}){
 if(!token(id)||!token(topologyVersion)||!Array.isArray(actors)||!actors.length||actors.length>4096||abandonAfterWaits!==null&&(!Number.isSafeInteger(abandonAfterWaits)||abandonAfterWaits<1))throw Error("Invalid traversal agency configuration");
 const navigation=new GuidedNavigation({navigation:new PerceivedNavigation({knownGraph,preference}),guidance:compileGuidance(guidanceProfile)});
 const configs=new Map();
 for(const a of actors){
  if(typeof a.actor!=="bigint"||a.actor<0n||configs.has(a.actor)||!a.guidance||!Array.isArray(a.bindings)||!Array.isArray(a.guidance.known)||!Array.isArray(a.guidance.sources))throw Error("Invalid traversal agency actor");
  configs.set(a.actor,structuredClone(a));
 }
 // Configuration is data only, pinned by the scheduler checkpoint.
 const config=structuredClone({version:1,id,topologyVersion,knownGraph,...(preference===undefined?{}:{preference}),...(guidanceProfile===undefined?{}:{guidanceProfile}),actors:[...configs.values()].sort((a,b)=>a.actor<b.actor?-1:a.actor>b.actor?1:0),abandonAfterWaits});
 return {id,configuration:()=>structuredClone(config),decide({world,expectedRevision,job,state,nodeRegions,at}){
  const actor=job.members[0].start,a=configs.get(actor);
  if(!a)throw Error("Unbound traversal agency actor");
  const guidance=structuredClone(a.guidance);
  guidance.world=world.id;
  guidance.attempt=job.id+".attempt."+state.attempts;
  guidance.dependencies=readGuidanceDependencies(world,{expectedRevision,bindings:a.bindings});
  // A failed physical attempt reveals the specific local restriction.
  // Retain it across retries of this node; do not infer global closures,
  // or erase independent route knowledge. A new observation can supersede it
  // in a future richer policy. This reference never assumes reopening unseen.
  const f=state.feedback;
  if(f){
   const e=world.events(f.eventId-1,1)[0];
   if(e?.activityId!=="reference.traversal-wait.v1"||e.evidence?.traversal?.job!==job.id||e.region!==nodeRegions.get(state.node)||e.at!==f.at||!e.evidence.traversal.alternatives.some(x=>x.edge===f.edge&&x.reason==="physical-restriction")||!e.ranges.some(r=>r.start<=actor&&actor<r.end))throw Error("Invalid traversal feedback evidence");
   const apply=o=>o.edge===f.edge?{...o,available:false,observedAt:f.at,sourceEvent:f.eventId}:o;
   guidance.known=guidance.known.map(k=>({...k,observation:apply(k.observation)}));
   guidance.sources=guidance.sources.map(s=>({...s,instructions:s.instructions.map(i=>({...i,observation:apply(i.observation)}))}));
  }
  const e=commitRouteDecision(world,{expectedRevision,navigation,topologyVersion,nodeRegions,actor,from:state.node,to:job.destination,mode:job.traveler.mode,access:a.access??[],guidance,priorEvent:state.decisionEvent,contextCauses:state.last});
  return {eventId:e.id};
 },interruption({state}){return abandonAfterWaits!==null&&state.waits>=abandonAfterWaits?"abandon":"wait"},navigation};
}
export {createTraversalAgency};
