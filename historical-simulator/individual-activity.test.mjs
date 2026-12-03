import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
test("actual simultaneous work and provisioning departures share a generic decision",()=>{
 const a=createReferenceEconomy({competitive:"individual"});a.scheduler.advance(1n);
 const d=a.competition.decision(0n);
 assert.equal(d.complete,true);assert.equal(d.projections.length,2);
 assert.deepEqual(d.projections.map(x=>x.id),["employment:work","household.provision:shop"]);
 assert.equal(d.projections.find(x=>x.id==="employment:work").projection.costs.time,9n);
 assert.equal(d.projections.find(x=>x.id==="household.provision:shop").projection.costs.cash,2n);
 assert.equal(a.commitments.owner(0n),d.selected);
 assert.ok(d.selected!==null);
 const cp=a.checkpoint(),b=createReferenceEconomy({checkpoint:cp});
 assert.deepEqual(b.competition.decision(0n),d);assert.equal(b.commitments.owner(0n),d.selected);
 a.scheduler.advance(48n);b.scheduler.advance(48n);
 assert.deepEqual(a.checkpoint(),b.checkpoint());
});
test("individual activity arbitration executes real goods and wage occurrences over 28 days",()=>{
 const {final}=runReferenceEconomy({competitive:"individual"});
 assert.ok(final.consumed>0n);assert.ok(final.paid>0n);
 assert.ok(Object.values(final.checks).every(Boolean));
});
test("blocked route does not manufacture a departure or consume resources",()=>{
 const a=createReferenceEconomy({competitive:"individual"});
 a.world.setCondition({region:"road",id:"passable",value:false,reason:"reference route closed"});
 a.scheduler.advance(1n);
 assert.equal(a.commitments.owner(0n),null);assert.equal(a.competition.decision(0n),null);
 assert.equal(a.world.locate(0n).region,"home");
 assert.equal(a.ledger.account("worker").balance,4n);
});
test("individual mode survives bounded continuation across the active departure",()=>{
 const a=createReferenceEconomy({competitive:"individual"});a.scheduler.advance(1n);
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(168n);
 for(let i=0;i<1000&&b.scheduler.time<168n;i++)b.scheduler.advance(168n,{budget:3});
 // Drain any due activations at the settled final tick.
 b.scheduler.advance(168n);
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
