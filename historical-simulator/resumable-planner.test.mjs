import test from "node:test";
import assert from "node:assert/strict";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { InteractionRegistry, InteractionEngine } from "./interactions.mjs";

function setup(size=80){
  const template={id:"human",tags:["host"],states:["susceptible","infected"],lifecycle:{transitions:[{from:"susceptible",to:"infected",via:"interaction"}]}};
  const world=new MacroWorld({id:"resumable-interactions",templates:[template],populations:[{template:"human",state:"infected",count:1},{template:"human",state:"susceptible",count:size*2-1}]});
  world.partition("world",Array.from({length:size},(_,i)=>({id:"r"+i,populations:i===0?[{template:"human",state:"infected",count:1},{template:"human",state:"susceptible",count:1}]:[{template:"human",state:"susceptible",count:2}]})));
  const registry=new InteractionRegistry();
  registry.register({id:"contact",roles:[{id:"source",selector:{all:["host"],states:["infected"]}},{id:"target",selector:{all:["host"],states:["susceptible"]},to:"infected"}],maxBatches:100,period:1});
  const scheduler=new ActivationScheduler({world}),engine=new InteractionEngine({world,registry});
  let previews=0;const preview=engine.preview.bind(engine);engine.preview=(...args)=>{previews++;return preview(...args)};
  engine.install(scheduler);
  scheduler.register({id:"move",execute:()=>world.transfer({from:"r0",to:"r1",template:"human",state:"infected",count:1,reason:"movement"})});
  scheduler.schedule("move",{key:"move",at:2,priority:-10});
  return {world,scheduler,previews:()=>previews};
}
test("interaction topology and dirty preview scans resume with bounded candidate steps",()=>{
  const a=setup(),b=setup();a.scheduler.advance(5);
  let r,steps=0,callbacks=0,slices=0,last=0;
  do{
    r=b.scheduler.advanceCooperative(5,{workBudget:1,planBatch:3,reconcileBatch:64});
    assert.equal(r.plannerSteps<=1,true);
    // Interaction activation itself previews once; planning steps never
    // invoke more than the configured candidate batch.
    assert.equal(b.previews()-last<=3,true);last=b.previews();
    if(r.plannerPending){assert.throws(()=>b.world.summary(),/Unsettled planner reconciliation/);assert.equal(r.activations,0)}
    steps+=r.plannerSteps;callbacks+=r.plannerCallbacks;assert.equal(++slices<10000,true);
  }while(!r.complete);
  assert.equal(steps>callbacks,true);
  assert.equal(b.previews(),a.previews());
  assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());
  assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
  assert.deepEqual(b.scheduler.queueStats(),a.scheduler.queueStats());
});
test("resumable provider publishes only its final delta and preserves registration order",()=>{
  function make(){
    const world=new MacroWorld({id:"step-plan",count:2}),scheduler=new ActivationScheduler({world}),seen=[];
    let done=false;
    scheduler.register({id:"first",planDeltaSteps:function*({time,revisit}){
      seen.push("begin");yield {upsert:[{key:"ignored",at:time}]};
      seen.push("end");return {upsert:done?[]:[{key:"actual",at:time}],remove:done?revisit.map(t=>t.key):[]};
    },saveState:()=>({done}),loadState:x=>{done=x.done},execute:()=>{seen.push("execute");done=true}});
    scheduler.register({id:"second",plan:()=>{seen.push("second");return []},saveState:()=>null,loadState:()=>{},execute:()=>{}});
    return {world,scheduler,seen};
  }
  const a=make(),b=make();a.scheduler.advance(1);
  let r;for(let i=0;i<1000;i++){r=b.scheduler.advanceCooperative(1,{workBudget:1,reconcileBatch:1});if(r.complete)break}
  assert.equal(r.complete,true);assert.deepEqual(b.seen,a.seen);
  assert.equal(b.seen.filter(x=>x==="execute").length,1);
  assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
});
test("resumable planner failures leave a protected failed phase",()=>{
  const world=new MacroWorld({id:"failed-step-plan",count:2}),s=new ActivationScheduler({world});
  s.register({id:"bad",planDeltaSteps:function*(){yield;world.transition({region:"world",from:"living",to:"changed",count:1,reason:"illegal"});return {}},execute:()=>{}});
  assert.equal(s.advanceCooperative(1,{workBudget:1}).plannerPending,true);
  assert.throws(()=>s.advanceCooperative(1,{workBudget:10}),/cannot mutate world/);
  assert.throws(()=>s.advanceCooperative(1),/Failed planner reconciliation/);
  assert.throws(()=>world.checkpoint(),/Unsettled planner reconciliation/);
});
test("planner step configuration rejects ambiguous or asynchronous continuations",()=>{
  const world=new MacroWorld({id:"invalid-step-plan",count:2}),s=new ActivationScheduler({world});
  assert.throws(()=>s.register({id:"both",planDelta:()=>({}),planDeltaSteps:function*(){return {}},execute:()=>{}}));
  s.register({id:"async",planDeltaSteps:async function*(){return {}},execute:()=>{}});
  assert.throws(()=>s.advanceCooperative(1,{planBatch:0}),/Invalid planner batch/);
  assert.throws(()=>s.advanceCooperative(1),/must be synchronous/);
});
