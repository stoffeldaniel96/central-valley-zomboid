import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {physicalAction,restCapability,createSituatedRecognition} from "./situated-recognition.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const options={initial:0n};
const town=(checkpoint=null,dailyLife=options)=>createAgencyTown({corpus,dailyLife,checkpoint,controls:{households:4,days:4}});
const actor=0n,owner="activity.effort-recovery:0";
const rests=t=>t.world.entityHistory(actor).filter(e=>e.activityId==="activity.effort-rest.v1");
const sync=t=>{while(!t.agency.knowledge.sync({budget:2048}).complete){}};
function change(t,kind,id,known){sync(t);return t.agency.knowledge.change({actor,kind,id,known,expectedRevision:t.world.revision});}
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++)if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return;}assert.fail("Town did not settle");}

test("physically possible rest is omitted when the resident lacks the modeled capability",()=>{
 const a=town();change(a,"capability",restCapability,false);const b=town(a.checkpoint());
 pair(a,b,1n);
 assert.equal(a.ledger.effortState(actor).available,0n);
 assert.equal(a.commitments.owner(actor),null);assert.equal(rests(a).length,0);
 assert.ok(!a.competition.decision(actor)?.projections.some(c=>c.id===owner));
 const learned=change(a,"capability",restCapability,true);change(b,"capability",restCapability,true);
 pair(a,b,5n);
 const start=rests(a).find(e=>e.evidence.change.kind==="rest-start");
 assert.ok(start);const d=a.world.events(start.evidence.request.decision-1,1)[0],offer=d.evidence.cognitiveChoice.offers.find(o=>o.id===owner);
 assert.equal(offer.input.context.recognition.rows.find(r=>r.id===restCapability).sourceEvent,learned.id);
 assert.ok(offer.causes.includes(learned.id));assert.equal(a.commitments.owner(actor),owner);
 pair(a,b,7n);assert.equal(a.ledger.effortState(actor).available,5n);
});

test("recognition needs both the existing corpus concept and HE capability and is actor-local",()=>{
 const a=town(),gate=createSituatedRecognition({world:a.world,knowledge:a.agency.knowledge,id:"reference.rest",requirements:{knowledge:[physicalAction],capabilities:[restCapability]}});
 assert.ok(gate.assess({actor}));change(a,"concept",physicalAction,false);
 assert.equal(gate.assess({actor}),null);assert.ok(gate.assess({actor:3n}));
 a.scheduler.advance(1n);assert.equal(rests(a).length,0);
 change(a,"concept",physicalAction,true);a.scheduler.advance(5n);
 assert.ok(rests(a).some(e=>e.evidence.change.kind==="rest-start"));
});

test("recognition is rechecked after ranked intention and before rest admission",()=>{
 const a=town();
 for(let n=0;n<100&&!a.competition.decision(actor);n++)a.scheduler.advance(1n,{budget:1});
 assert.equal(a.competition.decision(actor).selected,owner);assert.equal(a.commitments.owner(actor),null);
 change(a,"capability",restCapability,false);
 a.scheduler.advance(1n);assert.equal(rests(a).length,0);assert.equal(a.commitments.owner(actor),null);
 const b=town(a.checkpoint());pair(a,b,5n);assert.equal(rests(a).length,0);
});
