import test from "node:test";
import assert from "node:assert/strict";
import {ActivityCommitments} from "./activity-commitments.mjs";
import {createReferenceEconomy,referenceSummary,runReferenceEconomy} from "./reference-economy.mjs";
test("protected windows and active commitments exclude overlapping independent activities",()=>{
 const w={time:0n,locate:()=>({})},c=new ActivityCommitments(w);
 c.protect({actor:0n,owner:"work",first:5n,every:10n,duration:4n,until:29n});
 assert.equal(c.canAcquire(0n,"shop",5n),true);assert.equal(c.canAcquire(0n,"shop",6n),false);
 assert.equal(c.acquire(0n,"shop",5n),true);w.time=6n;assert.equal(c.acquire(0n,"work",4n),false);
 assert.equal(c.release(0n,"work"),false);assert.equal(c.release(0n,"shop"),true);
 assert.equal(c.acquire(0n,"work",3n),true);w.time=15n;assert.equal(c.canAcquire(0n,"shop",1n),false);
 const d=new ActivityCommitments(w);d.protect({actor:0n,owner:"work",first:5n,every:10n,duration:4n,until:29n});d.restore(c.checkpoint());assert.equal(d.owner(0n),"work");
});
test("independent commute and shopping reproduce the conserved four-week baseline",()=>{
 const {final}=runReferenceEconomy({independent:true});assert.equal(final.produced,56n);assert.equal(final.paid,56n);assert.equal(final.consumed,56n);assert.equal(final.unfulfilled,0n);
});
test("independent commute and activity commitments restore mid-shift and during journeys",()=>{
 const a=createReferenceEconomy({independent:true});a.scheduler.advance(5n);assert.equal(a.commitments.owner(0n),"employment:work");
 const b=createReferenceEconomy({checkpoint:a.checkpoint()});a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(b),referenceSummary(a));
 const events=a.world.events();assert.equal(events.filter(e=>e.movementId==="employment.commute.v1").length,112);
 assert.equal(events.filter(e=>e.movementId==="household.provisioning-travel.v1").length,56);
});
