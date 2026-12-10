import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MacroWorld } from "./macro-world.mjs";
import { captureCheckpoint, captureCheckpointParts, encodeCheckpoint } from "./checkpoint.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";
import { NodeHistoryPageStore } from "./history-page-store.node.mjs";
import { writeCheckpointGeneration, writeCheckpointGenerationFromParts, readCheckpointGeneration,
  openCheckpointGeneration, restoreCheckpointGenerationPaged } from "./checkpoint-segments.node.mjs";

const same=(a,b)=>assert.equal(encodeCheckpoint(a),encodeCheckpoint(b));
const settings={pageRows:2,chunkBytes:256,expectedGeneration:0};
async function fixture(fn){const root=await mkdtemp(join(tmpdir(),"he-streamed-"));
  try{await fn(root)}finally{await rm(root,{recursive:true,force:true})}}
const worldFixture=()=>{
  const w=new MacroWorld({id:"world",count:4,historyPageRows:2});
  w.partition("world",[{id:"a",count:2},{id:"b",count:2}]);
  const move=()=>w.transfer({from:w.eventCount%2?"b":"a",to:w.eventCount%2?"a":"b",state:"living",count:1n,reason:"move"});
  for(let i=0;i<5;i++)move();return {w,move};
};
test("captured world prefixes are pinned across appends, compaction and externalization",()=>fixture(async root=>{
  const {w,move}=worldFixture(),before=w.checkpoint(),parts=w.checkpointParts();
  assert.equal(parts.state.events.length,0);assert.equal(parts.state.changes.length,0);
  assert.throws(()=>parts.readJournal("events",5,1),/range/);
  assert.throws(()=>parts.readJournal("unknown",0,0),/range/);
  const row=parts.readJournal("events",0,1);row[0].reason="tampered";
  move();w.advanceLifecycle(2);move();
  const store=new NodeHistoryPageStore(root,{chunkBytes:256});
  w.archiveHistory({store,budget:100});w.clearHistoryCache();
  const legacy=join(root,"legacy"),stream=join(root,"stream");
  const a=await writeCheckpointGeneration(legacy,before,settings);
  const expectedRanges=[],expectedTails=[];let expectedReferences=0;
  for(const name of ["events","changes"]){
    for(let start=0;start<parts.counts[name];start+=settings.pageRows){
      const n=Math.min(settings.pageRows,parts.counts[name]-start);
      expectedRanges.push([name,start,n]);
      if(n===settings.pageRows)expectedReferences++;
      else expectedTails.push([name,start,n]);
    }
  }
  const ranges=[];const b=await writeCheckpointGenerationFromParts(stream,{...parts,readJournal(name,start,n){
    ranges.push([name,start,n]);assert.ok(n<=settings.pageRows);return parts.readJournal(name,start,n)
  }},settings);
  assert.equal(a.sha256,b.sha256);assert.equal(b.newSegments,0);
  assert.ok(expectedReferences>0);
  assert.equal(b.referencedPages,expectedReferences);
  assert.equal(b.encodedJournalPages,expectedTails.length);
  assert.deepEqual(ranges,expectedTails);
  same((await readCheckpointGeneration(stream)).checkpoint,before);
  // Exercise the original bounded row path against the very same
  // pinned capture, even though compatible external pages now exist.
  const fallback=join(root,"fallback"),fallbackRanges=[];
  const c=await writeCheckpointGenerationFromParts(fallback,{...parts,referenceJournal:undefined,readJournal(name,start,n){
    fallbackRanges.push([name,start,n]);return parts.readJournal(name,start,n)
  }},settings);
  assert.equal(c.sha256,a.sha256);assert.equal(c.newSegments,0);
  assert.equal(c.referencedPages,0);assert.equal(c.encodedJournalPages,expectedRanges.length);
  assert.deepEqual(fallbackRanges,expectedRanges);
  same((await readCheckpointGeneration(fallback)).checkpoint,before);
}));
test("simulation streamed save stays pinned while scheduler continues",()=>fixture(async root=>{
  const f=createSupplyFixture({outage:true});f.scheduler.advance(4,{budget:5});
  const config={outage:true};
  const input={world:f.w,scheduler:f.scheduler,scenario:"supply",configuration:config};
  const before=captureCheckpoint(input),parts=captureCheckpointParts(input);
  // Preserve the pre-mutation legacy config separately.
  before.configuration={outage:true};
  const stream=join(root,"run"),writing=writeCheckpointGenerationFromParts(stream,parts,settings);
  config.outage=false;f.scheduler.advance(12);
  await writing;
  const cp=(await readCheckpointGeneration(stream)).checkpoint;same(cp,before);
  assert.notEqual(encodeCheckpoint(cp.world),encodeCheckpoint(f.w.checkpoint()));
}));
test("historical-run streamed fork checkpoint restores and continues exactly",()=>fixture(async root=>{
  const registry=makeScenarioRegistry(),parent=HistoricalRun.start({registry,scenario:"supply",branch:"base",
    stages:[{id:"a",at:4},{id:"b",at:12,playable:true}]});
  parent.advance();const fork=parent.fork({branch:"outage",stages:[{id:"b",at:12,playable:true}],
    signals:[{rule:"grid-signal",key:"outage",at:5,priority:-2000,payload:false}]});
  const before=fork.checkpoint(),stream=join(root,"fork");
  const saving=writeCheckpointGenerationFromParts(stream,fork.checkpointParts(),settings);
  fork.advance();await saving;
  const cp=(await readCheckpointGeneration(stream)).checkpoint;same(cp,before);
  const restored=HistoricalRun.restore({registry,checkpoint:cp});
  restored.advance();same(restored.checkpoint(),fork.checkpoint());
}));
test("pinned generation handle verifies only requested pages and fails on missing data",()=>fixture(async root=>{
  const {w,move}=worldFixture(),stream=join(root,"run"),before=w.checkpoint();
  await writeCheckpointGenerationFromParts(stream,w.checkpointParts(),settings);
  const handle=await openCheckpointGeneration(stream);
  assert.equal(handle.generation,1);assert.equal(handle.counts.events,5);assert.equal(handle.pageCounts.events,3);
  same((await handle.readState()).events,[]);same((await handle.readJournalPage("events",1)).rows,before.events.slice(2,4));
  move();await writeCheckpointGenerationFromParts(stream,w.checkpointParts(),{...settings,expectedGeneration:1});
  assert.equal(handle.counts.events,5);same((await handle.readJournalPage("events",2)).rows,before.events.slice(4));
  const file=join(stream,"0000000000000001.json"),record=JSON.parse(JSON.parse(await readFile(file,"utf8")).payload);
  const chunks=record.manifest.events.pages[2].chunks;
  const first=new Set(record.manifest.events.pages[0].chunks.map(c=>c.sha256));
  const missing=chunks.find(c=>!first.has(c.sha256));assert.ok(missing);
  await unlink(join(root,"historical-checkpoint-segments-v1",missing.sha256));
  same((await handle.readJournalPage("events",0)).rows,before.events.slice(0,2));
  await assert.rejects(handle.readJournalPage("events",2),/ENOENT/);
  await assert.rejects(readCheckpointGeneration(stream,{generation:1}),/ENOENT/);
  await assert.rejects(handle.readJournalPage("events",3),/index/);
}));
test("incomplete streamed source cannot publish a generation",()=>fixture(async root=>{
  const {w,move}=worldFixture(),stream=join(root,"run"),before=w.checkpoint();
  await writeCheckpointGenerationFromParts(stream,w.checkpointParts(),settings);
  move();const parts=w.checkpointParts();
  const invalid={...parts,readJournal(name,start,n){return name==="changes"?[]:parts.readJournal(name,start,n)}};
  await assert.rejects(writeCheckpointGenerationFromParts(stream,invalid,{...settings,expectedGeneration:1}),/incomplete/);
  same((await readCheckpointGeneration(stream)).checkpoint,before);
}));

