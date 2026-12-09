// Generic bilateral encounter request/response adapter. Existing generic
// opportunity registry and motivational ranker own choice; registered
// domain handlers own effects. A forecast of relief is not a transaction.
import {discoverEncounterActors} from "./encounter-cohorts.mjs";
import {encounterPeer} from "./spatial-encounter.mjs";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const eligible=new Set(["susceptible","resistant","incubating"]);
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const activity="reference.encounter-exchange.v1";
function pressure(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length>32||Object.entries(raw).some(([k,v])=>!token(k)||!nat(v)||v>U))throw Error("Invalid encounter pressures");
 return structuredClone(raw);
}
function installEncounterExchange(scheduler,{id="reference.encounter-exchange",actors,templates,providers,priority=2,encounterContext=null,persistent=null,cohorts=[],cohortBudget=64}){
 const w=scheduler.world,people=new Map(),models=new Map(),domains=new Map(),roles=new Map();
 if(persistent!==null&&(!persistent.boundTo?.(w)||typeof persistent.prepare!=="function"||typeof persistent.read!=="function"||typeof persistent.keys!=="function"||typeof persistent.configuration!=="function"))throw Error("Invalid exchange persistent binding");
 if(encounterContext!==null&&(!encounterContext.boundTo?.(w)||typeof encounterContext.observe!=="function"||typeof encounterContext.configuration!=="function"))throw Error("Invalid exchange encounter context");
 if(!Array.isArray(cohorts)||cohorts.length>64||!Number.isSafeInteger(cohortBudget)||cohortBudget<0||cohortBudget>4096)throw Error("Invalid exchange cohort configuration");
 if(!token(id)||!Array.isArray(actors)||actors.length>4096||!Array.isArray(templates)||!templates.length||templates.length>32||!Array.isArray(providers)||providers.length>32||!Number.isSafeInteger(priority))throw Error("Invalid encounter exchange configuration");
 for(const p of providers){
  if(!token(p.id)||domains.has(p.id)||typeof p.configuration!=="function"||typeof p.capability!=="function"||typeof p.fulfill!=="function"||p.requestContext!==undefined&&typeof p.requestContext!=="function"||p.assessCapability!==undefined&&typeof p.assessCapability!=="function"||p.resolveRequest!==undefined&&typeof p.resolveRequest!=="function")throw Error("Invalid exchange provider");
  domains.set(p.id,p);
 }
 for(const t of templates){
  if(!token(t.id)||models.has(t.id)||!domains.has(t.provider)||!token(t.need)||!token(t.responseNeed)||!t.payload||typeof t.payload!=="object"||Array.isArray(t.payload)||!nat(t.expectedRelief)||t.expectedRelief>U||!nat(t.responseRelief)||t.responseRelief>U)throw Error("Invalid exchange template");
  if(t.rolePairs!==undefined&&(!Array.isArray(t.rolePairs)||!t.rolePairs.length||t.rolePairs.length>32||t.rolePairs.some(p=>!token(p?.requester)||!token(p?.responder))))throw Error("Invalid exchange role compatibility");
  if(t.responseMinimum!==undefined&&(!t.responseMinimum||typeof t.responseMinimum!=="object"||Array.isArray(t.responseMinimum)||!Object.keys(t.responseMinimum).length||Object.keys(t.responseMinimum).length>32||Object.entries(t.responseMinimum).some(([k,v])=>!token(k)||!nat(v)||v>U)))throw Error("Invalid exchange capability minimum");
  for(const [burdens,need] of [[t.requestBurdens,t.need],[t.responseBurdens,t.responseNeed]])if(burdens!==undefined&&(!burdens||typeof burdens!=="object"||Array.isArray(burdens)||Object.keys(burdens).length>32||Object.hasOwn(burdens,need)||Object.entries(burdens).some(([k,v])=>!token(k)||!nat(v)||v>U)))throw Error("Invalid exchange projected burdens");
  models.set(t.id,structuredClone(t));
 }
 for(const a of actors){
  if(!nat(a.actor)||a.actor>=w.total||w.locate(a.actor).template!=="human"||people.has(a.actor)||(encounterContext===null?typeof a.aware!=="boolean":a.aware!==undefined&&typeof a.aware!=="boolean")||!Array.isArray(a.requests)||new Set(a.requests).size!==a.requests.length||a.requests.some(k=>!models.has(k)))throw Error("Invalid exchange actor");
  if(a.pressureFields!==undefined&&(!persistent||!Array.isArray(a.pressureFields)||a.pressureFields.length>32||new Set(a.pressureFields).size!==a.pressureFields.length||a.pressureFields.some(k=>!token(k)||!persistent.keys(a.actor).includes(k)||Object.hasOwn(a.pressures??{},k))||Object.keys(a.pressures??{}).length+a.pressureFields.length>32))throw Error("Invalid persistent exchange pressures");
  people.set(a.actor,{actor:a.actor,...(a.aware===undefined?{}:{aware:a.aware}),requests:[...a.requests].sort(cmp),pressures:pressure(a.pressures??(persistent?{}:null)),...(a.pressureFields===undefined?{}:{pressureFields:[...a.pressureFields].sort(cmp)})});
 }
 for(const c of cohorts){
  if(!token(c?.role)||!token(c.group)||roles.has(c.role)||!Array.isArray(c.requests)||new Set(c.requests).size!==c.requests.length||c.requests.some(k=>!models.has(k))||(encounterContext===null?typeof c.aware!=="boolean":c.aware!==undefined&&typeof c.aware!=="boolean"))throw Error("Invalid exchange cohort");
  w.groupMembers(c.group);
  if(c.pressureFields!==undefined&&(!persistent||typeof persistent.names!=="function"||!Array.isArray(c.pressureFields)||!c.pressureFields.length||c.pressureFields.length>32||new Set(c.pressureFields).size!==c.pressureFields.length||c.pressureFields.some(k=>!token(k)||!persistent.names().includes(k)||Object.hasOwn(c.pressures??{},k))||Object.keys(c.pressures??{}).length+c.pressureFields.length>32))throw Error("Invalid persistent cohort pressures");
  roles.set(c.role,{role:c.role,group:c.group,requests:[...c.requests].sort(cmp),pressures:pressure(c.pressures??(c.pressureFields?{}:null)),...(c.pressureFields===undefined?{}:{pressureFields:[...c.pressureFields].sort(cmp)}),...(c.aware===undefined?{}:{aware:c.aware})});
 }
 const cohortProfiles=[...roles.values()].sort((a,b)=>cmp(a.role,b.role));
 function profile(contact){
  const explicit=people.get(contact.actor);if(explicit)return explicit;
  const c=roles.get(contact.role?.id);if(!c||c.group!==contact.role?.group)return null;
  const membership=w.groupMembershipBefore(c.group,contact.actor);if(!membership.member)return null;
  return {...c,actor:contact.actor,membershipEvent:membership.lastEvent};
 }
 const config={version:1,id,priority,...(roles.size?{cohorts:cohortProfiles,cohortBudget}:{}),actors:[...people.values()].sort((a,b)=>cmp(a.actor,b.actor)),templates:[...models.values()].sort((a,b)=>cmp(a.id,b.id)),...(encounterContext?{encounterContext:encounterContext.configuration()}:{}),...(persistent?{persistent:persistent.configuration()}:{}),providers:[...domains].sort(([a],[b])=>cmp(a,b)).map(([id,p])=>({id,configuration:p.configuration()}))};
 const configuration=()=>structuredClone(config);
 function local(contact){
  const a=w.locate(contact.actor),b=w.locate(contact.other);
  return a.region===contact.region&&b.region===contact.region&&[a,b].every(p=>p.template==="human"&&eligible.has(p.state));
 }
 const task=(stage,eventId,actor,at)=>({key:stage+"."+eventId+"."+actor,at,priority,payload:{stage,eventId,actor}});
 function record(actor,region,revision,causes,evidence){
  const p=w.locate(actor);
  return w.recordParticipation({expectedRevision:revision,region,activityId:activity,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled bilateral encounter evaluation",causes:[...new Set(causes)].sort(cmp),evidence:{exchange:evidence}});
 }
 function evaluate({actor,contact,actorProfile,stage,choices,revision,causes,request=null,capabilityStatus=null,perception=null,compatibility=null,capacity=null,capabilityEvidence=null,discovered=null}){
  const p=actorProfile,observed=p.pressureFields?persistent.read({actor,keys:p.pressureFields,expectedRevision:revision}):null,initial={...p.pressures,...observed?.values};
  if(observed){if(p.pressureFields.some(k=>!Object.hasOwn(observed.values,k)))throw Error("Incomplete persistent pressure observation");causes.push(...observed.causes)}
  if(Number.isSafeInteger(p.membershipEvent))causes.push(p.membershipEvent);
  // A named pressure belongs to the actor, not the provider or recipient.
  const metrics=Object.fromEntries(Object.keys(initial).map(k=>[k,{quantity:k,unit:"ratio",scale:U}]));
  const motivation={version:1,id:"reference.encounter-exchange-pressure",forces:Object.keys(initial).map(k=>({id:k,metric:k,unit:"ratio",channel:k,upper:0,scale:1})),activation:Object.keys(initial).map(k=>({force:k,above:0})),tradeoff:{channelWeights:Object.fromEntries(Object.keys(initial).map(k=>[k,1]))}};
  const registry=createOpportunityRegistry();
  for(const c of choices){
   if(!Object.hasOwn(initial,c.need))continue;
   if(Object.keys(c.burdens??{}).some(k=>!Object.hasOwn(initial,k)))continue;
   const relief=initial[c.need]<c.relief?initial[c.need]:c.relief,delta={[c.need]:-relief};
   for(const [k,v] of Object.entries(c.burdens??{}))delta[k]=v<U-initial[k]?v:U-initial[k];
   registry.register({id:c.id,discover:()=>({choices:[{id:c.id,costs:{}}],roots:{[c.id]:c.id},actions:[{id:c.id,ticks:1,minimum:{},delta,requires:[]}]}),execute:()=>c});
  }
  const limits={horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:64};
  const composed=Object.keys(initial).length?registry.compose({world:w,actor,initial,metrics,context:{encounter:contact.eventId,stage}}):{choices:[],graph:null};
  const opening={actor,at:w.time,revision,quantities:initial},subject={template:"human",state:w.locate(actor).state,tags:["scope:individual-choice"]};
  const input={actor,subject,opening,resources:[],motivation,limits,choices:composed.choices,graph:composed.graph,blocked:{}};
  const decision=Object.keys(initial).length?rankIndividualChoices(input):{actor,selected:null,complete:true,candidates:[]};
  if(!decision.complete)throw Error("Incomplete encounter exchange decision");
  const selected=decision.selected===null?null:composed.dispatch({decision,expectedRevision:revision});
  // The selected request is only an intention, and the selected response
  // is only consent to attempt fulfillment. Do not mutate pressure here.
  const evidence={version:1,stage,actor,...(p.role?{cohort:{role:p.role,group:p.group,membershipEvent:p.membershipEvent}}:{}),other:contact.other,encounter:contact.eventId,request,...(capabilityStatus===null?{}:{capabilityStatus}),...(perception?{perception,delivery:selected?{received:perception.result.outbound.received,channel:perception.result.outbound.channel}:null}:{}),...(compatibility?{compatibility}:{}),...(discovered?{discovered}:{}),...(observed?{persistentPressures:observed.observations}:{}),...(capacity?{persistentCapability:capacity}:{}),...(capabilityEvidence?{capabilityEvidence}:{}),selected:selected?.id??null,...(selected?{binding:{provider:models.get(selected.id).provider,payload:structuredClone(selected.payload??models.get(selected.id).payload)}}:{}),decision,projection:structuredClone(input),classification:"modeled-choice-not-fulfilled"};
  const e=record(actor,contact.region,revision,causes,evidence);return {event:e,selected};
 }
 scheduler.register({id,saveState:()=>({configuration:configuration()}),loadState(raw){if(canonical(raw?.configuration)!==canonical(config))throw Error("Incompatible encounter exchange checkpoint")},execute({world,time,activation,schedule}){
  const {stage,eventId,actor}=activation.payload??{};
  if(world!==w||!nat(actor)||actor>=w.total||!["request","response"].includes(stage)||activation.key!==stage+"."+eventId+"."+actor||activation.source!=="explicit"||activation.priority!==priority||!Number.isSafeInteger(eventId)||eventId<1||eventId>w.eventCount)throw Error("Invalid exchange activation");
  let request=null,contact;
  if(stage==="request")contact=encounterPeer(w,{eventId,actor});
  else{
   const e=w.events(eventId-1,1)[0],r=e?.evidence?.exchange;
   if(e?.activityId!==activity||r?.stage!=="request"||r.other!==actor||!models.has(r.selected)||e.at!==time||!e.causes.includes(r.encounter)||e.ranges?.length!==1||e.ranges[0].start!==r.actor||e.ranges[0].end!==r.actor+1n)throw Error("Invalid exchange request evidence");
   request=r;contact=encounterPeer(w,{eventId:r.encounter,actor});
   if(contact?.other!==r.actor)throw Error("Exchange counterpart mismatch");
  }
  if(!contact||contact.at!==time||!local(contact))return;
  const a=profile(contact);if(!a||!encounterContext&&!a.aware)return;
  if(encounterContext?.prepare&&!encounterContext.prepare()||persistent&&!persistent.prepare()){schedule(id,task(stage,eventId,actor,time));return}
  const revision=w.revision;
  // Cohort membership may change independently of the immutable baseline
  // scope. Missing bindings are an assessment, not zero pressure or refusal.
  const missing=a.pressureFields?.filter(k=>!persistent.keys(actor).includes(k))??[];
  if(missing.length){
   const p=w.locate(actor);w.recordAssessment({expectedRevision:revision,region:p.region,activityId:"reference.encounter-binding-blocked",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Persistent pressure binding unavailable",causes:[...new Set([contact.eventId,...(stage==="response"?[eventId]:[]),a.membershipEvent].filter(Number.isSafeInteger))].sort(cmp),evidence:{stage,actor,encounter:contact.eventId,missing,cohort:a.role?{role:a.role,group:a.group}:null,classification:"missing-model-binding-not-decision"}});return;
  }
  const perception=encounterContext?.observe({eventId:contact.eventId,actor,expectedRevision:revision})??null;
  const contextCauses=perception?.causes??[];
  if(perception&&stage==="request"&&!perception.result.aware){
   const p=w.locate(actor);w.recordAssessment({expectedRevision:revision,region:p.region,activityId:"reference.encounter-context-blocked",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled contact not noticed by requester",causes:[contact.eventId,...contextCauses],evidence:{encounterContext:perception,stage,reason:"not-aware"}});return;
  }
  if(perception&&stage==="response"&&request.delivery?.received!==true)return;
  if(stage==="request"){
   // Requesters only know a category is requestable, not the other
   // person's private knowledge/capacity. No responder capability read.
   const choices=[],causes=[eventId,...contextCauses],compatibility=[],discovered=[];
   for(const k of a.requests){
    const t=models.get(k),provider=domains.get(t.provider);
    const compatible=t.rolePairs===undefined||t.rolePairs.some(p=>p.requester===contact.role?.id&&p.responder===contact.otherRole?.id);
    if(t.rolePairs!==undefined)compatibility.push({id:k,compatible,requesterRole:contact.role?.id??null,responderRole:contact.otherRole?.id??null});
    if(!compatible)continue;
    const resolved=provider.resolveRequest?provider.resolveRequest({world:w,actor,payload:structuredClone(t.payload),contact:structuredClone(contact),expectedRevision:revision}):{payload:t.payload,causes:[]};
    if(w.revision!==revision)throw Error("Request resolution mutated world");
    if(resolved===null)continue;
    if(!resolved.payload||typeof resolved.payload!=="object"||Array.isArray(resolved.payload)||!Array.isArray(resolved.causes)||resolved.causes.length>64||resolved.causes.some(i=>!Number.isSafeInteger(i)||i<1||i>w.eventCount))throw Error("Invalid resolved request evidence");
    causes.push(...resolved.causes);
    const opening=provider.requestContext?provider.requestContext({world:w,actor,payload:structuredClone(resolved.payload),contact:structuredClone(contact),expectedRevision:revision}):{causes:[]};
    if(w.revision!==revision)throw Error("Request context mutated world");
    if(opening===null)continue;
    if(!Array.isArray(opening.causes)||opening.causes.length>64||opening.causes.some(i=>!Number.isSafeInteger(i)||i<1||i>w.eventCount))throw Error("Invalid request context evidence");
    causes.push(...opening.causes);if(provider.resolveRequest)discovered.push({id:t.id,payload:structuredClone(resolved.payload),causes:[...new Set([...resolved.causes,...opening.causes])].sort(cmp)});choices.push({id:t.id,...(provider.resolveRequest?{payload:structuredClone(resolved.payload)}:{}),need:t.need,relief:t.expectedRelief,...(t.requestBurdens?{burdens:t.requestBurdens}:{})});
   }
   const {event,selected}=evaluate({actor,contact,actorProfile:a,stage,choices,revision,causes,perception,compatibility:compatibility.length?compatibility:null,discovered:discovered.length?discovered:null});
   if(selected&&(!perception||perception.result.outbound.received)&&profile(encounterPeer(w,{eventId:contact.eventId,actor:contact.other})))schedule(id,task("response",event.id,contact.other,time));
  }else{
   const t=models.get(request.selected),provider=domains.get(t.provider);
   if(request.binding?.provider!==t.provider||!request.binding.payload||!provider.resolveRequest&&canonical(request.binding.payload)!==canonical(t.payload))throw Error("Invalid exchange request binding");
   const context={world:w,requester:contact.other,responder:actor,payload:structuredClone(request.binding.payload),encounter:contact.eventId,requestEvent:eventId,expectedRevision:revision};
   const minimum=t.responseMinimum,observed=minimum&&persistent?persistent.read({actor,keys:Object.keys(minimum),expectedRevision:revision}):null;
   const capacity=minimum?{minimum,observations:observed?.observations??[],admitted:Object.entries(minimum).every(([k,v])=>observed&&Object.hasOwn(observed.values,k)&&observed.values[k]>=v)}:null;
   const assessment=capacity&&!capacity.admitted||!provider.assessCapability?null:provider.assessCapability(context);
   if(assessment!==null&&(!Object.hasOwn(assessment,"capability")||!Array.isArray(assessment.causes)||assessment.causes.length>64||assessment.causes.some(i=>!Number.isSafeInteger(i)||i<1||i>w.eventCount)||!assessment.evidence||typeof assessment.evidence!=="object"))throw Error("Invalid domain capability assessment");
   const capability=capacity&&!capacity.admitted?null:assessment?assessment.capability:provider.capability(context);
   if(w.revision!==revision)throw Error("Capability preview mutated world");
   const choices=capability===null?[]:[{id:t.id,...(provider.resolveRequest?{payload:structuredClone(context.payload)}:{}),need:t.responseNeed,relief:t.responseRelief,...(t.responseBurdens?{burdens:t.responseBurdens}:{})}];
   const {event,selected}=evaluate({actor,contact,actorProfile:a,stage,choices,revision,causes:[contact.eventId,eventId,...contextCauses,...(observed?.causes??[]),...(assessment?.causes??[])],request:eventId,perception,capacity,capabilityEvidence:assessment?.evidence??null,capabilityStatus:capacity&&!capacity.admitted?"persistent-minimum-not-met":capability===null?"unavailable":"available"});
   if(selected&&(!perception||perception.result.outbound.received)){
    // Separate effect authority; existing response is not evidence of
    // successful fulfillment. Trusted provider must revalidate admission.
    provider.fulfill({...context,expectedRevision:w.revision,responseEvent:event.id,capability:structuredClone(capability)});
   }
  }
 }});
 return {configuration,dispatch({world,time,eventId,schedule}){
  if(world!==w||time!==w.time)throw Error("Invalid exchange dispatch");
  for(const actor of [...people.keys()].sort(cmp))if(people.get(actor).requests.length&&encounterPeer(w,{eventId,actor}))schedule(id,task("request",eventId,actor,time));
  if(roles.size){const d=discoverEncounterActors(w,{eventId,profiles:cohortProfiles,excluded:[...people.keys()],limit:cohortBudget});for(const actor of d.actors)schedule(id,task("request",eventId,actor,time))}
 }};
}
// Existing availability evidence authority. No private source data in a
// request; the responder selects a source only at their response boundary.
function availabilityReportProvider({ledger,id="reference.availability-report"}){
 return {id,configuration:()=>ledger.configuration(),capability({requester,responder,payload}){return ledger.reportCapability({from:responder,to:requester,topic:payload.topic})},fulfill({requester,responder,payload,capability,expectedRevision,encounter,requestEvent,responseEvent}){
  return ledger.share({from:responder,to:requester,topic:payload.topic,sourceEvent:capability.sourceEvent},{expectedRevision,causes:[encounter,requestEvent,responseEvent]});
 }};
}
export {installEncounterExchange,availabilityReportProvider};
