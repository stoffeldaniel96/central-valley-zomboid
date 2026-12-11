import {encodeCheckpoint,decodeCheckpoint} from "./checkpoint-codec.mjs";

const clone=x=>decodeCheckpoint(encodeCheckpoint(x));
const canonical=x=>Array.isArray(x)?x.map(canonical):x!==null&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const exact=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const text=(s,k)=>{if(typeof s!=="string"||!s.trim()||s.length>256)throw Error("Invalid "+k);return s};
const digest=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const ZERO="0".repeat(64);
function basis(service){
 const s=service.status();
 if(!s.settled)throw Error("Durable input requires a settled boundary");
 return {world:s.world,branch:s.branch,time:s.time,revision:s.revision,eventCount:s.eventCount,projectionRevision:s.projectionRevision};
}
function inputOf(input){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid durable input");
 if(input.op==="command"&&Object.keys(input).length===2&&input.command&&typeof input.command==="object")return clone(input);
 if(input.op==="target"&&Object.keys(input).length===2&&Object.hasOwn(input,"target")){
  const t=input.target;
  if(typeof t==="number"&&!Number.isSafeInteger(t)||typeof t!=="bigint"&&typeof t!=="number"&&!(typeof t==="string"&&/^\d+$/.test(t)))throw Error("Invalid durable target");
  const target=BigInt(t);if(target<0n)throw Error("Invalid durable target");return {op:"target",target};
 }
 throw Error("Unknown durable input");
}
function apply(service,input){return input.op==="command"?service.command(input.command):service.requestThrough(input.target)}
function pin(stream,through,head){return {version:1,stream,through,head}}
function validatePin(p){
 if(!p||p.version!==1||Object.keys(p).length!==4||!nat(p.through)||!digest(p.head)||(p.through===0)!==(p.head===ZERO))throw Error("Invalid durable checkpoint pin");
 text(p.stream,"stream");return p;
}
function validateRecord(record,index,stream,head,hash){
 if(!record||record.version!==1||Object.keys(record).length!==8||record.index!==index||record.stream!==stream||
    record.previous!==head||!digest(record.hash))throw Error("Durable input chain mismatch at "+index);
 const {hash:stored,...payload}=record;
 if(hash(encodeCheckpoint(payload))!==stored)throw Error("Durable input checksum mismatch at "+index);
 if(!exact(record.input,inputOf(record.input)))throw Error("Invalid durable input encoding");
 return record;
}
function savedIdentity(result){
 if(!result||!Number.isSafeInteger(result.generation)||result.generation<1||!digest(result.sha256))throw Error("Invalid saved generation identity");
 return {generation:result.generation,sha256:result.sha256};
}
const READS=new Set(["demand","receipt","physicalContracts","events","poll","reconcileNative","reconcileMissing","inquiryBasis","inquiry","timelineBasis","previewStart","previewStatus","previewSlice","previewFrames","previewDrop","selectionStart","selectionSlice","selectionDrop"]);

