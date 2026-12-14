import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installCognitiveEvents} from "./cognitive-events.mjs";
const motivation={version:1,id:"event-motive",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
const world=()=>new MacroWorld({id:"cognitive-events-test",count:100000000n,initialState:"susceptible"});
const cur=w=>({expectedRevision:w.revision});
function write(w,actor,value,activityId="test.concern"){return w.recordAssessment({...cur(w),region:"world",activityId,template:"human",state:"susceptible",ranges:[{start:actor,end:actor+1n}],reason:"Test cognitive event",evidence:{value}})}
const operations=[{id:"test.internal",version:1,configuration:{version:1},execute({world,actor,input}){const e=write(world,actor,input.value,"test.cognitive-effect");return {status:"applied",effect:e.id}},verify({world,input,result}){const e=world.events(result.effect-1,1)[0];return e?.activityId==="test.cognitive-effect"&&e.evidence.value===input.value&&result.status==="applied"}}];
function fixture({w=world(),from=0,profile="event-model",pageSize=1,useCommitments=true,prepare=()=>true}={}){
 const scheduler=new ActivationScheduler({world:w}),commitments=useCommitments?installActivityCommitments(scheduler):null;
 const router=installCognitiveEvents(scheduler,{id:"test-router",from,operations,triggerProfile:profile,activities:["test.concern"],pageSize,commitments,channels:["attention"],duration:2n,prepare,
 discover:({event})=>event.evidence.value==="ignore"?[]:[{id:"think",operation:"test.internal",input:{value:event.evidence.value},view:{value:event.evidence.value},causes:[event.id]}],
 appraise:({alternatives,trigger})=>({initial:{goal:0n},metrics:{goal:{quantity:"goal",unit:"ratio",scale:1n}},resources:[],motivation,limits,candidates:alternatives.map(o=>({id:o.id,costs:{},delta:o.view.value==="decline"?{}:{goal:1n}}))})});
 return {w,scheduler,router,commitments};
}
function run(f,target,budget=1){let i=0,r;do{r=f.scheduler.advance(target,{budget});if(++i>10000)throw Error("Event router stalled")}while(!r.complete);return f.router.state()}
function cooperative(f,target){let i=0,r;do{r=f.scheduler.advanceCooperative(target,{maxUnits:1,reconcileBatch:1,planBatch:1});if(++i>10000)throw Error("Cooperative event router stalled")}while(!r.complete);return f.router.state()}
test("revision-only event wake admits new exact-person concerns, not periodic population scans or own effects",()=>{
 const f=fixture({useCommitments:false});const idle=f.scheduler.advance(100n);assert.equal(idle.activations,0);assert.equal(f.router.state().cursor,0);
 const e=write(f.w,99999999n,"first"),a=run(f,100n);assert.equal(a.choices,1);assert.equal(a.cursor,f.w.eventCount);assert.equal(f.router.replay(a.lastDecision).actor,99999999n);
 assert.ok(f.w.events(a.lastDecision-1,1)[0].causes.includes(e.id));
 const before=f.w.effectRevision;write(f.w,1n,"second");assert.equal(f.w.effectRevision,before);const b=run(f,100n);assert.equal(b.choices,2);assert.equal(b.cursor,f.w.eventCount);
 const quiet=f.scheduler.advance(1000n);assert.equal(quiet.activations,0);assert.equal(f.router.state().choices,2);
});
test("legacy effect-only planned blocking is unchanged while opt-in revision wake is pinned",()=>{
 const w=world(),s=new ActivationScheduler({world:w});let legacy=0,opt=0;
 function register(s,revision=true){s.register({id:"legacy",plan:({time})=>[{key:"k",at:time}],execute:()=>{legacy++},saveState:()=>null,loadState:()=>{}});s.register({id:"revision",wakeOnRevision:revision,plan:({time})=>[{key:"k",at:time}],execute:()=>{opt++},saveState:()=>null,loadState:()=>{}})}
 register(s);s.advance(0n);assert.equal(legacy,1);assert.equal(opt,1);
 write(w,0n,"ignored");s.advance(0n);assert.equal(legacy,1);assert.equal(opt,2);
 const cp=s.checkpoint(),copy=new ActivationScheduler({world:MacroWorld.fromCheckpoint(w.checkpoint())});register(copy,false);assert.throws(()=>copy.restoreCheckpoint(cp),/Incompatible saved rule/);
});
test("attention commitment blocks competing cognition and whole-person activities while allowing distinct channels",()=>{
 const f=fixture(),a=write(f.w,0n,"first");const s=run(f,0n);assert.equal(s.choices,1);assert.deepEqual(s.active,[{actor:0n,due:2n}]);
 assert.equal(f.commitments.canAcquire(0n,"physical",1n),false);assert.equal(f.commitments.canAcquireChannels(0n,"reading",1n,["attention"]),false);assert.equal(f.commitments.canAcquireChannels(0n,"walking",1n,["locomotion"]),true);
 assert.equal(f.commitments.acquireChannels(0n,"walking",1n,["locomotion"]),true);write(f.w,0n,"second");write(f.w,1n,"third");const r=run(f,0n);assert.equal(r.blocked,1);assert.equal(r.choices,2);
 f.commitments.releaseChannels(0n,"walking");run(f,2n);assert.equal(f.commitments.owner(0n),null);assert.equal(f.commitments.owner(1n),null);assert.deepEqual(f.router.state().active,[]);
});
test("whole-person commitments and protected windows block transient concerns; inaction reserves no attention",()=>{
 const f=fixture();assert.equal(f.commitments.acquire(0n,"work",10n),true);f.commitments.protect({actor:1n,owner:"work",first:0n,every:10n,duration:3n,until:20n});
 write(f.w,0n,"blocked");write(f.w,1n,"protected");write(f.w,2n,"decline");const s=run(f,0n);assert.equal(s.blocked,2);assert.equal(s.choices,1);assert.equal(f.router.replay(s.lastDecision).decision.selected,null);assert.equal(f.commitments.owner(2n),null);assert.deepEqual(s.active,[]);
});
test("old or irrelevant events do not create retrospective cognitive actions and empty preparation remains read-only",()=>{
 const w=world();write(w,0n,"old");w.advanceLifecycle(1n);let attempts=0;const f=fixture({w,useCommitments:false,prepare:()=>++attempts>2});
 write(w,0n,"ignore");write(w,0n,"new");const s=run(f,1n);assert.equal(s.expired,1);assert.equal(s.choices,1);assert.equal(s.matched,1);assert.equal(attempts,4);assert.equal(s.cursor,w.eventCount);
});
test("active shared attention and bounded continuation restore exactly across scheduler budgets",()=>{
 const a=fixture();write(a.w,0n,"first");write(a.w,1n,"second");run(a,0n);
 const cp=a.scheduler.checkpoint(),wp=a.w.checkpoint(),b=fixture({w:MacroWorld.fromCheckpoint(wp)});b.scheduler.restoreCheckpoint(cp);
 assert.deepEqual(a.router.state(),b.router.state());assert.deepEqual(a.commitments.checkpoint(),b.commitments.checkpoint());
 write(a.w,0n,"busy");write(b.w,0n,"busy");run(a,2n,7);cooperative(b,2n);assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.router.state(),b.router.state());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
 const c=fixture({w:MacroWorld.fromCheckpoint(wp),profile:"changed"});assert.throws(()=>c.scheduler.restoreCheckpoint(cp),/Incompatible cognitive event profile/);
});
test("mid-page continuation checkpoint resumes once without duplicate effects",()=>{
 const a=fixture({useCommitments:false});write(a.w,0n,"first");write(a.w,1n,"second");a.scheduler.advance(0n,{budget:1});assert.equal(a.router.state().continuing,true);
 const cp=a.scheduler.checkpoint(),wp=a.w.checkpoint(),b=fixture({w:MacroWorld.fromCheckpoint(wp),useCommitments:false});b.scheduler.restoreCheckpoint(cp);
 run(a,0n,7);run(b,0n,1);assert.equal(a.router.state().choices,2);assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
});
