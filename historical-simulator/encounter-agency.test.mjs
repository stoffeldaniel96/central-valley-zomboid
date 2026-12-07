import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installSpatialEncounters,encounterPeer} from "./spatial-encounter.mjs";
import {installEncounterAgency} from "./encounter-agency.mjs";
import {DirectedRelationshipState,commitSemanticContact} from "./relationship-reference.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {createPersistentEncounterBindings} from "./encounter-persistent.mjs";
const U=1000000n,disposition={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:800000n,neuroticism:200000n};
function fixture({world,seed=true,trust=false,aware=true,perception=null,persistentAttention=false}={}){
 if(!world){
  world=new MacroWorld({id:"encounter-agency",count:2n,initialState:"susceptible"});world.partition("world",[{id:"a",count:2n},{id:"b",count:0n}]);
  if(trust)commitSemanticContact(world,{sender:1n,recipient:0n,intention:"prior-help",received:{meaning:"help",appraisal:{intensity:U,disposition,interpretation:{warmth:U,reliability:U,competence:U,harm:0n,threat:0n,benefit:U}}}});
 }
 const persistent=persistentAttention?createPersistentEncounterBindings(world,{state:new PersistentModelState(world,{version:1,id:"reference.attention",template:"human",scope:[{start:0n,end:2n}],fields:[{id:"fatigue",initial:"0",operator:{version:1,id:"fatigue",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"linear",rate:"0"},feedback:[{id:"exhaustion",kind:"activity",mechanism:"reference.exhaustion",rolePrefix:"actor",operation:"impulse",amount:"1000000"}]}]}),actors:[{actor:0n,fields:{attention:{field:"fatigue",inverse:true}}}],syncBudget:1}):null;
 const context=perception?createEncounterContext(world,{persistent,actors:perception,sites:[{region:"a",visibility:U,awarenessThreshold:500000n,receptionThreshold:500000n,channels:[{id:"speech",strength:U}]}]}):null;
 const s=new ActivationScheduler({world}),state=new DirectedRelationshipState(world),agency=installEncounterAgency(s,{state,encounterContext:context,actors:[{actor:0n,disposition,aware,intensity:U}],recipientDefault:disposition,syncBudget:1});
 installSpatialEncounters(s,{sites:[{id:"a",region:"a",every:2n,minimumOverlap:2n,ratePerTick:U,maxPairs:1n}],agency,seed});return {w:world,s,state};
}
test("coarse contact is an opportunity, neutral agent records no improving action",()=>{
 const {w,s}=fixture();s.advance(2n);assert.equal(w.eventCount,2);assert.equal(encounterPeer(w,{eventId:1,actor:0n}).other,1n);const e=w.events(1,1)[0];assert.equal(e.activityId,"reference.interpersonal-no-selection");assert.deepEqual(e.causes,[1]);assert.equal(e.evidence.decision.selected,null);
});
test("prior directed relationship motivates semantic action at sampled contact, with causal replay evidence",()=>{
 const {w,s,state}=fixture({trust:true});s.advance(2n);
 const e=w.events(w.eventCount-1,1)[0];assert.equal(e.interactionId,"reference.semantic-contact");assert.equal(e.evidence.semanticContact.intention,"offer-support");assert.ok(e.causes.includes(2));assert.ok(e.causes.includes(1));assert.equal(e.evidence.decision.encounter.other,1n);assert.equal(e.evidence.decision.replay.actor,0n);
 while(!state.sync({budget:1}).complete){}assert.ok(state.measure(1n,0n).contacts>0);assert.equal(w.total,2n);
});
test("pending agency decisions restore and replay under bounded scheduler advancement",()=>{
 const a=fixture({trust:true});a.s.advance(2n,{budget:2});const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(4n);while(!b.s.advance(4n,{budget:1}).complete){}assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
});

test("unreceived expression does not create recipient relationship",()=>{
 const {w,s,state}=fixture({trust:true,aware:false});s.advance(2n);
 const e=w.events(w.eventCount-1,1)[0];assert.equal(e.interactionId,"reference.semantic-contact");assert.equal(e.evidence.semanticContact.received,null);
 while(!state.sync({budget:1}).complete){}assert.equal(state.measure(1n,0n),null);
});
test("pending opportunity expires if peer leaves before the agency activation",()=>{
 const {w,s}=fixture({trust:true});s.advance(2n,{budget:2});assert.equal(w.eventCount,2);
 w.transferRanges({expectedRevision:w.revision,from:"a",to:"b",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],reason:"Peer leaves"});
 s.advance(2n);assert.equal(w.eventCount,3);assert.equal(w.locate(1n).region,"b");
});

const profile=(actor,overrides={})=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"],...overrides});
test("contextual interpersonal awareness gates motivation before a semantic choice",()=>{
 const {w,s,state}=fixture({trust:true,perception:[profile(0n,{attention:0n}),profile(1n)]});s.advance(2n);
 const e=w.events(w.eventCount-1,1)[0];assert.equal(e.activityId,"reference.encounter-context-blocked");assert.ok(e.assessment);assert.equal(e.evidence.encounterContext.result.aware,false);
 while(!state.sync({budget:1}).complete){}assert.equal(state.measure(1n,0n),null);
});
test("contextual interpersonal expression is not reception and creates no recipient relationship",()=>{
 const {w,s,state}=fixture({trust:true,perception:[profile(0n),profile(1n,{receive:[]})]});s.advance(2n);
 const e=w.events(w.eventCount-1,1)[0];assert.equal(e.interactionId,"reference.semantic-contact");assert.equal(e.evidence.semanticContact.received,null);assert.equal(e.evidence.decision.perception.result.outbound.received,false);
 while(!state.sync({budget:1}).complete){}assert.equal(state.measure(1n,0n),null);
});
test("contextual interpersonal reception still uses existing directed relationship authority",()=>{
 const {w,s,state}=fixture({trust:true,perception:[profile(0n),profile(1n)]});s.advance(2n);
 const e=w.events(w.eventCount-1,1)[0];assert.equal(e.evidence.semanticContact.intention,"offer-support");assert.ok(e.evidence.semanticContact.received);
 while(!state.sync({budget:1}).complete){}assert.ok(state.measure(1n,0n).contacts>0);
});

test("interpersonal adapter prepares persistent attention and retains causal assessment",()=>{
 const options={trust:true,perception:[profile(0n),profile(1n)],persistentAttention:true},a=fixture(options);
 const fatigue=a.w.recordParticipation({expectedRevision:a.w.revision,region:"a",activityId:"reference.exhaustion",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Synthetic exhaustion"});
 a.s.advance(2n,{budget:3});
 const b=fixture({...options,world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(2n);while(!b.s.advance(2n,{budget:1}).complete){}
 const e=a.w.events(a.w.eventCount-1,1)[0];assert.equal(e.activityId,"reference.encounter-context-blocked");assert.ok(e.causes.includes(fatigue.id));assert.equal(e.evidence.encounterContext.input.actor.attention,0n);
 assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
});
