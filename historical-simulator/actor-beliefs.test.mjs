import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {chooseBeliefRevision,replayBeliefRevisionChoice} from "./belief-revision-choice.mjs";
import {ActorBeliefs,installActorBeliefs} from "./actor-beliefs.mjs";
const U=1000000n,predicate="reference.stock-state",subject={site:"market",commodity:"grain"},binding="reference.test.stock-observation";
// Test-only categorical source binding. The production ledger has no
// implicit resource oracle or dependency on this fixture's domain.
const predicates=[{id:predicate,version:1,subject:{site:"id",commodity:"id"},values:["scarce","adequate","surplus"]}],sources=[{id:binding,version:1,predicate,configuration:{version:1},read(world,{actor,event}){if(event.activityId!=="test.stock-observation"||event.assessment)throw Error("Not a stock observation");const d=event.evidence.stock;return {subject:d.subject,value:d.value,confidence:d.confidence,observedAt:event.at,origin:event.id,lineage:d.lineage,details:{}}}}];
function fixture({world,policy={}}={}){if(!world)world=new MacroWorld({id:"belief-test",count:3n,initialState:"susceptible"});const beliefs=new ActorBeliefs({world,predicates,sources,...policy});return {world,beliefs}}
function sync(f,budget=1){while(!f.beliefs.sync({budget}).complete){}}
const cur=f=>({expectedRevision:f.world.revision});
const observe=(f,value,lineage="sensor.a",confidence=U,actor=0n)=>f.world.recordParticipation({...cur(f),region:"world",activityId:"test.stock-observation",template:"human",state:"susceptible",ranges:[{start:actor,end:actor+1n}],reason:"Test stock observation",evidence:{stock:{subject,value,confidence,lineage}}});
const ingest=(f,e,actor=0n)=>{sync(f);return f.beliefs.ingest({actor,binding,sourceEvent:e.id,...cur(f)})};
const inspect=(f,actor=0n)=>{sync(f);return f.beliefs.inspect({actor,predicate,subject,...cur(f)})};
const evaluate=(f,actor=0n)=>{sync(f);return f.beliefs.evaluate({actor,predicate,subject,...cur(f)})};
test("categorical beliefs distinguish absence, corroboration, contest and independent actor ownership",()=>{
 const f=fixture();assert.equal(inspect(f).status,"unknown");const x=observe(f,"scarce","sensor.a",600000n);const a=ingest(f,x).event;assert.equal(inspect(f).value,"scarce");
 assert.equal(ingest(f,x).status,"duplicate-origin");assert.equal(inspect(f).scores[0].support,600000n);assert.throws(()=>ingest(f,x,1n),/not actor-owned/);
 const b=ingest(f,observe(f,"adequate","sensor.b",600000n)).event;assert.equal(inspect(f).status,"contested");
 const c=ingest(f,observe(f,"scarce","sensor.c",600000n)).event;const supported=inspect(f);assert.equal(supported.value,"scarce");assert.equal(supported.scores[0].support,840000n);assert.equal(inspect(f,1n).status,"unknown");
 const result=evaluate(f);assert.deepEqual(result.causes,[a.id,b.id,c.id]);assert.equal(result.evidence.beliefEvaluation.result.value,"scarce");assert.equal(f.beliefs.stats().activeLineages,3);
});
test("newer observation supersedes correlated lineage and old observation cannot silently return",()=>{
 const f=fixture(),old=observe(f,"scarce"),a=ingest(f,old).event;f.world.advanceLifecycle(1n);
 const fresh=observe(f,"surplus"),b=ingest(f,fresh).event;assert.equal(inspect(f).value,"surplus");assert.deepEqual(b.causes,[a.id,fresh.id]);assert.equal(ingest(f,old).status,"superseded-observation");
 assert.equal(f.beliefs.stats().activeLineages,1);assert.throws(()=>f.beliefs.revise({actor:0n,evidence:a.id,confidence:0n,retained:false,reason:"withdraw",...cur(f)}),/Invalid belief revision/);
});
test("revision can cite owned contrary evidence, withdraw and restore, not invent additional source confidence",()=>{
 const f=fixture(),a=ingest(f,observe(f,"scarce","sensor.a",800000n)).event,b=ingest(f,observe(f,"adequate","sensor.b",800000n)).event,foreign=ingest(f,observe(f,"adequate","sensor.b",U,1n),1n).event;
 assert.equal(inspect(f).status,"contested");assert.throws(()=>f.beliefs.revise({actor:0n,evidence:a.id,confidence:U,retained:true,reason:"inflate",...cur(f)}),/Invalid belief revision/);
 assert.throws(()=>f.beliefs.revise({actor:0n,evidence:a.id,confidence:0n,retained:false,reason:"distrust",contextEvents:[foreign.id],...cur(f)}),/actor-owned/);
 const r=f.beliefs.revise({actor:0n,evidence:a.id,confidence:0n,retained:false,reason:"distrust",contextEvents:[b.id],...cur(f)});assert.deepEqual(r.causes,[a.id,b.id]);assert.equal(inspect(f).value,"adequate");
 assert.equal(f.beliefs.revise({actor:0n,evidence:r.id,confidence:0n,retained:false,reason:"unchanged",...cur(f)}),null);
 const restored=f.beliefs.revise({actor:0n,evidence:r.id,confidence:800000n,retained:true,reason:"restored-trust",...cur(f)});assert.ok(restored);assert.equal(inspect(f).status,"contested");assert.equal(inspect(f,1n).value,"adequate");
});
test("time-dependent appraisal is read-only, expires without deleting historical evaluation",()=>{
 const f=fixture({policy:{halfLife:10n,maximumAge:20n,minimumSupport:400000n}});ingest(f,observe(f,"adequate"));const e=evaluate(f);f.world.advanceLifecycle(10n);const before=f.world.checkpoint();
 assert.equal(inspect(f).scores[0].support,500000n);assert.deepEqual(f.world.checkpoint(),before);f.world.advanceLifecycle(21n);assert.equal(inspect(f).status,"unknown");assert.equal(inspect(f).evidence[0].weight,0n);assert.equal(f.world.events(e.id-1,1)[0].evidence.beliefEvaluation.result.value,"adequate");
});
test("bounded lineage work and configurable strongest aggregation do not silently add support",()=>{
 const f=fixture({policy:{maxLineages:2,combination:"strongest"}});ingest(f,observe(f,"adequate","sensor.a",600000n));ingest(f,observe(f,"adequate","sensor.b",600000n));const extra=observe(f,"adequate","sensor.c",U);assert.equal(ingest(f,extra).status,"lineage-limit");assert.equal(inspect(f).scores[0].support,600000n);assert.equal(f.beliefs.stats().activeLineages,2);
});
test("historical evaluation replay and checkpoint profile pin retain exact source and revised state",()=>{
 const f=fixture(),a=ingest(f,observe(f,"adequate","sensor.a",800000n)).event;evaluate(f);f.beliefs.revise({actor:0n,evidence:a.id,confidence:500000n,retained:true,reason:"discount",...cur(f)});evaluate(f);
 const copy=fixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});sync(copy,1);assert.deepEqual(inspect(copy),inspect(f));assert.deepEqual(copy.world.checkpoint(),f.world.checkpoint());assert.deepEqual(copy.beliefs.stats(),f.beliefs.stats());
 const scheduler=new ActivationScheduler({world:f.world});installActorBeliefs(scheduler,{predicates,sources});const cp=scheduler.checkpoint(),wp=f.world.checkpoint(),b=new ActivationScheduler({world:MacroWorld.fromCheckpoint(wp)});installActorBeliefs(b,{predicates,sources});b.restoreCheckpoint(cp);assert.deepEqual(b.checkpoint(),cp);
 const changed=new ActivationScheduler({world:MacroWorld.fromCheckpoint(wp)});installActorBeliefs(changed,{predicates,sources,combination:"strongest"});assert.throws(()=>changed.restoreCheckpoint(cp),/Incompatible belief profile/);
});

