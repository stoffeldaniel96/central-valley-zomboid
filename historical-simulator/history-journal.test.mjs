import test from "node:test";
import assert from "node:assert/strict";
import { HistoryJournal } from "./history-journal.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { encodeCheckpoint, captureCheckpoint, restoreWorld } from "./checkpoint.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";
import { HistoricalArchive } from "./history.mjs";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";

const same=(a,b)=>assert.equal(encodeCheckpoint(a),encodeCheckpoint(b));
const compactAll=w=>{let steps=0;while(!w.compactHistory({budget:1}).complete)assert.ok(++steps<10000)};
test("sealed pages, append, LRU eviction and bounded maintenance",()=>{
  const j=new HistoryJournal({pageRows:2,cachePages:1});
  const rows=Array.from({length:7},(_,i)=>({id:i+1,n:10n**30n,optional:undefined,s:"𐐷"+i}));
  for(const row of rows)j.append(row);
  assert.equal(j.stats().expandedPages,4);assert.equal(j.compactOne(),true);
  assert.equal(j.stats().encodedPages,1);assert.equal(j.stats().compactablePages,2);
  assert.equal(j.compactOne(),true);assert.equal(j.compactOne(),true);assert.equal(j.compactOne(),false);
  same(j.get(0),rows[0]);same(j.get(1),rows[1]);assert.equal(j.stats().cacheHits,1);
  same(j.get(2),rows[2]);assert.equal(j.stats().cachePages,1);same(j.get(0),rows[0]);
  assert.equal(j.stats().decodedPages,3);
  j.clearCache();assert.equal(j.stats().cachePages,0);
  same([...j.range(1,6)],rows.slice(1,6));same([...j.range(99)],[]);
  j.append({id:8,n:-5n});assert.equal(j.compactOne(),true);
  same(j.toArray(),[...rows,{id:8,n:-5n}]);assert.throws(()=>j.get(8),/index/);
});
test("non-roundtrippable live values cannot be silently replaced",()=>{
  const j=new HistoryJournal({pageRows:1,cachePages:0});j.append({n:-0});
  assert.throws(()=>j.compactOne(),/losslessly/);assert.ok(Object.is(j.get(0).n,-0));
  assert.equal(j.stats().encodedPages,0);
});
test("compaction preserves stock, condition, causal, entity and revision cursors",()=>{
  const f=createSupplyFixture({outage:true});f.scheduler.advance(4);
  const cp=captureCheckpoint({world:f.w,scheduler:f.scheduler,scenario:"supply-v1"});
  const w=MacroWorld.fromCheckpoint(cp.world,{historyPageRows:2,historyCachePages:1});
  const resumed=createSupplyFixture({outage:true,restoredWorld:w});resumed.scheduler.restoreCheckpoint(cp.scheduler);
  const hooks=[{id:"stock",kind:"inventory",facet:"resource"},{id:"people",kind:"participant",facet:"participant"}];
  const archive=new HistoricalArchive({world:w,hooks}),original=new HistoricalArchive({world:f.w,hooks});
  function inspect(world,h){
    const snapshots=[];
    for(let i=1;i<=world.eventCount+1;i++)snapshots.push([world.resourceBefore("farm","food",i),
      world.resourceBefore("town","food",i),world.conditionBefore("world","grid",i),world.conditionBefore("town","delivery",i)]);
    return {snapshots,entity:world.entityHistory(0n),changes:Array.from({length:world.effectRevision+1},(_,i)=>world.changesSince(i)),
      mechanisms:world.mechanismEvents(0,["harvest","farm-town","eat"]),occurrences:h.occurrences(),residue:h.discover({region:"farm"})};
  }
  const before=inspect(w,archive);same(before,inspect(f.w,original));
  const old=w.checkpoint(),rev=w.revision,time=w.time;
  assert.equal(w.compactHistory({budget:0}).pages,0);
  assert.equal(w.compactHistory({budget:1}).pages,1);compactAll(w);
  assert.ok(w.historyStorageStats().events.encodedPages>0);assert.ok(w.historyStorageStats().changes.encodedPages>0);
  w.clearHistoryCache();same(inspect(w,archive),before);same(w.checkpoint(),old);assert.equal(w.revision,rev);assert.equal(w.time,time);
  f.scheduler.advance(12);
  let work,calls=0;
  do{work=resumed.scheduler.advance(12,{budget:1});w.compactHistory({budget:2});assert.ok(++calls<1000)}while(!work.complete);
  compactAll(w);same(w.checkpoint(),f.w.checkpoint());same(resumed.scheduler.checkpoint(),f.scheduler.checkpoint());
  same(inspect(w,archive),inspect(f.w,original));
  const restored=restoreWorld(captureCheckpoint({world:w,scheduler:resumed.scheduler,scenario:"supply-v1"}),"supply-v1");
  same(restored.checkpoint(),w.checkpoint());assert.equal(restored.historyStorageStats().events.encodedPages,0);
});
test("group history uses stable event IDs through compaction and incremental updates",()=>{
  const w=new MacroWorld({id:"groups",count:4,historyPageRows:1,historyCachePages:0});
  w.defineGroup({id:"a",kind:"team",members:[{start:0n,end:2n}]});
  w.defineGroup({id:"b",kind:"team",members:[{start:2n,end:4n}]});
  const move=(fromGroup,toGroup,start)=>w.commitGroupChange({region:"world",template:"human",states:["living"],kind:"team",fromGroup,toGroup,ranges:[{start,end:start+1n}],reason:"move",expectedRevision:w.revision});
  move("a","b",0n);
  const old=w.checkpoint(),before=w.groupMembersBefore("a",1);
  same(w.groupMembershipBefore("a",0n,1),{member:true,lastEvent:null});
  compactAll(w);same(w.groupMembersBefore("a",1),before);same(w.checkpoint(),old);
  move("b","a",0n);compactAll(w);same(w.groupMembersBefore("a",1),before);
  same(w.groupMembershipBefore("a",0n,2),{member:false,lastEvent:1});
  same(w.groupMembershipBefore("a",0n,3),{member:true,lastEvent:2});
  same(w.groupMembersBefore("a",3).ranges,[{start:0n,end:2n}]);
});
test("compacted history is not exposed as mutable data and supports exact restored state",()=>{
  const w=new MacroWorld({id:"moves",count:4,historyPageRows:1,historyCachePages:1});
  w.partition("world",[{id:"a",count:2},{id:"b",count:2}]);
  const e=w.transfer({from:"a",to:"b",state:"living",count:1n,reason:"move"});
  compactAll(w);const cp=w.checkpoint();
  e.ranges[0].end=999n;w.events()[0].ranges[0].end=999n;
  const exported=w.checkpoint();exported.events[0].ranges[0].end=999n;
  same(w.checkpoint(),cp);same(MacroWorld.fromCheckpoint(cp).checkpoint(),cp);
  assert.equal(w.events(Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER).length,0);
  assert.equal(w.events(1,0).length,0);
});
test("historical fork and continuation preserve compacted parent occurrences",()=>{
  const provider=makeScenarioRegistry().get("supply"),registry=new ScenarioRegistry();
  registry.register({id:provider.id,version:provider.version,bind:provider.bind,
    initialize:()=>MacroWorld.fromCheckpoint(provider.initialize().checkpoint(),{historyPageRows:1,historyCachePages:1})});
  const parent=HistoricalRun.start({registry,scenario:"supply",branch:"base",stages:[{id:"a",at:4},{id:"b",at:12,playable:true}]});
  parent.advance();const old=parent.checkpoint();
  compactAll(parent.world);assert.ok(parent.world.historyStorageStats().events.encodedPages>0);
  const restored=HistoricalRun.restore({registry,checkpoint:old});
  const fork=parent.fork({branch:"outage",stages:[{id:"b",at:12,playable:true}],signals:[{rule:"grid-signal",key:"outage",at:5,priority:-2000,payload:false}]});
  same(parent.checkpoint(),old);same(parent.world.events(),fork.world.events());
  parent.advance();restored.advance();fork.advance();
  same(parent.checkpoint(),restored.checkpoint());
  assert.notEqual(encodeCheckpoint(parent.world.events()),encodeCheckpoint(fork.world.events()));
});

