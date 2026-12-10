import test from "node:test";
import assert from "node:assert/strict";
import { ActivationScheduler } from "./activation.mjs";
import { LiveSimulationDriver, WorkAdmission } from "./live-scheduling.mjs";
import { MacroWorld } from "./macro-world.mjs";

function fixture({advanceClock=()=>{}}={}){
  const world=new MacroWorld({id:"live-scheduling",templates:[{id:"human",states:["living","dead"]}],populations:[{template:"human",state:"living",count:5}]});
  const scheduler=new ActivationScheduler({world});
  let plans=0;
  scheduler.register({id:"plan",plan:()=>{plans++;advanceClock(3);return []},saveState:()=>null,loadState:()=>{},execute:()=>{}});
  scheduler.register({id:"action",execute:({world,activation})=>{advanceClock(7);world.transition({region:"world",template:"human",from:"living",to:"dead",count:1,reason:activation.key})}});
  for(const [key,at] of [["first",2],["second",2],["third",5]])scheduler.schedule("action",{key,at});
  return {world,scheduler,plans:()=>plans};
}
function finish(s,target,options){let result;for(let i=0;i<200;i++){result=s.advanceCooperative(target,options(i));if(result.complete)return result}throw Error("No cooperative convergence")}

test("zero admission does not refresh planners, advance time or execute",()=>{
  const {world,scheduler,plans}=fixture();
  const a=scheduler.advanceCooperative(5,{workBudget:0});
  assert.equal(plans(),0);assert.equal(world.time,0n);assert.equal(world.eventCount,0);
  assert.equal(a.ready,false);assert.equal(a.reconciled,false);assert.equal(a.pendingAtCurrent,null);
  assert.equal(a.tickDebt,5n);assert.equal(a.admission.admitted,0);assert.equal(a.blockedReason,"work-budget");
  const b=scheduler.advanceCooperative(5,{workBudget:10,timeBudgetMs:0,clock:()=>0});
  assert.equal(plans(),0);assert.equal(b.admission.admitted,0);assert.equal(b.blockedReason,"time-budget");
});

test("admission charges reconciliation separately and reports an atomic overrun",()=>{
  let now=100;const {world,scheduler,plans}=fixture({advanceClock:ms=>now+=ms});
  const a=scheduler.advanceCooperative(5,{workBudget:10,timeBudgetMs:2,clock:()=>now});
  assert.equal(plans(),1);assert.equal(world.time,0n);assert.equal(a.ready,true);assert.equal(a.settledTime,0n);
  assert.equal(a.admission.admitted,1);assert.equal(a.admission.byKind.reconcile.elapsedMs,3);
  assert.equal(a.admission.atomicOverruns,1);assert.equal(a.admission.maxOverrunMs,1);
  assert.equal(a.blockedReason,"time-budget");
  const b=scheduler.advanceCooperative(5,{workBudget:1});
  assert.equal(world.time,2n);assert.equal(b.ready,false);assert.equal(b.settledTime,0n);assert.equal(b.pendingAtCurrent,null);
  assert.equal(b.admission.byKind.lifecycle.count,1);
  const c=scheduler.advanceCooperative(5,{workBudget:1});
  assert.equal(c.pendingAtCurrent,true);assert.equal(c.nextDue,2n);assert.equal(world.eventCount,0);
  const e=scheduler.advanceCooperative(5,{workBudget:10,timeBudgetMs:2,clock:()=>now});
  assert.equal(world.eventCount,1);assert.equal(e.ready,false);assert.equal(e.admission.byKind.activation.maxAtomicMs,7);
  assert.equal(e.admission.atomicOverruns,1);assert.equal(e.admission.maxOverrunMs,5);
});

