import test from "node:test";
import assert from "node:assert/strict";
import {evaluateBilateral} from "./financial-agreements.mjs";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
const subject={template:"human",state:"susceptible",tags:[]};
const party=(actor,after)=>({actor,subject,motivation:{version:1,id:"test-agreement",forces:[{id:"need",metric:"reserve",unit:"ratio",channel:"need",lower:1,scale:1}],activation:[{force:"need",above:0}],tradeoff:{channelWeights:{need:1}}},current:{reserve:{unit:"ratio",value:0.5}},after:{reserve:{unit:"ratio",value:after}}});
test("a favorable proposal for one party cannot override the other's preferences",()=>{
 assert.equal(evaluateBilateral({debtor:party(0n,1),creditor:party(1n,0)}).mutuallyPreferred,false);
 assert.equal(evaluateBilateral({debtor:party(0n,1),creditor:party(1n,0.75)}).mutuallyPreferred,true);
 assert.throws(()=>evaluateBilateral({debtor:party(0n,1),creditor:party(0n,1)}),/Invalid bilateral actors/);
});
test("adaptive reference credit preserves normal conservation and deterministic recovery",()=>{
 const x=runReferenceEconomy({financial:true,recovery:true,adaptive:true,disruption:true}).final;
 assert.ok(x.tradeCredit.issued>0n);assert.ok(x.tradeCredit.outstanding<=x.tradeCredit.limit);assert.ok(Object.values(x.checks).every(Boolean));
 const a=createReferenceEconomy({financial:true,recovery:true,adaptive:true});a.scheduler.advance(168n);a.world.setCondition({region:"market",id:"work-open",value:false,reason:"reference disruption"});a.scheduler.advance(240n);a.world.setCondition({region:"market",id:"work-open",value:true,reason:"reference restoration"});
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
