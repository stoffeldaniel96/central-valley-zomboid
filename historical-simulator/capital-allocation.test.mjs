import test from "node:test";
import assert from "node:assert/strict";
import {rankCapitalChoices,installCapitalAllocation} from "./capital-allocation.mjs";
const subject={template:"human",state:"susceptible",tags:[]};
const limits={horizonTicks:12,discountTicks:10,maxDepth:3,maxNodes:32};
const action=(id,minimum,delta,requires=[],successBps=10000)=>({id,ticks:1,minimum,delta,requires,successBps});
function fixture(chance=10000,debtWeight=1){
 const position={actor:1n,revision:0,at:0n,balance:2n},motivation={version:1,id:"capital-test",forces:[{id:"cash",metric:"cash",unit:"ratio",channel:"cash",lower:1,scale:1},{id:"debt",metric:"debt",unit:"ratio",channel:"debt",upper:0,scale:1}],activation:[{force:"debt",above:0}],tradeoff:{channelWeights:{cash:2,debt:debtWeight}}};
 const graph={initial:{cash:2n,debt:2n,stock:0n},metrics:{cash:{quantity:"cash",unit:"ratio",scale:4n},debt:{quantity:"debt",unit:"ratio",scale:2n}},roots:{repay:"repay",replenish:"replenish"},actions:[action("repay",{cash:2n,debt:2n},{cash:-2n,debt:-2n}),action("replenish",{cash:2n},{cash:-2n,stock:2n}),action("sale",{stock:2n},{stock:-2n,cash:4n},["replenish"],chance),action("later-payment",{cash:2n,debt:2n},{cash:-2n,debt:-2n},["sale"])]};
 return {actor:1n,subject,position,motivation,graph,limits,choices:[{id:"repay",spend:2n},{id:"replenish",spend:2n}]};
}
test("future conditional returns can change the selected present use of the same cash",()=>{
 const a=fixture(10000,2),r=rankCapitalChoices(a);
 assert.equal(r.selected,"replenish");assert.equal(r.candidates.find(x=>x.id==="replenish").path[0].id,"replenish");
 assert.equal(a.position.balance,2n);assert.equal(a.graph.initial.stock,0n);
 assert.equal(rankCapitalChoices(fixture(0,2)).selected,"repay");
});
test("hold is a valid outcome when no root improves the actor's motivations",()=>{
 assert.equal(rankCapitalChoices(fixture(0,0.1)).selected,null);
 const f=fixture();assert.equal(rankCapitalChoices({...f,choices:[],graph:null}).selected,null);
});
test("cash binding and root coverage are strict; partial search fails closed",()=>{
 const f=fixture();assert.throws(()=>rankCapitalChoices({...f,position:{...f.position,balance:3n}}),/opening cash/);
 assert.throws(()=>rankCapitalChoices({...f,choices:[{id:"repay",spend:1n},f.choices[1]]}),/root cash/);
 assert.throws(()=>rankCapitalChoices({...f,choices:[f.choices[0]]}),/Unbound/);
 const r=rankCapitalChoices({...f,limits:{...limits,maxNodes:1}});assert.equal(r.complete,false);assert.equal(r.selected,null);
});
test("scheduler dispatches only a present root and never executes its projected future path",()=>{
 const world={revision:0,locate:()=>subject},queue=[],rules={},executed=[];
 const scheduler={time:0n,register:r=>rules[r.id]=r,schedule:(rule,t)=>queue.push({rule,...t})};
 const id=installCapitalAllocation(scheduler,{actor:1n,firstAt:0n,every:4n,preview:()=>fixture(10000,2),execute:x=>{executed.push(x.choice.id);assert.equal(x.expectedRevision,0);world.revision++}});
 const t=queue.shift();rules[id].execute({world,time:0n,activation:t,schedule:scheduler.schedule});
 assert.deepEqual(executed,["replenish"]);assert.equal(queue[0].at,4n);assert.equal(world.revision,1);
});
test("mutation during preview and stale positions cannot authorize execution",()=>{
 const world={revision:0,locate:()=>subject},rules={},queue=[];
 const scheduler={time:0n,register:r=>rules[r.id]=r,schedule:(rule,t)=>queue.push({rule,...t})};
 const id=installCapitalAllocation(scheduler,{actor:1n,firstAt:0n,every:4n,preview:()=>{world.revision++;return fixture()},execute:()=>{throw Error("unexpected execution")}});
 assert.throws(()=>rules[id].execute({world,time:0n,activation:queue[0],schedule:scheduler.schedule}),/mutated world/);
});
