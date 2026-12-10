import test from "node:test";
import assert from "node:assert/strict";
import {estimateStagedSupply,projectStagedExtraction} from "./staged-extraction.mjs";
import {projectExtractionChain} from "./extraction-chain.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {assessProduction,verifyProductionValuation} from "./production-valuation.mjs";
const lot=(unit,quantity=1n)=>({unit,quantity}),subject={template:"human",state:"susceptible",tags:[]};
const definition={version:1,id:"staged-test",minimumGain:0.1,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"lot",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
const terms={region:"market",target:"food",exchange:{advance:lot("raw"),return:lot("food")}};
const row=(status,updatedAt,lastEvent,advanceEvent)=>({proposer:0n,recipient:1n,terms,status,updatedAt,lastEvent,proposalEvent:lastEvent-2,...(advanceEvent===undefined?{}:{advanceEvent})});
test("formation and conditional funded return use separately scoped resolved actor evidence",()=>{
 const rows=[row("completed",8n,10,9),row("missed",9n,13,12),row("declined",10n,16),{...row("completed",10n,19,18),proposer:2n},row("completed",1n,22,21),row("completed",21n,25,24),{...row("completed",11n,28,27),terms:{...terms,exchange:{...terms.exchange,advance:lot("raw",2n)}}}];
 const q=estimateStagedSupply({rows,actor:0n,counterpart:1n,region:"market",product:"food",raw:"raw",at:20n});
 assert.equal(q.formation.samples,3);assert.equal(q.formation.probabilityBps,6000);
 assert.equal(q.delivery.samples,2);assert.equal(q.delivery.probabilityBps,5000);
 assert.deepEqual(q.formation.evidence,[8,9,10,11,12,13,14,16]);assert.deepEqual(q.delivery.evidence,[8,9,10,11,12,13]);
 const empty=estimateStagedSupply({rows:[],actor:0n,counterpart:1n,region:"market",product:"food",raw:"raw",at:20n});
 assert.equal(empty.formation.probabilityBps,5000);assert.equal(empty.delivery.probabilityBps,5000);
});
const forecast=(patch={})=>projectStagedExtraction({raw:"raw",product:"food",horizon:8n,fundDelay:1n,returnDelay:5n,contactBps:10000,formationBps:5000,returnBps:5000,evidence:[1],...patch});
const consume=(id,delay)=>({id,delay,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"lot",delta:1}}}],evidence:[]});
function context(uses,raw=0n){
 return {actor:0n,subject,at:20n,horizon:8n,holdings:[lot("raw",raw),lot("food",0n),lot("note",0n)],measurements:{food:{unit:"lot",value:1}},evidence:[1],uses,timeline:{checkpoints:[{delay:2n,weight:1,changes:{}},{delay:6n,weight:1,changes:{food:{unit:"lot",delta:-1}}},{delay:8n,weight:1,changes:{}}],reserves:[]}};
}
test("funded default spends raw, unsuccessful formation does not, and return is gated and delayed",()=>{
 const f=forecast(),uses=[...f.uses,consume("meal",6n)],ctx=context(uses,1n);
 const result=compileSubjectiveValuation(definition).evaluate({...ctx,offer:{give:[],receive:[]},plans:[{id:"supply",uses:uses.map(u=>u.id)},{id:"ungated-attempt",uses:["staged-delivery","meal"]}]});
 const plan=result.current.plans.find(p=>p.id==="supply");
 assert.equal(plan.outcomes.length,3);
 const delivered=plan.outcomes.find(o=>o.actions.some(a=>a.id==="staged-delivery"&&a.receive?.length));
 const failed=plan.outcomes.find(o=>o.actions.some(a=>a.id==="staged-delivery"&&a.status==="attempted"&&!a.receive?.length));
 const declined=plan.outcomes.find(o=>o.actions.some(a=>a.id==="staged-funding"&&a.status==="attempted"&&!a.costs?.length));
 assert.ok(delivered&&failed&&declined);
 assert.equal(delivered.probability,0.25);assert.equal(failed.probability,0.25);assert.equal(declined.probability,0.5);
 assert.deepEqual(failed.actions.find(a=>a.id==="staged-funding").costs,[lot("raw")]);
 assert.ok(declined.actions.some(a=>a.id==="staged-delivery"&&a.status!=="attempted"));
 assert.ok(result.current.plans.find(p=>p.id==="ungated-attempt").outcomes.every(o=>o.actions.every(a=>a.id!=="staged-delivery"||a.status!=="attempted")));
 assert.equal(forecast({contactBps:0}).uses.length,0);
 assert.throws(()=>forecast({returnDelay:1n}),/Invalid staged/);
});
test("staged extraction competes with existing routes under one bounded replayable portfolio",()=>{
 const chain=projectExtractionChain({actor:0n,counterpart:1n,raw:"raw",product:"food",horizon:8n,saleDelay:1n,productionDelay:3n,purchaseDelay:5n,saleBps:5000,productionBps:5000,purchaseBps:5000,evidence:[1]});
 const exchange=(id,delay,unit)=>({id,delay,exclusive:true,costs:[lot(unit)],outcomes:[{probabilityBps:5000,effects:{},receive:[lot("food")]},{probabilityBps:5000,effects:{},costs:[]}],evidence:[]});
 const uses=[consume("meal-one",2n),consume("meal-two",4n),consume("meal-three",6n),consume("meal-four",8n),exchange("trade-immediate",0n,"note"),exchange("trade-raw",1n,"raw"),...chain.uses,...forecast({formationBps:10000,returnBps:10000}).uses],ctx=context(uses);
 ctx.timeline.externalActivities=chain.externalActivities;
 const args={definition,context:ctx,costs:[],receive:[lot("raw")],duration:1n,probabilityBps:10000,evidence:[1],exclusive:true};
 const proof=assessProduction(args);
 assert.equal(proof.eligible,true);
 assert.ok(proof.snapshot.plans.length<=512);
 assert.ok(proof.snapshot.plans.some(p=>["productive-work","staged-funding","staged-delivery","meal-three"].every(id=>p.uses.includes(id))));
 for(const p of proof.snapshot.plans){
  assert.ok(["staged-funding","upstream-sale","trade-raw"].filter(id=>p.uses.includes(id)).length<=1);
  if(p.uses.includes("staged-delivery"))assert.ok(p.uses.includes("staged-funding"));
  if(p.uses.includes("upstream-purchase"))assert.ok(p.uses.includes("upstream-sale"));
 }
 const verify=p=>verifyProductionValuation({definition,proof:p,actor:0n,subject,at:20n,costs:[],receive:[lot("raw")],duration:1n,before:2,exclusive:true});
 assert.deepEqual(verify(proof),[1]);
 const altered=structuredClone(proof);altered.snapshot.plans.pop();assert.throws(()=>verify(altered),/replay mismatch/);
});

test("staged route remains available when ordinary external production forecast is absent",()=>{
 const f=forecast({formationBps:10000,returnBps:10000});
 const extra=[consume("meal-one",2n),consume("meal-two",4n),consume("meal-three",6n),consume("meal-four",8n),{id:"immediate",delay:0n,exclusive:true,costs:[lot("note")],outcomes:[{probabilityBps:10000,effects:{},receive:[lot("food")]}]},{id:"direct-raw",delay:1n,exclusive:true,costs:[lot("raw")],outcomes:[{probabilityBps:10000,effects:{},costs:[]}]}];
 const ctx=context([...extra,...f.uses]);
 const p=assessProduction({definition,context:ctx,costs:[],receive:[lot("raw")],duration:1n,probabilityBps:10000,evidence:[1],exclusive:true});
 assert.equal(p.eligible,true);
 assert.ok(p.snapshot.plans.find(x=>x.id===p.work.id).uses.includes("staged-delivery"));
 assert.ok(p.snapshot.plans.length<=512);
 assert.equal(p.snapshot.timeline.externalActivities,undefined);
});
