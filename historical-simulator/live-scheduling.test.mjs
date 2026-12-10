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

function simultaneous(){
  const world=new MacroWorld({id:"simultaneous",templates:[{id:"human",states:["living","dead"],lifecycle:{
    transitions:[{from:"living",to:"dead",via:"exhaustion"}],
    requirements:[{id:"food",forceId:"viability.energy",metric:"energyBalance",states:["living"],capacity:10,drain:2,onExhaustion:"dead"}]
  }}],populations:[{template:"human",state:"living",count:6}]});
  world.partition("world",[{id:"first",count:2},{id:"second",count:2},{id:"third",count:2}]);
  const scheduler=new ActivationScheduler({world}),observed=[];
  let plans=0;
  scheduler.register({id:"planner",plan:()=>{plans++;return []},saveState:()=>null,loadState:()=>{},execute:()=>{}});
  scheduler.register({id:"observe",execute:({world})=>observed.push(world.summary().counts.dead)});
  scheduler.schedule("observe",{key:"at-deadline",at:5,priority:-999});
  return {world,scheduler,observed,plans:()=>plans};
}

test("simultaneous deadlines resume one leaf at a time before same-tick activation",()=>{
  const a=simultaneous(),b=simultaneous();a.scheduler.advance(7);
  let r=b.scheduler.advanceCooperative(7,{workBudget:2});
  assert.equal(r.lifecyclePending,true);assert.equal(r.lifecycleLeaves,1);assert.equal(r.clockJumps,1);
  assert.equal(r.time,5n);assert.equal(r.settledTime,0n);assert.equal(r.pendingAtCurrent,true);
  assert.equal(r.ready,false);assert.equal(r.nextDue,5n);assert.equal(b.plans(),1);
  r=b.scheduler.advanceCooperative(7,{workBudget:1});
  assert.equal(r.lifecyclePending,true);assert.equal(r.lifecycleLeaves,1);assert.equal(r.clockJumps,0);assert.equal(b.plans(),1);
  r=b.scheduler.advanceCooperative(7,{workBudget:1});
  assert.equal(r.lifecyclePending,false);assert.equal(r.lifecycleLeaves,1);assert.equal(b.plans(),1);
  assert.deepEqual(b.world.events().map(x=>x.region),["first","second","third"]);
  assert.deepEqual(b.observed,[]);
  finish(b.scheduler,7,()=>({workBudget:1}));
  assert.deepEqual(b.observed,[6n]);assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());
  assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
  assert.deepEqual(b.world.lifecycleStats(),a.world.lifecycleStats());
});

test("unsettled lifecycle boundary rejects reads, mutation, checkpoint and legacy advancement",()=>{
  const {world,scheduler}=simultaneous();
  const open=world.ranges();assert.equal(open.next().done,false);
  const pinned=world.checkpointParts();
  scheduler.advanceCooperative(7,{workBudget:2});
  for(const read of [()=>world.summary(),()=>world.events(),()=>world.eventCount,()=>world.revision,
    ()=>world.locate(0),()=>world.changesSince(),()=>world.checkpoint(),()=>world.checkpointParts(),
    ()=>world.ranges().next(),()=>open.next(),()=>world.transition({}),()=>world.defineCondition({}),
    ()=>world.advanceLifecycle(5),()=>scheduler.next(),()=>scheduler.checkpoint(),
    ()=>scheduler.advance(7),()=>scheduler.schedule("observe",{key:"external",at:5}),
    ()=>scheduler.cancel("observe","at-deadline"),()=>scheduler.wake("planner","x")]){
    assert.throws(read,/Unsettled lifecycle boundary/);
  }
  assert.deepEqual(pinned.readJournal("events",0,0),[]);
  const r=scheduler.advanceCooperative(7,{workBudget:0});
  assert.equal(r.lifecyclePending,true);assert.equal(r.admission.admitted,0);assert.equal(r.commits,0);
  assert.throws(()=>world.advanceLifecycleSlice(6),/finish current boundary/);
  finish(scheduler,7,()=>({workBudget:1}));
  assert.equal(world.summary().counts.dead,6n);
});

