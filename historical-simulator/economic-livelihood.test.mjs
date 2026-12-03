import test from "node:test";
import assert from "node:assert/strict";
import {LivelihoodReference} from "./economic-livelihood.mjs";
import {livelihoodReference} from "./us-economic-livelihood-reference.mjs";
import {EconomicReference} from "./economic-reference.mjs";
import {reference} from "./us-turlock-economic-reference.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {HouseholdIndex} from "./households.mjs";
const l=new LivelihoodReference(livelihoodReference);
function fixture(){
 const world=new MacroWorld({id:"livelihood",count:12n,initialState:"susceptible"});
 world.partition("world",[{id:"home",count:12n},{id:"else",count:0n}]);
 world.defineGroup({id:"local.city.home.home",members:[{start:0n,end:12n}]});world.defineGroup({id:"geography.adults",members:[{start:0n,end:8n}]});world.defineGroup({id:"geography.minors",members:[{start:8n,end:12n}]});world.defineGroup({id:"work.cashier",members:[{start:2n,end:3n}]});world.defineGroup({id:"work.stock",members:[{start:3n,end:4n}]});
 const data={referenceDate:"2000-04-01",localActivity:[{version:2,city:"city",source:"synthetic",homes:["home"]}],regions:[{id:"home",demographics:{groupQuarters:2n,occupiedHousing:3n}}]},households=new HouseholdIndex(world,data),profiles=new EconomicReference(reference).householdProfiles({region:"turlock",referenceDate:"2000-04-01",seed:"reference",homes:[{home:"home",households:3n}],openBandBounds:{lowerCents:-100000n,upperExclusiveCents:100000000n}});
 return {world,households,profiles,home:"home",index:0n,seed:"reference",bindings:[{group:"work.cashier",occupation:"cashier",annualHours:1000n,percentile:50},{group:"work.stock",occupation:"stock-clerk",annualHours:2000n,percentile:50}]};
}
test("dated wage and liquidity observations preserve source scope and conditional medians",()=>{
 assert.equal(l.wage({occupation:"cashier"}).hourlyCents,700n);assert.equal(l.wage({occupation:"cashier",percentile:20}).hourlyCents,586n);assert.equal(l.wage({occupation:"cashier",percentile:20}).kind,"derived-interpolated-wage");
 assert.equal(l.liquidity({tenure:"owner-occupied"}).conditionalMedianCents,580000n);assert.equal(l.liquidity({tenure:"renter-occupied"}).holdingBasisPoints,7930);assert.equal(l.liquidity({nationalIncomePercentile:95}).conditionalMedianCents,2600000n);
 assert.throws(()=>l.wage({occupation:"cashier",percentile:99}),/unsupported percentile/);assert.throws(()=>l.liquidity({tenure:"owner-occupied",nationalIncomePercentile:20}),/Choose one/);
});
test("reconciliation uses baseline assigned workers, preserves income residual and does not generate cashflows",()=>{
 const q=fixture(),revision=q.world.revision,events=q.world.eventCount,first=l.reconcile(q);
 assert.equal(first.workers.length,2);assert.equal(first.estimatedAnnualEarningsCents,2818000n);assert.equal(first.unexplainedIncomeCents,first.referenceHouseholdIncomeCents-2818000n);assert.equal(q.world.revision,revision);assert.equal(q.world.eventCount,events);
 assert.deepEqual(l.reconcile({...q,bindings:[...q.bindings].reverse()}),first);
 const second=l.reconcile({...q,bindings:q.bindings.slice(0,1)});assert.equal(second.unresolved.length,1);assert.equal(second.estimatedAnnualEarningsCents,700000n);
 q.households.commit({action:"found",actor:2n},{expectedRevision:q.world.revision});assert.deepEqual(l.reconcile(q),first);
 assert.throws(()=>l.reconcile({...q,bindings:[...q.bindings,{group:"work.stock",occupation:"office-clerk",annualHours:100n}]}),/Invalid livelihood work binding/);
});
test("liquidity comparison selects only explicit claim units and baseline members without minting money",()=>{
 const q=fixture(),revision=q.world.revision;
 const ledger={configuration:{settlement:{units:[{unit:"deposit.cent",form:"claim"},{unit:"note",form:"physical"}]}},citizenAssets(id){return {accounts:id===2n?[{id:"a",unit:"deposit.cent",balance:120000n},{id:"cash",unit:"note",balance:100n}]:id===3n?[{id:"b",unit:"deposit.cent",balance:50000n}]:[]}}};
 const x=l.compareLiquidity({...q,ledger,year:2001,units:[{unit:"deposit.cent",centsPerUnit:1n}]});assert.equal(x.selectedTitleBalanceCents,170000n);assert.equal(x.accounts.length,2);assert.equal(q.world.revision,revision);
 assert.throws(()=>l.compareLiquidity({...q,ledger,year:2000,units:[{unit:"deposit.cent",centsPerUnit:1n}]}),/survey-year/);
 assert.throws(()=>l.compareLiquidity({...q,ledger,year:2001,units:[{unit:"note",centsPerUnit:100n}]}),/declared claim/);
});
