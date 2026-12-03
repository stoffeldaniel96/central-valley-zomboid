import test from "node:test";
import assert from "node:assert/strict";
import {EconomicReference} from "./economic-reference.mjs";
import {reference} from "./us-turlock-economic-reference.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
test("observed dated reference figures and explicit missing prices",()=>{
 const r=new EconomicReference(reference),c=r.census();
 assert.equal(c.population,55810);assert.equal(c.households,18408);assert.equal(c.income.households,18385);assert.equal(c.income.medianUSD,39050);assert.equal(c.rent.medianGrossUSD,590);
 assert.equal(r.cpi(2003).indexMilli,184000n);assert.equal(r.cpi(2009).annualInflationBasisPoints,-40);assert.equal(r.cpi(2023).indexMilli,304702n);
 assert.equal(r.price({item:"white-bread",year:2003}).cents,104n);
 assert.throws(()=>r.price({item:"whole-milk",year:1993}),/Missing direct price/);
 assert.throws(()=>r.price({item:"white-bread",year:2023}),/Missing direct price/);
 assert.throws(()=>r.cpi(2024),/Missing annual CPI/);
 assert.equal(r.equivalentCents({cents:10000n,fromYear:2003,toYear:2023}).cents,16560n);
 assert.equal(r.equivalentCents({cents:10000n,fromYear:2003,toYear:2003}).cents,10000n);
});
test("income sample universe remains separate from enumerated households; apportionment conserves counts",()=>{
 const r=new EconomicReference(reference),x=r.incomeBands(18408n);
 assert.equal(x.kind,"derived-apportionment");assert.equal(x.observedSampleEstimate,18385);assert.equal(x.bands.reduce((n,b)=>n+b.modeledCount,0n),18408n);
 assert.equal(x.bands[0].lowerUSD,null);assert.equal(x.bands.at(-1).upperExclusiveUSD,null);
 const exact=r.incomeBands(18385n);assert.ok(exact.bands.every(b=>b.modeledCount===BigInt(b.count)));
 const bad=structuredClone(reference);bad.census.income.bands[0].count++;
 assert.throws(()=>new EconomicReference(bad),/Invalid census income/);
});
test("observed basket anchors actual compressed affordability without changing world or assets",()=>{
 const r=new EconomicReference(reference),w=new MacroWorld({id:"reference",count:40000000n,initialState:"susceptible"}),l=new EconomicLedger(w,{version:1,source:"synthetic balances; actual reference prices",accounts:[{id:"boundary",owner:{kind:"boundary",id:"opening"},unit:"deposit.cent",opening:-40000000000n,signers:[]}],pools:[{id:"deposits",unit:"deposit.cent",start:0n,end:40000000n,total:40000000000n,seed:"reference",skew:0,source:"synthetic"}]});
 const q={pool:"deposits",year:2003,items:[{item:"whole-milk",quantity:1n},{item:"white-bread",quantity:2n},{item:"eggs-grade-a",quantity:1n}],unit:"deposit.cent",centsPerUnit:1n,maxNodes:10};
 const revision=w.revision,before=l.stats(),result=r.qualifyBasket(l,q);
 assert.equal(result.basket.totalCents,595n);assert.equal(result.minimum,595n);assert.equal(result.qualification.counts.affordable,40000000n);assert.equal(result.qualification.complete,true);
 const larger=r.qualifyBasket(l,{...q,items:[{item:"gasoline",quantity:10n}]});assert.equal(larger.minimum,1560n);assert.equal(larger.qualification.counts.unaffordable,40000000n);
 assert.equal(w.revision,revision);assert.deepEqual(l.stats(),before);
 assert.throws(()=>r.qualifyBasket(l,{...q,unit:"cash"}),/unit mismatch/);
 assert.throws(()=>r.qualifyBasket(l,{...q,centsPerUnit:0}),/positive USD-cent mapping/);
});

test("calibrated opening quotes preserve observed price, explicit variation and denomination rounding",()=>{
 const r=new EconomicReference(reference);
 const q=r.merchantQuote({item:"white-bread",year:2003,unit:"deposit.cent",centsPerUnit:1n,quantityPerLot:2n,priceBasisPoints:12500});
 assert.equal(q.perLot,260n);assert.equal(q.calibration.observedCents,104n);assert.equal(q.calibration.quantityPerLot,2n);
 const coarse=r.merchantQuote({item:"white-bread",year:2003,unit:"note.5",centsPerUnit:500n});assert.equal(coarse.perLot,1n);
 assert.throws(()=>r.merchantQuote({item:"white-bread",year:2023,unit:"deposit.cent",centsPerUnit:1n}),/Missing direct price/);
 assert.throws(()=>r.merchantQuote({item:"white-bread",year:2003,unit:"deposit.cent",centsPerUnit:0n}),/Invalid calibrated/);
});
test("monthly household plan and actual personal title balance independently constrain reference spending",()=>{
 const r=new EconomicReference(reference),w=new MacroWorld({id:"budget",count:1n,initialState:"susceptible"});
 const l=new EconomicLedger(w,{version:1,source:"synthetic balance",accounts:[{id:"boundary",owner:{kind:"boundary",id:"opening"},unit:"deposit.cent",opening:-500n,signers:[]},{id:"personal",owner:{kind:"individual",id:"0"},unit:"deposit.cent",opening:500n,signers:[0n]}]});
 const budget={year:2003,annualIncomeCents:1200000n,commitments:[{id:"housing",monthlyCents:59000n}],reserveCents:10000n,items:[{item:"whole-milk",quantity:1n},{item:"white-bread",quantity:2n},{item:"eggs-grade-a",quantity:1n}]};
 const before=l.stats(),revision=w.revision,q=r.qualifyBudget(l,{account:"personal",unit:"deposit.cent",centsPerUnit:1n,budget});
 assert.equal(q.plan.monthlyIncomeCents,100000n);assert.equal(q.plan.remainingAfterBasketCents,30405n);assert.equal(q.plan.plannedAffordable,true);assert.equal(q.balanceAffordable,false);assert.equal(q.financiallyQualified,false);
 const negative=r.monthlyBudget({...budget,annualIncomeCents:-1n});assert.equal(negative.monthlyIncomeCents,-1n);assert.equal(negative.plannedAffordable,false);
 assert.throws(()=>r.monthlyBudget({...budget,commitments:[...budget.commitments,...budget.commitments]}),/duplicate budget commitment/);
 assert.equal(w.revision,revision);assert.deepEqual(l.stats(),before);
});
