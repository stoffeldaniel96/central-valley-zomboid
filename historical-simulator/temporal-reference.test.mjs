import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary} from "./reference-economy.mjs";
import {liquidityBudget} from "./temporal-liquidity.mjs";
test("actual recurring amendment releases near-term reserve and delays automatic payment across restoration",()=>{
 const a=createReferenceEconomy({financial:true,recovery:true,temporal:true});
 a.scheduler.advance(17n);
 const id="recurring:"+a.expenses[1]+":1",o=a.ledger.obligation(id);
 assert.equal(o.remaining,2n);
 const budget=()=>liquidityBudget(a,{actor:1n,account:"retailer",agreements:[a.expenses[1]],through:a.world.time,expectedRevision:a.world.revision});
 const before=budget();
 a.ledger.extendObligation({id,debtor:1n,creditor:2n,dueAt:41n,debtorAssent:true,creditorAssent:true},{expectedRevision:a.world.revision});
 const after=budget();
 assert.equal(after.recognizedOutstanding,before.recognizedOutstanding);assert.equal(after.reserve,before.reserve-2n);
 a.scheduler.advance(18n);assert.equal(a.ledger.obligation(id).remaining,2n);
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});
 a.scheduler.advance(40n);b.scheduler.advance(40n);assert.equal(a.ledger.obligation(id).remaining,2n);
 a.scheduler.advance(96n);while(!b.scheduler.advance(96n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.ok(Object.values(referenceSummary(a).checks).every(Boolean));
});
