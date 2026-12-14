// Actor-owned, event-backed categorical belief ledger. Source adapters are
// trusted versioned model bindings, not caller-supplied claims or truth oracles.
// Each lineage contributes at most one current witness; repeated transmission
// cannot manufacture independent support. All weights are model scores.
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U,eid=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x)),same=(a,b)=>fingerprint(a)===fingerprint(b);
const mechanism="shared.belief-evidence.v1",evaluation="shared.belief-evaluation.v1",living=new Set(["susceptible","resistant","incubating","ill"]);
const typed=(v,t)=>t==="id"?token(v):t==="boolean"?typeof v==="boolean":t==="quantity"?nat(v):false;
class ActorBeliefs{
 #world;#profile;#predicates=new Map();#sources=new Map();#actors=new Map();#entries=new Map();#cursor=0;
 constructor({world,id="reference.actor-beliefs",predicates,sources,halfLife=20n,maximumAge=100n,minimumSupport=350000n,minimumMargin=100000n,maxLineages=64,combination="bounded-product"}){
  if(!world||!token(id)||!Array.isArray(predicates)||!predicates.length||predicates.length>128||!Array.isArray(sources)||!sources.length||sources.length>128||!nat(halfLife)||halfLife===0n||!nat(maximumAge)||!ratio(minimumSupport)||minimumSupport===0n||!ratio(minimumMargin)||!Number.isSafeInteger(maxLineages)||maxLineages<1||maxLineages>64||!["bounded-product","strongest"].includes(combination))throw Error("Invalid belief profile");
  this.#world=world;
  for(const p of predicates){
   if(!exact(p,["id","version","subject","values"])||!token(p.id)||p.version!==1||this.#predicates.has(p.id)||!p.subject||Object.keys(p.subject).length<1||Object.keys(p.subject).length>16||Object.entries(p.subject).some(([k,t])=>!token(k)||!["id","boolean","quantity"].includes(t))||!Array.isArray(p.values)||p.values.length<2||p.values.length>16||new Set(p.values).size!==p.values.length||p.values.some(v=>typeof v!=="boolean"&&!token(v)))throw Error("Invalid belief predicate");
   this.#predicates.set(p.id,clone(p));
  }
  for(const s of sources){
   if(!exact(s,["id","version","predicate","configuration","read"])||!token(s.id)||s.version!==1||this.#sources.has(s.id)||!this.#predicates.has(s.predicate)||typeof s.read!=="function")throw Error("Invalid belief source binding");
   const {read,...definition}=s;fingerprint(definition);this.#sources.set(s.id,{definition:clone(definition),read});
  }
  this.#profile={version:1,id,halfLife,maximumAge,minimumSupport,minimumMargin,maxLineages,combination,predicates:[...this.#predicates.values()].sort((a,b)=>cmp(a.id,b.id)),sources:[...this.#sources.values()].map(s=>s.definition).sort((a,b)=>cmp(a.id,b.id))};
 }
 boundTo(world){return world===this.#world}
 configuration(){return clone(this.#profile)}
 #actor(actor,live=false){if(!nat(actor)||actor>=this.#world.total)throw Error("Invalid belief actor");const p=this.#world.locate(actor);if(p.template!=="human"||live&&!living.has(p.state))throw Error("Ineligible belief actor");return p}
 #event(id){if(!eid(id)||id>this.#world.eventCount)throw Error("Invalid belief source event");const e=this.#world.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing belief source event");return e}
 #ready(revision){if(this.#cursor!==this.#world.eventCount)throw Error("Belief projection requires synchronization");if(this.#world.revision!==revision)throw Error("Stale belief boundary")}
 #subject(predicate,subject){const p=this.#predicates.get(predicate);if(!p||!exact(subject,Object.keys(p.subject))||Object.entries(p.subject).some(([k,t])=>!typed(subject[k],t)))throw Error("Invalid belief subject");return fingerprint([predicate,subject])}
 #source(actor,binding,sourceEvent,before){
  const s=this.#sources.get(binding),w=this.#world,e=this.#event(sourceEvent),revision=w.revision,time=w.time;
  if(!s||sourceEvent>=before||e.kind!=="activity"||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n)throw Error("Belief source is not actor-owned");
  const claim=s.read(w,{actor,event:clone(e)});
  if(w.revision!==revision||w.time!==time)throw Error("Belief source reader mutated world");
  if(!exact(claim,["subject","value","confidence","observedAt","origin","lineage","details"])||!this.#predicates.get(s.definition.predicate).values.includes(claim.value)||!ratio(claim.confidence)||!nat(claim.observedAt)||claim.observedAt>e.at||!eid(claim.origin)||claim.origin>sourceEvent||!token(claim.lineage))throw Error("Invalid belief source claim");
  const origin=this.#event(claim.origin);if(origin.at!==claim.observedAt)throw Error("Belief source observation time mismatch");
  const key=this.#subject(s.definition.predicate,claim.subject);if(fingerprint(claim.details).length>8192)throw Error("Belief source detail limit");
  return {predicate:s.definition.predicate,key,...clone(claim)};
 }
 #topic(actor,key,create=false){let topics=this.#actors.get(actor);if(!topics&&create){topics=new Map();this.#actors.set(actor,topics)}let rows=topics?.get(key);if(!rows&&create){rows=new Map();topics.set(key,rows)}return rows}
 #append(actor,record,causes){const w=this.#world,p=this.#actor(actor,true);const e=w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled belief evidence "+record.kind,causes:[...new Set(causes)].sort(cmp),evidence:{beliefEvidence:record}});this.sync({budget:1});return e}
 // Historical local witness for a newly admitted cue, not proof that the
 // lineage remains current. Full chronology is validated by sync().
 projectIngestion(actor,eventId){
  const e=this.#event(eventId),r=e.evidence?.beliefEvidence;
  if(e.kind!=="activity"||e.activityId!==mechanism||!e.assessment||e.template!=="human"||!living.has(e.state)||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||!exact(r,["version","profile","kind","actor","binding","sourceEvent","claim","confidence","retained","previous","reason","contextEvents"])||r.version!==1||r.profile!==this.#profile.id||r.actor!==actor||r.kind!=="ingest"||r.reason!=="source-admitted"||r.retained!==true||!same(r.contextEvents,[])||!same(e.causes,[...new Set([r.sourceEvent,...(r.previous===null?[]:[r.previous])])].sort(cmp)))throw Error("Invalid belief ingestion witness");
  const c=this.#source(actor,r.binding,r.sourceEvent,e.id);
  if(!same(c,r.claim)||r.confidence!==c.confidence)throw Error("Invalid belief ingestion claim");
  if(r.previous!==null){
   const prior=this.#event(r.previous),p=prior.evidence?.beliefEvidence;
   if(prior.id>=e.id||prior.kind!=="activity"||prior.activityId!==mechanism||!prior.assessment||prior.template!=="human"||prior.count!==1n||prior.ranges?.length!==1||prior.ranges[0].start!==actor||prior.ranges[0].end!==actor+1n||p?.profile!==this.#profile.id||p.actor!==actor||!["ingest","revise"].includes(p.kind)||p.claim?.key!==c.key||p.claim?.lineage!==c.lineage||p.claim.origin===c.origin||p.claim.observedAt>c.observedAt||p.claim.observedAt===c.observedAt&&p.claim.origin>c.origin)throw Error("Invalid belief ingestion predecessor");
  }
  return {actor,predicate:c.predicate,subject:clone(c.subject),eventId:e.id};
 }
 ingest({actor,binding,sourceEvent,expectedRevision}){
  this.#ready(expectedRevision);this.#actor(actor,true);
  const c=this.#source(actor,binding,sourceEvent,this.#world.eventCount+1),rows=this.#topic(actor,c.key),old=rows?.get(c.lineage);
  if([...rows?.values()??[]].some(r=>r.claim.origin===c.origin&&r.claim.lineage!==c.lineage))throw Error("Belief origin cannot change lineage");
  if(old&&c.origin===old.claim.origin)return {status:c.value===old.claim.value?"duplicate-origin":"conflicting-origin",event:null,previous:old.eventId};
  if(old&&(c.observedAt<old.claim.observedAt||c.observedAt===old.claim.observedAt&&c.origin<old.claim.origin))return {status:"superseded-observation",event:null,previous:old.eventId};
  if(!old&&(rows?.size??0)>=this.#profile.maxLineages)return {status:"lineage-limit",event:null,previous:null};
  const record={version:1,profile:this.#profile.id,kind:"ingest",actor,binding,sourceEvent,claim:c,confidence:c.confidence,retained:true,previous:old?.eventId??null,reason:"source-admitted",contextEvents:[]};
  return {status:"ingested",event:this.#append(actor,record,[sourceEvent,...(old?[old.eventId]:[])]),previous:old?.eventId??null};
 }
 // Revision is a modeled actor appraisal, not new empirical evidence.
 // It may discount, withdraw, or restore up to original source confidence.
 revise({actor,evidence,confidence,retained,reason,contextEvents=[],expectedRevision}){
  this.#ready(expectedRevision);this.#actor(actor,true);const old=this.#entries.get(evidence);
  if(!old||old.actor!==actor||this.#topic(actor,old.claim.key)?.get(old.claim.lineage)?.eventId!==evidence||!ratio(confidence)||confidence>old.claim.confidence||typeof retained!=="boolean"||!token(reason))throw Error("Invalid belief revision");
  const context=this.#revisionContext(actor,evidence,contextEvents);
  if(old.confidence===confidence&&old.retained===retained)return null;
  const {eventId,...prior}=old;
  return this.#append(actor,{...prior,kind:"revise",confidence,retained,previous:evidence,reason,contextEvents:context},[evidence,...context]);
 }
 #revisionContext(actor,previous,ids){
  if(!Array.isArray(ids)||ids.length>16||new Set(ids).size!==ids.length||ids.some(id=>id===previous||this.#entries.get(id)?.actor!==actor))throw Error("Belief revision context must be current actor-owned evidence");
  return [...ids].sort(cmp);
 }
 #resolve(actor,predicate,subject,at,replacement=null){
  const key=this.#subject(predicate,subject),rows=[...(this.#topic(actor,key)?.values()??[])].map(r=>replacement?.eventId===r.eventId?replacement:r).sort((a,b)=>cmp(a.claim.lineage,b.claim.lineage));
  const evidence=rows.map(r=>{const age=at-r.claim.observedAt;if(age<0n)throw Error("Future belief observation");const weight=r.retained&&age<=this.#profile.maximumAge?r.confidence*this.#profile.halfLife/(this.#profile.halfLife+age):0n;return {eventId:r.eventId,sourceEvent:r.sourceEvent,origin:r.claim.origin,lineage:r.claim.lineage,value:r.claim.value,observedAt:r.claim.observedAt,confidence:r.confidence,retained:r.retained,age,weight,details:clone(r.claim.details)}});
  const scores=this.#predicates.get(predicate).values.map(value=>{let residual=U;for(const e of evidence)if(e.value===value)residual=this.#profile.combination==="strongest"?(residual<U-e.weight?residual:U-e.weight):residual*(U-e.weight)/U;return {value,support:U-residual}}).sort((a,b)=>cmp(b.support,a.support)||cmp(String(a.value),String(b.value)));
  const best=scores[0],next=scores[1],status=best.support<this.#profile.minimumSupport?"unknown":best.support===next.support||best.support-next.support<this.#profile.minimumMargin?"contested":"supported";
  const witness=status==="supported"?evidence.filter(e=>e.value===best.value&&e.weight>0n).sort((a,b)=>cmp(b.weight,a.weight)||cmp(b.observedAt,a.observedAt)||cmp(b.eventId,a.eventId))[0]?.eventId??null:null;
  return {classification:"modeled-categorical-belief",actor,predicate,subject:clone(subject),at,status,value:status==="supported"?best.value:null,scores,evidence,witness};
 }
 // Compute a counterfactual reappraisal without writing history, advancing
 // the clock, or accessing objective domain state.
 previewRevision({actor,evidence,confidence,retained,reason,contextEvents=[],expectedRevision}){
  this.#ready(expectedRevision);this.#actor(actor,true);const old=this.#entries.get(evidence);
  if(!old||old.actor!==actor||!ratio(confidence)||confidence>old.claim.confidence||typeof retained!=="boolean"||!token(reason))throw Error("Invalid belief revision preview");
  const context=this.#revisionContext(actor,evidence,contextEvents),at=this.#world.time;
  return {classification:"hypothetical-belief-revision",actor,evidence,confidence,retained,reason,contextEvents:context,changed:old.confidence!==confidence||old.retained!==retained,before:this.#resolve(actor,old.claim.predicate,old.claim.subject,at),after:this.#resolve(actor,old.claim.predicate,old.claim.subject,at,{...old,confidence,retained})};
 }
 inspect({actor,predicate,subject,expectedRevision}){this.#ready(expectedRevision);this.#actor(actor);return this.#resolve(actor,predicate,subject,this.#world.time)}
 evaluate({actor,predicate,subject,expectedRevision}){
  this.#ready(expectedRevision);const p=this.#actor(actor,true),result=this.#resolve(actor,predicate,subject,this.#world.time);
  const e=this.#world.recordAssessment({expectedRevision,region:p.region,activityId:evaluation,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled categorical belief evaluation",causes:result.evidence.map(r=>r.eventId).sort(cmp),evidence:{beliefEvaluation:{version:1,profile:this.#profile.id,result}}});this.sync({budget:1});return e;
 }
 sync({budget=2048,through=this.#world.eventCount}={}){
  const w=this.#world;if(!Number.isSafeInteger(budget)||budget<0||budget>100000||!Number.isSafeInteger(through)||through<this.#cursor||through>w.eventCount)throw Error("Invalid belief frontier");
  const page=w.events(this.#cursor,Math.min(budget,through-this.#cursor));
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Belief event gap");
   const r=e.evidence?.beliefEvidence,b=e.evidence?.beliefEvaluation;
   if(e.kind==="activity"&&e.activityId===mechanism&&r?.profile===this.#profile.id){
    if(!exact(r,["version","profile","kind","actor","binding","sourceEvent","claim","confidence","retained","previous","reason","contextEvents"])||r.version!==1||!e.assessment||e.template!=="human"||!living.has(e.state)||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==r.actor||e.ranges[0].end!==r.actor+1n||!ratio(r.confidence)||typeof r.retained!=="boolean"||!token(r.reason))throw Error("Invalid belief evidence history");
    const c=this.#source(r.actor,r.binding,r.sourceEvent,e.id),rows=this.#topic(r.actor,c.key,true),old=rows.get(c.lineage);
    if([...rows.values()].some(x=>x.claim.origin===c.origin&&x.claim.lineage!==c.lineage)||!same(c,r.claim)||r.previous!==(old?.eventId??null)||old&&!e.causes.includes(old.eventId))throw Error("Invalid belief lineage chronology");
    if(r.kind==="ingest"){
     if(!e.causes.includes(r.sourceEvent)||r.confidence!==c.confidence||!r.retained||r.reason!=="source-admitted"||!same(r.contextEvents,[])||old&&(c.origin===old.claim.origin||c.observedAt<old.claim.observedAt||c.observedAt===old.claim.observedAt&&c.origin<old.claim.origin)||!old&&rows.size>=this.#profile.maxLineages)throw Error("Invalid belief ingestion");
    }else if(r.kind==="revise"){
     if(!old||!same(this.#revisionContext(r.actor,old.eventId,r.contextEvents),r.contextEvents)||r.contextEvents.some(id=>!e.causes.includes(id))||old.binding!==r.binding||old.sourceEvent!==r.sourceEvent||!same(old.claim,c)||r.confidence>c.confidence||old.confidence===r.confidence&&old.retained===r.retained)throw Error("Invalid belief revision history");
    }else throw Error("Unknown belief evidence kind");
    const row={...clone(r),eventId:e.id};rows.set(c.lineage,row);if(old)this.#entries.delete(old.eventId);this.#entries.set(e.id,row);
   }else if(e.kind==="activity"&&e.activityId===evaluation&&b?.profile===this.#profile.id){
    const r=b.result;if(b.version!==1||!r||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==r.actor||e.ranges[0].end!==r.actor+1n||!same(r,this.#resolve(r.actor,r.predicate,r.subject,e.at))||!same(e.causes,r.evidence.map(x=>x.eventId).sort(cmp)))throw Error("Invalid belief evaluation history");
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===through,work:page.length};
 }
 stats(){return {cursor:this.#cursor,actors:this.#actors.size,activeLineages:this.#entries.size}}
}
function installActorBeliefs(scheduler,config){
 const beliefs=new ActorBeliefs({...config,world:scheduler.world}),profile=fingerprint(beliefs.configuration());
 scheduler.register({id:"shared.belief-profile."+beliefs.configuration().id,execute(){throw Error("Belief profile has no activation")},saveState:()=>({profile}),loadState:s=>{if(s?.profile!==profile)throw Error("Incompatible belief profile")}});
 return beliefs;
}
export {ActorBeliefs,installActorBeliefs};