test("archive bounded index catch-up over compacted pages, including intervening appends",()=>{
  const w=new MacroWorld({id:"archive",count:8,historyPageRows:2,historyCachePages:1});
  w.partition("world",[{id:"a",count:4},{id:"b",count:4}]);
  const move=(from,to)=>w.transfer({from,to,state:"living",count:1n,reason:"movement"});
  const hooks=[{id:"participants",kind:"participant-trace",facet:"participant"}];
  const incremental=new HistoricalArchive({world:w,hooks}),whole=new HistoricalArchive({world:w,hooks});
  move("a","b");move("b","a");move("a","b");compactAll(w);
  assert.equal(incremental.syncPage({budget:0}).processed,0);
  const first=incremental.syncPage({budget:1});assert.equal(first.cursor,1);assert.equal(first.complete,false);
  move("b","a");compactAll(w);w.clearHistoryCache();
  const next=incremental.syncPage({budget:2});assert.equal(next.cursor,3);assert.equal(next.processed,2);assert.equal(next.complete,false);
  const last=incremental.syncPage({budget:1});assert.equal(last.cursor,4);assert.equal(last.complete,true);
  whole.sync();same(incremental.stats(),whole.stats());same(incremental.occurrences(),whole.occurrences());
  same(incremental.discover({region:"a"}),whole.discover({region:"a"}));
  assert.throws(()=>incremental.syncPage({budget:-1}),/budget/);
});

