import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {createReferenceActionRuntime,installPinnedReferenceActions} from "./reference-shared-actions.mjs";
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {projectSharedAction,verifySharedActionRecognition} from "./shared-semantic-evidence.mjs";
import {createSharedThoughtWriter} from "./shared-thought.mjs";
import {commitSubjectiveRecord,projectSubjectiveFact,subjectiveSource} from "./subjective-history.mjs";
import {attachForeignSemanticRecord,projectForeignSemanticRecord} from "./foreign-semantic-record.mjs";

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const source=read("./corpus/cogr-source.v1.json"),lock=read("./corpus/cogr-lock.v1.json"),corpus=resolveCorpus(source);
const speech="cogr.common-person/concept/speak-action",meaning="cogr.common-communication/concept/request",refusal="cogr.common-communication/concept/refusal",cap="communication.speak_local";
const world=(count=3n)=>new MacroWorld({id:"semantic-knowledge",count,initialState:"susceptible"});
const profile=(end=2n)=>({id:"shared.reference",capabilities:[cap],cohorts:[{id:"speakers",ranges:[{start:0n,end}],knowledge:[speech,meaning],capabilities:[cap]}]});
const setup=(w=world(),p=profile())=>new ActorSemanticKnowledge({world:w,corpus,...p});
const change=(w,k,actor,kind,id,known)=>k.change({actor,kind,id,known,expectedRevision:w.revision});
const scope=w=>({world:w,expectedRevision:w.revision,time:w.time,selected:true,admitted:true});
const request=(actor=0n,recipient=1n,m=meaning)=>({action:speech,inputs:{actor,recipient,meaning:m},fidelity:"reference-exact-person",knowledge:new Set([speech,meaning,refusal]),capabilities:new Set([cap]),perceived:true,available:true,permission:true});
const sync=k=>{while(!k.sync({budget:1}).complete){}};

test("large baseline cohorts allocate by ranges, exact changes and replay do not expand population",()=>{
 const w=world(1000000000n),k=setup(w,profile(999999999n));
 assert.equal(k.inspect(999999998n,"concept",speech).known,true);assert.equal(k.inspect(999999999n,"concept",speech).known,false);
 assert.deepEqual(k.stats(),{cursor:0,cohortRanges:1,overrideActors:0,overrides:0});
 const grant=change(w,k,999999999n,"concept",speech,true);assert.equal(grant.assessment,true);assert.equal(change(w,k,999999999n,"concept",speech,true),null);
 const revoke=change(w,k,0n,"capability",cap,false);assert.equal(k.inspect(0n,"capability",cap).known,false);assert.equal(k.inspect(1n,"capability",cap).known,true);
 const again=change(w,k,999999999n,"concept",speech,false);assert.deepEqual(again.causes,[grant.id]);assert.equal(k.stats().overrideActors,2);
 const restored=MacroWorld.fromCheckpoint(w.checkpoint()),copy=setup(restored,profile(999999999n));
 assert.throws(()=>copy.inspect(0n,"concept",speech),/synchronization/);sync(copy);
 assert.deepEqual(copy.stats(),k.stats());assert.deepEqual(copy.inspect(0n,"capability",cap),{known:false,sourceEvent:revoke.id,cohort:null});assert.deepEqual(copy.inspect(999999999n,"concept",speech),k.inspect(999999999n,"concept",speech));
});

test("cohort overlaps, undeclared changes, stale writes and non-owned causal history are rejected",()=>{
 const w=world(),p=profile();p.cohorts.push({id:"overlap",ranges:[{start:1n,end:3n}],knowledge:[],capabilities:[]});
 assert.throws(()=>setup(w,p),/Overlapping/);const k=setup(w);
 assert.throws(()=>change(w,k,0n,"concept","unknown",true),/Invalid/);
 assert.throws(()=>change(w,k,0n,"capability","unknown",true),/Invalid/);
 assert.throws(()=>k.change({actor:0n,kind:"concept",id:meaning,known:false,expectedRevision:w.revision+1}),/Stale/);
 assert.equal(w.eventCount,0);
 const grant=change(w,k,2n,"concept",speech,true);
 w.recordAssessment({expectedRevision:w.revision,region:"world",activityId:"shared.semantic-knowledge.v1",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],reason:"Invalid foreign change",causes:[grant.id],evidence:{semanticKnowledge:{version:1,profile:"shared.reference",actor:1n,kind:"concept",id:speech,known:false,previous:grant.id}}});
 assert.throws(()=>k.sync(),/Invalid semantic knowledge history/);
});

