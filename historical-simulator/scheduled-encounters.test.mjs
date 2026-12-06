import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installSpatialEncounters,encounterPeer} from "./spatial-encounter.mjs";
function fixture(world,seed=true){
 if(!world){world=new MacroWorld({id:"scheduled-contact",count:1000000000000n,initialState:"susceptible"});world.partition("world",[{id:"a",count:world.total},{id:"b",count:0n}])}
 const scheduler=new ActivationScheduler({world});installSpatialEncounters(scheduler,{sites:[{id:"a",region:"a",every:2n,minimumOverlap:2n,ratePerTick:1000000n,maxPairs:world.total}],eventBudget:1,seed});return {w:world,s:scheduler};
}
test("scheduled encounters preserve compressed peer resolution and checkpoint continuation",()=>{
 const a=fixture();a.s.advance(2n);const peer=encounterPeer(a.w,{eventId:1,actor:0n});assert.equal(peer.other,500000000000n);assert.equal(encounterPeer(a.w,{eventId:1,actor:peer.other}).other,0n);
 const b=fixture(MacroWorld.fromCheckpoint(a.w.checkpoint()),false);b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(6n);while(!b.s.advance(6n,{budget:1}).complete){}assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
});
test("scheduled bounded replay excludes departed and returned participants",()=>{
 const {w,s}=fixture();s.advance(1n);
 for(const [from,to] of [["a","b"],["b","a"]])w.transferRanges({expectedRevision:w.revision,from,to,template:"human",state:"susceptible",ranges:[{start:0n,end:4n}],reason:"Test move"});
 const r=s.advance(2n,{budget:2});assert.equal(r.complete,false);assert.equal(w.eventCount,2);
 const b=fixture(MacroWorld.fromCheckpoint(w.checkpoint()),false);b.s.restoreCheckpoint(s.checkpoint());
 s.advance(2n);b.s.advance(2n);assert.deepEqual(w.checkpoint(),b.w.checkpoint());assert.equal(encounterPeer(w,{eventId:3,actor:0n}),null);assert.equal(encounterPeer(w,{eventId:3,actor:4n}).other,500000000002n);
});
