import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {bindDependencyUses} from "./dependency-valuation.mjs";
const lot=(unit,quantity)=>({unit,quantity});
const model=compileSubjectiveValuation({version:1,id:"dependency-model",motivation:{version:1,id:"dependency-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}},temporal:{version:2}});
function fixture(){
 const context=[{key:"belief",revision:"r1"}];
 const graph={version:1,id:"cook-graph",actor:0n,asOf:0n,validUntil:3n,context,evidence:[1,2],nodes:["a","b","permit","cook"].map(id=>({id,kind:"activity",evidence:[1]})),edges:["a","b","permit"].map(id=>({id:"edge."+id,from:id,to:"cook",relation:"requires",lag:id==="a"?1n:0n,mechanism:"known."+id,evidence:[2]}))};
 const base={actor:0n,subject:{template:"human",state:"susceptible",tags:[]},at:0n,horizon:4n,holdings:[lot("note",1n),lot("fuel",1n)],measurements:{food:{unit:"meal",value:0}},evidence:[],timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}]},offer:{give:[],receive:[]}};
 const uses=[{id:"a",delay:0n,completionDelay:1n,costs:[lot("note",1n)],outcomes:[{probabilityBps:5000,effects:{}},{probabilityBps:5000,effects:{}}],evidence:[]},{id:"b",delay:0n,costs:[lot("note",1n)],outcomes:[{probabilityBps:10000,effects:{}}],evidence:[]},{id:"permit",delay:0n,costs:[],outcomes:[{probabilityBps:10000,effects:{}}],evidence:[]},{id:"cook",delay:2n,costs:[lot("fuel",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:4}}}],evidence:[]}];
 const bindings=uses.map(u=>({use:u.id,node:u.id,requires:u.id!=="cook"?[]:[[{edge:"edge.a",use:"a",outcomes:[0]},{edge:"edge.b",use:"b",outcomes:[0]}],[{edge:"edge.permit",use:"permit",outcomes:[0]}]]}));
 return {graph,context,base,bindings,uses};
}
test("explicit AND/OR dependencies gate activity on completed outcomes without creating inventory",()=>{
 const f=fixture(),before=structuredClone(f),bound=bindDependencyUses(f),v=model.evaluate(bound.context);
 const plan=ids=>v.current.plans.find(p=>p.uses.length===ids.length&&ids.every(id=>p.uses.includes(id)));
 assert.equal(plan(["cook","permit"]),undefined);
 const risky=plan(["a","cook","permit"]),safe=plan(["b","cook","permit"]),both=plan(["a","b","cook","permit"]);
 assert.equal(risky.score,0.5);assert.equal(safe.score,0);assert.equal(both.score,0.5);
 const failure=risky.outcomes.find(o=>o.actions.some(a=>a.id==="cook"&&a.status==="prerequisite-unsatisfied"));
 assert.equal(failure.holdings.find(h=>h.unit==="fuel").quantity,1n);
 assert.ok(both.outcomes.every(o=>o.actions.some(a=>a.id==="b"&&a.status==="unfunded")));
 assert.deepEqual(v.current.selected.uses,["b","cook","permit"]);
 assert.deepEqual(v.snapshot.evidence,[1,2]);assert.deepEqual(v.snapshot.uses.find(u=>u.id==="cook").evidence,[1,2]);
 assert.deepEqual(model.evaluate(v.snapshot),v);assert.deepEqual(f,before);
});
test("dependency binding rejects stale context, missing edges, wrong timing and impossible outcomes",()=>{
 const f=fixture();
 assert.throws(()=>bindDependencyUses({...f,context:[{key:"belief",revision:"r2"}]}),/Stale or foreign/);
 const wrong=structuredClone(f);wrong.bindings.find(b=>b.use==="cook").requires[0][0].edge="edge.b";assert.throws(()=>bindDependencyUses(wrong),/Invalid prerequisite edge binding/);
 const early=structuredClone(f);early.uses.find(u=>u.id==="cook").delay=1n;assert.throws(()=>bindDependencyUses(early),/Invalid prerequisite edge timing/);
 const bad=structuredClone(f);bad.bindings.find(b=>b.use==="cook").requires[0][0].outcomes=[2];assert.throws(()=>bindDependencyUses(bad),/Invalid prerequisite edge outcomes/);
});
test("direct evaluator cannot bootstrap instantaneous circular or unselected activity prerequisites",()=>{
 const q=bindDependencyUses(fixture()).context;
 const a=q.uses.find(u=>u.id==="a"),b=q.uses.find(u=>u.id==="b");a.requires=[[{use:"b",outcomes:[0]}]];
 assert.throws(()=>model.evaluate(q),/Invalid prospective prerequisite timing or identity/);
 delete a.requires;
 const cook=q.uses.find(u=>u.id==="cook");cook.requires=[[{use:"permit",outcomes:[0]}]];
 q.plans=[{id:"alone",uses:["cook"]}];
 const v=model.evaluate(q),row=v.current.plans.find(p=>p.id==="alone");
 assert.equal(row.score,1);assert.equal(row.outcomes[0].actions[0].status,"prerequisite-unsatisfied");
});
