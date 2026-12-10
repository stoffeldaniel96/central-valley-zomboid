import test from "node:test";
import assert from "node:assert/strict";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { HistoricalArchive } from "./history.mjs";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";
function fixture(){
  const world=new MacroWorld({id:"residency",count:8}),scheduler=new ActivationScheduler({world});
  world.partition("world",[{id:"a",count:4},{id:"b",count:4}]);
  const sites=[{id:"a-record",region:"a",medium:"paper",portable:true},{id:"b-record",region:"b",medium:"paper",portable:true}];
  const hooks=[{id:"a",kind:"record",facet:"effect",site:"a-record",match:{kind:"transition"}},{id:"b",kind:"record",facet:"effect",site:"b-record",match:{kind:"transition"}},{id:"global",kind:"logical",facet:"effect",match:{kind:"transition"}}];
  world.bindHistoryContract({sites,hooks});
  scheduler.register({id:"event",execute:({world,activation})=>world.transition({region:activation.payload,from:"living",to:"changed",count:1,reason:activation.key})});
  for(let i=1;i<=6;i++)scheduler.schedule("event",{key:String(i),at:i,payload:i%2?"a":"b"});
  scheduler.advance(6);
  const archive=(maxResidue=Infinity)=>new HistoricalArchive({world,...world.historyContract(),maxResidue,isReady:()=>scheduler.readiness().ready,isOptionalReady:()=>{const r=scheduler.readiness();return r.ready&&r.acceptedTarget===null}});
  return {world,scheduler,archive};
}
function drain(scan,{workBudget=1,maxResults=1}={}){
  const rows=[];let r;
  for(let i=0;i<1000;i++){r=scan.step({workBudget,maxResults});rows.push(...r.residue);if(r.complete)return rows}
  throw Error("Scan did not converge");
}
test("derived residue cap is atomic per event, reports lag and cannot corrupt sequence",()=>{
  const {world,archive}=fixture(),full=archive(),bounded=archive(3);
  full.sync();
  const r=bounded.syncReadyPage({budget:100});
  assert.equal(r.blockedReason,"index-capacity");assert.equal(r.processed,1);
  assert.equal(bounded.residency().residue,2);assert.equal(bounded.residency().capacityBlocked,true);
  assert.equal(bounded.queryReady("available",{site:"a-record"}).status,"index-lag");
  assert.throws(()=>bounded.discover({site:"a-record"}),/capacity exceeded/);
  assert.deepEqual(bounded.queryReady("discover",{site:"a-record"},{allowPrefix:true}).value.residue,full.discover({site:"a-record",limit:1}).residue);
  bounded.configureResidency({maxResidue:100});bounded.sync();
  assert.deepEqual(bounded.stats(),full.stats());assert.deepEqual(bounded.discover({site:"a-record"}),full.discover({site:"a-record"}));
  bounded.configureResidency({maxResidue:0,release:true});
  assert.equal(bounded.cursor,0);assert.equal(bounded.residency().residue,0);
  assert.equal(world.eventCount,6);assert.equal(bounded.queryReady("occurrences",{after:1},{allowPrefix:true}).status,"index-lag");
});
test("bounded immutable discovery scan reproduces global sequence and survives archive release and later revisions",()=>{
  const {world,scheduler,archive}=fixture(),full=archive(),bounded=archive(0);full.sync();
  const expected=full.discover({region:"a",after:1}).residue;
  const scan=bounded.beginScan({region:"a",after:1});
  assert.equal(scan.step({workBudget:0}).processed,0);
  const first=scan.step({workBudget:1,maxResults:1});
  bounded.configureResidency({release:true});
  scheduler.advance(7);
  const rows=[...first.residue,...drain(scan)];
  assert.deepEqual(rows,expected);assert.equal(bounded.residency().residue,0);assert.equal(world.eventCount,6);
});
test("availability scan matches full current-site index including moved and destroyed records",()=>{
  const {world,scheduler,archive}=fixture(),full=archive();
  const records=full.available({site:"a-record"}).residue;
  world.commitResidueChange({id:records[0].id,expectedRevision:world.revision,action:"move",toSite:"b-record",reason:"moved"});
  world.commitResidueChange({id:records[1].id,expectedRevision:world.revision,action:"destroy",reason:"destroyed"});
  scheduler.advance(6);
  const bounded=archive(0),scan=bounded.beginScan({mode:"available",site:"b-record"});
  assert.deepEqual(drain(scan),full.available({site:"b-record"}).residue);
  assert.equal(bounded.residency().residue,0);
});
test("availability scan invalidates on revision change and discovery waits for mandatory debt",()=>{
  const {scheduler,archive}=fixture(),bounded=archive(0);
  const a=bounded.beginScan({mode:"available",site:"a-record"}),b=bounded.beginScan({site:"a-record"});
  scheduler.advanceCooperative(7,{workBudget:0});
  assert.equal(b.step({workBudget:5}).blockedReason,"mandatory-debt");
  scheduler.advanceCooperative(7,{workBudget:100});
  assert.equal(a.step({workBudget:5}).blockedReason,"invalidated");assert.equal(a.status().invalidated,true);
  assert.equal(drain(b).length,3);
});
test("historical run reports derived cap without blocking authoritative progression",()=>{
  const registry=new ScenarioRegistry();
  registry.register({id:"capped",version:"1",historicalHooks:[{id:"effect",kind:"logical",facet:"effect",match:{kind:"transition"}}],
    initialize:()=>new MacroWorld({id:"capped",count:4}),bind:({world,resume})=>{
      const s=new ActivationScheduler({world});s.register({id:"event",execute:()=>world.transition({region:"world",from:"living",to:"changed",count:1,reason:"event"})});if(!resume)s.schedule("event",{key:"event",at:1});return s}});
  const r=HistoricalRun.start({registry,scenario:"capped",stages:[{id:"first",at:0},{id:"second",at:1}]});
  r.advanceCooperative({workBudget:100});
  r.configureHistoryResidency({maxResidue:0});
  const result=r.slice({workBudget:100,historyBudget:100});
  assert.equal(result.status.complete,true);assert.equal(result.history.blockedReason,"index-capacity");
  assert.equal(r.world.eventCount,1);assert.equal(r.historyResidency().residue,0);
  assert.equal(drain(r.beginHistoryScan({region:"world"})).length,1);
});
