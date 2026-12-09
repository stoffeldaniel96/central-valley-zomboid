import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {createPersistentEncounterBindings} from "./encounter-persistent.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {installSpatialEncounters,encounterPeer} from "./spatial-encounter.mjs";
import {installEncounterExchange} from "./encounter-exchange.mjs";
const U=1000000n,N=1000000000000n,range=actor=>[{start:actor,end:actor+1n}];
const field=(id,initial,mechanism,amount,extra=[])=>({id,initial:String(initial),operator:{version:1,id:"cohort."+id,unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"linear",rate:"0"},feedback:[{id:"change",kind:"activity",mechanism,rolePrefix:"actor",operation:"impulse",amount:String(amount)},...extra]});
const definition=n=>({version:1,id:"cohort.person",template:"human",scope:[{start:0n,end:2n*n}],fields:[
 field("need",U,"cohort.satisfied",-U,[{id:"fulfilled",kind:"interaction",mechanism:"cohort.fulfillment",rolePrefix:"participant:requester",operation:"impulse",amount:"-1000000"}]),
 field("fatigue",0n,"cohort.exhaustion",U),
 field("help",U,"cohort.withdrawal",-U),
 field("ability",U,"cohort.injury",-U)
]});
const record=(w,activityId,ranges)=>w.recordParticipation({expectedRevision:w.revision,region:"world",activityId,template:"human",state:"susceptible",ranges,reason:"Synthetic cohort experience"});
const makeWorld=n=>{const w=new MacroWorld({id:"persistent-cohort",count:2n*n,initialState:"susceptible"});w.defineGroup({id:"buyers",kind:"assignment",members:[{start:0n,end:n}]});w.defineGroup({id:"workers",kind:"assignment",members:[{start:n,end:2n*n}]});return w};
const scopes=(n,partial=false)=>[{ranges:[{start:0n,end:partial?n-1n:n}],fields:{need:{field:"need"},attention:{field:"fatigue",inverse:true}}},{ranges:[{start:n,end:2n*n}],fields:{help:{field:"help"},ability:{field:"ability"},attention:{field:"fatigue",inverse:true}}}];
const role=(id,group)=>({id,group,template:"human",state:"susceptible",activity:id,mode:"walking"});
function fixture({world,n=4n,seed=true,partial=false,budget=4,syncBudget=1,override=false}={}){
 const w=world??makeWorld(n),state=new PersistentModelState(w,definition(n)),persistent=createPersistentEncounterBindings(w,{state,scopes:scopes(n,partial),actors:override?[{actor:0n,fields:{need:{field:"need",inverse:true},attention:{field:"fatigue",inverse:true}}}]:[],syncBudget});
 const cohorts=[{role:"buyer",group:"buyers",requests:["ask"],pressureFields:["need"]},{role:"worker",group:"workers",requests:[],pressureFields:["help"]}];
 const context=createEncounterContext(w,{actors:[],cohorts:cohorts.map(({role,group})=>({role,group,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:"world",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U}]}],persistent});
 const reads=[],provider={id:"cohort.help",configuration:()=>({version:1}),capability(c){reads.push(c.responder);return {available:true}},fulfill(c){return w.commitInteraction({expectedRevision:c.expectedRevision,region:"world",interactionId:"cohort.fulfillment",batches:1n,roles:[["requester",c.requester],["responder",c.responder]].map(([id,actor])=>({id,template:"human",state:"susceptible",count:1n,ranges:range(actor)})),observation:true,reason:"Synthetic cohort fulfillment",causes:[c.encounter,c.requestEvent,c.responseEvent]})}};
 const s=new ActivationScheduler({world:w}),agency=installEncounterExchange(s,{actors:[],cohorts,cohortBudget:budget,encounterContext:context,persistent,templates:[{id:"ask",provider:provider.id,need:"need",expectedRelief:U,responseNeed:"help",responseRelief:U,responseMinimum:{ability:500000n},payload:{},rolePairs:[{requester:"buyer",responder:"worker"}]}],providers:[provider]});
 installSpatialEncounters(s,{sites:[{id:"site",region:"world",every:1n,ratePerTick:U,maxPairs:n,roles:[role("buyer","buyers"),role("worker","workers")],areaSquareMeters:1n,saturationDensity:U}],agency,seed,eventBudget:1});
 return {w,s,state,persistent,reads};
}
const decisions=(f,stage)=>f.w.events().filter(e=>e.evidence?.exchange?.stage===stage);
const effects=f=>f.w.events().filter(e=>e.interactionId==="cohort.fulfillment");
const ready=f=>{while(!f.persistent.prepare()){}};
test("trillion-sized baseline scopes need no individual bindings or anchors until actual experiences",()=>{
 const f=fixture({n:N,budget:3});assert.deepEqual(f.persistent.stats(),{explicitActors:0,scopeIntervals:2,coveredIdentities:2n*N});
 assert.ok(f.state.stats().fields.every(x=>x.segments===0&&x.explicitIdentities===0n));
 const bulk=record(f.w,"cohort.satisfied",[{start:0n,end:N/2n}]);ready(f);
 const read=actor=>f.persistent.read({actor,keys:["need"],expectedRevision:f.w.revision});
 assert.equal(read(0n).values.need,0n);assert.equal(read(N-1n).values.need,U);assert.deepEqual(read(0n).causes,[bulk.id]);assert.deepEqual(read(N-1n).causes,[]);
 assert.equal(f.state.stats().fields.find(x=>x.id==="need").segments,1);
 assert.equal(f.state.stats().fields.find(x=>x.id==="need").explicitIdentities,N/2n);
 f.s.advance(1n);assert.equal(decisions(f,"request").length,3);
 assert.equal(f.persistent.stats().explicitActors,0);
});
test("cohort members diverge through prior relief, exhaustion, injury and actual fulfillment",()=>{
 const f=fixture(),satisfied=record(f.w,"cohort.satisfied",range(0n)),fatigue=record(f.w,"cohort.exhaustion",range(1n));
 let steps=0;while(!f.w.events().some(e=>e.interactionId==="reference.spatial-encounter.v2")){f.s.advance(1n,{budget:1});assert.ok(++steps<100)}
 const contact=f.w.events().find(e=>e.interactionId==="reference.spatial-encounter.v2"),peer=encounterPeer(f.w,{eventId:contact.id,actor:2n}).other,injury=record(f.w,"cohort.injury",range(peer));
 f.s.advance(1n);
 const requests=decisions(f,"request"),r0=requests.find(e=>e.evidence.exchange.actor===0n),r2=requests.find(e=>e.evidence.exchange.actor===2n),r3=requests.find(e=>e.evidence.exchange.actor===3n);
 assert.equal(r0.evidence.exchange.selected,null);assert.ok(r0.causes.includes(satisfied.id));
 const blocked=f.w.events().find(e=>e.activityId==="reference.encounter-context-blocked");assert.equal(blocked.evidence.encounterContext.actor,1n);assert.ok(blocked.causes.includes(fatigue.id));
 assert.equal(r2.evidence.exchange.selected,"ask");assert.equal(r3.evidence.exchange.selected,"ask");
 const failed=decisions(f,"response").find(e=>e.evidence.exchange.request===r2.id);
 assert.equal(failed.evidence.exchange.capabilityStatus,"persistent-minimum-not-met");assert.ok(failed.causes.includes(injury.id));
 assert.equal(effects(f).length,1);assert.equal(f.reads.length,1);
 ready(f);const read=actor=>f.persistent.read({actor,keys:["need"],expectedRevision:f.w.revision});
 assert.equal(read(2n).values.need,U);assert.equal(read(3n).values.need,0n);assert.deepEqual(read(3n).causes,[effects(f)[0].id]);
 f.s.advance(2n);assert.equal(decisions(f,"request").find(e=>e.at===2n&&e.evidence.exchange.actor===3n).evidence.exchange.selected,null);
 const historical=new PersistentModelState(f.w,definition(4n));while(!historical.sync({budget:1,through:r3.id-1}).complete){}
 assert.equal(historical.measureBefore("need",range(3n),r3.id).segments[0].value,U);
});
test("unbound cohort entrant is assessed rather than silently assigned zero pressure",()=>{
 const f=fixture({partial:true});f.s.advance(1n);
 const e=f.w.events().find(e=>e.activityId==="reference.encounter-binding-blocked");
 assert.ok(e.assessment);assert.equal(e.evidence.actor,3n);assert.deepEqual(e.evidence.missing,["need"]);assert.ok(!decisions(f,"request").some(e=>e.evidence.exchange.actor===3n));assert.equal(effects(f).length,3);
});
test("explicit mappings override scope defaults and adjacent scopes normalize canonically",()=>{
 const f=fixture({override:true});ready(f);
 assert.equal(f.persistent.read({actor:0n,keys:["need"],expectedRevision:f.w.revision}).values.need,0n);
 assert.equal(f.persistent.read({actor:1n,keys:["need"],expectedRevision:f.w.revision}).values.need,U);
 const a={field:"need"},make=scopes=>createPersistentEncounterBindings(f.w,{state:f.state,scopes});
 const x=make([{ranges:[{start:0n,end:4n}],fields:{need:a}}]),y=make([{ranges:[{start:2n,end:4n},{start:0n,end:2n}],fields:{need:a}}]);
 assert.deepEqual(x.configuration(),y.configuration());
 assert.throws(()=>make([{ranges:[{start:0n,end:3n},{start:2n,end:4n}],fields:{need:a}}]),/Overlapping/);
 assert.throws(()=>make([{ranges:[{start:7n,end:9n}],fields:{need:a}}]),/Invalid/);
 assert.throws(()=>make([{ranges:[{start:0n,end:1n}],fields:{need:{field:"unknown"}}}]),/Invalid/);
});
test("bounded replay and checkpoint preserve scoped actor observations and decisions",()=>{
 const a=fixture();record(a.w,"cohort.satisfied",range(0n));a.s.advance(1n,{budget:3});
 const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});
 b.s.restoreCheckpoint(a.s.checkpoint());a.s.advance(3n);let n=0;while(!b.s.advance(3n,{budget:1}).complete)assert.ok(++n<1000);
 assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
 ready(a);ready(b);assert.deepEqual(a.state.checkpoint(),b.state.checkpoint());
});
