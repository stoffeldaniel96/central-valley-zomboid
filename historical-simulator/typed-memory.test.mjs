import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {TypedMemory,installTypedMemory} from "./typed-memory.mjs";
const U=1000000n,binding="test.stock-memory",fields={site:"id",stock:"quantity",reporter:"nullable-actor",observer:"nullable-actor"};
const bindings=[{id:binding,version:1,configuration:{version:1},fields,forget:{observer:600000n,reporter:400000n},read(w,{actor,event}){if(event.activityId!=="test.stock-report"||!event.assessment)throw Error("Not an accepted stock report");return event.evidence.report}}];
const fixture=({world=new MacroWorld({id:"typed-memory-test",count:4n,initialState:"susceptible"}),...policy}={})=>({world,memory:new TypedMemory({world,bindings,...policy})});
const cur=f=>({expectedRevision:f.world.revision});
const sync=f=>{while(!f.memory.sync({budget:1}).complete){}};
function report(f,{actor=0n,site="market",stock=10n,reporter=1n,observer=2n,confidence=800000n}={}){
 return f.world.recordAssessment({...cur(f),region:"world",activityId:"test.stock-report",template:"human",state:"susceptible",ranges:[{start:actor,end:actor+1n}],reason:"Test received stock report",evidence:{report:{content:{site,stock,reporter,observer},confidence}}});
}
function encode(f,e,{actor=0n,strength=U}={}){sync(f);return f.memory.encode({actor,binding,sourceEvent:e.id,strength,...cur(f)})}
function inspect(f,cue={site:"market"},actor=0n){sync(f);return f.memory.inspect({actor,binding,cue,...cur(f)})}
function recall(f,cue={site:"market"},actor=0n){sync(f);return f.memory.recall({actor,binding,cue,...cur(f)})}
test("typed encoding only admits owned contemporaneous validated sources and never silently encodes",()=>{
 const f=fixture(),a=report(f),b=report(f,{actor:3n});
 assert.equal(inspect(f).status,"no-match");const before=f.world.checkpoint();assert.throws(()=>encode(f,b),/actor-owned/);assert.deepEqual(f.world.checkpoint(),before);
 const e=encode(f,a);assert.deepEqual(e.causes,[a.id]);assert.equal(inspect(f,undefined,3n).status,"no-match");assert.throws(()=>encode(f,a),/already encoded/);
 f.world.advanceLifecycle(1n);assert.throws(()=>encode(f,b,{actor:3n}),/contemporaneous/);
 const invalid=report(f,{stock:-1n});assert.throws(()=>encode(f,invalid),/memory content/);
});
test("source retention is independent of content and confidence; actor view never exposes forgotten or administrative fields",()=>{
 const f=fixture({halfLife:10n}),a=report(f),e=encode(f,a);
 f.world.advanceLifecycle(10n);const r=recall(f),v=f.memory.readRecall(0n,r.id);
 assert.deepEqual(v,{binding,content:{site:"market",stock:10n,reporter:1n,observer:null},confidence:400000n,strength:500000n});
 assert.equal(inspect(f,{observer:2n}).status,"no-match");
 assert.equal(f.memory.projectRecall(0n,r.id).sourceEvent,a.id);assert.deepEqual(r.causes,[e.id]);
 assert.throws(()=>f.memory.readRecall(3n,r.id),/actor-owned/);
 f.world.advanceLifecycle(20n);const second=recall(f);assert.equal(f.memory.readRecall(0n,second.id).content.reporter,null);
 assert.equal(f.world.events(e.id-1,1)[0].evidence.typedMemory.content.observer,2n);
});
test("withheld identity cannot be inferred or restored by recall",()=>{
 const f=fixture(),e=encode(f,report(f,{observer:null})),r=recall(f);
 assert.equal(f.memory.readRecall(0n,r.id).content.observer,null);assert.equal(inspect(f,{observer:2n}).status,"no-match");assert.deepEqual(r.causes,[e.id]);
});
test("competing claims can prevent retrieval; all considered sources remain causal",()=>{
 const f=fixture(),a=encode(f,report(f)),b=encode(f,report(f,{stock:20n}));
 const failed=recall(f);assert.equal(failed.assessment,true);assert.equal(failed.evidence.typedMemory.status,"ambiguous");assert.deepEqual(failed.causes,[a.id,b.id]);
 assert.throws(()=>f.memory.readRecall(0n,failed.id),/actor-owned typed recall/);
 const r=recall(f,{stock:20n});assert.equal(f.memory.readRecall(0n,r.id).content.stock,20n);
});
test("capacity is bounded, eviction cannot re-encode superseded sources, age does not destroy history",()=>{
 const f=fixture({maxEncodings:1,maximumAge:5n}),a=report(f,{site:"old"}),e=encode(f,a);encode(f,report(f));assert.equal(inspect(f,{site:"old"}).status,"no-match");
 assert.throws(()=>encode(f,a),/already encoded/);f.world.advanceLifecycle(6n);assert.equal(recall(f).evidence.typedMemory.status,"below-threshold");assert.ok(f.world.events(e.id-1,1)[0]);assert.equal(f.memory.stats().activeEncodings,1);
});
test("inspection is read-only, invalid cues and stale or unsynchronized calls do not mutate state",()=>{
 const f=fixture();const a=report(f);const before=f.world.checkpoint();
 assert.throws(()=>f.memory.inspect({actor:0n,binding,cue:{site:"market"},...cur(f)}),/synchronization/);sync(f);
 assert.throws(()=>f.memory.recall({actor:0n,binding,cue:{hiddenOrigin:2n},...cur(f)}),/cue/);
 assert.throws(()=>f.memory.recall({actor:0n,binding,cue:{observer:99n},...cur(f)}),/cue/);
 assert.throws(()=>f.memory.encode({actor:0n,binding,sourceEvent:a.id,expectedRevision:f.world.revision+1}),/Stale/);
 assert.deepEqual(f.world.checkpoint(),before);encode(f,a);const cp=f.world.checkpoint();inspect(f);assert.deepEqual(f.world.checkpoint(),cp);
});
test("actual source encoding and recall restore from journal with deterministic paged replay and incompatible policy fails",()=>{
 const f=fixture();encode(f,report(f));f.world.advanceLifecycle(5n);const r=recall(f),failed=recall(f,{site:"unknown"}),copy=fixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});
 assert.deepEqual(inspect(copy),inspect(f));assert.deepEqual(copy.memory.readRecall(0n,r.id),f.memory.readRecall(0n,r.id));assert.deepEqual(copy.world.checkpoint(),f.world.checkpoint());
 assert.equal(failed.evidence.typedMemory.status,"no-match");const changed=fixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint()),halfLife:1n});assert.throws(()=>sync(changed),/retrieval history/);
});
test("scheduler profile pin covers binding schema, forgetting policy and memory configuration",()=>{
 const f=fixture(),s=new ActivationScheduler({world:f.world});installTypedMemory(s,{bindings});const cp=s.checkpoint();
 const same=new ActivationScheduler({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});installTypedMemory(same,{bindings});same.restoreCheckpoint(cp);assert.deepEqual(same.checkpoint(),cp);
 const changed=new ActivationScheduler({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});installTypedMemory(changed,{bindings:[{...bindings[0],forget:{observer:1n}}]});assert.throws(()=>changed.restoreCheckpoint(cp),/Incompatible typed memory profile/);
});

test("prospective encoding validates actor-owned sources without mutation or repeated-source resurrection",()=>{
 const f=fixture(),a=report(f);sync(f);const before=f.world.checkpoint();
 const request={actor:0n,binding,sourceEvent:a.id,...cur(f)};
 assert.deepEqual(f.memory.previewEncoding(request),{status:"available",content:{site:"market",stock:10n,reporter:1n,observer:2n},confidence:800000n});
 assert.throws(()=>f.memory.previewEncoding({...request,actor:3n}),/actor-owned/);assert.deepEqual(f.world.checkpoint(),before);
 const e=encode(f,a),after=f.world.checkpoint();assert.deepEqual(f.memory.previewEncoding({...request,...cur(f)}),{status:"already-encoded-or-superseded",content:null,confidence:null});
 assert.equal(f.memory.projectEncoding(0n,e.id).sourceEvent,a.id);assert.throws(()=>f.memory.projectEncoding(3n,e.id),/Invalid typed memory encoding/);assert.deepEqual(f.world.checkpoint(),after);
});
