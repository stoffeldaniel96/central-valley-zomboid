import {createHash,randomUUID} from "node:crypto";
import {open,mkdir,link,unlink,opendir} from "node:fs/promises";
import {resolve,join,dirname} from "node:path";
import {encodeCheckpoint,decodeCheckpoint} from "./checkpoint-codec.mjs";
import {writeCheckpointGenerationFromParts,restoreCheckpointGenerationPaged} from "./checkpoint-segments.node.mjs";
import {DurableHostSession} from "./durable-host.mjs";

const sha=s=>createHash("sha256").update(s,"utf8").digest("hex");
const name=i=>String(i).padStart(16,"0")+".json";
async function syncDirectory(path){
 if(process.platform==="win32")return;
 const f=await open(path,"r");try{await f.sync()}finally{await f.close()}
}
class NodeDurableHostStore{
 #directory;#inputs;#generations;#registry;#settings;#maxEntries;#maxRecordBytes;
 constructor({directory,registry,settings={},maxInputs=10000,maxRecordBytes=8*1024*1024}){
  if(!Number.isSafeInteger(maxInputs)||maxInputs<1||!Number.isSafeInteger(maxRecordBytes)||maxRecordBytes<1)throw Error("Invalid durable store limits");
  this.#directory=resolve(directory);this.#inputs=join(this.#directory,"inputs");this.#generations=join(this.#directory,"generations");
  this.#registry=registry;this.#settings={...settings};this.#maxEntries=maxInputs;this.#maxRecordBytes=maxRecordBytes;
 }
 async #prepare(){
  // Parent directory must already exist; no silent recursive location creation.
  await mkdir(this.#directory).catch(e=>{if(e.code!=="EEXIST")throw e});
  await mkdir(this.#inputs).catch(e=>{if(e.code!=="EEXIST")throw e});
  await syncDirectory(this.#directory);await syncDirectory(dirname(this.#directory));
 }
 async latestInput(){
  await this.#prepare();
  let count=0,latest=0,examined=0;
  for await(const e of await opendir(this.#inputs)){
   if(++examined>this.#maxEntries+1024)throw Error("Durable input catalog budget exceeded");
   if(/^\d{16}\.json\.[0-9a-f-]{36}\.tmp$/.test(e.name)&&e.isFile())continue;
   if(!/^\d{16}\.json$/.test(e.name)||!e.isFile())throw Error("Unexpected durable input entry");
   const i=Number(e.name.slice(0,16));
   if(!Number.isSafeInteger(i)||i<1||i>this.#maxEntries||name(i)!==e.name)throw Error("Invalid durable input entry");
   count++;latest=Math.max(latest,i);
  }
  if(count!==latest)throw Error("Missing durable input range");
  await syncDirectory(this.#inputs);return latest;
 }
 async read(index){
  if(!Number.isSafeInteger(index)||index<1||index>this.#maxEntries)throw Error("Invalid durable input index");
  const f=await open(join(this.#inputs,name(index)),"r");
  try{
   const stat=await f.stat();if(!stat.isFile()||stat.size<1||stat.size>this.#maxRecordBytes)throw Error("Durable input byte budget exceeded");
   const bytes=Buffer.alloc(stat.size);let offset=0;
   while(offset<bytes.length){const {bytesRead}=await f.read(bytes,offset,bytes.length-offset,offset);if(!bytesRead)throw Error("Incomplete durable input");offset+=bytesRead}
   if((await f.stat()).size!==stat.size)throw Error("Durable input changed during read");
   return decodeCheckpoint(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes));
  }finally{await f.close()}
 }
 async append(record){
  if(!Number.isSafeInteger(record.index)||record.index<1||record.index>this.#maxEntries)throw Error("Invalid durable input index");
  const bytes=Buffer.from(encodeCheckpoint(record),"utf8");
  if(bytes.length>this.#maxRecordBytes)throw Error("Durable input byte budget exceeded");
  const target=join(this.#inputs,name(record.index)),temp=target+"."+randomUUID()+".tmp";
  try{
   const f=await open(temp,"wx");try{await f.writeFile(bytes);await f.sync()}finally{await f.close()}
   await link(temp,target);await syncDirectory(this.#inputs);
  }finally{await unlink(temp).catch(e=>{if(e.code!=="ENOENT")throw e})}
 }
 async save(parts,expectedGeneration){
  await this.#prepare();
  return writeCheckpointGenerationFromParts(this.#generations,parts,{...this.#settings,expectedGeneration});
 }
 async load(){
  const result=await restoreCheckpointGenerationPaged(this.#generations,{...this.#settings,registry:this.#registry});
  if(result.state?.format!=="host-service")throw Error("Not a durable host generation");
  await syncDirectory(this.#generations);await syncDirectory(this.#directory);
  return {generation:result.generation,sha256:result.sha256,state:result.state,service:result.restored};
 }
}
async function createDurableHost({service,stream,directory,registry,settings,maxInputs,maxRecordBytes,...limits}){
 const store=new NodeDurableHostStore({directory,registry,settings,maxInputs,maxRecordBytes});
 return DurableHostSession.create({service,stream,store,hash:sha,maxInputs,...limits});
}
async function recoverDurableHost({directory,registry,settings,maxInputs,maxRecordBytes,...options}){
 const store=new NodeDurableHostStore({directory,registry,settings,maxInputs,maxRecordBytes});
 return DurableHostSession.recover({store,hash:sha,maxInputs,...options});
}
export {NodeDurableHostStore,createDurableHost,recoverDurableHost};
