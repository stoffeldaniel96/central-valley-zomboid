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
  openCheckpointGeneration } from "./checkpoint-segments.node.mjs";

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
  const ranges=[];const b=await writeCheckpointGenerationFromParts(stream,{...parts,readJournal(name,start,n){
    ranges.push([name,start,n]);assert.ok(n<=2);return parts.readJournal(name,start,n)
  }},settings);
  assert.equal(a.sha256,b.sha256);assert.equal(b.newSegments,0);
  assert.ok(ranges.length>2);
  same((await readCheckpointGeneration(stream)).checkpoint,before);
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
