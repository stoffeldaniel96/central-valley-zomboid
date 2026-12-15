import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {chooseCognitiveOperation,replayCognitiveChoice,installCognitiveCycle} from "./cognitive-cycle.mjs";
const motive={version:1,id:"cognitive-motive",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
const appraise=({alternatives},preferred="b")=>({initial:{goal:0n},metrics:{goal:{quantity:"goal",unit:"ratio",scale:2n}},resources:[],motivation:motive,limits,candidates:alternatives.map(o=>({id:o.id,costs:{},delta:preferred===null?{}:{goal:o.id===preferred?2n:1n}}))});
const cur=w=>({expectedRevision:w.revision});
const world=()=>new MacroWorld({id:"cognitive-cycle-test",count:3n,initialState:"susceptible"});
function write(w,actor,value,activityId="test.cognitive-input"){return w.recordAssessment({...cur(w),region:"world",activityId,template:"human",state:"susceptible",ranges:[{start:actor,end:actor+1n}],reason:"Test cognition",evidence:{value}})}
const operations=[{id:"test.internal",version:1,configuration:{version:1},execute({world,actor,input}){if(input.value==="noop")return {status:"unchanged",effect:null};const e=write(world,actor,input.value,"test.cognitive-effect");return {status:"applied",effect:e.id}},verify({world,input,result}){if(result.effect===null)return input.value==="noop"&&result.status==="unchanged";const e=world.events(result.effect-1,1)[0];return e.activityId==="test.cognitive-effect"&&e.evidence.value===input.value&&result.status==="applied"}}];
const offer=(id,causes=[],value=id)=>({id,operation:"test.internal",input:{value},view:{label:id},causes});
const choose=(w,discover,appraiseFn=appraise,previous=null)=>chooseCognitiveOperation({world:w,actor:0n,profile:"reference.cognition",operations,discover,appraise:appraiseFn,previous,...cur(w)});
test("generic cognition ranks independently, dispatches only selected operation and preserves all considered actor-owned causes",()=>{
 const w=world(),a=write(w,0n,"a"),b=write(w,0n,"b"),before=w.eventCount;
 const r=choose(w,()=>[offer("a",[a.id]),offer("b",[b.id])],x=>{assert.deepEqual(x.alternatives.map(o=>Object.keys(o).sort()),[["id","operation","view"],["id","operation","view"]]);return appraise(x)});
 assert.equal(r.decision.selected,"b");assert.equal(w.eventCount,before+2);assert.equal(w.events(r.result.effect-1,1)[0].evidence.value,"b");assert.deepEqual(r.record.causes,[a.id,b.id,r.result.effect]);
 const cp=w.checkpoint();assert.deepEqual(replayCognitiveChoice(w,r.record.id,operations).decision,r.decision);assert.deepEqual(w.checkpoint(),cp);
});
test("absence of proposals is silent; no selected motive and selected no-effect are distinct and replayable",()=>{
 const w=world();assert.equal(choose(w,()=>[]),null);assert.equal(w.eventCount,0);
 const a=choose(w,()=>[offer("a")],x=>appraise(x,null));assert.equal(a.decision.selected,null);assert.equal(a.result,null);assert.equal(w.eventCount,1);
 const b=choose(w,()=>[offer("b",[],"noop")],appraise,a.record.id);assert.deepEqual(b.result,{status:"unchanged",effect:null});assert.equal(w.eventCount,2);assert.deepEqual(b.record.causes,[a.record.id]);assert.deepEqual(replayCognitiveChoice(w,b.record.id,operations).result,b.result);
});
test("foreign evidence, unsupported operation and stale boundaries reject before appraisal or effect",()=>{
 const w=world(),a=write(w,1n,"private"),cp=w.checkpoint(),never=()=>{throw Error("appraisal invoked")};
 assert.throws(()=>choose(w,()=>[offer("a",[a.id])],never),/actor-owned/);
 assert.throws(()=>choose(w,()=>[{...offer("a"),operation:"unknown"}],never),/alternative/);
 assert.throws(()=>chooseCognitiveOperation({world:w,actor:0n,profile:"reference.cognition",operations,discover:()=>[],appraise:never,expectedRevision:w.revision+1}),/boundary/);
 assert.deepEqual(w.checkpoint(),cp);
});
test("bounded registry and altered operator configuration reject historical replay",()=>{
 const w=world(),a=choose(w,()=>[offer("a")]);
 assert.throws(()=>replayCognitiveChoice(w,a.record.id,[{...operations[0],configuration:{version:2}}]),/history/);
 assert.throws(()=>choose(w,()=>Array.from({length:65},(_,i)=>offer("a."+i))),/alternatives/);
 assert.throws(()=>choose(w,()=>[offer("a"),offer("a")]),/alternatives/);
});
function cycleFixture({w=world(),seed=true,profile="cycle-profile",prepare=()=>true}={}){
 const scheduler=new ActivationScheduler({world:w});
 const cycle=installCognitiveCycle(scheduler,{id:"test-cycle",actor:0n,firstAt:0n,every:2n,seed,operations,modelProfile:{id:profile,version:1},prepare,discover:({at,previous})=>at===2n?[]:[offer(at===0n?"a":"b",previous?[previous.eventId]:[])],appraise});return {w,scheduler,cycle};
}
function run(f,target,budget=5){let i=0;while(!f.scheduler.advance(target,{budget}).complete)if(++i>10000)throw Error("Cycle did not settle");return f.cycle.state()}
test("recurrent cognitive cycle runs at its cadence, skips empty opportunities and carries the previous decision",()=>{
 const f=cycleFixture();run(f,4n,1);const s=f.cycle.state();assert.equal(s.cycles,3);assert.equal(s.nextAt,6n);
 const d=f.w.events(s.lastDecision-1,1)[0].evidence.cognitiveChoice;assert.equal(d.at,4n);assert.equal(d.decision.selected,"b");assert.ok(d.previous!==null);assert.equal(f.w.eventCount,4);
 assert.equal(f.cycle.replay(s.lastDecision).decision.selected,"b");
});
test("mid-cycle checkpoint replay is exact across budget slicing; changed profile is refused",()=>{
 const a=cycleFixture();run(a,0n,1);const cp=a.scheduler.checkpoint(),wp=a.w.checkpoint(),b=cycleFixture({w:MacroWorld.fromCheckpoint(wp),seed:false});
 b.scheduler.restoreCheckpoint(cp);assert.deepEqual(b.cycle.state(),a.cycle.state());run(a,6n,7);run(b,6n,1);assert.deepEqual(b.w.checkpoint(),a.w.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());assert.deepEqual(b.cycle.state(),a.cycle.state());
 const c=cycleFixture({w:MacroWorld.fromCheckpoint(wp),seed:false,profile:"changed"});assert.throws(()=>c.scheduler.restoreCheckpoint(cp),/Incompatible cognitive cycle profile/);
});

test("cognitive offers admit earlier exact-person movement context but reject foreign or cohort movement",()=>{
 const w=world();w.partition("world",[{id:"home",count:3n},{id:"away",count:0n}]);
 const move=(start,end,from,to)=>w.transferRanges({...cur(w),from,to,template:"human",state:"susceptible",ranges:[{start,end}],reason:"Historical movement"});
 const own=move(0n,1n,"home","away"),foreign=move(1n,2n,"home","away"),group=move(0n,2n,"away","home");
 const before=w.checkpoint();
 assert.throws(()=>choose(w,()=>[offer("a",[foreign.id])]),/actor-owned/);
 assert.throws(()=>choose(w,()=>[offer("a",[group.id])]),/actor-owned/);
 assert.deepEqual(w.checkpoint(),before);
 const r=choose(w,()=>[offer("a",[own.id],"noop")]);
 assert.equal(r.decision.selected,"a");assert.deepEqual(r.record.causes,[own.id]);
 assert.deepEqual(replayCognitiveChoice(w,r.record.id,operations).decision,r.decision);
});

test("observed exact-person encounters are legitimate cognitive context only for their participants",()=>{
 const w=world(),role=(id,start,end=start+1n)=>({id,template:"human",state:"susceptible",count:end-start,ranges:[{start,end}]});
 // Non-observational interactions must have a real committed effect.
 w.defineResource({region:"world",id:"supplies",unit:"lot",amount:1n});
 const encounter=(roles,observation=true)=>w.commitInteraction({...cur(w),region:"world",interactionId:"test.encounter",batches:1n,roles,observation,...(!observation?{costs:[{region:"world",id:"supplies",unit:"lot",amount:1n}]}:{}),reason:"Historical encounter"});
 const own=encounter([role("buyer",0n),role("seller",1n)]),
 foreign=encounter([role("buyer",1n),role("seller",2n)]),
 grouped=encounter([role("buyer",0n),role("sellers",1n,3n)]),
 unobserved=encounter([role("buyer",0n),role("seller",1n)],false);
 assert.equal(w.resource("world","supplies").amount,0n);assert.equal(unobserved.resources[0].debit,1n);
 const cp=w.checkpoint();
 for(const e of [foreign,grouped,unobserved])assert.throws(()=>choose(w,()=>[offer("a",[e.id])]),/actor-owned/);
 assert.throws(()=>choose(w,()=>[offer("a")],appraise,own.id),/actor-owned/);
 assert.deepEqual(w.checkpoint(),cp);
 const r=choose(w,()=>[offer("a",[own.id],"noop")]);
 assert.equal(r.decision.selected,"a");assert.deepEqual(r.record.causes,[own.id]);
 assert.deepEqual(replayCognitiveChoice(w,r.record.id,operations).decision,r.decision);
 const restored=MacroWorld.fromCheckpoint(w.checkpoint());
 assert.deepEqual(replayCognitiveChoice(restored,r.record.id,operations).decision,r.decision);
});
