import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile, readdir, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { encodeCheckpoint, captureCheckpoint, restoreWorld } from "./checkpoint.mjs";
import { writeCheckpoint, readCheckpoint } from "./checkpoint.node.mjs";
import { writeSegmentedCheckpoint as save, readSegmentedCheckpoint as load,
  importLegacyCheckpoint, exportLegacyCheckpoint, writeCheckpointGeneration as saveGeneration,
  readCheckpointGeneration as loadGeneration, recoverCheckpointGeneration as recoverGeneration } from "./checkpoint-segments.node.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";

const same=(a,b)=>assert.equal(encodeCheckpoint(a),encodeCheckpoint(b));
const hash=x=>createHash("sha256").update(x).digest("hex");
const manifest=async path=>JSON.parse(JSON.parse(await readFile(path,"utf8")).payload);
const rewrite=async(path,m)=>{
  const payload=JSON.stringify(m);
  await writeFile(path,JSON.stringify({format:m.format,version:1,sha256:hash(payload),payload}));
};
const fixture=async fn=>{
  const dir=await mkdtemp(join(tmpdir(),"he-segments-"));
  try{await fn(join(dir,"checkpoint.json"),join(dir,"historical-checkpoint-segments-v1"),dir)}
  finally{await rm(dir,{recursive:true,force:true})}
};
const settings={pageRows:2,chunkBytes:128};
function synthetic(n=5){
  return {format:"macro-world",version:1,revision:n,effectRevision:n,
    events:Array.from({length:n},(_,i)=>({id:i+1,at:BigInt(i),text:"𐐷é".repeat(75),quantity:10n**40n,optional:undefined})),
    changes:Array.from({length:n},(_,i)=>({regions:["r"+i],global:false,topology:false})),
    extra:{nested:[undefined,-3n,["b","123"]]}};
}

test("segmented exact encoding, empty journals, multi-chunk UTF-8 and bounded files",()=>fixture(async(path,dir)=>{
  for(const n of [0,1,5]){
    const cp=synthetic(n),stats=await save(path,cp,settings),m=await manifest(path);
    same(await load(path),cp);
    assert.equal(m.events.count,n);assert.equal(m.changes.count,n);
    assert.equal(stats.bytesWritten,stats.newSegmentBytes+stats.manifestBytes);
    assert.equal(stats.logicalBytes,m.state.bytes+[...m.events.pages,...m.changes.pages].reduce((s,p)=>s+p.bytes,0));
    if(n)assert.ok(m.events.pages[0].chunks.length>1);
    for(const name of await readdir(dir))assert.ok((await readFile(join(dir,name))).length<=128);
  }
}));

test("reject missing, reordered, malformed, oversized, unsupported and corrupt manifest data",()=>fixture(async(path)=>{
  await save(path,synthetic(),settings);
  const original=await readFile(path),m=await manifest(path);
  const reject=async edit=>{const changed=structuredClone(m);edit(changed);await rewrite(path,changed);await assert.rejects(load(path))};
  await reject(m=>m.events.pages.reverse());
  await reject(m=>m.events.pages.pop());
  await reject(m=>m.changes.pages[0].start++);
  await reject(m=>m.events.count++);
  await reject(m=>m.state.chunks[0].sha256="../escape");
  await reject(m=>m.state.chunks[0].bytes++);
  await reject(m=>m.events.pages[0].chunks.reverse());
  await reject(m=>m.version++);
  await reject(m=>m.pageRows=0);
  await writeFile(path,original);
  await assert.rejects(load(path,{maxManifestBytes:32}),/length/);
  await assert.rejects(load(path,{maxPageBytes:32}),/budget/);
  await assert.rejects(load(path,{maxCheckpointBytes:32}),/budget/);
  const envelope=JSON.parse(original);envelope.payload+=" ";await writeFile(path,JSON.stringify(envelope));
  await assert.rejects(load(path),/corrupted manifest/);
}));

test("missing or corrupted chunks fail explicitly, existing corrupt content is not overwritten",()=>fixture(async(path,dir)=>{
  const cp=synthetic();await save(path,cp,settings);
  const m=await manifest(path),c=m.events.pages[0].chunks[0],file=join(dir,c.sha256);
  const bytes=await readFile(file);await unlink(file);
  await assert.rejects(load(path),/ENOENT/);
  await writeFile(file,bytes);
  const damaged=Buffer.from(bytes);damaged[0]^=1;await writeFile(file,damaged);
  await assert.rejects(load(path),/corrupted chunk/);
  await assert.rejects(save(path,cp,settings),/corrupted chunk/);
  assert.deepEqual(await readFile(file),damaged);
  await writeFile(file,bytes);same(await load(path),cp);
}));

