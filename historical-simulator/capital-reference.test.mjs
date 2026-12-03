import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
test("capital allocation reference preserves exact cash, stock, liabilities and population",()=>{
 for(const disruption of [false,true]){
  const {final}=runReferenceEconomy({financial:true,recovery:true,adaptive:true,temporal:true,allocation:true,disruption});
  assert.ok(Object.values(final.checks).every(Boolean));assert.ok(final.consumed<=final.produced+2n);assert.ok(final.tradeCredit.outstanding<=final.tradeCredit.limit);
 }
});
test("capital allocation reference restores its decision boundaries",()=>{
 const a=createReferenceEconomy({financial:true,recovery:true,adaptive:true,temporal:true,allocation:true});
 a.scheduler.advance(171n);const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
