import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {SpatialEncounterSampler} from "./spatial-encounter.mjs";
const N=1000000000000n;
function fixture(count=10n){
 const w=new MacroWorld({id:"encounters",count,initialState:"susceptible"});w.partition("world",[{id:"a",count},{id:"b",count:0n}]);
 const sampler=new SpatialEncounterSampler({world:w,region:"a",ratePerTick:1000000n,maxPairs:count,minimumOverlap:2n});return {w,s:sampler};
}
const move=(w,from,to,start,end)=>w.transferRanges({expectedRevision:w.revision,from,to,template:"human",state:"susceptible",ranges:[{start,end}],reason:"Test traversal"});
test("trillion identities produce compressed paired encounters without enumerating persons",()=>{
 const {w,s}=fixture(N);w.advanceLifecycle(2n);const r=s.sample({expectedRevision:w.revision});assert.equal(r.pairs,N/2n);const e=w.events(0,1)[0];assert.equal(e.batches,N/2n);assert.equal(e.participants[0].ranges.length,1);assert.equal(e.participants[1].ranges.length,1);assert.equal(w.total,N);assert.equal(w.summary("a").total,N);
});
test("leave-and-return does not imply continuous overlap; replay is bounded and arrivals wait for next window",()=>{
 const {w,s}=fixture();w.advanceLifecycle(1n);move(w,"a","b",0n,4n);move(w,"b","a",0n,4n);w.advanceLifecycle(2n);
 const first=s.sample({expectedRevision:w.revision,eventBudget:1});assert.equal(first.status,"work-budget");assert.equal(w.eventCount,2);
 const result=s.sample({expectedRevision:w.revision,eventBudget:1});assert.equal(result.eligible,6n);assert.equal(result.pairs,3n);
 const e=w.events(2,1)[0];assert.ok(e.participants.every(p=>p.ranges.every(r=>r.start>=4n)));
 w.advanceLifecycle(4n);assert.equal(s.sample({expectedRevision:w.revision}).eligible,10n);
});
test("no contact before minimum overlap, stale revision fails, repeated same tick cannot commit another window",()=>{
 const {w,s}=fixture();assert.equal(s.sample({expectedRevision:w.revision}).status,"overlap-too-short");assert.throws(()=>s.sample({expectedRevision:w.revision+1}),/Stale/);w.advanceLifecycle(2n);assert.equal(s.sample({expectedRevision:w.revision}).status,"committed");assert.equal(s.sample({expectedRevision:w.revision}).status,"overlap-too-short");
});
