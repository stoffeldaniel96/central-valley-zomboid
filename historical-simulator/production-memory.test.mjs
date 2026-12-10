import test from "node:test";
import assert from "node:assert/strict";
import {createProductionMemory} from "./production-memory.mjs";
const ad={actor:3n,mechanism:"beans",region:"market",first:1n,every:2n,duration:1n,input:[{unit:"raw",quantity:1n}],output:[{unit:"food",quantity:2n}]};
function delivery({at=8n,event=20,observations=[],observer=0n,advertisement=ad}={}){
 return {advertisement,capability:{observer,actor:advertisement.actor,mechanism:advertisement.mechanism,observedAt:at,event,delay:2n,input:advertisement.input,output:advertisement.output},observations,evidence:[event,...observations.flatMap(o=>o.causes)]};
}
const report=(outcome="completed",observedAt=8n,encounter=20)=>({observer:0n,actor:3n,mechanism:"beans",event:1,sourceAt:4n,observedAt,outcome,causes:[1,encounter]});
const query={observer:0n,counterpart:3n,mechanism:"beans",region:"market",at:10n,prior:{success:1,failure:1}};
test("retained communicated production evidence survives encounters and does not refresh on recall",()=>{
 const m=createProductionMemory();m.remember(delivery({observations:[report()]}));
 const q=m.recall(query);
 assert.equal(q.estimate.probabilityBps,6666);assert.equal(q.capability.observedAt,8n);
 assert.equal(m.recall({...query,observer:1n}),null);
 assert.equal(m.recall({...query,region:"elsewhere"}),null);
 assert.equal(m.recall({...query,at:17n}).estimate.probabilityBps,5000);
 assert.equal(m.recall({...query,at:21n}),null);
 q.observations[0].outcome="failed";assert.equal(m.recall(query).estimate.probabilityBps,6666);
 const checkpoint=m.checkpoint(),restored=createProductionMemory();restored.restore(checkpoint,{at:10n,before:21});
 assert.deepEqual(restored.recall(query),m.recall(query));assert.deepEqual(restored.checkpoint(),checkpoint);
 assert.throws(()=>restored.restore(checkpoint,{at:7n,before:21}),/Invalid production memory checkpoint/);
 assert.throws(()=>restored.restore(checkpoint,{at:10n,before:20}),/Invalid production memory checkpoint/);
});
test("repeat statements deduplicate a cycle, censorship preserves known results and changed terms invalidate them",()=>{
 const m=createProductionMemory();m.remember(delivery({observations:[report()]}));
 m.remember(delivery({at:10n,event:30,observations:[report("unknown",10n,30)]}));
 assert.equal(m.recall(query).estimate.completed,1);assert.equal(m.recall(query).estimate.unknown,0);
 m.remember(delivery({at:10n,event:30,observations:[report("completed",10n,30)]}));
 assert.equal(m.recall(query).estimate.completed,1);
 m.remember(delivery({at:10n,event:30,observations:[{...report("completed",10n,30),event:2,causes:[2,30]}]}));
 assert.equal(m.recall(query).estimate.completed,1);
 const changed={...ad,output:[{unit:"food",quantity:3n}]};
 m.remember(delivery({at:12n,event:40,advertisement:changed}));
 assert.equal(m.recall({...query,at:12n}).estimate.probabilityBps,5000);
 assert.throws(()=>m.remember(delivery()),/Out-of-order production memory/);
});
test("bounded production memory evicts old routes deterministically and validates attribution",()=>{
 const m=createProductionMemory({maxRoutes:1});m.remember(delivery());
 m.remember(delivery({at:10n,event:30,observer:1n}));
 assert.equal(m.recall(query),null);assert.ok(m.recall({...query,observer:1n}));
 assert.throws(()=>m.remember(delivery({observations:[{...report(),observer:1n}]})),/Invalid remembered production report/);
});
