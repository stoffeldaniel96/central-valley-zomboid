import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
import {nextProvisioningEncounter,normalizeJourney} from "./household-journeys.mjs";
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

test("bounded flexible provisioning windows preserve strict future sampling and authored periodic gaps",()=>{
 const c={id:"window",binding:{household:{home:"home",index:0n},buyer:1n,merchant:"shop",delivery:{region:"home",stock:"pantry"}},
  requirements:{version:1,source:"test",unit:"food",horizonPeriods:1n,periodTicks:24n,rates:[{age:"adult",state:"susceptible",perPeriod:1n}]},
  policy:{},tenderAccount:"cash",firstAt:1n,idleTicks:20n,stepTicks:1n,maxQuantity:2n,departureEvery:24n,departureOffsets:[0n,10n,16n],departureWindowTicks:4n};
 const v=normalizeJourney(c);
 assert.deepEqual([0n,1n,2n,3n,4n,10n,11n,14n,17n,20n,24n,25n,1001n].map(t=>nextProvisioningEncounter(v,t)),[1n,2n,3n,4n,11n,11n,12n,17n,18n,25n,25n,26n,1002n]);
 const coarser=normalizeJourney({...c,stepTicks:2n});
 assert.deepEqual([0n,1n,2n,3n,11n,12n,13n,23n].map(t=>nextProvisioningEncounter(coarser,t)),[1n,3n,3n,11n,13n,13n,17n,25n]);
 for(const invalid of [{departureEvery:undefined,departureOffsets:undefined},{departureWindowTicks:7n},{departureWindowTicks:0n},{stepTicks:2n,departureWindowTicks:3n},{departureOffsets:[0n,22n]}])
  assert.throws(()=>normalizeJourney({...c,...invalid}),/window/);
 assert.equal(nextProvisioningEncounter(normalizeJourney({...c,departureWindowTicks:1n}),1n),11n);
});
