import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {normalizeCarryingForecast,applyCarryingTransitions,applyCarryingExposures,measureCarryingCapacity} from "./carrying-forecast.mjs";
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

function exposureFixture(){
 const q=fixture();
 q.holdings=[lot("note",1n),lot("power",2n),lot("fridge",1n),lot("ambient",0n),lot("preserved",4n),lot("spoiled",0n)];
 q.timeline.carrying.exposures=[{id:"refrigerate",firstDelay:1n,every:1n,count:2,priority:0,trigger:{unit:"fridge",minimum:1n},costs:[{unit:"note",fixed:1n,perUnit:0n},{unit:"power",fixed:0n,perUnit:1n}],unpaid:[{from:"preserved",to:"ambient",numerator:1n,denominator:1n}],evidence:[1]}];
 q.timeline.carrying.transitions=[conversion("spoil","ambient","spoiled",1n,1n,3n)];
 q.uses=[use("earn",0n,[],[lot("note",1n)]),use("eat",4n,[lot("preserved",4n)],[],{food:effect("meal",4)})];
 q.plans=[{id:"earn",uses:["earn"]},{id:"eat",uses:["eat"]},{id:"earn-and-eat",uses:["earn","eat"]}];return q;
}
test("recurring carrying expenditure competes with other uses and failure creates later decay",()=>{
 const q=exposureFixture(),before=structuredClone(q),v=model.evaluate(q),retain=v.current.plans.find(p=>p.id==="retain").outcomes[0];
 const charges=retain.actions.filter(a=>a.kind==="carrying-exposure");
 assert.deepEqual(charges.map(a=>a.status),["paid","unpaid"]);
 assert.equal(charges[1].paid.length,0);
 assert.equal(retain.holdings.find(h=>h.unit==="power").quantity,1n);
 assert.equal(retain.holdings.find(h=>h.unit==="spoiled").quantity,4n);
 assert.equal(v.current.selected.id,"earn-and-eat");assert.equal(v.current.selected.score,0);
 assert.equal(v.current.selected.outcomes[0].holdings.find(h=>h.unit==="power").quantity,0n);
 assert.deepEqual(model.evaluate(v.snapshot),v);assert.deepEqual(q,before);
});
test("disposing of trigger before due avoids future exposure; prior receipts can fund an exact deadline",()=>{
 const q=exposureFixture();q.uses=[use("dispose",0n,[lot("fridge",1n)],[])];q.plans=[{id:"dispose",uses:["dispose"]}];
 const v=model.evaluate(q),disposed=v.current.plans.find(p=>p.id==="dispose").outcomes[0];
 assert.deepEqual(disposed.actions.filter(a=>a.kind==="carrying-exposure").map(a=>a.status),["not-exposed","not-exposed"]);
 assert.equal(disposed.holdings.find(h=>h.unit==="note").quantity,1n);
 // This fixture deliberately specifies no separate disposal-induced loss of refrigeration.
 q.uses=[];q.plans=[];q.timeline.inflows=[{id:"payment",delay:2n,outcomes:[{probabilityBps:10000,receive:[lot("note",1n)]}],evidence:[]}];
 const result=model.evaluate(q).current.selected.outcomes[0];
 assert.deepEqual(result.actions.filter(a=>a.kind==="carrying-exposure").map(a=>a.status),["paid","paid"]);
});
test("carrying exposures require explicit priority, preserve atomicity, and reject unknown context",()=>{
 const q=exposureFixture(),r=q.timeline.carrying.exposures[0];
 const opening=new Map(q.holdings.map(h=>[h.unit,h.quantity])),ctx={horizon:4n,balances:opening,evidence:[1]};
 const other={...r,id:"other",priority:1,paid:[],unpaid:[]};
 const raw={...q.timeline.carrying,exposures:[other,r]};
 const policy=normalizeCarryingForecast(raw,ctx),next=applyCarryingExposures(policy,1n,opening);
 assert.deepEqual(next.actions.map(a=>[a.id,a.status]),[["refrigerate","paid"],["other","unpaid"]]);
 assert.equal(next.balances.get("power"),1n);assert.equal(opening.get("note"),1n);
 assert.throws(()=>normalizeCarryingForecast({...raw,exposures:[{...other,priority:0},r]},ctx),/Ambiguous carrying exposure priority/);
 assert.throws(()=>normalizeCarryingForecast({...raw,exposures:[{...r,count:33}]},ctx),/Invalid recurring carrying exposure schedule/);
 q.holdings.find(h=>h.unit==="power").quantity=null;
 assert.equal(model.evaluate(q).current.complete,false);
});
