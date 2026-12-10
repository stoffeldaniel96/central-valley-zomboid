import test from "node:test";
import assert from "node:assert/strict";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { HostTimelinePreview } from "./host-timeline-preview.mjs";
import { encodeCheckpoint } from "./checkpoint-codec.mjs";

const large=9007199254740993n,total=large+2n;
const registry=new ScenarioRegistry();
registry.register({id:"timeline",version:"1",initialize:()=>{
  const w=new MacroWorld({id:"timeline-world",templates:[{id:"human",states:["living","dead"]}],populations:[{template:"human",state:"living",count:total}]});
  w.partition("world",[{id:"town",count:large},{id:"farm",count:2n}]);return w;
},bind:({world,resume})=>{
  const scheduler=new ActivationScheduler({world});
  scheduler.register({id:"death",execute:({world,activation})=>{
    world.transitionEntity({ordinal:activation.payload,expectedRevision:world.revision,to:"dead",reason:activation.key});
  }});
  if(!resume)scheduler.schedule("death",{key:"ordinary",at:6n,payload:0n});
  return scheduler;
}});
function fixture(capacity=2){
  const run=HistoricalRun.start({registry,scenario:"timeline",branch:"live",stages:[{id:"playable",at:4n,playable:true}]});
  run.advance();let debt=false;
  const status=()=>{const r=run.scheduler.readiness(),settled=!debt&&r.ready&&r.acceptedTarget===null;
    return {settled,world:run.world.id,branch:run.branch,time:settled?run.world.time:null,revision:settled?run.world.revision:null,eventCount:settled?run.world.eventCount:null}};
  const preview=new HostTimelinePreview({run,status,capacity});
  const request={version:1,id:"preview",basis:preview.basis(),boundaries:[5n,6n,8n],
    signals:[{rule:"death",key:"hypothetical",at:5n,payload:large}],
    scope:{regions:["world","farm"],ordinals:[0n,large,total]}};
  return {run,preview,request,setDebt:v=>debt=v};
}
function finish(p,id,budget){
  for(let i=0;i<3000;i++){const r=p.slice({id},{workBudget:typeof budget==="function"?budget(i):budget,reconcileBatch:2});if(r.phase==="failed")throw Error(r.error);if(r.complete)return r}
  throw Error("Preview failed to converge");
}
test("isolated preview publishes only complete projections; budgets and scrubbing do not affect branch or live facts",()=>{
  const a=fixture(),b=fixture(),before=encodeCheckpoint(a.run.checkpoint());
  assert.equal(a.preview.start(a.request,{workBudget:0}).blockedReason,"work-budget");
  assert.throws(()=>a.preview.status({id:"preview"}),/Unknown preview/);
  const start=a.preview.start(a.request,{workBudget:1});assert.equal(start.phase,"simulate");
  assert.equal(a.preview.start(a.request,{workBudget:0}).branch,start.branch);
  b.preview.start(b.request,{workBudget:1});
  assert.equal(a.preview.slice({id:"preview"},{workBudget:0}).renderedFrames,0);
  let r;for(let i=0;i<1000;i++){r=a.preview.slice({id:"preview"},{workBudget:1,reconcileBatch:2});if(r.phase==="capture")break}
  assert.equal(r.phase,"capture");assert.equal(a.preview.frames({id:"preview"}).frames.length,0);
  assert.equal(a.preview.slice({id:"preview"},{workBudget:1}).renderedFrames,0);
  finish(a.preview,"preview",1);finish(b.preview,"preview",i=>i%7);
  const af=a.preview.frames({id:"preview"}),bf=b.preview.frames({id:"preview"});
  assert.equal(af.complete,true);assert.equal(af.authority,"conditional-branch");assert.deepEqual(af.frames,bf.frames);
  assert.deepEqual(af.frames.map(f=>f.time),[5n,6n,8n]);
  assert.equal(af.frames[0].entities[0].entity.state,"living");
  assert.equal(af.frames[0].entities[1].entity.state,"dead");
  assert.equal(af.frames[0].entities[2].status,"not-allocated-at-frame");
  assert.equal(af.frames[1].entities[0].entity.state,"dead");
  for(const f of af.frames){assert.equal(f.population,total);assert.equal(f.regions[0].summary.total,total)}
  const page=a.preview.frames({id:"preview",after:1,limit:1});assert.equal(page.frames[0].time,6n);assert.equal(page.complete,false);
  assert.deepEqual(a.preview.frames({id:"preview",limit:1}).frames,[af.frames[0]]);
  assert.equal(encodeCheckpoint(a.run.checkpoint()),before);
  assert.equal(a.run.world.locate(large).state,"living");assert.equal(a.run.world.time,4n);
});
test("mandatory debt defers preview work while cached frames remain explicitly conditional; live advancement marks old basis stale",()=>{
  const f=fixture();f.preview.start(f.request,{workBudget:1});
  let r;for(let i=0;i<2000;i++){r=f.preview.slice({id:"preview"},{workBudget:2});if(r.renderedFrames===1)break}
  assert.equal(r.renderedFrames,1);f.setDebt(true);
  const blocked=f.preview.slice({id:"preview"},{workBudget:100});assert.equal(blocked.blockedReason,"mandatory-debt");
  assert.equal(blocked.renderedFrames,1);assert.equal(blocked.liveRelation,"unsettled");
  assert.equal(f.preview.frames({id:"preview"}).frames.length,1);
  assert.equal(f.preview.start({...f.request,id:"other"},{workBudget:1}).blockedReason,"mandatory-debt");
  f.setDebt(false);f.run.scheduler.advance(6n);
  assert.equal(f.preview.status({id:"preview"}).liveRelation,"stale");
  assert.throws(()=>f.preview.start({...f.request,id:"other"},{workBudget:1}),/Stale preview basis/);
  finish(f.preview,"preview",5);
  assert.equal(f.preview.frames({id:"preview"}).frames[0].entities[1].entity.state,"dead");
  assert.equal(f.run.world.locate(large).state,"living");
});
test("bounded sessions, exact id retries, explicit drop and invalid request/policy handling",()=>{
  const f=fixture(1);
  assert.throws(()=>f.preview.start({...f.request,boundaries:[5n,5n]}),/strictly ordered/);
  assert.throws(()=>f.preview.start({...f.request,boundaries:[3n]}),/strictly ordered/);
  assert.throws(()=>f.preview.start({...f.request,signals:[{rule:"death",key:"late",at:9n}]}),/signal boundary/);
  assert.throws(()=>f.preview.start({...f.request,scope:{regions:["world","world"]}}),/Duplicate region/);
  assert.throws(()=>f.preview.start(f.request,{workBudget:-1}),/budget/);
  f.preview.start(f.request,{workBudget:1});
  assert.throws(()=>f.preview.start({...f.request,boundaries:[5n,6n,9n]}),/Conflicting preview id/);
  assert.equal(f.preview.start({...f.request,id:"other"},{workBudget:1}).blockedReason,"preview-capacity");
  assert.throws(()=>f.preview.slice({id:"preview"},{planBatch:0}),/Invalid planBatch/);
  finish(f.preview,"preview",7);const first=f.preview.frames({id:"preview"}).frames;
  assert.equal(f.preview.drop({id:"preview"}).dropped,true);
  assert.equal(f.preview.drop({id:"preview"}).dropped,false);
  f.preview.start(f.request,{workBudget:1});finish(f.preview,"preview",1);
  assert.deepEqual(f.preview.frames({id:"preview"}).frames,first);
});
test("failed selector never publishes a partial frame or changes live history",()=>{
  const f=fixture(),before=encodeCheckpoint(f.run.checkpoint());
  f.preview.start({...f.request,scope:{regions:["world","missing"]}},{workBudget:1});
  let r;for(let i=0;i<2000;i++){r=f.preview.slice({id:"preview"},{workBudget:2});if(r.phase==="failed")break}
  assert.equal(r.phase,"failed");assert.equal(f.preview.frames({id:"preview"}).frames.length,0);
  assert.equal(encodeCheckpoint(f.run.checkpoint()),before);
});