test("aligned external pages skip journal encoding while preserving generation digest",()=>fixture(async root=>{
  const {w}=worldFixture(),store=new NodeHistoryPageStore(root,{chunkBytes:256});
  w.archiveHistory({store,budget:100});w.clearHistoryCache();
  const before=w.checkpoint(),legacy=await writeCheckpointGeneration(join(root,"legacy"),before,settings);
  w.clearHistoryCache();
  const reads=store.stats().gets,parts=w.checkpointParts();
  const result=await writeCheckpointGenerationFromParts(join(root,"direct"),{
    ...parts,readJournal(name,start,n){
      assert.equal(parts.referenceJournal(name,start,n),null,"archived page should not be decoded");
      return parts.readJournal(name,start,n)
    }},settings);
  assert.equal(result.sha256,legacy.sha256);assert.equal(result.newSegments,0);
  assert.equal(result.referencedPages,Math.floor(w.eventCount/2)+Math.floor(w.effectRevision/2));
  assert.equal(store.stats().gets,reads);
  same((await readCheckpointGeneration(join(root,"direct"))).checkpoint,before);
  // A mismatched layout must fall back to actual row encoding.
  const different=await writeCheckpointGenerationFromParts(join(root,"different"),parts,{...settings,pageRows:3});
  assert.equal(different.referencedPages,0);
  assert.ok(different.encodedJournalPages>0);
  same((await readCheckpointGeneration(join(root,"different"))).checkpoint,before);
}));
test("referenced chunk corruption rejects publication even when decoded page is cached",()=>fixture(async root=>{
  const {w}=worldFixture(),store=new NodeHistoryPageStore(root,{chunkBytes:256});
  w.archiveHistory({store,budget:100});
  const parts=w.checkpointParts(),ref=parts.referenceJournal("events",0,2).reference;
  const stream=join(root,"run");
  await writeCheckpointGenerationFromParts(stream,parts,settings);
  w.events(0,1);
  const missing=join(root,"historical-checkpoint-segments-v1",ref.chunks[0].sha256);
  await unlink(missing);
  await assert.rejects(writeCheckpointGenerationFromParts(stream,parts,{...settings,expectedGeneration:1}),/ENOENT/);
  const handle=await openCheckpointGeneration(stream);
  assert.equal(handle.generation,1);
}));
test("paged restoration retains only complete external pages and exact mutable tails",()=>fixture(async root=>{
  const {w,move}=worldFixture(),stream=join(root,"run"),before=w.checkpoint();
  await writeCheckpointGeneration(stream,before,settings);
  const loaded=await restoreCheckpointGenerationPaged(stream,{historyCachePages:1});
  const restored=loaded.world,stats=restored.historyStorageStats();
  assert.equal(stats.events.externalPages,2);assert.equal(stats.events.expandedPages,1);
  assert.equal(stats.events.cachePages,0);assert.equal(stats.events.encodedCodeUnits,0);
  same(restored.checkpoint(),before);
  move();restored.transfer({from:"b",to:"a",count:1n,state:"living",reason:"move"});
  same(restored.checkpoint(),w.checkpoint());
  const result=await writeCheckpointGenerationFromParts(stream,restored.checkpointParts(),{...settings,expectedGeneration:1});
  assert.ok(result.referencedPages>=2);
  same((await readCheckpointGeneration(stream)).checkpoint,w.checkpoint());
}));
test("paged restore rejects semantically invalid history and missing unread pages",()=>fixture(async root=>{
  const {w}=worldFixture(),cp=w.checkpoint();
  // Structurally valid segment writer accepts dense IDs; world validator
  // must still reject a forward causal reference on the final page.
  cp.events.at(-1).causes=[cp.events.at(-1).id];
  const invalid=join(root,"invalid");
  await writeCheckpointGeneration(invalid,cp,settings);
  await assert.rejects(restoreCheckpointGenerationPaged(invalid),/causal reference/);
  assert.throws(()=>MacroWorld.fromCheckpoint(cp),/causal reference/);
  const valid=join(root,"valid");await writeCheckpointGeneration(valid,w.checkpoint(),settings);
  const rec=JSON.parse(JSON.parse(await readFile(join(valid,"0000000000000001.json"),"utf8")).payload);
  await unlink(join(root,"historical-checkpoint-segments-v1",rec.manifest.events.pages[1].chunks[0].sha256));
  await assert.rejects(restoreCheckpointGenerationPaged(valid),/ENOENT/);
}));
test("paged restore preserves simulation activation and historical-run divergent continuation",()=>fixture(async root=>{
  const f=createSupplyFixture({outage:true});f.scheduler.advance(4);
  const cp=captureCheckpoint({world:f.w,scheduler:f.scheduler,scenario:"supply"});
  const sim=join(root,"simulation");await writeCheckpointGeneration(sim,cp,settings);
  const loaded=await restoreCheckpointGenerationPaged(sim,{historyCachePages:1});
  const resumed=createSupplyFixture({outage:true,restoredWorld:loaded.world});
  resumed.scheduler.restoreCheckpoint(loaded.state.scheduler);
  f.scheduler.advance(12);resumed.scheduler.advance(12);
  same(loaded.world.checkpoint(),f.w.checkpoint());same(resumed.scheduler.checkpoint(),f.scheduler.checkpoint());
  const registry=makeScenarioRegistry(),parent=HistoricalRun.start({registry,scenario:"supply",branch:"base",
    stages:[{id:"a",at:4},{id:"b",at:12,playable:true}]});
  parent.advance();const fork=parent.fork({branch:"outage",stages:[{id:"b",at:12,playable:true}],
    signals:[{rule:"grid-signal",key:"outage",at:5,priority:-2000,payload:false}]});
  const path=join(root,"fork");await writeCheckpointGenerationFromParts(path,fork.checkpointParts(),settings);
  await assert.rejects(restoreCheckpointGenerationPaged(path),/registry/);
  const result=await restoreCheckpointGenerationPaged(path,{registry,historyCachePages:1});
  same(result.restored.checkpoint(),fork.checkpoint());
  parent.advance();fork.advance();result.restored.advance();
  same(result.restored.checkpoint(),fork.checkpoint());
  assert.notEqual(encodeCheckpoint(result.world.events()),encodeCheckpoint(parent.world.events()));
}));

