import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {destinationTravelMovement,destinationTravelStart,destinationTravelBlocked} from "./destination-travel.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const actor=0n,home="home-000",market="market",site="public-rest.market",owner="activity.destination-travel:rest-0";
const town=(checkpoint=null,initial=2n)=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},dailyLife:{initial,siteDiscovery:true,destinationTravel:true,restEvery:1n,restRecovery:1n,awayRestRecovery:10n,awayRestDuration:1n,weight:12}});
const history=t=>t.world.entityHistory(actor);
const effort=t=>t.ledger.effortState(actor);
const event=(t,id)=>t.world.events(id-1,1)[0];
const find=(t,id)=>history(t).find(e=>e.activityId===id||e.movementId===id);
const move=(t,to)=>t.world.transferEntity({ordinal:actor,to,reason:"Authored opening site familiarity",expectedRevision:t.world.revision});
const close=(t,value)=>t.world.setCondition({region:home,id:"route-open",value,reason:"External route condition"});
function setup(initial=2n){
 const t=town(null,initial);move(t,market);
 t.agency.siteKnowledge.observe({actor,site,expectedRevision:t.world.revision});
 move(t,home);return t;
}
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++)if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return;}assert.fail("Town did not settle");}
test("known remote recovery competes against home rest and starts an actual journey; arrival needs another ranked activity",()=>{
 const a=setup();a.scheduler.advance(1n);
 const start=find(a,destinationTravelStart);assert.ok(start);
 assert.equal(a.world.locate(actor).region,home);assert.equal(effort(a).available,2n);assert.equal(a.commitments.owner(actor),owner);
 const d=event(a,start.evidence.destinationTravel.decision).evidence.cognitiveChoice;
 assert.equal(d.decision.selected,owner);assert.ok(d.offers.some(x=>x.input.context.kind==="rest"));
 assert.equal(d.decision.candidates.find(x=>x.id===owner).path.length,2);
 const b=town(a.checkpoint());pair(a,b,2n);
 const arrival=find(a,destinationTravelMovement);assert.ok(arrival);assert.equal(a.world.locate(actor).region,market);assert.equal(effort(a).available,1n);
 assert.ok(arrival.causes.includes(start.id));
 pair(a,b,4n);
 const rest=history(a).find(e=>e.activityId==="activity.effort-rest.v1"&&e.region===market&&e.evidence.change.kind==="rest-start");
 assert.ok(rest);assert.ok(rest.id>arrival.id);assert.notEqual(rest.evidence.request.decision,start.evidence.destinationTravel.decision);
 const finish=history(a).find(e=>e.activityId==="activity.effort-rest.v1"&&e.region===market&&e.evidence.change.kind==="rest-finish");
 assert.ok(finish);assert.equal(finish.evidence.change.before,1n);assert.equal(finish.evidence.change.after,11n);
});
test("actual route closure during committed travel prevents arrival and releases the commitment without projected recovery",()=>{
 const a=setup();a.scheduler.advance(1n);assert.ok(find(a,destinationTravelStart));
 const closure=close(a,false),b=town(a.checkpoint());pair(a,b,2n);
 const blocked=find(a,destinationTravelBlocked);assert.ok(blocked?.causes.includes(closure.id));
 assert.equal(find(a,destinationTravelMovement),undefined);assert.equal(a.world.locate(actor).region,home);
 assert.equal(effort(a).available,2n);assert.equal(a.commitments.owner(actor)===owner,false);
});
test("unseen destinations and insufficient opening travel effort cannot start a journey",()=>{
 const a=town();a.scheduler.advance(1n);assert.equal(find(a,destinationTravelStart),undefined);
 const b=setup(0n);b.scheduler.advance(1n);assert.equal(find(b,destinationTravelStart),undefined);assert.equal(find(b,destinationTravelMovement),undefined);
});
