import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const town=(dailyLife={},checkpoint=null)=>createAgencyTown({corpus,dailyLife,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
test("travel and credited labor spend effort at the committed occurrence",()=>{
 const t=town();
 for(const [at,expected] of [[1n,12n],[2n,11n],[5n,9n],[7n,8n]]){
  t.scheduler.advance(at);assert.equal(t.ledger.effortState(0n).available,expected);
 }
 assert.equal(t.ledger.serviceContract(t.contracts[0].id).credited,1);
 const e=t.world.events().find(e=>e.activityId==="town.homecoming.v1"&&e.evidence.homecoming.actor===0n);
 const movement=t.world.events(e.evidence.homecoming.arrival-1,1)[0];
 assert.equal(movement.to,"home-000");assert.ok(e.causes.includes(movement.id));
 assert.equal(e.evidence.homecoming.contact.person,1n);
});
test("an exhausted resident selects rest and recovers on completion across restore",()=>{
 const options={initial:0n},a=town(options);
 a.scheduler.advance(1n);assert.equal(a.ledger.effortState(0n).busy.kind,"rest");
 const b=town(options,a.checkpoint());
 for(const t of [a,b]){
  t.scheduler.advance(2n);assert.equal(t.ledger.effortState(0n).available,0n);
  t.scheduler.advance(3n);assert.equal(t.ledger.effortState(0n).available,5n);
 }
 assert.deepEqual(a.checkpoint(),b.checkpoint());
});
test("a homecoming contact can answer or refuse according to their own observation",()=>{
 for(const householdObservations of [true,false]){
  const t=town({householdObservations});t.scheduler.advance(9n);
  const choices=t.world.events().map(e=>e.evidence?.localExpressionDecision).filter(Boolean);
  assert.ok(choices.some(c=>c.actor===0n&&c.phase==="request"&&c.decision.selected==="request"));
  assert.ok(choices.some(c=>c.actor===1n&&c.phase==="response"&&c.decision.selected===(householdObservations?"report":"refuse")));
 }
});
test("four days preserve conservation and exactly restore the daily town",()=>{
 const a=town();a.scheduler.advance(8n);const b=town({},a.checkpoint());
 a.scheduler.advance(96n);while(!b.scheduler.advance(96n,{budget:1}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
