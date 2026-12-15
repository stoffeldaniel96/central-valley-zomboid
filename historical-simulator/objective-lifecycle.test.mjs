import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {chooseCognitiveOperation,replayCognitiveChoice} from "./cognitive-cycle.mjs";
import {createObjectiveLifecycle,objectiveTransitionAllowed} from "./objective-lifecycle.mjs";
const activityId="test.objective-disposition",evidenceKey="objective",actor=0n;
const operations={deferred:"test.defer",abandoned:"test.abandon",readopted:"test.readopt"};
const world=()=>new MacroWorld({id:"objective-lifecycle-test",count:3n,initialState:"susceptible"});
const write=(w,a,activityId,evidence,causes=[])=>w.recordAssessment({expectedRevision:w.revision,region:"world",activityId,template:"human",state:"susceptible",ranges:[{start:a,end:a+1n}],reason:"Reference objective lifecycle",causes,evidence});
const get=(w,id)=>w.events(id-1,1)[0];
function fixture(w=world(),kind="employment"){
 const verify=(a,input,result,at)=>{
  const e=get(w,result.effect),v=e.evidence.objective;
  return e.at===at&&v?.actor===a&&v.source===input.source&&v.boundary===input.boundary&&v.goal===input.goal&&v.kind===kind&&v.status===result.status;
 };
 const lifecycle=createObjectiveLifecycle({world:w,activityId,evidenceKey,operations,identity:v=>[v.kind,v.goal],verifyEffect:verify});
 const registry=Object.entries(operations).map(([status,id])=>({id,version:1,configuration:{version:1,kind},execute({actor,input,at}){
  const state=lifecycle.state(actor,[kind,input.goal]);
  if(!objectiveTransitionAllowed(state,status,input.boundary))throw Error("Invalid objective transition");
  const e=write(w,actor,activityId,{objective:{version:1,actor,kind,...input,status,until:status==="deferred"?at+4n:null}},[input.source]);
  return {status,effect:e.id};
 },verify({actor,input,result,at}){return result.status===status&&verify(actor,input,result,at)}}));
 const appraise=({alternatives})=>({initial:{goal:0n},metrics:{goal:{quantity:"goal",unit:"ratio",scale:1n}},resources:[],
  motivation:{version:1,id:"objective-test",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}},
  limits:{horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:16},candidates:alternatives.map(o=>({id:o.id,costs:{},delta:{goal:1n}}))});
 function choose(status,goal,source){
  return chooseCognitiveOperation({world:w,actor,profile:"test.objectives",operations:registry,expectedRevision:w.revision,
   discover:()=>[{id:"review",operation:operations[status],input:{goal,source,boundary:source},view:{goal},causes:[source]}],appraise});
 }
 return {w,lifecycle,registry,choose,state:(goal,options)=>lifecycle.state(actor,[kind,goal],options)};
}
test("generic objective lifecycle projects deferral expiry without inventing need satisfaction or a journal event",()=>{
 const f=fixture(),s=write(f.w,actor,"test.source",{reason:"work unavailable"}),r=f.choose("deferred","job-a",s.id);
 const e=r.result.effect,cp=f.w.checkpoint();
 assert.deepEqual(f.state("job-a"),{status:"deferred",event:e,boundary:s.id,until:4n});
 assert.equal(f.state("job-a",{at:4n}).status,"active");
 assert.equal(f.state("job-b").status,"active");
 assert.equal(f.state("job-a",{before:e+1}).status,"active");
 assert.equal(f.state("job-a",{before:r.record.id+1}).status,"deferred");
 assert.equal(objectiveTransitionAllowed(f.state("job-a",{at:4n}),"deferred",s.id),false);
 assert.equal(objectiveTransitionAllowed(f.state("job-a",{at:4n}),"deferred",r.record.id),true);
 assert.deepEqual(f.w.checkpoint(),cp);
});
test("generic non-navigation objectives retain abandonment and selected re-adoption across exact history reconstruction",()=>{
 const f=fixture(),s=write(f.w,actor,"test.source",{reason:"work unavailable"}),a=f.choose("abandoned","job-a",s.id);
 const q=write(f.w,actor,"test.source",{reason:"new offer"}),b=f.choose("readopted","job-a",q.id);
 assert.equal(f.state("job-a").status,"active");assert.equal(f.state("job-a").event,b.result.effect);
 assert.equal(f.state("job-a",{before:q.id}).status,"abandoned");
 assert.equal(f.state("job-a",{before:q.id}).event,a.result.effect);
 const restored=fixture(MacroWorld.fromCheckpoint(f.w.checkpoint()));
 assert.deepEqual(restored.state("job-a"),f.state("job-a"));
 assert.deepEqual(replayCognitiveChoice(restored.w,b.record.id,restored.registry).result,b.result);
 assert.equal(objectiveTransitionAllowed(restored.state("job-a"),"readopted",q.id),false);
 assert.equal(restored.state("job-b").status,"active");
});
test("objective lifecycle rejects unselected effect and foreign or fabricated disposition witnesses",()=>{
 const f=fixture(),s=write(f.w,actor,"test.source",{}),a=f.choose("abandoned","job-a",s.id),e=get(f.w,a.result.effect);
 assert.throws(()=>f.lifecycle.verifyDisposition(e,1n),/disposition/);
 assert.throws(()=>f.lifecycle.verifyDisposition({...e,evidence:{objective:{...e.evidence.objective,goal:"job-b"}}},actor),/disposition/);
 const forged=write(f.w,actor,activityId,{objective:{version:1,actor,kind:"employment",goal:"job-a",source:s.id,boundary:s.id,status:"readopted",until:null}},[s.id]);
 write(f.w,actor,"test.unrelated",{});
 assert.throws(()=>f.lifecycle.verifyDisposition(forged,actor),/Unselected/);
 assert.throws(()=>f.state("job-a"),/Unselected/);
});
test("generic objective transition contract distinguishes active, deferred and abandoned identity states",()=>{
 const active={status:"active",boundary:null},deferred={status:"deferred",boundary:1},abandoned={status:"abandoned",boundary:1};
 assert.equal(objectiveTransitionAllowed(active,"abandoned",1),true);
 assert.equal(objectiveTransitionAllowed(active,"readopted",1),false);
 assert.equal(objectiveTransitionAllowed(deferred,"abandoned",2),false);
 assert.equal(objectiveTransitionAllowed(deferred,"deferred",2),false);
 assert.equal(objectiveTransitionAllowed(abandoned,"readopted",2),true);
 assert.equal(objectiveTransitionAllowed(abandoned,"deferred",2),false);
 assert.equal(objectiveTransitionAllowed(abandoned,"abandoned",2),false);
 assert.equal(objectiveTransitionAllowed(active,"completed",1),false);
});

