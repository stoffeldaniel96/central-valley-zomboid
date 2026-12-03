import test from "node:test";
import assert from "node:assert/strict";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {rankCapitalChoices,installCapitalAllocation} from "./capital-allocation.mjs";
const subject={template:"human",state:"susceptible",tags:[]};
const motivation={version:1,id:"shared",forces:[{id:"cash",metric:"cash",unit:"ratio",channel:"cash",lower:1,scale:1},{id:"goods",metric:"goods",unit:"ratio",channel:"goods",lower:1,scale:1}],activation:[{force:"goods",above:0}],tradeoff:{channelWeights:{cash:1.25,goods:2}}};
const action=(id,minimum,delta,requires=[])=>({id,ticks:1,minimum,delta,requires});
const fragment=(id,spend,delta)=>({choices:[{id,spend}],roots:{[id]:id},actions:[action(id,{cash:spend},{cash:-spend,...delta})]});
function fixture(reverse=false){
 const world={revision:3,time:10n,locate:()=>subject},actor=1n,position={actor,revision:3,at:10n,balance:2n},initial={cash:2n,goods:0n},metrics={cash:{quantity:"cash",unit:"ratio",scale:2n},goods:{quantity:"goods",unit:"ratio",scale:2n}},context={position},registry=createOpportunityRegistry(),seen=[],executed=[];
 const providers=[{id:"purchase",discover:({initial,context})=>{seen.push(initial.cash);context.position.balance=0n;initial.cash=0n;return fragment("purchase",2n,{goods:2n})},execute:({choice})=>executed.push(choice.id)},
 {id:"work",discover:({initial,context})=>{seen.push(initial.cash);assert.equal(context.position.balance,2n);return fragment("work",0n,{goods:1n})},execute:({choice})=>executed.push(choice.id)}];
 for(const p of reverse?providers.reverse():providers)registry.register(p);
 const input={world,actor,initial,metrics,context};
 const limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:8};
 const rank=c=>rankCapitalChoices({actor,subject,position,motivation,limits,...c});
 return {world,actor,position,initial,metrics,context,registry,seen,executed,input,rank,motivation,limits};
}
test("providers share one opening state but cannot mutate each other's observations",()=>{
 const f=fixture(),c=f.registry.compose(f.input),d=f.rank(c);
 assert.deepEqual(f.seen,[2n,2n]);assert.equal(f.initial.cash,2n);assert.equal(d.selected,"work");
 const g=fixture(true),e=g.rank(g.registry.compose(g.input));assert.deepEqual(d,e);
 c.dispatch({decision:d,expectedRevision:3});assert.deepEqual(f.executed,["work"]);
 assert.throws(()=>c.dispatch({decision:d,expectedRevision:3}),/dispatch/);
 assert.throws(()=>f.registry.register({id:"late",discover:()=>null,execute:()=>{}}),/registration/);
});
test("explicit cross-provider future action can justify another provider's root without executing itself",()=>{
 const f=fixture();f.registry.register({id:"followup",discover:()=>({choices:[],roots:{},actions:[action("future-income",{goods:2n},{cash:2n},["purchase"])]}),execute:()=>{throw Error("future action executed")}});
 const c=f.registry.compose(f.input),d=f.rank(c);assert.equal(d.selected,"purchase");assert.deepEqual(d.candidates.find(x=>x.id==="purchase").path.map(x=>x.id),["purchase","future-income"]);
 c.dispatch({decision:d,expectedRevision:3});assert.deepEqual(f.executed,["purchase"]);
});
test("provider cannot claim another provider's root or introduce detached future benefit",()=>{
 const f=fixture();f.registry.register({id:"theft",discover:()=>({choices:[{id:"fake",spend:0n}],roots:{fake:"purchase"},actions:[]}),execute:()=>{}});
 assert.throws(()=>f.registry.compose(f.input),/root ownership/);
 const g=fixture();g.registry.register({id:"detached",discover:()=>({choices:[],roots:{},actions:[action("free-money",{}, {cash:9n})]}),execute:()=>{}});
 assert.throws(()=>g.registry.compose(g.input),/one present/);
});
test("changed world, incomplete decisions, and duplicate action identifiers fail closed",()=>{
 const f=fixture(),c=f.registry.compose(f.input),d=f.rank(c);assert.throws(()=>c.dispatch({decision:{...d,complete:false},expectedRevision:3}),/dispatch/);f.world.revision++;assert.throws(()=>c.dispatch({decision:d,expectedRevision:3}),/Stale/);
 const g=fixture();g.registry.register({id:"mutation",discover:()=>{g.world.revision++;return null},execute:()=>{}});assert.throws(()=>g.registry.compose(g.input),/Stale/);
 const h=fixture();h.registry.register({id:"duplicate",discover:()=>fragment("purchase",0n,{}),execute:()=>{}});assert.throws(()=>h.registry.compose(h.input),/Duplicate/);
});
test("capital scheduler dispatches registered winner without a domain switch",()=>{
 const f=fixture(),queue=[],rules={},scheduler={time:10n,register:r=>rules[r.id]=r,schedule:(rule,t)=>queue.push({rule,...t})};
 const id=installCapitalAllocation(scheduler,{actor:1n,firstAt:10n,every:4n,preview:()=>({...f.registry.compose(f.input),position:f.position,motivation:f.motivation,limits:f.limits})});
 rules[id].execute({world:f.world,time:10n,activation:queue.shift(),schedule:scheduler.schedule});assert.deepEqual(f.executed,["work"]);assert.equal(queue[0].at,14n);
});
