import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {PerceivedNavigation,referenceRoutePreference} from "./perceived-navigation.mjs";
import {commitRouteDecision,explainRouteDecision} from "./route-decision-history.mjs";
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