test("lifecycle slices preserve exact state with increasing host demand",()=>{
  const a=simultaneous(),b=simultaneous(),driver=new LiveSimulationDriver({scheduler:b.scheduler});
  a.scheduler.advance(9);driver.requestThrough(5);
  let r=driver.slice({workBudget:2});assert.equal(r.lifecyclePending,true);
  driver.requestThrough(9);
  for(let i=0;i<50&&!r.complete;i++)r=driver.slice({workBudget:1});
  assert.equal(r.complete,true);assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());
  assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
});

test("direct lifecycle slice rejects bypass and retains exact legacy hierarchy order",()=>{
  const a=simultaneous(),b=simultaneous();
  assert.throws(()=>b.world.advanceLifecycleSlice(6),/bypass deadline/);
  assert.equal(b.world.time,0n);
  a.world.advanceLifecycle(5);
  for(let i=0;i<3;i++){
    const r=b.world.advanceLifecycleSlice(5);
    assert.equal(r.leaves,1);assert.equal(r.commits,1);assert.equal(r.complete,i===2);
  }
  assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());
});

function saturated({size=130,advanceClock=()=>{}}={}){
  const world=new MacroWorld({id:"planner-saturation",count:1});
  const scheduler=new ActivationScheduler({world}),seen=[],planned=[];
  let cursor=0;
  scheduler.register({id:"snapshot",plan:({time})=>{
    planned.push(["snapshot",time]);advanceClock(5);
    return time===0n?Array.from({length:size},(_,i)=>({key:String(i).padStart(4,"0"),at:3,priority:1})):time===3n?[]:[];
  },saveState:()=>null,loadState:()=>{},execute:({activation})=>seen.push(activation.key)});
  scheduler.register({id:"delta",planDelta:({world,time,revisit})=>{
    planned.push(["delta",time]);advanceClock(7);assert.equal(world.summary().total,1n);
    assert.equal(scheduler.pendingExplicit("delta").length,0);
    cursor++;
    return {upsert:time===0n?[{key:"delta",at:2}]:[],remove:time===0n?[]:["delta",...revisit.map(t=>t.key)]};
  },saveState:()=>({cursor}),loadState:s=>{cursor=s.cursor},execute:()=>seen.push("delta")});
  // An explicit task verifies that all planning completes before admission.
  scheduler.register({id:"explicit",execute:()=>seen.push("explicit")});
  scheduler.schedule("explicit",{key:"before",at:1});
  return {world,scheduler,seen,planned};
}

test("planner reconciliation bounds validation and queue application and preserves exact legacy state",()=>{
  const a=saturated(),b=saturated();a.scheduler.advance(5);
  let r,items=0,callbacks=0,pending=0;
  for(let i=0;i<2000;i++){
    r=b.scheduler.advanceCooperative(5,{workBudget:1,reconcileBatch:8});
    assert.equal(r.reconciliationItems<=8,true);assert.equal(r.plannerCallbacks<=1,true);
    items+=r.reconciliationItems;callbacks+=r.plannerCallbacks;
    if(r.plannerPending){pending++;assert.equal(r.ready,false);assert.equal(r.reconciled,false);assert.equal(r.activations,0)}
    if(r.complete)break;
  }
  assert.equal(r.complete,true);assert.equal(pending>20,true);assert.equal(items>260,true);
  assert.equal(callbacks,b.planned.length);assert.deepEqual(b.planned,a.planned);
  assert.deepEqual(b.seen,a.seen);assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());
  assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());assert.deepEqual(b.scheduler.queueStats(),a.scheduler.queueStats());
});

test("planner phase protects world, queue and checkpoint while admitting provider reads",()=>{
  let now=0;const {world,scheduler,planned}=saturated({advanceClock:ms=>now+=ms});
  let r=scheduler.advanceCooperative(5,{workBudget:10,timeBudgetMs:2,clock:()=>now});
  assert.equal(r.plannerPending,true);assert.equal(r.admission.atomicOverruns,1);
  assert.equal(r.plannerCallbacks,1);assert.equal(planned.length,1);assert.equal(world.plannerReconciliationPending,true);
  for(const access of [()=>world.summary(),()=>world.events(),()=>world.checkpoint(),()=>world.transition({}),()=>world.advanceLifecycleSlice(1),
    ()=>scheduler.next(),()=>scheduler.checkpoint(),()=>scheduler.advance(5),()=>scheduler.schedule("explicit",{key:"late",at:1}),
    ()=>scheduler.ruleState("delta"),()=>scheduler.pendingExplicit("delta"),()=>scheduler.cancel("explicit","before")]){
    assert.throws(access,/Unsettled planner reconciliation/);
  }
  r=scheduler.advanceCooperative(5,{workBudget:0});assert.equal(r.plannerPending,true);assert.equal(r.admission.admitted,0);assert.equal(planned.length,1);
  assert.equal(finish(scheduler,5,()=>({workBudget:3,reconcileBatch:64})).complete,true);
  assert.equal(world.plannerReconciliationPending,false);
});

