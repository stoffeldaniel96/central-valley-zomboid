import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
test("bounded wholesale credit can improve disrupted circulation without deleting arrears",()=>{
 const baseline=runReferenceEconomy({financial:true,disruption:true}).final,withCredit=runReferenceEconomy({financial:true,recovery:true,disruption:true}).final;
 assert.ok(withCredit.tradeCredit.issued>0n);assert.ok(withCredit.tradeCredit.paid>0n);assert.ok(withCredit.tradeCredit.outstanding<=withCredit.tradeCredit.limit);
 assert.equal(baseline.consumed,16n);assert.equal(withCredit.consumed,50n);assert.equal(withCredit.paid,125n);assert.equal(withCredit.allOutstanding,6n);assert.deepEqual(withCredit.tradeCredit,{goods:36n,issued:36n,paid:34n,outstanding:2n,limit:4n});assert.ok(Object.values(withCredit.checks).every(Boolean));
});
test("credit payment and issue activations survive checkpoint continuation",()=>{
 const a=createReferenceEconomy({financial:true,recovery:true});a.scheduler.advance(168n);a.world.setCondition({region:"market",id:"work-open",value:false,reason:"Reference interruption"});a.scheduler.advance(240n);a.world.setCondition({region:"market",id:"work-open",value:true,reason:"Reference restoration"});
 a.scheduler.advance(336n);assert.ok(a.ledger.creditPosition("wholesale").records.length>0);assert.ok(a.ledger.creditPosition("wholesale").outstanding>0n);
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(b),referenceSummary(a));
});
test("credit remains unused when the normal cash cycle already funds procurement",()=>{
 const {final}=runReferenceEconomy({financial:true,recovery:true});
 assert.equal(final.consumed,56n);assert.equal(final.paid,140n);assert.equal(final.allOutstanding,0n);assert.deepEqual(final.tradeCredit,{goods:0n,issued:0n,paid:0n,outstanding:0n,limit:4n});
 assert.ok(Object.values(final.checks).every(Boolean));
});
