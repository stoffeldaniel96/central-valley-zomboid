import { createHash, randomUUID } from "node:crypto";
import { open, mkdir, link, rename, unlink, opendir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { readCheckpoint, writeCheckpoint } from "./checkpoint.node.mjs";
import { NodeHistoryPageStore } from "./history-page-store.node.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { HostService } from "./host-service.mjs";
import { restoreWorldParts } from "./checkpoint.mjs";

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

function options(input={},writing=false){
  const o={...defaults,...input};
  for(const k of Object.keys(defaults))if(!positive(o[k]))fail("invalid "+k);
  if(writing&&(o.pageRows>100000||o.chunkBytes>o.maxChunkBytes))fail("invalid page or chunk configuration");
  return o;
}

// These are the three existing authoritative checkpoint wrappers, not a
// new simulation schema. Replace only the two journals in their original
// property positions, preserving the existing codec's object ordering.
function worldOf(cp){
  if(cp?.format==="host-service"&&[1,2,3,4].includes(cp.version)){
    if(cp.run?.format!=="historical-run")fail("invalid host checkpoint wrapper");
    return worldOf(cp.run);
  }
  const simulation=cp?.format==="historical-run"&&cp.version===1?cp.simulation:cp;
  const world=simulation?.format==="simulation"&&simulation.version===1?simulation.world:simulation;
  if(world?.format!=="macro-world"||world.version!==1||
     !Array.isArray(world.events)||!Array.isArray(world.changes))fail("unsupported checkpoint world");
  if(cp!==world&&simulation===world)fail("unsupported checkpoint wrapper");
  return world;
}
function withoutJournals(cp,world){
  if(cp.format==="host-service")return {...cp,run:withoutJournals(cp.run,world)};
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

async function publishChunks(dir,plan){
  await mkdir(dir).catch(e=>{if(e.code!=="EEXIST")throw e});
  let newSegments=0,reusedSegments=0,newSegmentBytes=0,reusedSegmentBytes=0;
  for(const [hash,bytes] of plan.buffers){
    if(await publishChunk(dir,hash,bytes)){newSegments++;newSegmentBytes+=bytes.length}
    else{reusedSegments++;reusedSegmentBytes+=bytes.length}
  }
  // Sync even on a reuse-only save: a prior interrupted writer may have
  // linked these names without synchronizing the directory.
  await syncDirectory(dir);
  await syncDirectory(dirname(dir));
  return {newSegments,reusedSegments,newSegmentBytes,reusedSegmentBytes};
}
async function writeSegmentedCheckpoint(path,checkpoint,settings={}){
  const o=options(settings,true),target=resolve(path),dir=join(dirname(target),segmentDirectory);
  const plan=prepare(checkpoint,o),stats=await publishChunks(dir,plan);
  await publishManifest(target,plan.envelope);
  return {path:target,sha256:plan.hash,logicalBytes:plan.logicalBytes,
    manifestBytes:plan.envelope.length,...stats,bytesWritten:stats.newSegmentBytes+plan.envelope.length};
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
  return restoreManifest(await readManifest(target,o),dir);
}
async function readPage(dir,p){
  const bytes=Buffer.alloc(p.bytes);let offset=0;
  for(const c of p.chunks){const part=await checkedChunk(dir,c);part.copy(bytes,offset);offset+=part.length}
  if(digest(bytes)!==p.sha256)fail("corrupted or reordered page");
  return decodeCheckpoint(utf8(bytes));
}
async function readState(m,dir){
  const cp=await readPage(dir,m.state),world=worldOf(cp);
  if(world.events.length||world.changes.length||world.effectRevision!==m.changes.count)fail("state and journal mismatch");
  return cp;
}
async function readJournalPage(m,dir,name,index){
  if(!["events","changes"].includes(name)||!nat(index)||index>=m[name].pages.length)fail("invalid journal page index");
  const p=m[name].pages[index],rows=await readPage(dir,p);
  if(!Array.isArray(rows)||rows.length!==p.count)fail("decoded journal range mismatch");
  if(name==="events")checkEvents(rows,p.start);
  return {start:p.start,count:p.count,rows};
}
async function restoreManifest(m,dir){
  const cp=await readState(m,dir),world=worldOf(cp);
  for(const name of ["events","changes"]){
    for(let i=0;i<m[name].pages.length;i++){
      const {rows}=await readJournalPage(m,dir,name,i);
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


// Each stream is a dedicated directory of immutable numbered manifests.
// A generation becomes visible at the atomic no-clobber link; no mutable
// latest pointer or stale process lock is necessary. Sibling stream
// directories share the segment object directory in their parent.
const generationFormat="historical-simulator-generation";
const genName=n=>String(n).padStart(16,"0")+".json";
const generationLimits=settings=>{
  const maxGenerationEntries=settings.maxGenerationEntries??10000;
  const maxRecoveryAttempts=settings.maxRecoveryAttempts??32;
  if(!positive(maxGenerationEntries)||!positive(maxRecoveryAttempts))fail("invalid generation budget");
  return {maxGenerationEntries,maxRecoveryAttempts};
};
function streamPaths(directory){
  const stream=resolve(directory),dir=join(dirname(stream),segmentDirectory);
  if(stream===dir||stream===dirname(stream))fail("invalid generation stream directory");
  return {stream,dir};
}
async function catalog(stream,limit){
  const entries=[];let ignoredTemporaryFiles=0,examined=0;
  for await(const entry of await opendir(stream)){
    if(++examined>limit)fail("generation catalog budget exceeded");
    if(/^\d{16}\.json\.[0-9a-f-]{36}\.tmp$/.test(entry.name)&&entry.isFile()){
      ignoredTemporaryFiles++;continue;
    }
    if(!/^\d{16}\.json$/.test(entry.name)||!entry.isFile())fail("unexpected generation catalog entry: "+entry.name);
    const n=Number(entry.name.slice(0,16));
    if(!positive(n)||genName(n)!==entry.name)fail("invalid generation number");
    entries.push(n);
  }
  entries.sort((a,b)=>a-b);
  const missingRanges=[];let previous=0;
  for(const n of entries){
    if(n>previous+1)missingRanges.push({from:previous+1,to:n-1});
    previous=n;
  }
  return {entries,latest:previous,missingRanges,ignoredTemporaryFiles,examined};
}
function requireContiguous(c){
  if(c.missingRanges.length)fail("missing committed generation range: "+JSON.stringify(c.missingRanges));
}
function generationEnvelope(plan,generation,o){
  const payload=JSON.stringify({format:generationFormat,version,generation,manifest:plan.manifest});
  const hash=digest(payload);
  const bytes=Buffer.from(JSON.stringify({format:generationFormat,version,sha256:hash,payload}),"utf8");
  if(bytes.length>o.maxManifestBytes)fail("generation manifest byte budget exceeded");
  return {bytes,hash};
}
async function readGenerationRecord(stream,generation,o){
  const path=join(stream,genName(generation));
  const envelope=JSON.parse(utf8(await boundedRead(path,o.maxManifestBytes)));
  if(!exact(envelope,["format","version","sha256","payload"])||envelope.format!==generationFormat||
    envelope.version!==version||typeof envelope.payload!=="string"||!sha(envelope.sha256)||
    digest(envelope.payload)!==envelope.sha256)fail("invalid or corrupted generation envelope");
  const record=JSON.parse(envelope.payload);
  if(!exact(record,["format","version","generation","manifest"])||record.format!==generationFormat||
    record.version!==version||record.generation!==generation)fail("generation identity mismatch");
  validateManifest(record.manifest,o);
  return {sha256:envelope.sha256,manifest:record.manifest};
}
async function publishGeneration(stream,generation,bytes){
  const target=join(stream,genName(generation)),temp=target+"."+randomUUID()+".tmp";
  try{
    await writeTemp(temp,bytes);
    try{await link(temp,target)}catch(e){
      if(e.code==="EEXIST")fail("generation conflict: already committed "+generation);
      throw e;
    }
    await syncDirectory(stream);
  }finally{await removeTemp(temp)}
}
async function checkGenerationSlot(stream,expected,o,maxGenerationEntries){
  await mkdir(stream).catch(e=>{if(e.code!=="EEXIST")throw e});
  const c=await catalog(stream,maxGenerationEntries);requireContiguous(c);
  if(c.latest!==expected)fail("generation conflict: expected "+expected+", found "+c.latest);
  if(c.examined>=maxGenerationEntries)fail("generation catalog budget exceeded");
  if(expected)await readGenerationRecord(stream,expected,o);
}
async function writeCheckpointGeneration(directory,checkpoint,settings={}){
  const o=options(settings,true),{maxGenerationEntries}=generationLimits(settings);
  const {stream,dir}=streamPaths(directory),expected=settings.expectedGeneration;
  if(!nat(expected)||expected===Number.MAX_SAFE_INTEGER)fail("expectedGeneration is required and must be a valid predecessor");
  const generation=expected+1,plan=prepare(checkpoint,o),envelope=generationEnvelope(plan,generation,o);
  await checkGenerationSlot(stream,expected,o,maxGenerationEntries);
  const stats=await publishChunks(dir,plan);
  await publishGeneration(stream,generation,envelope.bytes);
  return {directory:stream,generation,sha256:envelope.hash,logicalBytes:plan.logicalBytes,
    manifestBytes:envelope.bytes.length,...stats,bytesWritten:stats.newSegmentBytes+envelope.bytes.length};
}
// Stream one encoded page at a time from an immutable captured prefix.
// Mutable state is encoded synchronously before the first await. The
// parts producer must supply stable, independent journal rows (the
// MacroWorld/HistoricalRun capture methods provide that contract).
async function writeCheckpointGenerationFromParts(directory,parts,settings={}){
  const o=options(settings,true),{maxGenerationEntries}=generationLimits(settings);
  const {stream,dir}=streamPaths(directory),expected=settings.expectedGeneration;
  if(!nat(expected)||expected===Number.MAX_SAFE_INTEGER)fail("expectedGeneration is required and must be a valid predecessor");
  const generation=expected+1,world=worldOf(parts?.state);
  const counts={events:parts.counts?.events,changes:parts.counts?.changes};
  if(world.events.length||world.changes.length||!nat(counts.events)||!nat(counts.changes)||
     world.effectRevision!==counts.changes||counts.events>counts.changes||typeof parts.readJournal!=="function")fail("invalid captured journal source");
  const read=parts.readJournal.bind(parts);
  const reference=typeof parts.referenceJournal==="function"?parts.referenceJournal.bind(parts):null;
  let stateBytes=Buffer.from(encodeCheckpoint(parts.state),"utf8");
  if(stateBytes.length>o.maxPageBytes||stateBytes.length>o.maxCheckpointBytes)fail("checkpoint byte budget exceeded");
  await checkGenerationSlot(stream,expected,o,maxGenerationEntries);
  await mkdir(dir).catch(e=>{if(e.code!=="EEXIST")throw e});
  let logicalBytes=0,descriptorBytes=0;
  const seen=new Map(),stats={newSegments:0,reusedSegments:0,newSegmentBytes:0,reusedSegmentBytes:0};
  async function page(bytes){
    if(bytes.length>o.maxPageBytes||bytes.length>o.maxCheckpointBytes-logicalBytes)fail("checkpoint byte budget exceeded");
    logicalBytes+=bytes.length;const chunks=[];
    // Check metadata budget as descriptors are accumulated, before
    // allocating an unbounded manifest. Final envelope check is exact.
    for(let at=0;at<bytes.length;at+=o.chunkBytes){
      const part=bytes.subarray(at,at+o.chunkBytes),hash=digest(part),c={sha256:hash,bytes:part.length};
      descriptorBytes+=Buffer.byteLength(JSON.stringify(c));
      if(descriptorBytes>o.maxManifestBytes)fail("manifest byte budget exceeded");
      chunks.push(c);
      if(seen.has(hash)){
        if(seen.get(hash)!==part.length)fail("inconsistent chunk size");
        continue;
      }
      seen.set(hash,part.length);
      if(await publishChunk(dir,hash,part)){stats.newSegments++;stats.newSegmentBytes+=part.length}
      else{stats.reusedSegments++;stats.reusedSegmentBytes+=part.length}
    }
    return {bytes:bytes.length,sha256:digest(bytes),chunks};
  }
  let referencedPages=0,encodedJournalPages=0;
  // Reuse a verified live immutable page without decoding or encoding
  // its rows. Re-audit destination chunks and aggregate digest before
  // publication, including chunks that have already appeared in this
  // generation. Never silently replace a corrupt referenced object.
  async function referenced(name,start,n){
    const source=reference?.(name,start,n);
    const ref=source?.store instanceof NodeHistoryPageStore?
      source.store.reusableReference(source.reference,dir,o.chunkBytes):null;
    if(!ref)return null;
    if(ref.bytes>o.maxPageBytes||ref.bytes>o.maxCheckpointBytes-logicalBytes)fail("checkpoint byte budget exceeded");
    logicalBytes+=ref.bytes;
    const whole=createHash("sha256"),chunks=[];
    for(const c of ref.chunks){
      descriptorBytes+=Buffer.byteLength(JSON.stringify(c));
      if(descriptorBytes>o.maxManifestBytes)fail("manifest byte budget exceeded");
      const bytes=await checkedChunk(dir,c);whole.update(bytes);
      chunks.push({sha256:c.sha256,bytes:c.bytes});
      if(seen.has(c.sha256)){
        if(seen.get(c.sha256)!==c.bytes)fail("inconsistent chunk size");
      }else{
        seen.set(c.sha256,c.bytes);stats.reusedSegments++;stats.reusedSegmentBytes+=c.bytes;
      }
    }
    if(whole.digest("hex")!==ref.sha256)fail("corrupted or reordered referenced page");
    referencedPages++;
    return {bytes:ref.bytes,sha256:ref.sha256,chunks};
  }
  const state=await page(stateBytes);stateBytes=null;
  async function journal(name){
    const count=counts[name],pages=[];
    for(let start=0;start<count;start+=o.pageRows){
      const n=Math.min(o.pageRows,count-start);
      let p=await referenced(name,start,n);
      if(!p){
        const rows=read(name,start,n);
        if(!Array.isArray(rows)||rows.length!==n)fail("incomplete captured journal page");
        if(name==="events")checkEvents(rows,start);
        p=await page(Buffer.from(encodeCheckpoint(rows),"utf8"));encodedJournalPages++;
      }
      descriptorBytes+=Buffer.byteLength(JSON.stringify({start,count:n,bytes:p.bytes,sha256:p.sha256}));
      if(descriptorBytes>o.maxManifestBytes)fail("manifest byte budget exceeded");
      pages.push({start,count:n,...p});
    }
    return {count,pages};
  }
  const manifest={format,version,pageRows:o.pageRows,chunkBytes:o.chunkBytes,state,
    events:await journal("events"),changes:await journal("changes")};
  validateManifest(manifest,o);
  const envelope=generationEnvelope({manifest},generation,o);
  await syncDirectory(dir);await syncDirectory(dirname(dir));
  await publishGeneration(stream,generation,envelope.bytes);
  return {directory:stream,generation,sha256:envelope.hash,logicalBytes,
    manifestBytes:envelope.bytes.length,...stats,referencedPages,encodedJournalPages,bytesWritten:stats.newSegmentBytes+envelope.bytes.length};
}
async function loadGeneration(stream,dir,generation,o){
  const record=await readGenerationRecord(stream,generation,o);
  return {generation,sha256:record.sha256,checkpoint:await restoreManifest(record.manifest,dir)};
}
async function selectGeneration(directory,settings){
  const o=options(settings),{maxGenerationEntries}=generationLimits(settings),{stream,dir}=streamPaths(directory);
  const c=await catalog(stream,maxGenerationEntries);requireContiguous(c);
  const expected=settings.expectedLatestGeneration;
  if(expected!==undefined&&(!positive(expected)||expected!==c.latest))fail("latest generation mismatch: expected "+expected+", found "+c.latest);
  const generation=settings.generation??c.latest;
  if(!positive(generation)||generation>c.latest)fail("unknown committed generation");
  return {stream,dir,generation,o,ignoredTemporaryFiles:c.ignoredTemporaryFiles};
}
async function readCheckpointGeneration(directory,settings={}){
  const {stream,dir,generation,o,ignoredTemporaryFiles}=await selectGeneration(directory,settings);
  return {...await loadGeneration(stream,dir,generation,o),ignoredTemporaryFiles};
}
// Pin one validated manifest. Only requested pages are loaded, and
// each is verified independently. This is not a fully validated world
// restore or an integrity audit of pages that have not been read.
async function openCheckpointGeneration(directory,settings={}){
  const {stream,dir,generation,o,ignoredTemporaryFiles}=await selectGeneration(directory,settings);
  const {manifest:m,sha256}=await readGenerationRecord(stream,generation,o);
  return Object.freeze({generation,sha256,ignoredTemporaryFiles,pageRows:m.pageRows,
    counts:Object.freeze({events:m.events.count,changes:m.changes.count}),
    pageCounts:Object.freeze({events:m.events.pages.length,changes:m.changes.pages.length}),
    readState:()=>readState(m,dir),
    readJournalPage:(name,index)=>readJournalPage(m,dir,name,index)});
}
// Restore from a pinned generation without constructing full journal
// arrays. The host store owns the same immutable chunk namespace. The
// shared world validator scans every row before the world is returned;
// only full pages are referenced, with the partial tails materialized.
async function restoreCheckpointGenerationPaged(directory,settings={}){
  const {stream,dir,generation,o,ignoredTemporaryFiles}=await selectGeneration(directory,settings);
  const {manifest:m,sha256}=await readGenerationRecord(stream,generation,o);
  const state=await readState(m,dir),store=new NodeHistoryPageStore(dirname(dir),{chunkBytes:m.chunkBytes,maxPageBytes:o.maxPageBytes});
  const counts={events:m.events.count,changes:m.changes.count};
  const refs={};
  for(const name of ["events","changes"])refs[name]=m[name].pages.map(p=>Object.freeze({
    format:"historical-simulator-runtime-page",version:1,bytes:p.bytes,sha256:p.sha256,
    chunks:Object.freeze(p.chunks.map(c=>Object.freeze({...c})))}));
  const parts={state,counts,
    referenceJournal(name,start,n){
      if(n!==m.pageRows||start%m.pageRows!==0)return null;
      return {store,reference:refs[name][start/m.pageRows]};
    },
    readJournal(name,start,n){
      if(start%m.pageRows!==0)fail("unaligned restore page");
      const rows=decodeCheckpoint(store.get(refs[name][start/m.pageRows]));
      if(!Array.isArray(rows)||rows.length!==n)fail("decoded journal range mismatch");
      return rows;
    }};
  const historyOptions={historyPageRows:m.pageRows,historyCachePages:settings.historyCachePages??2};
  let restored,hostWorld;
  if(state.format==="host-service"){
    if(!settings.registry)fail("host-service restore requires a scenario registry");
    const host=HostService.restoreParts({registry:settings.registry,parts,historyOptions});
    restored=host.service;hostWorld=host.world;
  }else if(state.format==="macro-world")restored=MacroWorld.fromCheckpointParts(parts,historyOptions);
  else if(state.format==="simulation")restored=restoreWorldParts(parts,state.scenario,historyOptions);
  else{
    if(!settings.registry)fail("historical-run restore requires a scenario registry");
    restored=HistoricalRun.restoreParts({registry:settings.registry,parts,historyOptions});
  }
  const world=hostWorld??(state.format==="historical-run"?restored.world:restored);
  world.clearHistoryCache();
  return {generation,sha256,ignoredTemporaryFiles,restored,world,store,state};
}
// Recovery is an explicit operation, not an implicit fallback on normal
// restore. Return all failed candidates and catalog gaps to the caller.
async function recoverCheckpointGeneration(directory,settings={}){
  const o=options(settings),{maxGenerationEntries,maxRecoveryAttempts}=generationLimits(settings),{stream,dir}=streamPaths(directory);
  const c=await catalog(stream,maxGenerationEntries),failedGenerations=[];
  const expected=settings.expectedLatestGeneration;
  if(expected!==undefined&&!positive(expected))fail("invalid expected latest generation");
  if(expected>c.latest)c.missingRanges.push({from:c.latest+1,to:expected});
  for(let i=c.entries.length-1;i>=0&&failedGenerations.length<maxRecoveryAttempts;i--){
    const generation=c.entries[i];
    try{
      return {...await loadGeneration(stream,dir,generation,o),latestPresentGeneration:c.latest,
        expectedLatestGeneration:expected??null,failedGenerations,missingRanges:c.missingRanges,ignoredTemporaryFiles:c.ignoredTemporaryFiles};
    }catch(e){failedGenerations.push({generation,reason:String(e.message??e)})}
  }
  const error=Error("Segmented checkpoint: no recoverable generation within budget");
  Object.assign(error,{failedGenerations,missingRanges:c.missingRanges,ignoredTemporaryFiles:c.ignoredTemporaryFiles});
  throw error;
}

export { writeSegmentedCheckpoint, readSegmentedCheckpoint, importLegacyCheckpoint, exportLegacyCheckpoint,
  writeCheckpointGeneration, writeCheckpointGenerationFromParts, readCheckpointGeneration, openCheckpointGeneration, restoreCheckpointGenerationPaged, recoverCheckpointGeneration };
