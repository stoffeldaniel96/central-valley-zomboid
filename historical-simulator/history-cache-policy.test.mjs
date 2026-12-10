import test from "node:test";
import assert from "node:assert/strict";
import { HistoryJournal } from "./history-journal.mjs";
import { encodeCheckpoint } from "./checkpoint-codec.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { AsyncHistoryPageService } from "./async-history-page-service.mjs";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";

test("decoded cache evicts LRU by encoded cost as well as page count",()=>{
  const rows=[{v:"small"},{v:"x".repeat(80)},{v:"other"}],j=HistoryJournal.from(rows,{pageRows:1,cachePages:3});
  while(j.compactOne()){}
  const sizes=rows.map(r=>encodeCheckpoint([r]).length);
  j.configureCache({cacheCodeUnits:sizes[0]+sizes[1]});
  j.get(0);j.get(1);j.get(0);j.get(2);
  assert.equal(j.pageInfo(0).cached,true);assert.equal(j.pageInfo(1).cached,false);assert.equal(j.pageInfo(2).cached,true);
  assert.equal(j.cacheResidency().encodedCodeUnits,sizes[0]+sizes[2]);
  j.configureCache({cachePages:1});assert.equal(j.pageInfo(0).cached,false);assert.equal(j.pageInfo(2).cached,true);
  j.clearCache();assert.equal(j.cacheResidency().encodedCodeUnits,0);
  assert.deepEqual(j.toArray(),rows);
});
test("oversized mandatory reads return exact facts without retaining decoded pages",()=>{
  const world=new MacroWorld({id:"cache-cost",count:4,historyPageRows:1});
  for(let i=0;i<3;i++)world.transition({region:"world",from:"living",to:"changed",count:1,reason:"event"});
  const before=world.checkpoint(),data=new Map();let reads=0;
  const store={put(encoded){const ref={bytes:encoded.length};data.set(ref,encoded);return ref},get(ref){reads++;return data.get(ref)}};
  world.archiveHistory({store,budget:100});world.clearHistoryCache();
  world.configureHistoryCache("events",{cachePages:2,cacheCodeUnits:1});
  const n=reads;
  assert.deepEqual(world.events(0,1),before.events.slice(0,1));
  assert.deepEqual(world.events(0,1),before.events.slice(0,1));
  assert.equal(reads,n+2);assert.equal(world.historyCacheResidency().events.pages,0);
  assert.equal(world.prefetchHistoryPage("events",0).status,"cache-budget");
  world.configureHistoryCache("events",{cacheCodeUnits:0});
  const m=reads;assert.equal(world.prefetchHistoryPage("events",0).status,"cache-disabled");assert.equal(reads,m);
  assert.deepEqual(world.checkpoint(),before);
});
test("in-flight async prefetch honors new cache policy at installation",async()=>{
  const world=new MacroWorld({id:"cache-policy",count:2,historyPageRows:1}),scheduler=new ActivationScheduler({world});
  world.transition({region:"world",from:"living",to:"changed",count:1,reason:"event"});scheduler.advance(0);
  const data=new Map();const store={put(encoded){const ref={bytes:encoded.length};data.set(ref,encoded);return ref},
    get:ref=>data.get(ref),async getAsync(ref){return data.get(ref)}};
  world.archiveHistory({store,budget:1});
  const service=new AsyncHistoryPageService({scheduler});
  assert.equal(service.prepare({kind:"prefetch",index:0,workBudget:1}).preparedThisSlice,true);
  assert.equal((await service.transfer()).status,"verified");
  world.configureHistoryCache("events",{cachePages:0,cacheCodeUnits:0});
  assert.equal(service.finish({workBudget:1}).result.status,"cache-budget");
  assert.equal(world.historyCacheResidency().events.pages,0);
  assert.equal(world.events(0,1)[0].id,1);
});
test("legacy stage completion cannot be blocked by configured derived capacity",()=>{
  const registry=new ScenarioRegistry();
  registry.register({id:"legacy-cap",version:"1",historicalHooks:[{id:"effect",kind:"logical",facet:"effect",match:{kind:"transition"}}],
    initialize:()=>new MacroWorld({id:"legacy-cap",count:4}),bind:({world,resume})=>{
      const s=new ActivationScheduler({world});s.register({id:"e",execute:()=>world.transition({region:"world",from:"living",to:"changed",count:1,reason:"event"})});if(!resume)s.schedule("e",{key:"e",at:1});return s}});
  const run=HistoricalRun.start({registry,scenario:"legacy-cap",stages:[{id:"first",at:0},{id:"second",at:1,playable:true}]});
  run.advance();run.configureHistoryResidency({maxResidue:0});
  const r=run.advance();
  assert.equal(r.status.complete,true);assert.equal(r.status.playable,true);assert.equal(r.history.blockedReason,"index-capacity");
  assert.equal(run.world.eventCount,1);
});