test("failed preparation or chunk publication leaves the old manifest intact",()=>fixture(async(path,dir)=>{
  const first=synthetic(2);await save(path,first,settings);
  const prior=await readFile(path);
  const bad=synthetic(3);bad.events[2].id=99;
  await assert.rejects(save(path,bad,settings),/event IDs/);
  await assert.rejects(save(path,synthetic(5),{...settings,maxPageBytes:32}),/budget/);
  const other=join(dir,"..","other.json");await save(other,synthetic(5),settings);
  const m=await manifest(other),c=m.events.pages.at(-1).chunks[0],file=join(dir,c.sha256);
  const bytes=await readFile(file);const damaged=Buffer.from(bytes);damaged[0]^=1;await writeFile(file,damaged);
  await assert.rejects(save(path,synthetic(5),settings),/corrupted chunk/);
  assert.deepEqual(await readFile(path),prior);
  await writeFile(file,bytes);same(await load(path),first);
  assert.ok((await readdir(dir)).every(n=>!n.endsWith(".tmp")));
}));

test("unchanged pages and immutable chunks reused across checkpoints and sibling branches",()=>fixture(async(path,dir,root)=>{
  const first=synthetic(4);await save(path,first,settings);
  const before=await manifest(path),original=await readdir(dir);
  const repeated=await save(path,first,settings);
  assert.equal(repeated.newSegments,0);assert.equal(repeated.bytesWritten,repeated.manifestBytes);
  const next=synthetic(5),sibling=synthetic(5);sibling.events[4].text="divergent";
  const secondPath=join(root,"second.json"),childPath=join(root,"child.json");
  const second=await save(secondPath,next,settings),child=await save(childPath,sibling,settings);
  assert.ok(second.newSegments>0&&second.reusedSegments>0&&child.reusedSegments>0);
  const m=await manifest(secondPath),c=await manifest(childPath);
  for(const name of ["events","changes"]){
    assert.deepEqual(m[name].pages.slice(0,2),before[name].pages);
    assert.deepEqual(c[name].pages.slice(0,2),before[name].pages);
  }
  assert.notEqual(m.events.pages[2].sha256,c.events.pages[2].sha256);
  assert.ok(original.every(n=>[...before.state.chunks,...before.events.pages.flatMap(p=>p.chunks),...before.changes.pages.flatMap(p=>p.chunks)].some(c=>c.sha256===n)));
  same(await load(path),first);same(await load(secondPath),next);same(await load(childPath),sibling);
}));

test("legacy import/export and exact native budget-one simulation continuation",()=>fixture(async(path,dir,root)=>{
  const f=createSupplyFixture({outage:true});f.scheduler.advance(4,{budget:5});
  const cp=captureCheckpoint({world:f.w,scheduler:f.scheduler,scenario:"supply-v1",configuration:{outage:true}});
  const old=join(root,"legacy.json"),out=join(root,"export.json");
  await writeCheckpoint(old,cp);await importLegacyCheckpoint(old,path,settings);
  const loaded=await load(path);same(loaded,cp);
  await exportLegacyCheckpoint(path,out);same(await readCheckpoint(out),cp);
  const restored=restoreWorld(loaded,"supply-v1"),resumed=createSupplyFixture({outage:true,restoredWorld:restored});
  resumed.scheduler.restoreCheckpoint(loaded.scheduler);
  f.scheduler.advance(12);
  let result,i=0;do{result=resumed.scheduler.advance(12,{budget:1});assert.ok(++i<1000)}while(!result.complete);
  same(restored.checkpoint(),f.w.checkpoint());same(resumed.scheduler.checkpoint(),f.scheduler.checkpoint());
}));

test("historical-run fork provenance, query parity and divergent native continuation",()=>fixture(async(path,dir,root)=>{
  const registry=makeScenarioRegistry(),parent=HistoricalRun.start({registry,scenario:"supply",branch:"baseline",
    stages:[{id:"ordinary-history",at:4},{id:"playable",at:12,playable:true}]});
  parent.advance();
  const child=parent.fork({branch:"outage",stages:[{id:"playable",at:12,playable:true}],
    signals:[{rule:"grid-signal",key:"outage",at:5,priority:-2000,payload:false}]});
  const childPath=join(root,"child.json");await save(path,parent.checkpoint(),settings);
  const saved=await save(childPath,child.checkpoint(),settings);assert.ok(saved.reusedSegments>0);
  const restoredParent=HistoricalRun.restore({registry,checkpoint:await load(path)});
  const restoredChild=HistoricalRun.restore({registry,checkpoint:await load(childPath)});
  const finish=r=>{let i=0;while(!r.status().complete){r.advance({budget:1});assert.ok(++i<1000)}};
  for(const r of [parent,child,restoredParent,restoredChild])finish(r);
  same(parent.checkpoint(),restoredParent.checkpoint());same(child.checkpoint(),restoredChild.checkpoint());
  same(parent.history.occurrences(),restoredParent.history.occurrences());
  same(child.history.occurrences(),restoredChild.history.occurrences());
  assert.notEqual(encodeCheckpoint(parent.world.events()),encodeCheckpoint(child.world.events()));
}));

