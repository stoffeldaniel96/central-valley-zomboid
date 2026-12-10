import { createHash, randomUUID } from "node:crypto";
import { open, mkdir, link, rename, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { readCheckpoint, writeCheckpoint } from "./checkpoint.node.mjs";

const format="historical-simulator-segmented", version=1;
const segmentDirectory="historical-checkpoint-segments-v1";
const defaults={pageRows:256,chunkBytes:1024*1024,maxChunkBytes:8*1024*1024,
  maxPageBytes:256*1024*1024,maxCheckpointBytes:2*1024**3,maxManifestBytes:16*1024*1024};
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const utf8=bytes=>new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
const fail=message=>{throw Error("Segmented checkpoint: "+message)};
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>nat(n)&&n>0;
const sha=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const exact=(o,keys)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&
  Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));

function options(input={}){
  const o={...defaults,...input};
  for(const k of Object.keys(defaults))if(!positive(o[k]))fail("invalid "+k);
  if(o.pageRows>100000||o.chunkBytes>o.maxChunkBytes)fail("invalid page or chunk configuration");
  return o;
}

// These are the three existing authoritative checkpoint wrappers, not a
// new simulation schema. Replace only the two journals in their original
// property positions, preserving the existing codec's object ordering.
function worldOf(cp){
  const simulation=cp?.format==="historical-run"&&cp.version===1?cp.simulation:cp;
  const world=simulation?.format==="simulation"&&simulation.version===1?simulation.world:simulation;
  if(world?.format!=="macro-world"||world.version!==1||
     !Array.isArray(world.events)||!Array.isArray(world.changes))fail("unsupported checkpoint world");
  if(cp!==world&&simulation===world)fail("unsupported checkpoint wrapper");
  return world;
}
function withoutJournals(cp,world){
  const base={...world,events:[],changes:[]};
  if(cp===world)return base;
  if(cp.format==="simulation")return {...cp,world:base};
  return {...cp,simulation:{...cp.simulation,world:base}};
}
function checkEvents(rows,start){
  for(let i=0;i<rows.length;i++)if(rows[i]?.id!==start+i+1)fail("noncontiguous event IDs");
}

// Synchronous preparation is intentional: all bytes describe the same
// captured value, even if the caller changes it during asynchronous I/O.
// H7A does not promise bounded capture memory or incremental encoding CPU.
function prepare(cp,o){
  const world=worldOf(cp),buffers=new Map();
  if(world.effectRevision!==world.changes.length)fail("change cursor mismatch");
  let logicalBytes=0;
  function page(value){
    const bytes=Buffer.from(encodeCheckpoint(value),"utf8");
    if(bytes.length>o.maxPageBytes||bytes.length>o.maxCheckpointBytes-logicalBytes)fail("checkpoint byte budget exceeded");
    logicalBytes+=bytes.length;
    const chunks=[];
    for(let at=0;at<bytes.length;at+=o.chunkBytes){
      const chunk=bytes.subarray(at,at+o.chunkBytes),hash=digest(chunk);
      chunks.push({sha256:hash,bytes:chunk.length});
      if(!buffers.has(hash))buffers.set(hash,chunk);
    }
    return {bytes:bytes.length,sha256:digest(bytes),chunks};
  }
  function journal(rows,events){
    const pages=[];
    for(let start=0;start<rows.length;start+=o.pageRows){
      const values=rows.slice(start,start+o.pageRows);
      if(events)checkEvents(values,start);
      pages.push({start,count:values.length,...page(values)});
    }
    return {count:rows.length,pages};
  }
  const manifest={format,version,pageRows:o.pageRows,chunkBytes:o.chunkBytes,
    state:page(withoutJournals(cp,world)),events:journal(world.events,true),changes:journal(world.changes,false)};
  validateManifest(manifest,o);
  const payload=JSON.stringify(manifest),hash=digest(payload);
  const envelope=Buffer.from(JSON.stringify({format,version,sha256:hash,payload}),"utf8");
  if(envelope.length>o.maxManifestBytes)fail("manifest byte budget exceeded");
  return {manifest,buffers,envelope,hash,logicalBytes};
}