const motive={version:1,id:"reappraisal",forces:[{id:"clarity",metric:"clarity",unit:"ratio",channel:"clarity",lower:1,scale:1},{id:"preference",metric:"preference",unit:"ratio",channel:"preference",lower:1,scale:1}],activation:[{force:"clarity",above:0},{force:"preference",above:0}],tradeoff:{channelWeights:{clarity:1,preference:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
function competing(f){const a=ingest(f,observe(f,"scarce","sensor.a",800000n)).event,b=ingest(f,observe(f,"adequate","sensor.b",800000n)).event;return {a,b,candidates:[{id:"withdraw-scarce",evidence:a.id,confidence:0n,retained:false,reason:"counterevidence",contextEvents:[b.id]},{id:"withdraw-adequate",evidence:b.id,confidence:0n,retained:false,reason:"counterevidence",contextEvents:[a.id]}]}}
const appraisal=({alternatives},preferred,decline=false)=>({initial:{clarity:0n,preference:0n},metrics:{clarity:{quantity:"clarity",unit:"ratio",scale:1n},preference:{quantity:"preference",unit:"ratio",scale:1n}},resources:[],motivation:motive,limits,candidates:alternatives.map(p=>({id:p.id,costs:{},delta:decline?{}:{clarity:p.after.status==="supported"?1n:0n,preference:p.after.value===preferred?1n:0n}}))});
test("ranked belief reappraisal considers counterfactual effects without changing reality or unselected evidence",()=>{
 const f=fixture(),{a,b,candidates}=competing(f),before=f.world.checkpoint(),preview=f.beliefs.previewRevision({actor:0n,...Object.fromEntries(Object.entries(candidates[0]).filter(([k])=>k!=="id")),...cur(f)});
 assert.equal(preview.before.status,"contested");assert.equal(preview.after.value,"adequate");assert.deepEqual(f.world.checkpoint(),before);
 const result=chooseBeliefRevision({world:f.world,beliefs:f.beliefs,actor:0n,profile:"reference.reappraisal",candidates,...cur(f),appraise:x=>appraisal(x,"adequate")});
 assert.equal(result.decision.selected,"withdraw-scarce");assert.equal(result.revision.evidence.beliefEvidence.previous,a.id);assert.equal(inspect(f).value,"adequate");assert.deepEqual(result.record.causes,[a.id,b.id,result.revision.id]);
 const saved=f.world.checkpoint(),replay=replayBeliefRevisionChoice(f.world,result.record.id);assert.deepEqual(replay.decision,result.decision);assert.equal(replay.revision,result.revision.id);assert.deepEqual(f.world.checkpoint(),saved);
 const copy=fixture({world:MacroWorld.fromCheckpoint(saved)});assert.deepEqual(inspect(copy),inspect(f));
});
test("same counterevidence permits different motivated revisions or no revision at all",()=>{
 for(const preferred of ["scarce","adequate"]){const f=fixture(),{candidates}=competing(f);const r=chooseBeliefRevision({world:f.world,beliefs:f.beliefs,actor:0n,profile:"preference",candidates,...cur(f),appraise:x=>appraisal(x,preferred)});assert.equal(inspect(f).value,preferred);assert.equal(r.decision.selected,preferred==="scarce"?"withdraw-adequate":"withdraw-scarce")}
 const f=fixture(),{candidates}=competing(f),n=f.world.eventCount,r=chooseBeliefRevision({world:f.world,beliefs:f.beliefs,actor:0n,profile:"decline",candidates,...cur(f),appraise:x=>appraisal(x,null,true)});
 assert.equal(r.revision,null);assert.equal(r.decision.selected,null);assert.equal(inspect(f).status,"contested");assert.equal(f.world.eventCount,n+1);assert.equal(replayBeliefRevisionChoice(f.world,r.record.id).revision,null);
});
test("unchanged and foreign revision alternatives never enter motivational ranking",()=>{
 const f=fixture(),{a}=competing(f);const unchanged={id:"unchanged",evidence:a.id,confidence:800000n,retained:true,reason:"unchanged",contextEvents:[]};
 const r=chooseBeliefRevision({world:f.world,beliefs:f.beliefs,actor:0n,profile:"unchanged",candidates:[unchanged],...cur(f),appraise:x=>{assert.equal(x.alternatives.length,0);return appraisal(x,null)}});
 assert.equal(r.revision,null);assert.equal(r.decision.selected,null);sync(f);
 assert.throws(()=>chooseBeliefRevision({world:f.world,beliefs:f.beliefs,actor:1n,profile:"foreign",candidates:[{...unchanged,retained:false}],...cur(f),appraise:()=>{throw Error("foreign appraisal invoked")}}),/Invalid belief revision preview/);
});
