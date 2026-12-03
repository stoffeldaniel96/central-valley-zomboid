import test from "node:test";
import assert from "node:assert/strict";
import {createLaborMarket,laborSummary,runLaborMarket} from "./labor-market.mjs";
test("competing bilateral agreements select different jobs according to current reserve and time cost",()=>{
 const p=createLaborMarket();p.scheduler.advance(1n);
 assert.equal(p.competition.decision(0n).selected,"employment:0-far");
 assert.equal(p.competition.decision(1n).selected,"employment:1-near");
 p.scheduler.advance(24n);const x=laborSummary(p);
 assert.deepEqual(x.balances,[3n,21n,26n,39n]);assert.equal(x.paid,5n);assert.equal(x.outstanding,0n);assert.ok(Object.values(x.checks).every(Boolean));
});
test("temporary employer closure redirects work to another actual contract",()=>{
 const {days,final}=runLaborMarket({disruption:true});
 const count=(d,b,j)=>days[d-1].contracts.find(c=>c.worker===b&&c.job===j).credited;
 assert.equal(count(1,0n,"far"),1);assert.equal(count(3,0n,"far"),1);assert.equal(count(3,0n,"near"),2);assert.ok(count(7,0n,"far")>1);
 assert.ok(Object.values(final.checks).every(Boolean));
});
test("multi-contract commute checkpoint preserves exclusive worker activity and exact income",()=>{
 const a=createLaborMarket();a.scheduler.advance(3n);const b=createLaborMarket({checkpoint:a.checkpoint()});a.scheduler.advance(168n);while(!b.scheduler.advance(168n,{budget:5}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(laborSummary(b),laborSummary(a));
 const e=a.world.events().filter(x=>x.kind==="resource-flow"&&x.flowId.startsWith("reference.labor.")),seen=new Set();
 for(const x of e){const k=String(x.at/24n)+":"+String(x.participants.ranges[0].start);assert.ok(!seen.has(k));seen.add(k)}
});
