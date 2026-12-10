import test from "node:test";
import assert from "node:assert/strict";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { AsyncHistoryPageService } from "./async-history-page-service.mjs";

function fixture(){
  const world=new MacroWorld({id:"async-page",count:8,historyPageRows:2,historyCachePages:1}),scheduler=new ActivationScheduler({world});
  scheduler.register({id:"event",execute:({world,activation})=>world.transition({region:"world",from:"living",to:"changed",count:1,reason:activation.key})});
  for(let i=1;i<=6;i++)scheduler.schedule("event",{key:String(i),at:i});
  scheduler.advance(2);
  const data=new Map();let reads=0,writes=0,asyncReads=0,asyncWrites=0,fail=false;
  const store={put(encoded){writes++;const ref={bytes:encoded.length};data.set(ref,encoded);return ref},
    get(ref){reads++;if(!data.has(ref))throw Error("missing page");return data.get(ref)},
    async putAsync(encoded){asyncWrites++;if(fail)throw Error("write failed");const ref={bytes:encoded.length};data.set(ref,encoded);return ref},
    async getAsync(ref){asyncReads++;if(!data.has(ref))throw Error("missing page");return data.get(ref)}};
  return {world,scheduler,store,counts:()=>({reads,writes,asyncReads,asyncWrites}),fail:v=>{fail=v}};
}
test("page capture and verified install are separate admissions around asynchronous publication",async()=>{
  const {world,scheduler,store,counts}=fixture(),q=new AsyncHistoryPageService({scheduler,store}),before=world.checkpoint();
  assert.equal(q.prepare({workBudget:0}).preparedThisSlice,false);
  assert.equal(q.prepare({workBudget:1}).preparedThisSlice,true);
  assert.deepEqual(counts(),{reads:0,writes:0,asyncReads:0,asyncWrites:0});
  const p=q.transfer();assert.equal(q.status().active.state,"transferring");
  assert.throws(()=>q.discard(),/in-flight/);
  scheduler.advance(4);
  assert.equal((await p).status,"verified");
  assert.equal(world.historyPageInfo("events",0).kind,"expanded");
  assert.equal(q.finish({workBudget:0}).result,null);
  assert.equal(q.finish({workBudget:1}).result.status,"archived");
  assert.equal(world.historyPageInfo("events",0).kind,"external");
  assert.deepEqual(world.events(0,2),before.events);
  assert.equal(world.eventCount,4);
  assert.equal(counts().writes,0);assert.equal(counts().asyncWrites,1);
});
test("failed publication retains resident page and explicit retry uses same capture",async()=>{
  const {world,scheduler,store,fail,counts}=fixture(),q=new AsyncHistoryPageService({scheduler,store}),before=world.checkpoint();
  q.prepare({workBudget:1});fail(true);
  assert.equal((await q.transfer()).status,"failed");
  assert.equal(world.historyPageInfo("events",0).kind,"expanded");
  assert.deepEqual(world.checkpoint(),before);
  assert.equal((await q.transfer()).status,"retry-required");
  fail(false);assert.equal((await q.transfer({retry:true})).status,"verified");
  scheduler.advanceCooperative(4,{workBudget:0});
  assert.equal(q.finish({workBudget:1}).blockedReason,"mandatory-debt");
  scheduler.advanceCooperative(4,{workBudget:100});
  assert.equal(q.finish({workBudget:1}).result.status,"archived");
  assert.equal(counts().asyncWrites,2);
});
test("competing synchronous publication cannot install stale transfer",async()=>{
  const {world,store,scheduler}=fixture(),q=new AsyncHistoryPageService({scheduler,store});
  q.prepare({workBudget:1});await q.transfer();
  world.archiveHistory({store,budget:1});
  assert.equal(q.finish({workBudget:1}).result.status,"stale");
  assert.equal(world.historyStorageStats().events.externalPages,1);
});
test("async prefetch installs verified bytes without another synchronous read",async()=>{
  const {world,store,scheduler,counts}=fixture(),q=new AsyncHistoryPageService({scheduler,store});
  q.prepare({workBudget:1});await q.transfer();q.finish({workBudget:1});
  const n=counts().reads;
  const limited=new AsyncHistoryPageService({scheduler,maxReadBytes:0});
  assert.equal(limited.prepare({kind:"prefetch",index:0,workBudget:1}).blockedReason,"read-byte-budget");
  assert.equal(q.prepare({kind:"prefetch",index:0,workBudget:1}).preparedThisSlice,true);
  await q.transfer();assert.equal(q.finish({workBudget:1}).result.status,"loaded");
  assert.equal(world.events(0,1)[0].id,1);assert.equal(counts().reads,n);
  assert.equal(world.historyPrefetchStats().events.prefetches,1);
});
test("captured encoded size refusal is explicit and leaves resident authority intact",()=>{
  const {world,store,scheduler,counts}=fixture(),q=new AsyncHistoryPageService({scheduler,store,maxCodeUnits:1});
  assert.equal(q.prepare({workBudget:1}).blockedReason,"capture-size-budget");
  assert.equal(world.historyPageInfo("events",0).kind,"expanded");
  assert.equal(q.status().active,null);assert.equal(counts().asyncWrites,0);
});