test("paged fork shares external prefix and isolates new appends and scheduler signals",()=>fixture(async root=>{
  const registry=makeScenarioRegistry(),parent=HistoricalRun.start({registry,scenario:"supply",branch:"base",
    stages:[{id:"a",at:4},{id:"b",at:12,playable:true}]});
  parent.advance();const stream=join(root,"parent");
  await writeCheckpointGeneration(stream,parent.checkpoint(),settings);
  const {restored:live}=await restoreCheckpointGenerationPaged(stream,{registry,historyCachePages:0});
  const old=live.checkpoint(),opts={branch:"outage",stages:[{id:"b",at:12,playable:true}],
    signals:[{rule:"grid-signal",key:"outage",at:5,priority:-2000,payload:false}]};
  const child=live.fork({...opts,paged:true}),legacy=live.fork(opts);
  const p=live.world.historyStorageStats(),q=child.world.historyStorageStats();
  assert.ok(p.events.externalPages>0);assert.equal(q.events.externalPages,p.events.externalPages);
  assert.equal(q.events.cachePages,0);
  same(child.checkpoint(),legacy.checkpoint());same(live.checkpoint(),old);
  live.advance();child.advance();legacy.advance();
  same(child.checkpoint(),legacy.checkpoint());assert.notEqual(encodeCheckpoint(child.world.events()),encodeCheckpoint(live.world.events()));
  same(child.history.occurrences(),legacy.history.occurrences());
}));
test("zero-cache paged restoration performs bounded sequential page decodes",()=>fixture(async root=>{
  const {w,move}=worldFixture();for(let i=0;i<25;i++)move();
  const stream=join(root,"zero-cache");await writeCheckpointGeneration(stream,w.checkpoint(),{...settings,pageRows:5});
  const loaded=await restoreCheckpointGenerationPaged(stream,{historyCachePages:0});
  const h=loaded.world.historyStorageStats().events;
  assert.equal(h.cachePages,0);
  // Three sequential ledger passes, not one decode per event on the first pass.
  assert.equal(h.externalReads,3*h.externalPages);
  same(loaded.world.checkpoint(),w.checkpoint());
}));
