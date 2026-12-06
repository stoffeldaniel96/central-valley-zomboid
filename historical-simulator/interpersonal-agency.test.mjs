import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
import {DirectedRelationshipState,commitSemanticContact} from "./relationship-reference.mjs";
import {directedTrustObservation,registerDirectedTrustReader,installInterpersonalDecision} from "./interpersonal-agency.mjs";
import {createBindingRegistry} from "./model-bindings.mjs";
const U=1000000n,neutral={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:500000n,neuroticism:500000n};
const contact=positive=>({meaning:positive?"support":"harm",appraisal:{intensity:U,disposition:neutral,interpretation:{warmth:positive?U:-U,reliability:positive?U:-U,competence:0n,harm:positive?0n:U,threat:positive?0n:U,benefit:positive?U:0n}}});
function setup({positive=true,aware=true,checkpoint=null}={}){
 const world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"interpersonal-agency",count:2n,initialState:"susceptible"});
 if(!checkpoint)commitSemanticContact(world,{sender:1n,recipient:0n,intention:"seed-contact",received:contact(positive)});
 const state=new DirectedRelationshipState(world),scheduler=new ActivationScheduler({world});
 for(const actor of [0n,1n])installInterpersonalDecision(scheduler,{state,actor,other:1n-actor,firstAt:actor+1n,every:4n,recipientDisposition:neutral,aware,syncBudget:1},{rule:"reference.interpersonal."+actor,seed:!checkpoint});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {world,state,scheduler};
}
const drain=(s)=>{while(!s.sync({budget:1}).complete){}};
const observe=(w,s,actor,other)=>directedTrustObservation({world:w,state:s,actor,other,time:w.time,expectedRevision:w.revision});
const events=w=>w.events(0,w.eventCount);
test("directed trust observation is pinned, signed typed reader and no implicit catch-up",()=>{
 const {world:w,state:s}=setup();assert.throws(()=>observe(w,s,0n,1n),/synchronized/);drain(s);
 const p=observe(w,s,0n,1n);assert.ok(p.signedValue>0n);assert.equal(p.value,p.signedValue+U);assert.equal(p.anchor.event,1);assert.equal(observe(w,s,1n,0n).anchor.event,null);
 assert.throws(()=>directedTrustObservation({world:w,state:s,actor:0n,other:1n,time:w.time,expectedRevision:w.revision+1}),/boundary/);
 const registry=createBindingRegistry();registerDirectedTrustReader(registry,{id:"directed.trust",world:w,state:s});registry.seal();
 assert.deepEqual(registry.resolve({id:"directed.trust",version:1},"reader").run({actor:0n,other:1n},{time:w.time,expectedRevision:w.revision}),{value:p.signedValue,anchorAt:p.anchor.at,anchorEvent:1n});
});
test("received contact affects next actor choice; reciprocal change requires actual contact",()=>{
 const {world:w,state:s,scheduler}=setup();scheduler.advance(2n);drain(s);
 const [seed,a,b]=events(w);assert.equal(a.evidence.decision.selected,"offer-support");assert.equal(a.evidence.semanticContact.received.meaning,"perceived-support");assert.deepEqual(a.causes,[seed.id]);
 assert.equal(b.evidence.decision.selected,"offer-support");assert.equal(b.evidence.decision.observation.anchor.event,a.id);assert.ok(b.causes.includes(a.id));assert.ok(b.causes.includes(seed.id));
 assert.equal(s.measure(0n,1n).contacts,2);assert.equal(s.measure(1n,0n).contacts,1);
 const history=new CitizenHistory({world:w});assert.equal(history.explainDecision({actor:0n,eventId:a.id}).classification,"verified-model-replay");
 assert.equal(history.explainDecision({actor:1n,eventId:a.id}).classification,"recorded-occurrence-context-only");
 for(const actor of [0n,1n])assert.deepEqual(history.page({actor}).rows,history.indexedPage({actor}).rows);
});
test("hostile prior changes choice, and absence of reception creates no reciprocal pair",()=>{
 const negative=setup({positive:false});negative.scheduler.advance(1n);assert.equal(events(negative.world)[1].evidence.decision.selected,"set-boundary");
 const silent=setup({aware:false});silent.scheduler.advance(2n);drain(silent.state);const [,a,b]=events(silent.world);
 assert.equal(a.evidence.semanticContact.received,null);assert.equal(a.evidence.interpersonalAppraisal.prior,null);assert.equal(silent.state.measure(1n,0n),null);assert.equal(b.evidence.decision.selected,null);
});
test("rebuild and restore preserve actual history and scheduler state",()=>{
 const first=setup();first.scheduler.advance(2n);const cp={world:first.world.checkpoint(),scheduler:first.scheduler.checkpoint()};
 const restored=setup({checkpoint:cp});first.scheduler.advance(6n);restored.scheduler.advance(6n);drain(first.state);drain(restored.state);
 assert.deepEqual(restored.world.checkpoint(),first.world.checkpoint());assert.deepEqual(restored.scheduler.checkpoint(),first.scheduler.checkpoint());assert.deepEqual(restored.state.checkpoint(),first.state.checkpoint());
 assert.throws(()=>setup({checkpoint:cp,aware:false}),/profile/);
});

test("recipient interpretation replay uses exact pre-contact history, not current trust",()=>{
 const {world:w,scheduler}=setup();scheduler.advance(2n);const [,a,b]=events(w),h=new CitizenHistory({world:w});
 assert.equal(h.explainReception({actor:1n,eventId:a.id,workBudget:0}).sourceVerification,"work-budget");
 const prior=h.explainReception({actor:0n,eventId:b.id});assert.equal(prior.classification,"verified-interpretation-model-replay");assert.equal(prior.sourceVerification,"verified-pre-contact-projection");
 assert.throws(()=>h.explainReception({actor:1n,eventId:b.id}),/recipient/);
 scheduler.advance(6n);const cp=w.checkpoint();assert.deepEqual(h.explainReception({actor:0n,eventId:b.id}),prior);assert.deepEqual(w.checkpoint(),cp);
 const silent=setup({aware:false});silent.scheduler.advance(1n);const sh=new CitizenHistory({world:silent.world});assert.equal(sh.explainReception({actor:1n,eventId:2}).classification,"recorded-no-modeled-reception");
});
