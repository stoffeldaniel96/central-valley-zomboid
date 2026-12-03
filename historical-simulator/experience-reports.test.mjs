import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
function fixture(){
 const w=new MacroWorld({id:"reports",count:4n,initialState:"susceptible"});
 w.partition("world",[{id:"shop",count:3n},{id:"elsewhere",count:1n}]);w.defineResource({region:"shop",id:"shelf",unit:"lot",amount:2n});
 const config={version:1,actors:[0n,1n,2n,3n],topics:[{id:"stock",region:"shop",stock:"shelf",unit:"lot",quantity:2n,source:"public shelf"}],samples:4,maxAgeTicks:5n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}};
 return {w,config,l:new ExperienceLedger(w,config)};
}
test("sourced reports transmit attenuated evidence without duplicating or refreshing its origin",()=>{
 const {w,l,config}=fixture(),o=l.observe(0n,"stock",{expectedRevision:w.revision}),share=(from,to)=>l.share({from,to,topic:"stock",sourceEvent:o.event},{expectedRevision:w.revision});
 assert.equal(l.expectation(0n,"stock").probabilityBps,6666);
 const first=share(0n,1n);assert.equal(l.expectation(1n,"stock").probabilityBps,6000);
 w.advanceLifecycle(2n);const second=share(1n,2n);assert.equal(l.expectation(2n,"stock").probabilityBps,5555);assert.equal(second.priorHeardEvent,first.event);assert.equal(second.sourceAt,0n);
 assert.throws(()=>share(0n,1n),/fresh unique/);assert.throws(()=>share(2n,0n),/fresh unique/);assert.throws(()=>share(1n,3n),/co-located/);
 const child=MacroWorld.fromCheckpoint(w.checkpoint()),replay=new ExperienceLedger(child,config);assert.deepEqual(replay.expectation(2n,"stock"),l.expectation(2n,"stock"));
 w.advanceLifecycle(6n);assert.equal(l.expectation(2n,"stock").probabilityBps,5000);assert.throws(()=>share(0n,2n),/fresh unique/);
 const cp=child.checkpoint();cp.events[second.event-1].evidence.available=false;assert.throws(()=>new ExperienceLedger(MacroWorld.fromCheckpoint(cp),config).verify(),/Experience report replay mismatch/);
});