test("failed cooperative planner phase prevents mutation and unsafe retry",()=>{
  const world=new MacroWorld({id:"bad-planner",count:1}),scheduler=new ActivationScheduler({world});
  scheduler.register({id:"bad",plan:()=>{world.transition({region:"world",from:"living",to:"dead",count:1,reason:"illegal planner"});return []},execute:()=>{}});
  assert.throws(()=>scheduler.advanceCooperative(1),/cannot mutate world/);
  assert.equal(world.plannerReconciliationPending,true);
  assert.throws(()=>scheduler.advanceCooperative(1),/Failed planner reconciliation/);
  assert.throws(()=>world.checkpoint(),/Unsettled planner reconciliation/);
});

test("reconciliation batch is validated before provider admission",()=>{
  const {scheduler,plans}=fixture();
  for(const reconcileBatch of [0,-1,1.5,Infinity])assert.throws(()=>scheduler.advanceCooperative(5,{reconcileBatch}),/Invalid reconciliation batch/);
  assert.equal(plans(),0);
});

function dormantRules(){
  const world=new MacroWorld({id:"dormant-rules",count:2}),scheduler=new ActivationScheduler({world}),seen=[],revisits=[];
  let started=false;
  scheduler.register({id:"delta",planDelta:({time,revisit})=>{
    revisits.push([time,revisit.map(t=>t.key)]);
    const shouldPlan=!started||revisit.length>0;started=true;
    return {upsert:shouldPlan?[{key:"wait",at:time}]:[],remove:[]};
  },saveState:()=>({started}),loadState:s=>{started=s.started},execute:({time})=>seen.push(["delta",time])});
  scheduler.register({id:"snapshot",plan:({time})=>[{key:"wait",at:time}],saveState:()=>null,loadState:()=>{},execute:({time})=>seen.push(["snapshot",time])});
  scheduler.register({id:"signal",execute:({activation,wake,world})=>{
    if(activation.key==="wake"){wake("delta","wait");wake("snapshot","wait")}
    else world.transition({region:"world",from:"living",to:"changed",count:1,reason:"effect revision"});
  }});
  scheduler.schedule("signal",{key:"wake",at:1});
  scheduler.schedule("signal",{key:"effect",at:2});
  return {world,scheduler,seen,revisits};
}

test("budget-one reconciliation preserves explicit wake and effect-revision revisit semantics",()=>{
  const a=dormantRules(),b=dormantRules();a.scheduler.advance(3);
  let r,wakeSlices=0;
  for(let i=0;i<2000;i++){
    r=b.scheduler.advanceCooperative(3,{workBudget:1,reconcileBatch:1});
    if(r.reconciliationPhase==="wake")wakeSlices++;
    if(r.complete)break;
  }
  assert.equal(r.complete,true);assert.equal(wakeSlices>0,true);
  assert.deepEqual(b.seen,[["delta",0n],["snapshot",0n],["delta",1n],["snapshot",1n],["delta",2n],["snapshot",2n]]);
  assert.deepEqual(b.seen,a.seen);assert.deepEqual(b.revisits,a.revisits);
  assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());
  assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
  assert.deepEqual(b.scheduler.queueStats(),a.scheduler.queueStats());
});

function targetSensitive(){
  const world=new MacroWorld({id:"target-sensitive",count:3}),scheduler=new ActivationScheduler({world});
  let done=false;
  scheduler.register({id:"boundary",plan:({time})=>time===2n&&!done?[{key:"record",at:time}]:[],
    saveState:()=>({done}),loadState:s=>{done=s.done},
    execute:({world})=>{done=true;world.transition({region:"world",from:"living",to:"changed",count:1,reason:"logical boundary"})}});
  return {world,scheduler};
}
function drainDriver(driver,options={workBudget:1}){
  for(let i=0;i<1000;i++){const r=driver.slice(options);if(r.complete)return r}
  throw Error("Driver did not converge");
}

