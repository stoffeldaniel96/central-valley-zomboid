import test from "node:test";
import assert from "node:assert/strict";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { HistoryPageService } from "./history-page-service.mjs";

function fixture({cachePages=2,opaque=false,failPut=false}={}){
  const world=new MacroWorld({id:"page-service",count:8,historyPageRows:2,historyCachePages:cachePages}),scheduler=new ActivationScheduler({world});
  scheduler.register({id:"event",execute:({world,activation})=>world.transition({region:"world",from:"living",to:"changed",count:1,reason:activation.key})});
  for(let i=1;i<=6;i++)scheduler.schedule("event",{key:String(i),at:i});
  scheduler.advance(6);
  const data=new Map();let gets=0,puts=0;
  const store={put(encoded){puts++;if(failPut)throw Error("publication failed");const ref=opaque?{}:{bytes:encoded.length};data.set(ref,encoded);return ref},
    get(ref){gets++;if(!data.has(ref))throw Error("missing page");return data.get(ref)}};
  return {world,scheduler,store,counts:()=>({gets,puts}),data};
}

test("bounded archive and prefetch preserve exact history and cache residency",()=>{
  const {world,scheduler,store,counts}=fixture(),before=world.checkpoint(),service=new HistoryPageService({scheduler,store,capacity:2});
  assert.equal(service.service({workBudget:0,archivePages:9}).archivedThisSlice,0);
  assert.deepEqual(counts(),{gets:0,puts:0});
  let r=service.service({workBudget:2,archivePages:9});
  assert.equal(r.archivedThisSlice,2);assert.equal(r.admission.admitted,2);
  assert.deepEqual(counts(),{gets:2,puts:2});
  assert.equal(world.historyPageInfo("events",0).kind,"external");
  assert.equal(service.requestPrefetch("events",0),true);assert.equal(service.requestPrefetch("events",0),true);
  assert.equal(service.requestPrefetch("changes",0),true);assert.equal(service.requestPrefetch("events",1),false);
  const beforeReads=counts().gets;
  r=service.service({workBudget:0,prefetchPages:2});assert.equal(r.inspected,0);assert.equal(counts().gets,beforeReads);
  r=service.service({workBudget:2,prefetchPages:2,maxDecodedPages:2});
  assert.equal(r.loaded,2);assert.equal(r.pending,0);assert.equal(counts().gets,beforeReads+2);
  assert.equal(world.historyPageInfo("events",0).cached,true);
  const n=counts().gets;world.events(0,1);assert.equal(counts().gets,n);
  assert.deepEqual(world.checkpoint(),before);
});

test("external byte and residency policies block without consuming request or reading",()=>{
  const {world,scheduler,store,counts}=fixture(),service=new HistoryPageService({scheduler,store});
  service.service({workBudget:2,archivePages:2});
  const bytes=world.historyPageInfo("events",0).externalBytes;
  service.requestPrefetch("events",0);
  let n=counts().gets,r=service.service({workBudget:2,prefetchPages:2,maxReadBytes:bytes-1});
  assert.equal(r.blockedReason,"read-byte-budget");assert.equal(r.pending,1);assert.equal(counts().gets,n);
  r=service.service({workBudget:2,prefetchPages:2,maxDecodedPages:0});
  assert.equal(r.blockedReason,"decoded-page-budget");assert.equal(r.pending,1);assert.equal(counts().gets,n);
  r=service.service({workBudget:2,prefetchPages:2,maxReadBytes:bytes,maxDecodedPages:1});
  assert.equal(r.externalReadBytes,bytes);assert.equal(r.pending,0);assert.equal(counts().gets,n+1);
});

test("opaque external references refuse finite byte policy; disabled caches do not read",()=>{
  const a=fixture({opaque:true}),q=new HistoryPageService({scheduler:a.scheduler,store:a.store});
  q.service({workBudget:1,archivePages:1});q.requestPrefetch("events",0);
  let r=q.service({workBudget:1,prefetchPages:1,maxReadBytes:100000});
  assert.equal(r.blockedReason,"read-byte-budget");assert.equal(r.pending,1);
  r=q.service({workBudget:1,prefetchPages:1});assert.equal(r.unknownExternalReads,1);assert.equal(r.pending,0);
  const b=fixture({cachePages:0}),p=new HistoryPageService({scheduler:b.scheduler,store:b.store});
  p.service({workBudget:1,archivePages:1});p.requestPrefetch("events",0);const n=b.counts().gets;
  r=p.service({workBudget:1,prefetchPages:1,maxReadBytes:0,maxDecodedPages:0});
  assert.equal(r.results[0].status,"cache-disabled");assert.equal(b.counts().gets,n);
});

test("publication and prefetch failure are explicit and do not discard authority",()=>{
  const a=fixture({failPut:true}),q=new HistoryPageService({scheduler:a.scheduler,store:a.store}),before=a.world.checkpoint();
  let r=q.service({workBudget:10,archivePages:10});
  assert.equal(r.blockedReason,"archive-failed");assert.equal(r.archivedThisSlice,0);assert.equal(a.world.historyPageInfo("events",0).kind,"expanded");
  assert.deepEqual(a.world.checkpoint(),before);
  const b=fixture(),p=new HistoryPageService({scheduler:b.scheduler,store:b.store});
  p.service({workBudget:1,archivePages:1});b.data.clear();p.requestPrefetch("events",0);
  r=p.service({workBudget:1,prefetchPages:1});
  assert.equal(r.results[0].status,"prefetch-failed");assert.equal(b.world.eventCount,6);
  assert.throws(()=>b.world.events(0,1),/missing page/);
});

test("maintenance cannot bypass mandatory debt and prefetch selection consumes admission",()=>{
  const {world,scheduler,store,counts}=fixture(),service=new HistoryPageService({scheduler,store});
  scheduler.advanceCooperative(10,{workBudget:0});
  service.requestPrefetch("events",0);
  let r=service.service({workBudget:8,archivePages:3,prefetchPages:3});
  assert.equal(r.blockedReason,"mandatory-debt");assert.equal(r.admission.admitted,0);assert.deepEqual(counts(),{gets:0,puts:0});
  scheduler.advanceCooperative(10,{workBudget:100});
  r=service.service({workBudget:1,archivePages:3,prefetchPages:3});
  assert.equal(r.archivedThisSlice,1);assert.equal(r.inspected,0);assert.equal(r.pending,1);
  assert.equal(world.time,10n);
});

test("operator profiling is nested telemetry and does not change authoritative outcomes",()=>{
  function start(){
    const world=new MacroWorld({id:"profile",count:2}),scheduler=new ActivationScheduler({world});let time=0;
    scheduler.register({id:"p",plan:()=>{time+=3;return []},execute:()=>{},saveState:()=>null,loadState:()=>{}});
    scheduler.register({id:"a",execute:()=>{time+=7;world.transition({region:"world",from:"living",to:"changed",count:1,reason:"profile"})}});
    scheduler.schedule("a",{key:"a",at:1});return {world,scheduler,clock:()=>time};
  }
  const a=start(),b=start();a.scheduler.advance(2);
  const r=b.scheduler.advanceCooperative(2,{workBudget:100,clock:b.clock,profileOperators:true});
  assert.equal(r.complete,true);assert.equal(r.admission.operators["planner:p"].maxAtomicMs,3);
  assert.equal(r.admission.operators["activation:a"].maxAtomicMs,7);
  assert.equal(r.admission.operators["planner:p"].count,r.plannerCallbacks);
  assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
});
