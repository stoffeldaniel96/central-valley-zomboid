import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActorRecall,installActorRecall} from "./actor-recall.mjs";
import {commitSubjectiveRecord,projectSubjectiveFact} from "./subjective-history.mjs";
import {ActivationScheduler} from "./activation.mjs";
const U=1000000n;
const frame=(meaning,other=1n)=>({meaning,other,stance:"evaluation"});
const fixture=(policy={},world=new MacroWorld({id:"actor-recall-test",count:3n,initialState:"susceptible"}))=>({world,memory:new ActorRecall({world,...policy})});
const sync=f=>{while(!f.memory.sync({budget:1}).complete){}};
const cur=f=>({expectedRevision:f.world.revision});
function encode(f,meaning,{actor=0n,other=1n,confidence=U}={}){
 const thought=commitSubjectiveRecord(f.world,{...cur(f),actor,kind:"thought",frame:frame(meaning,other),confidence:U});
 return commitSubjectiveRecord(f.world,{...cur(f),actor,kind:"memory-encoding",source:thought.id,confidence});
}
function inspect(f,cue,actor=0n){sync(f);return f.memory.inspect({actor,cue,...cur(f)})}
function recall(f,cue,actor=0n){sync(f);return f.memory.recall({actor,cue,...cur(f)})}
test("only explicit actor-owned encodings are retrieved, inspection is read-only and recall is an actual subjective record",()=>{
 const f=fixture();commitSubjectiveRecord(f.world,{...cur(f),actor:0n,kind:"thought",frame:frame("unencoded"),confidence:U});
 const a=encode(f,"grain"),foreign=encode(f,"private",{actor:2n});
 assert.equal(inspect(f,{meaning:"unencoded"}).status,"no-match");assert.equal(inspect(f,{meaning:"private"}).status,"no-match");
 assert.equal(inspect(f,{meaning:"private"},2n).selected,foreign.id);
 const before=f.world.checkpoint();assert.equal(inspect(f,{meaning:"grain"}).selected,a.id);assert.deepEqual(f.world.checkpoint(),before);
 const r=recall(f,{meaning:"grain"});assert.deepEqual(r.causes,[a.id]);assert.equal(projectSubjectiveFact(f.world,r,0n).kind,"semantic-recall");assert.equal(projectSubjectiveFact(f.world,r,2n),null);assert.equal(r.evidence.memoryRetrieval.selected,a.id);assert.equal(f.memory.stats().activeEncodings,2);
});
test("memory age reduces retrieval confidence and expiration does not erase original evidence",()=>{
 const f=fixture({halfLife:10n,maximumAge:20n,minimumStrength:200000n}),a=encode(f,"grain");f.world.advanceLifecycle(10n);
 const r=recall(f,{meaning:"grain"});assert.equal(r.evidence.subjectiveRecord.confidence,500000n);
 f.world.advanceLifecycle(21n);const failed=recall(f,{meaning:"grain"});assert.equal(failed.evidence.memoryRetrieval.status,"below-threshold");assert.equal(failed.evidence.subjectiveRecord,undefined);assert.deepEqual(failed.causes,[a.id]);assert.equal(f.world.events(a.id-1,1)[0].evidence.subjectiveRecord.confidence,U);
});
test("competing distinct frames can prevent recall; repeated identical memory is not interference",()=>{
 const f=fixture(),a=encode(f,"grain"),b=encode(f,"water");
 assert.equal(inspect(f,{other:1n}).status,"ambiguous");
 const failed=recall(f,{other:1n});assert.deepEqual(failed.causes,[a.id,b.id]);assert.equal(failed.evidence.memoryRetrieval.selected,null);
 assert.equal(inspect(f,{meaning:"grain"}).selected,a.id);
 const c=encode(f,"grain");assert.equal(inspect(f,{meaning:"grain"}).selected,c.id);
 assert.equal(inspect(f,{other:1n}).status,"ambiguous");
});
test("active memory capacity is actor-local, deterministically evicts oldest and never indexes recall as new encoding",()=>{
 const f=fixture({maxEncodings:2}),a=encode(f,"old"),b=encode(f,"middle");
 recall(f,{meaning:"old"});const c=encode(f,"new");encode(f,"foreign",{actor:2n});
 assert.equal(inspect(f,{meaning:"old"}).status,"no-match");assert.equal(inspect(f,{meaning:"middle"}).selected,b.id);assert.equal(inspect(f,{meaning:"new"}).selected,c.id);assert.equal(f.memory.stats().activeEncodings,3);assert.ok(f.world.events(a.id-1,1)[0]);
});
test("cue validation, stale revision and synchronization boundaries refuse invalid retrieval without writes",()=>{
 const f=fixture();encode(f,"grain");const before=f.world.checkpoint();
 assert.throws(()=>f.memory.inspect({actor:0n,cue:{meaning:"grain"},...cur(f)}),/synchronization/);sync(f);
 assert.throws(()=>f.memory.recall({actor:0n,cue:{},...cur(f)}),/cue/);
 assert.throws(()=>f.memory.recall({actor:0n,cue:{other:99n},...cur(f)}),/referent/);
 assert.throws(()=>f.memory.recall({actor:0n,cue:{meaning:undefined},...cur(f)}),/frame/);
 assert.throws(()=>f.memory.recall({actor:0n,cue:{meaning:"grain"},expectedRevision:f.world.revision+1}),/Stale/);assert.deepEqual(f.world.checkpoint(),before);
});
test("historical successful and unsuccessful retrieval decisions replay from checkpoint with bounded pages",()=>{
 const f=fixture();encode(f,"grain");encode(f,"water");recall(f,{other:1n});recall(f,{meaning:"water"});recall(f,{meaning:"absent"});
 const copy=fixture({},MacroWorld.fromCheckpoint(f.world.checkpoint()));
 assert.deepEqual(inspect(copy,{other:1n}),inspect(f,{other:1n}));assert.deepEqual(copy.memory.stats(),f.memory.stats());assert.deepEqual(copy.world.checkpoint(),f.world.checkpoint());
 const incompatible=fixture({maxEncodings:1},MacroWorld.fromCheckpoint(f.world.checkpoint()));assert.throws(()=>sync(incompatible),/retrieval history/);
});
test("recall policy pin rejects a changed scheduler checkpoint profile",()=>{
 const w=new MacroWorld({id:"memory-pin",count:3n,initialState:"susceptible"}),s=new ActivationScheduler({world:w});installActorRecall(s);
 const state=s.checkpoint(),same=new ActivationScheduler({world:MacroWorld.fromCheckpoint(w.checkpoint())});installActorRecall(same);same.restoreCheckpoint(state);assert.deepEqual(same.checkpoint(),state);
 const copy=new ActivationScheduler({world:MacroWorld.fromCheckpoint(w.checkpoint())});installActorRecall(copy,{maxEncodings:2});assert.throws(()=>copy.restoreCheckpoint(state),/Incompatible actor recall profile/);
});
test("successful retrieval records all considered encodings as causes, not only the selected trace",()=>{
 const f=fixture(),a=encode(f,"grain"),b=encode(f,"water",{confidence:300000n});
 const r=recall(f,{other:1n});assert.equal(r.evidence.memoryRetrieval.selected,a.id);assert.deepEqual(r.causes,[a.id,b.id]);
});
test("low-level subjective authority refuses foreign or mismatched retrieval candidate evidence",()=>{
 const f=fixture(),a=encode(f,"grain"),b=encode(f,"foreign",{actor:2n}),r=inspect(f,{meaning:"grain"}),before=f.world.checkpoint();
 const bad={...r,candidates:[...r.candidates,{...r.candidates[0],encoding:b.id}]};
 assert.throws(()=>commitSubjectiveRecord(f.world,{...cur(f),actor:0n,kind:"recall",frame:frame("grain"),confidence:U,source:a.id,retrieval:bad}),/candidate evidence/);
 assert.deepEqual(f.world.checkpoint(),before);
});
test("actual recalled content can causally ground later thought without changing the encoded memory",()=>{
 const f=fixture(),a=encode(f,"grain"),r=recall(f,{meaning:"grain"});
 const thought=commitSubjectiveRecord(f.world,{...cur(f),actor:0n,kind:"thought",source:r.id,frame:frame("seek-grain"),confidence:U});
 assert.deepEqual(thought.causes,[r.id]);assert.deepEqual(r.causes,[a.id]);assert.equal(projectSubjectiveFact(f.world,thought,0n).sourceEvent,r.id);
 assert.equal(projectSubjectiveFact(f.world,f.world.events(a.id-1,1)[0],0n).frame.meaning,"grain");
 assert.throws(()=>commitSubjectiveRecord(f.world,{...cur(f),actor:2n,kind:"thought",source:r.id,frame:frame("seek-grain"),confidence:U}),/owned/);
});
