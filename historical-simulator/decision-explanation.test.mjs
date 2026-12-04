import test from "node:test";
import assert from "node:assert/strict";
import {createAgencyReference} from "./persistent-agency-reference.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {inspectDecisionExplanation} from "./citizen-inspection.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
import {explainDecision} from "./decision-explanation.mjs";
import {MacroWorld} from "./macro-world.mjs";
const range=a=>[{start:a,end:a+1n}];
const record=(w,id,actor=0n,evidence={},causes=[])=>w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:id,template:"human",state:"susceptible",ranges:range(actor),reason:"Historical reference occurrence",evidence,causes});
const fresh=()=>new MacroWorld({id:"historical-reference",count:2n,initialState:"susceptible"});
const profile=s=>{const p=JSON.parse(s.configurationKey());p.scope=p.scope.map(r=>({start:BigInt(r.start),end:BigInt(r.end)}));return p};
test("exact recorded model replay explains score contributions, source and rejected choices independently of future state",()=>{
 const a=createAgencyReference(),h=new CitizenHistory({world:a.world});a.scheduler.advance(1n);
 const x=h.explainDecision({actor:0n,eventId:2});assert.equal(x.classification,"verified-model-replay");assert.equal(x.selected,"recover");
 const r=x.alternatives.find(c=>c.id==="recover"),w=x.alternatives.find(c=>c.id==="work");
 assert.ok(Math.abs(r.path[0].channels.find(c=>c.channel==="recovery").contribution-0.2)<1e-12);
 assert.ok(Math.abs(r.score-0.2)<1e-12);assert.ok(Math.abs(w.score-0.125)<1e-12);assert.ok(Math.abs(w.margin-0.075)<1e-12);
 assert.equal(x.context.sources[0].eventId,1);assert.equal(x.context.sources[0].actorParticipation,true);
 assert.equal(x.boundary.through,1);assert.equal(x.observation.value,700000n);
 a.scheduler.advance(13n);const cp=a.world.checkpoint();assert.deepEqual(h.explainDecision({actor:0n,eventId:2}),x);assert.deepEqual(a.world.checkpoint(),cp);
 const no=h.explainDecision({actor:1n,eventId:7});assert.equal(no.classification,"verified-model-replay");assert.equal(no.selected,null);assert.ok(no.alternatives.every(c=>!c.eligible));
 assert.throws(()=>h.explainDecision({actor:1n,eventId:2}),/did not participate/);
 const deferred=h.explainDecision({actor:0n,eventId:2,workBudget:0});assert.equal(deferred.classification,"recorded-ranking");assert.equal(deferred.replayStatus,"work-budget");
});
test("compact older records remain explainable without claiming exact replay",()=>{
 const a=createAgencyReference({captureReplay:false});a.scheduler.advance(1n);
 const x=explainDecision(a.world,{actor:0n,eventId:2});assert.equal(x.classification,"recorded-ranking");assert.equal(x.replayStatus,"not-recorded");assert.equal(x.selected,"recover");assert.ok(x.alternatives.every(c=>c.path.every(s=>s.forces===undefined)));
});
test("pre-event reconstruction respects same-tick occurrence order and rejects use of later history",()=>{
 const a=createAgencyReference();a.scheduler.advance(13n);const s=new PersistentModelState(a.world,profile(a.state));
 assert.throws(()=>s.measureBefore("strain",range(0n),2),/stop immediately/);
 assert.equal(s.sync({budget:1,through:1}).complete,true);
 const before=s.measureBefore("strain",range(0n),2);assert.equal(before.asOf,1n);assert.equal(before.segments[0].value,700000n);
 assert.throws(()=>s.measure("strain",range(0n)),/synchronized/);
 s.sync({budget:1,through:2});const sameTick=s.measureBefore("strain",range(0n),3);assert.equal(sameTick.asOf,1n);assert.equal(sameTick.segments[0].value,300000n);
 assert.throws(()=>s.measureBefore("strain",range(0n),2),/stop immediately/);assert.throws(()=>s.sync({through:1}),/frontier/);
});
test("unrecorded historical acts allow alternative conditional explanations, not retroactive certainty",()=>{
 const a=createAgencyReference();a.scheduler.advance(1n);const input=a.world.events(1,1)[0].evidence.decision.replay,w=fresh();
 record(w,"reference.adverse");w.advanceLifecycle(1n);record(w,"historical.recovery",0n,{},[1]);record(w,"later.event");
 const x=explainDecision(w,{actor:0n,eventId:2});assert.equal(x.classification,"recorded-occurrence-context-only");assert.equal(x.selected,null);
 const other=structuredClone(input);other.opening.quantities.strain=0n;other.graph.initial.strain=0n;other.graph.actions.find(a=>a.id==="recover").delta.strain=0n;
 const hypotheses=[{id:"with-strain",assumptions:["The prior exposure was appraised as high strain"],sourceEvents:[1],input},{id:"without-strain",assumptions:["The same exposure caused no strain"],sourceEvents:[1],input:other}];
 const before=w.checkpoint(),r=explainDecision(w,{actor:0n,eventId:2,observedChoice:"recover",hypotheses});
 assert.equal(r.classification,"retrospective-hypotheses");assert.equal(r.selected,null);assert.equal(r.hypotheses[0].selected,"recover");assert.equal(r.hypotheses[0].matchesInterpretedChoice,true);assert.equal(r.hypotheses[1].selected,"work");assert.equal(r.hypotheses[1].matchesInterpretedChoice,false);
 assert.deepEqual(w.checkpoint(),before);
 assert.throws(()=>explainDecision(w,{actor:0n,eventId:2,hypotheses:[{...hypotheses[0],sourceEvents:[3]}]}),/hypothesis/);
 assert.throws(()=>explainDecision(w,{actor:0n,eventId:2,hypotheses:[{...hypotheses[0],assumptions:[]}]}),/hypothesis/);
 assert.equal(explainDecision(w,{actor:0n,eventId:2,hypotheses,workBudget:0}).hypotheses[0].status,"work-budget");
});
test("recorded replay mismatch fails closed instead of rewriting the past",()=>{
 const a=createAgencyReference();a.scheduler.advance(1n);const e=a.world.events(1,1)[0],w=fresh();record(w,"reference.adverse");w.advanceLifecycle(1n);
 const altered=structuredClone(e.evidence);altered.decision.candidates.find(c=>c.id==="recover").score+=0.01;
 record(w,"historical.recovery",0n,altered,[1]);assert.throws(()=>explainDecision(w,{actor:0n,eventId:2}),/replay mismatch/);
});

test("transport pins actor and revision, bounds work, and leaves world unchanged",()=>{
 const a=createAgencyReference();a.scheduler.advance(13n);const h=new CitizenHistory({world:a.world,branch:"reference"}),token={generation:1,branch:"reference",time:a.world.time,revision:a.world.revision};
 const before=a.world.checkpoint(),r=inspectDecisionExplanation(h,token,{id:"0",eventId:"2",revision:String(token.revision),generation:"1"});
 assert.equal(r.explanation.classification,"verified-model-replay");assert.equal(r.explanation.selected,"recover");assert.deepEqual(a.world.checkpoint(),before);
 assert.throws(()=>inspectDecisionExplanation(h,token,{id:"0",eventId:"2",generation:"2"}),/Stale/);
 assert.throws(()=>inspectDecisionExplanation(h,token,{id:"0",eventId:"2",workBudget:"65537"}),/work budget/);
 assert.throws(()=>inspectDecisionExplanation(h,token,{id:"1",eventId:"2"}),/did not participate/);
});
