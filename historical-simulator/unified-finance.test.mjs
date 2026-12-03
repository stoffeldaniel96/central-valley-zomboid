import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
const options={financial:true,recovery:true,adaptive:true,temporal:true,allocation:true,negotiation:true,unified:true};
test("unified retailer has no standalone procurement, credit or automatic repayment activations",()=>{
 const a=createReferenceEconomy(options);a.scheduler.advance(17n);
 assert.equal(a.ledger.recurringAgreement(a.expenses[1]).recognized,1);
 const cp=a.scheduler.checkpoint();
 assert.ok(!cp.rules.some(r=>["merchant.procure","merchant.credit-procure"].includes(r.id)));
 assert.ok(!cp.explicit.some(t=>t.rule==="finance.recurring"&&t.payload.kind==="pay"&&t.payload.config.agreement===a.expenses[1]));
 assert.equal(cp.rules.filter(r=>r.id.startsWith("finance.capital-allocation.")).length,3);
});
test("authoritative credit preview is side-effect free and does not issue a claim",()=>{
 const a=createReferenceEconomy(options);a.scheduler.advance(16n);
 const proposal={procurement:"wholesale",quantity:1n,buyer:1n,seller:2n,unit:"cash.unit",delay:24n},rev=a.world.revision,before=a.world.checkpoint(),exposure=a.ledger.creditPosition("wholesale");
 const p=a.ledger.previewCreditProcurement(proposal,{expectedRevision:rev});
 assert.equal(p.feasible,true);assert.equal(p.terms.principal,1n);assert.deepEqual(a.world.checkpoint(),before);assert.deepEqual(a.ledger.creditPosition("wholesale"),exposure);
});
test("unified financial encounters preserve cash, goods, obligations and checkpoint replay",()=>{
 for(const disruption of [false,true])assert.ok(Object.values(runReferenceEconomy({...options,disruption}).final.checks).every(Boolean));
 const a=createReferenceEconomy(options);a.scheduler.advance(171n);const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
 assert.equal(a.ledger.recurringAgreement(a.expenses[1]).recognized,28);
 const events=a.world.events(),ticks=new Set();
 for(const e of events){
  const r=e.evidence?.request;
  if(e.interactionId==="economy.procurement.v1"||e.interactionId==="economy.credit-procurement.v1"||e.interactionId==="economy.obligation-extension.v1"||e.interactionId==="economy.repayment.v1"&&r?.offer?.buyer===1n){
   assert.ok([17n,18n,19n].includes(e.at%24n));assert.ok(!ticks.has(e.at));ticks.add(e.at);
  }
 }
 assert.ok(ticks.size>0);
});

// A bounded force must retain meaningful marginal relief above its old
// normalization scale; a financial shock must not become a permanent stall.
test("unified liquidity recovers after the three-day production interruption",()=>{
 const normal=runReferenceEconomy(options).final;
 assert.equal(normal.consumed,56n);assert.equal(normal.paid,140n);assert.equal(normal.allOutstanding,0n);
 const {weeks,final}=runReferenceEconomy({...options,disruption:true});
 assert.deepEqual(weeks.map(x=>x.consumed),[14n,22n,36n,50n]);
 assert.equal(final.produced,50n);assert.equal(final.paid,125n);assert.equal(final.allOutstanding,6n);
 assert.equal(final.tradeCredit.issued,0n);assert.ok(Object.values(final.checks).every(Boolean));
});
