import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const model=compileSubjectiveValuation({version:1,id:"reference-valuation",motivation:{version:1,id:"reference-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4},{id:"water",metric:"water",unit:"liter",channel:"need",lower:4,scale:4},{id:"obligation",metric:"debt",unit:"claim",channel:"obligation",upper:0,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:2,obligation:1}}}});
const lot=(unit,quantity)=>({unit,quantity}),effect=(unit,delta)=>({unit,delta}),use=(id,costs,effects,p=10000)=>({id,costs,delay:0n,outcomes:[{probabilityBps:p,effects},...(p===10000?[]:[{probabilityBps:10000-p,effects:{}}])],evidence:[1]});
function input({cash=4n,food=2n,water=0n,meals=0,liters=0,debt=0,probability=10000,give=[],receive=[],plans}={}){
 const uses=[use("eat", [lot("beans",1n)],{food:effect("meal",4)}),use("drink",[lot("water",1n)],{water:effect("liter",4)}),use("buy-water",[lot("note",4n)],{water:effect("liter",4)},probability),use("pay-debt",[lot("note",4n)],{debt:effect("claim",-4)})];
 return {actor:0n,subject:{template:"human",state:"susceptible",tags:[]},at:0n,horizon:8n,holdings:[lot("note",cash),lot("beans",food),lot("water",water)],measurements:{food:{unit:"meal",value:meals},water:{unit:"liter",value:liters},debt:{unit:"claim",value:debt}},uses,plans:plans??[{id:"meal",uses:["eat"]},{id:"drink",uses:["drink"]},{id:"purchase",uses:["buy-water"]},{id:"pay",uses:["pay-debt"]},{id:"meal-and-purchase",uses:["eat","buy-water"]},{id:"meal-and-drink",uses:["eat","drink"]},{id:"meal-and-pay",uses:["eat","pay-debt"]},{id:"double-spend",uses:["buy-water","pay-debt"]}],offer:{give,receive},evidence:[1]};
}
test("cash exchange utility derives from expected future access and changes without changing denomination",()=>{
 const offer={cash:0n,food:2n,give:[lot("beans",1n)],receive:[lot("note",4n)]};
 const ordinary=model.evaluate(input(offer)),disrupted=model.evaluate(input({...offer,probability:0+1000}));
 assert.equal(ordinary.eligible,true);assert.equal(ordinary.score,2);assert.equal(ordinary.candidate.selected.id,"meal-and-purchase");
 assert.ok(Math.abs(disrupted.score-0.2)<1e-10);assert.equal(disrupted.eligible,true);
 const noExchange=input(offer);noExchange.uses=noExchange.uses.filter(x=>x.id!=="buy-water");noExchange.plans=noExchange.plans.filter(x=>!x.uses.includes("buy-water"));
 const result=model.evaluate(noExchange);assert.equal(result.eligible,false);assert.equal(result.score,0);
});
test("institutional obligations can preserve tender value independently of exchange opportunities",()=>{
 const q=input({cash:0n,food:2n,liters:4,debt:4,give:[lot("beans",1n)],receive:[lot("note",4n)],probability:1000});
 const v=model.evaluate(q);assert.equal(v.score,1);assert.equal(v.candidate.selected.id,"meal-and-pay");assert.equal(v.eligible,true);
 assert.equal(v.candidate.plans.find(p=>p.id==="double-spend").status,"unavailable");
});
test("barter needs no monetary numeraire and marginal value changes with existing satisfaction",()=>{
 const q={cash:0n,food:2n,give:[lot("beans",1n)],receive:[lot("water",1n)]};
 const v=model.evaluate(input(q));assert.equal(v.score,2);assert.equal(v.eligible,true);
 const satiated=model.evaluate(input({...q,liters:4}));assert.equal(satiated.score,0);assert.equal(satiated.eligible,false);
 const desperate=model.evaluate(input({...q,food:1n}));assert.equal(desperate.score,0);assert.equal(desperate.eligible,false);
});
test("expected pressure is nonlinear and computed per outcome, not from an average resource quantity",()=>{
 const q=input({cash:0n,food:2n,give:[lot("beans",1n)],receive:[lot("note",4n)],probability:5000});
 q.uses.find(x=>x.id==="buy-water").outcomes[0].effects.water.delta=8;
 const v=model.evaluate(q);assert.equal(v.score,1);assert.equal(v.candidate.selected.forces.find(x=>x.forceId==="water").pressure,0.5);
 assert.equal(v.candidate.selected.outcomes.length,2);
});
test("unknown perceived resources and measurements fail closed; incoming funds cannot finance outgoing leg",()=>{
 const q=input({cash:null,food:2n,give:[lot("note",1n)],receive:[lot("water",1n)]});assert.equal(model.evaluate(q).offerStatus,"unknown");
 const r=input({cash:0n,give:[lot("note",1n)],receive:[lot("note",4n)]});assert.equal(model.evaluate(r).offerStatus,"insufficient");
 const s=input({give:[lot("beans",1n)],receive:[lot("water",1n)]});s.measurements.water=null;assert.equal(model.evaluate(s).eligible,false);
 const t=input({cash:null,give:[lot("beans",1n)],receive:[lot("water",1n)]});assert.equal(model.evaluate(t).eligible,false);
});
test("valuation is deterministic, read only, exact for holdings beyond Number precision and validates typed effects",()=>{
 const q=input({cash:900719925474099300n,food:2n,give:[lot("note",900719925474099299n)],receive:[lot("water",1n)]}),before=structuredClone(q);
 assert.deepEqual(model.evaluate(q),model.evaluate(q));assert.deepEqual(q,before);assert.equal(model.evaluate(q).offerStatus,"available");
 const bad=input();bad.uses[0].outcomes[0].effects.food.unit="liter";assert.throws(()=>model.evaluate(bad),/Incompatible prospective effect unit/);
 const invalid=input();invalid.uses[0].outcomes[0].probabilityBps=9999;assert.throws(()=>model.evaluate(invalid),/sum to 10000/);
 const duplicated=input();duplicated.plans.push({id:"twice",uses:["eat","eat"]});assert.throws(()=>model.evaluate(duplicated),/Invalid prospective portfolio/);
});
test("pressure limits inspect adverse outcomes and not just their average",()=>{
 const restricted=compileSubjectiveValuation({version:1,id:"restricted",motivation:{version:1,id:"safety",forces:[{id:"water",metric:"water",unit:"liter",channel:"need",lower:4,scale:4}],activation:[{force:"water",above:0}],tradeoff:{channelWeights:{need:1},maxPressure:{water:0.4}}}});
 const q={actor:0n,subject:{template:"human",state:"susceptible"},at:0n,horizon:8n,holdings:[lot("note",0n)],measurements:{water:{unit:"liter",value:0}},uses:[use("buy",[lot("note",1n)],{water:effect("liter",4)},9000)],plans:[{id:"purchase",uses:["buy"]}],offer:{give:[],receive:[lot("note",1n)]}};
 const v=restricted.evaluate(q);assert.equal(v.eligible,false);assert.ok(v.reasons.includes("prospective outcome violates pressure constraint"));assert.equal(v.candidate.selected.forces[0].worstPressure,1);
});

test("time horizon excludes opportunities outside the individual's planning window",()=>{
 const q=input({cash:0n,food:2n,give:[lot("beans",1n)],receive:[lot("note",4n)]});
 q.uses.find(u=>u.id==="buy-water").delay=9n;
 const short=model.evaluate(q);assert.equal(short.score,0);assert.equal(short.eligible,false);assert.equal(short.candidate.plans.find(p=>p.id==="purchase").status,"outside-horizon");
 q.horizon=9n;const longer=model.evaluate(q);assert.equal(longer.score,2);assert.equal(longer.eligible,true);
 assert.deepEqual(model.evaluate(longer.snapshot),longer);
 longer.snapshot.holdings[0].quantity=123n;assert.equal(q.holdings[0].quantity,0n);
});
test("independent valuations admit barter when both parties benefit but reject monetary tender without prospective uses",()=>{
 const seller=input({cash:0n,food:2n,give:[lot("beans",1n)],receive:[lot("water",1n)]});
 const buyer=input({cash:4n,food:0n,water:2n,give:[lot("water",1n)],receive:[lot("beans",1n)]});buyer.actor=1n;
 assert.equal(model.evaluate(seller).eligible,true);assert.equal(model.evaluate(buyer).eligible,true);
 seller.offer.receive=[lot("note",4n)];seller.uses=seller.uses.filter(u=>u.id!=="buy-water");seller.plans=seller.plans.filter(p=>!p.uses.includes("buy-water"));
 buyer.offer.give=[lot("note",4n)];
 assert.equal(model.evaluate(buyer).eligible,true);assert.equal(model.evaluate(seller).eligible,false);
 // A possible water exchange restores the same note's desirability.
 seller.uses.push(use("buy-water",[lot("note",4n)],{water:effect("liter",4)},10000));seller.plans.push({id:"meal-and-purchase",uses:["eat","buy-water"]});
 assert.equal(model.evaluate(seller).eligible,true);
});

test("uncertain future requirements give surplus instrumental value without a money force",()=>{
 const m=compileSubjectiveValuation({version:1,id:"forecast-test",motivation:{version:1,id:"forecast-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}},temporal:{version:2}});
 const q={actor:0n,subject:{template:"human",state:"susceptible",tags:[]},at:0n,horizon:4n,holdings:[lot("note",0n)],measurements:{food:{unit:"meal",value:4}},uses:[{id:"buy",delay:3n,costs:[lot("note",1n)],outcomes:[{probabilityBps:10000,effects:{food:effect("meal",4)}}],evidence:[]}],plans:[{id:"purchase",uses:["buy"]}],offer:{give:[],receive:[lot("note",1n)]},evidence:[1],timeline:{checkpoints:[{delay:2n,weight:1,changes:{}},{delay:4n,weight:1,changes:{}}],needForecasts:[{id:"disruption",delay:3n,evidence:[1],outcomes:[{probabilityBps:2500,changes:{food:effect("meal",-4)}},{probabilityBps:7500,changes:{}}]}]}};
 const v=m.evaluate(q);assert.equal(v.current.selected.score,0.125);assert.equal(v.candidate.selected.score,0);assert.equal(v.score,0.125);assert.equal(v.eligible,true);
 assert.deepEqual(m.evaluate(v.snapshot),v);
 const baseline=structuredClone(q);delete baseline.timeline.needForecasts;assert.equal(m.evaluate(baseline).score,0);
 const bad=structuredClone(q);bad.timeline.needForecasts[0].evidence=[2];assert.throws(()=>m.evaluate(bad),/Missing prospective need causal evidence/);
 const over=structuredClone(q);over.timeline.needForecasts=Array.from({length:5},(_,i)=>({id:"shock."+i,delay:3n,outcomes:Array.from({length:4},()=>({probabilityBps:2500,changes:{}}))}));assert.throws(()=>m.evaluate(over),/Prospective outcome budget exceeded/);
});

test("downside sensitivity changes portfolio choice without changing forecasts or hard constraints",()=>{
 const definition={version:1,id:"risk-test",motivation:{version:1,id:"risk-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}},temporal:{version:2}};
 const q={actor:0n,subject:{template:"human",state:"susceptible",tags:[]},at:0n,horizon:4n,holdings:[lot("note",0n)],measurements:{food:{unit:"meal",value:0}},uses:[{id:"risky",delay:1n,costs:[lot("note",1n)],outcomes:[{probabilityBps:9000,effects:{food:effect("meal",4)}},{probabilityBps:1000,effects:{}}],evidence:[]},{id:"safe",delay:1n,costs:[lot("note",1n)],outcomes:[{probabilityBps:10000,effects:{food:effect("meal",3)}}],evidence:[]}],plans:[{id:"risky-plan",uses:["risky"]},{id:"safe-plan",uses:["safe"]}],offer:{give:[],receive:[lot("note",1n)]},evidence:[],timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}]}};
 const mean=compileSubjectiveValuation(definition).evaluate(q);
 assert.equal(mean.candidate.selected.id,"risky-plan");
 const model=compileSubjectiveValuation({...definition,risk:{version:1,tailBps:2000,forceWeightsBps:{food:10000}}});
 const v=model.evaluate(q),risky=v.candidate.plans.find(p=>p.id==="risky-plan").forces[0];
 assert.equal(v.candidate.selected.id,"safe-plan");
 assert.ok(Math.abs(risky.expectedPressure-0.1)<1e-12);
 assert.ok(Math.abs(risky.tailPressure-0.5)<1e-12);
 assert.equal(risky.worstPressure,1);assert.equal(v.score,0.75);
 assert.deepEqual(compileSubjectiveValuation(model.definition).evaluate(v.snapshot),v);
 const neutral=compileSubjectiveValuation({...definition,risk:{version:1,tailBps:2000,forceWeightsBps:{food:0}}}).evaluate(q);
 assert.equal(neutral.score,mean.score);assert.equal(neutral.candidate.selected.id,mean.candidate.selected.id);
 const restricted=compileSubjectiveValuation({...definition,motivation:{...definition.motivation,tradeoff:{channelWeights:{need:1},maxPressure:{food:0.4}}},risk:{version:1,tailBps:10000,forceWeightsBps:{food:0}}}).evaluate(q);
 assert.deepEqual(restricted.candidate.plans.find(p=>p.id==="risky-plan").constraintFailures,["food"]);
 assert.throws(()=>compileSubjectiveValuation({...definition,risk:{version:1,tailBps:0,forceWeightsBps:{food:10000}}}),/Invalid prospective risk policy/);
 assert.throws(()=>compileSubjectiveValuation({...definition,risk:{version:1,tailBps:2000,forceWeightsBps:{food:10001}}}),/Invalid prospective risk weight/);
});
