import test from "node:test";
import assert from "node:assert/strict";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";

function fixture({cost=()=>{}}={}){
  const registry=new ScenarioRegistry();
  registry.register({id:"live-history",version:"1",
    historicalSites:[{id:"record",region:"world",medium:"paper",portable:true}],
    historicalHooks:[{id:"record-transition",kind:"record",facet:"effect",site:"record",match:{kind:"transition"}}],
    initialize:()=>new MacroWorld({id:"live-history",count:10}),
    bind:({world,resume})=>{
      const scheduler=new ActivationScheduler({world});
      scheduler.register({id:"planner",plan:()=>{cost(1);return []},execute:()=>{},saveState:()=>null,loadState:()=>{}});
      scheduler.register({id:"change",execute:({world,activation})=>{cost(2);world.transition({region:"world",from:"living",to:"changed",count:1,reason:activation.key})}});
      if(!resume)for(let i=1;i<=6;i++)scheduler.schedule("change",{key:"change-"+i,at:i});
      return scheduler;
    }});
  const start=()=>HistoricalRun.start({registry,scenario:"live-history",stages:[{id:"first",at:3,playable:true},{id:"second",at:6}]});
  return {registry,start};
}
function finish(run,options={workBudget:1}){
  for(let i=0;i<1000;i++){const r=run.advanceCooperative(options);if(r.status.complete)return r}
  throw Error("Historical run did not converge");
}
function catchup(run,options={workBudget:1}){
  for(let i=0;i<1000;i++){const r=run.syncHistoryCooperative(options);if(r.indexComplete)return r}
  throw Error("Historical index did not converge");
}
test("cooperative stages complete without eager archive work and restore exact checkpoints",()=>{
  const {registry,start}=fixture(),a=start(),b=start();
  while(!a.status().complete)a.advance();
  const r=finish(b);
  assert.equal(r.status.playable,true);assert.equal(r.work.ready,true);
  assert.equal(r.history.indexedThrough,0);assert.equal(r.history.target,6);
  assert.equal(r.history.indexComplete,false);
  assert.deepEqual(b.checkpoint(),a.checkpoint());
  const restored=HistoricalRun.restore({registry,checkpoint:b.checkpoint()});
  assert.equal(restored.historyReadiness().indexedThrough,0);
  catchup(restored);assert.deepEqual(restored.history.stats(),a.history.stats());
  assert.deepEqual(restored.history.discover({site:"record"}),a.history.discover({site:"record"}));
});

test("zero budget and unsettled archive probes never refresh planner or read ledger",()=>{
  let cost=0;const {start}=fixture({cost:n=>cost+=n}),r=start();
  assert.equal(r.scheduler.readiness().ready,false);
  assert.equal(r.historyReadiness().ready,false);
  assert.equal(r.queryHistoryReady("occurrences",{}).status,"unsettled");
  assert.equal(r.syncHistoryCooperative({workBudget:0}).processed,0);
  assert.equal(r.slice({workBudget:0,historyBudget:10}).admission.admitted,0);
  assert.equal(cost,0);assert.equal(r.world.time,0n);
  finish(r);const before=cost;
  assert.equal(r.syncHistoryCooperative({workBudget:0}).processed,0);
  assert.equal(r.historyReadiness().indexedThrough,0);assert.equal(cost,before);
});

test("live query prefix is explicit and never reads unindexed occurrences or stale availability",()=>{
  const {start}=fixture(),r=start();finish(r);
  assert.equal(r.queryHistoryReady("occurrences",{limit:10}).status,"index-lag");
  const step=r.syncHistoryCooperative({workBudget:10,historyBudget:2});
  assert.equal(step.processed,2);assert.equal(step.indexedThrough,2);assert.equal(step.remaining,4);
  const q=r.queryHistoryReady("occurrences",{limit:10},{allowPrefix:true});
  assert.equal(q.status,"prefix");assert.equal(q.indexComplete,false);
  assert.equal(q.value.complete,true);assert.equal(q.value.next,2);
  assert.equal(q.value.occurrences.length,2);
  assert.equal(r.queryHistoryReady("occurrence",3,{allowPrefix:true}).status,"index-lag");
  assert.equal(r.queryHistoryReady("available",{site:"record"},{allowPrefix:true}).status,"index-lag");
  assert.equal(r.queryHistoryReady("trace",{site:"record",id:"unknown"},{allowPrefix:true}).status,"index-lag");
  const d=r.queryHistoryReady("discover",{site:"record"},{allowPrefix:true});
  assert.equal(d.status,"prefix");assert.equal(d.value.residue.every(x=>x.eventId<=2),true);
  assert.equal(r.historyReadiness().indexedThrough,2);
  catchup(r);const full=r.queryHistoryReady("available",{site:"record"});
  assert.equal(full.status,"ready");assert.deepEqual(full.value,r.history.available({site:"record"}));
});

test("shared slice admission prioritizes mandatory work and bounds derived rows",()=>{
  const {start}=fixture(),a=start(),b=start();finish(a);
  let r,history=0;
  for(let i=0;i<1000;i++){
    r=b.slice({workBudget:2,reconcileBatch:4,historyBudget:100});
    assert.equal(r.admission.admitted<=2,true);
    if(!r.work.complete)assert.equal(r.history.processed,0);
    history+=r.history.processed;
    if(r.status.complete&&r.history.indexComplete)break;
  }
  assert.equal(r.status.complete,true);assert.equal(r.history.indexComplete,true);
  assert.equal(history,6);assert.deepEqual(b.checkpoint(),a.checkpoint());
});

test("optional archive work cannot bypass accepted mandatory debt at a settled intermediate tick",()=>{
  const {start}=fixture(),r=start();
  let w;
  for(let i=0;i<1000;i++){w=r.advanceCooperative({workBudget:1});if(w.work.ready&&!w.work.complete)break}
  assert.equal(w.work.ready,true);assert.equal(w.work.complete,false);
  const h=r.syncHistoryCooperative({workBudget:10});
  assert.equal(h.blockedReason,"mandatory-debt");assert.equal(h.processed,0);
  finish(r);catchup(r);assert.equal(r.historyReadiness().indexComplete,true);
});

test("history lag and present availability track a newly committed residue mutation",()=>{
  const {start}=fixture(),r=start();finish(r);catchup(r);
  const record=r.history.available({site:"record"}).residue[0];
  r.world.commitResidueChange({id:record.id,expectedRevision:r.world.revision,action:"destroy",reason:"destroy record"});
  assert.equal(r.historyReadiness().ready,false);
  // No further authored stages: settle the current tick, not a new stage.
  const settled=r.advanceCooperative({workBudget:100});
  assert.equal(settled.work.complete,true);assert.equal(settled.history.remaining,1);
  assert.equal(r.queryHistoryReady("available",{site:"record"}).status,"index-lag");
  catchup(r);
  assert.equal(r.queryHistoryReady("available",{site:"record"}).value.residue.some(x=>x.id===record.id),false);
  assert.equal(r.queryHistoryReady("trace",{site:"record",id:record.id}).status,"ready");
});
