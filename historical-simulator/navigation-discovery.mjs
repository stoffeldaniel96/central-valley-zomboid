import {validateSharedAction} from "./shared-semantic-evidence.mjs";
// Sparse navigation discovery over a shared, versioned global graph.
// Only local candidate connections can be surveyed. A discovery is an
// observed planning fact, not evidence of completed traversal.
import {NavigationGraph} from "./navigation.mjs";
import {inspectSituatedAffordance} from "./situated-affordances.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U,pos=x=>nat(x)&&x>0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const id=x=>Number.isSafeInteger(x)&&x>0;
const living=new Set(["susceptible","resistant","incubating","ill"]);
const activityId="reference.navigation-discovery.v1";
const has=(e,actor)=>e.ranges?.some(r=>r.start<=actor&&actor<r.end);
const clone=x=>structuredClone(x);
const key=(edge,mode)=>JSON.stringify([edge,mode]);
class NavigationDiscovery{
 #world;#graph;#version;#nodes=new Map();#edges=new Map();#candidates=new Map();#out=new Map();#knowledge=new Map();#cursor=0;
 constructor({world,globalGraph,topologyVersion,nodes,candidates}){
  if(!world||!token(topologyVersion)||!Array.isArray(nodes)||!Array.isArray(candidates)||candidates.length>1000000)throw Error("Invalid discovery configuration");
  this.#world=world;this.#graph=new NavigationGraph(globalGraph);this.#version=topologyVersion;
  const g=this.#graph.definition(),known=new Set(g.nodes.map(n=>n.id));
  for(const n of nodes){
   if(!known.has(n.id)||!token(n.region)||this.#nodes.has(n.id)||world.summary(n.region).children.length)throw Error("Invalid discovery node binding");
   this.#nodes.set(n.id,n.region);
  }
  for(const e of g.edges)this.#edges.set(e.id,e);
  for(const c of candidates){
   const e=this.#edges.get(c.edge);
   if(!e||this.#candidates.has(c.edge)||!this.#nodes.has(e.from)||!this.#nodes.has(e.to)||!["established","constructed","improvised"].includes(c.pathKind)||!ratio(c.effort)||!ratio(c.risk)||!ratio(c.confidence)||typeof c.visible!=="boolean")throw Error("Invalid discovery candidate");
   if(c.condition!==null&&(!token(c.condition?.region)||!token(c.condition?.id)||!world.condition(c.condition.region,c.condition.id)))throw Error("Invalid discovery condition");
   if(c.engineering!==null&&(!c.condition||!token(c.engineering?.activityId)))throw Error("Invalid engineering binding");
   this.#candidates.set(c.edge,clone(c));const list=this.#out.get(e.from)??[];list.push(e.id);this.#out.set(e.from,list);
  }
  for(const list of this.#out.values())list.sort(cmp);
 }
 boundTo(world){return world===this.#world}
 topologyVersion(){return this.#version}
 configuration(){return {version:1,topologyVersion:this.#version,globalGraph:this.#graph.definition(),nodes:[...this.#nodes].sort(([a],[b])=>cmp(a,b)).map(([id,region])=>({id,region})),candidates:[...this.#candidates.values()].sort((a,b)=>cmp(a.edge,b.edge)).map(clone)}}
 #actor(actor,node){
  const w=this.#world;
  if(!nat(actor)||actor>=w.total||!this.#nodes.has(node))throw Error("Invalid discovery actor or node");
  const p=w.locate(actor);
  if(p.template!=="human"||!living.has(p.state)||p.region!==this.#nodes.get(node))throw Error("Discovery requires actual local actor");
  return p;
 }
 #ready(revision){if(this.#world.revision!==revision)throw Error("Stale discovery revision");if(this.#cursor!==this.#world.eventCount)throw Error("Discovery projection requires synchronization")}
 // A bounded local survey exposes only configured visible outbound
 // candidates, never an unrestricted global path or unseen future edges.
 local({actor,node,expectedRevision,offset=0,limit=32}){
  this.#ready(expectedRevision);this.#actor(actor,node);
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>128)throw Error("Invalid discovery survey budget");
  const edges=this.#out.get(node)??[],end=Math.min(edges.length,offset+limit);
  const candidates=[];
  for(let i=offset;i<end;i++){
   const edge=edges[i],c=this.#candidates.get(edge);
   if(c.visible)candidates.push({edge,to:this.#edges.get(edge).to,pathKind:c.pathKind,engineering:c.engineering!==null});
  }
  return {classification:"local-discovery-opportunities",actor,node,candidates,nextOffset:end<edges.length?end:null,work:Math.max(0,end-offset)};
 }
 // Targeted counterpart to local(). A known edge cue can be matched to
 // a visible local affordance without resolving its condition or endpoints
 // elsewhere. The caller still supplies a separate perception decision.
 localSubject({actor,edge,mode,expectedRevision}){
  this.#ready(expectedRevision);
  const node=this.#edges.get(edge)?.from;
  return this.assessObservation({actor,node,edge,mode,expectedRevision}).available?{node,edge,mode}:null;
 }
 // Authority-side availability of a targeted observation, not availability
 // of traversal itself. A blocked connection can still be observed.
 assessObservation({actor,node,edge,mode,expectedRevision}){
  this.#ready(expectedRevision);
  const w=this.#world,e=this.#edges.get(edge),c=this.#candidates.get(edge);
  if(!nat(actor)||actor>=w.total||!this.#nodes.has(node)||!e||!c?.visible||e.from!==node||!token(mode))return {available:false};
  // The survey itself is locally available even when traversal is blocked.
  return {available:inspectSituatedAffordance(w,{actor,region:this.#nodes.get(node),states:[...living],expectedRevision}).available};
 }
 observe({actor,node,edge,mode,expectedRevision,sharedAction=null}){
  this.#ready(expectedRevision);const w=this.#world,p=this.#actor(actor,node),e=this.#edges.get(edge),c=this.#candidates.get(edge);
  if(!e||!c?.visible||e.from!==node||!token(mode))throw Error("Connection is not locally discoverable");
  const condition=c.condition===null?{value:true,lastEvent:null}:w.condition(c.condition.region,c.condition.id);
  const available=condition.value&&e.modes.includes(mode)&&e.capacity>0n;
  const prior=this.#knowledge.get(actor)?.get(key(edge,mode));
  const evidence={version:1,topologyVersion:this.#version,node,edge,mode,confidence:c.confidence,available,expectedTicks:e.ticks,effort:c.effort,risk:c.risk,pathKind:c.pathKind,conditionEvent:condition.lastEvent,previous:prior?.eventId??null};
  const shared=validateSharedAction(w,sharedAction,{action:"cogr.common-person/concept/observe-action",binding:{id:"he.navigation.observe-local-connection",version:1},actor,parameters:{actor,node,edge,mode}});
  const causes=[...new Set([condition.lastEvent,prior?.eventId??null,...shared.causes].filter(id))].sort((a,b)=>a-b);
  const event=w.recordParticipation({expectedRevision,region:p.region,activityId,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled local navigation survey",causes,evidence:{discovery:evidence,...(shared.evidence===null?{}:{sharedAction:shared.evidence})}});
  this.sync({budget:1});return event;
 }
 sync({budget=10000}={}){
  if(!Number.isSafeInteger(budget)||budget<0||budget>100000)throw Error("Invalid discovery sync budget");
  const w=this.#world,page=w.events(this.#cursor,budget);
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Discovery event gap");
   if(e.kind==="activity"&&e.activityId===activityId){
    const d=e.evidence?.discovery;
    // Other topology versions are a different namespace.
    if(d?.topologyVersion===this.#version){
     const c=this.#candidates.get(d.edge),edge=this.#edges.get(d.edge),actor=e.ranges?.[0]?.start;
     if(d.version!==1||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||!nat(actor)||e.ranges[0].end!==actor+1n||!c?.visible||edge.from!==d.node||e.region!==this.#nodes.get(d.node)||!token(d.mode)||typeof d.available!=="boolean"||!pos(d.expectedTicks)||!ratio(d.confidence)||!ratio(d.effort)||!ratio(d.risk)||d.pathKind!==c.pathKind||d.conditionEvent!==null&&(!id(d.conditionEvent)||d.conditionEvent>=e.id||!e.causes.includes(d.conditionEvent)))throw Error("Invalid discovery history");
     const map=this.#knowledge.get(actor)??new Map(),prior=map.get(key(d.edge,d.mode));
     if(d.previous!==(prior?.eventId??null)||d.previous!==null&&!e.causes.includes(d.previous))throw Error("Invalid discovery chronology");
     map.set(key(d.edge,d.mode),{eventId:e.id,mode:d.mode,known:{actor,confidence:d.confidence,observation:{edge:d.edge,available:d.available,expectedTicks:d.expectedTicks,effort:d.effort,risk:d.risk,pathKind:d.pathKind,observedAt:e.at,sourceEvent:e.id}}});this.#knowledge.set(actor,map);
    }
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===w.eventCount,work:page.length};
 }
 // Indexed single observation lookup; no scan of all actor knowledge.
 knownObservation(actor,{edge,mode}={}){
  if(this.#cursor!==this.#world.eventCount)throw Error("Discovery projection requires synchronization");
  if(!nat(actor)||actor>=this.#world.total||!token(edge)||!token(mode))throw Error("Invalid discovery knowledge query");
  const row=this.#knowledge.get(actor)?.get(key(edge,mode));
  return row?clone(row.known):null;
 }
 knowledge(actor,{mode}={}){
  if(this.#cursor!==this.#world.eventCount)throw Error("Discovery projection requires synchronization");
  if(!nat(actor)||actor>=this.#world.total||!token(mode))throw Error("Invalid discovery knowledge query");
  return [...(this.#knowledge.get(actor)?.values()??[])].filter(x=>x.mode===mode).map(x=>clone(x.known)).sort((a,b)=>cmp(a.observation.edge,b.observation.edge));
 }
 // Authority-only snapshot for the global planner. This must never be
 // supplied directly as an actor's perceived observation set.
 physicalSnapshot({expectedRevision}){
  this.#ready(expectedRevision);
  const changes=[];
  for(const c of this.#candidates.values())if(c.condition){
   const condition=this.#world.condition(c.condition.region,c.condition.id);
   changes.push({edge:c.edge,open:condition.value,...(condition.lastEvent===null?{}:{sourceEvent:condition.lastEvent})});
  }
  return {revision:expectedRevision,changes:changes.sort((a,b)=>cmp(a.edge,b.edge))};
 }
 // Engineering is a global condition delta on a predeclared potential
 // connection. This is explicit admission of externally completed work,
 // not an autonomous construction or arbitrary topology mutation.
 engineer({actor,node,edge,mode="walk",workEvent,expectedRevision}){
  this.#ready(expectedRevision);const w=this.#world,p=this.#actor(actor,node),c=this.#candidates.get(edge),e=this.#edges.get(edge);
  if(!c?.engineering||!c.condition||e.from!==node||!id(workEvent)||workEvent>w.eventCount)throw Error("Invalid route engineering admission");
  const discovered=this.#knowledge.get(actor)?.get(key(edge,mode)),work=w.events(workEvent-1,1)[0],condition=w.condition(c.condition.region,c.condition.id);
  if(!discovered||discovered.known.observation.available||workEvent<=discovered.eventId||work?.kind!=="activity"||work.assessment||work.activityId!==c.engineering.activityId||work.region!==p.region||!has(work,actor)||!work.causes?.includes(discovered.eventId)||condition.value)throw Error("Route engineering requires local discovery and completed work evidence");
  const event=w.setCondition({region:c.condition.region,id:c.condition.id,value:true,reason:"Admitted engineered route connection",causes:[discovered.eventId,workEvent],evidence:{engineering:{version:1,topologyVersion:this.#version,edge,actor,node,workEvent,discovery:discovered.eventId}}});
  this.sync({budget:1});return event;
 }
}
function mergeDiscoveredKnowledge(base,discovered){
 const byEdge=new Map();
 for(const k of [...base,...discovered]){
  const old=byEdge.get(k.observation.edge);
  if(!old||k.observation.observedAt>old.observation.observedAt||k.observation.observedAt===old.observation.observedAt&&(k.observation.sourceEvent??0)>(old.observation.sourceEvent??0))byEdge.set(k.observation.edge,k);
 }
 return [...byEdge.values()].sort((a,b)=>cmp(a.observation.edge,b.observation.edge)).map(clone);
}
export {NavigationDiscovery,mergeDiscoveredKnowledge};
