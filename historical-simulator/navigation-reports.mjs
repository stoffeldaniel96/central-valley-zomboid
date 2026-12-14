// Receiver-owned acceptance of a successfully understood source-linked
// report. Neither comprehension nor acceptance establishes objective truth
// or creates firsthand navigation discovery.
import {informationSchema,navigationReportSchema,projectInformationPayload,reportMeaning,reportContext,navigationReportLineage} from "./information-payload.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
import {projectCredibilityTrust} from "./source-credibility.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const mechanism="shared.navigation-report-appraisal.v1",nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=1000000n,eid=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x),cmp=(a,b)=>a<b?-1:a>b?1:0,canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const exactCauseLinks=(a,b)=>Array.isArray(a)&&a.length===new Set(b).size&&[...new Set(b)].sort(cmp).every((v,i)=>a[i]===v);
const key=(actor,expression)=>JSON.stringify([String(actor),expression]);
function reportEvent(world,id){if(!eid(id)||id>world.eventCount)throw Error("Invalid navigation report evidence");const e=world.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing navigation report evidence");return e}
function understoodNavigationReport(world,profile,actor,expression,interpretation){
  const w=world,p=projectSharedAction(w,expression),i=reportEvent(w,interpretation),l=i.evidence?.localSignal;
  if(p?.evidence.parameters.meaning!==reportMeaning||p.evidence.parameters.recipient!==actor||p.eventId>=i.id||i.kind!=="activity"||i.activityId!=="shared.local-signal.v1"||i.assessment||i.template!=="human"||i.count!==1n||i.ranges?.length!==1||i.ranges[0].start!==actor||i.ranges[0].end!==actor+1n||l?.profile!==profile.exchange.id||l.phase!=="interpretation"||l.expression!==expression||l.recipient!==actor||l.interpretation?.status!=="recognized"||l.information?.status!=="understood")throw Error("Report requires recipient-owned understood interpretation");
  const payload=reportContext(w,p.evidence.actor,p.evidence.contextEvents,p.evidence.corpusRevision);
  if(payload.schema!==navigationReportSchema||payload.schemaVersion!==1||payload.eventId!==l.information.payload||!i.causes.includes(payload.eventId)||payload.values.topologyVersion!==profile.topologyVersion)throw Error("Incompatible navigation report payload");
  return {payload,reporter:p.evidence.actor,interpretedAt:i.at};
 }

// A configured, committed receiver-owned credibility appraisal may bound
// report trust; the recipient remains free to discount or decline it.
function validateTrustEvidence(world,profile,actor,reporter,trust,trustEvidence,at,before){
 if(trustEvidence===undefined)return;
 if(!profile.credibilityProfile)throw Error("Report credibility evidence not configured");
 const r=projectCredibilityTrust(world,{eventId:trustEvidence,profile:profile.credibilityProfile,actor,source:reporter,domain:"he.credibility.navigation-availability",at,before});
 if(trust>r.score)throw Error("Report trust exceeds committed credibility score");
}

// Historical source projection is independent of the current report cache.
function projectAcceptedNavigationReport(world,profile,eventId,actor){
 const e=reportEvent(world,eventId),r=e.evidence?.navigationReport;
 if(e.kind!=="activity"||e.activityId!==mechanism||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||r?.version!==1||r.profile!==profile.id||r.actor!==actor||r.status!=="accepted"||r.selected!==true||!ratio(r.trust)||!eid(r.interpretation)||r.interpretation>=eventId||!e.causes.includes(r.interpretation))throw Error("Not an actor-owned accepted navigation report");
 const {payload,reporter,interpretedAt}=understoodNavigationReport(world,profile,actor,r.expression,r.interpretation),confidence=payload.values.confidence*r.trust/1000000n,age=e.at-payload.values.observedAt;
 if(interpretedAt>e.at||payload.eventId!==r.payload||reporter!==r.reporter||age<0n||age>profile.maximumAge||confidence<profile.minimumConfidence||confidence!==r.confidence||age!==r.age)throw Error("Invalid accepted report witness");
 validateTrustEvidence(world,profile,actor,reporter,r.trust,r.trustEvidence,e.at,e.id);
 if(r.trustEvidence!==undefined&&!e.causes.includes(r.trustEvidence))throw Error("Missing report credibility cause");
 const lineage=navigationReportLineage(payload);
 return {eventId,reporter,origin:lineage.origin,observer:lineage.observer,attribution:lineage.attribution,hops:lineage.hops,confidence,values:clone(payload.values)};
}
class NavigationReports{
 #world;#exchange;#profile;#cursor=0;#rows=new Map();#actors=new Map();
 constructor({world,knowledge,exchange,topologyVersion,id="reference.navigation-reports",minimumConfidence=500000n,maximumAge=100n,credibilityProfile=null}){
  if(!knowledge?.boundTo(world)||!exchange?.boundTo(world,knowledge)||!exchange.configuration().informationSchemas?.some(d=>d.id===navigationReportSchema&&d.version===1)||!token(topologyVersion)||!token(id)||!ratio(minimumConfidence)||!nat(maximumAge)||credibilityProfile!==null&&!token(credibilityProfile))throw Error("Invalid navigation report profile");
  this.#world=world;this.#exchange=exchange;this.#profile={version:1,id,topologyVersion,minimumConfidence,maximumAge,exchange:exchange.configuration(),...(credibilityProfile===null?{}:{credibilityProfile})};
 }
 boundTo(world,exchange=this.#exchange){return world===this.#world&&exchange===this.#exchange}
 configuration(){return clone(this.#profile)}
 #event(id){if(!eid(id)||id>this.#world.eventCount)throw Error("Invalid navigation report evidence");const e=this.#world.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing navigation report evidence");return e}
 #ready(revision){if(this.#world.revision!==revision)throw Error("Stale navigation report appraisal");if(this.#cursor!==this.#world.eventCount)throw Error("Navigation report projection requires synchronization")}
 #understood(actor,expression,interpretation){return understoodNavigationReport(this.#world,this.#profile,actor,expression,interpretation)}
 #classify(values,at,trust,selected){
  const confidence=values.confidence*trust/1000000n,age=at-values.observedAt;
  if(age<0n)throw Error("Future observation");
  return {confidence,age,status:!selected?"declined":age>this.#profile.maximumAge?"stale":confidence<this.#profile.minimumConfidence?"insufficient-confidence":"accepted"};
 }
 appraise({actor,expression,trust,selected,trustEvidence,expectedRevision}){
  this.#ready(expectedRevision);const w=this.#world;
  if(!nat(actor)||actor>=w.total||!ratio(trust)||typeof selected!=="boolean")throw Error("Invalid report appraisal input");
  const view=this.#exchange.read(actor,expression);
  if(view?.information?.status!=="understood")throw Error("Report not understood by actor");
  if(this.#rows.has(key(actor,expression)))throw Error("Report already appraised");
  const {payload,reporter}=this.#understood(actor,expression,view.interpretation),p=w.locate(actor);
  if(p.template!=="human"||!["susceptible","resistant","incubating","ill"].includes(p.state))throw Error("Ineligible report recipient");
  validateTrustEvidence(w,this.#profile,actor,reporter,trust,trustEvidence,w.time,w.eventCount+1);
  const assessment=this.#classify(payload.values,w.time,trust,selected);
  const navigationReport={version:1,profile:this.#profile.id,actor,expression,interpretation:view.interpretation,payload:payload.eventId,reporter,trust,selected,...assessment,...(trustEvidence===undefined?{}:{trustEvidence})};
  const e=w.recordAssessment({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled recipient navigation report appraisal",causes:[...new Set([view.interpretation,...(trustEvidence===undefined?[]:[trustEvidence])])].sort(cmp),evidence:{navigationReport}});
  this.sync({budget:1});return e;
 }
 sync({budget=2048}={}){
  if(!Number.isSafeInteger(budget)||budget<0||budget>100000)throw Error("Invalid navigation report synchronization budget");
  const w=this.#world,page=w.events(this.#cursor,budget);
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Navigation report event gap");
   const r=e.evidence?.navigationReport;
   if(e.kind==="activity"&&e.activityId===mechanism&&r?.profile===this.#profile.id){
    if(!exact(r,["version","profile","actor","expression","interpretation","payload","reporter","trust","selected","confidence","age","status",...(r.trustEvidence===undefined?[]:["trustEvidence"])])||r.version!==1||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==r.actor||e.ranges[0].end!==r.actor+1n||!eid(r.interpretation)||r.interpretation>=e.id||!e.causes.includes(r.interpretation)||!ratio(r.trust)||typeof r.selected!=="boolean")throw Error("Invalid navigation report history");
    const {payload,reporter,interpretedAt}=this.#understood(r.actor,r.expression,r.interpretation),assessment=this.#classify(payload.values,e.at,r.trust,r.selected),k=key(r.actor,r.expression);
    validateTrustEvidence(w,this.#profile,r.actor,reporter,r.trust,r.trustEvidence,e.at,e.id);
    if(!exactCauseLinks(e.causes,[r.interpretation,...(r.trustEvidence===undefined?[]:[r.trustEvidence])]))throw Error("Invalid report appraisal causes");
    if(interpretedAt>e.at||payload.eventId!==r.payload||reporter!==r.reporter||Object.entries(assessment).some(([k,v])=>r[k]!==v)||this.#rows.has(k))throw Error("Invalid navigation report appraisal chronology");
    const row={eventId:e.id,at:e.at,...clone(r),values:clone(payload.values)};
    this.#rows.set(k,row);const a=this.#actors.get(r.actor)??[];a.push(row);this.#actors.set(r.actor,a);
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===w.eventCount,work:page.length};
 }
 inspect(actor,expression){this.#ready(this.#world.revision);const r=this.#rows.get(key(actor,expression));return r?clone(r):null}
 // Same-tick conversational contacts, independent of acceptance. Only
 // interpreted immediate senders are visible, never a relay's hidden origin.
 currentContacts({actor,expectedRevision,limit=8}){
  this.#ready(expectedRevision);
  if(!nat(actor)||actor>=this.#world.total||!Number.isSafeInteger(limit)||limit<1||limit>64)throw Error("Invalid contact query");
  const rows=this.#actors.get(actor)??[],contacts=[];
  for(let i=rows.length-1;i>=0&&i>=rows.length-limit;i--){
   const row=rows[i],e=this.#event(row.interpretation);
   if(e.at===this.#world.time)contacts.push({person:row.reporter,witness:e.id});
  }
  return contacts;
 }
 // Explicit accepted report sources for the existing GuidedNavigation.
 // They retain original observation time, not the receipt/appraisal time.
 // No re-read of the sender's ledger, location, or global condition.
 guidanceSources({actor,mode,expectedRevision,offset=0,limit=32}){
  this.#ready(expectedRevision);
  if(!nat(actor)||actor>=this.#world.total||!token(mode)||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>64)throw Error("Invalid navigation report source query");
  const rows=this.#actors.get(actor)??[],end=Math.min(rows.length,offset+limit),sources=[];
  for(let i=offset;i<end;i++){
   const row=rows[i],v=row.values;
   if(row.status!=="accepted"||v.mode!==mode||this.#world.time-v.observedAt>this.#profile.maximumAge)continue;
   sources.push({id:"report."+row.eventId,actor,kind:"person",accessible:true,accessEvent:row.eventId,requires:[],instructions:[{observation:{edge:v.edge,available:v.available,expectedTicks:v.expectedTicks,effort:v.effort,risk:v.risk,pathKind:v.pathKind,observedAt:v.observedAt,sourceEvent:row.eventId},clarity:row.confidence,requirements:{}}]});
  }
  return {sources,nextOffset:end<rows.length?end:null,work:Math.max(0,end-offset)};
 }
}
function installNavigationReports(scheduler,config){
 const reports=new NavigationReports({...config,world:scheduler.world}),profile=encodeCheckpoint(canonical(reports.configuration()));
 scheduler.register({id:"shared.navigation-reports."+reports.configuration().id,execute(){throw Error("Navigation report profile has no activation")},saveState:()=>({profile}),loadState:s=>{if(s?.profile!==profile)throw Error("Incompatible navigation report profile")}});
 return reports;
}
export {NavigationReports,installNavigationReports,projectAcceptedNavigationReport};
