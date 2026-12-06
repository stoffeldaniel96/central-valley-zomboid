import test from "node:test";
import assert from "node:assert/strict";
import {PerceivedNavigation,referenceRoutePreference} from "./perceived-navigation.mjs";
const g={version:1,id:"known",scopes:[{id:"root",parent:null,kind:"region"}],nodes:["a","b","c"].map(id=>({id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["bc","b","c"],["ac","a","c"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:1n,capacity:100n,modes:["walk"],requires:[]}))};
const observation=(edge,expectedTicks,pathKind="established",extra={})=>({edge,expectedTicks,pathKind,available:true,effort:0n,risk:0n,observedAt:0n,sourceEvent:null,...extra});
const base=[observation("ab",3n),observation("bc",3n),observation("ac",3n,"improvised")];
const q={actor:1n,at:0n,revision:0,from:"a",to:"c",mode:"walk",observations:base};
test("constructed or established routes are preferred only insofar as perceived resistance warrants it",()=>{
 const n=new PerceivedNavigation({knownGraph:g}),a=n.choose(q);
 assert.deepEqual(a.nodes,["a","b","c"]);assert.equal(a.perceivedCost,6n);assert.equal(a.expectedTravelTicks,6n);
 const b=n.choose({...q,observations:[...base.slice(0,2),observation("ac",1n,"constructed")]});assert.deepEqual(b.nodes,["a","c"]);assert.equal(b.perceivedCost,2n);
 const c=new PerceivedNavigation({knownGraph:g,preference:{...referenceRoutePreference(),pathPenalty:{established:0n,constructed:0n,improvised:0n}}}).choose(q);assert.deepEqual(c.nodes,["a","c"]);
});
test("replanning attributes change to observed closures with place, time and evidence",()=>{
 const n=new PerceivedNavigation({knownGraph:g}),prior=n.choose(q),b=n.choose({...q,at:2n,revision:1,prior,observations:[observation("ab",3n,"established",{available:false,observedAt:2n,sourceEvent:7}),...base.slice(1)]});
 assert.equal(b.reason,"prior-route-perceived-blocked");assert.equal(b.changed,true);assert.equal(b.at,2n);assert.equal(b.from,"a");assert.deepEqual(b.sourceEvents,[7]);assert.deepEqual(b.previous.blocked,[{edge:"ab",reason:"perceived-unavailable-or-restricted",sourceEvent:7}]);
 assert.deepEqual(b.nodes,["a","c"]);assert.equal(b.expectedTravelTicks,3n);assert.equal(b.perceivedCost,8n);
});
test("cost changes explain rerouting independently of physical feasibility",()=>{
 const n=new PerceivedNavigation({knownGraph:g}),prior=n.choose(q),b=n.choose({...q,at:5n,revision:2,prior,observations:[observation("ab",3n,"established",{risk:1000000n,observedAt:5n,sourceEvent:9}),...base.slice(1)]});
 assert.equal(b.reason,"lower-perceived-resistance");assert.equal(b.previous.cost,26n);assert.equal(b.previous.changes[0].current.risk,20n);assert.deepEqual(b.sourceEvents,[9]);
 const c=n.choose({...q,at:5n,revision:2,prior,from:"b"});assert.equal(c.reason,"retained-route");assert.equal(c.changed,false);
});
test("unknown edges, future observations, and incomplete search do not manufacture route knowledge",()=>{
 const n=new PerceivedNavigation({knownGraph:g});
 assert.equal(n.choose({...q,observations:[]}).status,"unreachable");
 assert.equal(n.choose({...q,workBudget:0}).reason,"search-incomplete");
 assert.throws(()=>n.choose({...q,observations:[observation("ab",1n,"established",{observedAt:1n})]}),/perceived edge/);
 assert.throws(()=>n.choose({...q,prior:{...n.choose(q),actor:2n}}),/prior/);
});
