import test from "node:test";
import assert from "node:assert/strict";
import { OptionalWorkQueue } from "./optional-work.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ScenarioRegistry, HistoricalRun } from "./scenario.mjs";

function fixture(){
  const world=new MacroWorld({id:"optional",count:4}),scheduler=new ActivationScheduler({world});
  scheduler.register({id:"event",execute:({world,activation})=>world.transition({region:"world",from:"living",to:"changed",count:1,reason:activation.key})});
  for(let i=1;i<=3;i++)scheduler.schedule("event",{key:String(i),at:i});
  scheduler.advance(0);
  return {world,scheduler,queue:new OptionalWorkQueue({scheduler,capacity:4})};
}
test("optional jobs are bounded, resumable and relevance ordered with equal-priority rotation",()=>{
  const {queue}=fixture(),seen=[];
  const submit=(key,priority,n)=>queue.submit({key,priority,step:()=>{seen.push(key);return {done:--n===0,value:key}}});
  assert.equal(submit("low",0,1),true);assert.equal(submit("a",2,2),true);assert.equal(submit("b",2,2),true);assert.equal(submit("extra",-1,1),true);
  assert.equal(submit("rejected",9,1),false);
  assert.equal(queue.service({workBudget:0}).processed,0);assert.deepEqual(seen,[]);
  let r=queue.service({workBudget:2});
  assert.deepEqual(seen,["a","b"]);assert.equal(r.pending,4);assert.equal(r.completed,0);
  assert.equal(queue.reprioritize("low",3),true);
  r=queue.service({workBudget:3});assert.deepEqual(seen,["a","b","low","a","b"]);
  assert.deepEqual(r.results.map(x=>x.key),["low","a","b"]);
  assert.equal(queue.cancel("extra"),true);assert.equal(queue.cancel("extra"),false);
  assert.equal(queue.status().pending,0);assert.equal(queue.status().rejected,1);
});

test("optional revision jobs invalidate without invocation; immutable prefix jobs resume across revisions",()=>{
  const {world,scheduler,queue}=fixture();
  scheduler.advance(1);
  let staleCalls=0,seen=[];
  queue.submit({key:"revision",priority:0,step:()=>{staleCalls++;return {done:false}}});
  queue.submit({key:"prefix",priority:0,basis:{kind:"prefix",throughEvent:1},step:({readEvents,basis,world})=>{
    assert.equal(world,undefined);assert.equal(basis.throughEvent,1);
    seen.push(readEvents(0,100).map(x=>x.id));
    return {done:seen.length===2,value:"prefix"};
  }});
  assert.equal(queue.service({workBudget:2}).processed,2);
  scheduler.advance(2);
  const r=queue.service({workBudget:2});
  assert.deepEqual(r.results.map(x=>[x.key,x.status]),[["revision","invalidated"],["prefix","completed"]]);
  assert.equal(staleCalls,1);assert.equal(world.eventCount,2);assert.deepEqual(seen,[[1],[1]]);
});

test("optional callbacks cannot commit world effects, alter scheduling, or recursively service",()=>{
  const {world,scheduler,queue}=fixture(),before=world.checkpoint(),plan=scheduler.checkpoint();
  queue.submit({key:"world",step:()=>{world.transition({region:"world",from:"living",to:"changed",count:1,reason:"illegal"});return {done:true}}});
  queue.submit({key:"scheduler",step:()=>{scheduler.schedule("event",{key:"illegal",at:0});return {done:true}}});
  queue.submit({key:"advance",step:()=>{scheduler.advanceCooperative(1);return {done:true}}});
  queue.submit({key:"recursive",step:()=>queue.service()});
  const r=queue.service({workBudget:4});
  assert.equal(r.failed,4);assert.equal(r.pending,0);
  assert.equal(r.results.every(x=>x.status==="failed"),true);
  assert.deepEqual(world.checkpoint(),before);assert.deepEqual(scheduler.checkpoint(),plan);
});

test("optional saturation cannot starve mandatory work and failure does not alter continuation",()=>{
  const a=fixture(),b=fixture();
  for(let i=0;i<4;i++)b.queue.submit({key:String(i),basis:{kind:"prefix",throughEvent:0},step:()=>({done:false})});
  a.scheduler.advance(3);
  let r,steps=0;
  for(let i=0;i<1000;i++){
    r=b.scheduler.advanceCooperative(3,{workBudget:1});
    const o=b.queue.service({workBudget:100});
    if(!r.complete){assert.equal(o.processed,0);assert.equal(o.blockedReason!==null,true)}
    steps+=o.processed;if(r.complete)break;
  }
  assert.equal(r.complete,true);assert.equal(steps,64);
  assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());
  assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
});

test("optional time admission reports atomic overrun and preserves remaining work",()=>{
  let now=0;const {queue}=fixture();
  queue.submit({key:"slow",step:()=>{now+=7;return {done:true,value:1}}});
  queue.submit({key:"later",step:()=>({done:true})});
  const r=queue.service({workBudget:10,timeBudgetMs:2,clock:()=>now});
  assert.equal(r.processed,1);assert.equal(r.pending,1);assert.equal(r.admission.atomicOverruns,1);assert.equal(r.admission.maxOverrunMs,5);
  assert.equal(r.blockedReason,"time-budget");
});

test("HistoricalRun slice shares mandatory, archive and optional quotas and restores without jobs",()=>{
  const registry=new ScenarioRegistry();
  registry.register({id:"optional-run",version:"1",initialize:()=>new MacroWorld({id:"optional-run",count:4}),
    bind:({world,resume})=>{const s=new ActivationScheduler({world});s.register({id:"event",execute:({world})=>world.transition({region:"world",from:"living",to:"changed",count:1,reason:"event"})});if(!resume)s.schedule("event",{key:"event",at:1});return s}});
  const run=HistoricalRun.start({registry,scenario:"optional-run",stages:[{id:"stage",at:1}]});
  run.configureOptionalWork({capacity:2});
  let seen=0;
  run.optionalWork.submit({key:"prefix",basis:{kind:"prefix",throughEvent:0},step:()=>{seen++;return {done:seen===2}}});
  let r;
  for(let i=0;i<1000;i++){
    r=run.slice({workBudget:2,historyBudget:4,optionalBudget:4,optionalOrder:"jobs-first"});
    assert.equal(r.admission.admitted<=2,true);
    if(!r.work.complete){assert.equal(r.optional.processed,0);assert.equal(r.history.processed,0)}
    if(r.status.complete&&r.history.indexComplete&&!r.optional.pending)break;
  }
  assert.equal(seen,2);assert.equal(r.history.indexComplete,true);assert.equal(r.optional.completed,1);
  run.optionalWork.submit({key:"not-persistent",step:()=>({done:false})});
  const restored=HistoricalRun.restore({registry,checkpoint:run.checkpoint()});
  assert.equal(restored.optionalWork.status().pending,0);
  assert.deepEqual(restored.checkpoint(),run.checkpoint());
});
