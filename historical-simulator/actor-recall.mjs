// Actor-local, bounded retrieval over explicitly encoded semantic memories.
// Journal evidence remains immutable; the active retrieval window is not a
// complete autobiography or a global history query.
import {projectSubjectiveFact,commitSubjectiveRecord} from "./subjective-history.mjs";
import {normalizeSemanticFrame} from "./subjective-model.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const U=1000000n,mechanism="reference.memory-retrieval.v1",cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const living=new Set(["susceptible","resistant","incubating","ill"]),clone=x=>structuredClone(x);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x)),same=(a,b)=>fingerprint(a)===fingerprint(b);
const owned=(e,a)=>e.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const frameEqual=(a,b)=>a.meaning===b.meaning&&a.other===b.other&&a.stance===b.stance;
function normalizeCue(w,cue){
 if(!cue||typeof cue!=="object"||Array.isArray(cue)||!Object.keys(cue).length||Object.keys(cue).some(k=>!["meaning","other","stance"].includes(k)))throw Error("Invalid memory cue");
 const frame=normalizeSemanticFrame({meaning:"memory-cue",other:null,stance:"evaluation",...cue});
 if(frame.other!==null&&(frame.other>=w.total||w.locate(frame.other).template!=="human"))throw Error("Invalid memory cue referent");
 return Object.fromEntries(Object.keys(cue).sort(cmp).map(k=>[k,frame[k]]));
}
class ActorRecall{
 #world;#profile;#cursor=0;#actors=new Map();
 constructor({world,id="reference.actor-recall",maxEncodings=64,halfLife=20n,maximumAge=100n,minimumStrength=200000n,minimumMargin=50000n}){
  if(!world||!token(id)||!Number.isSafeInteger(maxEncodings)||maxEncodings<1||maxEncodings>256||!nat(halfLife)||halfLife===0n||!nat(maximumAge)||!ratio(minimumStrength)||minimumStrength===0n||!ratio(minimumMargin))throw Error("Invalid actor recall profile");
  this.#world=world;this.#profile={version:1,id,maxEncodings,halfLife,maximumAge,minimumStrength,minimumMargin};
 }
 boundTo(w){return w===this.#world}
 configuration(){return clone(this.#profile)}
 #actor(actor,live=false){const w=this.#world;if(!nat(actor)||actor>=w.total)throw Error("Invalid memory actor");const p=w.locate(actor);if(p.template!=="human"||live&&!living.has(p.state))throw Error("Ineligible memory actor");return p}
 #ready(revision){if(this.#world.revision!==revision)throw Error("Stale memory boundary");if(this.#cursor!==this.#world.eventCount)throw Error("Memory projection requires synchronization")}
 #rank(actor,cue,at){
  const p=this.#profile,candidates=[];
  for(const row of this.#actors.get(actor)??[]){
   if(!Object.entries(cue).every(([k,v])=>row.frame[k]===v))continue;
   const age=at-row.at;if(age<0n)throw Error("Future memory encoding");
   const score=age>p.maximumAge?0n:row.confidence*p.halfLife/(p.halfLife+age);
   candidates.push({encoding:row.encoding,encodedAt:row.at,frame:clone(row.frame),confidence:row.confidence,age,score});
  }
  candidates.sort((a,b)=>cmp(b.score,a.score)||cmp(b.encodedAt,a.encodedAt)||cmp(b.encoding,a.encoding));
  const best=candidates[0],competitor=best&&candidates.find(x=>!frameEqual(x.frame,best.frame));
  const status=!best?"no-match":best.score<p.minimumStrength?"below-threshold":competitor&&competitor.score>0n&&(best.score===competitor.score||best.score-competitor.score<p.minimumMargin)?"ambiguous":"selected";
  return {version:1,profile:p.id,actor,at,cue:clone(cue),candidates,status,selected:status==="selected"?best.encoding:null};
 }
 inspect({actor,cue,expectedRevision}){
  this.#ready(expectedRevision);this.#actor(actor);return this.#rank(actor,normalizeCue(this.#world,cue),this.#world.time);
 }
 // One committed event per attempt. Successful retrieval is an actual
 // subjective recall record, not an assessment standing in for experience.
 recall({actor,cue,expectedRevision}){
  this.#ready(expectedRevision);const w=this.#world,p=this.#actor(actor,true),r=this.#rank(actor,normalizeCue(w,cue),w.time);
  let e;
  if(r.selected!==null){
   const c=r.candidates[0];
   e=commitSubjectiveRecord(w,{expectedRevision,actor,kind:"recall",frame:c.frame,confidence:c.score,source:c.encoding,retrieval:r});
  }else{
   e=w.recordAssessment({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled memory retrieval without recall",causes:r.candidates.map(c=>c.encoding).sort(cmp),evidence:{memoryRetrieval:r}});
  }
  this.sync({budget:1});return e;
 }
 sync({budget=2048,through=this.#world.eventCount}={}){
  const w=this.#world;if(!Number.isSafeInteger(budget)||budget<0||budget>100000||!Number.isSafeInteger(through)||through<this.#cursor||through>w.eventCount)throw Error("Invalid memory frontier");
  const page=w.events(this.#cursor,Math.min(budget,through-this.#cursor));
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Memory event gap");
   const sr=e.evidence?.subjectiveRecord,r=e.evidence?.memoryRetrieval;
   if(r?.profile===this.#profile.id){
    this.#actor(r.actor);
    const expected=this.#rank(r.actor,normalizeCue(w,r.cue),e.at);
    if(!owned(e,r.actor)||!living.has(e.state)||!same(r,expected))throw Error("Invalid modeled memory retrieval history");
    if(r.selected!==null){
     const fact=projectSubjectiveFact(w,e,r.actor),c=r.candidates[0];
     if(e.activityId!=="reference.subjective-record.v1"||e.assessment||fact?.kind!=="semantic-recall"||fact.sourceEvent!==c.encoding||fact.confidence!==c.score||!frameEqual(fact.frame,c.frame)||!same(e.causes,r.candidates.map(x=>x.encoding).sort(cmp)))throw Error("Invalid selected memory recall history");
    }else if(e.activityId!==mechanism||!e.assessment||sr!==undefined||!same(e.causes,r.candidates.map(c=>c.encoding).sort(cmp)))throw Error("Invalid unsuccessful memory retrieval history");
   }
   if(e.kind==="activity"&&e.activityId==="reference.subjective-record.v1"&&sr?.kind==="memory-encoding"){
    this.#actor(sr.actor);const fact=projectSubjectiveFact(w,e,sr.actor);
    if(!fact||fact.kind!=="semantic-memory-encoding")throw Error("Invalid explicit memory encoding");
    let rows=this.#actors.get(sr.actor);if(!rows){rows=[];this.#actors.set(sr.actor,rows)}
    rows.push({encoding:e.id,at:e.at,frame:clone(fact.frame),confidence:fact.confidence});
    if(rows.length>this.#profile.maxEncodings)rows.shift();
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===through,work:page.length};
 }
 stats(){return {cursor:this.#cursor,actors:this.#actors.size,activeEncodings:[...this.#actors.values()].reduce((n,a)=>n+a.length,0)}}
}
function installActorRecall(scheduler,config={}){
 const recall=new ActorRecall({...config,world:scheduler.world}),profile=fingerprint(recall.configuration());
 scheduler.register({id:"reference.actor-recall."+recall.configuration().id,execute(){throw Error("Memory profile has no activation")},saveState:()=>({profile}),loadState:s=>{if(s?.profile!==profile)throw Error("Incompatible actor recall profile")}});
 return recall;
}
export {ActorRecall,installActorRecall};
