import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
test("28-day reference economy circulates money and finite productive goods",()=>{
 const {weeks,final}=runReferenceEconomy();
 assert.equal(weeks.length,4);assert.equal(final.produced,56n);assert.equal(final.consumed,56n);assert.equal(final.paid,56n);assert.equal(final.outstanding,0n);assert.equal(final.unfulfilled,0n);
 assert.equal(final.stock.raw,0n);assert.equal(final.stock.shelf,2n);assert.deepEqual(final.balances,{worker:4n,retailer:0n,producer:2n,boundary:-6n});
 assert.ok(Object.values(final.checks).every(Boolean));
});
test("three-day interruption propagates into household shortages without synthetic recovery",()=>{
 const {weeks,final}=runReferenceEconomy({disruption:true});
 assert.equal(weeks[0].unfulfilled,0n);assert.equal(final.produced,50n);assert.equal(final.consumed,50n);assert.equal(final.unfulfilled,6n);assert.equal(final.paid,50n);assert.equal(final.outstanding,0n);assert.equal(final.stock.raw,6n);assert.equal(final.stock.shelf,2n);
 assert.ok(Object.values(final.checks).every(Boolean));
});
test("mid-journey checkpoint restoration reproduces exact history under bounded scheduling",()=>{
 const a=createReferenceEconomy();a.scheduler.advance(171n);const b=createReferenceEconomy({checkpoint:a.checkpoint()});
 a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
