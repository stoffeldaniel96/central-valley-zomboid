import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const options={restEvery:24n};
const town=(checkpoint=null)=>createAgencyTown({corpus,dailyLife:options,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
const actor=0n,home="home-000",market="market",key="recover:0-grower";
const history=t=>t.world.entityHistory(actor),blocked=t=>history(t).filter(e=>e.activityId==="employment.return-blocked.v1");
const pending=t=>t.scheduler.pendingExplicit("employment").find(x=>x.key===key);
const effort=t=>t.ledger.effortState(actor).available;
const returns=t=>history(t).filter(e=>e.movementId==="employment.commute.v1"&&e.evidence.phase==="return");
function road(t,value){return t.world.setCondition({region:home,id:"route-open",value,reason:"External route change"});}
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++){if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return}}assert.fail("Town did not settle");}
function strand(){const t=town();t.scheduler.advance(6n);assert.equal(t.world.locate(actor).region,market);assert.equal(effort(t),9n);const closure=road(t,false);t.scheduler.advance(7n);assert.equal(blocked(t).length,1);assert.ok(blocked(t)[0].causes.includes(closure.id));return t;}

test("an encountered blocked return releases the worker and renews a distinct local route concern",()=>{
 const a=strand(),b=town(a.checkpoint());
 assert.equal(a.commitments.owner(actor),null);assert.equal(returns(a).length,0);assert.equal(effort(a),9n);
 assert.equal(pending(a).at,11n);assert.equal(pending(a).payload.blocked,blocked(a)[0].id);
 assert.ok(a.agency.concerns.concerns(actor).some(r=>r.cue.edge==="return.home-000"&&r.source===blocked(a)[0].id));
 assert.equal(a.agency.routeExpectation(actor,"return"),5000);
 pair(a,b,8n);
 assert.ok(history(a).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.view?.concern?.cue?.edge==="return.home-000")));
 assert.equal(returns(a).length,0);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("reopening a road does not change prospective return belief and later selected return debits one actual leg",()=>{
 const a=strand(),b=town(a.checkpoint());
 const prior=a.agency.routeExpectation(actor,"return");
 road(a,true);road(b,true);assert.equal(a.agency.routeExpectation(actor,"return"),prior);
 let moved;
 for(let at=8n;at<=39n;at++){pair(a,b,at);moved=returns(a)[0];if(moved)break;}
 assert.ok(moved,"expected a later independently selected return");
 assert.equal(moved.to,home);assert.equal(a.commitments.owner(actor),null);
 const d=a.world.events(moved.evidence.decision-1,1)[0].evidence.cognitiveChoice;
 assert.equal(d.actor,actor);assert.equal(d.decision.selected,"employment:0-grower:recover");assert.equal(d.selectedOperation,"he.activity.departure-intent");
 assert.equal(d.decision.candidates.find(c=>c.id===d.decision.selected).costs.effort,1n);
 assert.ok(moved.causes.includes(moved.evidence.recovery));
 assert.equal(pending(a),undefined);assert.equal(returns(a).length,1);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("a foreign blockage witness cannot authorize a stranded return",()=>{
 const a=strand(),cp=a.checkpoint(),task=cp.scheduler.explicit.find(t=>t.rule==="employment"&&t.key===key);
 task.payload.blocked=a.contracts[0].id;
 const b=town(cp);
 assert.throws(()=>b.scheduler.advance(11n),/stranded return witness/);
 assert.equal(returns(b).length,0);
});
