import test from "node:test";
import assert from "node:assert/strict";
import {NavigationLOD} from "./navigation-lod.mjs";
const graph=(id,nodes,edges)=>({version:1,id,scopes:[{id:"root",parent:null,kind:"region"}],nodes:nodes.map(id=>({id,scope:"root",kind:"point"})),edges:edges.map(([id,from,to,ticks,capacity=100n])=>({id,from,to,kind:"link",ticks,capacity,modes:["walk"],requires:[]}))});
const coarse=graph("macro",["a","b","c","d"],[["ab","a","b",10n],["bc","b","c",20n],["cd","c","d",5n]]);
const summaries=[{edge:"ab",chunk:"west",version:"v1",from:"entry",to:"exit"},{edge:"bc",chunk:"east",version:"v1",from:"entry",to:"exit"}];
const detail=graph("chunk",["entry","mid","exit"],[["one","entry","mid",3n],["two","mid","exit",4n]]);
const query={from:"a",to:"d",mode:"walk",requiredCapacity:10n};
const fixture=()=>new NavigationLOD({coarse,summaries});
const load=({chunk,version})=>({chunk,version,graph:detail,snapshot:{revision:0,changes:[]}});
test("background routing never loads fine graphs; only focused chunks are expanded",()=>{
 const lod=fixture(),p=lod.plan(query);assert.equal(p.ticks,35n);assert.deepEqual(p.segments.map(x=>[x.start,x.end]),[[0n,10n],[10n,30n],[30n,35n]]);
 let calls=[];const loader=x=>{calls.push(x);return load(x)};
 const a=lod.refine(p,{loadChunk:loader});assert.equal(calls.length,0);assert.equal(a.complete,true);assert.ok(a.segments.every(x=>x.resolution==="coarse"));
 const b=lod.refine(p,{focus:["east"],loadChunk:loader});assert.deepEqual(calls,[{chunk:"east",version:"v1"}]);assert.equal(b.segments[0].witness,null);assert.equal(b.segments[1].witness.ticks,7n);assert.equal(b.segments[1].witness.unallocatedTicks,13n);assert.equal(b.ticks,35n);assert.deepEqual(b.segments.map(x=>[x.start,x.end]),p.segments.map(x=>[x.start,x.end]));
});
test("historical version is pinned; refinement order does not change the coarse route",()=>{
 const lod=fixture(),p=lod.plan({...query,chunkVersions:[{chunk:"east",version:"v2"}]});
 const a=lod.refine(p,{focus:["east","west"],loadChunk:load}),b=lod.refine(p,{focus:["west","east"],loadChunk:load});assert.deepEqual(a,b);assert.equal(a.segments[1].detail.version,"v2");
 assert.throws(()=>lod.refine(p,{focus:["east"],loadChunk:x=>({...load(x),version:"v3"})}),/version mismatch/);
 assert.equal(lod.plan(query).segments[1].detail.version,"v1");
});
test("missing, closed, over-duration and insufficient-capacity detail never rewrite the coarse plan",()=>{
 const lod=fixture(),p=lod.plan(query),before=structuredClone(p);
 for(const [loader,expected] of [[()=>null,"detail-unavailable"],[x=>({...load(x),snapshot:{revision:1,changes:[{edge:"two",open:false}]}}),"incompatible-unreachable"],[x=>({...load(x),snapshot:{revision:1,changes:[{edge:"two",open:true,ticks:30n}]}}),"incompatible-duration"],[x=>({...load(x),snapshot:{revision:1,changes:[{edge:"two",open:true,capacity:1n}]}}),"incompatible-unreachable"]]){
  const r=lod.refine(p,{focus:["west"],loadChunk:loader});assert.equal(r.complete,false);assert.equal(r.segments[0].resolution,expected);assert.equal(r.segments[0].witness,null);assert.equal(r.ticks,35n);assert.deepEqual(p,before);
 }
});
test("chunk and search budgets are explicit and unselected chunks do not count",()=>{
 const lod=fixture(),p=lod.plan(query);
 const a=lod.refine(p,{focus:["west","east"],loadChunk:load,maxChunks:1});assert.equal(a.chunkRequests,1);assert.equal(a.segments[1].resolution,"chunk-budget");assert.equal(a.complete,false);
 const b=lod.refine(p,{focus:["west"],loadChunk:load,workBudget:1});assert.equal(b.work,1);assert.equal(b.segments[0].resolution,"work-budget");assert.equal(b.complete,false);
 const c=lod.refine(p,{focus:["west"],loadChunk:()=>{throw Error("must not load")},workBudget:0});assert.equal(c.chunkRequests,0);
});
test("shared chunks load once per refinement; invalid corridor and broken temporal boundary fail closed",()=>{
 const lod=new NavigationLOD({coarse,summaries:[summaries[0],{...summaries[1],chunk:"west"}]}),p=lod.plan(query);
 assert.equal(lod.refine(p,{focus:["west"],loadChunk:load}).chunkRequests,1);
 const broken=structuredClone(p);broken.segments[1].start=0n;assert.throws(()=>lod.refine(broken,{loadChunk:load}),/segment/);
 assert.throws(()=>fixture().plan({...query,chunkVersions:[{chunk:"missing",version:"v1"}]}),/version/);
 assert.throws(()=>new NavigationLOD({coarse,summaries:[{...summaries[0],edge:"missing"}]}),/summary/);
});
