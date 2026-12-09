import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {EconomicExperience} from "./economic-experience.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {buildProspectiveContext,constructExchangeOffers,evaluateProposal,composeValuedExchange} from "./exchange-search.mjs";
const modelDef=(metric,unit)=>({version:1,id:metric+"-valuation",minimumGain:0.3,motivation:{version:1,id:metric+"-need",forces:[{id:metric,metric,unit,channel:"need",lower:1,scale:1}],activation:[{force:metric,above:0}],tradeoff:{channelWeights:{need:1}}}});
const buyerModel=compileSubjectiveValuation(modelDef("hydration","liter")),sellerModel=compileSubjectiveValuation(modelDef("food","meal"));
const lot=(unit,quantity)=>({unit,quantity});
const direct=(id,unit,metric,measure)=>({id,costs:[lot(unit,1n)],delay:0n,outcomes:[{probabilityBps:10000,effects:{[metric]:{unit:measure,delta:1}}}],evidence:[]});
function fixture(world=null,raw=null){
 const w=world??new MacroWorld({id:"offer-search",count:4n,initialState:"susceptible"});
 const units=["note","water","beans"].map(unit=>({unit,form:"physical",denomination:unit==="note"?"USD":unit,issuer:"reference"})),opening={note:[6n,0n,6n,0n],water:[0n,4n,0n,0n],beans:[2n,0n,0n,4n]};
 const config=raw??{version:1,source:"synthetic prospective market",accounts:units.flatMap(({unit})=>[...opening[unit].map((opening,i)=>({id:unit+"."+i,owner:{kind:"individual",id:String(i)},unit,opening,signers:[BigInt(i)]})),{id:unit+".source",owner:{kind:"boundary",id:"opening"},unit,opening:-opening[unit].reduce((n,x)=>n+x,0n),signers:[]}]),settlement:{version:1,units,terminals:[],credentials:[],acceptance:[{actor:0n,valuation:buyerModel.definition},{actor:1n,valuation:sellerModel.definition},{actor:2n,minimum:5000},{actor:3n,minimum:5000}],custody:{version:1,sites:[{id:"locker",region:"world",access:"restricted",actors:[0n]}],initial:[]}}};
 const ledger=new EconomicLedger(w,config),settings={version:1,actors:[0n,1n,2n,3n],topics:[{id:"buy-water",region:"world",kind:"reciprocal",give:"note",receive:"water",quantity:1n},{id:"buy-beans",region:"world",kind:"reciprocal",give:"note",receive:"beans",quantity:1n}],samples:4,maxAgeTicks:20n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}};
 const experience=new EconomicExperience(w,ledger,settings);
 function base(actor,metric,unit,override={}){
  const p=w.locate(actor),subject={template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]};
  return {actor,subject,at:w.time,horizon:8n,holdings:units.map(({unit})=>lot(unit,override[unit]??ledger.account(unit+"."+actor).balance)),measurements:{[metric]:{unit,value:0}},evidence:[]};
 }
 const buyerContext=(override={})=>buildProspectiveContext({base:base(0n,"hydration","liter",override),directUses:[direct("drink","water","hydration","liter")]}).context;
 const sellerContext=()=>buildProspectiveContext({experience,base:base(1n,"food","meal"),directUses:[direct("eat","beans","food","meal")],exchangeUses:[{id:"shop-for-beans",topic:"buy-beans",amount:2n,delay:1n,effects:{food:{unit:"meal",delta:1}}}]}).context;
 const routes=[{id:"a-note",side:"give",unit:"note",from:"note.0",to:"note.1",min:1n,max:3n,step:1n},{id:"b-beans",side:"give",unit:"beans",from:"beans.0",to:"beans.1",min:1n,max:1n,step:1n,optional:true},{id:"c-water",side:"receive",unit:"water",from:"water.1",to:"water.0",min:1n,max:1n,step:1n}];
 const search=(context=buyerContext())=>constructExchangeOffers({model:buyerModel,context,buyer:0n,seller:1n,purpose:"water exchange",routes});
 const propose=(amount,beans=false)=>search().candidates.find(c=>c.proposal.legs.find(l=>l.unit==="note").amount===amount&&c.proposal.legs.some(l=>l.unit==="beans")===beans).proposal;
 const compose=(proposal,buyerAssent=true,sellerAssent=true,context=buyerContext())=>composeValuedExchange({proposal,buyerModel,buyerContext:context,sellerModel,sellerContext:sellerContext(),buyerAssent,sellerAssent});
 const settle=q=>ledger.settle(q,{expectedRevision:w.revision});
 const precedent=()=>settle({buyer:2n,seller:3n,purpose:"beans exchange",legs:[{from:"note.2",to:"note.3",amount:2n},{from:"beans.3",to:"beans.2",amount:1n}],assessments:[{actor:3n,value:9000,basis:"reference"},{actor:2n,value:9000,basis:"reference"}]});
 return {w,config,ledger,experience,buyerContext,sellerContext,routes,search,propose,compose,settle,precedent};
}
test("generated terms are buyer-ranked without seller knowledge; independent appraisals close real exchange and learning",()=>{
 const f=fixture(),{w,ledger:l,experience:x}=f;
 const previous=f.precedent(),report=x.share({from:2n,to:1n,topic:"buy-beans",sourceEvent:previous.eventId},{expectedRevision:w.revision});
 const s=f.search();assert.equal(s.candidates.length,6);assert.equal(s.selected,"offer.001");
 const cheap=s.candidates[0].proposal,a=f.compose(cheap);
 assert.equal(a.buyer.eligible,true);assert.equal(a.seller.eligible,false);
 const refusal=f.settle(a.request);assert.equal(refusal.outcome,"refused");assert.equal(l.account("note.0").balance,6n);
 const counter=f.compose(f.propose(2n));assert.equal(counter.seller.eligible,true);assert.equal(counter.seller.score,0.6);
 const sale=f.settle(counter.request);assert.equal(sale.outcome,"settled");assert.equal(l.account("note.0").balance,4n);assert.equal(l.account("note.1").balance,2n);assert.equal(l.account("water.0").balance,1n);
 const e=w.events(sale.eventId-1,1)[0];assert.ok(e.causes.includes(previous.eventId));assert.ok(e.causes.includes(report.event));assert.equal(e.evidence.decisions.length,2);assert.ok(e.evidence.decisions.every(d=>d.scope==="prospective"&&d.accepted));
 assert.equal(x.estimate(0n,"buy-water",1n).probabilityBps,3333);assert.equal(x.estimate(0n,"buy-water",2n).probabilityBps,6666);assert.equal(x.estimate(0n,"buy-water",2n).price.median,2n);
 assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));
 const child=fixture(MacroWorld.fromCheckpoint(w.checkpoint()),f.config);assert.deepEqual(child.ledger.stats(),l.stats());assert.deepEqual(child.experience.estimate(0n,"buy-water",2n),x.estimate(0n,"buy-water",2n));
 const cp=w.checkpoint();cp.events[sale.eventId-1].evidence.offer.valuationAssessments[0].snapshot.offer.give[0].quantity=3n;
 assert.throws(()=>fixture(MacroWorld.fromCheckpoint(cp),f.config).ledger.stats(),/Prospective valuation terms mismatch/);
});
test("explicit refusal and physical custody still override favorable prospective appraisals",()=>{
 const f=fixture(),{w,ledger:l}=f;
 const a=f.compose(f.propose(2n),true,false);assert.equal(a.buyer.eligible,true);assert.equal(a.seller.eligible,true);assert.equal(f.settle(a.request).outcome,"refused");
 l.moveCustody({action:"store",asset:{kind:"account",id:"note.0"},actor:0n,amount:6n,site:"locker"},{expectedRevision:w.revision});
 const b=f.compose(f.propose(2n));assert.equal(b.buyer.eligible,true);assert.equal(b.seller.eligible,true);
 const r=f.settle(b.request);assert.equal(r.outcome,"infeasible");assert.ok(r.issues.some(i=>i.reason==="physical-tender-not-held"));
 assert.equal(l.account("note.0").balance,6n);assert.equal(l.account("water.0").balance,0n);
 const perceived=f.search(f.buyerContext({note:0n}));assert.equal(perceived.selected,null);
});
test("mixed bundles are evaluated as one exchange, and actor/time/terms and evidence are pinned",()=>{
 const f=fixture(),{w,ledger:l}=f;
 const mixed=f.propose(1n,true),q=f.compose(mixed);assert.equal(q.seller.score,1);assert.equal(q.seller.eligible,true);
 const wrong=structuredClone(q.request);wrong.legs[0].amount+=1n;assert.throws(()=>f.settle(wrong),/Prospective valuation terms mismatch/);
 const missing=structuredClone(q.request);missing.valuationAssessments.pop();assert.throws(()=>f.settle(missing),/Invalid prospective assessments/);
 const bogus=structuredClone(q.request);bogus.valuationAssessments[0].snapshot.evidence=[999];assert.throws(()=>f.settle(bogus),/Unknown prospective valuation causal predecessor/);
 const stale=structuredClone(q.request);w.advanceLifecycle(1n);assert.throws(()=>f.settle(stale),/actor, subject or time mismatch/);
 assert.equal(f.settle(f.compose(mixed).request).outcome,"settled");assert.equal(l.account("beans.1").balance,1n);assert.equal(l.account("note.1").balance,1n);
 assert.deepEqual(fixture(MacroWorld.fromCheckpoint(w.checkpoint()),f.config).ledger.stats(),l.stats());
});
test("search is deterministic, bounded and independent from counterpart private assets",()=>{
 const f=fixture(),context=f.buyerContext(),before=structuredClone(context),a=f.search(context);assert.deepEqual(a,f.search(context));assert.deepEqual(context,before);
 assert.throws(()=>constructExchangeOffers({model:buyerModel,context,buyer:0n,seller:1n,purpose:"water",routes:f.routes,maxCandidates:2}),/candidate budget/);
 const {context:c}=buildProspectiveContext({base:{actor:1n,subject:{template:"human",state:"susceptible"},at:0n,horizon:8n,holdings:[lot("beans",1n)],measurements:{food:{unit:"meal",value:0}}},directUses:[direct("eat","beans","food","meal"),direct("other","beans","food","meal")]});
 assert.equal(c.plans.length,3);
 const v=sellerModel.evaluate({...c,offer:{give:[],receive:[]}});assert.equal(v.current.plans.find(p=>p.uses.length===2).status,"unavailable");
});
