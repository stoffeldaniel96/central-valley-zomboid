import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {installEncounterExchange,availabilityReportProvider} from "./encounter-exchange.mjs";
import {createEncounterContext,replayEncounterContext} from "./encounter-context.mjs";
const U=1000000n;
const profile=(actor,overrides={})=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"],...overrides});
function fixture({world,seed=true,help=U,aware=true,source=true,contextual=false,perception=null,rolePairs}={}){
 if(!world){world=new MacroWorld({id:"exchange",count:2n,initialState:"susceptible"});world.partition("world",[{id:"shop",count:2n},{id:"elsewhere",count:0n}]);world.defineResource({region:"shop",id:"shelf",unit:"lot",amount:2n})}
 if(seed&&perception){world.defineCondition({region:"shop",id:"light",value:true});world.defineCondition({region:"shop",id:"quiet",value:true})}
 if(seed&&contextual){world.defineGroup({id:"customers",members:[{start:0n,end:1n}]});world.defineGroup({id:"workers",members:[{start:1n,end:2n}]})}
 const ledger=new ExperienceLedger(world,{version:1,actors:[0n,1n],topics:[{id:"stock",region:"shop",stock:"shelf",unit:"lot",quantity:2n,source:"shelf"}],samples:4,maxAgeTicks:10n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}});
 if(seed&&source)ledger.observe(1n,"stock",{expectedRevision:world.revision});
 const context=perception?createEncounterContext(world,{actors:perception,sites:[{region:"shop",visibility:U,awarenessThreshold:500000n,receptionThreshold:500000n,sight:{region:"shop",id:"light"},channels:[{id:"speech",strength:U,condition:{region:"shop",id:"quiet"}}]}]}):null;
 const scheduler=new ActivationScheduler({world}),agency=installEncounterExchange(scheduler,{encounterContext:context,actors:[{actor:0n,aware:true,requests:["ask-stock"],pressures:{information:U}},{actor:1n,aware,requests:[],pressures:{help}}],templates:[{id:"ask-stock",provider:"reference.availability-report",need:"information",responseNeed:"help",expectedRelief:U,responseRelief:U,payload:{topic:"stock"},...(rolePairs?{rolePairs}:{})}],providers:[availabilityReportProvider({ledger})]});
 installSpatialEncounters(scheduler,{sites:[{id:"shop",region:"shop",every:2n,minimumOverlap:2n,ratePerTick:U,maxPairs:1n,...(contextual?{roles:[{id:"customer",template:"human",state:"susceptible",group:"customers",activity:"shopping",mode:"walking"},{id:"worker",template:"human",state:"susceptible",group:"workers",activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}:{})}],agency,seed});return {w:world,s:scheduler,l:ledger,context};
}
test("stranger request and independent consent cause sourced report, not automatic information",()=>{
 const {w,s,l}=fixture();s.advance(2n);
 const es=w.events(0,20),req=es.find(e=>e.evidence?.exchange?.stage==="request"),res=es.find(e=>e.evidence?.exchange?.stage==="response"),report=es.find(e=>e.interactionId==="experience.report.v1");
 assert.equal(req.evidence.exchange.selected,"ask-stock");assert.equal(res.evidence.exchange.selected,"ask-stock");assert.ok(report.causes.includes(req.id));assert.ok(report.causes.includes(res.id));assert.equal(l.expectation(0n,"stock").probabilityBps,6000);assert.equal(w.total,2n);
});
test("no motivation, no capability or no awareness never fabricates a report",()=>{
 for(const options of [{help:0n},{source:false},{aware:false}]){
  const {w,s,l}=fixture(options);s.advance(2n);assert.equal(l.expectation(0n,"stock").probabilityBps,5000);assert.ok(!w.events(0,20).some(e=>e.interactionId==="experience.report.v1"));
 }
});
test("pending request and responder decision survive checkpoint under budgeted advancement",()=>{
 const a=fixture();a.s.advance(2n,{budget:2});const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(4n);while(!b.s.advance(4n,{budget:1}).complete){}assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());assert.deepEqual(a.l.expectation(0n,"stock"),b.l.expectation(0n,"stock"));
});
test("contextual role-paired encounters drive existing independent exchange decisions and authority",()=>{
 const {w,s,l}=fixture({contextual:true});s.advance(2n);
 const es=w.events(0,20),contact=es.find(e=>e.interactionId==="reference.spatial-encounter.v2"),req=es.find(e=>e.evidence?.exchange?.stage==="request"),res=es.find(e=>e.evidence?.exchange?.stage==="response"),report=es.find(e=>e.interactionId==="experience.report.v1");
 assert.ok(contact);assert.equal(contact.evidence.spatialEncounter.context.roles[0].id,"customer");
 assert.equal(req.evidence.exchange.selected,"ask-stock");assert.equal(res.evidence.exchange.selected,"ask-stock");assert.ok(report.causes.includes(contact.id));assert.ok(report.causes.includes(req.id));assert.ok(report.causes.includes(res.id));assert.equal(l.expectation(0n,"stock").probabilityBps,6000);
});

