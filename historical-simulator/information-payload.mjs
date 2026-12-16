// HE-owned typed information schema registry. The shared COGR concepts
// identify what must be recognized; this is not a COGR payload wire ABI.
// Reference schemas are explicitly versioned and retain source observations
// rather than silently consulting the current objective world.
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n,eid=x=>Number.isSafeInteger(x)&&x>0;
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x),cmp=(a,b)=>a<b?-1:a>b?1:0;
const ratio=x=>nat(x)&&x<=1000000n,pos=x=>nat(x)&&x>0n;
const reportMeaning="cogr.common-person/concept/report",requestMeaning="cogr.common-communication/concept/request",navigationReportSchema="he.information.navigation-observation",navigationQuestionSchema="he.information.navigation-question";
const definition=Object.freeze({id:navigationReportSchema,version:1,intent:reportMeaning,concepts:["cogr.common-local-movement/concept/direct-route","cogr.common-spatial/concept/location"],sourceActivity:"reference.navigation-discovery.v1",relayPolicy:{payloadVersions:[1,2],maximumHops:8,attribution:["named","withheld"],alterable:["available","expectedTicks"],confidence:"nonincreasing"},fields:{topologyVersion:"id",node:"id",edge:"id",mode:"id",available:"boolean",expectedTicks:"positive",effort:"ratio",risk:"ratio",confidence:"ratio",pathKind:"path-kind",observedAt:"tick"}});
const questionDefinition=Object.freeze({id:navigationQuestionSchema,version:1,intent:requestMeaning,concepts:[...definition.concepts],sourceActivity:null,fields:{topologyVersion:"id",node:"id",edge:"id",mode:"id"}});
const situatedReportSchema="he.information.situated-site";
const situatedDefinition=Object.freeze({id:situatedReportSchema,version:1,intent:reportMeaning,concepts:["cogr.common-spatial/concept/location"],sourceActivity:"shared.situated-discovery.v1",fields:{profile:"id",site:"id",region:"id",kind:"id",observedAt:"tick"}});
// An explanation is an assertion by a person, not a sourced objective fact.
const employmentExplanationSchema="he.information.employment-explanation";
const employmentDefinition=Object.freeze({id:employmentExplanationSchema,version:1,intent:reportMeaning,concepts:[],sourceActivity:null,fields:{agreement:"event",due:"tick",reason:"employment-claim"}});
const employmentReasons=["unable-to-attend","unable-to-complete","other-commitment","personal-circumstance","declined-to-attend"];
const validators={event:eid,"employment-claim":x=>employmentReasons.includes(x),id:token,boolean:x=>typeof x==="boolean",positive:pos,ratio,tick:nat,"path-kind":x=>["established","constructed","improvised"].includes(x)};
const definitions=new Map([[definition.id,definition],[questionDefinition.id,questionDefinition]]);
function informationSchemas({situated=false,employment=false}={}){return [...definitions.values(),...(situated?[situatedDefinition]:[]),...(employment?[employmentDefinition]:[])].map(clone)}
function informationSchema(id,version){const d=id===situatedReportSchema?situatedDefinition:id===employmentExplanationSchema?employmentDefinition:definitions.get(id);return d?.version===version?clone(d):null}
function validateFields(def,values){
 if(!exact(values,Object.keys(def.fields))||Object.entries(def.fields).some(([k,t])=>!validators[t]?.(values[k])))throw Error("Invalid typed information fields");
 return clone(values);
}
function event(world,id){if(!eid(id)||id>world.eventCount)throw Error("Invalid information source event");const e=world.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing information source");return e}
function owned(e,actor){return e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===actor&&e.ranges[0].end===actor+1n}
function sourceValues(world,actor,sourceEvent,def){
 const e=event(world,sourceEvent),d=e.evidence?.discovery;
 if(def.id===situatedReportSchema){const s=e.evidence?.situatedDiscovery;if(!owned(e,actor)||!e.assessment||e.activityId!==def.sourceActivity||s?.version!==1||s.actor!==actor||s.region!==e.region)throw Error("Information source is not an actor-owned situated discovery");return validateFields(def,{profile:s.profile,site:s.site,region:s.region,kind:s.kind,observedAt:e.at});}
 if(def.id!==navigationReportSchema||!owned(e,actor)||e.assessment||e.activityId!==def.sourceActivity||d?.version!==1)throw Error("Information source is not an actor-owned navigation observation");
 return validateFields(def,Object.fromEntries(Object.keys(def.fields).map(k=>[k,k==="observedAt"?e.at:d[k]])));
}
function explanationBasis(world,actor,id,values){
 if(id===null)return;
 const e=event(world,id),r=e.evidence;
 if(!owned(e,actor)||!e.assessment||e.activityId!=="employment.shift-interrupted.v1"||r?.version!==1||r.contract!==values.agreement||r.workBoundary!==values.due||values.reason!=="unable-to-complete")throw Error("Invalid employee explanation basis");
}
function sameValues(a,b){return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k]===v)}
function validateKnowledgeRows(world,actor,rows,concepts,before){
 if(!Array.isArray(rows)||rows.length!==concepts.length||new Set(rows.map(r=>r?.id)).size!==concepts.length)throw Error("Invalid information recognition evidence");
 const causes=[];
 for(const r of rows){
  if(!exact(r,["kind","id","known","sourceEvent","cohort"])||r.kind!=="concept"||!concepts.includes(r.id)||r.known!==true)throw Error("Unrecognized information schema concept");
  if(r.sourceEvent===null){if(!token(r.cohort))throw Error("Missing information recognition provenance");continue}
  if(r.cohort!==null||!eid(r.sourceEvent)||r.sourceEvent>=before)throw Error("Invalid information recognition source");
  const e=event(world,r.sourceEvent),k=e.evidence?.semanticKnowledge;
  if(!owned(e,actor)||!e.assessment||e.activityId!=="shared.semantic-knowledge.v1"||k?.actor!==actor||k.kind!=="concept"||k.id!==r.id||!k.known)throw Error("Invalid information recognition source");
  causes.push(r.sourceEvent);
 }
 return causes;
}
const maxRelayHops=8;
function projectInformationPayload(world,id,depth=0){
 if(depth>maxRelayHops)throw Error("Information relay depth limit");
 const e=event(world,id),p=e.evidence?.informationPayload;
 if(!p||!exact(p,["version","schema","schemaVersion","actor","corpusRevision","sourceEvent","values","recognition",...(p?.version===2?["relay"]:[])])||![1,2].includes(p.version)||!nat(p.actor)||!owned(e,p.actor)||!e.assessment||e.activityId!=="shared.information-payload.v1"||! /^[a-f0-9]{40}$/.test(p.corpusRevision)||!(p.sourceEvent===null||eid(p.sourceEvent)&&p.sourceEvent<id&&e.causes.includes(p.sourceEvent)))throw Error("Invalid information payload record");
 const def=informationSchema(p.schema,p.schemaVersion);
 if(!def)throw Error("Unknown information payload schema");
 const values=validateFields(def,p.values);
 if(p.version===2){
  if(p.schema!==navigationReportSchema||p.sourceEvent===null)throw Error("Invalid relay payload schema");
  const source=relaySource(world,p.actor,p.sourceEvent,depth+1);
  const expected=relayValues(source,p.relay);
  if(p.corpusRevision!==source.parent.corpusRevision||!sameValues(values,expected)||values.observedAt>e.at)throw Error("Invalid relayed information values");
 }else if(def.id===employmentExplanationSchema){
  explanationBasis(world,p.actor,p.sourceEvent,values);
 }else if(def.sourceActivity!==null){
  if(p.sourceEvent===null)throw Error("Missing information source observation");
  const expected=sourceValues(world,p.actor,p.sourceEvent,def);
  if(!sameValues(values,expected)||values.observedAt>e.at)throw Error("Information payload differs from its source observation");
 }else if(p.sourceEvent!==null)throw Error("Question cannot assert an observed fact");
 const links=validateKnowledgeRows(world,p.actor,p.recognition,[def.intent,...def.concepts],id);
 if(links.some(x=>!e.causes.includes(x)))throw Error("Missing information recognition cause");
 return {eventId:id,at:e.at,...clone(p)};
}
// The only reference producer uses the sender's own indexed discovery
// projection. No arbitrary source event, current condition or route cache.
function prepareNavigationReport({world,knowledge,discovery,actor,edge,mode,expectedRevision}){
 if(world.revision!==expectedRevision||!knowledge?.boundTo(world)||!discovery?.boundTo(world))throw Error("Invalid information preparation boundary");
 const person=world.locate(actor);
 if(person.template!=="human"||!["susceptible","resistant","incubating","ill"].includes(person.state))throw Error("Ineligible information author");
 const observed=discovery.knownObservation(actor,{edge,mode});
 if(!observed)throw Error("No actor-owned navigation observation");
 const def=definition,sourceEvent=observed.observation.sourceEvent,values=sourceValues(world,actor,sourceEvent,def);
 const required=[reportMeaning,...def.concepts],recognition=knowledge.evidence(actor,{knowledge:required}).rows;
 const links=validateKnowledgeRows(world,actor,recognition,required,world.eventCount+1);
 const informationPayload={version:1,schema:def.id,schemaVersion:def.version,actor,corpusRevision:knowledge.configuration().source.revision,sourceEvent,values,recognition};
 return world.recordAssessment({expectedRevision,region:person.region,activityId:"shared.information-payload.v1",template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Prepared source-linked navigation report",causes:[...new Set([sourceEvent,...links])].sort((a,b)=>a-b),evidence:{informationPayload}});
}
function prepareSituatedReport({world,knowledge,discovery,actor,site,expectedRevision}){
 if(world.revision!==expectedRevision||!knowledge?.boundTo(world)||!discovery?.boundTo(world))throw Error("Invalid situated report boundary");
 const person=world.locate(actor),known=discovery.known(actor,site);
 if(!known)throw Error("No actor-owned situated discovery");
 if(person.template!=="human"||!["susceptible","resistant","incubating","ill"].includes(person.state))throw Error("Ineligible information author");
 const def=situatedDefinition,sourceEvent=known.event,values=sourceValues(world,actor,sourceEvent,def),required=[def.intent,...def.concepts],recognition=knowledge.evidence(actor,{knowledge:required}).rows;
 const links=validateKnowledgeRows(world,actor,recognition,required,world.eventCount+1),informationPayload={version:1,schema:def.id,schemaVersion:1,actor,corpusRevision:knowledge.configuration().source.revision,sourceEvent,values,recognition};
 return world.recordAssessment({expectedRevision,region:person.region,activityId:"shared.information-payload.v1",template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Prepared source-linked situated site report",causes:[...new Set([sourceEvent,...links])].sort(cmp),evidence:{informationPayload}});
}
// The calendar validates the agreed occurrence and speaker identity, not
// whether their asserted reason is true. A basis is optional; where present
// it identifies a retained personal interruption, not a recipient belief.
function prepareEmploymentExplanation({world,knowledge,obligations,actor,agreement,due,reason,basis=null,expectedRevision}){
 if(world.revision!==expectedRevision||!knowledge?.boundTo(world)||!obligations)throw Error("Invalid employment explanation boundary");
 const duty=obligations.calendar({contract:agreement,party:actor});
 if(duty.obligor!==actor||typeof due!=="bigint"||due<duty.firstDue||due>=duty.until||(due-duty.firstDue)%duty.every!==0n)throw Error("Explanation requires an employee's agreed duty occurrence");
 const person=world.locate(actor);
 if(person.template!=="human"||!["susceptible","resistant","incubating","ill"].includes(person.state))throw Error("Ineligible explanation author");
 const def=employmentDefinition,values=validateFields(def,{agreement,due,reason});
 explanationBasis(world,actor,basis,values);
 const required=[def.intent,...def.concepts],recognition=knowledge.evidence(actor,{knowledge:required}).rows;
 const links=validateKnowledgeRows(world,actor,recognition,required,world.eventCount+1);
 const informationPayload={version:1,schema:def.id,schemaVersion:def.version,actor,corpusRevision:knowledge.configuration().source.revision,sourceEvent:basis,values,recognition};
 return world.recordAssessment({expectedRevision,region:person.region,activityId:"shared.information-payload.v1",template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Prepared employee assertion about agreed duty",causes:[...new Set([...links,...(basis===null?[]:[basis])])].sort(cmp),evidence:{informationPayload}});
}
// A query identifies a locally perceived candidate, without observing its
// state. The configured model supplies attention to that candidate; the
// discovery authority validates that the candidate is actually visible.
function prepareNavigationQuestion({world,knowledge,discovery,actor,node,edge,mode,perceived,expectedRevision}){
 if(world.revision!==expectedRevision||!knowledge?.boundTo(world)||!discovery?.boundTo(world)||perceived!==true)throw Error("Invalid information question boundary");
 const person=world.locate(actor);
 if(person.template!=="human"||!["susceptible","resistant","incubating","ill"].includes(person.state)||!discovery.assessObservation({actor,node,edge,mode,expectedRevision}).available)throw Error("Question requires a locally perceived connection");
 const def=questionDefinition,values=validateFields(def,{topologyVersion:discovery.topologyVersion(),node,edge,mode}),required=[def.intent,...def.concepts];
 const recognition=knowledge.evidence(actor,{knowledge:required}).rows,links=validateKnowledgeRows(world,actor,recognition,required,world.eventCount+1);
 const informationPayload={version:1,schema:def.id,schemaVersion:def.version,actor,corpusRevision:knowledge.configuration().source.revision,sourceEvent:null,values,recognition};
 return world.recordAssessment({expectedRevision,region:person.region,activityId:"shared.information-payload.v1",template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Prepared local navigation information question",causes:links,evidence:{informationPayload}});
}
// Validate a bounded, strictly descending chain of actual accepted reports.
// Avoid recursion through projectSharedAction, which itself projects payloads.
function relaySource(world,actor,acceptance,depth){
 const e=event(world,acceptance),r=e.evidence?.navigationReport;
 if(!owned(e,actor)||!e.assessment||e.activityId!=="shared.navigation-report-appraisal.v1"||r?.version!==1||r.actor!==actor||r.status!=="accepted"||r.selected!==true||!ratio(r.trust)||!ratio(r.confidence)||!eid(r.interpretation)||r.interpretation>=e.id||!e.causes.includes(r.interpretation)||!eid(r.expression)||r.expression>=r.interpretation||!eid(r.payload)||r.payload>=r.expression)throw Error("Relay requires an actor-owned accepted report");
 const i=event(world,r.interpretation),l=i.evidence?.localSignal,x=event(world,r.expression),a=x.evidence?.sharedAction,c=x.evidence?.semanticContact;
 if(!owned(i,actor)||i.assessment||i.activityId!=="shared.local-signal.v1"||l?.phase!=="interpretation"||l.recipient!==actor||l.sender!==r.reporter||l.expression!==x.id||l.interpretation?.meaning!==reportMeaning||l.interpretation.status!=="recognized"||l.information?.status!=="understood"||l.information.payload!==r.payload||!i.causes.includes(r.payload)||x.kind!=="interaction"||x.interactionId!=="reference.semantic-contact"||c?.sender!==r.reporter||c.recipient!==actor||c.intention!=="report"||c.received!==null||a?.action!=="cogr.common-person/concept/speak-action"||a.actor!==r.reporter||a.parameters?.actor!==r.reporter||a.parameters.recipient!==actor||a.parameters.meaning!==reportMeaning||!a.contextEvents?.includes(r.payload)||!x.causes.includes(r.payload)||i.at!==x.at||i.at>e.at)throw Error("Invalid relay acceptance chain");
 const parent=projectInformationPayload(world,r.payload,depth);
 if(parent.actor!==r.reporter||parent.schema!==navigationReportSchema||a.corpusRevision!==parent.corpusRevision||parent.at>x.at||r.confidence!==parent.values.confidence*r.trust/1000000n||r.age!==e.at-parent.values.observedAt||r.age<0n)throw Error("Invalid relay source confidence or chronology");
 const lineage=parent.version===2?{origin:parent.relay.origin,observer:parent.relay.observer,hops:parent.relay.hops}:{origin:parent.sourceEvent,observer:parent.actor,hops:0};
 return {parent,confidence:r.confidence,...lineage};
}
function relayValues(source,relay){
 if(!exact(relay,["origin","observer","hops","attribution","fidelity","confidence","available","expectedTicks"])||relay.origin!==source.origin||relay.observer!==source.observer||relay.hops!==source.hops+1||relay.hops>maxRelayHops||!["named","withheld"].includes(relay.attribution)||source.parent.version===2&&source.parent.relay.attribution==="withheld"&&relay.attribution==="named"||!["faithful","altered"].includes(relay.fidelity)||!ratio(relay.confidence)||relay.confidence>source.confidence||typeof relay.available!=="boolean"||!pos(relay.expectedTicks))throw Error("Invalid relay lineage or appraisal");
 const parent=source.parent.values,changed=relay.available!==parent.available||relay.expectedTicks!==parent.expectedTicks;
 if(changed!==(relay.fidelity==="altered"))throw Error("Relay fidelity does not match asserted content");
 return {...parent,confidence:relay.confidence,available:relay.available,expectedTicks:relay.expectedTicks};
}
// Explicit assertion from the speaker's own accepted report. No access
// to another person's private discovery. Alteration is not observation.
function prepareNavigationRelay({world,knowledge,reports,actor,expression,attribution,confidence,available,expectedTicks,expectedRevision}){
 if(world.revision!==expectedRevision||!knowledge?.boundTo(world)||!reports?.boundTo(world))throw Error("Invalid navigation relay boundary");
 const person=world.locate(actor);
 if(person.template!=="human"||!["susceptible","resistant","incubating","ill"].includes(person.state))throw Error("Ineligible relay author");
 const accepted=reports.inspect(actor,expression);
 if(accepted?.status!=="accepted")throw Error("Relay requires an actor-owned accepted report");
 const source=relaySource(world,actor,accepted.eventId,0),def=definition;
 if(world.time-source.parent.values.observedAt>reports.configuration().maximumAge)throw Error("Relay source expired");
 const v=source.parent.values;
 const relay={origin:source.origin,observer:source.observer,hops:source.hops+1,attribution:attribution??(source.parent.version===2?source.parent.relay.attribution:"named"),fidelity:(available??v.available)!==v.available||(expectedTicks??v.expectedTicks)!==v.expectedTicks?"altered":"faithful",confidence:confidence??source.confidence,available:available??v.available,expectedTicks:expectedTicks??v.expectedTicks};
 const values=relayValues(source,relay),recognition=knowledge.evidence(actor,{knowledge:[reportMeaning,...def.concepts]}).rows,links=validateKnowledgeRows(world,actor,recognition,[reportMeaning,...def.concepts],world.eventCount+1),corpusRevision=knowledge.configuration().source.revision;
 if(corpusRevision!==source.parent.corpusRevision)throw Error("Incompatible relay corpus");
 const informationPayload={version:2,schema:def.id,schemaVersion:def.version,actor,corpusRevision,sourceEvent:accepted.eventId,values,recognition,relay};
 return world.recordAssessment({expectedRevision,region:person.region,activityId:"shared.information-payload.v1",template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Prepared source-linked relayed navigation report",causes:[...new Set([accepted.eventId,...links])].sort((a,b)=>a-b),evidence:{informationPayload}});
}
// Administrative lineage. Receiver-facing view only exposes attribution.
function navigationReportLineage(payload){
 if(payload.schema!==navigationReportSchema)throw Error("Not a navigation report");
 return payload.version===2?{origin:payload.relay.origin,observer:payload.relay.observer,hops:payload.relay.hops,attribution:payload.relay.attribution,fidelity:payload.relay.fidelity}:{origin:payload.sourceEvent,observer:payload.actor,hops:0,attribution:"named",fidelity:"firsthand"};
}
function informationContext(world,actor,contextEvents,corpusRevision,meaning){
 if(![requestMeaning,reportMeaning].includes(meaning))return null;
 if(contextEvents!==undefined&&(!Array.isArray(contextEvents)||contextEvents.length>64||new Set(contextEvents).size!==contextEvents.length))throw Error("Invalid information context");
 const payloads=(contextEvents??[]).map(id=>event(world,id)).filter(e=>e.activityId==="shared.information-payload.v1").map(e=>projectInformationPayload(world,e.id));
 const matches=payloads.filter(p=>informationSchema(p.schema,p.schemaVersion).intent===meaning);
 if(!matches.length&&meaning===requestMeaning)return null;
 if(matches.length!==1)throw Error("Expression requires exactly one matching prepared information payload");
 const p=matches[0];
 if(p.actor!==actor||p.corpusRevision!==corpusRevision)throw Error("Foreign information payload");
 return p;
}
const reportContext=(world,actor,contextEvents,corpusRevision)=>informationContext(world,actor,contextEvents,corpusRevision,reportMeaning);
export {employmentExplanationSchema,prepareEmploymentExplanation,situatedReportSchema,prepareSituatedReport,informationSchemas,informationSchema,reportMeaning,requestMeaning,navigationReportSchema,navigationQuestionSchema,prepareNavigationReport,prepareNavigationQuestion,prepareNavigationRelay,navigationReportLineage,projectInformationPayload,informationContext,reportContext};
