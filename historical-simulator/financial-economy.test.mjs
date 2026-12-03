import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
import {recurringBudget} from "./financial-position.mjs";
test("four-week financial cycle reconciles wages, household purchases, wholesale and fixed expenses",()=>{
 const {final}=runReferenceEconomy({financial:true});
 assert.equal(final.produced,56n);assert.equal(final.consumed,56n);assert.equal(final.paid,140n);
 assert.deepEqual(final.expenses.map(x=>[x.accrued,x.paid,x.outstanding]),[[28n,28n,0n],[56n,56n,0n]]);
 assert.deepEqual(final.balances,{worker:4n,retailer:2n,producer:5n,boundary:-11n});
 assert.ok(Object.values(final.checks).every(Boolean));
});
test("workplace disruption leaves actual arrears rather than imaginary payments or debt forgiveness",()=>{
 const {final}=runReferenceEconomy({financial:true,disruption:true});
 assert.equal(final.produced,50n);assert.ok(final.expenses[0].outstanding>0n);assert.ok(final.allOutstanding>0n);assert.ok(final.consumed<56n);assert.ok(Object.values(final.checks).every(Boolean));
});
test("financial position bounds exact known obligations and preserves deterministic continuation",()=>{
 const a=createReferenceEconomy({financial:true});
 const q={actor:0n,account:"worker",agreements:[a.expenses[0]],through:24n,buffer:1n,expectedRevision:a.world.revision};
 assert.equal(recurringBudget(a,q).reserve,2n);assert.equal(recurringBudget(a,q).free,2n);
 assert.throws(()=>recurringBudget(a,{...q,agreements:[a.expenses[1]]}),/owner or unit mismatch/);
 assert.throws(()=>recurringBudget(a,{...q,agreements:[a.expenses[0],a.expenses[0]]}),/Invalid financial position/);
 a.scheduler.advance(171n);const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(b),referenceSummary(a));
});
