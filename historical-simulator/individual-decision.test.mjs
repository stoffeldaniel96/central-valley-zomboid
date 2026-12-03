import test from "node:test";
import assert from "node:assert/strict";
import {rankIndividualChoices,installIndividualDecision} from "./individual-decision.mjs";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {ActivityCommitments} from "./activity-commitments.mjs";
const subject={template:"human",state:"susceptible",tags:[]};
const motivation={version:1,id:"individual",forces:[{id:"food",metric:"food",unit:"ratio",channel:"food",lower:1,scale:1},{id:"health",metric:"health",unit:"ratio",channel:"health",lower:1,scale:1}],activation:[{force:"food",above:0},{force:"health",above:0}],tradeoff:{channelWeights:{food:2,health:1}}};
const limits={horizonTicks:12,discountTicks:12,maxDepth:2,maxNodes:32};
const action=(id,minimum,delta,requires=[])=>({id,ticks:1,minimum,delta,requires});
function fixture(){
 const initial={cash:3n,time:4n,energy:3n,material:1n,food:0n,health:0n},opening={actor:1n,revision:5,at:10n,quantities:initial},resources=["cash","time","energy","material"];
 const choices=[{id:"shop",costs:{cash:2n,time:2n,energy:1n},owner:"shop",duration:2n,region:"market"},{id:"repair",costs:{time:3n,energy:2n,material:1n},owner:"repair",duration:3n,region:"home"},{id:"rest",costs:{time:2n},owner:"rest",duration:2n,region:"home"},{id:"expensive",costs:{cash:4n},owner:"expensive",duration:1n,region:"home"}];
 const actions=[action("shop",{cash:2n,time:2n,energy:1n},{cash:-2n,time:-2n,energy:-1n,food:2n}),action("repair",{time:3n,energy:2n,material:1n},{time:-3n,energy:-2n,material:-1n,health:2n}),action("rest",{time:2n},{time:-2n,energy:2n,health:1n}),action("expensive",{cash:4n},{cash:-4n,food:2n})];
 const graph={initial,metrics:{food:{quantity:"food",unit:"ratio",scale:2n},health:{quantity:"health",unit:"ratio",scale:2n}},roots:Object.fromEntries(choices.map(c=>[c.id,c.id])),actions};
 return {actor:1n,subject,opening,resources,motivation,graph,limits,choices};
}
test("time, money, energy and material are shared exact constraints, not separately spendable budgets",()=>{
 const f=fixture(),r=rankIndividualChoices(f);
 assert.equal(r.selected,"shop");assert.equal(r.candidates.find(x=>x.id==="expensive").reason,"insufficient-opening-resource");
 const after=r.candidates.find(x=>x.id==="shop").after;assert.equal(after.cash,1n);assert.equal(after.time,2n);assert.equal(after.energy,2n);assert.equal(f.opening.quantities.cash,3n);
});
test("admission excludes unavailable geography and protected time without creating occurrences",()=>{
 const f=fixture(),world={time:10n,revision:5,locate:()=>({...subject,region:"home"})},commitments=new ActivityCommitments(world);
 commitments.protect({actor:1n,owner:"rest",first:12n,every:24n,duration:2n,until:14n});
 const queue=[],rules={},executed=[],scheduler={time:10n,register:r=>rules[r.id]=r,schedule:(rule,t)=>queue.push({rule,...t})};
 const id=installIndividualDecision(scheduler,{actor:1n,firstAt:10n,every:5n,preview:()=>f,admit:({choice,actor})=>choice.region!==world.locate(actor).region?"not-present":!commitments.canAcquire(actor,choice.owner,choice.duration)?"commitment-conflict":null,execute:({choice,decision})=>{executed.push(choice.id);assert.equal(decision.candidates.find(c=>c.id==="shop").reason,"not-present");assert.equal(decision.candidates.find(c=>c.id==="repair").reason,"commitment-conflict")}});
 rules[id].execute({world,time:10n,activation:queue.shift(),schedule:scheduler.schedule});assert.deepEqual(executed,["rest"]);assert.equal(commitments.owner(1n),null);
});
test("costs must match the offered root and the graph must share the authoritative opening vector",()=>{
 const f=fixture();assert.throws(()=>rankIndividualChoices({...f,opening:{...f.opening,quantities:{...f.opening.quantities,cash:8n}}}),/opening quantities/);
 assert.throws(()=>rankIndividualChoices({...f,choices:[{...f.choices[0],costs:{cash:1n}},...f.choices.slice(1)]}),/resource cost/);
 assert.throws(()=>rankIndividualChoices({...f,blocked:{unknown:"not-present"}}),/Unbound/);
});
test("conditional future income cannot fund an infeasible present root",()=>{
 const f=fixture();f.graph.actions.push(action("future-wage",{}, {cash:100n},["expensive"]));
 const r=rankIndividualChoices(f);assert.equal(r.candidates.find(c=>c.id==="expensive").eligible,false);
});
test("registered generic opportunities dispatch exactly one present action",()=>{
 const f=fixture(),world={time:10n,revision:5,locate:()=>subject},registry=createOpportunityRegistry(),executed=[];
 for(const c of f.choices)registry.register({id:c.id,discover:()=>({choices:[c],roots:{[c.id]:c.id},actions:[f.graph.actions.find(a=>a.id===c.id)]}),execute:({choice})=>executed.push(choice.id)});
 const queue=[],rules={},scheduler={time:10n,register:r=>rules[r.id]=r,schedule:(rule,t)=>queue.push({rule,...t})};
 const id=installIndividualDecision(scheduler,{actor:1n,firstAt:10n,every:5n,preview:()=>({...f,...registry.compose({world,actor:1n,initial:f.graph.initial,metrics:f.graph.metrics,context:{}})})});
 rules[id].execute({world,time:10n,activation:queue.shift(),schedule:scheduler.schedule});assert.deepEqual(executed,["shop"]);assert.equal(queue[0].at,15n);
});
test("mutating admission adapters cannot dispatch a decision",()=>{
 const f=fixture(),world={time:10n,revision:5,locate:()=>subject},queue=[],rules={},scheduler={time:10n,register:r=>rules[r.id]=r,schedule:(rule,t)=>queue.push({rule,...t})};
 const id=installIndividualDecision(scheduler,{actor:1n,firstAt:10n,every:5n,preview:()=>f,admit:()=>{world.revision++;return null},execute:()=>{throw Error("unexpected execution")}});
 assert.throws(()=>rules[id].execute({world,time:10n,activation:queue.shift(),schedule:scheduler.schedule}),/mutated world/);
});