test("overloaded and fast hosts preserve the same ordered requested logical boundaries",()=>{
  const a=targetSensitive(),b=targetSensitive(),c=targetSensitive();
  a.scheduler.advance(2);a.scheduler.advance(5);
  const fast=new LiveSimulationDriver({scheduler:b.scheduler}),slow=new LiveSimulationDriver({scheduler:c.scheduler});
  fast.requestThrough(2);drainDriver(fast);fast.requestThrough(5);drainDriver(fast);
  slow.requestThrough(2);slow.requestThrough(5);
  assert.deepEqual(slow.demand().pending,[2n,5n]);
  let r=slow.slice({workBudget:0});assert.equal(r.target,5n);assert.equal(r.sliceTarget,2n);assert.equal(r.tickDebt,5n);
  for(let i=0;i<1000;i++){
    r=slow.slice({workBudget:1,reconcileBatch:2});
    if(r.sliceComplete&&r.sliceTarget===2n)break;
  }
  assert.equal(r.ready,true);assert.equal(r.complete,false);assert.equal(r.blockedReason,"target-boundary");
  assert.equal(r.pendingTargets,1);assert.equal(r.settledTickDebt,3n);
  drainDriver(slow);
  for(const x of [b,c]){
    assert.equal(x.world.events()[0].at,2n);
    assert.deepEqual(x.world.checkpoint(),a.world.checkpoint());
    assert.deepEqual(x.scheduler.checkpoint(),a.scheduler.checkpoint());
  }
});

test("target queue backpressure does not silently drop or accept a logical boundary",()=>{
  const {scheduler}=targetSensitive(),driver=new LiveSimulationDriver({scheduler,maxPendingTargets:1});
  assert.throws(()=>new LiveSimulationDriver({scheduler,maxPendingTargets:0}));
  driver.requestThrough(2);driver.requestThrough(2);
  assert.throws(()=>driver.requestThrough(5),/capacity exceeded/);
  assert.deepEqual(driver.demand(),{target:2n,pending:[2n],capacity:1});
  drainDriver(driver);driver.requestThrough(5);drainDriver(driver);
  assert.deepEqual(driver.demand(),{target:5n,pending:[],capacity:1});
});

test("settled checkpoint and separately persisted logical demand restore exact continuation",()=>{
  const a=targetSensitive(),b=targetSensitive();
  a.scheduler.advance(2);a.scheduler.advance(5);
  const driver=new LiveSimulationDriver({scheduler:b.scheduler});driver.requestThrough(2);driver.requestThrough(5);
  let r;
  for(let i=0;i<1000;i++){r=driver.slice({workBudget:1});if(r.sliceComplete)break}
  assert.equal(r.sliceTarget,2n);assert.equal(r.complete,false);
  const demand=driver.demand(),cp=b.scheduler.checkpoint(),world=MacroWorld.fromCheckpoint(b.world.checkpoint()),s=new ActivationScheduler({world});
  let done=false;
  s.register({id:"boundary",plan:({time})=>time===2n&&!done?[{key:"record",at:time}]:[],
    saveState:()=>({done}),loadState:x=>{done=x.done},
    execute:({world})=>{done=true;world.transition({region:"world",from:"living",to:"changed",count:1,reason:"logical boundary"})}});
  s.restoreCheckpoint(cp);
  const restored=new LiveSimulationDriver({scheduler:s,maxPendingTargets:demand.capacity});
  for(const target of demand.pending)restored.requestThrough(target);
  drainDriver(restored);
  assert.deepEqual(world.checkpoint(),a.world.checkpoint());assert.deepEqual(s.checkpoint(),a.scheduler.checkpoint());
});

test("direct cooperative callers cannot silently replace an unfinished logical target",()=>{
  const a=targetSensitive(),b=targetSensitive();
  a.scheduler.advance(2);a.scheduler.advance(5);
  const r=b.scheduler.advanceCooperative(2,{workBudget:0});
  assert.equal(r.complete,false);
  assert.throws(()=>b.scheduler.advanceCooperative(5),/Finish the accepted cooperative target/);
  assert.throws(()=>b.scheduler.advance(5),/Finish the accepted cooperative target/);
  // Switching to legacy at the same accepted target is legal outside a
  // protected phase; it cannot skip the boundary.
  assert.equal(b.scheduler.advance(2).complete,true);
  finish(b.scheduler,5,()=>({workBudget:1}));
  assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());
  assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
});