// Single externally fenced writer. Successful inputs are applied to private
// memory and published before any receipt or state is exposed. Callers keep
// durable intents until receipt confirmation. A crash before publication
// discards that private attempt; an ambiguous publication poisons the writer.
class DurableHostSession{
 #service;#store;#hash;#stream;#through=0;#head=ZERO;#saved;#savedThrough=0;#busy=false;#failed=null;#limit;#inputBytes;
 constructor({service,store,hash,stream,maxInputs=10000,maxInputChars=262144}){
  if(!Number.isSafeInteger(maxInputs)||maxInputs<1||!Number.isSafeInteger(maxInputChars)||maxInputChars<1||typeof hash!=="function")throw Error("Invalid durable limits");
  this.#service=service;this.#store=store;this.#hash=hash;this.#stream=text(stream,"stream");this.#limit=maxInputs;this.#inputBytes=maxInputChars;
 }
 #guard(){if(this.#busy)throw Error("Durable session busy");if(this.#failed)throw Error("Durable session requires recovery: "+this.#failed)}
 #poison(error){this.#failed=String(error?.message??error);throw Error("Durable session requires recovery: "+this.#failed)}
 #pin(){return pin(this.#stream,this.#through,this.#head)}
 #capture(){const parts=this.#service.checkpointParts();return {...parts,state:{...parts.state,recovery:this.#pin()}}}
 #checkInput(input){const q=inputOf(input);if(encodeCheckpoint(q).length>this.#inputBytes)throw Error("Durable input size limit");return q}
 static async create({service,store,hash,stream,...limits}){
  const session=new DurableHostSession({service,store,hash,stream,...limits});
  basis(service);
  if(await store.latestInput()!==0)throw Error("Durable input stream is not empty");
  const result=await store.save(session.#capture(),0);
  session.#saved=savedIdentity(result);if(session.#saved.generation!==1)throw Error("Invalid initial generation");
  return session;
 }
 static async recover({store,hash,expectedStream,expectedGeneration,expectedSha256,expectedThrough,maxRecoverySlices=1000000,replayBudget=4096,...limits}){
  if(!Number.isSafeInteger(maxRecoverySlices)||maxRecoverySlices<1||!Number.isSafeInteger(replayBudget)||replayBudget<1)throw Error("Invalid recovery budget");
  const loaded=await store.load(),saved=savedIdentity(loaded),p=validatePin(loaded.state?.recovery);
  if(expectedStream!==undefined&&p.stream!==expectedStream||expectedGeneration!==undefined&&saved.generation!==expectedGeneration||
     expectedSha256!==undefined&&saved.sha256!==expectedSha256)throw Error("Durable generation identity mismatch");
  const session=new DurableHostSession({service:loaded.service,store,hash,stream:p.stream,...limits});
  const latest=await store.latestInput();
  if(!nat(latest)||latest<p.through||latest>session.#limit||expectedThrough!==undefined&&latest!==expectedThrough)throw Error("Durable input frontier mismatch");
  let slices=0;
  function drain(){
   while(!loaded.service.status().settled){
    if(++slices>maxRecoverySlices)throw Error("Durable recovery slice budget exceeded");
    loaded.service.slice({workBudget:replayBudget});
   }
  }
  // Audit the retained prefix, including records before the checkpoint.
  // No silent fallback to an older generation or missing suffix.
  for(let i=1;i<=latest;i++){
   const record=validateRecord(await store.read(i),i,p.stream,session.#head,hash);
   session.#checkInput(record.input);
   if(i>p.through){
    drain();
    if(!exact(basis(loaded.service),record.before))throw Error("Durable replay basis mismatch at "+i);
    const outcome=apply(loaded.service,record.input);
    if(!exact(outcome,record.outcome))throw Error("Durable replay receipt mismatch at "+i);
   }
   session.#through=i;session.#head=record.hash;
   if(i===p.through&&record.hash!==p.head)throw Error("Durable checkpoint journal pin mismatch");
  }
  drain();session.#saved=saved;session.#savedThrough=p.through;return session;
 }
 status(){
  // Failed/busy sessions never expose speculative authoritative state.
  if(this.#failed||this.#busy)return {state:this.#failed?"recovery-required":"busy",stream:this.#stream,through:this.#through,head:this.#head,saved:this.#saved??null,error:this.#failed};
  return {state:"ready",stream:this.#stream,through:this.#through,head:this.#head,saved:{...this.#saved,through:this.#savedThrough},simulation:this.#service.status()};
 }
 read(op,...args){this.#guard();if(!READS.has(op))throw Error("Invalid durable read");return this.#service[op](...args)}
 async receipt(index){
  this.#guard();if(!Number.isSafeInteger(index)||index<1)throw Error("Invalid durable input index");
  if(index>this.#through)return {status:"not-accepted",index,through:this.#through};
  this.#busy=true;
  try{
   const r=await this.#store.read(index);
   validateRecord(r,index,this.#stream,r?.previous,this.#hash);
   if(index===this.#through&&r.hash!==this.#head)throw Error("Durable receipt frontier mismatch");
   return {status:"accepted",index,hash:r.hash,outcome:clone(r.outcome)};
  }catch(e){return this.#poison(e)}finally{this.#busy=false}
 }
 async submit({index,input}){
  this.#guard();if(!Number.isSafeInteger(index)||index<1||index>this.#limit)throw Error("Invalid durable input index");
  const q=this.#checkInput(input);
  if(index>this.#through+1)throw Error("Out-of-order durable input");
  if(index<=this.#through){
   this.#busy=true;
   try{
    const r=await this.#store.read(index);
    validateRecord(r,index,this.#stream,r?.previous,this.#hash);
    if(index===this.#through&&r.hash!==this.#head)throw Error("Durable receipt frontier mismatch");
    if(!exact(q,r.input))return {status:"conflict",index};
    return {status:"accepted",index,hash:r.hash,outcome:clone(r.outcome)};
   }catch(e){return this.#poison(e)}finally{this.#busy=false}
  }
  const before=basis(this.#service);
  this.#busy=true;
  try{
   const outcome=apply(this.#service,q);
   const payload={version:1,stream:this.#stream,index,previous:this.#head,before,input:q,outcome:clone(outcome)};
   const record={...payload,hash:this.#hash(encodeCheckpoint(payload))};
   validateRecord(record,index,this.#stream,this.#head,this.#hash);
   // The durable acknowledgment boundary: no host may act on a private grant.
   await this.#store.append(record);
   this.#through=index;this.#head=record.hash;
   return {status:"accepted",index,hash:record.hash,outcome:clone(outcome)};
  }catch(e){return this.#poison(e)}finally{this.#busy=false}
 }
 slice(options={}){
  this.#guard();
  try{return this.#service.slice(options)}catch(e){return this.#poison(e)}
 }
 async save(){
  this.#guard();basis(this.#service);this.#busy=true;
  try{
   if(await this.#store.latestInput()!==this.#through)throw Error("Durable input frontier changed");
   const prior=this.#saved.generation,result=await this.#store.save(this.#capture(),prior);
   const saved=savedIdentity(result);if(saved.generation!==prior+1)throw Error("Invalid next generation");
   this.#saved=saved;this.#savedThrough=this.#through;
   return {...result,stream:this.#stream,through:this.#through,head:this.#head};
  }catch(e){return this.#poison(e)}finally{this.#busy=false}
 }
 // A matching pin still requires native inventory reconciliation.
 compareNativePin(native){
  this.#guard();
  if(!native||native.version!==1||!Number.isSafeInteger(native.generation)||native.generation<1||!nat(native.through)||!digest(native.sha256)||!digest(native.head))
   throw Error("Invalid native save pin");
  text(native.host,"host");text(native.nativeSaveId,"native save id");
  if(native.stream!==this.#stream||native.basis?.world!==this.#service.status().world||native.basis?.branch!==this.#service.status().branch)
   return {classification:"foreign-lineage",inventoryRequired:true};
  if(native.generation>this.#saved.generation||native.through>this.#through)return {classification:"native-ahead",inventoryRequired:true};
  if(native.generation<this.#saved.generation||native.through<this.#through)return {classification:"native-behind",inventoryRequired:true};
  if(native.sha256!==this.#saved.sha256||native.head!==this.#head||native.through!==this.#savedThrough)
   return {classification:"pin-conflict",inventoryRequired:true};
  const s=this.#service.status();
  if(!s.settled||!exact(native.basis,basis(this.#service)))return {classification:"basis-conflict",inventoryRequired:true};
  return {classification:"matching-he-generation",inventoryRequired:true,nativePublicationVerified:false};
 }
 // A native save may attach this pin to its own independently durable
 // metadata. This is not evidence that native publication occurred.
 nativeSavePin({host,nativeSaveId}){
  this.#guard();const b=basis(this.#service);text(host,"host");text(nativeSaveId,"native save id");
  if(this.#savedThrough!==this.#through)throw Error("Native save requires current confirmed HE generation");
  return {version:1,host,nativeSaveId,stream:this.#stream,...this.#saved,through:this.#through,head:this.#head,basis:b};
 }
}
export {DurableHostSession};
