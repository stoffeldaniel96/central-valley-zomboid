// Sparse directed, domain-specific source credibility. Agreement with an
// actor's own evidence is not objective truth or a diagnosis of deception.
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const U=1000000n,mechanism="shared.source-credibility.v1",cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U,eid=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const clone=x=>structuredClone(x),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x)),same=(a,b)=>fingerprint(a)===fingerprint(b);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const living=new Set(["susceptible","resistant","incubating","ill"]);
const person=(w,a)=>nat(a)&&a<w.total&&w.locate(a).template==="human",owned=(e,a)=>e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const event=(w,id)=>{if(!eid(id)||id>w.eventCount)throw Error("Invalid credibility event");const e=w.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing credibility event");return e};
const key=(actor,source,domain)=>fingerprint([actor,source,domain]),links=ids=>[...new Set(ids)].sort(cmp);
function projectCredibilityTrust(w,{eventId,profile,actor,source,domain,at,before=w.eventCount+1}){
 const e=event(w,eventId),r=e.evidence?.sourceCredibility;
 if(e.id>=before||e.at!==at||!owned(e,actor)||!e.assessment||!living.has(e.state)||e.activityId!==mechanism||!exact(r,["version","profile","kind","actor","source","domain","at","score","samples","last"])||r.version!==1||r.profile!==profile||r.kind!=="evaluate"||r.actor!==actor||r.source!==source||r.domain!==domain||r.at!==at||!ratio(r.score)||!Number.isSafeInteger(r.samples)||r.samples<0)throw Error("Invalid actor-owned credibility evaluation");
 if(r.last===null){if(r.samples!==0||!same(e.causes,[]))throw Error("Invalid credibility prior witness")}
 else{
  const x=event(w,r.last),d=x.evidence?.sourceCredibility;
  if(x.id>=e.id||!owned(x,actor)||x.activityId!==mechanism||!x.assessment||d?.version!==1||d.profile!==profile||d.kind!=="learn"||d.actor!==actor||d.source!==source||d.domain!==domain||d.score!==r.score||d.samples!==r.samples||!same(e.causes,[x.id]))throw Error("Invalid credibility learning witness");
 }
 return clone(r);
}
class SourceCredibility{
 #world;#profile;#bindings=new Map();#rows=new Map();#cursor=0;#domains=new Set();
 constructor({world,id="reference.source-credibility",bindings,prior=700000n,agreementGain=200000n,disagreementGain=350000n}){
  if(!world||!token(id)||!Array.isArray(bindings)||!bindings.length||bindings.length>64||!ratio(prior)||!ratio(agreementGain)||!ratio(disagreementGain))throw Error("Invalid credibility profile");
  this.#world=world;
  for(const b of bindings){
   if(!exact(b,["id","version","domain","configuration","compare"])||!token(b.id)||b.version!==1||!token(b.domain)||this.#bindings.has(b.id)||typeof b.compare!=="function")throw Error("Invalid credibility comparison binding");
   const {compare,...definition}=b;fingerprint(definition);this.#bindings.set(b.id,{definition:clone(definition),compare});this.#domains.add(b.domain);
  }
  this.#profile={version:1,id,prior,agreementGain,disagreementGain,bindings:[...this.#bindings.values()].map(x=>x.definition).sort((a,b)=>cmp(a.id,b.id))};
 }
 boundTo(w){return w===this.#world}
 configuration(){return clone(this.#profile)}
 #actor(actor,live=false){const w=this.#world;if(!person(w,actor))throw Error("Invalid credibility actor");const p=w.locate(actor);if(live&&!living.has(p.state))throw Error("Ineligible credibility actor");return p}
 #ready(revision){if(this.#world.revision!==revision)throw Error("Stale credibility boundary");if(this.#cursor!==this.#world.eventCount)throw Error("Credibility projection requires synchronization")}
 #identity(actor,source,domain){if(!person(this.#world,source)||source===actor||!this.#domains.has(domain))throw Error("Invalid credibility source or domain");return key(actor,source,domain)}
 #compare(actor,binding,report,check,before){
  const w=this.#world,b=this.#bindings.get(binding),a=event(w,report),c=event(w,check),revision=w.revision,time=w.time;
  if(!b||report===check||report>=before||check>=before||!owned(a,actor)||!owned(c,actor))throw Error("Credibility comparison requires two actor-owned events");
  const r=b.compare(w,{actor,report:clone(a),check:clone(c)});
  if(w.revision!==revision||w.time!==time)throw Error("Credibility comparison mutated world");
  if(r===null)return null;
  if(!exact(r,["source","origin","agrees"])||!eid(r.origin)||r.origin>report||typeof r.agrees!=="boolean")throw Error("Invalid credibility comparison");
  event(w,r.origin);const domain=b.definition.domain;this.#identity(actor,r.source,domain);return {...r,domain};
 }
 #learnRecord(actor,binding,report,check,comparison){
  const p=this.#profile,{source,origin,agrees,domain}=comparison,k=this.#identity(actor,source,domain),old=this.#rows.get(k);
  if(old&&origin<=old.origin)return null;
  const prior=old?.score??p.prior,score=agrees?prior+(U-prior)*p.agreementGain/U:prior-prior*p.disagreementGain/U;
  return {version:1,profile:p.id,kind:"learn",actor,binding,report,check,source,origin,agrees,domain,prior,score,samples:(old?.samples??0)+1,last:old?.eventId??null};
 }
 #evaluation(actor,source,domain,at){
  const row=this.#rows.get(this.#identity(actor,source,domain));
  return {version:1,profile:this.#profile.id,kind:"evaluate",actor,source,domain,at,score:row?.score??this.#profile.prior,samples:row?.samples??0,last:row?.eventId??null};
 }
 #append(actor,r,causes){
  const w=this.#world,p=this.#actor(actor,true),e=w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled source credibility "+r.kind,causes,evidence:{sourceCredibility:r}});this.sync({budget:1});return e;
 }
 learn({actor,binding,report,check,expectedRevision}){
  this.#ready(expectedRevision);this.#actor(actor,true);const c=this.#compare(actor,binding,report,check,this.#world.eventCount+1);
  if(c===null)return {status:"incomparable",event:null};
  const r=this.#learnRecord(actor,binding,report,check,c);if(r===null)return {status:"correlated-or-superseded",event:null};
  return {status:"learned",event:this.#append(actor,r,links([report,check,...(r.last===null?[]:[r.last])]))};
 }
 inspect({actor,source,domain,expectedRevision}){this.#ready(expectedRevision);this.#actor(actor);return this.#evaluation(actor,source,domain,this.#world.time)}
 evaluate({actor,source,domain,expectedRevision}){
  const r=this.inspect({actor,source,domain,expectedRevision});return this.#append(actor,r,r.last===null?[]:[r.last]);
 }
 sync({budget=2048,through=this.#world.eventCount}={}){
  const w=this.#world;if(!Number.isSafeInteger(budget)||budget<0||budget>100000||!Number.isSafeInteger(through)||through<this.#cursor||through>w.eventCount)throw Error("Invalid credibility frontier");
  const page=w.events(this.#cursor,Math.min(budget,through-this.#cursor));
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Credibility event gap");
   const r=e.evidence?.sourceCredibility;
   if(e.activityId===mechanism&&r?.profile===this.#profile.id){
    this.#actor(r.actor);
    if(!owned(e,r.actor)||!e.assessment||!living.has(e.state))throw Error("Invalid credibility ownership");
    if(r.kind==="learn"){
     const c=this.#compare(r.actor,r.binding,r.report,r.check,e.id),expected=c&&this.#learnRecord(r.actor,r.binding,r.report,r.check,c);
     if(!expected||!same(r,expected)||!same(e.causes,links([r.report,r.check,...(r.last===null?[]:[r.last])])))throw Error("Invalid credibility learning history");
     this.#rows.set(this.#identity(r.actor,r.source,r.domain),{...clone(r),eventId:e.id});
    }else if(r.kind==="evaluate"){
     const expected=this.#evaluation(r.actor,r.source,r.domain,e.at);
     if(!same(r,expected)||!same(e.causes,r.last===null?[]:[r.last]))throw Error("Invalid credibility evaluation history");
    }else throw Error("Unknown credibility operation");
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===through,work:page.length};
 }
 stats(){return {cursor:this.#cursor,directedDomains:this.#rows.size}}
}
function installSourceCredibility(scheduler,config){
 const credibility=new SourceCredibility({...config,world:scheduler.world}),profile=fingerprint(credibility.configuration());
 scheduler.register({id:"shared.source-credibility."+credibility.configuration().id,execute(){throw Error("Credibility profile has no activation")},saveState:()=>({profile}),loadState:s=>{if(s?.profile!==profile)throw Error("Incompatible credibility profile")}});
 return credibility;
}
export {SourceCredibility,installSourceCredibility,projectCredibilityTrust};
