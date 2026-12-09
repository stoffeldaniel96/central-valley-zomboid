import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {buildProspectiveContext,constructExchangeOffers,composeValuedExchange} from "./exchange-search.mjs";
import {assessProduction,verifyProductionValuation,projectKnownProductionUse} from "./production-valuation.mjs";
const lot=(unit,quantity)=>({unit,quantity}),subject={template:"human",state:"susceptible",tags:[]};
const definition={version:1,id:"productive-needs",minimumGain:0.1,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
function fixture({stock=0n,raw=1n,p=10000,duration=2n}={}){
 const context={actor:0n,subject,at:10n,horizon:4n,holdings:[lot("raw",raw),lot("food",stock)],measurements:{food:{unit:"meal",value:0}},timeline:{checkpoints:[{delay:2n,weight:1,changes:{}},{delay:4n,weight:1,changes:{food:{unit:"meal",delta:-1}}}],reserves:[]},uses:[{id:"meal-one",delay:2n,costs:[lot("food",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]},{id:"meal-two",delay:4n,costs:[lot("food",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]}],evidence:[1]};
 const costs=[lot("raw",1n)],receive=[lot("food",2n)],args={definition,context,costs,receive,duration,probabilityBps:p,evidence:[2]};
 return {args,run:()=>assessProduction(args),verify:proof=>verifyProductionValuation({definition,proof,actor:0n,subject,at:10n,costs,receive,duration,before:3})};
}
test("production competes against retaining inputs and is not intrinsically valuable",()=>{
 const f=fixture(),p=f.run();
 assert.equal(p.gain,1);assert.equal(p.eligible,true);assert.deepEqual(f.verify(p),[1,2]);
 const stocked=fixture({stock:2n}).run();assert.equal(stocked.gain,0);assert.equal(stocked.eligible,false);
 const noRaw=fixture({raw:0n}).run();assert.equal(noRaw.work,null);assert.equal(noRaw.eligible,false);
 const failed=fixture({p:0}).run();assert.equal(failed.gain,0);assert.equal(failed.eligible,false);
});
test("completion probability and timing affect productive choice",()=>{
 assert.equal(fixture({p:5000}).run().gain,0.5);
 assert.equal(fixture({duration:4n}).run().gain,0);
 assert.equal(fixture({duration:5n}).run().work,null);
});
test("historical productive appraisal rejects changed terms, actor, score and causal boundary",()=>{
 const f=fixture(),proof=f.run();assert.deepEqual(f.verify(proof),[1,2]);
 for(const mutate of [
  p=>p.gain=2,
  p=>p.snapshot.actor=1n,
  p=>p.snapshot.uses.find(u=>u.id==="productive-work").outcomes[0].receive[0].quantity=3n,
  p=>p.snapshot.uses.find(u=>u.id==="productive-work").completionDelay=1n,
  p=>p.snapshot.evidence.push(3),
  p=>p.snapshot.plans.pop()
 ]){
  const bad=structuredClone(proof);mutate(bad);assert.throws(()=>f.verify(bad),/Productive valuation|productive valuation/);
 }
});

function procurementFixture({probabilityBps=10000,startAt=11n,duration=1n}={}){
 const {args:{context}}=fixture({stock:1n,raw:0n});
 const recipe={id:"make-food",actor:0n,duration,costs:[lot("raw",1n)],receive:[lot("food",2n)]};
 const work=projectKnownProductionUse({actor:0n,at:10n,horizon:4n,recipe,startAt,probabilityBps,evidence:[2]});
 const {uses,timeline,...base}=context;
 const buyerContext={...buildProspectiveContext({base,directUses:[...uses,...(work?[work]:[])]}).context,timeline};
 const sellerContext={...buildProspectiveContext({base:{...base,actor:1n,holdings:[lot("raw",1n),lot("food",0n)]},directUses:uses}).context,timeline};
 const model=compileSubjectiveValuation(definition);
 const routes=[{id:"a-payment",side:"give",unit:"food",from:"food.0",to:"food.1",min:1n,max:1n,step:1n},{id:"b-input",side:"receive",unit:"raw",from:"raw.1",to:"raw.0",min:1n,max:1n,step:1n}];
 const search=constructExchangeOffers({model,context:buyerContext,buyer:0n,seller:1n,purpose:"input-procurement",routes});
 const candidate=search.candidates[0],joint=composeValuedExchange({proposal:candidate.proposal,buyerModel:model,buyerContext,sellerModel:model,sellerContext,buyerAssent:true,sellerAssent:true});
 return {recipe,work,search,candidate,joint,buyerContext,sellerContext,model};
}
test("raw input has instrumental exchange value only through later productive use",()=>{
 const f=procurementFixture();
 assert.equal(f.work.delay,1n);assert.equal(f.work.completionDelay,2n);
 assert.equal(f.joint.buyer.eligible,true);assert.equal(f.joint.seller.eligible,true);
 assert.equal(f.search.selected,f.candidate.proposal.id);
 assert.ok(f.joint.buyer.score>0);assert.ok(f.joint.seller.score>0);
 const chosen=f.joint.buyer.candidate.selected;
 assert.ok(chosen.uses.includes(f.work.id));
 assert.ok(chosen.outcomes.every(o=>o.actions.some(a=>a.id===f.work.id&&a.kind==="completion")));
 assert.deepEqual(f.model.evaluate(f.joint.buyer.snapshot),f.joint.buyer);
 assert.deepEqual(f.joint.buyer.snapshot.holdings,[lot("raw",0n),lot("food",1n)]);
 assert.deepEqual(f.joint.buyer.snapshot.offer,{give:[lot("food",1n)],receive:[lot("raw",1n)]});
 assert.equal(procurementFixture({probabilityBps:0}).joint.buyer.eligible,false);
 assert.equal(procurementFixture({startAt:13n}).joint.buyer.eligible,false);
 assert.equal(procurementFixture({startAt:14n}).work,null);
 assert.equal(procurementFixture({probabilityBps:5000}).joint.buyer.eligible,false);
});
test("future productive use is actor-scoped, typed and bounded without reading actual counterpart holdings",()=>{
 const {recipe}=procurementFixture(),args={actor:0n,at:10n,horizon:4n,recipe,startAt:11n,probabilityBps:10000,evidence:[2]};
 assert.throws(()=>projectKnownProductionUse({...args,actor:1n}),/known productive opportunity/);
 assert.throws(()=>projectKnownProductionUse({...args,startAt:10n}),/known productive opportunity/);
 assert.throws(()=>projectKnownProductionUse({...args,recipe:{...recipe,costs:[lot("raw",0n)]}}),/known productive lots/);
 assert.throws(()=>projectKnownProductionUse({...args,recipe:{...recipe,receive:[lot("food",1n),lot("food",1n)]}}),/known productive lots/);
 const a=projectKnownProductionUse(args);a.costs[0].quantity=9n;assert.equal(projectKnownProductionUse(args).costs[0].quantity,1n);
});
