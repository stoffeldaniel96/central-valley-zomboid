import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const lot=(unit,quantity)=>({unit,quantity});
const model=compileSubjectiveValuation({version:1,id:"contingent-model",motivation:{version:1,id:"contingent-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}},temporal:{version:2}});
const terms={give:[lot("raw",1n)],receive:[lot("note",1n)]};
function fixture(){
 return {actor:0n,subject:{template:"human",state:"susceptible",tags:[]},at:0n,horizon:5n,holdings:[lot("note",5n),lot("raw",1n),lot("food",0n)],measurements:{food:{unit:"meal",value:0}},evidence:[1,2],offer:structuredClone(terms),uses:[{id:"purchase",delay:3n,costs:[lot("note",1n)],outcomes:[{probabilityBps:5000,effects:{},receive:[lot("food",1n)]},{probabilityBps:5000,effects:{},costs:[]}],requiresExternal:[[{kind:"external",id:"manufacture",outcomes:[0]}]],evidence:[2]},{id:"eat",delay:4n,costs:[lot("food",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:4}}}],evidence:[]}],plans:[{id:"buy-and-eat",uses:["purchase","eat"]}],timeline:{checkpoints:[{delay:5n,weight:1,changes:{}}],externalActivities:[{id:"manufacture",actor:1n,mechanism:"perceived-production",delay:2n,offer:structuredClone(terms),outcomes:[{id:"completed",probabilityBps:5000},{id:"not-completed",probabilityBps:5000}],evidence:[1]}]}};
}
test("enabling another actor can give a raw sale value beyond surplus money without granting their output",()=>{
 const q=fixture(),before=structuredClone(q),v=model.evaluate(q);
 assert.equal(v.current.selected.score,1);assert.equal(v.candidate.selected.score,0.75);assert.equal(v.score,0.25);assert.equal(v.eligible,true);
 const rows=v.candidate.selected.outcomes;
 assert.equal(rows.length,3);assert.equal(rows.reduce((n,b)=>n+b.probability,0),1);
 const failed=rows.find(b=>b.actions.some(a=>a.id==="manufacture"&&a.outcome===1));
 assert.equal(failed.holdings.find(h=>h.unit==="note").quantity,6n);
 assert.equal(failed.holdings.find(h=>h.unit==="food").quantity,0n);
 assert.equal(failed.actions.find(a=>a.id==="purchase").status,"external-prerequisite-unsatisfied");
 const success=rows.find(b=>b.actions.some(a=>a.id==="eat"&&a.status==="attempted"));
 assert.equal(success.probability,0.25);assert.equal(success.holdings.find(h=>h.unit==="note").quantity,5n);
 assert.deepEqual(model.evaluate(v.snapshot),v);assert.deepEqual(q,before);
 const other=fixture();other.offer={give:[],receive:[lot("note",1n)]};
 const unsupported=model.evaluate(other);assert.equal(unsupported.score,0);
 assert.equal(unsupported.candidate.selected.outcomes[0].actions.find(a=>a.kind==="external-activity").status,"offer-not-realized");
});
test("conditional external activity follows completed local exchange and gates later external stages",()=>{
 const q=fixture();q.offer={give:[],receive:[]};
 q.uses.push({id:"supply",delay:0n,costs:[lot("raw",1n)],outcomes:[{probabilityBps:5000,effects:{},receive:[lot("note",1n)]},{probabilityBps:5000,effects:{},costs:[]}],evidence:[1]});
 const stage=q.timeline.externalActivities[0];delete stage.offer;
 stage.requires=[[{kind:"activity",id:"supply",outcomes:[0]}]];
 q.timeline.externalActivities.push({id:"arrival",actor:1n,mechanism:"perceived-arrival",delay:3n,requires:[[{kind:"external",id:"manufacture",outcomes:[0]}]],outcomes:[{id:"arrived",probabilityBps:10000}],evidence:[2]});
 const purchase=q.uses.find(u=>u.id==="purchase");purchase.delay=4n;purchase.requiresExternal=[[{kind:"external",id:"arrival",outcomes:[0]}]];
 q.uses.find(u=>u.id==="eat").delay=5n;
 q.plans=[{id:"chain",uses:["supply","purchase","eat"]},{id:"without-supply",uses:["purchase","eat"]}];
 const v=model.evaluate(q),chain=v.current.plans.find(p=>p.id==="chain");
 assert.equal(chain.score,0.875);assert.equal(v.current.selected.id,"chain");
 assert.equal(v.current.plans.find(p=>p.id==="without-supply").score,1);
 assert.ok(chain.outcomes.some(b=>b.actions.some(a=>a.id==="manufacture"&&a.status==="prerequisite-unsatisfied")));
 assert.equal(chain.outcomes.reduce((n,b)=>n+b.probability,0),1);
});
test("external stages enforce attribution, exact timing, evidence and no invented receipts",()=>{
 const q=fixture(),bad=mutate=>{const c=structuredClone(q);mutate(c);return c};
 assert.throws(()=>model.evaluate(bad(c=>c.timeline.externalActivities[0].actor=0n)),/Invalid external activity identity or timing/);
 assert.throws(()=>model.evaluate(bad(c=>c.timeline.externalActivities[0].evidence=[3])),/Missing external activity causal evidence/);
 assert.throws(()=>model.evaluate(bad(c=>c.timeline.externalActivities[0].outcomes[0].receive=[lot("food",1n)])),/Invalid contingent forecast contract/);
 assert.throws(()=>model.evaluate(bad(c=>c.uses[0].delay=2n)),/Invalid external prerequisite identity or timing/);
 assert.throws(()=>model.evaluate(bad(c=>c.uses[0].requiresExternal[0][0].outcomes=[2])),/Invalid external prerequisite outcomes/);
 assert.throws(()=>model.evaluate(bad(c=>c.timeline.externalActivities[0].requires=[[{kind:"external",id:"manufacture",outcomes:[0]}]])),/Invalid external prerequisite identity or timing/);
 const over=bad(c=>{c.timeline.externalActivities=Array.from({length:8},(_,i)=>({...c.timeline.externalActivities[0],id:i?"stage."+i:"manufacture"}))});
 assert.throws(()=>model.evaluate(over),/Prospective outcome budget exceeded/);
});

test("counterpart-scoped enabling offer and competing purchases respect finite external output",()=>{
 const q=fixture(),stage=q.timeline.externalActivities[0];
 stage.offer.counterpart=1n;q.offer.counterpart=1n;
 stage.outcomes=[{id:"completed",probabilityBps:10000,output:[lot("food",1n)]}];
 const purchase=q.uses[0];purchase.outcomes=[{probabilityBps:10000,effects:{},receive:[lot("food",1n)]}];
 purchase.externalClaims=[{stage:"manufacture",unit:"food",quantity:1n}];
 q.uses.push({...structuredClone(purchase),id:"purchase-again"});
 q.plans.push({id:"both",uses:["purchase","purchase-again","eat"]});
 const v=model.evaluate(q),row=v.candidate.plans.find(p=>p.id==="both").outcomes[0];
 assert.equal(v.score,1);assert.equal(row.actions.find(a=>a.id==="purchase-again").status,"external-stock-insufficient");
 assert.equal(row.holdings.find(h=>h.unit==="note").quantity,5n);
 assert.equal(row.externalStock[0].quantity,0n);
 const wrong=structuredClone(q);wrong.offer.counterpart=2n;assert.equal(model.evaluate(wrong).score,0);
 const absent=structuredClone(q);delete absent.offer.counterpart;assert.equal(model.evaluate(absent).score,0);
 const invalid=structuredClone(q);invalid.uses[0].externalClaims[0].quantity=2n;assert.throws(()=>model.evaluate(invalid),/Invalid external stock claim/);
 assert.deepEqual(model.evaluate(v.snapshot),v);
});
test("failed purchase leaves predicted stock available to a subsequent attempt",()=>{
 const q=fixture(),stage=q.timeline.externalActivities[0];stage.outcomes=[{id:"completed",probabilityBps:10000,output:[lot("food",1n)]}];
 q.uses[0].externalClaims=[{stage:"manufacture",unit:"food",quantity:1n}];
 q.uses.push({...structuredClone(q.uses[0]),id:"purchase-again"});
 q.plans=[{id:"both",uses:["purchase","purchase-again","eat"]}];
 const v=model.evaluate(q),row=v.candidate.plans.find(p=>p.id==="both");
 assert.equal(row.score,0.25);assert.equal(row.outcomes.reduce((n,o)=>n+o.probability,0),1);
 assert.ok(row.outcomes.some(o=>o.actions.some(a=>a.id==="purchase-again"&&a.status==="external-stock-insufficient")));
 assert.ok(row.outcomes.every(o=>o.actions.filter(a=>a.kind==="use"&&a.receive?.some(x=>x.unit==="food")).length<=1));
});
