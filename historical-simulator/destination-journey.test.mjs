import test from "node:test";
import assert from "node:assert/strict";
import {PerceivedNavigation} from "./perceived-navigation.mjs";
import {destinationJourneyProjection,firstLegJourneyProjection} from "./destination-journey.mjs";
import {compileInstrumental} from "./instrumental-opportunities.mjs";
import {compileMotivation} from "./motivation-template.mjs";
const subject={template:"human",state:"susceptible",tags:[]};
const model=compileMotivation({version:1,id:"journey",forces:[{id:"energy",metric:"energy",unit:"ratio",channel:"energy",lower:1,scale:1}],activation:[{force:"energy",above:0}],tradeoff:{channelWeights:{energy:1}}});
const limits={horizonTicks:12,discountTicks:12,maxDepth:3,maxNodes:32};
function fixture(){
 const nav=new PerceivedNavigation({knownGraph:{version:1,id:"reference",scopes:[{id:"town",parent:null,kind:"region"}],nodes:["home","shelter"].map(id=>({id,scope:"town",kind:"point"})),edges:[{id:"road",from:"home",to:"shelter",kind:"link",ticks:2n,capacity:10n,modes:["walk"],requires:[]}]}});
 const route=nav.choose({actor:0n,at:1n,revision:8,from:"home",to:"shelter",mode:"walk",observations:[{edge:"road",available:true,expectedTicks:2n,effort:0n,risk:0n,pathKind:"established",observedAt:0n,sourceEvent:3}]});
 return {id:"journey",owner:"journey:0",destination:{version:1,actor:0n,at:1n,revision:8,origin:"home",profile:"sites",site:"public-rest",region:"shelter",kind:"rest",observedAt:0n,source:{kind:"firsthand",event:2}},route,binding:{from:{node:"home",region:"home"},to:{node:"shelter",region:"shelter"}},travelEffort:1n,routeSuccessBps:10000,activity:{duration:2n,minimum:{},delta:{effort:5n},successBps:10000}};
}
function graph(p,effort=2n){
 return {initial:{time:12n,effort},metrics:{energy:{quantity:"effort",unit:"ratio",scale:8n}},roots:p.roots,actions:p.actions};
}
const evaluate=(p,effort=2n,bounds=limits)=>compileInstrumental(graph(p,effort),bounds).evaluate({owner:"journey:0",model,subject});
test("destination travel spends resources while delayed recovery is a separate prerequisite-bound projection",()=>{
 const f=fixture(),before=structuredClone(f),p=destinationJourneyProjection(f);
 assert.deepEqual(f,before);assert.deepEqual(p.descriptor.causes,[2,3]);
 assert.deepEqual(p.actions[0].delta,{time:-2n,effort:-1n});
 assert.deepEqual(p.actions[1].requires,[p.actions[0].id]);
 const r=evaluate(p);assert.equal(r.eligible,true);assert.deepEqual(r.path.map(x=>x.id),["journey-travel","journey-activity"]);
 assert.equal(r.after.effort,6n);assert.equal(r.after.time,8n);
 assert.equal(evaluate(p,0n).eligible,false);assert.equal(evaluate(p,2n,{...limits,maxDepth:1}).eligible,false);
});
test("destination identity and perceived route must agree and uncertainty can remove delayed value",()=>{
 const f=fixture();
 assert.throws(()=>destinationJourneyProjection({...f,route:{...f.route,actor:1n}}),/Invalid destination journey/);
 assert.throws(()=>destinationJourneyProjection({...f,binding:{...f.binding,to:{node:"shelter",region:"other"}}}),/Invalid destination journey/);
 assert.throws(()=>destinationJourneyProjection({...f,route:{...f.route,status:"unreachable"}}),/Invalid destination journey/);
 assert.throws(()=>destinationJourneyProjection({...f,activity:{...f.activity,delta:{time:1n}}}),/Invalid destination activity/);
 assert.equal(evaluate(destinationJourneyProjection({...f,routeSuccessBps:0})).eligible,false);
 assert.equal(evaluate(destinationJourneyProjection({...f,activity:{...f.activity,successBps:0}})).eligible,false);
});
test("destination contract is not recovery-specific and keeps goods behind the travel prerequisite",()=>{
 const f=fixture(),p=destinationJourneyProjection({...f,destination:{...f.destination,kind:"provisioning"},activity:{duration:1n,minimum:{cash:2n},delta:{cash:-2n,goods:3n},successBps:9000}});
 assert.equal(p.actions[0].delta.goods,undefined);assert.equal(p.actions[0].delta.cash,undefined);
 assert.deepEqual(p.actions[1].minimum,{cash:2n,time:1n});assert.deepEqual(p.actions[1].delta,{cash:-2n,goods:3n,time:-1n});
});

test("arrival-only projection credits a destination metric only at the final leg without a fictitious follow-up activity",()=>{
 const f=fixture();f.destination.kind="home";f.activity=null;f.arrivalDelta={atHome:1n};
 const direct=destinationJourneyProjection(f);
 assert.equal(direct.actions.length,1);assert.deepEqual(direct.actions[0].delta,{time:-2n,effort:-1n,atHome:1n});
 f.route.nodes=["home","junction","shelter"];f.route.edges=[{edge:"first",expectedTicks:1n},{edge:"last",expectedTicks:1n}];f.travelEffort=2n;
 const p=firstLegJourneyProjection(f,{leg:{edge:"first",from:"home",to:"junction",origin:"home",region:"junction",ticks:1n,effort:1n,successBps:10000},remainingSuccessBps:10000});
 assert.equal(p.actions.length,2);assert.deepEqual(p.actions[0].delta,{time:-1n,effort:-1n});
 assert.deepEqual(p.actions[1].delta,{time:-1n,effort:-1n,atHome:1n});assert.deepEqual(p.actions[1].requires,[p.actions[0].id]);
 assert.equal(p.descriptor.activity,null);
 assert.throws(()=>destinationJourneyProjection({...f,arrivalDelta:{effort:1n}}),/Invalid destination activity/);
});
