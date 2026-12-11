// Reference navigation predicate and two independently validated source
// bindings. Actor-beliefs is not coupled to navigation or communication.
import {ActorBeliefs,installActorBeliefs} from "./actor-beliefs.mjs";
import {recalledNavigationBeliefBinding} from "./navigation-memory.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";
const predicate="he.belief.connection-available",firsthand="he.belief.navigation-firsthand",reported="he.belief.navigation-reported",U=1000000n;
const nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U,token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const definition={id:predicate,version:1,subject:{topologyVersion:"id",edge:"id",mode:"id"},values:[false,true]};
function observation(d,at,version){
 if(d?.version!==1||d.topologyVersion!==version||!token(d.edge)||!token(d.mode)||!token(d.node)||typeof d.available!=="boolean"||!nat(d.expectedTicks)||d.expectedTicks===0n||!ratio(d.effort)||!ratio(d.risk)||!ratio(d.confidence)||!["established","constructed","improvised"].includes(d.pathKind)||!nat(at))throw Error("Invalid navigation belief observation");
 return {subject:{topologyVersion:version,edge:d.edge,mode:d.mode},value:d.available,confidence:d.confidence,observedAt:at,details:{node:d.node,expectedTicks:d.expectedTicks,effort:d.effort,risk:d.risk,pathKind:d.pathKind}};
}
function navigationBeliefBindings({discovery,reports,memory=null}){
 const topologyVersion=discovery.topologyVersion(),reportProfile=reports.configuration();
 if(reportProfile.topologyVersion!==topologyVersion)throw Error("Incompatible navigation belief topology");
 return {predicates:[structuredClone(definition)],sources:[
  {id:firsthand,version:1,predicate,configuration:{topologyVersion},read(world,{actor,event}){
   if(!discovery.boundTo(world)||event.activityId!=="reference.navigation-discovery.v1"||event.assessment)throw Error("Not firsthand discovery");
   return {...observation(event.evidence.discovery,event.at,topologyVersion),origin:event.id,lineage:"observer."+actor,details:{...observation(event.evidence.discovery,event.at,topologyVersion).details,kind:"firsthand"}};
  }},
  {id:reported,version:1,predicate,configuration:{reportProfile},read(world,{actor,event}){
   const r=projectAcceptedNavigationReport(world,reportProfile,event.id,actor);
   if(r.attribution!=="named")throw Error("Unattributed report requires an explicit source correlation model");
   const o=observation({version:1,...r.values},r.values.observedAt,topologyVersion);
   return {...o,confidence:r.confidence,origin:r.origin,lineage:"observer."+r.observer,details:{...o.details,kind:"reported"}};
  }},...(memory===null?[]:[recalledNavigationBeliefBinding(memory,reports)])
 ]};
}
function createNavigationBeliefs({world,discovery,reports,memory=null,...policy}){
 if(!discovery.boundTo(world)||!reports.boundTo(world)||memory!==null&&!memory.boundTo(world))throw Error("Foreign navigation belief authorities");
 return new ActorBeliefs({...policy,...navigationBeliefBindings({discovery,reports,memory}),world});
}
function installNavigationBeliefs(scheduler,{discovery,reports,memory=null,...policy}){
 if(!discovery.boundTo(scheduler.world)||!reports.boundTo(scheduler.world)||memory!==null&&!memory.boundTo(scheduler.world))throw Error("Foreign navigation belief authorities");
 return installActorBeliefs(scheduler,{...policy,...navigationBeliefBindings({discovery,reports,memory})});
}
// Consume a committed actor-owned evaluation, not an arbitrary caller-created
// belief object. If time or any lineage changed, evaluate again explicitly.
// This is a reference planning adapter, not a route topology or movement grant.
function navigationBeliefSource(world,beliefs,{actor,evaluation,expectedRevision}){
 if(!beliefs.boundTo(world)||world.revision!==expectedRevision||!Number.isSafeInteger(evaluation)||evaluation<1||evaluation>world.eventCount)throw Error("Invalid navigation belief source boundary");
 const e=world.events(evaluation-1,1)[0],b=e?.evidence?.beliefEvaluation,r=b?.result;
 if(e?.id!==evaluation||e.kind!=="activity"||e.activityId!=="shared.belief-evaluation.v1"||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||b?.profile!==beliefs.configuration().id||r?.actor!==actor||r.predicate!==predicate||r.at!==world.time)throw Error("Invalid or stale navigation belief evaluation");
 const now=beliefs.inspect({actor,predicate,subject:r.subject,expectedRevision});
 const canon=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 if(canon(now)!==canon(r))throw Error("Navigation belief evaluation superseded");
 if(r.status!=="supported")return null;
 const witness=r.evidence.find(x=>x.eventId===r.witness),d=witness?.details;
 if(!d)throw Error("Missing supported belief witness");
 const observation={edge:r.subject.edge,available:r.value,expectedTicks:d.expectedTicks,effort:d.effort,risk:d.risk,pathKind:d.pathKind,observedAt:witness.observedAt,sourceEvent:evaluation},confidence=r.scores[0].support;
 return {classification:"belief-derived-navigation-input",actor,mode:r.subject.mode,topologyVersion:r.subject.topologyVersion,evaluation,kind:d.kind,observation,confidence};
}
export {predicate as navigationBeliefPredicate,firsthand as firsthandNavigationBelief,reported as reportedNavigationBelief,navigationBeliefBindings,createNavigationBeliefs,installNavigationBeliefs,navigationBeliefSource};
