import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installScheduledTraversal} from "./scheduled-traversal.mjs";
const nodes=["a","b","c"].map(id=>({id,region:id}));
const edge=(id,from,to,condition=null)=>({id,from,to,lane:"lane."+id,condition,geometry:null,coarse:{ticks:3n,capacity:10n,flow:{numerator:2n,denominator:1n},modes:["walk"]}});
const edges=[edge("ab","a","b",{region:"a",id:"road"}),edge("bc","b","c"),edge("ac","a","c")];
const job=(id,start,end,firstAt=1n,routes=[["ab","bc"],["ac"]])=>({id,origin:"a",destination:"c",template:"human",members:[{start,end}],traveler:{mode:"walk"},firstAt,routes});
function fixture({world,seed=true,jobs=[job("one",0n,4n)],roads=edges}={}){
 if(!world){world=new MacroWorld({id:"scheduled",count:20n,initialState:"susceptible"});world.partition("world",[...nodes.map(n=>({id:n.region,count:n.id==="a"?20n:0n})),...roads.map(e=>({id:e.lane,kind:"transit",count:0n}))]);world.defineCondition({region:"a",id:"road",value:true})}
 const scheduler=new ActivationScheduler({world}),runtime=installScheduledTraversal(scheduler,{nodes,edges:roads,jobs,seed,retryTicks:2n});
 return {w:world,s:scheduler,r:runtime};
}
test("actual intermediate edge and node occupancy with service-derived duration",()=>{
 const {w,s,r}=fixture();s.advance(1n);assert.equal(w.locate(0n).region,"lane.ab");assert.equal(r.state("one").due,5n);assert.equal(r.serviceAt("ab"),3n);
 s.advance(5n,{budget:2});assert.equal(w.locate(0n).region,"b");assert.equal(r.state("one").phase,"node");
 s.advance(5n);assert.equal(w.locate(0n).region,"lane.bc");s.advance(9n);assert.equal(w.locate(0n).region,"c");assert.equal(r.state("one").phase,"done");assert.equal(w.eventCount,4);assert.equal(w.total,20n);
});
test("closure in transit holds actual occupancy; reopening resumes without rewriting history",()=>{
 const {w,s,r}=fixture();s.advance(1n);w.setCondition({region:"a",id:"road",value:false,reason:"Closure"});const closure=w.eventCount;
 s.advance(5n);assert.equal(w.locate(0n).region,"lane.ab");assert.equal(r.state("one").due,7n);const wait=w.events(closure,1)[0];assert.equal(wait.evidence.traversal.reason,"exit-restricted");assert.ok(wait.causes.includes(closure));
 w.setCondition({region:"a",id:"road",value:true,reason:"Reopen"});s.advance(7n);assert.equal(w.locate(0n).region,"lane.bc");s.advance(11n);assert.equal(w.locate(0n).region,"c");
});
test("route changes at actual node cite obstruction and only use supplied alternatives",()=>{
 const {w,s,r}=fixture();w.setCondition({region:"a",id:"road",value:false,reason:"Closure"});const closure=w.eventCount;s.advance(1n);assert.equal(w.locate(0n).region,"lane.ac");assert.equal(r.state("one").route,1);
 const e=w.events(closure,1)[0];assert.equal(e.evidence.traversal.reason,"alternative-intention-admitted");assert.ok(e.causes.includes(closure));assert.equal(e.evidence.traversal.alternatives[0].reason,"physical-restriction");
});
test("shared edge service and occupancy gate simultaneous cohorts",()=>{
 const jobs=[job("one",0n,8n,1n,[["ab","bc"]]),job("two",8n,12n,1n,[["ab","bc"]])],{w,s,r}=fixture({jobs});
 s.advance(1n);assert.equal(w.locate(8n).region,"a");assert.equal(r.state("two").due,3n);
 s.advance(3n);assert.equal(w.locate(8n).region,"a");s.advance(7n);assert.equal(w.locate(8n).region,"lane.ab");assert.equal(w.locate(0n).region,"lane.bc");
 s.advance(20n);assert.equal(w.summary("c").total,12n);
});
test("checkpoint continuation preserves active service and exact current identities",()=>{
 const a=fixture();a.s.advance(1n);const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(12n);while(!b.s.advance(12n,{budget:1}).complete){}assert.deepEqual(b.w.checkpoint(),a.w.checkpoint());assert.deepEqual(b.s.checkpoint(),a.s.checkpoint());
});
test("geometry drives scheduled duration and actual blockage, not placeholder capacity",()=>{
 const traveler={mode:"walk",widthMm:600n,heightMm:1800n,lengthMm:400n,lateralGapMm:400n,longitudinalGapMm:600n,speedMmPerTick:1000n,maxGrade:500000n};
 const geometry={id:"ab",lengthMm:10000n,widthMm:2000n,heightMm:2400n,obstructionMm:0n,grade:0n,surfaceSpeed:1000000n,open:true,modes:["walk"]};
 const roads=edges.map(e=>e.id==="ab"?{...e,geometry,coarse:null}:e),jobs=[{...job("one",0n,4n),traveler}];
 const a=fixture({roads,jobs});a.s.advance(1n);assert.equal(a.r.state("one").due,12n);assert.equal(a.w.events(0,1)[0].evidence.traversal.assessment.occupancyCapacity,20n);
 const b=fixture({roads:roads.map(e=>e.id==="ab"?{...e,geometry:{...geometry,widthMm:500n}}:e),jobs});b.s.advance(1n);assert.equal(b.w.locate(0n).region,"lane.ac");
});
