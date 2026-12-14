import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installCognitiveConcerns} from "./cognitive-concerns.mjs";
const motive={version:1,id:"concern-motive",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
const world=()=>new MacroWorld({id:"persistent-concerns",count:100000000n,initialState:"susceptible"});
function write(w,actor,cue,activityId="test.concern"){return w.recordAssessment({expectedRevision:w.revision,region:"world",activityId,template:"human",state:"susceptible",ranges:[{start:actor,end:actor+1n}],reason:"Test persistent concern",evidence:{cue}})}
const operations=[{id:"test.resolve",version:1,configuration:{},execute({world,actor,input}){const e=write(world,actor,input.cue,"test.concern");return {status:"applied",effect:e.id}},verify({world,input,result}){const e=world.events(result.effect-1,1)[0];return result.status==="applied"&&e?.activityId==="test.concern"&&e.evidence.cue===input.cue}}];
const selected=x=>x.alternatives.map(o=>({id:o.id,costs:{},delta:{goal:o.view.concern.cue.topic==="urgent"?2n:1n}}));
function fixture({w=world(),from=0,policy="concern-policy",choose=selected,prepare=()=>true,settle=()=>true,useCommitments=true,...options}={}){
 const scheduler=new ActivationScheduler({world:w}),commitments=useCommitments?installActivityCommitments(scheduler):null;
 const concerns=installCognitiveConcerns(scheduler,{id:"test-concerns",from,modelProfile:{id:policy,version:1},activities:["test.concern"],operations,commitments,pageSize:1,prepare,settle,...options,
 identify:({event})=>({topic:event.evidence.cue}),
 discover:({concern})=>[{id:"resolve",operation:"test.resolve",input:{cue:concern.cue.topic},view:{topic:concern.cue.topic},causes:[]}],
 appraise:x=>({initial:{goal:0n},metrics:{goal:{quantity:"goal",unit:"ratio",scale:2n}},resources:[],motivation:motive,limits,candidates:choose(x)})});
 return {w,scheduler,commitments,concerns};
}
function run(f,t,budget=1){let n=0;while(!f.scheduler.advance(t,{budget}).complete)if(++n>10000)throw Error("Concern scheduler stalled");return f.concerns.state()}
function cooperative(f,t){let n=0;while(!f.scheduler.advanceCooperative(t,{workBudget:1,reconcileBatch:1,planBatch:1}).complete)if(++n>10000)throw Error("Cooperative concern scheduler stalled");return f.concerns.state()}
const record=f=>f.w.events(f.concerns.state().state.lastDecision-1,1)[0].evidence.cognitiveChoice;
test("idle population has no cognitive tasks; competing cues coalesce and rank jointly without own-effect feedback",()=>{
 const f=fixture({useCommitments:false});assert.equal(f.scheduler.advance(100n).activations,0);
 const a=write(f.w,99999999n,"ordinary"),b=write(f.w,99999999n,"ordinary"),c=write(f.w,99999999n,"urgent");
 const r=run(f,100n);assert.equal(r.state.opened,2);assert.equal(r.state.renewed,1);assert.equal(r.state.resolved,1);assert.equal(record(f).decision.selected,"c"+c.id+".resolve");assert.equal(record(f).offers.length,2);
 assert.ok(record(f).offers.some(o=>o.causes.includes(b.id)));assert.ok(!record(f).offers.some(o=>o.causes.includes(a.id)));assert.equal(f.concerns.concerns(99999999n)[0].cue.topic,"ordinary");
 run(f,101n);assert.equal(f.concerns.state().state.resolved,2);assert.equal(f.concerns.concerns(99999999n).length,0);assert.equal(f.concerns.state().state.opened,2);
 assert.equal(f.scheduler.advance(1000n).activations,0);
});
test("busy concerns persist until available; no blocked cognitive experience is fabricated",()=>{
 const f=fixture();assert.ok(f.commitments.acquire(0n,"work",10n));const e=write(f.w,0n,"urgent");run(f,0n);
 assert.equal(f.w.eventCount,1);assert.equal(f.concerns.state().state.blocked,1);assert.equal(f.concerns.concerns(0n)[0].nextAt,1n);
 run(f,1n);assert.equal(f.concerns.concerns(0n)[0].nextAt,3n);assert.equal(f.concerns.state().state.blocked,2);
 f.commitments.release(0n,"work");run(f,3n);assert.equal(f.concerns.state().state.resolved,1);assert.equal(f.concerns.replay(f.concerns.state().state.lastDecision).actor,0n);assert.ok(record(f).offers[0].causes.includes(e.id));assert.equal(f.commitments.canAcquire(0n,"work",1n),false);
 run(f,4n);assert.equal(f.commitments.owner(0n),null);
});
test("inaction backs off and finite lifetime or attempt budget retires unresolved concerns",()=>{
 const f=fixture({choose:()=>[],maxAttempts:3,lifetime:100n});write(f.w,0n,"ordinary");run(f,0n);assert.equal(record(f).decision.selected,null);assert.equal(f.commitments.owner(0n),null);
 run(f,3n);assert.equal(f.concerns.state().state.choices,3);assert.equal(f.concerns.state().state.exhausted,1);assert.equal(f.concerns.concerns(0n).length,0);assert.equal(f.scheduler.advance(100n).activations,0);
 const g=fixture({choose:()=>[],lifetime:2n});write(g.w,0n,"urgent");run(g,2n);assert.equal(g.concerns.state().state.expired,1);assert.equal(g.concerns.state().state.choices,2);
});
test("renewal resets retry frontier; cap rejection is explicit and older sources do not open historical concerns",()=>{
 const w=world();write(w,1n,"historical");w.advanceLifecycle(1n);const f=fixture({w,maxPerActor:1,maxActors:1,choose:()=>[]});
 write(w,0n,"ordinary");write(w,0n,"urgent");write(w,2n,"ordinary");run(f,1n);
 assert.equal(f.concerns.state().state.opened,1);assert.equal(f.concerns.state().state.overflow,2);assert.equal(f.concerns.concerns(1n).length,0);
 run(f,2n);assert.equal(f.concerns.concerns(0n)[0].attempts,2);const fresh=write(w,0n,"ordinary");run(f,2n);
 const r=f.concerns.concerns(0n)[0];assert.equal(r.source,fresh.id);assert.equal(r.attempts,1);assert.equal(r.renewedAt,2n);assert.equal(r.openedAt,1n);assert.equal(r.nextAt,3n);
});
test("bounded preparation, pending concerns and active shared attention restore across ordinary and cooperative budgets",()=>{
 let pages=0;const a=fixture({settle:()=>false,prepare:()=>++pages>2});write(a.w,0n,"ordinary");write(a.w,1n,"urgent");run(a,0n);
 assert.equal(a.concerns.state().state.choices,2);assert.equal(pages,4);assert.equal(a.concerns.state().active.length,2);
 const sp=a.scheduler.checkpoint(),wp=a.w.checkpoint(),b=fixture({w:MacroWorld.fromCheckpoint(wp),settle:()=>false});b.scheduler.restoreCheckpoint(sp);
 assert.deepEqual(a.concerns.state(),b.concerns.state());run(a,3n,7);cooperative(b,3n);assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.deepEqual(a.concerns.state(),b.concerns.state());
 const c=fixture({w:MacroWorld.fromCheckpoint(wp),policy:"changed"});assert.throws(()=>c.scheduler.restoreCheckpoint(sp),/Incompatible concern checkpoint/);
 const bad=structuredClone(sp);bad.rules.find(x=>x.id==="shared.cognitive-concerns.test-concerns").state.actors[0].rows[0].cue.topic="forged";
 const d=fixture({w:MacroWorld.fromCheckpoint(wp),settle:()=>false});assert.throws(()=>d.scheduler.restoreCheckpoint(bad),/Invalid concern source checkpoint/);
});
test("paged journal continuation checkpoint preserves pending actor work and never double-processes sources",()=>{
 const a=fixture({useCommitments:false});write(a.w,0n,"ordinary");write(a.w,0n,"urgent");a.scheduler.advance(0n,{budget:1});assert.equal(a.concerns.state().state.continuing,true);
 const sp=a.scheduler.checkpoint(),wp=a.w.checkpoint(),b=fixture({w:MacroWorld.fromCheckpoint(wp),useCommitments:false});b.scheduler.restoreCheckpoint(sp);
 run(a,2n,7);run(b,2n);assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.equal(a.concerns.state().state.resolved,2);
});

test("tracked capacity includes settled actors with unreleased channels and is freed only at release",()=>{
 const f=fixture({maxActors:1,duration:3n});write(f.w,0n,"ordinary");run(f,0n);assert.equal(f.concerns.state().state.resolved,1);assert.equal(f.concerns.state().actors.length,0);assert.equal(f.concerns.state().active.length,1);
 write(f.w,1n,"urgent");run(f,0n);assert.equal(f.concerns.state().state.overflow,1);assert.equal(f.concerns.state().state.opened,1);
 const sp=f.scheduler.checkpoint(),wp=f.w.checkpoint(),g=fixture({w:MacroWorld.fromCheckpoint(wp),maxActors:1,duration:3n});g.scheduler.restoreCheckpoint(sp);
 for(const x of [f,g]){run(x,3n);write(x.w,1n,"urgent");run(x,3n);assert.equal(x.concerns.state().state.resolved,2);assert.equal(x.concerns.state().state.opened,2)}
 assert.deepEqual(f.w.checkpoint(),g.w.checkpoint());assert.deepEqual(f.scheduler.checkpoint(),g.scheduler.checkpoint());
});
test("choice width bounds each ranking while additional cues receive later turns",()=>{
 const f=fixture({choiceWidth:2,useCommitments:false});for(const cue of ["a","b","urgent","d","e"])write(f.w,0n,cue);
 run(f,0n);assert.equal(record(f).offers.length,2);assert.equal(f.concerns.state().state.resolved,1);
 run(f,1n);assert.equal(record(f).offers.length,2);assert.equal(f.concerns.state().state.resolved,2);
 run(f,8n);assert.equal(f.concerns.state().state.resolved,5);assert.equal(f.concerns.concerns(0n).length,0);assert.equal(f.concerns.state().state.opened,5);
});
