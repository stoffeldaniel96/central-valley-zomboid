import test from "node:test";
import assert from "node:assert/strict";
import {explorationWeight} from "./opportunity-exploration.mjs";
import {createCompetingMarket,marketSummary,runCompetingMarket} from "./competing-market.mjs";
const policy={version:1,maxBonusBps:5000,staleTicks:10n};
test("information value is bounded, decreases with fresh evidence and recovers as evidence ages",()=>{
 assert.equal(explorationWeight(policy,{samples:0,latestAt:null},0n).multiplier,1.5);
 assert.equal(explorationWeight(policy,{samples:3,latestAt:0n},0n).multiplier,1.125);
 assert.equal(explorationWeight(policy,{samples:3,latestAt:0n},10n).multiplier,1.5);
 assert.throws(()=>explorationWeight(policy,{samples:1,latestAt:11n},10n),/Invalid exploration evidence/);
 assert.throws(()=>explorationWeight({...policy,maxBonusBps:10001},{samples:0,latestAt:null},0n),/Invalid exploration policy/);
});
test("bounded exploration reconsiders unfamiliar merchant without phantom stock or currency",()=>{
 const base=runCompetingMarket().final,adapted=runCompetingMarket({explore:true}).final;
 assert.equal(base.merchants[1].sold,0n);assert.ok(adapted.merchants[1].sold>0n);assert.ok(adapted.consumed>base.consumed);assert.ok(Object.values(adapted.checks).every(Boolean));
});
test("exploration respects route constraints and preserves current-tick arbitration across restore",()=>{
 const a=createCompetingMarket({explore:true});a.scheduler.advance(1n);assert.ok(a.competition.decision(0n).exploration.length===2);
 const b=createCompetingMarket({checkpoint:a.checkpoint()});assert.deepEqual(a.competition.decision(0n),b.competition.decision(0n));
 a.scheduler.advance(336n);while(!b.scheduler.advance(336n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(marketSummary(b),marketSummary(a));
 const interrupted=runCompetingMarket({explore:true,disruption:true});assert.equal(interrupted.days[7].merchants[0].sold,interrupted.days[3].merchants[0].sold);assert.ok(Object.values(interrupted.final.checks).every(Boolean));
});
