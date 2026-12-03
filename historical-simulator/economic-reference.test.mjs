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
