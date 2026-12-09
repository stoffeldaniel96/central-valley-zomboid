import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {normalizeCarryingForecast,applyCarryingTransitions,measureCarryingCapacity} from "./carrying-forecast.mjs";
const lot=(unit,quantity)=>({unit,quantity}),effect=(unit,delta)=>({unit,delta});
const model=compileSubjectiveValuation({version:1,id:"carrying-model",motivation:{version:1,id:"carrying-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}},temporal:{version:2}});
const conversion=(id,from,to,numerator=1n,denominator=1n,delay=2n)=>({id,from,to,numerator,denominator,delay,evidence:[1]});
const use=(id,delay,costs,receive,effects={})=>({id,delay,costs,outcomes:[{probabilityBps:10000,effects,receive}],evidence:[]});
function fixture(){
 return {actor:0n,subject:{template:"human",state:"susceptible",tags:[]},at:0n,horizon:4n,holdings:[lot("note",1n),lot("ambient",4n),lot("preserved",0n),lot("spoiled",0n)],measurements:{food:{unit:"meal",value:0}},uses:[use("preserve",1n,[lot("ambient",4n),lot("note",1n)],[lot("preserved",4n)]),use("eat",3n,[lot("preserved",4n)],[],{food:effect("meal",4)})],plans:[{id:"preserve-only",uses:["preserve"]},{id:"eat-only",uses:["eat"]},{id:"preserve-and-eat",uses:["preserve","eat"]}],offer:{give:[],receive:[]},evidence:[1],timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}],carrying:{version:1,transitions:[conversion("spoil","ambient","spoiled")],pools:[{id:"storage",fixed:4n,occupancy:[{unit:"ambient",perUnit:1n},{unit:"preserved",perUnit:1n},{unit:"spoiled",perUnit:1n}],capacity:[],evidence:[1]}]}}};
}
test("forecast spoilage conserves projected material; preservation competes for actual projected funds",()=>{
 const q=fixture(),before=structuredClone(q),v=model.evaluate(q),retain=v.current.plans.find(p=>p.id==="retain").outcomes[0];
 assert.equal(retain.holdings.find(h=>h.unit==="ambient").quantity,0n);
 assert.equal(retain.holdings.find(h=>h.unit==="spoiled").quantity,4n);
 assert.equal(retain.actions.find(a=>a.kind==="condition-transition").quantity,4n);
 assert.equal(retain.capacityChecks.at(-1).pools[0].occupied,4n);
 assert.equal(v.current.selected.id,"preserve-and-eat");assert.equal(v.current.selected.score,0);
 const kept=v.current.plans.find(p=>p.id==="preserve-only").outcomes[0];
 assert.equal(kept.holdings.find(h=>h.unit==="preserved").quantity,4n);
 assert.equal(kept.holdings.find(h=>h.unit==="note").quantity,0n);
 assert.equal(kept.actions.find(a=>a.kind==="condition-transition").quantity,0n);
 const poor=structuredClone(q);poor.holdings.find(h=>h.unit==="note").quantity=0n;
 const noMoney=model.evaluate(poor);assert.equal(noMoney.current.selected.score,1);
 assert.deepEqual(model.evaluate(v.snapshot),v);assert.deepEqual(q,before);
});
test("shared storage has no invented marginal rent; expansion and disposal compete for resources",()=>{
 const q=fixture();q.holdings.push(lot("shelf",0n));q.holdings.find(h=>h.unit==="ambient").quantity=2n;
 q.timeline.carrying.pools[0].capacity=[{unit:"shelf",perUnit:2n}];
 q.uses=[use("expand",0n,[lot("note",1n)],[lot("shelf",1n)]),use("dispose",0n,[lot("ambient",2n)],[])];
 q.plans=[{id:"expand",uses:["expand"]},{id:"dispose",uses:["dispose"]}];
 q.offer={give:[],receive:[lot("ambient",2n)]};
 const free=model.evaluate(q);assert.deepEqual(free.candidate.plans.find(p=>p.id==="retain").constraintFailures,[]);
 assert.equal(free.candidate.plans.find(p=>p.id==="retain").score,free.current.plans.find(p=>p.id==="retain").score);
 q.offer.receive[0].quantity=4n;
 const v=model.evaluate(q),get=id=>v.candidate.plans.find(p=>p.id===id);
 assert.deepEqual(get("retain").constraintFailures,["capacity:storage"]);
 assert.deepEqual(get("expand").constraintFailures,[]);assert.deepEqual(get("dispose").constraintFailures,[]);
 assert.equal(get("expand").outcomes[0].capacityChecks[0].pools[0].capacity,6n);
 assert.equal(get("dispose").outcomes[0].capacityChecks[0].pools[0].occupied,4n);
 q.plans=[];const blocked=model.evaluate(q);
 assert.ok(blocked.reasons.includes("prospective outcome exceeds carrying capacity"));
});
test("same-phase condition conversions use opening quantity, are exact and reject competing sources",()=>{
 const opening=new Map([["fresh",900719925474099301n],["stale",3n],["waste",0n]]);
 const raw={version:1,transitions:[conversion("a","fresh","stale",1n,2n),conversion("b","stale","waste")],pools:[]},context={horizon:4n,balances:opening,evidence:[1]};
 const p=normalizeCarryingForecast(raw,context),r=applyCarryingTransitions(p,2n,opening);
 assert.equal(r.balances.get("fresh"),450359962737049651n);
 assert.equal(r.balances.get("stale"),450359962737049650n);assert.equal(r.balances.get("waste"),3n);
 assert.equal([...r.balances.values()].reduce((a,b)=>a+b,0n),[...opening.values()].reduce((a,b)=>a+b,0n));
 assert.equal(opening.get("stale"),3n);assert.deepEqual(measureCarryingCapacity(p,r.balances),[]);
 assert.throws(()=>normalizeCarryingForecast({...raw,transitions:[...raw.transitions,conversion("c","fresh","waste")]},context),/Competing carrying transition sources/);
 const bad=structuredClone(raw);bad.transitions[0].evidence=[2];assert.throws(()=>normalizeCarryingForecast(bad,context),/Missing carrying causal evidence/);
});
test("unknown condition or capacity holdings fail closed and delayed arrivals avoid earlier decay",()=>{
 const q=fixture();q.holdings.find(h=>h.unit==="spoiled").quantity=null;
 assert.equal(model.evaluate(q).current.complete,false);
 const r=fixture();r.holdings.find(h=>h.unit==="ambient").quantity=0n;r.uses=[];r.plans=[];
 r.timeline.inflows=[{id:"delivery",delay:2n,outcomes:[{probabilityBps:10000,receive:[lot("ambient",4n)]}],evidence:[]}];
 const result=model.evaluate(r).current.selected.outcomes[0];
 assert.equal(result.holdings.find(h=>h.unit==="ambient").quantity,4n);assert.equal(result.holdings.find(h=>h.unit==="spoiled").quantity,0n);
});
