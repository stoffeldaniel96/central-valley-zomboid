// R1: configuration-time action contracts over the existing trusted effect registry.
// Admission flags are evidence supplied by trusted model adapters, never a replacement
// for the domain authority's final checks. No automatic COGR procedure execution.
import {reportMeaning,requestMeaning,informationContext,informationSchema,informationSchemas} from "./information-payload.mjs";
const copy=x=>JSON.parse(JSON.stringify(x));
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const record=x=>x&&typeof x==="object"&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const string=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!["constructor","prototype","__proto__"].includes(x);
const keys=(x,fields)=>record(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));
const list=(xs,label)=>{if(!Array.isArray(xs)||xs.some(x=>!string(x))||new Set(xs).size!==xs.length)throw Error("Invalid "+label);return [...xs].sort(cmp)};
const schemaTypes=new Set(["id","text","boolean","integer","quantity","tick"]);
function typed(v,t){
 if(t==="id")return string(v);
 if(t==="text")return typeof v==="string"&&v.length<=4096;
 if(t==="boolean")return typeof v==="boolean";
 return typeof v==="bigint"&&(t==="integer"||(["quantity","tick"].includes(t)&&v>=0n));
}
function compileActionContracts({corpus,registry,world=null,actorKnowledge=null,semanticSha256=null,contracts=[],enabled=[],situatedReports=false,employmentExplanations=false}){
 if(actorKnowledge!==null&&(!actorKnowledge.boundTo(world)||!actorKnowledge.compatible(corpus)))throw Error("Foreign semantic knowledge authority");
 if(semanticSha256!==null&&!/^[a-f0-9]{64}$/.test(semanticSha256))throw Error("Invalid semantic digest");
 const corpusRevision=corpus.pin().revision;
 const lifecycleRoutes=new Map();
 const byId=new Map(),enabledIds=new Set(list(enabled,"enabled actions"));
 for(const id of enabledIds)if(!corpus.action(id))throw Error("Unknown enabled action: "+id);
 if(!Array.isArray(contracts))throw Error("Invalid contracts");
 for(const raw of contracts){
  const fields=["version","action","binding","parameters","roles","conceptParameters","conceptValues","capabilities","fidelities","limitations"];
  if(raw?.version===2)fields.push("affordance","timing");
  if(!keys(raw,fields)||![1,2].includes(raw.version)||!corpus.action(raw.action)||byId.has(raw.action)||!record(raw.parameters)||Object.entries(raw.parameters).some(([k,v])=>!string(k)||!schemaTypes.has(v)))throw Error("Invalid action contract");
  const effect=registry.resolve(raw.binding,"effect"),params=Object.fromEntries(Object.entries(raw.parameters).sort(([a],[b])=>cmp(a,b)));
  if(JSON.stringify(params)!==JSON.stringify(effect.definition.inputs))throw Error("Incompatible action parameter binding");
  if(!record(raw.roles)||raw.roles.actor===undefined||Object.entries(raw.roles).some(([k,v])=>!string(k)||params[v]!=="quantity"))throw Error("Invalid action roles");
  const conceptParameters=list(raw.conceptParameters,"concept parameters");
  if(conceptParameters.some(k=>params[k]!=="id"))throw Error("Invalid concept parameter type");
  if(!record(raw.conceptValues)||Object.keys(raw.conceptValues).some(k=>!conceptParameters.includes(k)))throw Error("Invalid concept value restriction");
  const conceptValues=Object.fromEntries(Object.entries(raw.conceptValues).sort(([a],[b])=>cmp(a,b)).map(([k,vs])=>{const values=list(vs,"concept values");if(!values.length||values.some(v=>!corpus.recognizes(v)))throw Error("Unknown restricted concept");return [k,values]}));
  const capabilities=list(raw.capabilities,"capabilities"),fidelities=list(raw.fidelities,"fidelities"),limitations=list(raw.limitations,"limitations");
  if(!fidelities.length)throw Error("No action fidelity");
  let availability=null,affordance,timing;
  if(raw.version===2){
   const a=raw.affordance,t=raw.timing;
   if(!keys(a,["id","version","reader"])||!string(a.id)||a.version!==1)throw Error("Invalid affordance contract");
   availability=registry.resolve(a.reader,"reader");
   if(JSON.stringify(availability.definition.inputs)!==JSON.stringify(params)||!keys(availability.definition.outputs,["available"])||availability.definition.outputs.available!=="boolean")throw Error("Incompatible affordance reader");
   if(!keys(t,["effect","projectionMinTicks","projectionMaxTicks"])||t.effect!=="instant"||!Number.isSafeInteger(t.projectionMinTicks)||!Number.isSafeInteger(t.projectionMaxTicks)||t.projectionMinTicks<1||t.projectionMaxTicks<t.projectionMinTicks||t.projectionMaxTicks>1000000)throw Error("Unsupported action timing");
   affordance={id:a.id,version:a.version,reader:copy(a.reader),authority:availability.definition.authority};
   timing=copy(t);
  }
  const contract={version:raw.version,action:raw.action,binding:copy(raw.binding),parameters:params,roles:copy(raw.roles),conceptParameters,conceptValues,capabilities,fidelities,limitations,authority:effect.definition.authority,...(affordance?{affordance,timing}:{})};
  byId.set(raw.action,{contract,effect,availability});
 }
 function preflight({action,inputs,fidelity,actor,projectionTicks}={}){
  const known=corpus.recognizes(action),declared=!!corpus.action(action),enabled=enabledIds.has(action),row=byId.get(action);
  const base={recognized:known,declared,enabled,bound:!!row,action};
  if(!declared)return {...base,status:known?"not-action":"unknown-action"};
  if(!enabled)return {...base,status:"disabled"};
  if(!row)return {...base,status:"unbound"};
  const c=row.contract;
  if(!c.fidelities.includes(fidelity))return {...base,status:"unsupported-fidelity"};
  if(lifecycleRoutes.has(action)&&projectionTicks!==undefined&&projectionTicks!==lifecycleRoutes.get(action).duration) return {...base,status:"unsupported-projection-timing"};
  if(c.timing&&projectionTicks!==undefined&&(!Number.isSafeInteger(projectionTicks)||projectionTicks<c.timing.projectionMinTicks||projectionTicks>c.timing.projectionMaxTicks))return {...base,status:"unsupported-projection-timing"};
  if(!keys(inputs,Object.keys(c.parameters))||Object.entries(c.parameters).some(([k,t])=>!typed(inputs[k],t)))return {...base,status:"invalid-parameters"};
  if(actor!==undefined&&(typeof actor!=="bigint"||actor<0n||inputs[c.roles.actor]!==actor))return {...base,status:"actor-mismatch"};
  if(c.conceptParameters.some(k=>!corpus.recognizes(inputs[k])))return {...base,status:"unknown-concept"};
  if(Object.entries(c.conceptValues).some(([k,vs])=>!vs.includes(inputs[k])))return {...base,status:"unsupported-concept"};
  return {...base,status:"actor-context-required"};
 }
 function recognize(request={}){
  const base=preflight(request);
  if(base.status!=="actor-context-required")return base;
  const {action,inputs}=request,c=byId.get(action).contract;
  let {knowledge,capabilities}=request,recognitionEvidence;
  let extra=[];
  if(action==="cogr.common-person/concept/speak-action"&&(inputs.meaning===reportMeaning||inputs.meaning===requestMeaning&&request.contextEvents!==undefined)){
   let p;
   try{p=informationContext(world,inputs[c.roles.actor],request.contextEvents,corpusRevision,inputs.meaning)}catch{return {...base,status:"invalid-report-payload"}}
   if(p){
    if(!world||!actorKnowledge||!c.conceptValues.meaning.includes(reportMeaning))return {...base,status:"information-authority-unexamined"};
    if(!informationSchemas({situated:situatedReports,employment:employmentExplanations}).some(d=>d.id===p.schema&&d.version===p.schemaVersion))return {...base,status:"invalid-report-payload"};
    extra=informationSchema(p.schema,p.schemaVersion).concepts;
   }
  }
  if(actorKnowledge){
   const observed=actorKnowledge.evidence(inputs[c.roles.actor],{knowledge:[...new Set([action,...c.conceptParameters.map(k=>inputs[k]),...extra])],capabilities:c.capabilities});
   knowledge=observed.knowledge;capabilities=observed.capabilities;recognitionEvidence=observed.rows;
  }
  if(!(knowledge instanceof Set)||!(capabilities instanceof Set))return base;
  if(!knowledge.has(action)||c.conceptParameters.some(k=>!knowledge.has(inputs[k]))||extra.some(id=>!knowledge.has(id)))return {...base,status:"unknown-to-actor",...(recognitionEvidence?{recognitionEvidence}:{})};
  if(c.capabilities.some(x=>!capabilities.has(x)))return {...base,status:"missing-capability",...(recognitionEvidence?{recognitionEvidence}:{})};
  return {...base,status:"recognized-action",authority:c.authority,...(recognitionEvidence?{recognitionEvidence}:{})};
 }
 function inspectBase(request={}){
  const base=recognize(request);
  if(base.status!=="recognized-action")return base;
  const {perceived,available,permission}=request;
  if(perceived!==true)return {...base,status:perceived===false?"not-perceived":"perception-unexamined"};
  const row=byId.get(request.action);
  if(available===false)return {...base,status:"unavailable"};
  if(row.availability){
   if(!world)return {...base,status:"availability-unexamined"};
   const expectedRevision=world.revision,time=world.time;
   const observed=row.availability.run(Object.freeze({...request.inputs}),Object.freeze({expectedRevision,time}));
   if(world.revision!==expectedRevision||world.time!==time)throw Error("Affordance reader mutated authoritative world");
   if(!keys(observed,["available"])||typeof observed.available!=="boolean")throw Error("Invalid affordance reader result");
   if(!observed.available)return {...base,status:"unavailable",availabilitySource:row.contract.affordance.id};
  }else if(available!==true)return {...base,status:"availability-unexamined"};
  if(permission!==true)return {...base,status:permission===false?"not-permitted":"permission-unexamined"};
  return {...base,status:"eligible",...(row.availability?{availabilitySource:row.contract.affordance.id}:{})};
 }
 function inspect(request={}){
  const assessment=inspectBase(request),route=lifecycleRoutes.get(request.action);
  if(assessment.status!=="eligible"||!route)return assessment;
  const expectedRevision=world.revision,time=world.time,reason=route.admission(request);
  if(world.revision!==expectedRevision||world.time!==time)throw Error("Lifecycle admission mutated world");
  if(reason!==null&&!string(reason))throw Error("Invalid lifecycle admission result");
  return reason===null?assessment:{...assessment,status:reason};
 }
 // This is an opt-in, synchronous trusted boundary. The world/domain effect
 // still validates actual conditions, ownership and revision at commitment.
 function dispatchInternal(request,{world:actualWorld,expectedRevision,time,selected,admitted,lifecycleStart,contextEvents}={},complete=false){
  if(!world||actualWorld!==world||world.revision!==expectedRevision||world.time!==time)throw Error("Stale action boundary");
  if(request.contextEvents!==undefined){if(contextEvents!==undefined&&JSON.stringify(contextEvents)!==JSON.stringify(request.contextEvents))throw Error("Conflicting shared action context");contextEvents=request.contextEvents}
  if(contextEvents!==undefined)request={...request,contextEvents};
  const assessment=complete?inspectBase(request):inspect(request);
  if(assessment.status!=="eligible")throw Error("Action not eligible: "+assessment.status);
  if(selected!==true||admitted!==true)throw Error("Action not selected and admitted");
  const lifecycle=lifecycleRoutes.get(request.action);
  if(contextEvents!==undefined&&(!Array.isArray(contextEvents)||contextEvents.length>64||new Set(contextEvents).size!==contextEvents.length||contextEvents.some(id=>!Number.isSafeInteger(id)||id<1||id>world.eventCount)))throw Error("Invalid shared action context");
  if(lifecycle&&!complete&&contextEvents!==undefined&&contextEvents.length)throw Error("Sustained action context requires a lifecycle context binding");
  if(lifecycle&&!complete)return lifecycle.start(request,{world,expectedRevision,time,selected,admitted},assessment);
  const row=byId.get(request.action),c=row.contract;
  const sharedAction={version:1,corpusRevision,semanticSha256,action:request.action,binding:copy(c.binding),actor:request.inputs[c.roles.actor],parameters:structuredClone(request.inputs),fidelity:request.fidelity,recognition:assessment.recognitionEvidence??null,...(complete?{lifecycleStart}:{}),...(contextEvents===undefined?{}:{contextEvents:structuredClone(contextEvents)})};
  const result=row.effect.run(Object.freeze({...request.inputs}),Object.freeze({expectedRevision,time,sharedAction}));
  if(result&&typeof result.then==="function")throw Error("Action effect must be synchronous");
  return result;
 }
 function dispatch(request,boundary){return dispatchInternal(request,boundary)}
 // Trusted configuration-time routing. The completion capability is handed
 // only to the lifecycle installer; ordinary dispatch can only start work.
 function bindLifecycle({profiles,start,admission}){
  if(!Array.isArray(profiles)||!profiles.length||(typeof start!=="function"||typeof admission!=="function"))throw Error("Invalid action lifecycle");
  const local=new Map();
  for(const p of profiles){
   const row=byId.get(p?.action),d=p?.duration;
   if(!row||!enabledIds.has(p.action)||lifecycleRoutes.has(p.action)||local.has(p.action)||!Number.isSafeInteger(d)||d<1||d>1000000||row.contract.timing&&(d<row.contract.timing.projectionMinTicks||d>row.contract.timing.projectionMaxTicks))throw Error("Incompatible action lifecycle");
   local.set(p.action,{duration:d,start,admission,profile:structuredClone(p)});
  }
  for(const [id,route] of local)lifecycleRoutes.set(id,route);
  return Object.freeze({inspect:request=>{if(!local.has(request.action))throw Error("Unbound lifecycle continuation");return inspectBase(request)},complete:(request,boundary)=>{if(!local.has(request.action))throw Error("Unbound lifecycle completion");return dispatchInternal(request,boundary,true)}});
 }
 return Object.freeze({preflight,recognize,inspect,dispatch,bindLifecycle,informationDefinitions:()=>{const row=byId.get("cogr.common-person/concept/speak-action");return row?.contract.conceptValues.meaning?.includes(reportMeaning)?informationSchemas({situated:situatedReports,employment:employmentExplanations}):[]},lifecycleDefinitions:()=>[...lifecycleRoutes.entries()].sort(([a],[b])=>cmp(a,b)).map(([,r])=>structuredClone(r.profile)),boundTo:actual=>world!==null&&actual===world,definitions:()=>[...byId.keys()].sort(cmp).map(id=>copy(byId.get(id).contract)),enabled:()=>[...enabledIds].sort(cmp)});
}
export {compileActionContracts};
