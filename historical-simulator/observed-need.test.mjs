import test from "node:test";
import assert from "node:assert/strict";
import {emptyObservedNeed,advanceObservedNeed,applyObservedFoodPressure,foodPreparednessDelta} from "./observed-need.mjs";
test("persistent observed need retains historical shortfall after an adequately satisfied period",()=>{
 const a=advanceObservedNeed(null,{event:1,at:24n,required:2n,allocated:0n});
 const b=advanceObservedNeed(a,{event:2,at:48n,required:2n,allocated:1n});
 const c=advanceObservedNeed(b,{event:3,at:72n,required:2n,allocated:2n});
 assert.equal(b.shortfallStreak,2n);assert.equal(c.shortfallStreak,0n);assert.equal(c.shortfall,3n);assert.equal(c.required,c.allocated+c.shortfall);
 assert.throws(()=>advanceObservedNeed(c,{event:3,at:96n,required:2n,allocated:2n}),/boundary/);
});
test("persistent food preparedness is bounded and hypothetical stock never repays observed historical shortfall",()=>{
 const graph=()=>({initial:{food:0n},metrics:{},actions:[{delta:{food:1n}},{delta:{effort:2n}}]});
 const a=applyObservedFoodPressure(graph(),emptyObservedNeed(),2n);
 assert.equal(a.initial.foodPreparedness,8n);assert.equal(a.actions[0].delta.foodPreparedness,0n);
 let need=null;for(let i=1;i<=7;i++)need=advanceObservedNeed(need,{event:i,at:BigInt(i)*24n,required:2n,allocated:0n});
 const prior=structuredClone(need),b=applyObservedFoodPressure(graph(),need,2n);
 assert.equal(b.initial.foodNeedStreak,7n);assert.equal(b.initial.foodNeedSource,7n);
 assert.equal(b.initial.foodPreparedness,0n);assert.equal(b.metrics.foodPreparedness.scale,8n);
 assert.equal(b.actions[0].delta.foodPreparedness,4n);assert.equal(b.actions[1].delta.foodPreparedness,undefined);
 assert.deepEqual(need,prior);
 assert.equal(foodPreparednessDelta(2n,0n),0n);assert.equal(foodPreparednessDelta(2n,3n),6n);assert.equal(foodPreparednessDelta(-2n,7n),-8n);
 assert.throws(()=>foodPreparednessDelta(2n,-1n),/Invalid food preparedness delta/);
});
