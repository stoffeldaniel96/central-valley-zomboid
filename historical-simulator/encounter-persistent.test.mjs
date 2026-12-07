import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {createPersistentEncounterBindings} from "./encounter-persistent.mjs";
import {createEncounterContext,replayEncounterContext} from "./encounter-context.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {installEncounterExchange} from "./encounter-exchange.mjs";
const U=1000000n,range=actor=>[{start:actor,end:actor+1n}];
const field=(id,initial,mechanism,amount,extra=[])=>({id,initial:String(initial),operator:{version:1,id:"reference."+id,unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"linear",rate:"0"},feedback:[{id:"change",kind:"activity",mechanism,rolePrefix:"actor",operation:"impulse",amount:String(amount)},...extra]});
const definition={version:1,id:"reference.encounter-person",template:"human",scope:[{start:0n,end:2n}],fields:[
 field("fatigue",0,"reference.exhaustion",1000000),
 field("need",0,"reference.need",1000000,[{id:"satisfied",kind:"interaction",mechanism:"reference.test-help",rolePrefix:"participant:requester",operation:"impulse",amount:"-1000000"}]),
 field("prosocial",0,"reference.concern",1000000),
 field("ability",1000000,"reference.injury",-1000000)
]};
const profile=actor=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"]});
const record=(w,actor,activityId)=>w.recordParticipation({expectedRevision:w.revision,region:"world",activityId,template:"human",state:"susceptible",ranges:range(actor),reason:"Synthetic reference experience"});
function fixture({world,seed=true,budget=1,minimum=true,need=true,help=true}={}){
 if(!world){world=new MacroWorld({id:"persistent-encounter",count:2n,initialState:"susceptible"});if(need)record(world,0n,"reference.need");if(help)record(world,1n,"reference.concern")}
 const state=new PersistentModelState(world,definition),persistent=createPersistentEncounterBindings(world,{state,syncBudget:budget,actors:[
  {actor:0n,fields:{attention:{field:"fatigue",inverse:true},information:{field:"need"}}},
  {actor:1n,fields:{attention:{field:"fatigue",inverse:true},help:{field:"prosocial"},ability:{field:"ability"}}}
 ]});
 const context=createEncounterContext(world,{actors:[profile(0n),profile(1n)],sites:[{region:"world",visibility:U,awarenessThreshold:500000n,receptionThreshold:500000n,channels:[{id:"speech",strength:U}]}],persistent});
 const reads=[];
 const provider={id:"test.help",configuration:()=>({version:1}),capability(c){reads.push(c.responder);return {available:true}},fulfill(c){
  const roles=[["requester",c.requester],["responder",c.responder]].map(([id,actor])=>({id,template:"human",state:"susceptible",count:1n,ranges:range(actor)}));
  return world.commitInteraction({expectedRevision:c.expectedRevision,region:"world",interactionId:"reference.test-help",batches:1n,observation:true,roles,reason:"Explicit test service",causes:[c.encounter,c.requestEvent,c.responseEvent]});
 }};
 const s=new ActivationScheduler({world}),agency=installEncounterExchange(s,{encounterContext:context,persistent,actors:[{actor:0n,requests:["ask"],pressureFields:["information"]},{actor:1n,requests:[],pressureFields:["help"]}],templates:[{id:"ask",provider:"test.help",need:"information",responseNeed:"help",expectedRelief:U,responseRelief:U,payload:{},...(minimum?{responseMinimum:{ability:500000n}}:{})}],providers:[provider]});
 installSpatialEncounters(s,{sites:[{id:"site",region:"world",every:2n,ratePerTick:U,maxPairs:1n}],agency,seed});
 return {w:world,s,state,persistent,reads};
}
const events=f=>f.w.events(0,100);
const decisions=(f,stage)=>events(f).filter(e=>e.evidence?.exchange?.stage===stage);
const fulfilled=f=>events(f).filter(e=>e.interactionId==="reference.test-help");
test("committed needs and fulfillment feedback change later exchange decisions with causal anchors",()=>{
 const f=fixture();f.s.advance(4n);
 const [first,second]=decisions(f,"request"),response=decisions(f,"response")[0],effect=fulfilled(f)[0];
 assert.equal(first.evidence.exchange.selected,"ask");assert.equal(second.evidence.exchange.selected,null);assert.equal(fulfilled(f).length,1);
 assert.equal(first.evidence.exchange.persistentPressures[0].observation.anchor.event,1);assert.ok(first.causes.includes(1));
 assert.equal(response.evidence.exchange.persistentPressures[0].observation.anchor.event,2);assert.ok(response.causes.includes(2));
 assert.equal(second.evidence.exchange.persistentPressures[0].observation.anchor.event,effect.id);assert.ok(second.causes.includes(effect.id));
 assert.equal(first.evidence.exchange.persistentCapability,undefined);assert.equal(first.evidence.exchange.projection.opening.quantities.ability,undefined);assert.deepEqual(f.reads,[1n]);
});
test("persistent fatigue overrides configured attention and records an assessment rather than a request",()=>{
 const f=fixture(),cause=record(f.w,0n,"reference.exhaustion");f.s.advance(2n);
 const blocked=events(f).find(e=>e.activityId==="reference.encounter-context-blocked"),p=blocked.evidence.encounterContext;
 assert.ok(blocked.assessment);assert.ok(blocked.causes.includes(cause.id));assert.equal(p.input.actor.attention,0n);
 assert.equal(p.persistent.actor[0].observation.anchor.event,cause.id);assert.deepEqual(replayEncounterContext(p.input),p.result);
 assert.equal(decisions(f,"request").length,0);assert.deepEqual(f.reads,[]);
});
test("responder capability loss after delivery blocks provider without exposing it to requester",()=>{
 const f=fixture();let steps=0;while(!decisions(f,"request").length){f.s.advance(2n,{budget:1});assert.ok(++steps<30)}
 assert.equal(decisions(f,"response").length,0);assert.deepEqual(f.reads,[]);
 const injury=record(f.w,1n,"reference.injury");f.s.advance(2n);
 const res=decisions(f,"response")[0],e=res.evidence.exchange;
 assert.equal(e.capabilityStatus,"persistent-minimum-not-met");assert.equal(e.persistentCapability.admitted,false);
 assert.equal(e.persistentCapability.observations[0].observation.anchor.event,injury.id);assert.ok(res.causes.includes(injury.id));
 assert.equal(e.projection.opening.quantities.help,U);assert.equal(e.selected,null);assert.deepEqual(f.reads,[]);assert.equal(fulfilled(f).length,0);
});
test("no persistent need or no prosocial motivation prevents exchange independently",()=>{
 const a=fixture({need:false});a.s.advance(2n);assert.equal(decisions(a,"request")[0].evidence.exchange.selected,null);assert.deepEqual(a.reads,[]);
 const b=fixture({help:false});b.s.advance(2n);assert.equal(decisions(b,"response")[0].evidence.exchange.capabilityStatus,"available");assert.equal(decisions(b,"response")[0].evidence.exchange.selected,null);assert.equal(fulfilled(b).length,0);
});
test("bounded same-tick preparation and checkpoint restore preserve exact world and scheduler evidence",()=>{
 const a=fixture();a.s.advance(2n,{budget:3});
 const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(6n);let steps=0;while(!b.s.advance(6n,{budget:1}).complete)assert.ok(++steps<200);
 assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
});
test("binding is revision pinned, validates field units/scope, and does not implicitly sync",()=>{
 const f=fixture();assert.throws(()=>f.persistent.read({actor:0n,keys:["information"],expectedRevision:f.w.revision}),/synchronized/);
 while(!f.persistent.prepare()){}const x=f.persistent.read({actor:0n,keys:["information","unknown"],expectedRevision:f.w.revision});
 assert.deepEqual(x.values,{information:U});assert.deepEqual(x.causes,[1]);assert.throws(()=>f.persistent.read({actor:0n,keys:["information"],expectedRevision:f.w.revision-1}),/Invalid/);
 assert.throws(()=>createPersistentEncounterBindings(f.w,{state:f.state,actors:[{actor:0n,fields:{x:{field:"not-present"}}}]}),/Invalid/);
});

test("historical projection independently reconstructs decision-time pressure after later fulfillment",()=>{
 const f=fixture();f.s.advance(4n);
 const [request,later]=decisions(f,"request"),historical=new PersistentModelState(f.w,definition);
 while(!historical.sync({budget:1,through:request.id-1}).complete){}
 const original=historical.measureBefore("need",range(0n),request.id).segments[0];
 const captured=request.evidence.exchange.persistentPressures[0].observation;
 assert.equal(original.value,captured.value);assert.deepEqual(original.anchor,captured.anchor);
 assert.equal(later.evidence.exchange.persistentPressures[0].observation.value,0n);
});
test("undelivered or unfulfilled attempts do not reduce persistent need",()=>{
 const f=fixture({help:false});f.s.advance(4n);
 const requests=decisions(f,"request");assert.equal(requests.length,2);
 assert.ok(requests.every(e=>e.evidence.exchange.selected==="ask"&&e.evidence.exchange.persistentPressures[0].observation.value===U));
 assert.equal(fulfilled(f).length,0);
});
