import test from "node:test";
import assert from "node:assert/strict";
import {ActivationScheduler} from "./activation.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {installNegotiation} from "./negotiation.mjs";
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

function negotiationFixture({world=null,config=null,seed=true,maxRounds=4,roundCost=0,heard=true,mixed=false,learning=false,discoverQuotes=false}={}){
 if(!world){
  const initial=fixture();world=initial.w;config=structuredClone(initial.config);
  config.settlement.acceptance[0].negotiationRequired=true;config.settlement.acceptance[1].negotiationRequired=true;
  world.defineGroup({id:"buyer",members:[{start:0n,end:1n}]});world.defineGroup({id:"seller",members:[{start:1n,end:2n}]});
  world.defineCondition({region:"world",id:"speech",value:true});
 }
 const f=fixture(world,config),w=f.w,scheduler=new ActivationScheduler({world:w}),U=1000000n;
 const perception=createEncounterContext(w,{actors:[0n,1n].map(actor=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:"world",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U,condition:{region:"world",id:"speech"}}]}]});
 const observations=[];
 const agency=installNegotiation(scheduler,{ledger:f.ledger,encounterContext:perception,actors:[{actor:0n,initiate:true},{actor:1n,initiate:false}],maxRounds,roundCost,discoverQuotes,...(learning?{experience:f.experience}:{}),provider:{configuration:()=>({version:1,mixed,...(discoverQuotes?{discoverQuotes}: {})}),observe(q){
  observations.push(structuredClone(q));
  const routes=f.routes.filter(r=>mixed||r.unit!=="beans").map(r=>discoverQuotes&&q.actor===0n&&r.unit==="note"?{...r,max:1n,discovery:{min:1n,max:3n,step:1n}}:r);
  return {context:q.actor===0n?f.buyerContext():f.sellerContext(),routes:q.actor===0n?routes:routes.map(r=>({...r,side:r.side==="give"?"receive":"give"})),purpose:"water exchange"};
 }}});
 installSpatialEncounters(scheduler,{sites:[{id:"market",region:"world",every:1n,ratePerTick:U,maxPairs:1n,roles:[{id:"customer",template:"human",state:"susceptible",group:"buyer",activity:"shopping",mode:"walking"},{id:"trader",template:"human",state:"susceptible",group:"seller",activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}],agency,seed});
 if(seed&&heard){const previous=f.precedent();f.experience.share({from:2n,to:1n,topic:"buy-beans",sourceEvent:previous.eventId},{expectedRevision:w.revision})}
 return {...f,scheduler,observations};
}
const turns=w=>w.events().filter(e=>e.activityId==="economy.negotiation-turn.v1");
const sales=w=>w.events().filter(e=>e.interactionId==="economy.settlement.v1"&&e.evidence.negotiation);
test("independent scheduled bargaining generates counteroffers and exact consent with replay",()=>{
 const f=negotiationFixture();f.scheduler.advance(1n);
 const ts=turns(f.w);assert.deepEqual(ts.map(e=>e.evidence.negotiation.action),["propose","counter","accept"]);
 assert.equal(ts[0].evidence.negotiation.proposal.legs[0].amount,1n);assert.equal(ts[1].evidence.negotiation.proposal.legs[0].amount,2n);
 assert.deepEqual(ts.map(e=>e.evidence.negotiation.actor),[0n,1n,0n]);assert.equal(sales(f.w).length,1);
 const sale=sales(f.w)[0];assert.equal(sale.evidence.outcome,"settled");assert.ok(ts.every(t=>sale.causes.includes(t.id)));
 assert.equal(f.ledger.account("water.0").balance,1n);assert.equal(f.ledger.account("note.1").balance,2n);
 assert.equal(f.observations.length,3);assert.ok(f.observations.every(o=>!Object.hasOwn(o,"snapshot")&&!Object.hasOwn(o,"appraisal")));
 assert.equal(f.experience.estimate(0n,"buy-water",2n).price.median,2n);
 assert.equal(f.experience.estimate(0n,"buy-water",1n).directSamples,0); // counteroffer was not a settlement attempt
 const copy=negotiationFixture({world:MacroWorld.fromCheckpoint(f.w.checkpoint()),config:f.config,seed:false});
 assert.deepEqual(copy.ledger.stats(),f.ledger.stats());
 const bad=f.w.checkpoint();bad.events[ts[1].id-1].evidence.negotiation.proposal.legs[0].amount=3n;
 assert.throws(()=>negotiationFixture({world:MacroWorld.fromCheckpoint(bad),config:f.config,seed:false}).ledger.stats(),/Invalid negotiation proof/);
 assert.throws(()=>f.settle(f.compose(f.propose(2n)).request),/Negotiation proof required/);
 assert.throws(()=>f.ledger.settle(sale.evidence.offer,{expectedRevision:f.w.revision,negotiation:sale.evidence.negotiation}),/Invalid negotiation proof/);
});
test("communication outage between independently scheduled turns prevents settlement; restore is exact",()=>{
 const f=negotiationFixture();let n=0;
 while(!turns(f.w).length){f.scheduler.advance(1n,{budget:1});assert.ok(++n<30)}
 assert.equal(turns(f.w)[0].evidence.negotiation.action,"propose");
 const copy=negotiationFixture({world:MacroWorld.fromCheckpoint(f.w.checkpoint()),config:f.config,seed:false});copy.scheduler.restoreCheckpoint(f.scheduler.checkpoint());
 for(const x of [f,copy])x.w.setCondition({region:"world",id:"speech",value:false,reason:"communication interruption"});
 f.scheduler.advance(1n);while(!copy.scheduler.advance(1n,{budget:1}).complete){}
 assert.deepEqual(f.w.checkpoint(),copy.w.checkpoint());assert.deepEqual(f.scheduler.checkpoint(),copy.scheduler.checkpoint());
 assert.equal(turns(f.w).at(-1).evidence.negotiation.reason,"communication-unavailable");assert.equal(sales(f.w).length,0);
});
test("round limits and opportunity-cost thresholds can terminate bargaining without imaginary payments",()=>{
 for(const opts of [{maxRounds:2},{roundCost:0.7}]){
  const f=negotiationFixture(opts);f.scheduler.advance(1n);
  assert.equal(sales(f.w).length,0);assert.deepEqual(turns(f.w).map(e=>e.evidence.negotiation.action),["propose","refuse"]);assert.equal(f.ledger.account("note.0").balance,6n);
 }
});
test("independent counteroffer can substitute mixed consideration rather than simply raise cash price",()=>{
 const f=negotiationFixture({mixed:true});f.scheduler.advance(1n);
 const ts=turns(f.w),sale=sales(f.w)[0];assert.equal(ts[0].evidence.negotiation.proposal.legs.length,2);assert.equal(ts[1].evidence.negotiation.action,"counter");assert.equal(ts[1].evidence.negotiation.proposal.legs.length,3);assert.equal(sale.evidence.outcome,"settled");assert.equal(f.ledger.account("beans.1").balance,1n);assert.equal(f.ledger.account("note.1").balance,1n);
});

test("communicated offers and refusals are bounded actor-relative knowledge, not completed exchanges",()=>{
 const f=negotiationFixture({maxRounds:2});f.scheduler.advance(1n);
 const ts=turns(f.w),x=f.experience;
 const buyer=x.negotiationObservations(0n),seller=x.negotiationObservations(1n);
 assert.deepEqual(buyer.map(o=>[o.action,o.direction,o.sourceEvent,o.quoteEvent]),[["propose","sent",ts[0].id,ts[0].id],["refuse","received",ts[1].id,ts[0].id]]);
 assert.deepEqual(buyer[0].give,[{unit:"note",quantity:1n}]);assert.deepEqual(seller[0].receive,buyer[0].give);
 assert.equal(buyer[1].counterpart,1n);assert.ok(buyer.every(o=>!Object.hasOwn(o,"snapshot")&&!Object.hasOwn(o,"perception")));
 assert.deepEqual(x.negotiationObservations(2n),[]);assert.deepEqual(x.negotiationObservations(3n),[]);
 assert.equal(x.estimate(0n,"buy-water",1n).directSamples,0);assert.equal(x.estimate(0n,"buy-water",1n).price.median,null);
 const copy=negotiationFixture({world:MacroWorld.fromCheckpoint(f.w.checkpoint()),config:f.config,seed:false});
 assert.deepEqual(copy.experience.negotiationObservations(0n),buyer);
 const bad=f.w.checkpoint();bad.events[ts[1].id-1].evidence.negotiation.proposal.legs[0].amount=9n;
 assert.throws(()=>negotiationFixture({world:MacroWorld.fromCheckpoint(bad),config:f.config,seed:false}).experience.negotiationObservations(0n),/Negotiation observation replay mismatch/);
 f.w.advanceLifecycle(22n);assert.deepEqual(x.negotiationObservations(0n),[]);
});
test("counteroffer and assent preserve exact mixed bundles without leaking private valuation",()=>{
 const f=negotiationFixture({mixed:true});f.scheduler.advance(1n);
 const ts=turns(f.w),rows=f.experience.negotiationObservations(0n);
 assert.deepEqual(rows.map(o=>o.action),["propose","counter","accept"]);
 assert.equal(rows[1].quoteEvent,ts[1].id);assert.equal(rows[2].quoteEvent,ts[1].id);
 assert.deepEqual(rows[1].give,[{unit:"beans",quantity:1n},{unit:"note",quantity:1n}]);
 assert.deepEqual(rows[2].give,rows[1].give);assert.deepEqual(rows[1].receive,[{unit:"water",quantity:1n}]);
 assert.deepEqual(f.experience.negotiationObservations(1n)[1].receive,rows[1].give);
 assert.equal(sales(f.w).length,1);
});
test("communication interruption does not manufacture a received refusal or absent-opportunity observation",()=>{
 const f=negotiationFixture();let n=0;
 while(!turns(f.w).length){f.scheduler.advance(1n,{budget:1});assert.ok(++n<30)}
 const before=f.experience.negotiationObservations(0n);assert.equal(before.length,1);
 f.w.setCondition({region:"world",id:"speech",value:false,reason:"communication interruption"});f.scheduler.advance(1n);
 assert.deepEqual(f.experience.negotiationObservations(0n),before);
 assert.deepEqual(f.experience.negotiationObservations(1n).map(o=>o.action),["propose"]);
 assert.equal(sales(f.w).length,0);
});

test("learned offer ranking changes an independently eligible next proposal after local refusal",()=>{
 const f=negotiationFixture({maxRounds:2,learning:true});f.scheduler.advance(1n);
 const initial=turns(f.w);assert.deepEqual(initial.map(e=>e.evidence.negotiation.action),["propose","refuse"]);
 const quote=initial[0],refusal=initial[1];assert.equal(quote.evidence.negotiation.proposal.legs[0].amount,1n);
 assert.equal(quote.evidence.negotiation.learning.forecast.assentBps,5000);
 const copy=negotiationFixture({world:MacroWorld.fromCheckpoint(f.w.checkpoint()),config:f.config,seed:false,maxRounds:2,learning:true});copy.scheduler.restoreCheckpoint(f.scheduler.checkpoint());
 f.scheduler.advance(2n);while(!copy.scheduler.advance(2n,{budget:1}).complete){}
 const next=turns(f.w).filter(e=>e.at===2n);
 assert.deepEqual(next.map(e=>e.evidence.negotiation.action),["propose","accept"]);
 assert.equal(next[0].evidence.negotiation.proposal.legs[0].amount,2n);
 assert.ok(next[0].causes.includes(quote.id));assert.ok(next[0].causes.includes(refusal.id));
 assert.equal(sales(f.w).length,1);assert.equal(f.ledger.account("note.1").balance,2n);
 assert.deepEqual(f.w.checkpoint(),copy.w.checkpoint());assert.deepEqual(f.scheduler.checkpoint(),copy.scheduler.checkpoint());
 const v=f.experience.estimateNegotiation(0n,{region:"world",counterpart:1n,give:[{unit:"note",quantity:2n}],receive:[{unit:"water",quantity:1n}]});
 assert.equal(v.assent.accepted,1);assert.equal(v.settlement.settled,1);
});
test("accepted negotiated exchange can still fail physical settlement without fabricated fulfillment",()=>{
 const f=negotiationFixture();let n=0;
 while(turns(f.w).length<2){f.scheduler.advance(1n,{budget:1});assert.ok(++n<30)}
 assert.equal(turns(f.w)[1].evidence.negotiation.action,"counter");
 f.ledger.moveCustody({action:"store",asset:{kind:"account",id:"note.0"},actor:0n,amount:6n,site:"locker"},{expectedRevision:f.w.revision});
 f.scheduler.advance(1n);
 assert.equal(turns(f.w).at(-1).evidence.negotiation.action,"accept");
 const sale=sales(f.w)[0];assert.equal(sale.evidence.outcome,"infeasible");
 const rows=f.experience.negotiatedOutcomes(0n);assert.equal(rows.length,1);assert.equal(rows[0].outcome,"infeasible");
 assert.equal(f.ledger.account("water.0").balance,0n);
 assert.deepEqual(f.experience.negotiatedOutcomes(2n),[]);
 const v=f.experience.estimateNegotiation(0n,{region:"world",counterpart:1n,give:[{unit:"note",quantity:2n}],receive:[{unit:"water",quantity:1n}]});
 assert.equal(v.settlement.infeasible,1);assert.equal(v.settlement.probabilityBps,3333);
 assert.equal(v.assent.accepted,0); // the buyer accepted the seller's counter, not vice versa
});

test("counteroffer remembered after interrupted negotiation constructs a new later proposal outside the initial lattice",()=>{
 const f=negotiationFixture({learning:true,discoverQuotes:true});let n=0;
 while(turns(f.w).length<2){f.scheduler.advance(1n,{budget:1});assert.ok(++n<30)}
 const [initial,counter]=turns(f.w);assert.equal(initial.evidence.negotiation.proposal.legs[0].amount,1n);
 assert.equal(counter.evidence.negotiation.action,"counter");assert.equal(counter.evidence.negotiation.proposal.legs[0].amount,2n);
 f.w.setCondition({region:"world",id:"speech",value:false,reason:"interrupt after received counteroffer"});
 f.scheduler.advance(1n);assert.equal(sales(f.w).length,0);
 assert.equal(turns(f.w).at(-1).evidence.negotiation.action,"abandon");
 f.w.setCondition({region:"world",id:"speech",value:true,reason:"communication restored"});
 const copy=negotiationFixture({world:MacroWorld.fromCheckpoint(f.w.checkpoint()),config:f.config,seed:false,learning:true,discoverQuotes:true});
 copy.scheduler.restoreCheckpoint(f.scheduler.checkpoint());
 f.scheduler.advance(2n);while(!copy.scheduler.advance(2n,{budget:1}).complete){}
 const later=turns(f.w).filter(e=>e.at===2n);
 assert.deepEqual(later.map(e=>e.evidence.negotiation.action),["propose","accept"]);
 const p=later[0].evidence.negotiation;assert.equal(p.proposal.legs[0].amount,2n);
 assert.deepEqual(p.learning.discovery,[{id:p.proposal.id,sourceEvent:counter.id}]);assert.ok(later[0].causes.includes(counter.id));
 assert.equal(sales(f.w).length,1);assert.equal(sales(f.w)[0].evidence.outcome,"settled");
 assert.equal(f.ledger.account("note.1").balance,2n);
 assert.equal(f.experience.verifyNegotiationLearning().verified,3);
 assert.deepEqual(f.w.checkpoint(),copy.w.checkpoint());assert.deepEqual(f.scheduler.checkpoint(),copy.scheduler.checkpoint());
});
