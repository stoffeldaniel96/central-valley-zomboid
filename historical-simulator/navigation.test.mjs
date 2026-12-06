import test from "node:test";
import assert from "node:assert/strict";
import {NavigationGraph} from "./navigation.mjs";
const scopes=[{id:"world",parent:null,kind:"region"},{id:"town",parent:"world",kind:"municipality"},{id:"home",parent:"town",kind:"building"},{id:"work",parent:"town",kind:"building"},{id:"other",parent:"world",kind:"municipality"}];
const nodes=[["bed","home"],["home-door","home"],["street","town"],["junction","town"],["work-door","work"],["desk","work"],["regional","world"],["other-gate","other"]].map(([id,scope])=>({id,scope,kind:"point"}));
const edge=(id,from,to,kind,ticks,modes=["walk"],capacity=100n,requires=[])=>({id,from,to,kind,ticks:BigInt(ticks),capacity,modes,requires});
const edges=[edge("bed-exit","bed","home-door","link",2),edge("home-portal","home-door","street","portal",1),edge("direct","street","junction","link",5),edge("shortcut","street","junction","link",1,["walk"],3n,["staff"]),edge("work-portal","junction","work-door","portal",1),edge("desk-entry","work-door","desk","link",2),edge("regional-exit","junction","regional","portal",3,["walk","car"]),edge("other-entry","regional","other-gate","portal",4,["walk","car"]),edge("reverse","junction","street","link",6)];
const raw={version:1,id:"reference.navigation",scopes,nodes,edges};
const q={from:"bed",to:"desk",mode:"walk"};
test("nested portals connect building and municipal networks, route is directional and exact",()=>{
 const g=new NavigationGraph(raw),r=g.plan(q);
 assert.equal(r.status,"found");assert.equal(r.ticks,11n);assert.equal(r.scopeCrossings,2);assert.equal(r.bottleneckCapacity,100n);assert.deepEqual(r.nodes,["bed","home-door","street","junction","work-door","desk"]);
 assert.deepEqual(g.scopePath("desk"),["world","town","work"]);assert.equal(g.plan({...q,from:"desk",to:"bed"}).status,"unreachable");
 const cross=g.plan({...q,to:"other-gate"});assert.equal(cross.ticks,15n);assert.equal(cross.scopeCrossings,3);
 assert.equal(r.classification,"hypothetical-route-plan");
});
test("mode, access, cohort capacity and current closure select different paths",()=>{
 const g=new NavigationGraph(raw);
 assert.equal(g.plan({...q,access:["staff"]}).ticks,7n);
 assert.equal(g.plan({...q,access:["staff"],requiredCapacity:4n}).ticks,11n);
 assert.equal(g.plan({...q,mode:"car"}).status,"unreachable");
 const changed=g.plan({...q,access:["staff"],snapshot:{revision:7,changes:[{edge:"direct",open:false,sourceEvent:11},{edge:"shortcut",open:true,ticks:4n,capacity:2n,sourceEvent:12}]}});
 assert.equal(changed.ticks,10n);assert.equal(changed.revision,7);assert.deepEqual(changed.sourceEvents,[12]);assert.equal(changed.bottleneckCapacity,2n);
 assert.equal(g.plan({...q,snapshot:{revision:8,changes:[{edge:"direct",open:false}]}}).status,"unreachable");
 assert.equal(g.plan(q).ticks,11n);
});
test("bounded work returns incomplete not false unreachability or a partial route",()=>{
 const g=new NavigationGraph(raw);
 for(const budget of [0,1,3,6]){const x=g.plan({...q,workBudget:budget});assert.equal(x.status,"work-budget");assert.ok(x.work<=budget);assert.equal(x.legs,undefined)}
 assert.equal(g.plan({...q,workBudget:100}).status,"found");
 assert.deepEqual(g.plan({from:"desk",to:"desk",mode:"walk"}).nodes,["desk"]);
});
test("stable ties, canonical topology and defensive copies independent of input order",()=>{
 const extra=edge("aaa","street","junction","link",5),a=new NavigationGraph({...raw,edges:[...edges,extra]}),b=new NavigationGraph({...raw,scopes:[...scopes].reverse(),nodes:[...nodes].reverse(),edges:[extra,...edges].reverse()});
 assert.deepEqual(a.definition(),b.definition());assert.deepEqual(a.plan(q),b.plan(q));assert.equal(a.plan(q).legs[2].edge,"aaa");
 const copy=a.definition();copy.edges[0].ticks=99n;assert.deepEqual(a.definition(),b.definition());
});
test("invalid scope topology, cross-level shortcut and snapshot fail closed",()=>{
 assert.throws(()=>new NavigationGraph({...raw,scopes:[...scopes,{id:"orphan",parent:"missing",kind:"region"}]}),/parent/);
 assert.throws(()=>new NavigationGraph({...raw,scopes:scopes.map(s=>s.id==="town"?{...s,parent:"home"}:s)}),/hierarchy/);
 assert.throws(()=>new NavigationGraph({...raw,edges:[...edges,edge("teleport","bed","desk","link",1)]}),/hierarchy/);
 assert.throws(()=>new NavigationGraph({...raw,edges:[...edges,edge("skip","bed","regional","portal",1)]}),/hierarchy/);
 const g=new NavigationGraph(raw);assert.throws(()=>g.plan({...q,snapshot:{revision:1,changes:[{edge:"direct",open:true,ticks:0n}]}}),/change/);
 assert.throws(()=>g.plan({...q,requiredCapacity:0n}),/query/);
});
test("exact costs and capacity retain precision beyond safe Number",()=>{
 const g=new NavigationGraph({...raw,edges:edges.map(e=>e.id==="direct"?{...e,ticks:2n**70n,capacity:2n**70n}:e)});
 assert.equal(g.plan(q).ticks,2n**70n+6n);
});
