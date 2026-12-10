import test from "node:test";
import assert from "node:assert/strict";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { LiveSimulationDriver } from "./live-scheduling.mjs";

test("256 simultaneous lifecycle leaves settle before same-tick activation under sustained debt",()=>{
  function fixture(){
    const world=new MacroWorld({id:"deadline-saturation",templates:[{id:"human",states:["living","dead"],lifecycle:{
      transitions:[{from:"living",to:"dead",via:"exhaustion"}],
      requirements:[{id:"food",forceId:"viability.energy",metric:"energyBalance",states:["living"],capacity:2,drain:1,onExhaustion:"dead"}]
    }}],populations:[{template:"human",state:"living",count:256000}]});
    world.partition("world",Array.from({length:256},(_,i)=>({id:"r"+i,count:1000})));
    const scheduler=new ActivationScheduler({world}),observed=[];
    scheduler.register({id:"observe",execute:({world})=>observed.push(world.summary().counts.dead)});
    scheduler.schedule("observe",{key:"deadline",at:2,priority:-999});
    return {world,scheduler,observed};
  }
  const a=fixture(),b=fixture(),driver=new LiveSimulationDriver({scheduler:b.scheduler,maxPendingTargets:2});
  a.scheduler.advance(2);a.scheduler.advance(4);
  driver.requestThrough(2);driver.requestThrough(4);
  assert.throws(()=>driver.requestThrough(6),/capacity exceeded/);
  let r,leaves=0,protectedSlices=0,zeroCalls=0;
  for(let i=0;i<10000;i++){
    const budget=i%5===0?0:1+i%3;
    r=driver.slice({workBudget:budget,reconcileBatch:1+i%5});
    leaves+=r.lifecycleLeaves;
    if(!budget){zeroCalls++;assert.equal(r.admission.admitted,0)}
    if(r.lifecyclePending){
      protectedSlices++;assert.equal(r.ready,false);assert.deepEqual(b.observed,[]);
      assert.throws(()=>b.world.checkpoint(),/Unsettled lifecycle boundary/);
    }
    if(r.complete)break;
  }
  assert.equal(r.complete,true);assert.equal(r.tickDebt,0n);assert.equal(leaves,256);
  assert.ok(protectedSlices>100);assert.ok(zeroCalls>0);assert.deepEqual(b.observed,[256000n]);
  assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());
  assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
});
