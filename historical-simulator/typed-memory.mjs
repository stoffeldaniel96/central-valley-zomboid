// Typed actor-local information memory. Trusted, versioned source readers
// define what was available to the actor; neither a journal lookup nor a
// caller-created assertion is a source of subjective knowledge.
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const U=1000000n,mechanism="shared.typed-memory.v1",cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U,eid=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x)),same=(a,b)=>fingerprint(a)===fingerprint(b);
const living=new Set(["susceptible","resistant","incubating","ill"]);
const owned=(e,a)=>e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const types=new Set(["id","boolean","quantity","ratio","actor","nullable-actor"]);
const person=(w,x)=>nat(x)&&x<w.total&&w.locate(x).template==="human";
function typed(w,v,t){return t==="id"?token(v):t==="boolean"?typeof v==="boolean":t==="quantity"?nat(v):t==="ratio"?ratio(v):t==="actor"?person(w,v):t==="nullable-actor"?v===null||person(w,v):false}
class TypedMemory{
 #world;#profile;#bindings=new Map();#actors=new Map();#cursor=0;
 constructor({world,id="reference.typed-memory",bindings,maxEncodings=64,halfLife=20n,maximumAge=100n,minimumStrength=200000n,minimumMargin=50000n}){
  if(!world||!token(id)||!Array.isArray(bindings)||!bindings.length||bindings.length>64||!Number.isSafeInteger(maxEncodings)||maxEncodings<1||maxEncodings>64||!nat(halfLife)||halfLife===0n||!nat(maximumAge)||!ratio(minimumStrength)||minimumStrength===0n||!ratio(minimumMargin))throw Error("Invalid typed memory profile");
  this.#world=world;
  for(const b of bindings){
   if(!exact(b,["id","version","configuration","fields","forget","read"])||!token(b.id)||b.version!==1||this.#bindings.has(b.id)||typeof b.read!=="function"||!b.fields||!exact(b.fields,Object.keys(b.fields))||!Object.keys(b.fields).length||Object.keys(b.fields).length>24||Object.entries(b.fields).some(([k,t])=>!token(k)||!types.has(t))||!b.forget||!exact(b.forget,Object.keys(b.forget))||Object.entries(b.forget).some(([k,v])=>b.fields[k]!=="nullable-actor"||!ratio(v)))throw Error("Invalid typed memory binding");
   const {read,...definition}=b;fingerprint(definition);this.#bindings.set(b.id,{definition:clone(definition),read});
  }
  this.#profile={version:1,id,maxEncodings,halfLife,maximumAge,minimumStrength,minimumMargin,bindings:[...this.#bindings.values()].map(x=>x.definition).sort((a,b)=>cmp(a.id,b.id))};
 }
 boundTo(w){return w===this.#world}
 configuration(){return clone(this.#profile)}
 #actor(actor,live=false){const w=this.#world;if(!person(w,actor))throw Error("Invalid typed memory actor");const p=w.locate(actor);if(live&&!living.has(p.state))throw Error("Ineligible typed memory actor");return p}
 #event(id){const w=this.#world;if(!eid(id)||id>w.eventCount)throw Error("Invalid typed memory event");const e=w.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing typed memory event");return e}
 #ready(revision){if(this.#world.revision!==revision)throw Error("Stale typed memory boundary");if(this.#cursor!==this.#world.eventCount)throw Error("Typed memory projection requires synchronization")}
 #source(actor,binding,sourceEvent,at,before){
  const w=this.#world,b=this.#bindings.get(binding),e=this.#event(sourceEvent),revision=w.revision,time=w.time;
  // Encoding is contemporaneous, never retrospective access to an old fact.
  if(!b||!owned(e,actor)||sourceEvent>=before||e.at!==at)throw Error("Typed memory requires contemporaneous actor-owned source");
  const s=b.read(w,{actor,event:clone(e)});
  if(w.revision!==revision||w.time!==time)throw Error("Typed memory source mutated world");
  const fields=b.definition.fields;
  if(!exact(s,["content","confidence"])||!ratio(s.confidence)||!exact(s.content,Object.keys(fields))||Object.entries(fields).some(([k,t])=>!typed(w,s.content[k],t)))throw Error("Invalid typed memory content");
  return clone(s);
 }
 #state(actor,create=false){let s=this.#actors.get(actor);if(!s&&create){s={rows:[],last:new Map()};this.#actors.set(actor,s)}return s}
 #encoding(e,actor){
  const r=e.evidence?.typedMemory;
  if(!owned(e,actor)||e.activityId!==mechanism||e.assessment||!living.has(e.state)||!exact(r,["version","profile","kind","actor","binding","sourceEvent","strength","content","confidence"])||r.version!==1||r.profile!==this.#profile.id||r.kind!=="encode"||r.actor!==actor||!ratio(r.strength)||r.strength===0n||!same(e.causes,[r.sourceEvent]))throw Error("Invalid typed memory encoding");
  const s=this.#source(actor,r.binding,r.sourceEvent,e.at,e.id);
  if(!same(s.content,r.content)||s.confidence!==r.confidence)throw Error("Invalid typed memory encoding source");
  return {...clone(r),encoding:e.id,encodedAt:e.at};
 }
 #cue(binding,cue){const b=this.#bindings.get(binding);if(!b||!cue||typeof cue!=="object"||Array.isArray(cue)||!Object.keys(cue).length||Object.entries(cue).some(([k,v])=>!Object.hasOwn(b.definition.fields,k)||!typed(this.#world,v,b.definition.fields[k])))throw Error("Invalid typed memory cue");return canonical(cue)}
 #candidate(row,at){const p=this.#profile,age=at-row.encodedAt;if(age<0n)throw Error("Future typed memory encoding");const strength=age>p.maximumAge?0n:row.strength*p.halfLife/(p.halfLife+age),content=clone(row.content);
  for(const [k,minimum] of Object.entries(this.#bindings.get(row.binding).definition.forget))if(strength<minimum)content[k]=null;
  return {encoding:row.encoding,strength,confidence:row.confidence*strength/U,content};
 }
 #rank(actor,binding,cue,at,rows){
  const candidates=rows.filter(r=>r.binding===binding).map(r=>this.#candidate(r,at)).filter(c=>Object.entries(cue).every(([k,v])=>c.content[k]===v));
  candidates.sort((a,b)=>cmp(b.strength,a.strength)||cmp(b.encoding,a.encoding));
  const best=candidates[0],rival=best&&candidates.find(c=>!same(c.content,best.content)),status=!best?"no-match":best.strength<this.#profile.minimumStrength?"below-threshold":rival&&rival.strength>0n&&(best.strength===rival.strength||best.strength-rival.strength<this.#profile.minimumMargin)?"ambiguous":"selected";
  return {version:1,profile:this.#profile.id,kind:"retrieve",actor,binding,at,cue:clone(cue),status,selected:status==="selected"?best.encoding:null,candidates};
 }
 // Read-only preview of an already actor-owned contemporaneous source.
 // A repeated source is not a new encoding opportunity, even if evicted.
 previewEncoding({actor,binding,sourceEvent,expectedRevision}){
  this.#ready(expectedRevision);this.#actor(actor,true);
  const s=this.#source(actor,binding,sourceEvent,this.#world.time,this.#world.eventCount+1);
  if(sourceEvent<=(this.#state(actor)?.last.get(binding)??0))return {status:"already-encoded-or-superseded",content:null,confidence:null};
  return {status:"available",...s};
 }
 projectEncoding(actor,eventId){return this.#encoding(this.#event(eventId),actor)}
 encode({actor,binding,sourceEvent,strength=U,expectedRevision}){
  this.#ready(expectedRevision);const w=this.#world,p=this.#actor(actor,true);
  if(!ratio(strength)||strength===0n)throw Error("Invalid typed memory strength");
  const s=this.#source(actor,binding,sourceEvent,w.time,w.eventCount+1),last=this.#state(actor)?.last.get(binding)??0;
  if(sourceEvent<=last)throw Error("Typed memory source already encoded or superseded");
  const r={version:1,profile:this.#profile.id,kind:"encode",actor,binding,sourceEvent,strength,...s};
  const e=w.recordParticipation({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Explicit typed information memory encoding",causes:[sourceEvent],evidence:{typedMemory:r}});this.sync({budget:1});return e;
 }
 inspect({actor,binding,cue,expectedRevision}){this.#ready(expectedRevision);this.#actor(actor);return this.#rank(actor,binding,this.#cue(binding,cue),this.#world.time,this.#state(actor)?.rows??[])}
 recall({actor,binding,cue,expectedRevision}){
  this.#ready(expectedRevision);const w=this.#world,p=this.#actor(actor,true),r=this.inspect({actor,binding,cue,expectedRevision}),write=r.selected===null?"recordAssessment":"recordParticipation";
  const e=w[write]({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:r.selected===null?"Unsuccessful typed memory retrieval":"Explicit modeled typed information recall",causes:r.candidates.map(c=>c.encoding).sort(cmp),evidence:{typedMemory:r}});this.sync({budget:1});return e;
 }
 // Historical local witness projection validates all recorded candidates,
 // not completeness of the historical active window (sync does that).
 projectRecall(actor,eventId){
  const e=this.#event(eventId),r=e.evidence?.typedMemory;
  if(!owned(e,actor)||e.activityId!==mechanism||e.assessment||!living.has(e.state)||r?.profile!==this.#profile.id||r.kind!=="retrieve"||r.actor!==actor||r.at!==e.at||r.status!=="selected"||!Array.isArray(r.candidates)||!r.candidates.length||r.candidates.length>this.#profile.maxEncodings||new Set(r.candidates.map(c=>c.encoding)).size!==r.candidates.length||r.candidates.some(c=>!eid(c.encoding)||c.encoding>=e.id))throw Error("Not an actor-owned typed recall");
  const rows=r.candidates.map(c=>this.#encoding(this.#event(c.encoding),actor)),expected=this.#rank(actor,r.binding,this.#cue(r.binding,r.cue),e.at,rows);
  if(!same(r,expected)||!same(e.causes,r.candidates.map(c=>c.encoding).sort(cmp)))throw Error("Invalid typed recall witness");
  const c=r.candidates[0],row=rows.find(x=>x.encoding===c.encoding);
  return {eventId,actor,binding:r.binding,sourceEvent:row.sourceEvent,content:clone(c.content),confidence:c.confidence,strength:c.strength};
 }
 // Actor-facing result deliberately excludes administrative source-event IDs,
 // original unremembered fields and competing candidate trace content.
 readRecall(actor,eventId){const {binding,content,confidence,strength}=this.projectRecall(actor,eventId);return {binding,content,confidence,strength}}
 sync({budget=2048,through=this.#world.eventCount}={}){
  const w=this.#world;if(!Number.isSafeInteger(budget)||budget<0||budget>100000||!Number.isSafeInteger(through)||through<this.#cursor||through>w.eventCount)throw Error("Invalid typed memory frontier");
  const page=w.events(this.#cursor,Math.min(budget,through-this.#cursor));
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Typed memory event gap");
   const r=e.evidence?.typedMemory;
   if(e.activityId===mechanism&&r?.profile===this.#profile.id){
    this.#actor(r.actor);
    if(r.kind==="encode"){
     const row=this.#encoding(e,r.actor),s=this.#state(r.actor,true);
     if(row.sourceEvent<=(s.last.get(row.binding)??0))throw Error("Invalid typed memory source chronology");
     s.last.set(row.binding,row.sourceEvent);s.rows.push(row);if(s.rows.length>this.#profile.maxEncodings)s.rows.shift();
    }else if(r.kind==="retrieve"){
     const expected=this.#rank(r.actor,r.binding,this.#cue(r.binding,r.cue),e.at,this.#state(r.actor)?.rows??[]);
     if(!owned(e,r.actor)||!living.has(e.state)||!same(r,expected)||!!e.assessment!==(r.selected===null)||!same(e.causes,r.candidates.map(c=>c.encoding).sort(cmp)))throw Error("Invalid typed memory retrieval history");
    }else throw Error("Unknown typed memory operation");
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===through,work:page.length};
 }
 stats(){return {cursor:this.#cursor,actors:this.#actors.size,activeEncodings:[...this.#actors.values()].reduce((n,s)=>n+s.rows.length,0)}}
}
function installTypedMemory(scheduler,config){
 const memory=new TypedMemory({...config,world:scheduler.world}),profile=fingerprint(memory.configuration());
 scheduler.register({id:"shared.typed-memory."+memory.configuration().id,execute(){throw Error("Typed memory profile has no activation")},saveState:()=>({profile}),loadState:s=>{if(s?.profile!==profile)throw Error("Incompatible typed memory profile")}});
 return memory;
}
export {TypedMemory,installTypedMemory};