test("cooperative quota and elapsed-time jitter preserve exact checkpoint and history",()=>{
  let now=0;
  const a=fixture(),b=fixture(),c=fixture({advanceClock:ms=>now+=ms});
  a.scheduler.advance(8);
  finish(b.scheduler,8,i=>({workBudget:i%4}));
  finish(c.scheduler,8,i=>({workBudget:8,timeBudgetMs:i%5,clock:()=>now}));
  for(const x of [b,c]){
    assert.deepEqual(x.world.checkpoint(),a.world.checkpoint());
    assert.deepEqual(x.scheduler.checkpoint(),a.scheduler.checkpoint());
    assert.deepEqual(x.world.events(),a.world.events());
  }
});

test("driver accumulates requested ticks without dropping work and rejects reversal",()=>{
  const {world,scheduler}=fixture(),driver=new LiveSimulationDriver({scheduler});
  driver.requestThrough(5);let a=driver.slice({workBudget:0});
  assert.equal(a.tickDebt,5n);driver.requestThrough(8);a=driver.slice({workBudget:1});
  assert.equal(a.target,8n);assert.equal(a.tickDebt,8n);assert.throws(()=>driver.requestThrough(7));
  for(let i=0;i<100&&!a.complete;i++)a=driver.slice({workBudget:2});
  assert.equal(a.complete,true);assert.equal(a.settledTime,8n);assert.equal(a.tickDebt,0n);assert.equal(world.eventCount,3);
  const idle=driver.slice({workBudget:0});assert.equal(idle.complete,true);assert.equal(idle.admission.admitted,0);
});

test("external same-tick schedule invalidates previously proven readiness",()=>{
  const {scheduler}=fixture();finish(scheduler,5,()=>({workBudget:2}));
  scheduler.schedule("action",{key:"late-same-tick",at:5});
  const a=scheduler.advanceCooperative(5,{workBudget:0});
  assert.equal(a.ready,false);assert.equal(a.settledTime,null);assert.equal(a.complete,false);
  assert.equal(a.tickDebt,0n);assert.equal(a.pendingAtCurrent,null);
  assert.equal(finish(scheduler,5,()=>({workBudget:1})).ready,true);
});

test("invalid budgets and clocks fail explicitly; reentrant slices are rejected",()=>{
  const {scheduler}=fixture(),driver=new LiveSimulationDriver({scheduler});driver.requestThrough(8);
  assert.throws(()=>driver.slice({workBudget:-1}));assert.throws(()=>driver.slice({timeBudgetMs:1}));
  assert.throws(()=>driver.slice({clock:()=>NaN}));
  let now=3;assert.throws(()=>driver.slice({clock:()=>now--}),/monotonic/);
  assert.throws(()=>driver.slice({clock:()=>driver.slice()}),/Reentrant/);
  assert.equal(driver.slice({workBudget:0}).admission.admitted,0);
  const a=new WorkAdmission({workBudget:1});assert.equal(a.run("test",()=>{}),true);
  assert.equal(a.run("test",()=>{throw Error("unadmitted")}),false);assert.equal(a.report().elapsedMs,null);
});

test("cooperative execution resumes through an unchanged scheduler checkpoint",()=>{
  const a=fixture(),b=fixture();
  a.scheduler.advance(8);
  b.scheduler.advanceCooperative(8,{workBudget:4});
  const world=MacroWorld.fromCheckpoint(b.world.checkpoint());
  const scheduler=new ActivationScheduler({world});
  scheduler.register({id:"plan",plan:()=>[],saveState:()=>null,loadState:()=>{},execute:()=>{}});
  scheduler.register({id:"action",execute:({world,activation})=>world.transition({region:"world",template:"human",from:"living",to:"dead",count:1,reason:activation.key})});
  scheduler.restoreCheckpoint(b.scheduler.checkpoint());
  finish(scheduler,8,()=>({workBudget:1}));
  assert.deepEqual(world.checkpoint(),a.world.checkpoint());
  assert.deepEqual(scheduler.checkpoint(),a.scheduler.checkpoint());
});
