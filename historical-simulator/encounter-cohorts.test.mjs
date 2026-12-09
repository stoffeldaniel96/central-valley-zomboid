import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installSpatialEncounters,encounterPeer} from "./spatial-encounter.mjs";
import {discoverEncounterActors} from "./encounter-cohorts.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {installSocietalDomains} from "./societal-domain.mjs";
const U=1000000n,N=1000000000000n,range=n=>[{start:n,end:n+1n}];
const role=(id,group)=>({id,group,template:"human",state:"susceptible",activity:id,mode:"walking"});
const makeWorld=(n=N)=>{const w=new MacroWorld({id:"cohort",count:3n*n,initialState:"susceptible"});for(const [i,g] of ["buyers","workers","helpers"].entries())w.defineGroup({id:g,kind:"assignment",members:[{start:BigInt(i)*n,end:BigInt(i+1)*n}]});return w};
const site=(id,roles,maxPairs)=>({id,region:"world",every:1n,roles,ratePerTick:U,maxPairs,areaSquareMeters:1n,saturationDensity:U});
const sites=n=>[site("a-commerce",[role("buyer","buyers"),role("worker","workers")],n/2n),site("b-service",[role("buyer","buyers"),role("helper","helpers")],n)];
const contacts=w=>w.events().filter(e=>e.interactionId==="reference.spatial-encounter.v2");
const configure=(w,{seed=true,n=N,agency=null,reverse=false}={})=>{const s=new ActivationScheduler({world:w});installSpatialEncounters(s,{sites:reverse?sites(n).reverse():sites(n),sharedAllocation:{id:"retail",maxPairs:3n*n/4n},eventBudget:1,seed,agency});return s};
test("trillion-member role cohorts share a compressed contact cap without duplicate individuals",()=>{
 const w=makeWorld(),s=configure(w);s.advance(1n);
 const [a,b]=contacts(w);assert.equal(a.batches,N/2n);assert.equal(b.batches,N/4n);
 assert.equal(b.evidence.spatialEncounter.allocation.remainingBefore,N/4n);assert.deepEqual(b.causes,[a.id]);
 assert.equal(b.evidence.spatialEncounter.roleEligible[0],N);assert.equal(b.evidence.spatialEncounter.allocation.availableRoleEligible[0],N/2n);
 for(const x of a.participants.flatMap(r=>r.ranges))for(const y of b.participants.flatMap(r=>r.ranges))assert.ok(x.end<=y.start||y.end<=x.start);
 assert.ok([...a.participants,...b.participants].every(r=>r.ranges.length<=3));
 const d=discoverEncounterActors(w,{eventId:b.id,profiles:[{role:"buyer",group:"buyers",requests:["buy"]}],limit:3});assert.equal(d.eligible,N/4n);assert.equal(d.actors.length,3);
 assert.deepEqual(discoverEncounterActors(w,{eventId:b.id,profiles:[{role:"buyer",group:"buyers",requests:["buy"]}],limit:3}),d);
 for(const actor of d.actors)assert.equal(encounterPeer(w,{eventId:b.id,actor}).otherRole.id,"helper");
});
test("shared cap checkpoint after first channel preserves allocations and same-tick resume",()=>{
 const w=makeWorld(12n),s=configure(w,{n:12n});let i=0;while(!contacts(w).length){s.advance(1n,{budget:1});assert.ok(++i<20)}
 assert.equal(contacts(w).length,1);
 const copy=MacroWorld.fromCheckpoint(w.checkpoint()),b=configure(copy,{seed:false,n:12n});b.restoreCheckpoint(s.checkpoint());
 s.advance(2n);while(!b.advance(2n,{budget:1}).complete){}
 assert.deepEqual(w.checkpoint(),copy.checkpoint());assert.deepEqual(s.checkpoint(),b.checkpoint());
 const e=contacts(w).filter(e=>e.at===2n);assert.equal(e.reduce((n,r)=>n+r.batches,0n),9n);
});
function fixture({world,seed=true,budget=3,explicit=false}={}){
 const w=world??makeWorld(12n),s=new ActivationScheduler({world:w}),resolved=[],effects=[];
 const profiles=[{role:"buyer",group:"buyers",requests:["service.obtain"],pressures:{need:U}},{role:"worker",group:"workers",requests:[],pressures:{help:U}},{role:"helper",group:"helpers",requests:[],pressures:{help:U}}];
 const context=createEncounterContext(w,{actors:[],cohorts:profiles.map(({role,group})=>({role,group,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:"world",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U}]}]});
 const provider={id:"reference.dynamic-service",configuration:()=>({version:1}),normalizePayload:p=>p,
 resolveRequest({actor,contact,payload}){resolved.push(actor);return {payload:{...payload,buyer:actor,seller:contact.other},causes:[]}},
 capability({requester,responder,payload}){assert.equal(payload.buyer,requester);assert.equal(payload.seller,responder);return {available:true}},
 fulfill({requester,responder,payload,expectedRevision,encounter,requestEvent,responseEvent}){assert.equal(payload.buyer,requester);assert.equal(payload.seller,responder);effects.push(requester);
  return w.commitInteraction({expectedRevision,region:"world",interactionId:"reference.dynamic-service",batches:1n,observation:true,roles:[{id:"requester",template:"human",state:"susceptible",count:1n,ranges:range(requester)},{id:"responder",template:"human",state:"susceptible",count:1n,ranges:range(responder)}],reason:"Reference exact service",causes:[encounter,requestEvent,responseEvent],evidence:{payload}});
 }};
 const agency=installSocietalDomains(s,{actors:explicit?[{actor:0n,requests:[],pressures:{need:U}}]:[],cohorts:profiles,cohortBudget:budget,encounterContext:context,domains:[{version:1,id:"service",offers:[{id:"obtain",operator:provider.id,payload:{kind:"help"},request:{need:"need",relief:U},response:{need:"help",relief:U},rolePairs:[{requester:"buyer",responder:"worker"},{requester:"buyer",responder:"helper"}]}]}],operators:[provider]});
 installSpatialEncounters(s,{sites:sites(12n),sharedAllocation:{id:"retail",maxPairs:9n},eventBudget:1,seed,agency});return {w,s,resolved,effects};
}
const decisions=(w,stage)=>w.events().filter(e=>e.evidence?.exchange?.stage===stage);
test("cohort discovery materializes bounded exact requests and resolves one public template to different pairs",()=>{
 const f=fixture();f.s.advance(1n);const req=decisions(f.w,"request"),res=decisions(f.w,"response");
 assert.equal(req.length,6);assert.equal(res.length,6);assert.equal(f.effects.length,6);assert.equal(new Set(f.effects).size,6);assert.equal(f.resolved.length,6);
 for(const a of req){const r=a.evidence.exchange,b=res.find(e=>e.evidence.exchange.request===a.id).evidence.exchange;assert.equal(r.cohort.role,"buyer");assert.equal(r.binding.payload.buyer,r.actor);assert.equal(r.binding.payload.seller,r.other);assert.deepEqual(r.binding,b.binding);assert.equal(r.perception.result.outbound.received,true);assert.deepEqual(r.discovered[0].payload,r.binding.payload)}
 assert.equal(contacts(f.w).reduce((n,e)=>n+e.batches,0n),9n);
});
test("cohort dispatch limit zero does not turn unexpanded contacts into refusals",()=>{
 const f=fixture({budget:0});f.s.advance(1n);assert.equal(decisions(f.w,"request").length,0);assert.equal(contacts(f.w).reduce((n,e)=>n+e.batches,0n),9n);
});
test("explicit identity policy overrides cohort discovery and pending dynamic request restores deterministically",()=>{
 const a=fixture({explicit:true});let i=0;while(!decisions(a.w,"request").length){a.s.advance(1n,{budget:1});assert.ok(++i<100)}
 const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false,explicit:true});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(2n);while(!b.s.advance(2n,{budget:1}).complete){}
 assert.ok(decisions(a.w,"request").every(e=>e.evidence.exchange.actor!==0n));assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
});

