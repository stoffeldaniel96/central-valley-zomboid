import test from "node:test";
import assert from "node:assert/strict";
import {createCompetingMarket,marketSummary,runCompetingMarket} from "./competing-market.mjs";
test("distinct market actors trade with finite suppliers, operating inputs and cash",()=>{
 const {final}=runCompetingMarket();
 assert.ok(final.merchants.every(m=>m.sold>0n));assert.ok(final.suppliers.find(s=>s.id==="a-cheap").sold>0n);assert.ok(final.suppliers.find(s=>s.id==="a-backup").sold>0n);
 assert.ok(final.consumed>0n);assert.ok(Object.values(final.checks).every(Boolean));
});
test("access disruption redistributes actual purchases to the alternative site",()=>{
 const {days,final}=runCompetingMarket({disruption:true});
 assert.equal(days[7].merchants[0].sold,days[3].merchants[0].sold);
 assert.ok(days[7].merchants[1].sold>days[3].merchants[1].sold);assert.ok(Object.values(final.checks).every(Boolean));
});
test("competing market checkpoint mid-journey reproduces all subsequent occurrences",()=>{
 const a=createCompetingMarket();a.scheduler.advance(49n);const b=createCompetingMarket({checkpoint:a.checkpoint()});
 a.scheduler.advance(336n);while(!b.scheduler.advance(336n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(marketSummary(b),marketSummary(a));
});
