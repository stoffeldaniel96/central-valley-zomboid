import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";

const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url),"utf8")));
const town=options=>createAgencyTown({controls:{households:4,days:4},corpus,...options});
const at=(t,n)=>t.world.events(n-1,1)[0];
const joint=(t,actor)=>at(t,t.competition.decision(actor).jointEvent).evidence.cognitiveChoice;
const work="employment:0-grower",shop="household.provision:3-grocer",inspect="he.navigation.inspect-connection";
function beforeAdmission(){
 const t=town();
 for(let n=0;n<100&&!t.competition.decision(0n);n++)t.scheduler.advance(1n,{budget:1});
 assert.equal(t.competition.decision(0n).selected,work);
 assert.equal(t.commitments.owner(0n),null);
 return t;
}
function cooperative(t,target){
 for(let n=0;n<50000;n++)if(t.scheduler.advanceCooperative(target,{workBudget:1,reconcileBatch:1,planBatch:1}).complete)return;
 assert.fail("Town did not settle");
}
function close(t,region,id="route-open"){
 t.world.setCondition({region,id,value:false,reason:"Unseen closure after opening observation"});
}
test("one resident chooses a paid commute while another goes shopping in the same town",()=>{
 const t=town();t.scheduler.advance(1n);
 const worker=joint(t,0n),buyer=joint(t,3n);
 assert.equal(worker.decision.selected,work);
 assert.equal(buyer.decision.selected,shop);
 for(const d of [worker,buyer]){
  assert.equal(d.selectedOperation,"he.activity.departure-intent");
  assert.deepEqual(d.result,{status:"pending-admission",effect:null});
  assert.equal(t.commitments.owner(d.actor),d.decision.selected);
  assert.equal(t.ledger.effortState(d.actor).available,12n);
  assert.deepEqual(d.input.resources,["cash","time","effort"]);
  const options=d.decision.candidates;
  assert.ok(options.some(c=>c.id.startsWith("employment:")&&c.eligible&&c.path.length>=2));
  assert.ok(options.some(c=>c.id.startsWith("household.provision:")&&c.eligible&&c.costs.cash>0n));
  assert.ok(options.some(c=>c.id.endsWith(".inspect.route")&&c.eligible&&c.costs.time===1n&&c.costs.effort===2n));
  assert.ok(options.some(c=>c.id.endsWith(".recall.route")&&c.eligible));
  for(const o of d.offers.filter(o=>o.operation===d.selectedOperation)){
   assert.equal(o.input.actor,d.actor);
   assert.equal(options.find(c=>c.id===o.id).costs.time,o.input.duration);
  }
  const id=t.competition.decision(d.actor).jointEvent;
  assert.deepEqual(t.agency.concerns.replay(id).decision,d.decision);
  assert.equal(t.agency.concerns.concerns(d.actor)[0].attempts,1);
 }
 assert.equal(t.competition.decision(1n),null);
 const a=t.competition.decision(0n).jointEvent,b=t.competition.decision(3n).jointEvent;
 t.scheduler.advance(6n);
 const events=t.world.events();
 const commute=events.find(e=>e.movementId==="employment.commute.v1"&&e.causes.includes(a));
 const trip=events.find(e=>e.movementId==="household.provisioning-travel.v1"&&e.causes.includes(b));
 const production=events.find(e=>e.flowId==="town.production.grower"&&e.causes.includes(commute.id));
 assert.ok(events.some(e=>e.interactionId==="economy.repayment.v1"&&e.causes.includes(production.id)));
 assert.ok(events.some(e=>e.interactionId==="economy.merchant-checkout.v1"&&e.causes.includes(trip.id)));
 assert.equal(t.ledger.account("cash.0").balance,6n);
 assert.equal(t.world.resource("home-002","pantry").amount,1n);
});
test("uncertainty can displace a shift, but an unaffordable survey cannot",()=>{
 const t=town({confidence:250000n});t.scheduler.advance(1n);
 const d=joint(t,0n);
 assert.equal(d.selectedOperation,inspect);
 assert.equal(t.commitments.owner(0n),"shared:channel-commitments");
 assert.equal(t.ledger.effortState(0n).available,10n);
 assert.equal(at(t,d.result.effect).evidence.discovery.edge,"approach.home-000");
 assert.equal(t.world.locate(0n).region,"home-000");
 assert.equal(t.agency.concerns.replay(t.competition.decision(0n).jointEvent).result.effect,d.result.effect);
 t.scheduler.advance(7n);
 assert.equal(t.ledger.serviceContract(t.contracts[0].id).credited,0);
 assert.equal(t.ledger.account("cash.0").balance,3n);
 const g=town({confidence:250000n,capacity:1n});g.scheduler.advance(1n);
 const x=joint(g,0n);
 assert.equal(x.decision.candidates.find(c=>c.id.endsWith(".inspect.route")).reason,"insufficient-opening-resource");
 assert.equal(x.decision.selected,work);
 assert.equal(g.ledger.effortState(0n).available,1n);
});
test("hidden closures leave joint alternatives and forecasts intact but prevent admission without a fallback",()=>{
 const a=town(),b=town();
 close(b,"market","work-grower");close(b,"home-002");
 for(const t of [a,b])t.scheduler.advance(1n);
 for(const actor of [0n,3n]){
  const x=joint(a,actor),y=joint(b,actor);
  assert.deepEqual(x.offers,y.offers);
  assert.deepEqual(x.input.graph,y.input.graph);
  assert.deepEqual(x.decision,y.decision);
  assert.equal(b.commitments.owner(actor),null);
  assert.equal(b.world.locate(actor).region,b.layout.homes.find(h=>h.actor===actor).home);
 }
 b.scheduler.advance(6n);
 assert.equal(b.ledger.serviceContract(b.contracts[0].id).credited,0);
 assert.equal(b.ledger.account("cash.3").balance,7n);
});
test("a changed personal forecast between selection and activation invalidates the intent",()=>{
 const t=beforeAdmission();
 // A new local observation followed by actual actor-owned ingestion
 // changes the expected route value despite a physically reopened road.
 close(t,"home-000");
 const {discovery,beliefs}=t.agency;
 while(!discovery.sync({budget:64}).complete){}
 const e=discovery.observe({actor:0n,node:"home-000",edge:"approach.home-000",mode:"walk",expectedRevision:t.world.revision});
 while(!beliefs.sync({budget:64}).complete){}
 beliefs.ingest({actor:0n,binding:"he.belief.navigation-firsthand",sourceEvent:e.id,expectedRevision:t.world.revision});
 t.world.setCondition({region:"home-000",id:"route-open",value:true,reason:"Reopened without a new observation"});
 t.scheduler.advance(1n);
 assert.equal(t.competition.decision(0n).selected,work);
 assert.equal(t.commitments.owner(0n),null);
 assert.ok(t.agency.routeExpectation(0n)<5000);
 assert.equal(t.world.locate(0n).region,"home-000");
});
test("mid-decision checkpoint rejects substituted choices, missing witnesses, foreign actors and changed profiles",()=>{
 const checkpoint=beforeAdmission().checkpoint();
 for(const change of [d=>d[0].selected=shop,d=>delete d[0].jointEvent,d=>d[0].actor=3n,d=>d[0].projections[0].projection.score=99,d=>d.length=0]){
  const copy=structuredClone(checkpoint);
  change(copy.scheduler.rules.find(r=>r.id==="activity.competition").state.decisions);
  assert.throws(()=>town({checkpoint:copy}),/joint activity/);
 }
 assert.throws(()=>town({checkpoint,confidence:500000n}),/awareness profile/);
 assert.throws(()=>town({checkpoint,inspectionCost:4n}),/concern checkpoint/);
});
test("four recurring days reproduce exactly from a pending intention with one cooperative work unit",()=>{
 const t=beforeAdmission(),b=town({checkpoint:t.checkpoint()});
 t.scheduler.advance(24n);cooperative(b,24n);
 assert.deepEqual(b.checkpoint(),t.checkpoint());
 const first=townSummary(t);
 assert.equal(first.households[0].consumed,2n);
 assert.equal(first.households[0].balance,2n);
 const admission=t.world.events().find(e=>e.at>0n&&e.evidence?.beliefEvidence?.actor===0n&&e.evidence.beliefEvidence.kind==="ingest");
 assert.ok(admission);
 assert.ok(at(t,admission.evidence.beliefEvidence.sourceEvent).at<admission.at);
 t.scheduler.advance(96n);cooperative(b,96n);
 assert.deepEqual(b.checkpoint(),t.checkpoint());
 const result=townSummary(t);
 assert.deepEqual(townSummary(b),result);
 assert.ok(result.households[0].jobs[0].shifts>1);
 assert.ok(result.households.every(h=>h.consumed>0n));
 assert.ok(result.paid>first.paid&&result.wholesale>first.wholesale);
 assert.ok(Object.values(result.checks).every(Boolean));
});
test("the first work edge rejects a substituted resident's pending decision",()=>{
 const t=town();t.scheduler.advance(1n);
 const saved=t.checkpoint();
 const edge=saved.scheduler.explicit.find(task=>task.rule==="employment"&&task.key==="edge:0-grower");
 assert.equal(edge.payload.last,t.competition.decision(0n).jointEvent);
 edge.payload.last=t.competition.decision(3n).jointEvent;
 const b=town({checkpoint:saved});
 assert.throws(()=>b.scheduler.advance(2n),/joint activity witness/);
 assert.equal(b.world.locate(0n).region,"home-000");
});
test("a physical-only departure after the initial choice still forecasts from retained knowledge",()=>{
 const a=town(),b=town();
 for(const t of [a,b])t.scheduler.advance(10n);
 close(b,"home-000");
 for(const t of [a,b])t.scheduler.advance(11n);
 const decision=a.competition.decision(0n);
 assert.ok(decision.selected.startsWith("household.provision:"));
 assert.equal(decision.jointEvent,undefined);
 assert.deepEqual(decision,b.competition.decision(0n));
 assert.equal(a.world.locate(0n).region,"market");
 assert.equal(b.world.locate(0n).region,"home-000");
});
