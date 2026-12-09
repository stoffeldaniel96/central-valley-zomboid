import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {EconomicExperience,estimatedExchangeUse} from "./economic-experience.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const unit=(unit,form,denomination,issuer)=>({unit,form,denomination,issuer});
const account=(id,owner,unit,opening)=>({id,owner:owner===null?{kind:"boundary",id:"opening"}:{kind:"individual",id:String(owner)},unit,opening,signers:owner===null?[]:[owner]});
function fixture(world=null,config=null){
 const w=world??new MacroWorld({id:"economic-experience",count:4n,initialState:"susceptible"});
 if(!world){w.defineCondition({region:"world",id:"power",value:true});w.defineCondition({region:"world",id:"network",value:true});w.defineResource({region:"world",id:"shelf",unit:"goods",amount:4n});w.defineResource({region:"world",id:"collection",unit:"goods",amount:0n});}
 const units=[unit("note","physical","USD","us"),unit("water","physical","water","none"),unit("deposit","claim","USD","bank")];
 config??={version:1,source:"synthetic experience fixture",accounts:units.flatMap(u=>{const a=u.unit==="water"?0n:40n,b=u.unit==="water"?40n:0n;return [account(u.unit+".a",0n,u.unit,a),account(u.unit+".b",1n,u.unit,b),account(u.unit+".source",null,u.unit,-a-b)]}),settlement:{version:1,units,terminals:[{id:"terminal",region:"world",units:["deposit"],requires:[{region:"world",id:"power",value:true}]}],credentials:[{id:"card",account:"deposit.a",holder:0n}],acceptance:[{actor:0n,minimum:5000},{actor:1n,minimum:6000}],custody:{version:1,sites:[],initial:[]},merchants:[{id:"shop",region:"world",stock:"shelf",unit:"goods",owner:{kind:"individual",id:"1"},prices:[{unit:"note",perLot:2n}],collection:[{buyer:0n,stock:"collection"}]}]}};
 const settings={version:1,actors:[0n,1n,2n,3n],topics:[{id:"water",region:"world",give:"note",receive:"water",quantity:1n,kind:"reciprocal"},{id:"notes",region:"world",give:"water",receive:"note",quantity:2n,kind:"reciprocal"},{id:"card-water",region:"world",give:"deposit",receive:"water",quantity:1n,kind:"reciprocal"},{id:"retail",region:"world",give:"note",receive:"goods",quantity:1n,kind:"merchant"}],samples:4,maxAgeTicks:8n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}};
 const ledger=new EconomicLedger(w,config),experience=new EconomicExperience(w,ledger,settings);
 const attempt=(amount=2n,value=9000,tender="note")=>ledger.settle({buyer:0n,seller:1n,purpose:"reference water purchase",legs:[{from:tender+".a",to:tender+".b",amount,...(tender==="deposit"?{terminal:"terminal",credential:"card"}:{})},{from:"water.b",to:"water.a",amount:1n}],assessments:[{actor:1n,value,basis:"reference appraisal"},{actor:0n,value:9000,basis:"reference need"}]},{expectedRevision:w.revision});
 const checkout=()=>ledger.checkout({merchant:"shop",quantity:1n,buyerAssent:true,offer:{buyer:0n,seller:1n,purpose:"reference retail",legs:[{from:"note.a",to:"note.b",amount:2n}],assessments:[{actor:1n,value:9000,basis:"reference appraisal"}]}},{expectedRevision:w.revision});
 const share=(from,to,sourceEvent,topic="water")=>experience.share({from,to,topic,sourceEvent},{expectedRevision:w.revision});
 return {w,config,ledger,experience,attempt,checkout,share,settings};
}
test("economic observations distinguish quote, actual settlement, quantity and participant knowledge",()=>{
 const {w,experience:x,attempt,checkout}=fixture();
 assert.equal(x.estimate(0n,"water",2n).probabilityBps,5000);assert.equal(x.estimate(0n,"water",2n).price.median,null);
 const a=attempt(),b=attempt(4n),c=attempt(2n,1000);
 assert.equal(a.outcome,"settled");assert.equal(c.outcome,"refused");
 const v=x.estimate(0n,"water",2n);assert.equal(v.probabilityBps,5000);assert.equal(v.directSamples,2);assert.deepEqual(v.causes,[a.eventId,c.eventId]);assert.equal(v.price.samples,2);assert.equal(v.price.low,2n);assert.equal(v.price.high,4n);assert.deepEqual(v.price.causes,[a.eventId,b.eventId]);assert.deepEqual(v.prior,{success:1,failure:1});
 assert.equal(x.estimate(0n,"water",4n).probabilityBps,6666);assert.equal(x.estimate(0n,"water",3n).probabilityBps,5000);
 assert.equal(x.estimate(2n,"water",2n).directSamples,0);assert.equal(x.estimate(2n,"water",2n).price.median,null);
 assert.equal(x.estimate(1n,"notes",1n).directSamples,2);
 const retail=checkout();assert.equal(retail.outcome,"settled");assert.equal(x.estimate(0n,"retail",2n).price.median,2n);assert.equal(x.estimate(1n,"retail",2n).directSamples,0);
 assert.equal(x.estimate(0n,"water",2n).observations.some(o=>o.sourceEvent===retail.eventId),false);
});
test("rail disruption changes only observed terms and does not reveal private diagnostic reasons",()=>{
 const {w,experience:x,attempt}=fixture();attempt(2n,9000,"deposit");attempt();
 w.setCondition({region:"world",id:"power",value:false,reason:"reference outage"});
 const r=attempt(2n,9000,"deposit");assert.equal(r.outcome,"infeasible");
 const c=x.estimate(0n,"card-water",2n);assert.equal(c.probabilityBps,5000);assert.equal(c.directSamples,2);assert.equal(c.observations.at(-1).settled,false);assert.equal(c.observations.at(-1).issues,undefined);
 assert.equal(x.estimate(0n,"water",2n).probabilityBps,6666);
 assert.equal(x.estimate(2n,"card-water",2n).probabilityBps,5000);
});
test("sourced reports propagate bounded confidence, deduplicate and restore without global omniscience",()=>{
 const {w,config,experience:x,attempt,share}=fixture();const a=attempt();
 assert.throws(()=>share(2n,3n,a.eventId),/fresh unique known source/);
 const b=share(0n,2n,a.eventId),c=share(2n,3n,a.eventId);
 assert.equal(x.estimate(2n,"water",2n).probabilityBps,6000);assert.equal(x.estimate(3n,"water",2n).probabilityBps,5555);
 assert.deepEqual(x.estimate(3n,"water",2n).causes,[a.eventId,c.event]);
 assert.ok(w.events(c.event-1,1)[0].causes.includes(b.event));
 assert.throws(()=>share(0n,2n,a.eventId),/fresh unique known source/);assert.throws(()=>share(3n,1n,a.eventId),/fresh unique known source/);
 assert.throws(()=>share(2n,0n,a.eventId),/fresh unique known source/);
 const child=fixture(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(child.experience.estimate(3n,"water",2n),x.estimate(3n,"water",2n));
 const cp=w.checkpoint();cp.events[b.event-1].evidence.amount=99n;const bad=fixture(MacroWorld.fromCheckpoint(cp),config);assert.throws(()=>bad.experience.estimate(2n,"water",2n),/Economic report replay mismatch/);
 w.advanceLifecycle(9n);assert.equal(x.estimate(2n,"water",2n).probabilityBps,5000);assert.equal(x.estimate(2n,"water",2n).price.median,null);assert.throws(()=>share(0n,1n,a.eventId),/fresh unique known source/);
});
const model=compileSubjectiveValuation({version:1,id:"experience-valuation",minimumGain:0.3,motivation:{version:1,id:"water",forces:[{id:"hydration",metric:"hydration",unit:"liter",channel:"need",lower:1,scale:1}],activation:[{force:"hydration",above:0}],tradeoff:{channelWeights:{need:1}}}});
function valuation(x,actor){
 const {use,estimate}=estimatedExchangeUse(x,{actor,topic:"water",amount:2n,id:"buy-water",delay:1n,effects:{hydration:{unit:"liter",delta:1}}});
 const v=model.evaluate({actor,subject:{template:"human",state:"susceptible"},at:estimate.asOf,horizon:4n,holdings:[{unit:"note",quantity:0n}],measurements:{hydration:{unit:"liter",value:0}},uses:[use],plans:[{id:"purchase",uses:[use.id]}],offer:{give:[],receive:[{unit:"note",quantity:2n}]},evidence:estimate.causes});
 return {estimate,v};
}
test("observed trading failures alter prospective tender utility without a currency depreciation input",()=>{
 const {experience:x,attempt,share}=fixture();
 const a=attempt();share(0n,2n,a.eventId);
 const before=valuation(x,0n);assert.ok(before.v.score>0.66);assert.equal(before.v.eligible,true);
 for(let i=0;i<4;i++)attempt(2n,1000);
 const after=valuation(x,0n);assert.ok(after.v.score<0.17);assert.equal(after.v.eligible,false);assert.equal(after.estimate.directSamples,4);
 const distant=valuation(x,2n);assert.equal(distant.estimate.probabilityBps,6000);assert.equal(distant.v.eligible,true);
 assert.deepEqual(model.evaluate(after.v.snapshot),after.v);assert.deepEqual(after.v.evidence,after.estimate.causes);
});
test("estimation authenticates underlying economic history before exposing observations",()=>{
 const {w,config,attempt}=fixture();const a=attempt(),cp=w.checkpoint();cp.events[a.eventId-1].evidence.outcome="refused";
 const broken=fixture(MacroWorld.fromCheckpoint(cp),config);assert.throws(()=>broken.experience.estimate(0n,"water",2n),/Settlement replay mismatch/);
});

test("price observations preserve exact large nominal amounts and do not treat refused quotes as realized prices",()=>{
 const initial=fixture(),config=structuredClone(initial.config),amount=900719925474099300n;
 config.accounts.find(a=>a.id==="note.a").opening=amount*3n;config.accounts.find(a=>a.id==="note.source").opening=-amount*3n;
 const {experience:x,attempt}=fixture(null,config);
 const a=attempt(amount),b=attempt(amount+1n),c=attempt(amount-1n,1000);
 const v=x.estimate(0n,"water",amount);
 assert.equal(v.price.low,amount);assert.equal(v.price.high,amount+1n);assert.deepEqual(v.price.causes,[a.eventId,b.eventId]);assert.equal(v.observations.find(o=>o.sourceEvent===c.eventId).amount,amount-1n);
 assert.deepEqual(v.causes,[a.eventId]);assert.equal(v.probabilityBps,6666);
 assert.equal(x.estimate(0n,"water",amount-1n).probabilityBps,3333);
});
