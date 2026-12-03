import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
test("bounded wholesale credit can improve disrupted circulation without deleting arrears",()=>{
 const baseline=runReferenceEconomy({financial:true,disruption:true}).final,withCredit=runReferenceEconomy({financial:true,recovery:true,disruption:true}).final;
 assert.ok(withCredit.tradeCredit.issued>0n);assert.ok(withCredit.tradeCredit.paid>0n);assert.ok(withCredit.tradeCredit.outstanding<=withCredit.tradeCredit.limit);
 assert.ok(withCredit.consumed>baseline.consumed);assert.ok(Object.values(withCredit.checks).every(Boolean));assert.ok(withCredit.allOutstanding>0n);
});
test("credit payment and issue activations survive checkpoint continuation",()=>{
 const a=createReferenceEconomy({financial:true,recovery:true});a.scheduler.advance(168n);a.world.setCondition({region:"market",id:"work-open",value:false,reason:"Reference interruption"});a.scheduler.advance(240n);a.world.setCondition({region:"market",id:"work-open",value:true,reason:"Reference restoration"});
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(b),referenceSummary(a));
});
