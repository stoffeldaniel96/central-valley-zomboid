// Navigation knowledge and assistance are distinct from engine topology,
// physical reachability, and successful execution. All actor inputs are
// explicit modeled evidence, not omniscient access to a path cache.
import {keyedVariation} from "./model-temporal.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U,pos=x=>nat(x)&&x>0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const event=x=>x===null||Number.isSafeInteger(x)&&x>0;
const sourceKinds=["device","paper-map","person","signage","local-directions"];
const pathKinds=["established","constructed","improvised"];
const channels=["orientation","comprehension","localization","attention"];
function referenceGuidanceProfile(){return {version:1,id:"reference.navigation-guidance",recallThreshold:500000n}}
const shape=(x,keys,label)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error("Invalid "+label);return x};
function observation(o,at){
 shape(o,["edge","available","expectedTicks","effort","risk","pathKind","observedAt","sourceEvent"],"guidance observation");
 if(!token(o.edge)||typeof o.available!=="boolean"||!pos(o.expectedTicks)||!ratio(o.effort)||!ratio(o.risk)||!pathKinds.includes(o.pathKind)||!nat(o.observedAt)||o.observedAt>at||!event(o.sourceEvent))throw Error("Invalid guidance observation");
 return structuredClone(o);
}
function compileGuidance(raw=referenceGuidanceProfile()){
 const profile=structuredClone(raw);
 shape(profile,["version","id","recallThreshold"],"guidance profile");
 if(profile.version!==1||!token(profile.id)||!ratio(profile.recallThreshold))throw Error("Invalid guidance profile");
 function resolve({actor,at,seed,world,attempt,known=[],sources=[],dependencies=[],abilities}){
  if(!nat(actor)||!nat(at)||typeof seed!=="string"||!seed.length||seed.length>256||typeof world!=="string"||!world.length||world.length>256||!token(attempt)||!Array.isArray(known)||known.length>4096||!Array.isArray(sources)||sources.length>64||!Array.isArray(dependencies)||dependencies.length>256)throw Error("Invalid guidance boundary");
  shape(abilities,channels,"guidance abilities");if(channels.some(k=>!ratio(abilities[k])))throw Error("Invalid guidance abilities");
  const dep=new Map(),seen=new Set(),memory=[],assistance=[],candidates=new Map(),causes=new Set();
  const cite=x=>{if(x!==null)causes.add(x)};
  const add=(o,provenance,confidence)=>{
   const a=candidates.get(o.edge)??[];a.push({observation:o,provenance,confidence});candidates.set(o.edge,a);
  };
  for(const d of dependencies){
   shape(d,["id","available","at","sourceEvent"],"guidance dependency");
   if(!token(d.id)||dep.has(d.id)||typeof d.available!=="boolean"||!nat(d.at)||d.at>at||!event(d.sourceEvent))throw Error("Invalid guidance dependency");
   dep.set(d.id,structuredClone(d));cite(d.sourceEvent);
  }
  for(const k of known){
   shape(k,["actor","confidence","observation"],"known path");
   if(k.actor!==actor||!ratio(k.confidence))throw Error("Invalid known path owner or confidence");
   const o=observation(k.observation,at);if(seen.has(o.edge))throw Error("Duplicate known edge");seen.add(o.edge);cite(o.sourceEvent);
   const recalled=k.confidence>=profile.recallThreshold;
   memory.push({edge:o.edge,confidence:k.confidence,status:recalled?"recalled":"insufficient-recall",sourceEvent:o.sourceEvent});
   if(recalled)add(o,{kind:"known",source:null},k.confidence);
  }
  const ids=new Set();let total=0;
  for(const s of sources){
   shape(s,["id","actor","kind","accessible","accessEvent","requires","instructions"],"guidance source");
   if(!token(s.id)||ids.has(s.id)||s.actor!==actor||!sourceKinds.includes(s.kind)||typeof s.accessible!=="boolean"||!event(s.accessEvent)||!Array.isArray(s.requires)||s.requires.length>32||new Set(s.requires).size!==s.requires.length||s.requires.some(k=>!token(k))||!Array.isArray(s.instructions)||(total+=s.instructions.length)>4096)throw Error("Invalid guidance source");
   ids.add(s.id);cite(s.accessEvent);
   const missing=s.requires.filter(k=>!dep.has(k)).sort(cmp),failed=s.requires.filter(k=>dep.has(k)&&!dep.get(k).available).sort(cmp);
   const available=s.accessible&&!missing.length&&!failed.length;
   const result={id:s.id,kind:s.kind,status:!s.accessible?"inaccessible":missing.length?"dependency-unknown":failed.length?"dependency-unavailable":"available",missing,failed,accessEvent:s.accessEvent,dependencyEvidence:s.requires.filter(k=>dep.has(k)).sort(cmp).map(k=>dep.get(k)),instructions:[]};
   const instructionEdges=new Set();
   for(const i of s.instructions){
    shape(i,["observation","clarity","requirements"],"guidance instruction");
    const o=observation(i.observation,at);
    if(instructionEdges.has(o.edge)||!ratio(i.clarity)||!i.requirements||typeof i.requirements!=="object"||Array.isArray(i.requirements)||Object.keys(i.requirements).some(k=>!channels.includes(k)||!ratio(i.requirements[k])))throw Error("Invalid guidance instruction");
    instructionEdges.add(o.edge);cite(o.sourceEvent);
    if(!available){result.instructions.push({edge:o.edge,status:"source-unavailable",sourceEvent:o.sourceEvent});continue}
    // Successful translation means an instruction becomes usable for
    // planning, not that the agent knows it independently or followed it.
    const gaps=Object.fromEntries(channels.filter(k=>Object.hasOwn(i.requirements,k)).map(k=>[k,i.requirements[k]>abilities[k]?i.requirements[k]-abilities[k]:0n]));
    const gap=Object.values(gaps).reduce((a,b)=>a>b?a:b,0n);
    const likelihood=i.clarity*(U-gap)/U;
    const draw=keyedVariation({seed,world,model:profile.id,version:1,subject:String(actor),channel:"guidance."+s.id,occurrence:JSON.stringify([attempt,o.edge]),magnitude:499999n})+499999n;
    const translated=likelihood===U||draw<likelihood;
    result.instructions.push({edge:o.edge,status:translated?"translated":"translation-failed",likelihood,draw,gaps,sourceEvent:o.sourceEvent});
    if(translated)add(o,{kind:"assisted",source:s.id},likelihood);
   }
   assistance.push(result);
  }
  const selected=[];
  for(const [edge,rows] of [...candidates].sort(([a],[b])=>cmp(a,b))){
   // Latest perceived observation first; then confidence, independent
   // knowledge, and stable source ID. Conflicts remain explicit.
   rows.sort((a,b)=>cmp(b.observation.observedAt,a.observation.observedAt)||cmp(b.confidence,a.confidence)||cmp(a.provenance.kind==="known"?0:1,b.provenance.kind==="known"?0:1)||cmp(a.provenance.source??"",b.provenance.source??""));
   selected.push({edge,...rows[0],alternatives:rows.slice(1)});
  }
  return {classification:"modeled-navigation-knowledge",actor,at,profile:structuredClone(profile),memory:memory.sort((a,b)=>cmp(a.edge,b.edge)),assistance:assistance.sort((a,b)=>cmp(a.id,b.id)),selected,observations:selected.map(x=>x.observation),sourceEvents:[...causes].sort(cmp)};
 }
 return {definition:()=>structuredClone(profile),resolve};
}
// A wrapper with the same decision contract as PerceivedNavigation.
// The supplied graph can be a cached computational graph, but the actor's
// usable edge observations must come exclusively from this knowledge result.
class GuidedNavigation{
 #navigation;#guidance;
 constructor({navigation,guidance=compileGuidance()}){
  if(typeof navigation?.choose!=="function"||typeof guidance?.resolve!=="function")throw Error("Invalid guided navigation");
  this.#navigation=navigation;this.#guidance=guidance;
 }
 choose({guidance,observations=[],actor,at,...query}){
  if(!Array.isArray(observations)||observations.length||!guidance)throw Error("Guided navigation requires explicit knowledge inputs");
  const knowledge=this.#guidance.resolve({...guidance,actor,at});
  const decision=this.#navigation.choose({...query,actor,at,observations:knowledge.observations});
  const used=new Set((decision.edges??[]).map(e=>e.edge));
  const usable=knowledge.selected.filter(e=>used.has(e.edge));
  const assistanceLost=decision.previous?.blocked?.some(b=>b.reason==="no-current-observation"&&query.prior?.guidance?.selected?.some(x=>x.edge===b.edge&&x.provenance.kind==="assisted")&&!knowledge.selected.some(x=>x.edge===b.edge))??false;
  return {...decision,guidance:knowledge,knowledgeStatus:decision.status==="found"?(usable.some(x=>x.provenance.kind==="assisted")?"assisted-route":"independently-known-route"):decision.status==="work-budget"?"search-incomplete":"insufficient-usable-route-knowledge",assistanceLost,sourceEvents:[...new Set([...decision.sourceEvents,...knowledge.sourceEvents])].sort(cmp)};
 }
}
// Read actual service/device conditions at a pinned world boundary. Whether
// the actor has noticed the condition remains a separate perception contract.
function readGuidanceDependencies(world,{expectedRevision,bindings}){
 if(world.revision!==expectedRevision)throw Error("Stale guidance dependency boundary");
 if(!Array.isArray(bindings)||bindings.length>256)throw Error("Invalid guidance dependency bindings");
 const seen=new Set();
 return bindings.map(b=>{
  shape(b,["id","region","condition"],"guidance dependency binding");
  if(!token(b.id)||seen.has(b.id)||!token(b.region)||!token(b.condition))throw Error("Invalid guidance dependency binding");
  seen.add(b.id);
  const c=world.condition(b.region,b.condition);
  if(!c||typeof c.value!=="boolean")throw Error("Unknown guidance dependency condition");
  return {id:b.id,available:c.value,at:world.time,sourceEvent:c.lastEvent};
 }).sort((a,b)=>cmp(a.id,b.id));
}
export {referenceGuidanceProfile,compileGuidance,GuidedNavigation,readGuidanceDependencies};
