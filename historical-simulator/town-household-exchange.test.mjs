import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";

const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const town=(dailyLife,checkpoint=null)=>createAgencyTown({corpus,dailyLife,checkpoint,controls:{households:4,days:4},
 // Isolate the value of asking from repeated checking or recall, not
 // the actual response, attention, trust, or intake authorities.
 informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n}});
const event=(t,id)=>t.world.events(id-1,1)[0];
const decision=t=>t.world.events().find(e=>e.evidence?.cognitiveChoice?.actor===0n&&e.evidence.cognitiveChoice.selectedOperation==="he.navigation.prepare-inquiry");
const response=t=>t.world.events().find(e=>{const d=e.evidence?.localExpressionDecision;return d?.actor===1n&&d.phase==="response"&&d.decision.selected==="report"});
const signal=(t,expression)=>t.world.events().filter(e=>e.evidence?.localSignal?.expression===expression&&e.evidence.localSignal.recipient===0n&&e.evidence.localSignal.phase!=="transmission");
const appraisal=(t,expression)=>t.world.events().find(e=>e.evidence?.navigationReport?.actor===0n&&e.evidence.navigationReport.expression===expression);
const ownedIntake=(t,source)=>t.world.events().find(e=>[e.evidence?.typedMemory,e.evidence?.beliefEvidence].some(r=>r?.actor===0n&&r.sourceEvent===source));
function selectedQuestion(t){
 const q=decision(t);assert.ok(q,"expected independently selected household question");
 const d=q.evidence.cognitiveChoice,o=d.offers.find(o=>o.id===d.decision.selected);
 assert.equal(o.input.person,1n);
 assert.deepEqual(o.view.alternative.source,{kind:"person",person:1n,credibility:{score:700000n,samples:0},alreadyAttributed:false});
 const debits=t.world.events().filter(e=>e.activityId==="activity.effort-choice.v1"&&e.evidence.decision===q.id);
 assert.equal(debits.length,1);
 assert.equal(debits[0].evidence.change.before-debits[0].evidence.change.after,1n);
 return q;
}
function received(t){
 const r=response(t);assert.ok(r,"expected respondent's independently selected report");
 const expression=r.evidence.localExpressionDecision.expression;
 assert.ok(expression);return expression;
}
function cooperative(t,at){while(!t.scheduler.advance(at,{budget:1}).complete){}}

test("available household listener appraises and independently retains actual attributed speech across in-flight restore",()=>{
 const options={restEvery:24n},a=town(options);
 a.scheduler.advance(8n);const q=selectedQuestion(a);
 assert.ok(a.agency.concerns.pendingInquiries().some(r=>r.actor===0n&&r.state.phase==="response"));
 const b=town(options,a.checkpoint()),effort=a.ledger.effortState(0n).available;
 a.scheduler.advance(9n);cooperative(b,9n);assert.deepEqual(b.checkpoint(),a.checkpoint());
 const expression=received(a),chain=signal(a,expression);
 assert.deepEqual(chain.map(e=>e.evidence.localSignal.phase),["exposure","perception","interpretation"]);
 assert.ok(a.agency.concerns.pendingInquiries().some(r=>r.actor===0n&&r.state.phase==="appraisal"));
 const c=town(options,a.checkpoint());
 a.scheduler.advance(10n);cooperative(b,10n);cooperative(c,10n);
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(c.checkpoint(),a.checkpoint());
 const report=appraisal(a,expression);assert.ok(report);assert.equal(report.evidence.navigationReport.status,"accepted");
 const r=projectAcceptedNavigationReport(a.world,a.agency.reports.configuration(),report.id,0n);
 assert.equal(r.reporter,1n);assert.equal(r.observer,1n);assert.equal(r.attribution,"named");
 assert.equal(r.values.observedAt,event(a,r.origin).at);assert.ok(r.values.observedAt<report.at);
 assert.equal(event(a,r.origin).ranges[0].start,1n);
 assert.ok(report.causes.includes(chain.at(-1).id));
 const intake=ownedIntake(a,report.id);assert.ok(intake,"accepted speech must have a selected retention effect");
 assert.ok(intake.causes.includes(report.id));
 if(intake.evidence.typedMemory){
  const m=a.agency.memory.projectEncoding(0n,intake.id);
  assert.equal(m.content.observer,1n);assert.equal(m.content.reporter,1n);assert.equal(m.content.observedAt,r.values.observedAt);
 }else{
  a.agency.beliefs.projectIngestion(0n,intake.id);
  const m=intake.evidence.beliefEvidence.claim;
  assert.equal(m.origin,r.origin);assert.equal(m.observedAt,r.values.observedAt);
 }
 assert.equal(a.ledger.effortState(0n).available,effort);
 assert.equal(selectedQuestion(a).id,q.id);
});

test("ordinary ranked rest can occupy the asker at reply delivery without acquiring information",()=>{
 const options={restEvery:8n},a=town(options);
 a.scheduler.advance(8n);selectedQuestion(a);
 const b=town(options,a.checkpoint()),effort=a.ledger.effortState(0n).available;
 a.scheduler.advance(9n);cooperative(b,9n);assert.deepEqual(b.checkpoint(),a.checkpoint());
 const expression=received(a),chain=signal(a,expression);
 assert.deepEqual(chain.map(e=>e.evidence.localSignal.phase),["exposure"]);
 const rest=a.world.events().find(e=>e.activityId==="activity.effort-rest.v1"&&e.at===9n&&e.evidence.change.actor===0n&&e.evidence.change.kind==="rest-start");
 assert.ok(rest,"expected a selected, actually committed rest");
 assert.ok(rest.id<chain[0].id);assert.equal(a.ledger.effortState(0n).busy.kind,"rest");
 assert.equal(a.ledger.effortState(0n).available,effort);
 a.scheduler.advance(10n);cooperative(b,10n);assert.deepEqual(b.checkpoint(),a.checkpoint());
 assert.equal(appraisal(a,expression),undefined);
 assert.deepEqual(signal(a,expression).map(e=>e.evidence.localSignal.phase),["exposure"]);
});

test("private household opening observation cannot change the asker's prospective question view",()=>{
 const a=town({restEvery:24n}),b=town({restEvery:24n,householdObservations:false});
 for(const t of [a,b])t.scheduler.advance(8n);
 const view=t=>{const d=selectedQuestion(t).evidence.cognitiveChoice;return d.offers.find(o=>o.id===d.decision.selected).view.alternative};
 assert.deepEqual(view(a),view(b));
 for(const t of [a,b])t.scheduler.advance(9n);
 assert.ok(response(a));assert.equal(response(b),undefined);
 assert.ok(b.world.events().some(e=>e.evidence?.localExpressionDecision?.actor===1n&&e.evidence.localExpressionDecision.phase==="response"&&e.evidence.localExpressionDecision.decision.selected==="refuse"));
});
