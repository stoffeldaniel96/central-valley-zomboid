import test from "node:test";
import assert from "node:assert/strict";
import {compilePsychology,referencePsychologyProfile,registerStressOperator} from "./psychology-reference.mjs";
import {createPsychologyReference} from "./psychology-agency-reference.mjs";
import {createBindingRegistry} from "./model-bindings.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
const neutral={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:500000n,neuroticism:500000n};
const inputs=()=>({scope:{seed:"test",world:"world",actor:0n},occurrence:"1",disposition:{...neutral},perception:{threat:800000n,control:200000n,goalCongruence:0n,socialSafety:1000000n},biological:{hunger:0n,thirst:0n,pain:0n,fatigue:0n,aversion:0n},behavior:null,conflict:{valueAction:0n,beliefInconsistency:0n}});
const range=actor=>[{start:actor,end:actor+1n}];
const sync=s=>{while(!s.sync({budget:10}).complete){}};
test("same perceived threat produces distinct modeled appraisals without trait determinism or hidden state",()=>{
 const p=compilePsychology(referencePsychologyProfile()),x=inputs(),y=inputs();
 x.disposition.neuroticism=1000000n;y.disposition.neuroticism=0n;
 const a=p.appraise(x),b=p.appraise(y);
 assert.equal(a.signals.threat,1000000n);assert.equal(b.signals.threat,360000n);
 assert.equal(a.impulses.stress,700000n);assert.equal(b.impulses.stress,252000n);
 assert.equal(a.impulses.valence,-375000n);assert.equal(b.impulses.valence,-55000n);assert.ok(a.impulses.arousal>b.impulses.arousal);
 assert.deepEqual(p.appraise(x),a);
 const control=structuredClone(x);control.perception.control=1000000n;assert.ok(p.appraise(control).impulses.stress<a.impulses.stress);
});
test("trait-incongruent effort, explicitly supplied cognitive conflict and biological impetus are separate contributions",()=>{
 const p=compilePsychology(referencePsychologyProfile()),x=inputs();x.perception.threat=0n;x.disposition.extraversion=100000n;
 x.behavior={demands:{extraversion:900000n},intensity:500000n};x.biological.pain=600000n;
 const a=p.appraise(x);assert.equal(a.signals.dispositionalEffort,400000n);assert.equal(a.signals.cognitiveConflict,0n);assert.equal(a.signals.biological,600000n);
 assert.equal(a.contributions.dispositionalEffort,100000n);assert.equal(a.contributions.biological,210000n);assert.equal(a.impulses.stress,310000n);
 x.conflict.valueAction=400000n;x.conflict.beliefInconsistency=200000n;const b=p.appraise(x);assert.equal(b.signals.cognitiveConflict,600000n);assert.equal(b.impulses.stress,610000n);
 const registry=createBindingRegistry();registerStressOperator(registry);registry.seal();assert.deepEqual(registry.resolve({id:"psychology.stress-compose",version:1},"operator").run(b.signals),{stress:b.impulses.stress});
});
test("stable dispositions and occurrence-keyed noise are bounded and independent of inspection order",()=>{
 const raw=referencePsychologyProfile();raw.noise="30000";const p=compilePsychology(raw),x=inputs(),scopes=Array.from({length:20},(_,i)=>({...x.scope,actor:BigInt(i)}));
 const a=scopes.map(p.dispositions),b=[...scopes].reverse().map(p.dispositions).reverse();assert.deepEqual(a,b);
 assert.ok(a.every(v=>Object.values(v).every(n=>n>=0n&&n<=1000000n)));assert.ok(new Set(a.map(v=>String(v.extraversion))).size>1);
 const results=Array.from({length:20},(_,i)=>p.appraise({...x,occurrence:String(i+1)}));assert.ok(results.every(r=>r.variation>=-30000n&&r.variation<=30000n));assert.ok(new Set(results.map(r=>String(r.variation))).size>1);
 raw.noise="0";const d=p.definition();d.noise="0";assert.deepEqual(p.appraise(x),results[0]);
});
test("psychology profile and explicit perception fail closed on missing or out-of-range inputs",()=>{
 const p=compilePsychology(referencePsychologyProfile());
 for(const change of [x=>delete x.biological.pain,x=>x.perception.threat=1000001n,x=>x.conflict.valueAction=-1n,x=>x.behavior={demands:{unknown:1n},intensity:1n},x=>x.disposition.openness="500000"]){const x=inputs();change(x);assert.throws(()=>p.appraise(x))}
 const bad=referencePsychologyProfile();bad.stressWeights.threat="1000001";assert.throws(()=>compilePsychology(bad));
});
test("same committed exposure yields actor-specific stress/affect, different actual decisions and exact replay",()=>{
 const a=createPsychologyReference(),w=a.world;assert.equal(w.eventCount,3);
 const [exposure,high,low]=w.events();assert.deepEqual(high.causes,[exposure.id]);assert.deepEqual(low.causes,[exposure.id]);
 sync(a.state);assert.equal(a.state.measure("stress",range(0n)).segments[0].value,700000n);assert.equal(a.state.measure("stress",range(1n)).segments[0].value,252000n);
 assert.equal(a.state.measure("valence",range(0n)).segments[0].value,-375000n);
 a.scheduler.advance(1n);const decisions=w.events().filter(e=>e.evidence?.decision);assert.equal(decisions.length,2);
 const [d0,d1]=decisions;assert.equal(d0.evidence.decision.selected,"recover");assert.equal(d1.evidence.decision.selected,"work");
 assert.equal(d0.evidence.decision.observation.value,612500n);assert.equal(d1.evidence.decision.observation.value,220500n);assert.deepEqual(d0.causes,[high.id]);assert.ok(d1.causes.includes(low.id));
 const h=new CitizenHistory({world:w}),explanation=h.explainDecision({actor:0n,eventId:d0.id});assert.equal(explanation.classification,"verified-model-replay");assert.deepEqual(explanation.context.sources.map(s=>s.eventId),[exposure.id,high.id]);
 a.scheduler.advance(5n);assert.equal(w.events().filter(e=>e.evidence?.decision?.actor===0n).at(-1).evidence.decision.selected,"work");
 const cp=a.checkpoint(),b=createPsychologyReference({checkpoint:cp});a.scheduler.advance(13n);let complete=false;for(let i=0;i<100&&!complete;i++)complete=b.scheduler.advance(13n,{budget:1}).complete;assert.ok(complete);
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.equal(w.resource("world","raw").amount+w.resource("world","finished").amount,4n);
 sync(a.state);sync(b.state);assert.deepEqual(a.state.measure("valence",[{start:0n,end:2n}]),b.state.measure("valence",[{start:0n,end:2n}]));
 assert.deepEqual(h.explainDecision({actor:0n,eventId:d0.id}),explanation);
});
test("actor-scoped feedback rejects mismatched actors and broadcast without applying partial changes",()=>{
 const profile={version:1,id:"test",template:"human",scope:range(0n),fields:[{id:"stress",initial:"0",operator:{version:1,id:"s",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"linear",rate:"0"},feedback:[{id:"f",kind:"activity",mechanism:"test.appraisal",rolePrefix:"actor",operation:"impulse",amountField:"stress"}]}]};
 for(const [rs,actor] of [[range(0n),1n],[[{start:0n,end:2n}],0n]]){
  const w=new MacroWorld({id:"invalid",count:2n,initialState:"susceptible"}),state=new PersistentModelState(w,profile);
  w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"test.appraisal",template:"human",state:"susceptible",ranges:rs,reason:"Test invalid feedback",evidence:{temporalFeedback:{version:1,model:"test",actor,values:{stress:500000n}}}});
  assert.throws(()=>state.sync(),/actor-scoped/);assert.equal(state.stats().cursor,0);assert.equal(state.stats().fields[0].segments,0);
 }
});

test("appraisal facts are actor-scoped and replayable from the historical causal chain",()=>{
 const a=createPsychologyReference();a.scheduler.advance(1n);const w=a.world,h=new CitizenHistory({world:w});
 for(const actor of [0n,1n]){
  const page=h.page({actor}),indexed=h.indexedPage({actor});assert.deepEqual(page.rows,indexed.rows);
  const facts=page.rows.flatMap(r=>r.facts.filter(f=>f.kind==="psychological-appraisal"));assert.equal(facts.length,1);assert.equal(facts[0].actor,actor);assert.equal(facts[0].sourceEvent,1);assert.equal(facts[0].classification,"committed-model-appraisal");
  const e=w.events().find(e=>e.evidence?.decision?.actor===actor),x=h.explainDecision({actor,eventId:e.id});
  const appraisals=x.context.sources.filter(s=>s.appraisal).map(s=>s.appraisal);assert.equal(appraisals.length,1);assert.equal(appraisals[0].actor,actor);assert.equal(appraisals[0].classification,"verified-reference-appraisal-replay");assert.deepEqual(appraisals[0].result,facts[0].result);
 }
 const before=w.checkpoint();h.explainDecision({actor:0n,eventId:4});assert.deepEqual(w.checkpoint(),before);
});