test("reader-specific chunk limit and synthetic legacy conversion",()=>fixture(async(path,dir,root)=>{
  const cp=synthetic(3),old=join(root,"legacy.json"),out=join(root,"out.json");
  await writeCheckpoint(old,cp);await importLegacyCheckpoint(old,path,settings);
  same(await load(path,{maxChunkBytes:128}),cp);
  await assert.rejects(load(path,{maxChunkBytes:127}),/configuration/);
  await exportLegacyCheckpoint(path,out);same(await readCheckpoint(out),cp);
}));

const generationFile=(stream,n)=>join(stream,String(n).padStart(16,"0")+".json");
const generationManifest=async(stream,n)=>JSON.parse(JSON.parse(await readFile(generationFile(stream,n),"utf8")).payload).manifest;

test("immutable generation catalog, explicit predecessor and sibling stream reuse",()=>fixture(async(path,dir,root)=>{
  const stream=join(root,"main"),branch=join(root,"branch");
  await assert.rejects(saveGeneration(stream,synthetic(),settings),/expectedGeneration/);
  const first=await saveGeneration(stream,synthetic(4),{...settings,expectedGeneration:0});
  const second=await saveGeneration(stream,synthetic(5),{...settings,expectedGeneration:1});
  assert.equal(first.generation,1);assert.equal(second.generation,2);assert.ok(second.reusedSegments>0);
  const original=await readFile(generationFile(stream,1));
  await assert.rejects(saveGeneration(stream,synthetic(6),{...settings,expectedGeneration:1}),/conflict/);
  assert.deepEqual(await readFile(generationFile(stream,1)),original);
  const other=synthetic(5);other.events[4].text="branch";
  const shared=await saveGeneration(branch,other,{...settings,expectedGeneration:0});
  assert.ok(shared.reusedSegments>0);
  same((await loadGeneration(stream)).checkpoint,synthetic(5));
  same((await loadGeneration(stream,{generation:1})).checkpoint,synthetic(4));
  same((await loadGeneration(branch)).checkpoint,other);
  assert.equal((await loadGeneration(stream)).sha256,second.sha256);
  await assert.rejects(loadGeneration(stream,{maxGenerationEntries:1}),/catalog budget/);
}));

