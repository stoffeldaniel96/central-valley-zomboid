import test from "node:test";
import assert from "node:assert/strict";
import {createAgencyReference} from "./persistent-agency-reference.mjs";
import {persistentObservation,registerPersistentReader,installPersistentDecision} from "./persistent-decision.mjs";
import {createBindingRegistry} from "./model-bindings.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
const decisions=w=>w.events().filter(e=>e.evidence?.decision).map(e=>({event:e.id,kind:e.kind,causes:e.causes,...e.evidence.decision}));
const sync=s=>{while(!s.sync({budget:100}).complete){}};
test("prior experience changes choice through existing motivation ranking and actual relief changes the next choice",()=>{
 const a=createAgencyReference(),b=createAgencyReference({adverse:false});
 a.scheduler.advance(1n);b.scheduler.advance(1n);
 const d=decisions(a.world),control=decisions(b.world);
 assert.equal(d.length,2);assert.equal(d[0].actor,0n);assert.equal(d[0].selected,"recover");assert.equal(d[1].selected,"work");assert.equal(control[0].selected,"work");
 assert.equal(d[0].observation.value,700000n);assert.equal(d[0].observation.anchor.event,1);assert.deepEqual(d[0].causes,[1]);
 assert.equal(d[0].candidates.find(c=>c.id==="recover").eligible,true);
 assert.ok(d[0].candidates.find(c=>c.id==="recover").score>d[0].candidates.find(c=>c.id==="work").score);
 sync(a.state);assert.equal(a.state.measure("strain",[{start:0n,end:1n}]).segments[0].value,300000n);
 a.scheduler.advance(5n);const later=decisions(a.world).find(e=>e.actor===0n&&e.at===5n);
 assert.equal(later.selected,"work");assert.equal(later.observation.value,150000n);assert.equal(later.observation.anchor.event,d[0].event);assert.ok(later.causes.includes(d[0].event));
 a.scheduler.advance(13n);assert.equal(a.world.resource("world","raw").amount+a.world.resource("world","finished").amount,4n);
 assert.ok(decisions(a.world).some(x=>x.selected===null));assert.ok(a.world.events().some(e=>e.activityId==="reference.no-selection"));assert.equal(a.world.total,2n);
});
test("bounded preparation resumes on same tick and restored cache replay preserves world and scheduler history",()=>{
 const a=createAgencyReference({syncBudget:1}),b=createAgencyReference({syncBudget:1});
 // Create a backlog of actual unmatched records before the first decision.
 for(const {world:w} of [a,b])for(let i=0;i<9;i++)w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.unmatched",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Unrelated reference activity"});
 a.scheduler.advance(13n);
 const partial=b.scheduler.advance(13n,{budget:3});assert.equal(partial.complete,false);assert.equal(b.world.time,1n);assert.equal(decisions(b.world).length,0);
 assert.equal(b.scheduler.next().at,1n);
 const cp=b.checkpoint(),c=createAgencyReference({checkpoint:cp,syncBudget:1});let done=false;for(let i=0;i<500&&!done;i++)done=c.scheduler.advance(13n,{budget:1}).complete;
 assert.ok(done);assert.deepEqual(c.world.checkpoint(),a.world.checkpoint());assert.deepEqual(c.scheduler.checkpoint(),a.scheduler.checkpoint());
 assert.throws(()=>createAgencyReference({checkpoint:cp,syncBudget:2}),/Incompatible individual decision profile/);
});
test("typed read is pinned to world, time and revision; never implicitly synchronizes history",()=>{
 const a=createAgencyReference(),w=a.world,r=createBindingRegistry();
 registerPersistentReader(r,{id:"strain.read",world:w,state:a.state,field:"strain"});r.seal();
 const reader=r.resolve({id:"strain.read",version:1},"reader"),ctx={time:w.time,expectedRevision:w.revision};
 assert.throws(()=>reader.run({actor:0n},ctx),/synchronized/);sync(a.state);
 assert.deepEqual(reader.run({actor:0n},ctx),{value:800000n,anchorAt:0n,anchorEvent:1n});assert.deepEqual(reader.run({actor:1n},ctx),{value:0n,anchorAt:0n,anchorEvent:0n});
 const stats=a.state.stats(),cp=w.checkpoint();reader.run({actor:0n},ctx);assert.deepEqual(a.state.stats(),stats);assert.deepEqual(w.checkpoint(),cp);
 assert.throws(()=>reader.run({actor:0n},{...ctx,expectedRevision:w.revision+1}),/boundary/);
 assert.throws(()=>persistentObservation({world:MacroWorld.fromCheckpoint(cp),state:a.state,field:"strain",actor:0n,...ctx}),/boundary/);
});

test("citizen history exposes only the actor's committed decisions, with alternative projections explicitly hypothetical",()=>{
 const a=createAgencyReference();a.scheduler.advance(13n);const h=new CitizenHistory({world:a.world,branch:"reference"});
 const before=a.world.checkpoint();
 for(const actor of [0n,1n]){
  const direct=h.page({actor}),indexed=h.indexedPage({actor});assert.deepEqual(direct.rows,indexed.rows);
  const rows=direct.rows.flatMap(r=>r.facts.filter(f=>f.kind==="decision").map(f=>({event:r.eventId,...f})));
  assert.equal(rows.length,4);assert.deepEqual(rows.map(r=>r.selected),decisions(a.world).filter(d=>d.actor===actor).map(d=>d.selected));
  assert.ok(rows.every(r=>r.observation.actor===actor&&r.alternatives.classification==="hypothetical-at-decision-boundary"));
  if(actor===1n)assert.equal(rows[2].outcome,"no-eligible-selection");
 }
 assert.deepEqual(a.world.checkpoint(),before);
});