test("entity history selectors preserve exact identity, mechanism unions, exclusive frontiers and copy isolation",()=>{
  const f=createSupplyFixture({outage:true});f.scheduler.advance(12);
  const original=f.w,cp=original.checkpoint(),w=MacroWorld.fromCheckpoint(cp,{historyPageRows:2,historyCachePages:1});
  const mechanisms=e=>[e.activityId,e.interactionId,e.flowId,e.movementId,e.opportunity?.id];
  const selectors=[{kinds:["transfer","transition"]},{mechanisms:["harvest","farm-town","eat"]},
    {kinds:["transfer"],mechanisms:["harvest","eat"]},{kinds:[]},{mechanisms:[]}];
  function check(){
    for(const actor of [0n,1n]){
      const all=original.entityHistory(actor);
      for(const before of [1,Math.floor(w.eventCount/2)+1,w.eventCount+1])for(const after of [0,1,before,w.eventCount+5]){
        same(w.entityHistory(actor,after,{before}),all.filter(e=>e.id>after&&e.id<before));
        for(const q of selectors)same(w.entityHistory(actor,after,{...q,before}),all.filter(e=>e.id>after&&e.id<before&&(q.kinds?.includes(e.kind)||mechanisms(e).some(id=>q.mechanisms?.includes(id)))));
      }
    }
  }
  check();compactAll(w);w.clearHistoryCache();check();
  const rows=w.entityHistory(0n,0,{kinds:["transfer"],mechanisms:["harvest","farm-town","eat"]});
  assert.ok(rows.length);rows[0].reason="tampered";if(rows[0].ranges?.length)rows[0].ranges[0].start=999n;
  same(w.checkpoint(),cp);
  assert.throws(()=>w.entityHistory(0n,0,{before:w.eventCount+2}),/selector/);
  assert.throws(()=>w.entityHistory(0n,0,{kinds:"transfer"}),/selector/);
  assert.throws(()=>w.entityHistory(0n,0,{predicate:()=>true}),/selector/);
  assert.throws(()=>w.entityHistory(0n,0,{mechanisms:Array(1)}),/selector/);
  assert.throws(()=>w.entityHistory(0n,0,new Map()),/selector/);
});
