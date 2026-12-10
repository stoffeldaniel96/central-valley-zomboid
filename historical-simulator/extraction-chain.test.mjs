import test from "node:test";
import assert from "node:assert/strict";
import {projectExtractionChain} from "./extraction-chain.mjs";
import {assessProduction,verifyProductionValuation} from "./production-valuation.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const lot=(unit,quantity=1n)=>({unit,quantity});
const subject={template:"human",state:"susceptible",tags:[]};
const definition={version:1,id:"upstream-needs",minimumGain:0,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
function fixture({raw=0n,note=0n,extractionBps=5000,saleBps=5000,productionBps=5000,purchaseBps=5000}={}){
 const chain=projectExtractionChain({actor:0n,counterpart:1n,raw:"raw",product:"food",horizon:8n,saleDelay:1n,productionDelay:3n,purchaseDelay:5n,saleBps,productionBps,purchaseBps,evidence:[1]});
 const meal={id:"eat",delay:7n,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]};
 const context={actor:0n,subject,at:10n,horizon:8n,holdings:[lot("raw",raw),lot("note",note),lot("food",0n)],measurements:{food:{unit:"meal",value:0}},evidence:[1],uses:[meal,...chain.uses],timeline:{checkpoints:[{delay:8n,weight:1,changes:{}}],reserves:[],externalActivities:chain.externalActivities}};
 const args={definition,context,costs:[],receive:[lot("raw")],duration:1n,probabilityBps:extractionBps,exclusive:true,evidence:[2]};
 return {chain,args};
}
test("new extraction has instrumental value through independent uncertain sale, manufacture, purchase and consumption",()=>{
 const {args}=fixture(),proof=assessProduction(args);
 assert.equal(proof.gain,0.0625);assert.equal(proof.eligible,true);
 const model=compileSubjectiveValuation(definition),v=model.evaluate(proof.snapshot);
 const row=v.current.plans.find(p=>p.id===proof.work.id);
 assert.equal(row.outcomes.reduce((n,o)=>n+o.probability,0),1);
 const success=row.outcomes.find(o=>o.actions.some(a=>a.id==="eat"&&a.status==="attempted"));
 assert.equal(success.probability,0.0625);
 assert.equal(success.holdings.find(x=>x.unit==="raw").quantity,0n);
 assert.equal(success.holdings.find(x=>x.unit==="note").quantity,0n);
 assert.equal(success.externalStock.find(x=>x.key==="upstream-manufacture@food").quantity,1n);
 assert.ok(row.outcomes.some(o=>o.actions.some(a=>a.id==="upstream-sale"&&a.status==="unfunded")));
 assert.ok(row.outcomes.some(o=>o.actions.some(a=>a.id==="upstream-manufacture"&&a.status==="prerequisite-unsatisfied")));
 assert.ok(row.outcomes.some(o=>o.actions.some(a=>a.id==="upstream-purchase"&&a.status==="external-prerequisite-unsatisfied")));
 const failedBuy=row.outcomes.find(o=>o.actions.some(a=>a.id==="upstream-purchase"&&a.outcome===1));
 assert.equal(failedBuy.holdings.find(x=>x.unit==="note").quantity,1n);
 assert.equal(failedBuy.externalStock.find(x=>x.key==="upstream-manufacture@food").quantity,2n);
 assert.deepEqual(verifyProductionValuation({definition,proof,actor:0n,subject,at:10n,costs:[],receive:args.receive,duration:1n,before:3,exclusive:true}),[1,2]);
});
test("opening stock can fund the same chain and no stage guarantees cooperation",()=>{
 assert.equal(assessProduction(fixture({raw:1n}).args).gain,0);
 assert.equal(assessProduction(fixture({extractionBps:0}).args).gain,0);
 for(const key of ["saleBps","productionBps","purchaseBps"]){
  const f=fixture({[key]:0});
  assert.equal(f.chain.status,"zero-estimate");
  assert.equal(assessProduction(f.args).gain,0);
 }
 const f=fixture({note:5n,extractionBps:0}),v=assessProduction(f.args);
 assert.equal(v.gain,0);
 assert.equal(v.eligible,false);
});
test("expanded external production menu keeps at most eight uses per portfolio and exact replay",()=>{
 const {args}=fixture();
 for(let i=0;i<5;i++)args.context.uses.push({id:"alternative."+i,delay:0n,costs:[],outcomes:[{probabilityBps:10000,effects:{}}],evidence:[]});
 const proof=assessProduction(args);
 assert.equal(proof.snapshot.uses.length,9);
 assert.equal(proof.snapshot.plans.length,510);
 assert.ok(proof.snapshot.plans.every(p=>p.uses.length<=8));
 assert.equal(proof.gain,0.0625);
 assert.deepEqual(verifyProductionValuation({definition,proof,actor:0n,subject,at:10n,costs:[],receive:args.receive,duration:1n,before:3,exclusive:true}),[1,2]);
});
