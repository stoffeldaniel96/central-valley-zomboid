import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
import {nextProvisioningEncounter} from "./household-journeys.mjs";
test("multiple authored encounter slots advance strictly without catch-up bursts",()=>{
 const c={firstAt:1n,departureEvery:24n,departureOffsets:[0n,10n,16n]};
 assert.deepEqual([1n,5n,11n,17n,22n,25n,35n].map(t=>nextProvisioningEncounter(c,t)),[11n,11n,17n,25n,25n,35n,41n]);
 assert.equal(nextProvisioningEncounter({...c,firstAt:100n},0n),100n);
 assert.equal(nextProvisioningEncounter({firstAt:1n,idleTicks:20n},5n),25n);
 assert.equal(nextProvisioningEncounter({firstAt:1n,departureEvery:24n},5n),25n);
});
const options={competitive:"individual",financial:true,recovery:true,adaptive:true,temporal:true,allocation:true,negotiation:true,unified:true};
test("financial and individual activity modes share the same actual household and accounts",()=>{
 const a=createReferenceEconomy(options);a.scheduler.advance(1n);
 const d=a.competition.decision(0n),work=d.projections.find(x=>x.id==="employment:work").projection,shop=d.projections.find(x=>x.id==="household.provision:shop").projection;
 assert.equal(d.complete,true);assert.equal(shop.costs.cash,4n);assert.equal(work.costs.time,9n);
 assert.equal(a.ledger.serviceContract(a.contract).rate,5n);
 assert.equal(a.commitments.owner(0n),d.selected);
 assert.ok(d.selected!==null);
 assert.equal(a.ledger.recurringAgreement(a.expenses[0]).debtor,0n);
 assert.equal(a.ledger.account("worker").balance,4n);
});
test("combined financial activity world preserves seven conservation checks in normal and disrupted runs",()=>{
 for(const disruption of [false,true]){
  const {weeks,final}=runReferenceEconomy({...options,disruption});
  assert.deepEqual(weeks.map(w=>w.consumed),disruption?[14n,22n,36n,50n]:[14n,28n,42n,56n]);
  assert.equal(final.consumed,disruption?50n:56n);assert.equal(final.paid,disruption?125n:140n);assert.equal(final.allOutstanding,disruption?6n:0n);assert.equal(final.expenses.length,2);
  assert.equal(final.tradeCredit.issued,0n);
  assert.ok(Object.values(final.checks).every(Boolean));
 }
});
test("combined reference restores active commitments and financial encounters deterministically",()=>{
 const a=createReferenceEconomy(options);a.scheduler.advance(1n);const b=createReferenceEconomy({checkpoint:a.checkpoint()});
 assert.deepEqual(a.competition.decision(0n),b.competition.decision(0n));
 a.scheduler.advance(168n);
 for(let i=0;i<1000&&b.scheduler.time<168n;i++)b.scheduler.advance(168n,{budget:3});
 b.scheduler.advance(168n);
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