function validateManifest(m,o){
  if(!exact(m,["format","version","pageRows","chunkBytes","state","events","changes"])||
    m.format!==format||m.version!==version)fail("unsupported manifest");
  if(!positive(m.pageRows)||m.pageRows>100000||!positive(m.chunkBytes)||m.chunkBytes>o.maxChunkBytes)fail("invalid manifest page configuration");
  let total=0;const seen=new Map();
  function page(p,ranged){
    if(!exact(p,ranged?["start","count","bytes","sha256","chunks"]:["bytes","sha256","chunks"])||
      !positive(p.bytes)||p.bytes>o.maxPageBytes||p.bytes>o.maxCheckpointBytes-total||
      !sha(p.sha256)||!Array.isArray(p.chunks)||p.chunks.length!==Math.ceil(p.bytes/m.chunkBytes))fail("invalid page or byte budget exceeded");
    total+=p.bytes;let remaining=p.bytes;
    for(const c of p.chunks){
      if(!exact(c,["sha256","bytes"])||!sha(c.sha256)||c.bytes!==Math.min(remaining,m.chunkBytes))fail("invalid chunk descriptor");
      if(seen.has(c.sha256)&&seen.get(c.sha256)!==c.bytes)fail("inconsistent chunk size");
      seen.set(c.sha256,c.bytes);remaining-=c.bytes;
    }
    if(remaining!==0)fail("incomplete page");
  }
  page(m.state,false);
  for(const name of ["events","changes"]){
    const j=m[name];
    if(!exact(j,["count","pages"])||!nat(j.count)||!Array.isArray(j.pages)||
      j.pages.length!==Math.ceil(j.count/m.pageRows))fail("invalid "+name+" journal");
    let start=0;
    for(const p of j.pages){
      if(p?.start!==start||p.count!==Math.min(j.count-start,m.pageRows))fail("invalid "+name+" range");
      page(p,true);start+=p.count;
    }
    if(start!==j.count)fail("incomplete "+name+" journal");
  }
  return total;
}

// Check file length before allocating, then read only that length plus
// one byte. A file that changes during read is not silently accepted.
async function boundedRead(path,maximum,expected){
  const file=await open(path,"r");
  try{
    const stat=await file.stat();
    if(!stat.isFile()||!positive(stat.size)||stat.size>maximum||
       (expected!==undefined&&stat.size!==expected))fail("invalid file length: "+path);
    const bytes=Buffer.alloc(stat.size);
    for(let offset=0;offset<bytes.length;){
      const {bytesRead}=await file.read(bytes,offset,bytes.length-offset,offset);
      if(!bytesRead)fail("truncated file: "+path);
      offset+=bytesRead;
    }
    if((await file.read(Buffer.alloc(1),0,1,bytes.length)).bytesRead)fail("file grew during read: "+path);
    return bytes;
  }finally{await file.close()}
}
async function checkedChunk(dir,c){
  const bytes=await boundedRead(join(dir,c.sha256),c.bytes,c.bytes);
  if(digest(bytes)!==c.sha256)fail("corrupted chunk "+c.sha256);
  return bytes;
}
async function syncDirectory(path){
  if(process.platform==="win32")return;
  const dir=await open(path,"r");
  try{await dir.sync()}finally{await dir.close()}
}
async function writeTemp(path,bytes){
  const file=await open(path,"wx");
  try{await file.writeFile(bytes);await file.sync()}finally{await file.close()}
}
const removeTemp=path=>unlink(path).catch(e=>{if(e.code!=="ENOENT")throw e});

