import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {buildRecurringTimeline,buildTemporalProspectiveContext} from "./exchange-search.mjs";
const lot=(unit,quantity)=>({unit,quantity}),effect=(unit,delta)=>({unit,delta});
const model=({reserve=false,limit=false}={})=>compileSubjectiveValuation({version:1,id:"temporal",temporal:{version:1},motivation:{version:1,id:"requirements",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1},...(reserve?[{id:"buffer",metric:"buffer",unit:"note",channel:"reserve",lower:2,scale:2}]:[])],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1,...(reserve?{reserve:1}:{})},...(limit?{maxPressure:{food:0.5}}:{})}}});
const requirement={id:"meals",metric:"food",unit:"meal",nextAt:12n,every:2n,delta:-1,evidence:[1]};
const q=(delay=0n)=>({actor:0n,subject:{template:"human",state:"susceptible"},at:10n,horizon:4n,holdings:[lot("note",0n)],measurements:{food:{unit:"meal",value:1}},uses:[{id:"meal",costs:[lot("note",1n)],delay,outcomes:[{probabilityBps:10000,effects:{food:effect("meal",2)}}],evidence:[2]}],plans:[{id:"purchase",uses:["meal"]}],offer:{give:[],receive:[lot("note",1n)]},evidence:[1],timeline:buildRecurringTimeline({at:10n,horizon:4n,requirements:[requirement]}).timeline});
test("late service does not retrospectively satisfy earlier deadlines",()=>{
 const m=model(),early=m.evaluate(q(2n)),late=m.evaluate(q(4n));
 assert.equal(early.score,1);assert.equal(late.score,0.5);
 assert.equal(early.candidate.selected.forces[0].worstPressure,0);assert.equal(late.candidate.selected.forces[0].worstPressure,1);
 assert.deepEqual(late.candidate.selected.outcomes[0].checkpoints.map(p=>p.forces[0].pressure),[1,0]);
 assert.deepEqual(m.evaluate(late.snapshot),late);
 assert.equal(model({limit:true}).evaluate(q(4n)).eligible,false);
 assert.equal(model({limit:true}).evaluate(q(2n)).eligible,true);
});
test("recurring requirements combine by typed metric and cannot create unbounded deadlines",()=>{
 const {timeline,evidence}=buildRecurringTimeline({at:10n,horizon:5n,requirements:[requirement,{...requirement,id:"second",delta:-2,evidence:[3]}]});
 assert.deepEqual(timeline.checkpoints.map(p=>p.delay),[2n,4n,5n]);assert.equal(timeline.checkpoints[0].changes.food.delta,-3);assert.deepEqual(evidence,[1,3]);
 assert.throws(()=>buildRecurringTimeline({at:10n,horizon:100n,requirements:[requirement]}),/checkpoint budget/);
 assert.throws(()=>buildRecurringTimeline({at:13n,horizon:4n,requirements:[requirement]}),/recurring requirement/);
 assert.throws(()=>buildRecurringTimeline({at:10n,horizon:4n,requirements:[requirement,{...requirement,id:"different",unit:"liter"}]}),/Conflicting/);
});
test("reserve pressure derives from exact unspent holdings at each deadline",()=>{
 const m=model({reserve:true}),x=q(4n);x.holdings=[lot("note",2n)];x.offer={give:[],receive:[]};x.timeline.reserves=[{metric:"buffer",holding:"note",cap:10n}];
 const v=m.evaluate(x),plan=v.current.plans.find(p=>p.id==="purchase");
 assert.deepEqual(plan.outcomes[0].checkpoints.map(p=>p.forces.find(f=>f.forceId==="buffer").pressure),[0,0.5]);
 assert.equal(plan.forces.find(f=>f.forceId==="buffer").pressure,0.25);
 const big=structuredClone(x);big.holdings[0].quantity=900719925474099300n;
 assert.equal(m.evaluate(big).current.selected.forces.find(f=>f.forceId==="buffer").pressure,0);
 const unknown=structuredClone(x);unknown.holdings[0].quantity=null;assert.equal(m.evaluate(unknown).eligible,false);
 const forged=structuredClone(x);forged.uses[0].outcomes[0].effects.buffer=effect("note",10);assert.throws(()=>m.evaluate(forged),/contract/);
});
test("future arrival and conditional exchange success are distinct, with conservative joint budget",()=>{
 const experience={estimate:(actor,topic,amount)=>({actor,topic:{id:topic,give:"note"},amount,asOf:10n,probabilityBps:5000,causes:[2]})};
 const {uses,plans,offer,timeline,...base}=q();
 const result=buildTemporalProspectiveContext({experience,base,requirements:[requirement],opportunities:[{id:"purchase",topic:"food",amount:1n,firstDelay:2n,every:2n,count:3,arrivalBps:5000,effects:{food:effect("meal",1)},evidence:[3]}]});
 assert.equal(result.context.uses.length,2);assert.deepEqual(result.estimates.map(e=>[e.delay,e.arrivalBps,e.conditionalBps,e.probabilityBps]),[[2n,5000,5000,2500],[4n,5000,5000,2500]]);
 assert.deepEqual(result.context.uses[0].evidence,[2,3]);assert.deepEqual(result.context.evidence,[1]);
 const v=model().evaluate({...result.context,offer:{give:[],receive:[lot("note",1n)]}});
 assert.equal(v.candidate.plans.find(p=>p.uses.length===2).status,"unavailable");assert.ok(v.eligible);
 assert.equal(v.candidate.selected.outcomes.length,2);
 assert.deepEqual(v.snapshot.uses[0].forecast,{version:1,arrivalBps:5000,conditionalBps:5000,topic:"food"});
 const changed=structuredClone(v.snapshot);changed.uses[0].forecast.arrivalBps=10000;
 assert.throws(()=>model().evaluate(changed),/forecast outcome mismatch/);
 assert.deepEqual(model().evaluate(v.snapshot),v);
});
test("temporal schema is opt-in, typed and bounded",()=>{
 const m=model(),x=q();const missing=structuredClone(x);delete missing.timeline;assert.throws(()=>m.evaluate(missing),/contract/);
 const bad=structuredClone(x);bad.timeline.checkpoints[1].delay=3n;assert.throws(()=>m.evaluate(bad),/include horizon/);
 const invalid=structuredClone(x);invalid.timeline.checkpoints[0].changes.food.unit="liter";assert.throws(()=>m.evaluate(invalid),/Incompatible temporal change/);
 const prior=compileSubjectiveValuation({...m.definition,temporal:undefined});assert.throws(()=>prior.evaluate(x),/requires temporal valuation policy/);
});