test("checkpoint cannot omit a committed allocation at the active tick",()=>{
 const w=makeWorld(12n),s=configure(w,{n:12n});let i=0;while(!contacts(w).length){s.advance(1n,{budget:1});assert.ok(++i<20)}
 const cp=s.checkpoint(),r=cp.rules.find(r=>r.id==="reference.spatial-encounters");
 r.state.allocations=[];r.state.allocationAt=null;
 const b=configure(MacroWorld.fromCheckpoint(w.checkpoint()),{seed:false,n:12n});
 assert.throws(()=>b.restoreCheckpoint(cp),/Incomplete current shared encounter allocation history/);
});
test("cohort role membership is rechecked after contact and before exact initiation",()=>{
 const f=fixture(),w=f.w;let i=0;while(contacts(w).length<2){f.s.advance(1n,{budget:1});assert.ok(++i<100)}
 const pending=f.s.pendingExplicit("reference.encounter-exchange").filter(t=>t.payload.stage==="request");assert.equal(pending.length,6);
 const actor=pending[0].payload.actor;
 w.commitGroupChange({expectedRevision:w.revision,region:"world",template:"human",states:["susceptible"],ranges:range(actor),kind:"assignment",fromGroup:"buyers",toGroup:null,reason:"Role ended after contact"});
 f.s.advance(1n);assert.ok(!decisions(w,"request").some(e=>e.evidence.exchange.actor===actor));assert.equal(f.resolved.length,5);
});