const events=f=>f.w.events(0,100);
const exchange=(f,stage)=>events(f).find(e=>e.evidence?.exchange?.stage===stage);
const reported=f=>events(f).some(e=>e.interactionId==="experience.report.v1");
test("lack of awareness records an assessment, not a motivated decision or request",()=>{
 const f=fixture({perception:[profile(0n,{attention:0n}),profile(1n)]});f.s.advance(2n);
 const blocked=events(f).find(e=>e.activityId==="reference.encounter-context-blocked");assert.ok(blocked.assessment);
 assert.equal(blocked.evidence.encounterContext.result.aware,false);assert.equal(exchange(f,"request"),undefined);assert.ok(!reported(f));
});
test("awareness does not guarantee reception; a selected but unheard request does not invoke responder",()=>{
 const f=fixture({perception:[profile(0n),profile(1n,{receive:[]})]});f.s.advance(2n);
 const r=exchange(f,"request").evidence.exchange;
 assert.equal(r.perception.result.aware,true);assert.equal(r.selected,"ask-stock");assert.equal(r.delivery.received,false);
 assert.equal(exchange(f,"response"),undefined);assert.ok(!reported(f));
 assert.deepEqual(replayEncounterContext(r.perception.input),r.perception.result);
});
test("hearing can precede visual awareness, and reverse delivery is independently gated",()=>{
 const f=fixture({perception:[profile(0n,{visibility:0n,receive:[]}),profile(1n)]});f.s.advance(2n);
 assert.equal(exchange(f,"request").evidence.exchange.delivery.received,true);
 const r=exchange(f,"response").evidence.exchange;assert.equal(r.perception.result.aware,false);assert.equal(r.selected,"ask-stock");assert.equal(r.delivery.received,false);assert.ok(!reported(f));
 const success=fixture({perception:[profile(0n,{visibility:0n}),profile(1n)]});success.s.advance(2n);
 assert.equal(exchange(success,"response").evidence.exchange.perception.result.aware,false);assert.ok(reported(success));
});
test("environment condition change after request blocks reverse delivery and is causal",()=>{
 const options={perception:[profile(0n),profile(1n)]},f=fixture(options);f.s.advance(2n,{budget:3});
 assert.ok(exchange(f,"request"));assert.equal(exchange(f,"response"),undefined);
 const outage=f.w.setCondition({region:"shop",id:"quiet",value:false,reason:"Noise blocks speech"});
 const b=fixture({...options,world:MacroWorld.fromCheckpoint(f.w.checkpoint()),seed:false});b.s.restoreCheckpoint(f.s.checkpoint());
 f.s.advance(2n);while(!b.s.advance(2n,{budget:1}).complete){}
 const response=exchange(f,"response");assert.ok(response.causes.includes(outage.id));assert.equal(response.evidence.exchange.delivery.received,false);assert.ok(!reported(f));
 assert.deepEqual(f.w.checkpoint(),b.w.checkpoint());assert.deepEqual(f.s.checkpoint(),b.s.checkpoint());
});
test("public contextual role compatibility filters requests separately from capability and motivation",()=>{
 const options={contextual:true,perception:[profile(0n),profile(1n)]};
 const no=fixture({...options,rolePairs:[{requester:"worker",responder:"customer"}]});no.s.advance(2n);
 const r=exchange(no,"request").evidence.exchange;assert.equal(r.perception.result.aware,true);assert.equal(r.compatibility[0].compatible,false);assert.equal(r.selected,null);assert.ok(!reported(no));
 const yes=fixture({...options,rolePairs:[{requester:"customer",responder:"worker"}]});yes.s.advance(2n);
 assert.equal(exchange(yes,"request").evidence.exchange.compatibility[0].compatible,true);assert.ok(reported(yes));
});
test("sight outage prevents noticing even with a usable communication channel",()=>{
 const f=fixture({perception:[profile(0n),profile(1n)]});
 const outage=f.w.setCondition({region:"shop",id:"light",value:false,reason:"Darkness"});
 f.s.advance(2n);const blocked=events(f).find(e=>e.activityId==="reference.encounter-context-blocked");
 assert.ok(blocked.causes.includes(outage.id));assert.equal(blocked.evidence.encounterContext.result.outbound.received,true);assert.equal(blocked.evidence.encounterContext.result.aware,false);assert.ok(!reported(f));
});

test("explicit context defaults to unknown, selects the strongest shared channel deterministically, and rejects stale inspection",()=>{
 const f=fixture();f.s.advance(2n);const contact=events(f).find(e=>e.interactionId==="reference.spatial-encounter.v1");
 const sites=[{region:"shop",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"z",strength:U},{id:"b",strength:U},{id:"a",strength:500000n}]}];
 const observe=actors=>createEncounterContext(f.w,{actors,sites}).observe({eventId:contact.id,actor:0n,expectedRevision:f.w.revision});
 const channels={send:["z","a","b"],receive:["z","a","b"]},both=[profile(0n,channels),profile(1n,channels)];
 const o=observe(both);assert.equal(o.result.outbound.channel,"b");assert.equal(o.result.inbound.channel,"b");
 const unknown=observe([both[0]]);assert.equal(unknown.result.aware,false);assert.equal(unknown.result.outbound.received,false);
 const model=createEncounterContext(f.w,{actors:both,sites});assert.throws(()=>model.observe({eventId:contact.id,actor:0n,expectedRevision:f.w.revision-1}),/Stale/);
});
