import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile, readdir, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodeCheckpoint, captureCheckpoint, restoreWorld } from "./checkpoint.mjs";
import { writeCheckpoint, readCheckpoint } from "./checkpoint.node.mjs";
import { writeSegmentedCheckpoint as save, readSegmentedCheckpoint as load,
  importLegacyCheckpoint, exportLegacyCheckpoint } from "./checkpoint-segments.node.mjs";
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
