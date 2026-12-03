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
 assert.equal(x.consumed,50n);assert.equal(x.paid,125n);assert.equal(x.allOutstanding,6n);assert.deepEqual(x.tradeCredit,{goods:36n,issued:36n,paid:34n,outstanding:2n,limit:4n});assert.ok(Object.values(x.checks).every(Boolean));
 const a=createReferenceEconomy({financial:true,recovery:true,adaptive:true});a.scheduler.advance(168n);a.world.setCondition({region:"market",id:"work-open",value:false,reason:"reference disruption"});a.scheduler.advance(240n);a.world.setCondition({region:"market",id:"work-open",value:true,reason:"reference restoration"});
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
test("bilateral instrumental evaluation can recognize delayed benefits without inventing present income",()=>{
 const debtor=party(0n,1),creditor=party(1n,0),limits={horizonTicks:20,discountTicks:10,maxDepth:2,maxNodes:16};
 creditor.instrumental={root:"extend",limits,graph:{initial:{reserve:1n,opportunity:0n},metrics:{reserve:{quantity:"reserve",unit:"ratio",scale:2n}},roots:{extend:"extend"},actions:[{id:"extend",ticks:1,requires:[],minimum:{},delta:{opportunity:1n}},{id:"future-payment",ticks:2,requires:["extend"],minimum:{opportunity:1n},delta:{opportunity:-1n,reserve:1n}}]}};
 const result=evaluateBilateral({debtor,creditor});
 assert.equal(result.mutuallyPreferred,true);assert.deepEqual(result.creditor.path.map(x=>x.id),["extend","future-payment"]);
 creditor.instrumental.graph.actions[1].successBps=0;assert.equal(evaluateBilateral({debtor,creditor}).mutuallyPreferred,false);
});
