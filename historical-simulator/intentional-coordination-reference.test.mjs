import test from "node:test";
import assert from "node:assert/strict";
import {createCoordinationReference} from "./intentional-coordination-reference.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
const events=(w,id)=>w.events().filter(e=>(e.activityId??e.interactionId??e.movementId)===id);
test("motivated visit leads to actual encounter, independently assented arrangement and later execution",()=>{
 const r=createCoordinationReference();r.scheduler.advance(3n);
 assert.equal(r.world.locate(0n).region,"venue");
 const visit=events(r.world,"reference.intentional-visit")[0];
 assert.equal(visit.at,2n);
 assert.equal(r.arrangements.get("meeting.0").status,"agreed");
 assert.equal(r.intentions.get(0n,"seek-contact").status,"formed");
 assert.equal(events(r.world,"reference.arranged-conversation").length,0);
 assert.equal(r.commitments.owner(0n),null);assert.equal(r.commitments.owner(1n),null);
 const proposal=events(r.world,"agency.arrangement-message.v1")[0];
 assert.ok(proposal.causes.includes(proposal.evidence.arrangementTransition.perception.eventId));
 const appraise=events(r.world,"agency.arrangement-appraisal.v1")[0].evidence.arrangementAppraisal;
 assert.equal(appraise.actor,1n);assert.deepEqual(rankIndividualChoices(appraise.basis.input),appraise.basis.result);
 r.scheduler.advance(12n);
 assert.equal(r.arrangements.get("meeting.0").status,"completed");
 assert.equal(r.intentions.get(0n,"seek-contact").status,"fulfilled");
 const actual=events(r.world,"reference.arranged-conversation");
 assert.equal(actual.length,1);assert.equal(actual[0].at,5n);
 assert.ok(actual[0].causes.includes(r.arrangements.get("meeting.0").agreementEvent));
 for(const c of actual[0].evidence.choices)assert.deepEqual(rankIndividualChoices(c.basis.input),c.basis.result);
 assert.equal(r.world.total,2n);
 assert.equal(r.commitments.owner(0n),null);
});
test("refusal, changed preference and absent counterpart block actual performance independently",()=>{
 for(const [mode,status] of [["decline","declined"],["cancel","cancelled"],["miss","missed"]]){
  const r=createCoordinationReference({mode});r.scheduler.advance(12n);
  assert.equal(r.arrangements.get("meeting.0").status,status);
  assert.equal(r.intentions.get(0n,"seek-contact").status,"abandoned");
  assert.equal(events(r.world,"reference.arranged-conversation").length,0);
  if(mode==="cancel"){
   assert.equal(r.arrangements.get("meeting.0").cancelledBy,1n);
   const fatigue=events(r.world,"reference.coordination-fatigue")[0];
   const refusal=events(r.world,"agency.arrangement-execution-appraisal.v1").find(e=>e.evidence.arrangementExecutionAppraisal.actor===1n);
   assert.ok(refusal.causes.includes(fatigue.id));assert.equal(refusal.evidence.arrangementExecutionAppraisal.basis.observation.anchor.event,fatigue.id);
   assert.equal(refusal.evidence.arrangementExecutionAppraisal.basis.result.selected,"rest");
   const earlier=events(r.world,"agency.arrangement-appraisal.v1")[0].evidence.arrangementAppraisal;
   assert.equal(earlier.basis.result.selected,"contact");
  }
 }
});
test("failed communication retains intention; retry uses restored channel and a new encounter",()=>{
 const r=createCoordinationReference({mode:"retry"});r.scheduler.advance(3n);
 assert.equal(r.intentions.get(0n,"seek-contact").attempts,1);
 assert.equal(r.intentions.get(0n,"seek-contact").lastAttempt.outcome,"failed");
 assert.equal(r.arrangements.active(0n).length,0);
 r.scheduler.advance(12n);
 assert.equal(r.arrangements.get("meeting.1").status,"completed");
 assert.equal(r.intentions.get(0n,"seek-contact").attempts,2);
 assert.equal(r.intentions.get(0n,"seek-contact").status,"fulfilled");
 assert.equal(events(r.world,"reference.arranged-conversation").length,1);
});
test("budgeted scheduler restoration preserves the whole coordination history across every mode",()=>{
 for(const mode of ["cooperate","decline","cancel","miss","retry","unfulfilled"]){
  const a=createCoordinationReference({mode}),b=createCoordinationReference({mode});
  a.scheduler.advance(12n);b.scheduler.advance(3n);
  const cp=b.checkpoint(),c=createCoordinationReference({mode,checkpoint:cp});
  let done=false;for(let j=0;j<1000&&!done;j++)done=c.scheduler.advance(12n,{budget:1}).complete;
  assert.ok(done);assert.deepEqual(c.checkpoint(),a.checkpoint());
  assert.deepEqual(c.intentions.get(0n,"seek-contact"),a.intentions.get(0n,"seek-contact"));
  assert.deepEqual(c.arrangements.get(mode==="retry"?"meeting.1":"meeting.0"),a.arrangements.get(mode==="retry"?"meeting.1":"meeting.0"));
 }
});

test("actual performance is not automatically fulfillment of the motivating intention",()=>{
 const r=createCoordinationReference({mode:"unfulfilled"});r.scheduler.advance(5n);
 assert.equal(r.arrangements.get("meeting.0").status,"completed");
 assert.equal(r.intentions.get(0n,"seek-contact").status,"formed");
 const outcome=events(r.world,"agency.intention-outcome.v1")[0];
 assert.equal(outcome.evidence.intentionOutcome.fulfilled,false);
 assert.equal(events(r.world,"reference.arranged-conversation").length,1);
 r.scheduler.advance(12n);assert.equal(r.intentions.get(0n,"seek-contact").status,"abandoned");
});

test("directed search creates both contacts without passive encounters; arrangement does not guarantee attendance",()=>{
 for(const [mode,status] of [["cooperate","completed"],["decline","declined"],["cancel","cancelled"],["miss","missed"],["retry","completed"]]){
  const r=createCoordinationReference({mode,contactMode:"directed"});r.scheduler.advance(12n);
  const id=mode==="retry"?"meeting.1":"meeting.0";
  assert.equal(r.arrangements.get(id).status,status);
  assert.equal(events(r.world,"reference.spatial-encounter.v1").length,0);
  assert.ok(events(r.world,"agency.contact-search-start.v1").length>=1);
  assert.ok(events(r.world,"agency.directed-contact.v1").length>=1);
  assert.equal(events(r.world,"reference.arranged-conversation").length,status==="completed"?1:0);
  if(mode==="miss")assert.ok(events(r.world,"agency.contact-search-result.v1").some(e=>e.evidence.contactSearchResult.outcome==="not-found"));
  assert.equal(r.commitments.owner(0n),null);
 }
});
test("directed coordination restores in flight before initial contact and agreed execution contact",()=>{
 for(const boundary of [2n,4n]){
  const options={contactMode:"directed"},a=createCoordinationReference(options),b=createCoordinationReference(options);
  a.scheduler.advance(boundary);a.scheduler.advance(12n);b.scheduler.advance(boundary);
  assert.ok(b.commitments.owner(0n));const c=createCoordinationReference({...options,checkpoint:b.checkpoint()});
  while(!c.scheduler.advance(12n,{budget:1}).complete){}
  assert.deepEqual(c.checkpoint(),a.checkpoint());
  assert.equal(c.arrangements.get("meeting.0").status,"completed");
 }
});
