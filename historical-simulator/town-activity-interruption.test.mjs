import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";

const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const town=(dailyLife={},checkpoint=null)=>createAgencyTown({corpus,dailyLife:{immediateInterruptions:false,...dailyLife},checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
const actor=0n,home="home-000",market="market",owner="employment:0-grower";
const event=(t,n)=>t.world.events(n-1,1)[0];
const effort=t=>t.ledger.effortState(actor);
const contract=t=>t.ledger.serviceContract(t.contracts[0].id);
const movements=t=>t.world.entityHistory(actor).filter(e=>e.movementId==="employment.commute.v1");
const flow=t=>t.world.entityHistory(actor).filter(e=>e.flowId==="town.production.grower");
function condition(t,region,id,value){return t.world.setCondition({region,id,value,reason:"External change during committed activity"});}
function move(t,to){return t.world.transferEntity({ordinal:actor,expectedRevision:t.world.revision,to,reason:"External displacement during committed activity"});}
function cooperative(t,at){while(!t.scheduler.advance(at,{budget:1}).complete){}}
function advancePair(a,b,at){a.scheduler.advance(at);cooperative(b,at);assert.deepEqual(b.checkpoint(),a.checkpoint());}
function shiftInterrupt(t){return t.world.entityHistory(actor).find(e=>e.activityId==="employment.shift-interrupted.v1");}

test("a closure after departure admission but before the first actual commute leg spends no travel or shift effort",()=>{
 const a=town();a.scheduler.advance(1n);assert.equal(a.commitments.owner(actor),owner);
 const decision=a.competition.decision(actor);assert.equal(decision.selected,owner);
 assert.equal(effort(a).available,12n);
 condition(a,home,"route-open",false);
 const b=town({},a.checkpoint());advancePair(a,b,2n);
 assert.equal(a.world.locate(actor).region,home);assert.equal(a.commitments.owner(actor),null);
 assert.equal(effort(a).available,12n);assert.equal(movements(a).length,0);
 advancePair(a,b,7n);assert.equal(contract(a).credited,0);assert.equal(flow(a).length,0);
 assert.equal(a.ledger.account("cash.0").balance,3n);
});

test("a workplace closure during an actual shift prevents full credit even if reopened before completion",()=>{
 for(const reopen of [false,true]){
  const a=town();a.scheduler.advance(2n);
  const arrival=movements(a)[0];assert.equal(arrival.to,market);assert.equal(effort(a).available,11n);
  a.scheduler.advance(3n);const closure=condition(a,market,"work-grower",false);
  const b=town({},a.checkpoint());
  advancePair(a,b,4n);
  if(reopen){const x=condition(a,market,"work-grower",true),y=condition(b,market,"work-grower",true);assert.deepEqual(y,x);}
  advancePair(a,b,5n);
  assert.equal(contract(a).credited,0);assert.equal(flow(a).length,0);assert.equal(effort(a).available,11n);
  const interrupted=shiftInterrupt(a);assert.ok(interrupted);assert.ok(interrupted.causes.includes(arrival.id));
  const witness=event(a,interrupted.evidence.interruptions[0]);
  assert.ok(witness.id===closure.id||witness.causes.includes(closure.id));
  advancePair(a,b,7n);
  assert.equal(a.world.locate(actor).region,home);assert.equal(a.commitments.owner(actor),null);
  assert.equal(effort(a).available,10n);assert.equal(movements(a).length,2);assert.equal(a.ledger.account("cash.0").balance,3n);
 }
});

test("displacement and return during a shift does not fabricate continuous work",()=>{
 const a=town();a.scheduler.advance(3n);assert.equal(a.world.locate(actor).region,market);
 const displaced=move(a,home);move(a,market);
 const b=town({},a.checkpoint());advancePair(a,b,5n);
 const interrupted=shiftInterrupt(a);assert.ok(interrupted?.causes.includes(displaced.id));
 assert.equal(flow(a).length,0);assert.equal(contract(a).credited,0);assert.equal(effort(a).available,11n);
 advancePair(a,b,7n);assert.equal(effort(a).available,10n);assert.equal(a.world.locate(actor).region,home);
});

test("rest displacement is journaled without recovery even after returning before the deadline",()=>{
 for(const returns of [false,true]){
  const options={initial:0n},a=town(options);a.scheduler.advance(1n);
  const start=effort(a).busy;assert.equal(start.kind,"rest");
  a.scheduler.advance(2n);const displaced=move(a,market);if(returns)move(a,home);
  const b=town(options,a.checkpoint());advancePair(a,b,3n);
  const cancelled=a.world.entityHistory(actor).find(e=>e.activityId==="activity.effort-rest.v1"&&e.evidence.change.kind==="rest-interrupt");
  assert.ok(cancelled?.causes.includes(start.event));assert.ok(cancelled.causes.includes(displaced.id));
  assert.equal(cancelled.evidence.change.before,cancelled.evidence.change.after);
  assert.equal(effort(a).available,0n);assert.equal(effort(a).busy,null);assert.equal(a.commitments.owner(actor),null);
  advancePair(a,b,4n);assert.equal(effort(a).available,0n);
 }
});

test("a substituted pending shift arrival cannot credit production",()=>{
 const a=town();a.scheduler.advance(2n);const cp=a.checkpoint();
 const work=cp.scheduler.explicit.find(t=>t.rule==="employment"&&t.key==="work:0-grower");
 assert.equal(work.payload.commuteEvent,movements(a)[0].id);
 work.payload.commuteEvent=contract(a).id;
 const b=town({},cp);
 assert.throws(()=>b.scheduler.advance(5n),/shift arrival witness/);
 assert.equal(contract(b).credited,0);assert.equal(flow(b).length,0);assert.equal(effort(b).available,11n);
});