test("strict runtime ignores injected knowledge sets and preserves shared action grant provenance atomically",()=>{
 const w=world(),k=setup(w),{runtime}=createReferenceActionRuntime({world:w,corpus,actorKnowledge:k,semanticSha256:lock.semanticSha256});
 assert.equal(runtime.inspect(request(2n,1n)).status,"unknown-to-actor");assert.equal(runtime.inspect(request(0n,1n,refusal)).status,"unknown-to-actor");
 const grant=change(w,k,0n,"concept",refusal,true);
 const e=runtime.dispatch(request(0n,1n,refusal),scope(w));assert.deepEqual(e.causes,[grant.id]);
 assert.equal(e.evidence.sharedAction.action,speech);assert.equal(e.evidence.sharedAction.parameters.meaning,refusal);assert.equal(e.evidence.sharedAction.semanticSha256,lock.semanticSha256);
 assert.equal(e.evidence.sharedAction.recognition.find(r=>r.id===refusal).sourceEvent,grant.id);assert.deepEqual(projectSharedAction(w,e.id).evidence,e.evidence.sharedAction);assert.equal(subjectiveSource(w,e,1n),null);
 assert.equal(projectSubjectiveFact(w,e,0n).frame.meaning,"refusal");
 assert.throws(()=>runtime.inspect(request()),/synchronization/);sync(k);change(w,k,0n,"capability",cap,false);
 assert.equal(runtime.inspect(request()).status,"missing-capability");
 const restored=MacroWorld.fromCheckpoint(w.checkpoint()),copy=setup(restored);sync(copy);
 assert.deepEqual(restored.events(e.id-1,1)[0].evidence.sharedAction,e.evidence.sharedAction);assert.deepEqual(projectSharedAction(restored,e.id),projectSharedAction(w,e.id));
 assert.equal(createReferenceActionRuntime({world:restored,corpus,actorKnowledge:copy}).runtime.inspect(request()).status,"missing-capability");
 const historical=setup(restored);assert.throws(()=>verifySharedActionRecognition(restored,e.id,historical),/pre-event frontier/);historical.sync({through:e.id-1,budget:32});
 assert.equal(verifySharedActionRecognition(restored,e.id,historical).recognitionVerification,"reconstructed-against-configured-profile");
 assert.throws(()=>verifySharedActionRecognition(restored,e.id,copy),/pre-event frontier/);
});

test("strict registered opportunity uses persistent knowledge even when observer claims all concepts",()=>{
 const w=world(),k=setup(w),{runtime}=createReferenceActionRuntime({world:w,corpus,actorKnowledge:k});
 const registry=createOpportunityRegistry({semanticGate:createSemanticOpportunityGate({runtime,observe:()=>({knowledge:new Set([speech,refusal]),capabilities:new Set([cap]),perceived:true,available:true,permission:true})})});
 registry.register({id:"say",discover:()=>({choices:[{id:"say",costs:{}}],actions:[{id:"say",ticks:1,requires:[],minimum:{},delta:{need:1n}}],roots:{say:"say"},semanticActions:{say:{action:speech,inputs:{actor:0n,recipient:1n,meaning:refusal},fidelity:"reference-exact-person"}}}),execute(){throw Error("legacy execution")}});
 const compose=()=>registry.compose({world:w,actor:0n,initial:{need:0n},metrics:{need:{quantity:"need",unit:"ratio",scale:1n}},context:{}});
 assert.equal(compose().graph,null);const grant=change(w,k,0n,"concept",refusal,true),c=compose();
 const e=c.dispatch({expectedRevision:w.revision,decision:{actor:0n,selected:"say",complete:true,candidates:[{id:"say",eligible:true}]}}).result;
 assert.deepEqual(e.causes,[grant.id]);assert.equal(e.evidence.sharedAction.parameters.meaning,refusal);
});

test("shared thought retains exact concept through memory and opaque foreign record cannot become experience or knowledge",()=>{
 const w=world(),k=setup(w),write=createSharedThoughtWriter({world:w,corpus,actorKnowledge:k,semanticSha256:lock.semanticSha256});
 const frame={meaning:refusal,other:1n,stance:"intention"};
 const thought=()=>write({expectedRevision:w.revision,actor:0n,frame,confidence:1000000n});
 assert.throws(thought,/unknown to actor/);
 const record={version:1,origin:{system:"COGR",schema:"future.v9",revision:"unknown-revision",record:"foreign-1"},payload:'{"unknown":"concept","action":"not executable"}'};
 const foreign=attachForeignSemanticRecord(w,{expectedRevision:w.revision,actor:0n,record});
 assert.deepEqual(projectForeignSemanticRecord(w,foreign.id,0n).record,record);assert.equal(projectForeignSemanticRecord(w,foreign.id,1n),null);assert.equal(subjectiveSource(w,foreign,0n),null);assert.equal(projectSharedAction(w,foreign.id),null);
 sync(k);assert.throws(thought,/unknown to actor/);
 const grant=change(w,k,0n,"concept",refusal,true),t=thought();
 assert.deepEqual(t.causes,[grant.id]);assert.equal(t.evidence.sharedThought.meaning,refusal);
 const memory=commitSubjectiveRecord(w,{expectedRevision:w.revision,actor:0n,kind:"memory-encoding",confidence:1000000n,source:t.id});
 assert.equal(projectSubjectiveFact(w,memory,0n).frame.meaning,refusal);
 const cp=MacroWorld.fromCheckpoint(w.checkpoint());assert.deepEqual(projectForeignSemanticRecord(cp,foreign.id,0n).record,record);assert.equal(projectSubjectiveFact(cp,cp.events(memory.id-1,1)[0],0n).frame.meaning,refusal);
});

test("pinned actor baseline restores from scheduler checkpoint and rejects changed cohort assignment",async()=>{
 const w=world(),scheduler=new ActivationScheduler({world:w});
 const a=await installPinnedReferenceActions({scheduler,source,lock,knowledgeProfile:profile()});
 change(w,a.actorKnowledge,0n,"concept",refusal,true);
 const wp=w.checkpoint(),sp=scheduler.checkpoint(),copy=MacroWorld.fromCheckpoint(wp),other=new ActivationScheduler({world:copy});
 const b=await installPinnedReferenceActions({scheduler:other,source,lock,knowledgeProfile:profile()});other.restoreCheckpoint(sp);sync(b.actorKnowledge);
 assert.deepEqual(other.checkpoint(),sp);assert.equal(b.runtime.inspect(request(0n,1n,refusal)).status,"eligible");
 const badWorld=MacroWorld.fromCheckpoint(wp),bad=new ActivationScheduler({world:badWorld});
 await installPinnedReferenceActions({scheduler:bad,source,lock,knowledgeProfile:profile(1n)});
 assert.throws(()=>bad.restoreCheckpoint(sp),/Incompatible shared semantic profile/);
});
