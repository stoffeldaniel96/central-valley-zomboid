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

test("opt-in persistent food preparedness enters ordinary ranked activity decisions from verified prior meal records and restores exactly",()=>{
 const options={persistentFoodPressure:true,initial:12n},a=town(options);
 // Establish a genuine observed adult shortfall rather than relying on
 // incidental ordinary-town meal outcomes. No departures can complete
 // while the home approach is closed; pantries open empty.
 const setRoutes=(t,value)=>{
  for(const h of t.layout.homes)t.world.setCondition({region:h.home,id:"route-open",value,reason:"Authored food-pressure fixture approach availability"});
 };
 setRoutes(a,false);a.scheduler.advance(24n);
 for(const h of a.layout.homes){
  assert.equal(a.world.locate(h.actor).region,h.home);
  const n=a.consumption.needState(h.actor);
  assert.equal(n.observedPeriods,1n);assert.equal(n.shortfallStreak,1n);
  assert.equal(n.lastRequired,1n);assert.equal(n.lastAllocated,0n);
  assert.ok(n.event!==null);
 }
 const b=town(options,a.checkpoint());
 setRoutes(a,true);setRoutes(b,true);
 a.scheduler.advance(48n);while(!b.scheduler.advance(48n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());
 const choices=a.world.events().map(e=>e.evidence?.cognitiveChoice).filter(d=>d?.input?.graph?.metrics?.foodPreparedness&&d.at>=24n);
 assert.ok(choices.length>0);
 for(const d of choices){
  const n=a.consumption.needState(d.actor,{before:d.openingEventCount+1}),g=d.input.graph;
  assert.equal(g.initial.foodNeedSource,BigInt(n.event??0));assert.equal(g.initial.foodNeedStreak,n.shortfallStreak);
  const streak=n.shortfallStreak<4n?n.shortfallStreak:4n,target=g.metrics.foodPreparedness.scale/4n;
  assert.equal(g.initial.foodPreparedness,(4n-streak)*target+g.initial.food*streak);
 }
 assert.ok(choices.some(d=>d.input.graph.initial.foodNeedStreak>0n&&d.input.graph.initial.foodNeedSource>0n),"A later ranked decision must include the established observed shortfall");
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 assert.throws(()=>town({...options,persistentFoodPressure:false},a.checkpoint()),/checkpoint|profile/i);
});
