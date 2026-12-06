import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {NavigationDiscovery,mergeDiscoveredKnowledge} from "./navigation-discovery.mjs";
import {GuidedNavigation} from "./navigation-knowledge.mjs";
import {PerceivedNavigation} from "./perceived-navigation.mjs";
const U=1000000n,nodes=["a","b","c","d"].map(id=>({id,region:id}));
const graph={version:1,id:"global",scopes:[{id:"root",parent:null,kind:"region"}],nodes:nodes.map(n=>({id:n.id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["bc","b","c"],["ac","a","c"],["ad","a","d"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:3n,capacity:10n,modes:["walk"],requires:[]}))};
const candidate=(edge,extra={})=>({edge,visible:true,pathKind:"improvised",effort:0n,risk:0n,confidence:U,condition:null,engineering:null,...extra});
const candidates=[candidate("ab"),candidate("bc"),candidate("ac",{condition:{region:"a",id:"shortcut"},engineering:{activityId:"work.clear-shortcut"}}),candidate("ad",{visible:false})];
function fixture(world){
 if(!world){world=new MacroWorld({id:"discovery",count:2n,initialState:"susceptible"});world.partition("world",nodes.map(n=>({id:n.id,count:n.id==="a"?2n:0n})));world.defineCondition({region:"a",id:"shortcut",value:false})}
 const discovery=new NavigationDiscovery({world,globalGraph:graph,topologyVersion:"v1",nodes,candidates});return {w:world,d:discovery};
}
const observe=({w,d},edge,node="a",actor=0n)=>d.observe({actor,node,edge,mode:"walk",expectedRevision:w.revision});
const read=({d},actor=0n)=>d.knowledge(actor,{mode:"walk"});
const sync=d=>{while(!d.sync({budget:1}).complete){}};
const choose=(f,from="a")=>new GuidedNavigation({navigation:new PerceivedNavigation({knownGraph:graph})}).choose({actor:0n,at:f.w.time,revision:f.w.revision,from,to:"c",mode:"walk",guidance:{seed:"s",world:f.w.id,attempt:"trip",known:read(f),sources:[],dependencies:[],abilities:{orientation:U,comprehension:U,localization:U,attention:U}}});
test("bounded local discovery never reveals distant or invisible edges and records sparse actor differences",()=>{
 const f=fixture(),{w,d}=f,q={actor:0n,node:"a",expectedRevision:w.revision};
 const p=d.local({...q,limit:1});assert.deepEqual(p.candidates.map(x=>x.edge),["ab"]);assert.equal(p.nextOffset,1);
 assert.deepEqual(d.local({...q,offset:1,limit:2}).candidates.map(x=>x.edge),["ac"]);
 assert.throws(()=>observe(f,"bc"),/locally/);assert.throws(()=>observe(f,"ad"),/locally/);assert.throws(()=>observe(f,"bc","b"),/actual local/);
 const a=observe(f,"ab");assert.equal(read(f)[0].observation.sourceEvent,a.id);assert.deepEqual(read(f,1n),[]);assert.equal(choose(f).status,"unreachable");
 w.transferRanges({expectedRevision:w.revision,from:"a",to:"b",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Exploration movement"});sync(d);observe(f,"bc","b");
 assert.equal(choose(f,"b").status,"found");assert.equal(read(f).length,2);
});
test("engineering is a global condition delta and does not automatically grant knowledge to anyone",()=>{
 const f=fixture(),{w,d}=f,a=observe(f,"ac");assert.equal(read(f)[0].observation.available,false);assert.equal(d.physicalSnapshot({expectedRevision:w.revision}).changes[0].open,false);
 assert.throws(()=>d.engineer({actor:0n,node:"a",edge:"ac",workEvent:a.id,expectedRevision:w.revision}),/completed work/);
 const work=w.recordParticipation({expectedRevision:w.revision,region:"a",activityId:"work.clear-shortcut",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Completed configured clearance work",causes:[a.id]});sync(d);
 const built=d.engineer({actor:0n,node:"a",edge:"ac",workEvent:work.id,expectedRevision:w.revision});assert.equal(w.condition("a","shortcut").value,true);assert.deepEqual(d.physicalSnapshot({expectedRevision:w.revision}).changes,[{edge:"ac",open:true,sourceEvent:built.id}]);assert.deepEqual(built.causes,[a.id,work.id]);assert.equal(read(f)[0].observation.available,false);assert.deepEqual(read(f,1n),[]);
 const seen=observe(f,"ac");assert.ok(seen.causes.includes(built.id));assert.equal(read(f)[0].observation.available,true);assert.equal(choose(f).status,"found");
});
test("checkpoint replay preserves discovery history and newer evidence supersedes baseline without copying graph",()=>{
 const f=fixture();observe(f,"ab");f.w.advanceLifecycle(1n);observe(f,"ab");const copy=fixture(MacroWorld.fromCheckpoint(f.w.checkpoint()));assert.throws(()=>read(copy),/synchronization/);sync(copy.d);assert.deepEqual(read(copy),read(f));const newer=read(f)[0],old={...newer,observation:{...newer.observation,observedAt:0n,sourceEvent:null,available:false}};
 assert.deepEqual(mergeDiscoveredKnowledge([old],[newer]),[newer]);assert.deepEqual(f.w.checkpoint(),copy.w.checkpoint());
});
