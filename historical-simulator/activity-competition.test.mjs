import test from "node:test";
import assert from "node:assert/strict";
import {createReferenceEconomy,referenceSummary} from "./reference-economy.mjs";
test("simultaneous competing departures choose goods under the reference goods preference",()=>{
 const a=createReferenceEconomy({competitive:"goods"});a.scheduler.advance(1n);
 assert.equal(a.competition.decision(0n).selected,"household.provision:shop");
 assert.equal(a.commitments.owner(0n),"household.provision:shop");
 a.scheduler.advance(24n);assert.equal(referenceSummary(a).produced,0n);assert.equal(referenceSummary(a).consumed,2n);
});
test("competition choice survives checkpoint between losing and winning activations",()=>{
 const a=createReferenceEconomy({competitive:"goods"});
 while(a.competition.decision(0n)===null)a.scheduler.advance(1n,{budget:1});
 assert.equal(a.competition.decision(0n).selected,"household.provision:shop");
 assert.equal(a.commitments.owner(0n),null);
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(72n);while(!b.scheduler.advance(72n,{budget:1}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
});
test("higher income pressure can select employment instead of shopping",()=>{
 const a=createReferenceEconomy({competitive:"income"});
 a.scheduler.advance(1n);assert.equal(a.competition.decision(0n).selected,"employment:work");assert.equal(a.commitments.owner(0n),"employment:work");
 a.scheduler.advance(24n);assert.equal(referenceSummary(a).produced,2n);
});
