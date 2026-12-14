import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const town=(dailyLife={},checkpoint=null)=>createAgencyTown({corpus,dailyLife,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
const actor=0n,home="home-000",market="market",owner="employment:0-grower";
const effort=t=>t.ledger.effortState(actor),history=t=>t.world.entityHistory(actor);
const contract=t=>t.ledger.serviceContract(t.contracts[0].id);
const pending=(t,rule,key)=>t.scheduler.pendingExplicit(rule).find(x=>x.key===key);
const shift=t=>history(t).filter(e=>e.activityId==="employment.shift-interrupted.v1");
const rests=t=>history(t).filter(e=>e.activityId==="activity.effort-rest.v1");
const commute=t=>history(t).filter(e=>e.movementId==="employment.commute.v1");
function move(t,to){return t.world.transferEntity({ordinal:actor,to,expectedRevision:t.world.revision,reason:"External displacement"});}
function close(t){return t.world.setCondition({region:market,id:"work-grower",value:false,reason:"External workplace interruption"});}
function advancePair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++){if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return}}assert.fail("Town did not settle");}

test("actual shift closure cancels the outstanding completion at the current tick and advances the physical return",()=>{
 const a=town();a.scheduler.advance(3n);
 const arrival=commute(a)[0];assert.equal(arrival.at,2n);
 assert.equal(pending(a,"employment","work:0-grower").at,5n);
 const closure=close(a),cp=a.checkpoint(),b=town({},cp);
 assert.ok(cp.scheduler.rules.find(r=>r.id==="employment.interruption").planned.some(t=>t.key==="work:0-grower"));
 advancePair(a,b,3n);
 assert.equal(shift(a).length,1);const interruption=shift(a)[0];
 assert.equal(interruption.at,3n);assert.equal(interruption.evidence.workBoundary,5n);
 assert.ok(interruption.causes.includes(closure.id));assert.ok(interruption.causes.includes(arrival.id));
 assert.equal(pending(a,"employment","work:0-grower"),undefined);
 assert.equal(pending(a,"employment","edge:0-grower").at,4n);
 assert.equal(effort(a).available,11n);assert.equal(a.commitments.owner(actor),owner);
 advancePair(a,b,4n);
 assert.equal(a.world.locate(actor).region,home);assert.equal(a.commitments.owner(actor),null);
 assert.equal(effort(a).available,10n);assert.equal(commute(a).length,2);
 assert.ok(commute(a)[1].causes.includes(interruption.id));
 advancePair(a,b,7n);assert.equal(contract(a).credited,0);assert.equal(shift(a).length,1);
 assert.equal(history(a).filter(e=>e.flowId==="town.production.grower").length,0);
 assert.equal(a.ledger.account("cash.0").balance,3n);
});

test("an externally returned worker releases the interrupted shift without an invented return leg",()=>{
 const a=town();a.scheduler.advance(3n);const displacement=move(a,home);
 const b=town({},a.checkpoint());advancePair(a,b,3n);
 assert.equal(shift(a).length,1);assert.ok(shift(a)[0].causes.includes(displacement.id));
 assert.equal(a.commitments.owner(actor),null);assert.equal(pending(a,"employment","edge:0-grower"),undefined);
 assert.equal(pending(a,"employment","work:0-grower"),undefined);
 assert.equal(commute(a).length,1);assert.equal(effort(a).available,11n);
 advancePair(a,b,5n);assert.equal(contract(a).credited,0);
});

test("rest is interrupted immediately, cancels its old recovery, and a later independently selected rest can recover",()=>{
 const options={initial:0n},a=town(options);a.scheduler.advance(1n);
 const start=effort(a).busy;assert.equal(start.kind,"rest");
 a.scheduler.advance(2n);const displacement=move(a,market);move(a,home);
 const cp=a.checkpoint(),b=town(options,cp);
 assert.ok(cp.scheduler.rules.find(r=>r.id==="activity.effort-recovery.interruption").planned.some(t=>t.key==="finish:0"));
 advancePair(a,b,2n);
 const interrupted=rests(a).find(e=>e.evidence.change.kind==="rest-interrupt");
 assert.equal(interrupted.at,2n);assert.ok(interrupted.causes.includes(start.event));assert.ok(interrupted.causes.includes(displacement.id));
 assert.equal(effort(a).busy,null);assert.equal(effort(a).available,0n);assert.equal(a.commitments.owner(actor),null);
 assert.equal(pending(a,"activity.effort-recovery","finish:0"),undefined);
 advancePair(a,b,3n);assert.equal(effort(a).available,0n);
 advancePair(a,b,5n);assert.equal(effort(a).busy.kind,"rest");assert.notEqual(effort(a).busy.event,start.event);
 advancePair(a,b,7n);assert.equal(effort(a).available,5n);
 assert.equal(rests(a).filter(e=>e.evidence.change.kind==="rest-finish").length,1);
});

test("a forged early rest interruption cannot cancel an uninterrupted recovery",()=>{
 const a=town({initial:0n});a.scheduler.advance(1n);const start=effort(a).busy.event;
 assert.throws(()=>a.ledger.rest({actor,phase:"interrupt",start,assent:true},{expectedRevision:a.world.revision}),/actual discontinuity/);
 assert.equal(effort(a).busy.event,start);assert.equal(effort(a).available,0n);
 a.scheduler.advance(3n);assert.equal(effort(a).available,5n);
});

test("a substituted planned interruption cannot cancel another pending completion",()=>{
 const a=town();a.scheduler.advance(3n);close(a);const cp=a.checkpoint();
 const task=cp.scheduler.rules.find(r=>r.id==="employment.interruption").planned.find(t=>t.key==="work:0-grower");
 assert.ok(task);task.payload.arrival=contract(a).id;
 const b=town({},cp);
 assert.throws(()=>b.scheduler.advance(3n),/pending shift interruption/);
 assert.equal(contract(b).credited,0);assert.equal(shift(b).length,0);
 assert.ok(pending(b,"employment","work:0-grower"));
 assert.equal(effort(b).available,11n);
});
