import test from "node:test";
import assert from "node:assert/strict";
import {createCompetingMarket,marketSummary,runCompetingMarket} from "./competing-market.mjs";
test("distinct market actors trade with finite suppliers, operating inputs and cash",()=>{
 const {final}=runCompetingMarket();
 assert.equal(final.merchants[0].sold,24n);assert.equal(final.merchants[1].sold,0n);assert.equal(final.suppliers.find(s=>s.id==="a-cheap").sold,4n);assert.equal(final.suppliers.find(s=>s.id==="a-backup").sold,18n);
 assert.equal(final.consumed,24n);assert.ok(Object.values(final.checks).every(Boolean));
});
test("access disruption redistributes actual purchases to the alternative site",()=>{
 const {days,final}=runCompetingMarket({disruption:true});
 assert.equal(days[7].merchants[0].sold,days[3].merchants[0].sold);
 assert.ok(days[7].merchants[1].sold>days[3].merchants[1].sold);assert.equal(final.merchants[0].sold,8n);assert.equal(final.merchants[1].sold,20n);assert.equal(final.consumed,28n);assert.ok(Object.values(final.checks).every(Boolean));
});
test("competing market checkpoint mid-journey reproduces all subsequent occurrences",()=>{
 const a=createCompetingMarket();a.scheduler.advance(49n);const b=createCompetingMarket({checkpoint:a.checkpoint()});
 a.scheduler.advance(336n);while(!b.scheduler.advance(336n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(marketSummary(b),marketSummary(a));
});