test("objective projection advances bounded pages, retains only disposition references and never rescans actor history",()=>{
 const f=fixture(),w=f.w;
 const s=write(w,actor,"test.source",{}),a=f.choose("abandoned","job-a",s.id);
 const q=write(w,actor,"test.source",{}),b=f.choose("readopted","job-a",q.id);
 const z=write(w,actor,"test.source",{}),c=f.choose("deferred","job-b",z.id);
 for(let i=0;i<103;i++)write(w,BigInt(i%3),"test.unrelated",{i});
 const restored=fixture(MacroWorld.fromCheckpoint(w.checkpoint())),rw=restored.w,L=restored.lifecycle;
 rw.entityHistory=()=>{throw Error("Objective projection used a full actor-history scan")};
 const before=rw.checkpoint();
 assert.deepEqual(L.stats(),{cursor:0,actors:0,identities:0,dispositions:0});
 const first=L.sync({budget:1});assert.deepEqual(first,{cursor:1,complete:false,work:1});
 let work=first.work,steps=1;
 for(;;){const step=L.sync({budget:7});assert.ok(step.work<=7);work+=step.work;steps++;if(step.complete)break;assert.ok(steps<1000);}
 assert.equal(work,rw.eventCount);
 assert.deepEqual(L.stats(),{cursor:rw.eventCount,actors:1,identities:2,dispositions:3});
 assert.equal(restored.state("job-a").event,b.result.effect);
 assert.equal(restored.state("job-b").event,c.result.effect);
 assert.equal(restored.state("job-a",{before:a.record.id+1}).status,"abandoned");
 assert.equal(restored.state("job-a",{before:a.result.effect+1}).status,"active");
 assert.deepEqual(L.latest(actor).map(e=>e.id),[c.result.effect,b.result.effect]);
 assert.deepEqual(L.latest(actor,{before:b.result.effect+1}).map(e=>e.id),[a.result.effect]);
 assert.equal(L.state(1n,["employment","job-a"]).status,"active");
 assert.deepEqual(L.sync({budget:1}),{cursor:rw.eventCount,complete:true,work:0});
 assert.deepEqual(rw.checkpoint(),before);
 const later=write(rw,2n,"test.unrelated",{suffix:true});
 assert.deepEqual(L.sync({budget:1}),{cursor:later.id,complete:true,work:1});
 assert.deepEqual(L.stats(),{cursor:later.id,actors:1,identities:2,dispositions:3});
});
test("partial objective prefixes do not index later events or admit an effect before its cognitive decision",()=>{
 const f=fixture(),s=write(f.w,actor,"test.source",{}),a=f.choose("abandoned","job-a",s.id);
 const r=fixture(MacroWorld.fromCheckpoint(f.w.checkpoint())),L=r.lifecycle;
 assert.equal(r.state("job-a",{before:s.id+1}).status,"active");
 assert.deepEqual(L.stats(),{cursor:s.id,actors:0,identities:0,dispositions:0});
 assert.equal(r.state("job-a",{before:a.result.effect+1}).status,"active");
 assert.deepEqual(L.stats(),{cursor:a.result.effect,actors:1,identities:1,dispositions:1});
 assert.equal(r.state("job-a",{before:a.record.id+1}).status,"abandoned");
 assert.equal(L.stats().cursor,a.record.id);
 assert.equal(r.state("job-a",{before:a.result.effect+1}).status,"active");
 assert.equal(L.stats().cursor,a.record.id);
 assert.throws(()=>L.sync({budget:0}),/budget/);
 assert.throws(()=>L.sync({through:r.w.eventCount+1}),/frontier/);
 assert.throws(()=>L.state(actor,["employment","job-a"],{before:r.w.eventCount+2}),/boundary/);
});
