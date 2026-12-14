import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";

const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const actor=0n,home="home-000",market="market",job="employment:0-grower",recovery=job+":recover";
// Preserve the ordinary work-to-purchase forecast (six effort across both trips).
// A deliberately costly inspection exhausts the remaining reserve after work.
const options={corpus,capacity:12n,inspectionCost:9n,controls:{households:4,days:4},
 dailyLife:{restEvery:8n,weight:0.05,awayRestRecovery:4n},
 informationValuation:{inspection:650000n,repeatInspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}};
const town=(checkpoint=null)=>createAgencyTown({...options,checkpoint});
const history=t=>t.world.entityHistory(actor),effort=t=>t.ledger.effortState(actor);
const event=(t,id)=>t.world.events(id-1,1)[0];
const contract=t=>t.ledger.serviceContract(t.contracts[0].id);
const returns=t=>history(t).filter(e=>e.movementId==="employment.commute.v1"&&e.evidence.phase==="return");
const rests=t=>history(t).filter(e=>e.activityId==="activity.effort-rest.v1");
const blockage=t=>history(t).find(e=>e.activityId==="employment.return-blocked.v1");
const pending=t=>t.scheduler.pendingExplicit("employment").find(e=>e.key==="recover:0-grower");
function condition(t,region,id,value){return t.world.setCondition({region,id,value,reason:"Authored external availability change"});}
function pair(a,b,at){
 a.scheduler.advance(at);
 for(let n=0;n<50000;n++)if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return;}
 assert.fail("Town did not settle");
}
function opening(){
 const a=town();a.scheduler.advance(1n);
 assert.equal(a.competition.decision(actor).selected,job);
 assert.equal(effort(a).available,12n);
 a.scheduler.advance(6n);
 assert.equal(a.world.locate(actor).region,market);
 assert.equal(effort(a).available,9n);
 assert.equal(contract(a).credited,1);
 assert.equal(a.ledger.account("cash.0").balance,6n);
 const closure=condition(a,home,"route-open",false),b=town(a.checkpoint());
 pair(a,b,7n);
 const blocked=blockage(a);assert.ok(blocked?.causes.includes(closure.id));
 assert.equal(a.commitments.owner(actor),null);assert.equal(effort(a).available,9n);
 assert.equal(returns(a).length,0);assert.equal(pending(a).at,11n);
 pair(a,b,8n);
 const inspection=history(a).find(e=>e.evidence?.cognitiveChoice?.selectedOperation==="he.navigation.inspect-connection"&&e.at===8n);
 assert.ok(inspection,"expected ordinary selected return-route inspection");
 const d=inspection.evidence.cognitiveChoice,observation=event(a,d.result.effect);
 assert.equal(observation.evidence.discovery.edge,"return.home-000");assert.equal(observation.evidence.discovery.available,false);
 assert.equal(d.decision.candidates.find(c=>c.id===d.decision.selected).costs.effort,9n);
 assert.equal(effort(a).available,0n);
 assert.equal(a.world.locate(actor).region,market);assert.equal(returns(a).length,0);
 return {a,b,blocked,inspection,observation};
}
function recovered(a,b,from){
 let finish;
 for(let at=from;at<=from+20n;at++){
  pair(a,b,at);finish=rests(a).find(e=>e.evidence.change.kind==="rest-finish"&&e.region===market);
  if(finish)break;
  assert.equal(returns(a).length,0);
 }
 assert.ok(finish,"expected completed local rest");
 const start=event(a,finish.evidence.request.start),decision=event(a,start.evidence.request.decision).evidence.cognitiveChoice;
 assert.equal(start.region,market);assert.equal(start.evidence.change.before,0n);
 assert.equal(decision.selectedOperation,"he.activity.rest-intent");
 assert.equal(finish.at-start.at,3n);assert.equal(finish.evidence.change.after,4n);
 return finish;
}
function homecoming(a,b,finish){
 let returned;
 const from=a.world.time;
 for(let at=from+1n;at<=from+40n;at++){
  pair(a,b,at);returned=returns(a)[0];if(returned)break;
 }
 assert.ok(returned,"expected an independently selected and funded return");
 assert.ok(returned.id>finish.id);assert.equal(returned.from,market);assert.equal(returned.to,home);
 const decision=event(a,returned.evidence.decision).evidence.cognitiveChoice;
 assert.equal(decision.actor,actor);assert.equal(decision.decision.selected,recovery);
 assert.equal(decision.decision.candidates.find(c=>c.id===recovery).costs.effort,1n);
 assert.ok(decision.input.opening.quantities.effort>=1n);
 assert.ok(returned.causes.includes(returned.evidence.recovery));
 const arrived=history(a).find(e=>e.activityId==="town.homecoming.v1"&&e.evidence.homecoming.arrival===returned.id);
 assert.ok(arrived?.causes.includes(returned.id));assert.equal(a.world.locate(actor).region,home);
 assert.equal(pending(a),undefined);assert.equal(a.commitments.owner(actor),null);
 assert.equal(contract(a).credited,1);assert.equal(a.ledger.account("cash.0").balance,6n);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 return returned;
}

test("ordinary work, actual obstruction and ranked inspection can exhaust a resident who rests locally then selects a real return",()=>{
 const {a,b,blocked,inspection}=opening();
 const finish=recovered(a,b,9n);
 assert.ok(finish.id>inspection.id);assert.equal(a.world.locate(actor).region,market);
 assert.equal(returns(a).length,0);
 const prior=a.agency.routeExpectation(actor,"return");
 condition(a,home,"route-open",true);condition(b,home,"route-open",true);
 assert.equal(a.agency.routeExpectation(actor,"return"),prior);
 const returned=homecoming(a,b,finish);
 assert.ok(returned.evidence.recovery>=blocked.id);
 const moved=history(a).filter(e=>e.kind==="transfer"&&e.at>0n&&e.id<=returned.id);
 assert.equal(moved.length,2);assert.ok(moved.every(e=>e.movementId==="employment.commute.v1"));
});

test("a reopened road cannot rescue an exhausted resident when the local rest affordance remains closed",()=>{
 const {a,b}=opening();
 condition(a,market,"public-rest-open",false);condition(b,market,"public-rest-open",false);
 condition(a,home,"route-open",true);condition(b,home,"route-open",true);
 pair(a,b,15n);
 assert.equal(a.world.locate(actor).region,market);assert.equal(effort(a).available,0n);
 assert.equal(a.commitments.owner(actor),null);assert.equal(returns(a).length,0);assert.equal(rests(a).length,0);
 assert.ok(pending(a));assert.equal(contract(a).credited,1);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 condition(a,market,"public-rest-open",true);condition(b,market,"public-rest-open",true);
 const finish=recovered(a,b,16n);homecoming(a,b,finish);
});
