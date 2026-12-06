import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {NavigationLOD} from "./navigation-lod.mjs";
import {CompressedJourneys,inspectJourney} from "./compressed-journeys.mjs";
const graph={version:1,id:"network",scopes:[{id:"root",parent:null,kind:"region"}],nodes:["a","b","c"].map(id=>({id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["bc","b","c"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:5n,capacity:1000000000000n,modes:["walk"],requires:[]}))};
const N=1000000000000n,lanes=[{lane:"lane1",from:"a",to:"c",origin:"origin",destination:"destination"},{lane:"lane2",from:"a",to:"b",origin:"origin",destination:"middle"}];
const setup=(world)=>{if(!world){world=new MacroWorld({id:"compressed",count:2n*N,initialState:"susceptible"});world.partition("world",[{id:"origin",count:2n*N},{id:"middle",count:0n},{id:"destination",count:0n},{id:"lane1",kind:"transit",count:0n},{id:"lane2",kind:"transit",count:0n}])}const lod=new NavigationLOD({coarse:graph,summaries:[]}),j=new CompressedJourneys({world,lod,lanes});return {w:world,j}};
const dispatch=({w,j},lane,start,end,extra={})=>j.dispatch({expectedRevision:w.revision,lane,template:"human",state:"susceptible",members:[{start,end}],mode:"walk",...extra});
const arrive=({w,j},lane)=>j.arrive({expectedRevision:w.revision,lane});
const sync=j=>{while(!j.sync({budget:1}).complete){}};
test("trillion-scale departure and arrival use one identity range, with no fine graph",()=>{
 const a=setup(),{w,j}=a,d=dispatch(a,"lane1",0n,N);
 assert.equal(d.status,"departed");assert.equal(d.count,N);assert.equal(w.locate(N-1n).region,"lane1");assert.equal(w.summary("lane1").segments,1);assert.equal(w.eventCount,1);
 assert.equal(j.nextDue().at,10n);assert.equal(arrive(a,"lane1").status,"not-due");
 const i=inspectJourney(w,{departure:d.eventId,actor:N-1n});assert.equal(i.earliestArrival,10n);assert.equal(i.plannedRoute.segments.length,2);assert.throws(()=>inspectJourney(w,{departure:d.eventId,actor:N}),/not in/);
 w.advanceLifecycle(10n);assert.equal(arrive(a,"lane1").status,"arrived");assert.equal(w.locate(N-1n).region,"destination");assert.equal(w.eventCount,2);assert.equal(w.total,2n*N);assert.equal(j.nextDue(),null);
});
test("shared edge admission across lanes preserves population and releases on arrival",()=>{
 const a=setup(),{w}=a;dispatch(a,"lane1",0n,N);
 const before=w.checkpoint(),b=dispatch(a,"lane2",N,N+1n);assert.equal(b.status,"capacity-unavailable");assert.equal(b.blocked[0].edge,"ab");assert.deepEqual(w.checkpoint(),before);
 w.advanceLifecycle(10n);arrive(a,"lane1");assert.equal(dispatch(a,"lane2",N,N+1n).status,"departed");
});
test("restored projection uses bounded actual event replay and produces identical arrival",()=>{
 const a=setup();dispatch(a,"lane1",0n,10n);const b=setup(MacroWorld.fromCheckpoint(a.w.checkpoint()));
 assert.throws(()=>b.j.active("lane1"),/synchronization/);assert.equal(b.j.sync({budget:0}).complete,false);sync(b.j);assert.deepEqual(b.j.active("lane1"),a.j.active("lane1"));
 for(const x of [a,b]){x.w.advanceLifecycle(10n);arrive(x,"lane1")}assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());
});
test("state changes in transit persist; arrivals group by current state",()=>{
 const a=setup(),{w,j}=a;dispatch(a,"lane1",0n,10n);
 w.transitionRanges({expectedRevision:w.revision,template:"human",from:"susceptible",to:"incubating",ranges:[{start:2n,end:5n}],reason:"In-transit exposure"});
 assert.throws(()=>arrive(a,"lane1"),/synchronization/);sync(j);w.advanceLifecycle(10n);const r=arrive(a,"lane1");assert.equal(r.events.length,2);assert.equal(r.count,10n);assert.equal(w.locate(3n).state,"incubating");assert.equal(w.locate(3n).region,"destination");assert.equal(w.locate(8n).state,"susceptible");
});
test("stale, overlapping and closed routes fail before transfer; foreign lane transfers fail closed",()=>{
 const a=setup(),{w,j}=a,cp=w.checkpoint();assert.throws(()=>dispatch(a,"lane1",0n,1n,{expectedRevision:w.revision+1}),/Stale/);
 assert.equal(dispatch(a,"lane1",0n,1n,{snapshot:{revision:1,changes:[{edge:"ab",open:false}]}}).status,"unreachable");assert.deepEqual(w.checkpoint(),cp);
 assert.throws(()=>j.dispatch({expectedRevision:w.revision,lane:"lane1",template:"human",state:"susceptible",members:[{start:0n,end:2n},{start:1n,end:3n}],mode:"walk"}),/ranges/);assert.deepEqual(w.checkpoint(),cp);
 w.transferRanges({expectedRevision:w.revision,from:"origin",to:"lane1",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Foreign transfer"});assert.throws(()=>sync(j),/External transfer/);
});

test("indexed corridor capacity survives replay and conservative lower capacity persists until release",()=>{
 const a=setup(),{w,j}=a;
 dispatch(a,"lane1",0n,10n,{snapshot:{revision:1,changes:[{edge:"ab",open:true,capacity:15n}]}});
 assert.deepEqual(j.reservation({graph:"network",edge:"ab"}),{used:10n,capacity:15n});
 assert.equal(dispatch(a,"lane2",N,N+6n).status,"capacity-unavailable");
 const b=dispatch(a,"lane2",N,N+5n);assert.equal(b.status,"departed");assert.deepEqual(j.reservation({graph:"network",edge:"ab"}),{used:15n,capacity:15n});
 const restored=setup(MacroWorld.fromCheckpoint(w.checkpoint()));sync(restored.j);assert.deepEqual(restored.j.reservation({graph:"network",edge:"ab"}),j.reservation({graph:"network",edge:"ab"}));
 w.advanceLifecycle(5n);const done=arrive(a,"lane2");assert.deepEqual(j.reservation({graph:"network",edge:"ab"}),{used:10n,capacity:15n});
 const read=inspectJourney(w,{departure:b.eventId,actor:N,arrival:done.events[0]});assert.equal(read.classification,"committed-coarse-journey");assert.equal(read.arrival.destination,"middle");assert.equal(read.arrival.at,5n);
 assert.throws(()=>inspectJourney(w,{departure:b.eventId,actor:N,arrival:1}),/arrival inspection/);
 w.advanceLifecycle(10n);arrive(a,"lane1");assert.equal(j.reservation({graph:"network",edge:"ab"}),null);
});
