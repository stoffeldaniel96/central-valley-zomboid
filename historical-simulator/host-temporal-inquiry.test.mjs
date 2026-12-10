import test from "node:test";
import assert from "node:assert/strict";
import { HostTemporalInquiry } from "./host-temporal-inquiry.mjs";
import { HistoricalArchive } from "./history.mjs";
import { encodeCheckpoint } from "./checkpoint-codec.mjs";

function fixture(){
  const ordinal=9007199254740993n;
  const events=[
    {id:1,at:1n,kind:"activity",activityId:"work",region:"farm",reason:"work",ranges:[{start:ordinal,end:ordinal+3n}],causes:[]},
    {id:2,at:2n,kind:"transfer",from:"farm",to:"town",reason:"travel",ranges:[{start:ordinal,end:ordinal+1n}],causes:[1]},
    {id:3,at:2n,kind:"activity",activityId:"shop",region:"town",reason:"shop",ranges:[{start:ordinal,end:ordinal+1n}],causes:[1,2]},
    {id:4,at:3n,kind:"condition",condition:"grid",region:"town",reason:"outage",before:true,after:false,causes:[]}
  ];
  let settled=true,reads=0;
  const world={id:"world",get eventCount(){return events.length},get revision(){return events.length},get time(){return events.at(-1).at},
    events:(after,limit)=>{reads++;return events.slice(after,after+limit)}};
  const archive=new HistoricalArchive({world,branch:"live",isReady:()=>settled,isOptionalReady:()=>settled});
  const run={status:()=>({scenario:"test",providerVersion:"1"}),queryHistoryCommitted:(...args)=>archive.queryCommitted(...args)};
  const service=new HostTemporalInquiry({run,status:()=>({world:"world",branch:"live",settled,time:world.time,eventCount:world.eventCount})});
  const basis=service.basis(),q=(mode,extra={})=>({version:1,id:"request",basis,mode,...extra});
  return {ordinal,events,archive,service,q,reads:()=>reads,setReady:v=>settled=v};
}
test("budgeted pinned interval scan matches unrestricted output without indexing or modifying history",()=>{
  const f=fixture(),q=f.q("committed-history",{from:1n,to:3n,scope:{region:"town",ordinal:f.ordinal}});
  const before=encodeCheckpoint(f.events),full=f.service.query(q,{workBudget:100,maxResults:100});
  assert.deepEqual(full.results.map(x=>x.eventId),[2,3]);
  const rows=[];let next=0,complete=false;
  while(!complete){const p=f.service.query({...q,after:next},{workBudget:1,maxResults:1});rows.push(...p.results);next=p.next;complete=p.complete}
  assert.deepEqual(rows,full.results);assert.equal(f.archive.cursor,0);assert.equal(encodeCheckpoint(f.events),before);
});
test("zero budget and unsettled inquiry perform no event reads",()=>{
  const f=fixture(),q=f.q("committed-history");
  assert.equal(f.service.query(q,{workBudget:0}).complete,false);assert.equal(f.reads(),0);
  f.setReady(false);assert.equal(f.service.query(q).status,"blocked");assert.equal(f.reads(),0);
  assert.throws(()=>f.service.basis(),/not settled/);
});
test("pinned prefix remains stable after appended events and rejects foreign or future basis",()=>{
  const f=fixture(),q=f.q("committed-history",{to:100n}),a=f.service.query(q,{workBudget:100});
  f.events.push({...f.events[3],id:5,at:9n});
  assert.deepEqual(f.service.query(q,{workBudget:100}).results,a.results);
  assert.throws(()=>f.service.query({...q,basis:{...q.basis,branch:"other"}}),/basis mismatch/);
  assert.throws(()=>f.service.query({...q,basis:{...q.basis,throughEvent:6}}),/frontier/);
  assert.throws(()=>f.service.query(f.q("explain",{eventId:5})),/event id/);
});
test("explanation follows earlier committed links, exposes unresolved frontier and does not invent causes",()=>{
  const f=fixture(),q=f.q("explain",{eventId:3});
  const short=f.service.query(q,{workBudget:1});assert.deepEqual(short.nodes.map(x=>x.eventId),[3]);assert.deepEqual(short.frontier,[1,2]);
  const full=f.service.query(q,{workBudget:10});assert.deepEqual(full.nodes.map(x=>x.eventId),[3,1,2]);assert.equal(full.complete,true);
  assert.equal(full.classification,"recorded-causal-links");assert.equal(f.archive.cursor,0);
});
test("exact role elaboration retains large ordinals and refuses out-of-range detail",()=>{
  const f=fixture(),q=f.q("elaborate",{eventId:1,role:"actor",ordinal:f.ordinal,count:2n});
  const v=f.service.query(q,{workBudget:1});
  assert.equal(v.classification,"exact-participant-focus");assert.equal(v.value.range.start,f.ordinal);assert.equal(v.value.range.end,f.ordinal+2n);
  assert.throws(()=>f.service.query({...q,count:4n}),/exceeds historical role range/);
  assert.equal(f.service.query(q,{workBudget:0}).complete,false);
});
test("unsupported temporal capabilities and scope fields fail explicitly",()=>{
  const f=fixture();
  assert.equal(f.service.query(f.q("forecast")).status,"unsupported");
  assert.throws(()=>f.service.query(f.q("committed-history",{scope:{institution:"x"}})),/Invalid inquiry scope/);
  assert.throws(()=>f.service.query(f.q("committed-history",{from:4n,to:2n})),/Invalid inquiry interval/);
});
