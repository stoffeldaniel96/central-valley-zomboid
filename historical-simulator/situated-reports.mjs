// Recipient-owned appraisal of a communicated site identity.
// This is distinct from firsthand discovery and does not assert usability.
import {situatedReportSchema,reportMeaning,reportContext} from "./information-payload.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const mechanism="shared.situated-report-appraisal.v1",U=1000000n;
const ratio=x=>typeof x==="bigint"&&x>=0n&&x<=U;
const nat=x=>typeof x==="bigint"&&x>=0n;
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
const owned=(e,a)=>e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
function reportEvent(world,id){if(!Number.isSafeInteger(id)||id<1||id>world.eventCount)throw Error("Invalid situated report event");return world.events(id-1,1)[0]}
const defaultSituatedReportPolicy=()=>({id:"reference.situated-reports",exchangeId:"reference.local-semantic-exchange",minimumConfidence:500000n,maximumAge:100n});
function planSituatedReport(world,profile,actor,expression,interpretation,trust,selected,at,before){
  if(!nat(actor)||!ratio(trust)||typeof selected!=="boolean"||!Number.isSafeInteger(expression)||!Number.isSafeInteger(interpretation)||expression>=interpretation||interpretation>=before)throw Error("Invalid situated report appraisal");
  const i=reportEvent(world,interpretation),l=i.evidence?.localSignal,p=projectSharedAction(world,expression),a=p?.evidence;
  if(!owned(i,actor)||i.assessment||i.activityId!=="shared.local-signal.v1"||l?.profile!==profile.exchangeId||l.phase!=="interpretation"||l.recipient!==actor||l.expression!==expression||l.interpretation?.meaning!==reportMeaning||l.interpretation.status!=="recognized"||l.information?.status!=="understood"||a?.parameters.recipient!==actor||a.parameters.meaning!==reportMeaning||a.actor!==l.sender)throw Error("Situated report requires recipient-owned understood interpretation");
  const payload=reportContext(world,a.actor,a.contextEvents,a.corpusRevision);
  if(payload.schema!==situatedReportSchema||payload.eventId!==l.information.payload||!i.causes.includes(payload.eventId)||i.at>at||payload.at>i.at)throw Error("Invalid situated report payload");
  const age=at-payload.values.observedAt;if(age<0n)throw Error("Future situated report");
  const status=!selected?"declined":age>profile.maximumAge?"stale":trust<profile.minimumConfidence?"insufficient-confidence":"accepted";
  return {version:1,profile:profile.id,actor,expression,interpretation,payload:payload.eventId,reporter:a.actor,sourceEvent:payload.sourceEvent,trust,selected,age,status,values:payload.values};
 }
