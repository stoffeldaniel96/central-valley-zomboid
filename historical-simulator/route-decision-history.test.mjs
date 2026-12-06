import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {PerceivedNavigation,referenceRoutePreference} from "./perceived-navigation.mjs";
import {commitRouteDecision,explainRouteDecision} from "./route-decision-history.mjs";
import {GuidedNavigation,readGuidanceDependencies} from "./navigation-knowledge.mjs";
const graph={version:1,id:"known",scopes:[{id:"root",parent:null,kind:"region"}],nodes:["a","b","c"].map(id=>({id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["bc","b","c"],["ac","a","c"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:1n,capacity:100n,modes:["walk"],requires:[]}))};
const obs=(edge,expectedTicks,pathKind="established",extra={})=>({edge,expectedTicks,pathKind,available:true,effort:0n,risk:0n,observedAt:0n,sourceEvent:null,...extra});
const observations=[obs("ab",3n),obs("bc",3n),obs("ac",3n,"improvised")];
function fixture(){
 const world=new MacroWorld({id:"route-history",count:2n,initialState:"susceptible"});
 world.partition("world",[{id:"origin",count:2n},{id:"destination",count:0n}]);
 const navigation=new PerceivedNavigation({knownGraph:graph}),nodeRegions=new Map([["a","origin"],["b","origin"],["c","destination"]]);
 const request={navigation,nodeRegions,topologyVersion:"known-v1",actor:0n,from:"a",to:"c",mode:"walk",observations};
 return {world,navigation,request};
}
const commit=(f,extra={})=>commitRouteDecision(f.world,{...f.request,expectedRevision:f.world.revision,...extra});
test("recorded actor route change replays at historical boundary without moving population",()=>{
 const f=fixture(),w=f.world,a=commit(f);w.advanceLifecycle(3n);
 const b=commit(f,{priorEvent:a.id,observations:[obs("ab",3n,"established",{available:false,sourceEvent:a.id,observedAt:3n}),...observations.slice(1)]});
 assert.deepEqual(b.causes,[a.id]);assert.equal(b.evidence.routeDecision.decision.reason,"prior-route-perceived-blocked");assert.equal(w.locate(0n).region,"origin");assert.equal(w.summary("destination").total,0n);
 const cp=w.checkpoint(),read=explainRouteDecision(w,{actor:0n,eventId:b.id,navigation:f.navigation,topologyVersion:"known-v1"});
 assert.equal(read.classification,"verified-route-model-replay");assert.equal(read.sourceVerification,"recorded-input-only");assert.equal(read.region,"origin");assert.equal(read.at,3n);assert.equal(read.decision.changed,true);assert.deepEqual(w.checkpoint(),cp);
 const restored=MacroWorld.fromCheckpoint(cp);assert.deepEqual(explainRouteDecision(restored,{actor:0n,eventId:b.id,navigation:f.navigation,topologyVersion:"known-v1"}),read);
});
test("foreign prior, stale admission, wrong current region and incompatible replay fail closed",()=>{
 const f=fixture(),a=commit(f),w=f.world,cp=w.checkpoint();
 assert.throws(()=>commit(f,{actor:1n,priorEvent:a.id}),/owned/);
 assert.throws(()=>commit(f,{from:"c"}),/region/);
 assert.throws(()=>commit(f,{expectedRevision:w.revision+1}),/Stale/);
 assert.throws(()=>commit(f,{observations:[obs("ab",1n,"established",{sourceEvent:99})]}),/source/);
 assert.throws(()=>explainRouteDecision(w,{actor:1n,eventId:a.id}),/owned/);
 assert.throws(()=>explainRouteDecision(w,{actor:0n,eventId:a.id,navigation:f.navigation,topologyVersion:"other"}),/version/);
 const changed=new PerceivedNavigation({knownGraph:graph,preference:{...referenceRoutePreference(),riskTicks:21n}});
 assert.throws(()=>explainRouteDecision(w,{actor:0n,eventId:a.id,navigation:changed,topologyVersion:"known-v1"}),/replay mismatch/);
 assert.deepEqual(w.checkpoint(),cp);
});

test("guided decision history records service failure separately from road closure and replays",()=>{
 const f=fixture(),w=f.world,U=1000000n;
 w.defineCondition({region:"origin",id:"phone-service",value:true});
 const navigation=new GuidedNavigation({navigation:f.navigation}),bindings=[{id:"network",region:"origin",condition:"phone-service"}];
 const deps=()=>readGuidanceDependencies(w,{expectedRevision:w.revision,bindings});
 const guidance={seed:"s",world:w.id,attempt:"grocery",known:[{actor:0n,confidence:U,observation:observations[0]}],sources:[{id:"phone",actor:0n,kind:"device",accessible:true,accessEvent:null,requires:["network"],instructions:[{observation:observations[1],clarity:U,requirements:{}}]}],abilities:{orientation:U,comprehension:U,localization:U,attention:U}};
 const run=(extra={})=>commit(f,{navigation,observations:[],guidance:{...guidance,dependencies:deps()},...extra});
 const a=run();assert.equal(a.evidence.routeDecision.decision.knowledgeStatus,"assisted-route");
 w.advanceLifecycle(3n);w.setCondition({region:"origin",id:"phone-service",value:false,reason:"Service outage"});
 const outage=w.condition("origin","phone-service").lastEvent,b=run({priorEvent:a.id});
 assert.deepEqual(b.causes,[a.id,outage]);assert.equal(b.evidence.routeDecision.decision.assistanceLost,true);assert.equal(b.evidence.routeDecision.decision.status,"unreachable");assert.equal(w.locate(0n).region,"origin");
 const cp=w.checkpoint();const explanation=explainRouteDecision(w,{actor:0n,eventId:b.id,navigation,topologyVersion:"known-v1"});assert.equal(explanation.classification,"verified-route-model-replay");assert.equal(explanation.decision.guidance.assistance[0].dependencyEvidence[0].sourceEvent,outage);
 assert.throws(()=>readGuidanceDependencies(w,{expectedRevision:w.revision+1,bindings}),/Stale/);
 assert.throws(()=>run({guidance:{...guidance,dependencies:[{id:"network",available:true,at:w.time,sourceEvent:999}]}}),/source/);
 assert.deepEqual(w.checkpoint(),cp);
});
