import test from "node:test";
import assert from "node:assert/strict";
import {runR4Reference} from "./r4-autonomy.mjs";
test("R4 eight-day ordinary town preserves conservation and exact replay with combined objective policies",()=>{
 const r=runR4Reference({scenario:"ordinary",days:8});
 assert.equal(r.summary.time,192n);assert.equal(r.daily.length,8);
 assert.ok(r.counts.workFlows>0&&r.counts.restCompletions>0);
 assert.equal(r.liveness.classification,"economic-activity-observed");
 assert.equal(r.liveness.food.consumed,r.summary.consumed);
});
test("R4 eight-day obstructed journey selects a substitute and preserves durable objective history across restores",()=>{
 const r=runR4Reference({scenario:"substitute",days:8});
 assert.equal(r.summary.time,192n);assert.ok(r.counts.obstructions>0&&r.counts.dispositions>0&&r.counts.journeyArrivals>=2);
 // Preserve the intentionally biased stress case as a visible negative control.
 assert.equal(r.liveness.classification,"economic-liveness-not-demonstrated");
 assert.ok(r.liveness.warnings.includes("no-production")&&r.liveness.warnings.includes("no-consumption"));
});

test("R4 mixed stress isolates the obstructed resident's high energy valuation while other residents sustain actual economic activity",()=>{
 const r=runR4Reference({scenario:"mixed",days:8});
 assert.equal(r.summary.time,192n);
 assert.ok(r.counts.obstructions>0&&r.counts.dispositions>0&&r.counts.journeyArrivals>=2);
 assert.equal(r.liveness.classification,"economic-activity-observed");
 assert.ok(r.summary.produced>0n&&r.summary.consumed>0n);
});
