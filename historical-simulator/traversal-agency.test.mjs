import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installScheduledTraversal} from "./scheduled-traversal.mjs";
import {createTraversalAgency} from "./traversal-agency.mjs";
import {explainRouteDecision} from "./route-decision-history.mjs";
const U=1000000n,nodes=["a","b","c","d"].map(id=>({id,region:id}));
const e=(id,from,to,condition=null)=>({id,from,to,lane:"lane."+id,condition,geometry:null,coarse:{ticks:3n,capacity:10n,flow:{numerator:2n,denominator:1n},modes:["walk"]}});
const edges=[e("ab","a","b"),e("bc","b","c",{region:"b",id:"road"}),e("bd","b","d",{region:"b",id:"detour"}),e("dc","d","c"),e("ac","a","c")];
const graph={version:1,id:"known",scopes:[{id:"root",parent:null,kind:"region"}],nodes:nodes.map(n=>({id:n.id,scope:"root",kind:"point"})),edges:edges.map(x=>({id:x.id,from:x.from,to:x.to,kind:"link",ticks:1n,capacity:10n,modes:["walk"],requires:[]}))};
const obs=(edge,expectedTicks=3n)=>({edge,available:true,expectedTicks,effort:0n,risk:0n,pathKind:"established",observedAt:0n,sourceEvent:null});
const known=edge=>({actor:0n,confidence:U,observation:obs(edge)});
const inst=edge=>({observation:obs(edge),clarity:U,requirements:{}});
function fixture({world,seed=true,alternative=false,abandonAfterWaits=null,independent=false,discover=false,explore=false}={}){
 if(!world){world=new MacroWorld({id:"guided",count:2n,initialState:"susceptible"});world.partition("world",[...nodes.map(n=>({id:n.id,count:n.id==="a"?2n:0n})),...edges.map(x=>({id:x.lane,kind:"transit",count:0n}))]);world.defineCondition({region:"b",id:"road",value:true});world.defineCondition({region:"b",id:"detour",value:true});world.defineCondition({region:"a",id:"network",value:true})}
 const actors=[{actor:0n,explore,bindings:[{id:"network",region:"a",condition:"network"}],guidance:{seed:"s",known:[known("ab"),...(independent?[known("bc")]:[]),...(alternative?[known("bd"),known("dc")]:[])],sources:[{id:"phone",actor:0n,kind:"device",accessible:true,accessEvent:null,requires:["network"],instructions:[inst("bc")]}],abilities:{orientation:U,comprehension:U,localization:U,attention:U}}}];
 const agency=createTraversalAgency({topologyVersion:"v1",knownGraph:graph,actors,abandonAfterWaits,...(discover?{discovery:{nodes,candidates:[{edge:"bd",visible:true,pathKind:"improvised",effort:0n,risk:0n,confidence:U,condition:{region:"b",id:"detour"},engineering:null},{edge:"dc",visible:true,pathKind:"improvised",effort:0n,risk:0n,confidence:U,condition:null,engineering:null}]}}:{})}),scheduler=new ActivationScheduler({world});
 const jobs=[{id:"trip",origin:"a",destination:"c",template:"human",members:[{start:0n,end:1n}],traveler:{mode:"walk"},firstAt:1n,routes:[["ab","bc"]],guided:true}];
 const runtime=installScheduledTraversal(scheduler,{nodes,edges,jobs,seed,retryTicks:2n,agency});
 return {w:world,s:scheduler,r:runtime,agency};
}
test("GPS failure at actual junction prevents omniscient routing; restoration permits continuation",()=>{
 const {w,s,r}=fixture();s.advance(1n);assert.equal(w.locate(0n).region,"lane.ab");
 w.setCondition({region:"a",id:"network",value:false,reason:"Service outage"});const outage=w.eventCount;
 s.advance(4n);assert.equal(w.locate(0n).region,"b");const st=r.state("trip"),d=w.events(st.decisionEvent-1,1)[0];
 assert.equal(d.evidence.routeDecision.decision.assistanceLost,true);assert.equal(d.evidence.routeDecision.decision.status,"unreachable");assert.ok(d.causes.includes(outage));
 w.setCondition({region:"a",id:"network",value:true,reason:"Service restored"});
 s.advance(6n);assert.equal(w.locate(0n).region,"lane.bc");s.advance(9n);assert.equal(w.locate(0n).region,"c");
});
test("failed physical attempt is local evidence; guided replan selects known detour outside static itinerary",()=>{
 const {w,s,r,agency}=fixture({alternative:true,independent:true});s.advance(1n);
 w.setCondition({region:"b",id:"road",value:false,reason:"Road closed"});s.advance(4n);
 assert.equal(w.locate(0n).region,"b");const failed=r.state("trip").feedback[0];assert.equal(failed.edge,"bc");
 s.advance(6n);assert.equal(w.locate(0n).region,"lane.bd");const decision=r.state("trip").decisionEvent,read=explainRouteDecision(w,{actor:0n,eventId:decision,navigation:agency.navigation,topologyVersion:"v1"});
 assert.equal(read.classification,"verified-route-model-replay");assert.equal(read.decision.reason,"prior-route-perceived-blocked");assert.ok(read.decision.sourceEvents.includes(failed.eventId));
 s.advance(12n);assert.equal(w.locate(0n).region,"c");
});
test("unsatisfied guidance can explicitly abandon without transfer",()=>{
 const {w,s,r}=fixture({abandonAfterWaits:2});w.setCondition({region:"a",id:"network",value:false,reason:"Service outage"});s.advance(20n);
 assert.equal(r.state("trip").phase,"abandoned");assert.equal(w.locate(0n).region,"a");assert.equal(w.events(w.eventCount-1,1)[0].evidence.traversal.reason,"objective-abandoned");
});
test("dynamic guided edge outside static itinerary survives checkpoint and budgeted continuation",()=>{
 const a=fixture({alternative:true,independent:true});a.s.advance(1n);a.w.setCondition({region:"b",id:"road",value:false,reason:"Road closed"});a.s.advance(6n);
 const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false,alternative:true,independent:true});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(15n);while(!b.s.advance(15n,{budget:1}).complete){}assert.deepEqual(b.w.checkpoint(),a.w.checkpoint());assert.deepEqual(b.s.checkpoint(),a.s.checkpoint());
});

