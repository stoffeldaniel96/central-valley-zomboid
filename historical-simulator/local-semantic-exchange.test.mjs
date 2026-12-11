import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {createReferenceActionRuntime,installPinnedReferenceActions} from "./reference-shared-actions.mjs";
import {LocalSemanticExchange,installLocalSemanticExchange,perceptionCapability} from "./local-semantic-exchange.mjs";
import {createSharedThoughtWriter} from "./shared-thought.mjs";
import {subjectiveSource} from "./subjective-history.mjs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8")),source=read("./corpus/cogr-source.v1.json"),lock=read("./corpus/cogr-lock.v1.json"),corpus=resolveCorpus(source);
const speech="cogr.common-person/concept/speak-action",meaning="cogr.common-communication/concept/request",cap="communication.speak_local";
const baseline={id:"instruction.knowledge",capabilities:[cap,perceptionCapability],cohorts:[{id:"teacher",ranges:[{start:0n,end:1n}],knowledge:[speech,meaning],capabilities:[cap]},{id:"learner",ranges:[{start:1n,end:2n}],knowledge:[speech],capabilities:[cap,perceptionCapability]}]};
const lesson={instructor:0n,learner:1n,concept:meaning,minExamples:2};
function world(){const w=new MacroWorld({id:"local-exchange",count:3n,initialState:"susceptible"});w.partition("world",[{id:"a",count:3n},{id:"b",count:0n}]);return w}
function fixture(w=world(),lessons=[lesson]){const knowledge=new ActorSemanticKnowledge({world:w,corpus,...baseline}),{runtime}=createReferenceActionRuntime({world:w,corpus,actorKnowledge:knowledge});return {w,knowledge,runtime,exchange:new LocalSemanticExchange({world:w,corpus,actorKnowledge:knowledge,lessons})}}
const sync=f=>{while(!f.knowledge.sync({budget:16}).complete){}while(!f.exchange.sync({budget:16}).complete){}};
const current=f=>({expectedRevision:f.w.revision});
const say=(f,actor=0n,recipient=1n)=>{sync(f);return f.runtime.dispatch({action:speech,inputs:{actor,recipient,meaning},fidelity:"reference-exact-person",perceived:true,available:true,permission:true},{world:f.w,time:f.w.time,expectedRevision:f.w.revision,selected:true,admitted:true})};
const tx=(f,e)=>{sync(f);return f.exchange.transmit({expression:e.id,...current(f)})};
const expose=(f,e,actor=1n)=>{sync(f);return f.exchange.expose({expression:e.id,actor,...current(f)})};
const perceive=(f,e,attentive=true,actor=1n)=>{sync(f);return f.exchange.perceive({expression:e.id,actor,attentive,...current(f)})};
const interpret=(f,e,actor=1n)=>{sync(f);return f.exchange.interpret({expression:e.id,actor,...current(f)})};
const example=f=>{const e=say(f);tx(f,e);expose(f,e);perceive(f,e);interpret(f,e);return e};
const learn=(f,examples,actor=1n)=>{sync(f);return f.exchange.learn({actor,instructor:0n,concept:meaning,examples:examples.map(e=>e.id),...current(f)})};
test("expression, transmission, exposure, perception and interpretation are separate causal boundaries",()=>{
 const f=fixture(),e=say(f);sync(f);assert.equal(f.exchange.read(1n,e.id),null);assert.equal(subjectiveSource(f.w,e,1n),null);
 assert.throws(()=>expose(f,e),/Invalid local signal stage/);
 const t=tx(f,e);assert.deepEqual(t.causes,[e.id]);assert.equal(f.exchange.read(1n,e.id),null);
 assert.throws(()=>tx(f,e),/already transmitted/);assert.throws(()=>expose(f,e,2n),/Invalid local signal stage/);
 const x=expose(f,e);assert.equal(x.assessment,true);assert.deepEqual(x.causes,[t.id]);assert.equal(f.exchange.read(1n,e.id).status,"exposed-not-perceived");assert.equal(f.exchange.read(2n,e.id),null);
 assert.equal(perceive(f,e,false),null);assert.throws(()=>interpret(f,e),/Invalid local signal stage/);
 const p=perceive(f,e);assert.deepEqual(p.causes,[x.id]);assert.equal(f.exchange.read(1n,e.id).status,"perceived-not-interpreted");assert.equal(f.exchange.read(1n,e.id).meaning,null);
 const i=interpret(f,e);assert.deepEqual(i.causes,[p.id]);assert.equal(f.exchange.read(1n,e.id).status,"unrecognized");assert.equal(f.exchange.read(1n,e.id).meaning,null);
 assert.equal(f.knowledge.sync().complete,true);assert.equal(f.knowledge.inspect(1n,"concept",meaning).known,false);assert.equal(subjectiveSource(f.w,i,1n),null);
});
test("nonlocal or expired signals and missing perception capability cannot generate awareness",()=>{
 const f=fixture(),e=say(f);tx(f,e);expose(f,e);sync(f);
 f.knowledge.change({actor:1n,kind:"capability",id:perceptionCapability,known:false,...current(f)});
 assert.equal(perceive(f,e),null);assert.equal(f.exchange.read(1n,e.id).status,"exposed-not-perceived");
 const g=fixture(),a=say(g);g.w.advanceLifecycle(1n);assert.throws(()=>tx(g,a),/no longer available/);
 const h=fixture(),b=say(h);tx(h,b);h.w.transferRanges({expectedRevision:h.w.revision,from:"a",to:"b",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],reason:"Receiver leaves"});assert.throws(()=>expose(h,b),/no longer available/);
});
test("configured instructional acquisition requires distinct actually interpreted examples and grants only exact concept recognition",()=>{
 const f=fixture(),a=example(f);assert.throws(()=>learn(f,[a]),/Insufficient/);assert.throws(()=>learn(f,[a,a]),/Insufficient/);assert.throws(()=>learn(f,[a,a],2n),/unconfigured/);
 f.w.advanceLifecycle(1n);const b=example(f),{instruction,grant}=learn(f,[a,b]);
 assert.equal(instruction.assessment,true);assert.equal(grant.evidence.semanticKnowledge.version,2);assert.deepEqual(grant.causes,[instruction.id]);assert.equal(grant.evidence.semanticKnowledge.instruction,instruction.id);
 assert.equal(f.knowledge.inspect(1n,"concept",meaning).known,true);assert.equal(f.knowledge.inspect(2n,"concept",meaning).known,false);assert.equal(f.exchange.read(1n,a.id).meaning,null);
 const c=example(f);assert.equal(f.exchange.read(1n,c.id).status,"recognized");assert.equal(f.exchange.read(1n,c.id).meaning,meaning);
 const utterance=say(f,1n,0n);assert.equal(utterance.evidence.sharedAction.parameters.meaning,meaning);assert.ok(utterance.causes.includes(grant.id));
 sync(f);const thought=createSharedThoughtWriter({world:f.w,corpus,actorKnowledge:f.knowledge})({actor:1n,frame:{meaning,other:0n,stance:"intention"},confidence:1000000n,...current(f)});assert.ok(thought.causes.includes(grant.id));
});
test("ordinary communication and stale examples do not silently promote knowledge",()=>{
 const f=fixture(world(),[]),a=example(f),b=example(f);assert.throws(()=>learn(f,[a,b]),/unconfigured/);assert.equal(f.knowledge.inspect(1n,"concept",meaning).known,false);
 const g=fixture(),x=example(g),y=example(g),{grant}=learn(g,[x,y]);g.knowledge.change({actor:1n,kind:"concept",id:meaning,known:false,...current(g)});assert.throws(()=>learn(g,[x,y]),/Invalid instructional example/);
 assert.throws(()=>g.knowledge.learnFromInstruction({actor:2n,id:meaning,instruction:grant.evidence.semanticKnowledge.instruction,...current(g)}),/Invalid actor-owned instructional source/);
});
test("event replay preserves receiver-specific stages, learning and earlier unrecognized interpretation",()=>{
 const a=fixture(),x=example(a),y=example(a),{grant}=learn(a,[x,y]);const b=fixture(MacroWorld.fromCheckpoint(a.w.checkpoint()));assert.throws(()=>b.exchange.read(1n,x.id),/synchronization/);sync(b);
 assert.deepEqual(b.exchange.read(1n,x.id),a.exchange.read(1n,x.id));assert.deepEqual(b.exchange.stats(),a.exchange.stats());assert.deepEqual(b.knowledge.inspect(1n,"concept",meaning),{known:true,sourceEvent:grant.id,cohort:null});
 assert.deepEqual(b.w.checkpoint(),a.w.checkpoint());const e=example(b);assert.equal(b.exchange.read(1n,e.id).meaning,meaning);
});
test("pinned instructional profile and semantic knowledge restore independently of mutable projections",async()=>{
 const w=world(),scheduler=new ActivationScheduler({world:w}),p=await installPinnedReferenceActions({scheduler,source,lock,knowledgeProfile:baseline}),exchange=installLocalSemanticExchange(scheduler,{corpus:p.corpus,actorKnowledge:p.actorKnowledge,lessons:[lesson]});
 const a={w,knowledge:p.actorKnowledge,runtime:p.runtime,exchange},x=example(a),y=example(a);learn(a,[x,y]);const wp=w.checkpoint(),sp=scheduler.checkpoint();
 const bWorld=MacroWorld.fromCheckpoint(wp),bScheduler=new ActivationScheduler({world:bWorld}),q=await installPinnedReferenceActions({scheduler:bScheduler,source,lock,knowledgeProfile:baseline}),b=installLocalSemanticExchange(bScheduler,{corpus:q.corpus,actorKnowledge:q.actorKnowledge,lessons:[lesson]});bScheduler.restoreCheckpoint(sp);sync({knowledge:q.actorKnowledge,exchange:b});assert.deepEqual(bScheduler.checkpoint(),sp);assert.deepEqual(b.read(1n,x.id),exchange.read(1n,x.id));
 const badWorld=MacroWorld.fromCheckpoint(wp),badScheduler=new ActivationScheduler({world:badWorld}),r=await installPinnedReferenceActions({scheduler:badScheduler,source,lock,knowledgeProfile:baseline});installLocalSemanticExchange(badScheduler,{corpus:r.corpus,actorKnowledge:r.actorKnowledge,lessons:[{...lesson,minExamples:3}]});assert.throws(()=>badScheduler.restoreCheckpoint(sp),/Incompatible local semantic exchange profile/);
});
