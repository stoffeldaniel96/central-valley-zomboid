import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {buildRecurringTimeline,buildTemporalProspectiveContext,projectKnownObligationReceipts} from "./exchange-search.mjs";
const lot=(unit,quantity)=>({unit,quantity}),effect=(unit,delta)=>({unit,delta});
const model=({reserve=false,limit=false,version=1}={})=>compileSubjectiveValuation({version:1,id:"temporal",temporal:{version},motivation:{version:1,id:"requirements",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1},...(reserve?[{id:"buffer",metric:"buffer",unit:"note",channel:"reserve",lower:2,scale:2}]:[])],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1,...(reserve?{reserve:1}:{})},...(limit?{maxPressure:{food:0.5}}:{})}}});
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

const inflow=(delay,p=10000,amount=1n)=>({id:"income",delay,outcomes:[{probabilityBps:p,receive:[lot("note",amount)]},...(p<10000?[{probabilityBps:10000-p,receive:[]}]:[])],evidence:[3]});
function cashflow({delay=2n,receiptDelay=2n,p=10000}={}){
 const x=q(delay);x.offer={give:[],receive:[]};x.evidence=[1,3];x.timeline.inflows=[inflow(receiptDelay,p)];return x;
}
test("prospective income funds only expenditures at or after its realization",()=>{
 const m=model({version:2}),early=m.evaluate(cashflow()),late=m.evaluate(cashflow({receiptDelay:4n}));
 assert.equal(early.current.selected.id,"purchase");assert.equal(early.current.selected.score,0);
 const failed=late.current.plans.find(p=>p.id==="purchase").outcomes[0];
 assert.equal(failed.actions.find(a=>a.id==="meal").status,"unfunded");assert.deepEqual(failed.holdings,[lot("note",1n)]);
 assert.equal(late.current.selected.score,1);
 assert.deepEqual(m.evaluate(early.snapshot),early);
});
test("uncertain income branches before affordability and does not create negative assets",()=>{
 const m=model({version:2}),x=cashflow({p:5000}),v=m.evaluate(x),plan=v.current.plans.find(p=>p.id==="purchase");
 assert.equal(plan.outcomes.length,2);assert.equal(plan.score,0.5);
 assert.deepEqual(plan.outcomes.map(o=>o.probability),[0.5,0.5]);assert.deepEqual(plan.outcomes.map(o=>o.actions.at(-1).status),["attempted","unfunded"]);
 assert.ok(plan.outcomes.every(o=>o.checkpoints.every(c=>c.holdings.every(h=>h.quantity>=0n))));
 const without=structuredClone(x);without.evidence=[1];assert.throws(()=>m.evaluate(without),/Missing prospective inflow causal evidence/);
});
test("outcome-dependent costs preserve refunds and only realized receipts enable later use",()=>{
 const m=model({version:2}),x=cashflow({receiptDelay:0n});
 x.uses=[{id:"a-attempt",delay:1n,costs:[lot("note",1n)],outcomes:[{probabilityBps:5000,effects:{},receive:[lot("beans",1n)]},{probabilityBps:5000,effects:{},costs:[]}],evidence:[]},
 {id:"b-fallback",delay:2n,costs:[lot("note",1n)],outcomes:[{probabilityBps:10000,effects:{food:effect("meal",2)}}]},
 {id:"c-consume",delay:2n,costs:[lot("beans",1n)],outcomes:[{probabilityBps:10000,effects:{food:effect("meal",2)}}]}];
 x.holdings.push(lot("beans",0n));x.plans=[{id:"contingent",uses:x.uses.map(u=>u.id)}];
 const v=m.evaluate(x),plan=v.current.selected;
 assert.equal(plan.id,"contingent");assert.equal(plan.score,0);assert.equal(plan.outcomes.length,2);
 assert.deepEqual(plan.outcomes.map(o=>o.actions.filter(a=>a.kind==="use").map(a=>a.status)),[["attempted","unfunded","attempted"],["attempted","attempted","unfunded"]]);
 assert.ok(plan.outcomes.every(o=>o.holdings.every(h=>h.quantity===0n)));
 const bad=structuredClone(x);bad.uses[0].outcomes[0].costs=[lot("note",2n)];assert.throws(()=>m.evaluate(bad),/exceeds prospective exposure/);
});
test("simultaneous use receipts cannot finance another use in the same phase",()=>{
 const m=model({version:2}),x=cashflow({receiptDelay:0n});
 x.holdings.push(lot("beans",0n));x.uses=[{id:"a-purchase",delay:2n,costs:[lot("note",1n)],outcomes:[{probabilityBps:10000,effects:{},receive:[lot("beans",1n)]}]},{id:"b-consume",delay:2n,costs:[lot("beans",1n)],outcomes:[{probabilityBps:10000,effects:{food:effect("meal",2)}}]}];x.plans=[{id:"combined",uses:["a-purchase","b-consume"]}];
 const early=m.evaluate(x).current.plans.find(p=>p.id==="combined");assert.equal(early.score,1);assert.equal(early.outcomes[0].actions.at(-1).status,"unfunded");
 x.uses[1].delay=3n;const later=m.evaluate(x).current.plans.find(p=>p.id==="combined");assert.equal(later.score,0.5);assert.equal(later.outcomes[0].actions.at(-1).status,"attempted");
});
test("cashflow builder retains explicit receipt forecasts, failed attempt costs and causal anchors",()=>{
 const experience={estimate:(actor,topic,amount)=>({actor,topic:{id:topic,give:"note"},amount,asOf:10n,probabilityBps:5000,causes:[2]})};
 const {uses,plans,offer,timeline,...base}=q();base.holdings.push(lot("beans",0n));
 const result=buildTemporalProspectiveContext({experience,base,cashflow:true,inflows:[inflow(1n)],requirements:[requirement],opportunities:[{id:"purchase",topic:"food",amount:1n,firstDelay:2n,every:2n,count:1,arrivalBps:5000,effects:{},receive:[lot("beans",1n)],evidence:[4]}]});
 assert.deepEqual(result.context.evidence,[1,3]);assert.deepEqual(result.context.uses[0].outcomes[0].receive,[lot("beans",1n)]);assert.deepEqual(result.context.uses[0].outcomes[1].costs,[]);
 const x={...result.context,offer:{give:[],receive:[]}};const m=model({version:2}),v=m.evaluate(x);
 const plan=v.current.plans.find(p=>p.uses.length===1);
 assert.deepEqual(plan.outcomes.map(o=>o.holdings),[[lot("beans",1n),lot("note",0n)],[lot("beans",0n),lot("note",1n)]]);
 assert.deepEqual(m.evaluate(v.snapshot),v);
 assert.throws(()=>model().evaluate(x),/contract/);
});

