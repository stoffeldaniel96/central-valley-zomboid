import test from "node:test";
import assert from "node:assert/strict";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { captureCheckpointParts } from "./checkpoint.mjs";
import { CheckpointPublicationService } from "./checkpoint-publication-service.mjs";

function fixture(){
  const world=new MacroWorld({id:"publication-service",count:5,historyPageRows:2}),scheduler=new ActivationScheduler({world});
  scheduler.register({id:"event",execute:({world,activation})=>world.transition({region:"world",from:"living",to:"changed",count:1,reason:activation.key})});
  for(let i=1;i<=3;i++)scheduler.schedule("event",{key:String(i),at:i});
  const capture=()=>captureCheckpointParts({world,scheduler,scenario:"publication-service"});
  return {world,scheduler,capture};
}
test("checkpoint capture is separately admitted and cannot bypass mandatory debt",()=>{
  const {scheduler,capture}=fixture();let calls=0;
  const service=new CheckpointPublicationService({scheduler,captureParts:()=>{calls++;return capture()},publishParts:async()=>{}});
  service.request({key:"save",expectedGeneration:0});
  let r=service.capture({workBudget:10});
  assert.equal(r.blockedReason,"unsettled");assert.equal(calls,0);
  scheduler.advance(0);scheduler.advanceCooperative(3,{workBudget:0});
  r=service.capture({workBudget:10});assert.equal(r.blockedReason,"mandatory-debt");assert.equal(calls,0);
  scheduler.advanceCooperative(3,{workBudget:100});
  r=service.capture({workBudget:0});assert.equal(r.capturedThisSlice,false);assert.equal(calls,0);
  r=service.capture({workBudget:1});assert.equal(r.capturedThisSlice,true);assert.equal(calls,1);
  assert.equal(r.active.time,3n);assert.equal(r.admission.byKind["checkpoint-capture"].count,1);
});

test("one retained pinned capture survives later simulation and an asynchronous host publication",async()=>{
  const {world,scheduler,capture}=fixture();
  let resolve,read;
  const barrier=new Promise(r=>resolve=r);
  const service=new CheckpointPublicationService({scheduler,capacity:2,captureParts:capture,publishParts:async(parts,options)=>{
    await barrier;
    read={state:parts.state,events:parts.readJournal("events",0,parts.counts.events),options};
    return {generation:options.expectedGeneration+1};
  }});
  scheduler.advance(1);
  assert.equal(service.request({key:"first",expectedGeneration:0}),true);
  assert.equal(service.request({key:"second",expectedGeneration:1}),true);
  assert.equal(service.request({key:"rejected",expectedGeneration:2}),false);
  assert.equal(service.capture({workBudget:1}).capturedThisSlice,true);
  const publication=service.publish();
  assert.equal(service.status().active.state,"publishing");
  assert.equal((await service.publish()).status,"publishing");
  assert.throws(()=>service.discardCapture(),/in-flight/);
  scheduler.advance(3);
  assert.equal(service.capture({workBudget:10}).blockedReason,"capture-retained");
  resolve();const result=await publication;
  assert.equal(result.status,"published");assert.equal(result.result.generation,1);
  assert.equal(read.state.world.time,1n);assert.equal(read.events.length,1);assert.equal(world.eventCount,3);
  assert.equal(service.status().retainedCapture,false);
  assert.equal(service.capture({workBudget:1}).active.time,3n);
  assert.equal((await service.publish()).result.generation,2);
});

test("publication failure retains the identical capture and demands explicit retry",async()=>{
  const {scheduler,capture}=fixture();scheduler.advance(1);
  let attempts=0,first;
  const service=new CheckpointPublicationService({scheduler,captureParts:capture,publishParts:async(parts,opts)=>{
    attempts++;if(attempts===1){first=parts;throw Error("disk failure")}
    assert.equal(parts,first);assert.equal(opts.expectedGeneration,7);return {generation:8};
  }});
  service.request({key:"save",expectedGeneration:7});service.capture({workBudget:1});
  assert.equal((await service.publish()).status,"failed");assert.equal(service.status().active.state,"failed");
  scheduler.advance(3);
  assert.equal((await service.publish()).status,"retry-required");assert.equal(attempts,1);
  assert.equal((await service.publish({retry:true})).status,"published");assert.equal(attempts,2);
  assert.equal(service.status().publicationFailures,1);assert.equal(first.state.world.time,1n);
});

test("capture failure retains request; cancellation and discard release capacity without silent recapture",()=>{
  const {scheduler,capture}=fixture();scheduler.advance(1);
  let fail=true;
  const service=new CheckpointPublicationService({scheduler,capacity:1,captureParts:()=>{if(fail)throw Error("capture unavailable");return capture()},publishParts:async()=>{}});
  service.request({key:"save",expectedGeneration:0});
  let r=service.capture({workBudget:1});assert.equal(r.blockedReason,"capture-failed");assert.equal(r.pending,1);assert.equal(r.active,null);
  assert.equal(service.request({key:"other",expectedGeneration:0}),false);
  assert.equal(service.cancel("save"),true);
  service.request({key:"other",expectedGeneration:0});fail=false;
  r=service.capture({workBudget:1});assert.equal(r.capturedThisSlice,true);
  assert.equal(service.discardCapture(),true);assert.equal(service.status().pending,0);assert.equal(service.status().retainedCapture,false);
});

test("checkpoint capture telemetry reports an atomic overrun without starting publication",()=>{
  const {scheduler,capture}=fixture();scheduler.advance(1);let now=0,publishes=0;
  const service=new CheckpointPublicationService({scheduler,captureParts:()=>{now+=8;return capture()},publishParts:async()=>{publishes++}});
  service.request({key:"save",expectedGeneration:0});
  const r=service.capture({workBudget:10,timeBudgetMs:2,clock:()=>now});
  assert.equal(r.capturedThisSlice,true);assert.equal(r.admission.atomicOverruns,1);assert.equal(r.admission.maxOverrunMs,6);
  assert.equal(publishes,0);
});
