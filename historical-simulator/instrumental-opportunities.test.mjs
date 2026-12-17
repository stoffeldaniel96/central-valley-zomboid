import test from "node:test";
import assert from "node:assert/strict";
import {compileMotivation} from "./motivation-template.mjs";
import {compileInstrumental} from "./instrumental-opportunities.mjs";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
const model=compileMotivation({version:1,id:"reference-instrumental",forces:[{id:"need",metric:"goods",unit:"ratio",channel:"need",lower:1,scale:1}],activation:[{force:"need",above:0}],tradeoff:{channelWeights:{need:1}}});
const subject={template:"human",state:"susceptible",tags:[]},limits={horizonTicks:20,discountTicks:10,maxDepth:4,maxNodes:64};
const fixture=()=>({initial:{goods:0n,cash:0n},metrics:{goods:{quantity:"goods",unit:"ratio",scale:2n}},roots:{work:"work",shop:"shop"},actions:[{id:"work",ticks:2,requires:[],minimum:{},delta:{cash:2n}},{id:"shop",ticks:1,requires:[],minimum:{cash:2n},delta:{cash:-2n,goods:2n}},{id:"later-shop",ticks:3,requires:["work"],minimum:{cash:2n},delta:{cash:-2n,goods:2n}}]});
test("neutral immediate action can earn positive delayed relief through a finite prerequisite",()=>{
 const graph=fixture(),before=structuredClone(graph),p=compileInstrumental(graph,limits);
 const result=p.evaluate({owner:"work",model,subject});
 assert.equal(result.eligible,true);assert.deepEqual(result.path.map(s=>s.id),["work","later-shop"]);assert.equal(result.elapsed,5);assert.equal(result.score,10/15);assert.equal(p.evaluate({owner:"shop",model,subject}).eligible,false);assert.deepEqual(graph,before);
});
test("instrumental search rejects cyclic prerequisites, insufficient horizon and partial search",()=>{
 const graph=fixture();graph.actions[0].requires=["later-shop"];assert.throws(()=>compileInstrumental(graph,limits),/Cyclic/);
 const short=compileInstrumental(fixture(),{...limits,maxDepth:1});assert.equal(short.evaluate({owner:"work",model,subject}).eligible,false);
 const limited=compileInstrumental(fixture(),{...limits,maxNodes:1});assert.equal(limited.evaluate({owner:"work",model,subject}).reason,"search-budget");
});
test("instrumental reference economy escapes repeated unproductive shopping",()=>{
 const immediate=runReferenceEconomy({competitive:"goods"}).final,delayed=runReferenceEconomy({competitive:"instrumental"}).final;
 assert.equal(immediate.produced,0n);assert.ok(delayed.produced>0n);assert.ok(delayed.consumed>immediate.consumed);assert.ok(delayed.unfulfilled<immediate.unfulfilled);assert.ok(Object.values(delayed.checks).every(Boolean));
});
test("instrumental choice diagnostics and history survive checkpoint continuation",()=>{
 const a=createReferenceEconomy({competitive:"instrumental"});a.scheduler.advance(1n);assert.ok(a.competition.decision(0n).projections.length);
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});assert.deepEqual(b.competition.decision(0n),a.competition.decision(0n));
 a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});

test("exclusive continuations cannot both contribute to an instrumental path",()=>{
 const graph={initial:{goods:0n},metrics:{goods:{quantity:"goods",unit:"ratio",scale:2n}},roots:{work:"work"},
  actions:[{id:"work",ticks:1,requires:[],minimum:{},delta:{}},
   {id:"a",ticks:1,requires:["work"],minimum:{},delta:{goods:1n},exclusiveGroup:"post-work"},
   {id:"b",ticks:1,requires:["work"],minimum:{},delta:{goods:1n},exclusiveGroup:"post-work"}]};
 const r=compileInstrumental(graph,limits).evaluate({owner:"work",model,subject});
 assert.deepEqual(r.path.map(x=>x.id),["work","a"]);assert.equal(r.after.goods,1n);
 delete graph.actions[2].exclusiveGroup;
 assert.equal(compileInstrumental(graph,limits).evaluate({owner:"work",model,subject}).after.goods,2n);
 graph.actions[2].exclusiveGroup="invalid group";
 assert.throws(()=>compileInstrumental(graph,limits),/Invalid instrumental action/);
});