test("multiple failed local transitions remain excluded across retries",()=>{
 const {w,s,r}=fixture({alternative:true,independent:true,abandonAfterWaits:4});
 s.advance(1n);w.setCondition({region:"b",id:"road",value:false,reason:"Road closed"});w.setCondition({region:"b",id:"detour",value:false,reason:"Detour closed"});
 s.advance(6n);assert.deepEqual(r.state("trip").feedback.map(f=>f.edge),["bc","bd"]);
 s.advance(8n);const state=r.state("trip"),d=w.events(state.decisionEvent-1,1)[0].evidence.routeDecision.decision;
 assert.equal(d.status,"unreachable");assert.equal(w.locate(0n).region,"b");
 assert.deepEqual(state.feedback.map(f=>f.edge),["bc","bd"]);
 s.advance(10n);assert.equal(r.state("trip").phase,"abandoned");
});

test("explicit local discovery feeds subsequent guided route decisions without exposing distant connections",()=>{
 const {w,s,r,agency}=fixture({discover:true,independent:true});s.advance(1n);
 w.setCondition({region:"b",id:"road",value:false,reason:"Road closed"});s.advance(4n);
 const d=agency.discovery(w);while(!agency.prepareDiscovery(w,{budget:2}).complete){}
 assert.throws(()=>d.observe({actor:0n,node:"b",edge:"dc",mode:"walk",expectedRevision:w.revision}),/locally/);
 const found=d.observe({actor:0n,node:"b",edge:"bd",mode:"walk",expectedRevision:w.revision});
 // One local connection is not enough to discover a complete route to c.
 s.advance(6n);assert.equal(w.locate(0n).region,"b");assert.equal(r.state("trip").phase,"node");
 const decision=w.events(r.state("trip").decisionEvent-1,1)[0];assert.ok(decision.causes.includes(found.id));assert.equal(decision.evidence.routeDecision.decision.status,"unreachable");
});

test("opt-in exploration can traverse a discovered waypoint, then discover onward route",()=>{
 const {w,s,r,agency}=fixture({discover:true,explore:true,independent:true});s.advance(1n);
 w.setCondition({region:"b",id:"road",value:false,reason:"Road closed"});s.advance(4n);
 const d=agency.discovery(w);while(!agency.prepareDiscovery(w,{budget:2}).complete){}
 d.observe({actor:0n,node:"b",edge:"bd",mode:"walk",expectedRevision:w.revision});
 s.advance(6n);assert.equal(w.locate(0n).region,"lane.bd");
 const e=w.events(r.state("trip").decisionEvent-1,1)[0];assert.equal(e.evidence.routeDecision.purpose,"exploration");assert.equal(e.evidence.routeDecision.decision.to,"d");
 s.advance(9n);assert.equal(w.locate(0n).region,"d");
 while(!agency.prepareDiscovery(w,{budget:2}).complete){}d.observe({actor:0n,node:"d",edge:"dc",mode:"walk",expectedRevision:w.revision});
 s.advance(11n);assert.equal(w.locate(0n).region,"lane.dc");s.advance(14n);assert.equal(w.locate(0n).region,"c");
});
