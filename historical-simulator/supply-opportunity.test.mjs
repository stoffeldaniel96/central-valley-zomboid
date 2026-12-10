import test from "node:test";
import assert from "node:assert/strict";
import {estimateRecordedContact} from "./contact-forecast.mjs";
import {augmentContingentSupply} from "./supply-opportunity.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const lot=(unit,quantity)=>({unit,quantity});
const obs=(sourceAt,sourceEvent,counterpart=1n)=>({sourceAt,sourceEvent,counterpart,region:"market"});
test("dated contact estimates use distinct closed windows and exclude unrelated contacts",()=>{
 const q={actor:0n,counterpart:1n,region:"market",at:12n,encounter:20,delay:3n,maxAge:12n,observations:[obs(1n,1),obs(4n,3),obs(4n,4),obs(7n,8),obs(9n,11),obs(10n,12,2n)]};
 const v=estimateRecordedContact(q);
 assert.deepEqual(v.windows.map(w=>[w.start,w.end,w.arrivalEvent]),[[1n,4n,3],[9n,12n,20]]);
 assert.equal(v.arrived,2);assert.equal(v.missed,0);assert.equal(v.probabilityBps,10000);
 const absent=estimateRecordedContact({...q,observations:[obs(5n,5)]});
 assert.equal(absent.probabilityBps,0);
 assert.equal(estimateRecordedContact({...q,observations:[]}).probabilityBps,null);
 assert.equal(estimateRecordedContact({...q,observations:[],prior:{success:1,failure:1}}).probabilityBps,5000);
});
function fixture(){
 const actor=0n,counterpart=1n,at=8n,region="market",encounter=20;
 const offer={give:[lot("raw",1n)],receive:[lot("note",1n)],counterpart};
 const context={actor,subject:{template:"human",state:"susceptible",tags:[]},at,horizon:4n,holdings:[lot("raw",1n),lot("note",5n),lot("food",0n)],measurements:{food:{unit:"meal",value:0}},evidence:[1],uses:[{id:"exchange-food.0",delay:1n,costs:[lot("note",1n)],outcomes:[{probabilityBps:2500,effects:{food:{unit:"meal",delta:4}}},{probabilityBps:7500,effects:{},costs:[]}],evidence:[]},{id:"consume-food-1",delay:4n,costs:[lot("food",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:4}}}],evidence:[]}],plans:[{id:"ordinary",uses:["exchange-food.0"]},{id:"ordinary-meal",uses:["exchange-food.0","consume-food-1"]},{id:"meal",uses:["consume-food-1"]}],timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}]}};
 const capability={observer:actor,actor:counterpart,mechanism:"production",observedAt:at,event:encounter,delay:2n,input:[lot("raw",1n)],output:[lot("food",2n)]};
 const knowledge=[{capability,observations:[{observer:actor,actor:counterpart,mechanism:"production",observedAt:at,event:2,outcome:"completed"}],evidence:[2,20]}];
 const experience={negotiationObservations:()=>[obs(5n,4)],estimateNegotiation:()=>({actor,counterpart,region,asOf:at,assent:{probabilityBps:5000,causes:[4]},settlement:{probabilityBps:10000,causes:[5]}})};
 return {context,knowledge,experience,region,encounter,offer};
}
const model=compileSubjectiveValuation({version:1,id:"contact-model",motivation:{version:1,id:"contact-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}},temporal:{version:2}});
test("contingent menu retains all original choices and separately forecasts production, contact and purchase",()=>{
 const f=fixture(),r=augmentContingentSupply(f);
 assert.equal(r.forecast.status,"estimated");assert.equal(r.forecast.arrival.probabilityBps,10000);
 assert.equal(r.forecast.exchange.probabilityBps,5000);assert.equal(r.forecast.production.probabilityBps,10000);
 assert.equal(r.forecast.addedPlans,1);assert.deepEqual(r.context.plans.slice(0,3),f.context.plans);
 assert.deepEqual(r.context.plans[3].uses,["consume-food-1","supply-chain.purchase"]);
 const v=model.evaluate({...r.context,offer:f.offer});
 assert.equal(v.current.selected.score,0.75);assert.equal(v.candidate.selected.score,0.5);assert.equal(v.score,0.25);
 assert.deepEqual(model.evaluate(v.snapshot),v);
 const wrong=model.evaluate({...r.context,offer:{...f.offer,counterpart:2n}});assert.equal(wrong.score,0);
});
test("no post-production service window or missing observations do not fabricate opportunities",()=>{
 const f=fixture(),late=fixture();late.knowledge[0].capability.delay=3n;
 assert.equal(augmentContingentSupply(late).forecast.status,"outside-horizon");
 const unknown=fixture();unknown.knowledge[0].observations=[];
 assert.equal(augmentContingentSupply(unknown).forecast.status,"unknown");
 const prior=augmentContingentSupply({...unknown,prior:{success:1,failure:1}});
 assert.equal(prior.forecast.status,"estimated");assert.equal(prior.forecast.production.probabilityBps,5000);
 assert.equal(prior.forecast.arrival.probabilityBps,6666);assert.equal(prior.forecast.use.outcomes[0].probabilityBps,3333);
 const none=fixture();none.experience={...none.experience,negotiationObservations:()=>[]};
 assert.equal(augmentContingentSupply(none).forecast.status,"unknown");
 const poor=fixture();poor.context.holdings[0].quantity=0n;
 assert.equal(augmentContingentSupply(poor).forecast.reason,"own input not available");
});