// Hard-link publication is no-clobber. Verify an existing object before
// reuse, including the concurrent-creator case. No repair or GC is implicit.
async function publishChunk(dir,hash,bytes){
  const c={sha256:hash,bytes:bytes.length},target=join(dir,hash);
  try{await checkedChunk(dir,c);return false}catch(e){if(e.code!=="ENOENT")throw e}
  const temp=target+"."+randomUUID()+".tmp";
  try{
    await writeTemp(temp,bytes);
    try{await link(temp,target);return true}catch(e){
      if(e.code!=="EEXIST")throw e;
      await checkedChunk(dir,c);return false;
    }
  }finally{await removeTemp(temp)}
}
async function publishManifest(path,bytes){
  const temp=path+"."+randomUUID()+".tmp";
  try{await writeTemp(temp,bytes);await rename(temp,path);await syncDirectory(dirname(path))}
  finally{await removeTemp(temp)}
}

async function writeSegmentedCheckpoint(path,checkpoint,settings={}){
  const o=options(settings),target=resolve(path),dir=join(dirname(target),segmentDirectory);
  const plan=prepare(checkpoint,o);
  await mkdir(dir).catch(e=>{if(e.code!=="EEXIST")throw e});
  let newSegments=0,reusedSegments=0,newSegmentBytes=0,reusedSegmentBytes=0;
  for(const [hash,bytes] of plan.buffers){
    if(await publishChunk(dir,hash,bytes)){newSegments++;newSegmentBytes+=bytes.length}
    else{reusedSegments++;reusedSegmentBytes+=bytes.length}
  }
  // Sync even on a reuse-only save: a prior interrupted writer may have
  // linked these names without synchronizing the directory.
  await syncDirectory(dir);
  await syncDirectory(dirname(target));
  await publishManifest(target,plan.envelope);
  return {path:target,sha256:plan.hash,logicalBytes:plan.logicalBytes,
    manifestBytes:plan.envelope.length,newSegments,reusedSegments,newSegmentBytes,reusedSegmentBytes,
    bytesWritten:newSegmentBytes+plan.envelope.length};
}
async function readManifest(path,o){
  const envelope=JSON.parse(utf8(await boundedRead(path,o.maxManifestBytes)));
  if(!exact(envelope,["format","version","sha256","payload"])||envelope.format!==format||
    envelope.version!==version||typeof envelope.payload!=="string"||!sha(envelope.sha256)||
    digest(envelope.payload)!==envelope.sha256)fail("invalid or corrupted manifest envelope");
  const m=JSON.parse(envelope.payload);validateManifest(m,o);return m;
}
async function readSegmentedCheckpoint(path,settings={}){
  const o=options(settings),target=resolve(path),dir=join(dirname(target),segmentDirectory);
  const m=await readManifest(target,o);
  async function page(p){
    const bytes=Buffer.alloc(p.bytes);let offset=0;
    for(const c of p.chunks){const part=await checkedChunk(dir,c);part.copy(bytes,offset);offset+=part.length}
    if(digest(bytes)!==p.sha256)fail("corrupted or reordered page");
    return decodeCheckpoint(utf8(bytes));
  }
  const cp=await page(m.state),world=worldOf(cp);
  if(world.events.length||world.changes.length||world.effectRevision!==m.changes.count)fail("state and journal mismatch");
  for(const name of ["events","changes"]){
    for(const p of m[name].pages){
      const rows=await page(p);
      if(!Array.isArray(rows)||rows.length!==p.count)fail("decoded journal range mismatch");
      if(name==="events")checkEvents(rows,p.start);
      for(const row of rows)world[name].push(row);
    }
  }
  return cp;
}
async function importLegacyCheckpoint(legacyPath,segmentedPath,settings){
  return writeSegmentedCheckpoint(segmentedPath,await readCheckpoint(legacyPath),settings);
}
async function exportLegacyCheckpoint(segmentedPath,legacyPath,settings){
  return writeCheckpoint(legacyPath,await readSegmentedCheckpoint(segmentedPath,settings));
}

export { writeSegmentedCheckpoint, readSegmentedCheckpoint, importLegacyCheckpoint, exportLegacyCheckpoint };
