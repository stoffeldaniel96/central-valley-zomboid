import { createHash, randomUUID } from "node:crypto";
import { openSync, closeSync, readSync, writeFileSync, fstatSync, fsyncSync, mkdirSync, linkSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { open, link, unlink } from "node:fs/promises";

// Same content-addressed chunk namespace, SHA-256 and default chunk
// boundaries as the segmented checkpoint adapter. Pages are not another
// ledger: the live journal owns their ordering and references. No GC.
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const validHash=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const fail=message=>{throw Error("History page store: "+message)};
function syncDir(path){
  if(process.platform==="win32")return;
  const fd=openSync(path,"r");try{fsyncSync(fd)}finally{closeSync(fd)}
}
function readChunk(dir,c){
  const fd=openSync(join(dir,c.sha256),"r");
  try{
    const s=fstatSync(fd);
    if(!s.isFile()||s.size!==c.bytes)fail("invalid chunk length "+c.sha256);
    const bytes=Buffer.alloc(c.bytes);
    for(let offset=0;offset<bytes.length;){
      const n=readSync(fd,bytes,offset,bytes.length-offset,offset);
      if(!n)fail("truncated chunk "+c.sha256);offset+=n;
    }
    if(readSync(fd,Buffer.alloc(1),0,1,bytes.length))fail("chunk grew during read "+c.sha256);
    if(digest(bytes)!==c.sha256)fail("corrupted chunk "+c.sha256);
    return bytes;
  }finally{closeSync(fd)}
}
function publish(dir,c,bytes){
  try{readChunk(dir,c);return false}catch(e){if(e.code!=="ENOENT")throw e}
  const target=join(dir,c.sha256),temp=target+"."+randomUUID()+".tmp";
  let created=false;
  try{
    const fd=openSync(temp,"wx");created=true;
    try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
    try{linkSync(temp,target);return true}catch(e){
      if(e.code!=="EEXIST")throw e;
      readChunk(dir,c);return false;
    }
  }finally{if(created)unlinkSync(temp)}
}
async function syncDirAsync(path){
  if(process.platform==="win32")return;
  const fd=await open(path,"r");try{await fd.sync()}finally{await fd.close()}
}
async function readChunkAsync(dir,c){
  const fd=await open(join(dir,c.sha256),"r");
  try{
    const s=await fd.stat();
    if(!s.isFile()||s.size!==c.bytes)fail("invalid chunk length "+c.sha256);
    const bytes=Buffer.alloc(c.bytes);
    for(let offset=0;offset<bytes.length;){
      const {bytesRead}=await fd.read(bytes,offset,bytes.length-offset,offset);
      if(!bytesRead)fail("truncated chunk "+c.sha256);offset+=bytesRead;
    }
    if((await fd.read(Buffer.alloc(1),0,1,bytes.length)).bytesRead)fail("chunk grew during read "+c.sha256);
    if(digest(bytes)!==c.sha256)fail("corrupted chunk "+c.sha256);
    return bytes;
  }finally{await fd.close()}
}
async function publishAsync(dir,c,bytes){
  try{await readChunkAsync(dir,c);return false}catch(e){if(e.code!=="ENOENT")throw e}
  const target=join(dir,c.sha256),temp=target+"."+randomUUID()+".tmp";
  let created=false;
  try{
    const fd=await open(temp,"wx");created=true;
    try{await fd.writeFile(bytes);await fd.sync()}finally{await fd.close()}
    try{await link(temp,target);return true}catch(e){
      if(e.code!=="EEXIST")throw e;
      await readChunkAsync(dir,c);return false;
    }
  }finally{if(created)await unlink(temp)}
}
class NodeHistoryPageStore {
  #root;#dir;#chunkBytes;#maxPageBytes;#verified=new WeakSet();
  #stats={puts:0,gets:0,newChunks:0,reusedChunks:0,newBytes:0,reusedBytes:0,readBytes:0};
  constructor(root,{chunkBytes=1024*1024,maxPageBytes=256*1024*1024}={}){
    if(!positive(chunkBytes)||chunkBytes>8*1024*1024||!positive(maxPageBytes)||maxPageBytes>2**31-1)fail("invalid byte limits");
    this.#root=resolve(root);this.#dir=join(this.#root,"historical-checkpoint-segments-v1");
    this.#chunkBytes=chunkBytes;this.#maxPageBytes=maxPageBytes;
    try{mkdirSync(this.#dir)}catch(e){if(e.code!=="EEXIST")throw e}
  }
  #pageBytes(encoded){
    if(typeof encoded!=="string")fail("encoded page required");
    const length=Buffer.byteLength(encoded,"utf8");
    if(!positive(length)||length>this.#maxPageBytes)fail("page byte budget exceeded");
    const bytes=Buffer.from(encoded,"utf8");
    // Reject replacement characters introduced by UTF-8 normalization
    // rather than allowing a changed value to become authoritative.
    if(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)!==encoded)fail("non-roundtrippable UTF-8");
    return bytes;
  }
  #reference(bytes,chunks){
    this.#stats.puts++;
    const reference=Object.freeze({format:"historical-simulator-runtime-page",version:1,
      bytes:bytes.length,sha256:digest(bytes),chunks:Object.freeze(chunks)});
    this.#verified.add(reference);return reference;
  }
  put(encoded){
    const bytes=this.#pageBytes(encoded),chunks=[];
    for(let at=0;at<bytes.length;at+=this.#chunkBytes){
      const part=bytes.subarray(at,at+this.#chunkBytes);
      const c=Object.freeze({sha256:digest(part),bytes:part.length});
      chunks.push(c);
      if(publish(this.#dir,c,part)){this.#stats.newChunks++;this.#stats.newBytes+=part.length}
      else{this.#stats.reusedChunks++;this.#stats.reusedBytes+=part.length}
    }
    syncDir(this.#dir);syncDir(this.#root);return this.#reference(bytes,chunks);
  }
  async putAsync(encoded){
    const bytes=this.#pageBytes(encoded),chunks=[];
    for(let at=0;at<bytes.length;at+=this.#chunkBytes){
      const part=bytes.subarray(at,at+this.#chunkBytes);
      const c=Object.freeze({sha256:digest(part),bytes:part.length});chunks.push(c);
      if(await publishAsync(this.#dir,c,part)){this.#stats.newChunks++;this.#stats.newBytes+=part.length}
      else{this.#stats.reusedChunks++;this.#stats.reusedBytes+=part.length}
    }
    await syncDirAsync(this.#dir);await syncDirAsync(this.#root);return this.#reference(bytes,chunks);
  }
  #validateReference(ref){
    if(!ref||ref.format!=="historical-simulator-runtime-page"||ref.version!==1||
       !positive(ref.bytes)||ref.bytes>this.#maxPageBytes||!validHash(ref.sha256)||
       !Array.isArray(ref.chunks)||!ref.chunks.length||ref.chunks.length>ref.bytes)fail("invalid page reference");
    let remaining=ref.bytes;
    for(const c of ref.chunks){
      if(!c||!validHash(c.sha256)||!positive(c.bytes)||c.bytes>8*1024*1024||c.bytes>remaining)fail("invalid chunk reference");
      remaining-=c.bytes;
    }
    if(remaining)fail("incomplete page reference");
  }
  get(ref){
    this.#validateReference(ref);
    const bytes=Buffer.alloc(ref.bytes);let offset=0;
    for(const c of ref.chunks){
      const part=readChunk(this.#dir,c);part.copy(bytes,offset);offset+=part.length;this.#stats.readBytes+=part.length;
    }
    return this.#decodeReference(ref,bytes);
  }
  async getAsync(ref){
    this.#validateReference(ref);
    // Snapshot descriptors before yielding to host code.
    const immutable=Object.isFrozen(ref)&&Object.isFrozen(ref.chunks)&&ref.chunks.every(Object.isFrozen);
    const copy=immutable?ref:{...ref,chunks:ref.chunks.map(c=>({...c}))};
    const bytes=Buffer.alloc(copy.bytes);let offset=0;
    for(const c of copy.chunks){
      const part=await readChunkAsync(this.#dir,c);part.copy(bytes,offset);offset+=part.length;this.#stats.readBytes+=part.length;
    }
    return this.#decodeReference(copy,bytes);
  }
  #decodeReference(ref,bytes){
    if(digest(bytes)!==ref.sha256)fail("corrupted or reordered page");
    const encoded=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
    this.#stats.gets++;
    // Only deeply immutable descriptors can be reused after verification.
    if(Object.isFrozen(ref)&&Object.isFrozen(ref.chunks)&&ref.chunks.every(Object.isFrozen))this.#verified.add(ref);
    return encoded;
  }
  // Return only previously verified descriptors in the same object
  // namespace and with exactly the requested chunk layout.
  reusableReference(ref,directory,chunkBytes){
    if(resolve(directory)!==this.#dir||!this.#verified.has(ref))return null;
    let remaining=ref.bytes;
    for(const c of ref.chunks){
      if(c.bytes!==Math.min(remaining,chunkBytes))return null;
      remaining-=c.bytes;
    }
    return remaining===0?ref:null;
  }
  stats(){return {...this.#stats}}
}
export { NodeHistoryPageStore };