// Historical projection uses only the pinned policy and journal witnesses.
function projectAcceptedSituatedReport(world,policy,actor,eventId,{at=world.time,before=world.eventCount+1}={}){
 if(!Number.isSafeInteger(eventId)||eventId<1||eventId>=before)throw Error("Invalid accepted situated report witness");
 const e=reportEvent(world,eventId),r=e.evidence?.situatedReport;
 if(!owned(e,actor)||!e.assessment||e.activityId!==mechanism||r?.profile!==policy.id||r.actor!==actor||r.status!=="accepted"||r.selected!==true||e.at>at)throw Error("Invalid accepted situated report witness");
 const plan=planSituatedReport(world,policy,actor,r.expression,r.interpretation,r.trust,r.selected,e.at,e.id);
 if(!same(r,plan)||!same(e.causes,[r.interpretation]))throw Error("Invalid accepted situated report history");
 if(at-r.values.observedAt>policy.maximumAge)throw Error("Expired situated report witness");
 return {eventId:e.id,...structuredClone(r)};
}
class SituatedReports{
 #world;#exchange;#profile;#cursor=0;#rows=new Map();
 constructor({world,exchange,knowledge,id="reference.situated-reports",minimumConfidence=500000n,maximumAge=100n}){
  if(!exchange?.boundTo(world,knowledge)||!exchange.configuration().informationSchemas?.some(d=>d.id===situatedReportSchema)||!ratio(minimumConfidence)||!nat(maximumAge)||typeof id!=="string"||!id.length)throw Error("Invalid situated report profile");
  this.#world=world;this.#exchange=exchange;this.#profile={version:1,id,exchange:exchange.configuration(),minimumConfidence,maximumAge};
 }
 boundTo(w){return w===this.#world}
 configuration(){return structuredClone(this.#profile)}
 policy(){const {id,exchange,minimumConfidence,maximumAge}=this.#profile;return {id,exchangeId:exchange.id,minimumConfidence,maximumAge}}
 // A planning view retains the claim, not objective current conditions.
 planningSources(actor,{at=this.#world.time}={}){
  if(!nat(actor)||actor>=this.#world.total||at!==this.#world.time)throw Error("Invalid situated planning frontier");
  return this.accepted(actor).filter(r=>at-r.values.observedAt<=this.#profile.maximumAge).sort((a,b)=>a.trust>b.trust?-1:a.trust<b.trust?1:a.values.observedAt>b.values.observedAt?-1:a.values.observedAt<b.values.observedAt?1:a.eventId-b.eventId);
 }
 familiarity(actor,{profile,site,region,kind}){
  const r=this.planningSources(actor).find(r=>r.values.profile===profile&&r.values.site===site&&r.values.region===region&&r.values.kind===kind);
  return r?{profile:r.profile,event:r.eventId,site,trust:r.trust,observedAt:r.values.observedAt}:null;
 }
 #key(actor,expression){return JSON.stringify([String(actor),expression])}
 #event(id){if(!Number.isSafeInteger(id)||id<1||id>this.#world.eventCount)throw Error("Invalid situated report event");return this.#world.events(id-1,1)[0]}
 #plan(actor,expression,interpretation,trust,selected,at,before){
  return planSituatedReport(this.#world,this.policy(),actor,expression,interpretation,trust,selected,at,before);
 }
 sync({budget=2048}={}){
  if(!Number.isSafeInteger(budget)||budget<1||budget>100000)throw Error("Invalid situated report budget");
  const w=this.#world,rows=w.events(this.#cursor,budget);
  for(const e of rows){
   if(e.id!==this.#cursor+1)throw Error("Situated report event gap");
   const r=e.evidence?.situatedReport;
   if(e.activityId===mechanism&&r?.profile===this.#profile.id){
    const k=this.#key(r.actor,r.expression),plan=this.#plan(r.actor,r.expression,r.interpretation,r.trust,r.selected,e.at,e.id);
    if(!owned(e,r.actor)||!e.assessment||this.#rows.has(k)||!same(r,plan)||!same(e.causes,[r.interpretation]))throw Error("Invalid situated report history");
    this.#rows.set(k,{eventId:e.id,...structuredClone(r)});
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===w.eventCount,work:rows.length};
 }
 #ready(){while(!this.sync().complete){}}
 appraise({actor,expression,trust,selected,expectedRevision}){
  const w=this.#world;if(w.revision!==expectedRevision)throw Error("Stale situated report");
  this.#ready();while(!this.#exchange.sync({budget:2048}).complete){}
  const v=this.#exchange.read(actor,expression);
  if(v?.information?.status!=="understood")throw Error("Situated report not understood");
  if(this.#rows.has(this.#key(actor,expression)))throw Error("Situated report already appraised");
  const r=this.#plan(actor,expression,v.interpretation,trust,selected,w.time,w.eventCount+1),p=w.locate(actor);
  if(p.template!=="human"||!["susceptible","resistant","incubating","ill"].includes(p.state))throw Error("Ineligible situated recipient");
  const e=w.recordAssessment({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled recipient situated site report appraisal",causes:[r.interpretation],evidence:{situatedReport:r}});
  this.#ready();return e;
 }
 inspect(actor,expression){this.#ready();const r=this.#rows.get(this.#key(actor,expression));return r?structuredClone(r):null}
 accepted(actor){this.#ready();return [...this.#rows.values()].filter(r=>r.actor===actor&&r.status==="accepted").map(r=>structuredClone(r))}
}
function installSituatedReports(scheduler,options){
 const reports=new SituatedReports({...options,world:scheduler.world}),profile=reports.configuration();
 scheduler.register({id:"shared.situated-reports.profile.v1",saveState:()=>structuredClone(profile),loadState:s=>{if(!same(s,profile))throw Error("Incompatible situated report checkpoint")},execute(){throw Error("Situated report profile has no activation")}});
 return reports;
}
export {SituatedReports,installSituatedReports,projectAcceptedSituatedReport,defaultSituatedReportPolicy};
