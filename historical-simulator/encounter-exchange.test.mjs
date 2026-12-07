import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {installEncounterExchange,availabilityReportProvider} from "./encounter-exchange.mjs";
const U=1000000n;
function fixture({world,seed=true,help=U,aware=true,source=true,contextual=false}={}){
 if(!world){world=new MacroWorld({id:"exchange",count:2n,initialState:"susceptible"});world.partition("world",[{id:"shop",count:2n},{id:"elsewhere",count:0n}]);world.defineResource({region:"shop",id:"shelf",unit:"lot",amount:2n})}
 if(seed&&contextual){world.defineGroup({id:"customers",members:[{start:0n,end:1n}]});world.defineGroup({id:"workers",members:[{start:1n,end:2n}]})}
 const ledger=new ExperienceLedger(world,{version:1,actors:[0n,1n],topics:[{id:"stock",region:"shop",stock:"shelf",unit:"lot",quantity:2n,source:"shelf"}],samples:4,maxAgeTicks:10n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}});
 if(seed&&source)ledger.observe(1n,"stock",{expectedRevision:world.revision});
 const scheduler=new ActivationScheduler({world}),agency=installEncounterExchange(scheduler,{actors:[{actor:0n,aware:true,requests:["ask-stock"],pressures:{information:U}},{actor:1n,aware,requests:[],pressures:{help}}],templates:[{id:"ask-stock",provider:"reference.availability-report",need:"information",responseNeed:"help",expectedRelief:U,responseRelief:U,payload:{topic:"stock"}}],providers:[availabilityReportProvider({ledger})]});
 installSpatialEncounters(scheduler,{sites:[{id:"shop",region:"shop",every:2n,minimumOverlap:2n,ratePerTick:U,maxPairs:1n,...(contextual?{roles:[{id:"customer",template:"human",state:"susceptible",group:"customers",activity:"shopping",mode:"walking"},{id:"worker",template:"human",state:"susceptible",group:"workers",activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}:{})}],agency,seed});return {w:world,s:scheduler,l:ledger};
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
