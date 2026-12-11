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
const definition=Object.freeze({id:navigationReportSchema,version:1,intent:reportMeaning,concepts:["cogr.common-local-movement/concept/direct-route","cogr.common-spatial/concept/location"],sourceActivity:"reference.navigation-discovery.v1",fields:{topologyVersion:"id",node:"id",edge:"id",mode:"id",available:"boolean",expectedTicks:"positive",effort:"ratio",risk:"ratio",confidence:"ratio",pathKind:"path-kind",observedAt:"tick"}});
const questionDefinition=Object.freeze({id:navigationQuestionSchema,version:1,intent:requestMeaning,concepts:[...definition.concepts],sourceActivity:null,fields:{topologyVersion:"id",node:"id",edge:"id",mode:"id"}});
const validators={id:token,boolean:x=>typeof x==="boolean",positive:pos,ratio,tick:nat,"path-kind":x=>["established","constructed","improvised"].includes(x)};
const definitions=new Map([[definition.id,definition],[questionDefinition.id,questionDefinition]]);
function informationSchemas(){return [...definitions.values()].map(clone)}
function informationSchema(id,version){const d=definitions.get(id);return d?.version===version?clone(d):null}
function validateFields(def,values){
 if(!exact(values,Object.keys(def.fields))||Object.entries(def.fields).some(([k,t])=>!validators[t]?.(values[k])))throw Error("Invalid typed information fields");
 return clone(values);
}
function event(world,id){if(!eid(id)||id>world.eventCount)throw Error("Invalid information source event");const e=world.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing information source");return e}
function owned(e,actor){return e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===actor&&e.ranges[0].end===actor+1n}
function sourceValues(world,actor,sourceEvent,def){
 const e=event(world,sourceEvent),d=e.evidence?.discovery;
 if(def.id!==navigationReportSchema||!owned(e,actor)||e.assessment||e.activityId!==def.sourceActivity||d?.version!==1)throw Error("Information source is not an actor-owned navigation observation");
 return validateFields(def,Object.fromEntries(Object.keys(def.fields).map(k=>[k,k==="observedAt"?e.at:d[k]])));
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
function projectInformationPayload(world,id){
 const e=event(world,id),p=e.evidence?.informationPayload;
 if(!p||!exact(p,["version","schema","schemaVersion","actor","corpusRevision","sourceEvent","values","recognition"])||p.version!==1||!nat(p.actor)||!owned(e,p.actor)||!e.assessment||e.activityId!=="shared.information-payload.v1"||! /^[a-f0-9]{40}$/.test(p.corpusRevision)||!(p.sourceEvent===null||eid(p.sourceEvent)&&p.sourceEvent<id&&e.causes.includes(p.sourceEvent)))throw Error("Invalid information payload record");
 const def=informationSchema(p.schema,p.schemaVersion);
 if(!def)throw Error("Unknown information payload schema");
 const values=validateFields(def,p.values);
 if(def.sourceActivity!==null){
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
export {informationSchemas,informationSchema,reportMeaning,requestMeaning,navigationReportSchema,navigationQuestionSchema,prepareNavigationReport,prepareNavigationQuestion,projectInformationPayload,informationContext,reportContext};
