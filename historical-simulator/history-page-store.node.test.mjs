import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeHistoryPageStore } from "./history-page-store.node.mjs";
import { HistoryJournal } from "./history-journal.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { encodeCheckpoint, captureCheckpoint } from "./checkpoint.mjs";
import { writeCheckpointGeneration, readCheckpointGeneration } from "./checkpoint-segments.node.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";
import { HistoricalArchive } from "./history.mjs";

const same=(a,b)=>assert.equal(encodeCheckpoint(a),encodeCheckpoint(b));
async function fixture(fn){
  const root=mkdtempSync(join(tmpdir(),"he-live-pages-"));
  try{await fn(root,join(root,"historical-checkpoint-segments-v1"))}
  finally{rmSync(root,{recursive:true,force:true})}
}
const archiveAll=(world,store)=>{let n=0;while(!world.archiveHistory({store,budget:1}).complete)assert.ok(++n<10000)};
test("immutable content addressing, cross-instance reuse and strict corruption detection",()=>fixture((root,dir)=>{
  const store=new NodeHistoryPageStore(root,{chunkBytes:64});
  const data=encodeCheckpoint([{id:1,n:10n**40n,x:"𐐷é".repeat(100),optional:undefined}]);
  const ref=store.put(data);assert.ok(ref.chunks.length>1);
  assert.equal(store.get(ref),data);
  const second=new NodeHistoryPageStore(root,{chunkBytes:64});
  assert.deepEqual(second.put(data),ref);assert.equal(second.stats().newChunks,0);
  assert.equal(second.get(ref),data);
  assert.throws(()=>store.get({...ref,chunks:[...ref.chunks].reverse()}),/corrupted|reordered/);
  assert.throws(()=>store.get({...ref,chunks:[{sha256:"../escape",bytes:1}]}),/reference/);
  const file=join(dir,ref.chunks[0].sha256),bytes=readFileSync(file);
  unlinkSync(file);assert.throws(()=>store.get(ref),/ENOENT/);
  writeFileSync(file,bytes);const bad=Buffer.from(bytes);bad[0]^=1;writeFileSync(file,bad);
  assert.throws(()=>store.get(ref),/corrupted/);assert.throws(()=>store.put(data),/corrupted/);
  assert.deepEqual(readFileSync(file),bad);
}));
test("failed publication or read-back does not evict authoritative data",()=>{
  const j=new HistoryJournal({pageRows:1,cachePages:0}),row={id:1,n:3n};
  j.append(row);j.compactOne();
  assert.throws(()=>j.archiveOne({put(){throw Error("disk full")},get(){}}),/disk full/);
  assert.throws(()=>j.archiveOne({put(){return "ref"},get(){return "wrong"}}),/read-back/);
  same(j.get(0),row);assert.equal(j.stats().externalPages,0);assert.equal(j.stats().residentEncodedPages,1);
  const pages=new Map(),store={put(s){pages.set("p",s);return "p"},get(id){return pages.get(id)}};
  assert.equal(j.archiveOne(store),true);assert.equal(j.stats().encodedCodeUnits,0);
  same(j.get(0),row);pages.delete("p");assert.throws(()=>j.get(0),/Invalid external/);
});
test("external pages, resident tail, cache eviction, append and exact world continuation",()=>fixture((root)=>{
  const f=createSupplyFixture({outage:true});f.scheduler.advance(4);
  const cp=captureCheckpoint({world:f.w,scheduler:f.scheduler,scenario:"supply"});
  const world=MacroWorld.fromCheckpoint(cp.world,{historyPageRows:2,historyCachePages:1});
  const resumed=createSupplyFixture({outage:true,restoredWorld:world});resumed.scheduler.restoreCheckpoint(cp.scheduler);
  const store=new NodeHistoryPageStore(root,{chunkBytes:256});
  world.compactHistory({budget:1});archiveAll(world,store);world.clearHistoryCache();
  assert.ok(world.historyStorageStats().events.externalPages>0);
  assert.equal(world.historyStorageStats().events.encodedCodeUnits,0);
  same(world.checkpoint(),cp.world);
  f.scheduler.advance(12);
  let calls=0,work;do{work=resumed.scheduler.advance(12,{budget:1});world.archiveHistory({store,budget:2});assert.ok(++calls<1000)}while(!work.complete);
  archiveAll(world,store);world.clearHistoryCache();
  same(world.checkpoint(),f.w.checkpoint());same(resumed.scheduler.checkpoint(),f.scheduler.checkpoint());
  const a=new HistoricalArchive({world}),b=new HistoricalArchive({world:f.w});
  same(a.occurrences(),b.occurrences());same(world.entityHistory(0n),f.w.entityHistory(0n));
  for(let i=0;i<=world.effectRevision;i++)same(world.changesSince(i),f.w.changesSince(i));
  assert.ok(world.historyStorageStats().events.externalReads>0);
  assert.ok(world.historyStorageStats().events.cachePages<=1);
}));
test("runtime and generation storage share exact immutable chunks",()=>fixture(async(root,dir)=>{
  const world=new MacroWorld({id:"shared",count:4,historyPageRows:2});
  world.partition("world",[{id:"a",count:2},{id:"b",count:2}]);
  for(let i=0;i<4;i++)world.transfer({from:i%2?"b":"a",to:i%2?"a":"b",count:1n,state:"living",reason:"move"});
  const store=new NodeHistoryPageStore(root,{chunkBytes:128});
  archiveAll(world,store);const before=readdirSync(dir);
  const cp=world.checkpoint(),stream=join(root,"run");
  const result=await writeCheckpointGeneration(stream,cp,{expectedGeneration:0,pageRows:2,chunkBytes:128});
  assert.ok(result.reusedSegments>0);assert.ok(before.every(n=>readdirSync(dir).includes(n)));
  same((await readCheckpointGeneration(stream)).checkpoint,cp);
  const newer=MacroWorld.fromCheckpoint(cp,{historyPageRows:2});const again=new NodeHistoryPageStore(root,{chunkBytes:128});
  archiveAll(newer,again);assert.equal(again.stats().newChunks,0);same(newer.checkpoint(),cp);
}));

test("a missing authoritative external page fails after decoded cache eviction",()=>fixture((root,dir)=>{
  const world=new MacroWorld({id:"missing-live",count:4,historyPageRows:1,historyCachePages:1});
  world.partition("world",[{id:"a",count:2},{id:"b",count:2}]);
  world.transfer({from:"a",to:"b",count:1n,state:"living",reason:"move"});
  const store=new NodeHistoryPageStore(root,{chunkBytes:128});
  // Obtain the exact page reference independently, from the same immutable
  // content. The journal itself never exposes its internal descriptors.
  const first=world.events(0,1),reference=store.put(encodeCheckpoint(first));
  archiveAll(world,store);
  same(world.events(0,1),first);
  const path=join(dir,reference.chunks[0].sha256),bytes=readFileSync(path);
  unlinkSync(path);
  same(world.events(0,1),first); // Already decoded immutable cache.
  world.clearHistoryCache();
  assert.throws(()=>world.events(0,1),/ENOENT/);
  assert.throws(()=>world.checkpoint(),/ENOENT/);
  assert.equal(world.eventCount,1);
  writeFileSync(path,bytes);
  same(world.events(0,1),first);
}));