test("known receivable forecasts respect outstanding principal, creditor, revision and amended dates",()=>{
 const world={time:10n,eventCount:7},claim={id:"recurring:1:1",creditor:0n,debtor:1n,unit:"note",remaining:2n,status:"outstanding",lastEvent:7,issuedAt:5n,origin:{kind:"recurring",dueAt:8n},effectiveDueAt:12n};
 const ledger={boundTo:w=>w===world,obligation:id=>{assert.equal(id,claim.id);return structuredClone(claim)}};
 const request={id:"rent-receipt",claim:claim.id,knownEvent:7,expectedAt:12n,amount:1n,probabilityBps:5000,evidence:[6]};
 const run=(c=request,actor=0n,horizon=4n)=>projectKnownObligationReceipts({world,ledger,actor,at:10n,horizon,claims:[c]});
 const result=run();assert.deepEqual(result.inflows,[{id:"rent-receipt",delay:2n,outcomes:[{probabilityBps:5000,receive:[lot("note",1n)]},{probabilityBps:5000,receive:[]}],evidence:[6,7]}]);
 assert.equal(result.forecasts[0].remaining,2n);assert.deepEqual(run(request,0n,1n).inflows,[]);
 assert.throws(()=>run(request,1n),/receivable/);assert.throws(()=>run({...request,knownEvent:6}),/stale/);
 assert.throws(()=>run({...request,expectedAt:11n}),/claim timing/);assert.throws(()=>run({...request,amount:3n}),/receivable/);
 assert.throws(()=>projectKnownObligationReceipts({world,ledger,actor:0n,at:10n,horizon:4n,claims:[request,{...request,id:"duplicate"}]}),/receivable forecast/);
 const {uses,plans,offer,timeline,...base}=q(2n);const built=buildTemporalProspectiveContext({base,cashflow:true,inflows:result.inflows,requirements:[requirement],directUses:uses});
 const v=model({version:2}).evaluate({...built.context,offer:{give:[],receive:[]}});
 assert.equal(v.current.selected.score,0.5);assert.deepEqual(v.snapshot.evidence,[1,6,7]);assert.equal(claim.remaining,2n);
});

test("delayed production debits inputs immediately, exposes receipts only at completion, and cannot reveal outcome at start",()=>{
 const m=model({version:2}),x=cashflow({receiptDelay:0n});
 x.holdings.push(lot("beans",0n));x.uses=[{id:"produce",delay:0n,completionDelay:3n,costs:[lot("note",1n)],outcomes:[{probabilityBps:5000,effects:{},receive:[lot("beans",1n)]},{probabilityBps:5000,effects:{}}]},{id:"consume",delay:2n,costs:[lot("beans",1n)],outcomes:[{probabilityBps:10000,effects:{food:effect("meal",2)}}]}];
 x.plans=[{id:"work-and-eat",uses:["produce","consume"]}];
 const p=m.evaluate(x).current.plans.find(p=>p.id==="work-and-eat");
 assert.equal(p.score,1);assert.equal(p.outcomes.length,2);
 for(const o of p.outcomes){
  assert.equal(o.actions.find(a=>a.id==="produce"&&a.kind==="use").outcome,undefined);
  assert.equal(o.actions.find(a=>a.id==="consume").status,"unfunded");
  assert.deepEqual(o.checkpoints[0].holdings,[lot("beans",0n),lot("note",0n)]);
 }
 x.uses[1].delay=3n;
 const v=m.evaluate(x),q=v.current.plans.find(p=>p.id==="work-and-eat");
 assert.equal(q.score,0.75);
 assert.deepEqual(q.outcomes.map(o=>o.actions.find(a=>a.id==="consume").status),["attempted","unfunded"]);
 assert.deepEqual(m.evaluate(v.snapshot),v);
 const bad=structuredClone(x);bad.uses[0].outcomes[1].costs=[];
 assert.throws(()=>m.evaluate(bad),/outcome-independent starting costs/);
 bad.uses[0].completionDelay=5n;delete bad.uses[0].outcomes[1].costs;
 assert.equal(m.evaluate(bad).current.plans.find(p=>p.id==="work-and-eat").status,"outside-horizon");
});
