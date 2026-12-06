import test from "node:test";
import assert from "node:assert/strict";
import {compileTraversal,flowOverWindow} from "./traversal-model.mjs";
const m=compileTraversal(),edge={id:"door",lengthMm:10000n,widthMm:2000n,heightMm:2400n,obstructionMm:0n,grade:0n,surfaceSpeed:1000000n,open:true,modes:["walk","car"]};
const traveler={mode:"walk",widthMm:600n,heightMm:1800n,lengthMm:400n,lateralGapMm:400n,longitudinalGapMm:600n,speedMmPerTick:1000n,maxGrade:500000n};
const ev=(e={},t={},occupancy=0n)=>m.evaluate({edge:{...edge,...e},traveler:{...traveler,...t},occupancy});
test("physical clearance is distinct from preferred spacing and mode",()=>{
 const a=ev();assert.equal(a.lanes,2n);assert.equal(a.occupancyCapacity,20n);assert.equal(a.travelTicks,10n);assert.equal(flowOverWindow(a,10n),20n);
 const b=ev({widthMm:650n});assert.equal(b.feasible,true);assert.equal(b.lanes,1n);assert.ok(b.transitionLikelihood<a.transitionLikelihood);
 assert.deepEqual(ev({widthMm:500n}).reasons,["width"]);
 assert.deepEqual(ev({heightMm:1500n}).reasons,["height"]);
 assert.deepEqual(ev({modes:["walk"]},{mode:"car"}).reasons,["mode"]);
 assert.deepEqual(ev({obstructionMm:1500n}).reasons,["width"]);
});
test("traveler size, slope, surface, congestion and speed affect capacity and delay",()=>{
 const a=ev(),b=ev({grade:250000n,surfaceSpeed:500000n},{},10n);
 assert.ok(b.travelTicks>a.travelTicks);assert.ok(b.transitionLikelihood<a.transitionLikelihood);assert.ok(flowOverWindow(b,10n)<flowOverWindow(a,10n));
 assert.deepEqual(ev({grade:600000n}).reasons,["grade"]);
 const car=ev({widthMm:4000n},{mode:"car",widthMm:1800n,lengthMm:4000n,lateralGapMm:600n,longitudinalGapMm:2000n,speedMmPerTick:4000n});
 assert.equal(car.lanes,1n);assert.equal(car.occupancyCapacity,1n);
});
test("fractional throughput accumulates over a window without per-tick rounding",()=>{
 const a=ev({}, {speedMmPerTick:100n});assert.equal(flowOverWindow(a,1n),0n);assert.equal(flowOverWindow(a,10n),2n);
});
test("complications are deterministic and physical failure is not a random draw",()=>{
 const input={edge:{...edge,widthMm:600n},traveler,occupancy:5n},key={seed:"s",world:"w",actor:2n**70n,occurrence:"trip-1"};
 const a=m.attempt(input,key);assert.deepEqual(m.attempt(input,key),a);assert.ok(["clear","complication"].includes(a.outcome));
 assert.equal(m.attempt({...input,edge:{...input.edge,open:false}},key).outcome,"physically-blocked");
 assert.throws(()=>ev({widthMm:0n}),/geometry/);
});
