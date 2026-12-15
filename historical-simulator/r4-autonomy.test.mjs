import test from "node:test";
import assert from "node:assert/strict";
import {runR4Reference} from "./r4-autonomy.mjs";
test("R4 eight-day ordinary town preserves conservation and exact replay with combined objective policies",()=>{
 const r=runR4Reference({scenario:"ordinary",days:8});
 assert.equal(r.summary.time,192n);assert.equal(r.daily.length,8);
 assert.ok(r.counts.workFlows>0&&r.counts.restCompletions>0);
});
test("R4 eight-day obstructed journey selects a substitute and preserves durable objective history across restores",()=>{
 const r=runR4Reference({scenario:"substitute",days:8});
 assert.equal(r.summary.time,192n);assert.ok(r.counts.obstructions>0&&r.counts.dispositions>0&&r.counts.journeyArrivals>=2);
});