test("competing generation writers cannot overwrite a committed slot",()=>fixture(async(path,dir,root)=>{
  const stream=join(root,"race"),a=synthetic(3),b=synthetic(4);
  const results=await Promise.allSettled([saveGeneration(stream,a,{...settings,expectedGeneration:0}),
    saveGeneration(stream,b,{...settings,expectedGeneration:0})]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  assert.match(results.find(r=>r.status==="rejected").reason.message,/conflict/);
  const winner=results[0].status==="fulfilled"?a:b;
  same((await loadGeneration(stream)).checkpoint,winner);
  assert.deepEqual(await readdir(stream),["0000000000000001.json"]);
}));

test("unpublished generation staging is ignored; explicit recovery reports corruption and gaps",()=>fixture(async(path,dir,root)=>{
  const stream=join(root,"recovery");
  for(let i=0;i<3;i++)await saveGeneration(stream,synthetic(2+i),{...settings,expectedGeneration:i});
  const temp=generationFile(stream,4)+".01234567-89ab-cdef-0123-456789abcdef.tmp";
  await writeFile(temp,"interrupted generation");
  await writeFile(join(dir,"orphan.tmp"),"unpublished chunk");
  const current=await loadGeneration(stream);
  assert.equal(current.generation,3);assert.equal(current.ignoredTemporaryFiles,1);
  const file=generationFile(stream,3),original=await readFile(file);
  await writeFile(file,"corrupt");
  await assert.rejects(loadGeneration(stream));
  const recovered=await recoverGeneration(stream);
  assert.equal(recovered.generation,2);assert.equal(recovered.latestPresentGeneration,3);
  assert.deepEqual(recovered.failedGenerations.map(f=>f.generation),[3]);
  same(recovered.checkpoint,synthetic(3));
  await assert.rejects(recoverGeneration(stream,{maxRecoveryAttempts:1}),/within budget/);
  await writeFile(file,original);
  await unlink(generationFile(stream,2));
  await assert.rejects(loadGeneration(stream),/missing committed generation/);
  await assert.rejects(saveGeneration(stream,synthetic(5),{...settings,expectedGeneration:3}),/missing committed generation/);
  const gap=await recoverGeneration(stream);
  assert.equal(gap.generation,3);assert.deepEqual(gap.missingRanges,[{from:2,to:2}]);
  same(gap.checkpoint,synthetic(4));
}));

test("recovery never returns empty history when a latest-only chunk is missing",()=>fixture(async(path,dir,root)=>{
  const stream=join(root,"missing");
  await saveGeneration(stream,synthetic(2),{...settings,expectedGeneration:0});
  await saveGeneration(stream,synthetic(3),{...settings,expectedGeneration:1});
  const m=await generationManifest(stream,2),c=m.events.pages.at(-1).chunks[0];
  await unlink(join(dir,c.sha256));
  await assert.rejects(loadGeneration(stream),/ENOENT/);
  const recovered=await recoverGeneration(stream);
  assert.equal(recovered.generation,1);assert.equal(recovered.failedGenerations[0].generation,2);
  same(recovered.checkpoint,synthetic(2));
}));

test("known latest generation detects a missing terminal manifest",()=>fixture(async(path,dir,root)=>{
  const stream=join(root,"terminal");
  await saveGeneration(stream,synthetic(2),{...settings,expectedGeneration:0});
  await saveGeneration(stream,synthetic(3),{...settings,expectedGeneration:1});
  await unlink(generationFile(stream,2));
  await assert.rejects(loadGeneration(stream,{expectedLatestGeneration:2}),/latest generation mismatch/);
  const recovered=await recoverGeneration(stream,{expectedLatestGeneration:2});
  assert.equal(recovered.generation,1);assert.deepEqual(recovered.missingRanges,[{from:2,to:2}]);
  assert.equal(recovered.expectedLatestGeneration,2);same(recovered.checkpoint,synthetic(2));
}));

// Patch only the child process's native link binding, not production code.
// Exit without unwinding before/after publication. This tests process exit,
// not an OS/power failure or guaranteed persistence of an unsynced directory.
const workerSource=`
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
const [mode,stream,moduleURL,encoded,expectedText]=process.argv.slice(1);
const expectedGeneration=Number(expectedText),originalLink=fs.link;
fs.link=async (from,to)=>{
  if(to.endsWith(String(expectedGeneration+1).padStart(16,"0")+".json")){
    if(mode==="before")process.exit(71);
    await originalLink(from,to);
    if(mode==="after")process.exit(72);
    return;
  }
  return originalLink(from,to);
};
syncBuiltinESMExports();
const {decodeCheckpoint}=await import(new URL("./checkpoint.mjs",moduleURL));
const {writeCheckpointGeneration}=await import(moduleURL);
try{
  await writeCheckpointGeneration(stream,decodeCheckpoint(encoded),{pageRows:2,chunkBytes:128,expectedGeneration});
}catch(e){console.error(String(e));process.exitCode=3}
`;
function worker(mode,stream,cp,expectedGeneration){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,["--input-type=module","-e",workerSource,mode,stream,
      new URL("./checkpoint-segments.node.mjs",import.meta.url).href,encodeCheckpoint(cp),String(expectedGeneration)],
      {stdio:["ignore","ignore","pipe"]});
    let stderr="";child.stderr.setEncoding("utf8");child.stderr.on("data",s=>stderr+=s);
    child.once("error",reject);child.once("close",(code,signal)=>resolve({code,signal,stderr}));
  });
}
test("abrupt child exit before and after generation link preserves the publication boundary",()=>fixture(async(path,dir,root)=>{
  const stream=join(root,"crash"),first=synthetic(2),second=synthetic(3);
  await saveGeneration(stream,first,{...settings,expectedGeneration:0});
  const before=await worker("before",stream,second,1);
  assert.equal(before.code,71,before.stderr);
  const old=await loadGeneration(stream);assert.equal(old.generation,1);same(old.checkpoint,first);
  assert.equal(old.ignoredTemporaryFiles,1);
  const after=await worker("after",stream,second,1);
  assert.equal(after.code,72,after.stderr);
  const current=await loadGeneration(stream);assert.equal(current.generation,2);same(current.checkpoint,second);
  assert.equal(current.ignoredTemporaryFiles,2);
  await assert.rejects(saveGeneration(stream,synthetic(4),{...settings,expectedGeneration:1}),/conflict/);
}));
test("independent native processes compete for one generation without overwrite",()=>fixture(async(path,dir,root)=>{
  const stream=join(root,"process-race"),a=synthetic(2),b=synthetic(3);
  const result=await Promise.all([worker("normal",stream,a,0),worker("normal",stream,b,0)]);
  assert.deepEqual(result.map(r=>r.code).sort((a,b)=>a-b),[0,3],JSON.stringify(result));
  assert.match(result.find(r=>r.code===3).stderr,/conflict/);
  const actual=await loadGeneration(stream);assert.equal(actual.generation,1);
  same(actual.checkpoint,result[0].code===0?a:b);
}));
