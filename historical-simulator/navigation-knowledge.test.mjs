import test from "node:test";
import assert from "node:assert/strict";
import {compileGuidance,GuidedNavigation} from "./navigation-knowledge.mjs";
import {PerceivedNavigation} from "./perceived-navigation.mjs";
const U=1000000n,actor=1n;
const graph={version:1,id:"known",scopes:[{id:"root",parent:null,kind:"region"}],nodes:["a","b","c"].map(id=>({id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["bc","b","c"],["ac","a","c"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:1n,capacity:100n,modes:["walk"],requires:[]}))};
const obs=(edge,expectedTicks=2n,sourceEvent=null)=>({edge,available:true,expectedTicks,effort:0n,risk:0n,pathKind:"established",observedAt:0n,sourceEvent});
const instruction=(edge,clarity=U,requirements={})=>({observation:obs(edge),clarity,requirements});
const known=(edge,confidence=U)=>({actor,confidence,observation:obs(edge)});
const device=(requires=["battery","network"],instructions=[instruction("bc")])=>({id:"phone",actor,kind:"device",accessible:true,accessEvent:null,requires,instructions});
const dep=(id,available,sourceEvent=null)=>({id,available,at:0n,sourceEvent});
const guidance={seed:"seed",world:"world",attempt:"trip-1",known:[known("ab")],sources:[device()],dependencies:[dep("battery",true),dep("network",true)],abilities:{orientation:U,comprehension:U,localization:U,attention:U}};
const q={actor,at:0n,revision:0,from:"a",to:"c",mode:"walk",guidance};
const fixture=()=>new GuidedNavigation({navigation:new PerceivedNavigation({knownGraph:graph})});
test("cached topology is not agent knowledge; live guidance disappears without service",()=>{
 const n=fixture(),a=n.choose(q);assert.equal(a.knowledgeStatus,"assisted-route");assert.deepEqual(a.nodes,["a","b","c"]);
 const b=n.choose({...q,at:1n,revision:1,prior:a,guidance:{...guidance,dependencies:[dep("battery",true),dep("network",false,7)]}});
 assert.equal(b.status,"unreachable");assert.equal(b.assistanceLost,true);assert.equal(b.guidance.assistance[0].status,"dependency-unavailable");assert.deepEqual(b.sourceEvents,[7]);assert.deepEqual(b.guidance.observations.map(x=>x.edge),["ab"]);
 assert.equal(n.choose({...q,guidance:{...guidance,sources:[],known:[]}}).status,"unreachable");
});
test("memorized routes survive outage; offline maps have separate dependency contracts",()=>{
 const n=fixture(),outage=[dep("battery",true),dep("network",false)];
 const a=n.choose({...q,guidance:{...guidance,known:[known("ab"),known("bc")],dependencies:outage}});assert.equal(a.knowledgeStatus,"independently-known-route");
 const b=n.choose({...q,guidance:{...guidance,sources:[device(["battery"])],dependencies:outage}});assert.equal(b.knowledgeStatus,"assisted-route");
 assert.equal(b.guidance.memory.length,1);
 const c=n.choose({...q,guidance:{...guidance,sources:[device(["battery"])],dependencies:[]}});assert.equal(c.guidance.assistance[0].status,"dependency-unknown");
});
test("available path source does not guarantee successful instruction translation",()=>{
 const n=fixture(),bad={...guidance,sources:[device(["battery"],[instruction("bc",U,{orientation:U})])],abilities:{...guidance.abilities,orientation:0n}};
 const a=n.choose({...q,guidance:bad});assert.equal(a.guidance.assistance[0].status,"available");assert.equal(a.guidance.assistance[0].instructions[0].status,"translation-failed");assert.equal(a.status,"unreachable");
 assert.deepEqual(n.choose({...q,guidance:bad}),a);
 const good=n.choose({...q,guidance:{...bad,abilities:guidance.abilities}});assert.equal(good.knowledgeStatus,"assisted-route");
 assert.equal(good.guidance.memory.length,1); // no automatic memory promotion
});
test("guidance conflicts retain alternatives; weak recall and foreign sources do not grant knowledge",()=>{
 const m=compileGuidance(),a=m.resolve({...guidance,actor,at:0n,known:[known("ab"),known("bc",0n)],sources:[device([], [instruction("ab"),instruction("bc")])]});
 assert.equal(a.memory[1].status,"insufficient-recall");assert.equal(a.selected[0].provenance.kind,"known");assert.equal(a.selected[0].alternatives[0].provenance.kind,"assisted");
 assert.throws(()=>m.resolve({...guidance,actor:2n,at:0n}),/owner/);
 assert.throws(()=>fixture().choose({...q,observations:[obs("ac")]}),/explicit knowledge/);
});
