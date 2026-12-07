import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installScheduledTraversal} from "./scheduled-traversal.mjs";
import {createTraversalAgency} from "./traversal-agency.mjs";
import {installEncounterExchange} from "./encounter-exchange.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {routeAdviceProvider} from "./route-advice.mjs";
const U=1000000n,nodes=["a","b","c"].map(id=>({id,region:id}));
const edges=[["ab","a","b"],["bc","b","c"]].map(([id,from,to])=>({id,from,to,lane:"lane."+id,condition:null,geometry:null,coarse:{ticks:3n,capacity:10n,flow:{numerator:2n,denominator:1n},modes:["walk"]}}));
const graph={version:1,id:"global",scopes:[{id:"root",parent:null,kind:"region"}],nodes:nodes.map(n=>({id:n.id,scope:"root",kind:"point"})),edges:edges.map(e=>({id:e.id,from:e.from,to:e.to,kind:"link",ticks:3n,capacity:10n,modes:["walk"],requires:[]}))};
const obs=edge=>({edge,available:true,expectedTicks:3n,effort:0n,risk:0n,pathKind:"established",observedAt:0n,sourceEvent:null});
function fixture({world,seed=true,orientation=U,help=U}={}){
 if(!world){world=new MacroWorld({id:"recovery",count:2n,initialState:"susceptible"});world.partition("world",[...nodes.map(n=>({id:n.id,count:n.id==="c"?0n:1n})),...edges.map(e=>({id:e.lane,kind:"transit",count:0n}))]);world.defineCondition({region:"a",id:"network",value:true})}
 const agency=createTraversalAgency({topologyVersion:"v1",knownGraph:graph,actors:[{actor:0n,adviceMaxAgeTicks:100n,bindings:[{id:"network",region:"a",condition:"network"}],guidance:{seed:"s",known:[{actor:0n,confidence:U,observation:obs("ab")}],sources:[{id:"phone",actor:0n,kind:"device",accessible:true,accessEvent:null,requires:["network"],instructions:[{observation:obs("bc"),clarity:U,requirements:{}}]}],abilities:{orientation,comprehension:U,localization:U,attention:U}}}],discovery:{nodes,candidates:[{edge:"bc",visible:true,pathKind:"established",effort:0n,risk:0n,confidence:U,condition:null,engineering:null}]}});
 const d=agency.discovery(world);while(!d.sync({budget:10}).complete){}if(seed)d.observe({actor:1n,node:"b",edge:"bc",mode:"walk",expectedRevision:world.revision});
 const s=new ActivationScheduler({world}),r=installScheduledTraversal(s,{nodes,edges,jobs:[{id:"trip",origin:"a",destination:"c",template:"human",members:[{start:0n,end:1n}],traveler:{mode:"walk"},firstAt:1n,routes:[["ab","bc"]],guided:true}],seed,retryTicks:2n,agency});
 const exchange=installEncounterExchange(s,{actors:[{actor:0n,aware:true,requests:["ask-route"],pressures:{navigation:U}},{actor:1n,aware:true,requests:[],pressures:{help}}],templates:[{id:"ask-route",provider:"reference.route-advice",need:"navigation",responseNeed:"help",expectedRelief:U,responseRelief:U,payload:{destination:"c",mode:"walk"}}],providers:[routeAdviceProvider({discovery:d,topologyVersion:"v1",requirements:{orientation:U},traversal:r})]});
 installSpatialEncounters(s,{sites:[{id:"b",region:"b",every:2n,minimumOverlap:2n,ratePerTick:U,maxPairs:1n}],agency:exchange,seed});
 return {w:world,s,r,agency};
}
function strand(f){f.s.advance(1n);f.w.setCondition({region:"a",id:"network",value:false,reason:"GPS service outage"});f.s.advance(4n);assert.equal(f.w.locate(0n).region,"b")}
test("GPS outage leads to actual request, sourced advice, assisted decision and arrival",()=>{
 const f=fixture();strand(f);f.s.advance(6n);
 const report=f.w.events(0,100).find(e=>e.interactionId==="reference.route-advice.v1");assert.ok(report);
 const request=f.w.events(report.evidence.routeAdvice.requestEvent-1,1)[0];assert.ok(request.causes.some(i=>f.w.events(i-1,1)[0].evidence?.traversal?.reason==="no-usable-route-knowledge"));
 f.s.advance(8n);assert.equal(f.w.locate(0n).region,"lane.bc");const d=f.w.events(f.r.state("trip").decisionEvent-1,1)[0];assert.equal(d.evidence.routeDecision.decision.knowledgeStatus,"assisted-route");assert.ok(d.causes.includes(report.id));
 f.s.advance(11n);assert.equal(f.w.locate(0n).region,"c");assert.equal(f.w.total,2n);
});
test("untranslated advice or unwilling responder leaves traveler at real junction",()=>{
 for(const opts of [{orientation:0n},{help:0n}]){const f=fixture(opts);strand(f);f.s.advance(10n);assert.equal(f.w.locate(0n).region,"b")}
});
test("received advice survives checkpoint and deterministically resumes movement",()=>{
 const a=fixture();strand(a);a.s.advance(6n);const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(12n);while(!b.s.advance(12n,{budget:1}).complete){}assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
});
test("working phone does not create a stranded-traveler request",()=>{
 const f=fixture();f.s.advance(12n);assert.equal(f.w.locate(0n).region,"c");assert.ok(!f.w.events(0,100).some(e=>e.evidence?.exchange?.selected==="ask-route"));
});
