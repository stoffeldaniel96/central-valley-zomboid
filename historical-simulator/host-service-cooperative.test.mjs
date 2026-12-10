
import test from "node:test";
import assert from "node:assert/strict";
import { HistoricalRun } from "./scenario.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";
import { HostService } from "./host-service.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

const registry=makeScenarioRegistry();
function fixture(options={}){
  const run=HistoricalRun.start({registry,scenario:"supply",branch:"ordinary",stages:[{id:"playable",at:4,playable:true}]});
  run.advance();return {run,service:new HostService({run,...options})};
}
function command(service,host,sequence,body){
  const s=service.status();return {host,sequence,world:s.world,branch:s.branch,at:s.time,expectedRevision:s.revision,...body};
}
function drain(service,budget=1){
  for(let i=0;i<2000;i++){const r=service.slice({workBudget:budget,reconcileBatch:3});if(r.complete)return r}
  throw Error("Host failed to converge");
}
test("status is non-refreshing and accepted ordered demand blocks all new authoritative reads",()=>{
  const {run,service}=fixture({maxPendingTargets:2});
  const before=run.scheduler.queueStats(),q=command(service,"a",1,{kind:"acquire",region:"farm"});
  service.requestThrough(6);service.requestThrough(8);
  assert.throws(()=>service.requestThrough(9),/capacity/);
  assert.deepEqual(service.demand().pending,[6n,8n]);
  for(let i=0;i<10;i++){const s=service.status();assert.equal(s.settled,false);assert.equal(s.time,null);assert.equal(s.revision,null);assert.equal(s.eventCount,null);assert.equal(s.tickDebt,4n)}
  assert.deepEqual(run.scheduler.queueStats(),before);
  const z=service.slice({workBudget:0});assert.equal(z.admission.admitted,0);
  assert.deepEqual(run.scheduler.queueStats(),before);
  for(const f of [()=>service.events(),()=>service.poll({host:"a"}),()=>service.command(q),()=>service.checkpoint()])assert.throws(f,/not settled/);
  let r;for(let i=0;i<2000;i++){r=service.slice({workBudget:1,reconcileBatch:2});if(r.sliceComplete)break}
  assert.equal(r.sliceTarget,6n);assert.equal(r.complete,false);assert.equal(service.status().settled,false);
  assert.equal(service.status().tickDebt,2n);assert.throws(()=>service.events(),/not settled/);
  drain(service);assert.equal(service.status().time,8n);assert.equal(service.status().tickDebt,0n);
});
test("ordered demand and variable budgets give exact checkpoint parity with legacy execution",()=>{
  const a=fixture(),b=fixture(),c=fixture();
  for(const tick of [6,8,12])a.run.scheduler.advance(tick);
  for(const tick of [6,8,12]){b.service.requestThrough(tick);c.service.requestThrough(tick)}
  drain(b.service,1);
  for(let i=0;i<2000;i++){if(c.service.slice({workBudget:i%7,reconcileBatch:5}).complete)break}
  assert.equal(c.service.status().settled,true);
  assert.equal(encodeCheckpoint(b.run.checkpoint()),encodeCheckpoint(a.run.checkpoint()));
  assert.equal(encodeCheckpoint(c.run.checkpoint()),encodeCheckpoint(a.run.checkpoint()));
});
test("host mutation invalidates readiness; exact retry remains available during debt",()=>{
  const {run,service}=fixture();
  const a=service.command(command(service,"a",1,{kind:"acquire",region:"farm",limit:1})).result.leases[0];
  const q=command(service,"a",2,{kind:"transition",ordinal:a.entity.ordinal,token:a.token,to:"dead",reason:"physical observation"});
  const receipt=service.command(q),stats=run.scheduler.queueStats();
  assert.equal(service.status().settled,false);assert.deepEqual(run.scheduler.queueStats(),stats);
  assert.equal(service.receipt({host:"a",sequence:1}).status,"retired");
  assert.equal(service.receipt({host:"a",sequence:3}).status,"not-accepted");
  assert.deepEqual(service.command(Object.fromEntries(Object.entries(q).reverse())),receipt);
  assert.throws(()=>service.command({...q,reason:"different"}),/Conflicting/);
  assert.throws(()=>service.poll({host:"a"}),/not settled/);
  service.slice({workBudget:0});assert.throws(()=>service.requestThrough(5),/Finish current settlement/);
  drain(service);assert.equal(service.poll({host:"a"}).leases[0].entity.state,"dead");
  assert.equal(run.world.events().filter(x=>x.reason==="physical observation").length,1);
});
test("pinned event prefixes and lease pages detect projection changes without a world mutation",()=>{
  const {service}=fixture();
  service.command(command(service,"a",1,{kind:"acquire",region:"world",limit:2}));
  const p=service.poll({host:"a",limit:1});
  const second=service.poll({host:"a",after:p.next,limit:1,expectedRevision:p.revision,expectedTime:p.time,expectedProjectionRevision:p.projectionRevision});
  assert.equal(second.complete,true);assert.ok(second.leases[0].entity.ordinal>p.next);
  service.command(command(service,"a",2,{kind:"release",ordinal:p.leases[0].entity.ordinal,token:p.leases[0].token}));
  assert.throws(()=>service.poll({host:"a",after:p.next,expectedProjectionRevision:p.projectionRevision}),/Stale lease page/);
  const e=service.events({limit:1});service.advance({target:8});
  const rest=service.events({after:e.next,through:e.through,limit:1000});
  assert.equal(rest.complete,true);assert.equal(rest.next,e.through);
  assert.deepEqual(service.events({after:e.through,through:e.through}).events,[]);
});
test("receipt capacity refuses new writers without accepting their commands; v1 checkpoint migrates",()=>{
  const {service}=fixture({maxHosts:1});
  const q=command(service,"a",1,{kind:"acquire",region:"farm",limit:1}),r=service.command(q);
  assert.throws(()=>service.command(command(service,"b",1,{kind:"acquire",region:"town"})),/capacity/);
  assert.equal(service.status().leased,1);
  const cp=service.checkpoint(),old={...cp,version:1};delete old.maxHosts;delete old.maxPendingTargets;delete old.projectionRevision;
  old.hosts[0][1].fingerprint=encodeCheckpoint(q);
  const migrated=HostService.restore({registry,checkpoint:old});
  assert.deepEqual(migrated.command(q),r);
  assert.equal(migrated.checkpoint().version,3);
  const restored=HostService.restore({registry,checkpoint:decodeCheckpoint(encodeCheckpoint(cp))});
  assert.deepEqual(restored.status(),service.status());
  assert.deepEqual(restored.receipt({host:"a"}),service.receipt({host:"a"}));
});
test("accepted demand recovery replays all ordered inputs from last settled checkpoint",()=>{
  const {service}=fixture(),cp=service.checkpoint(),targets=[6n,8n,12n];
  for(const at of targets)service.requestThrough(at);
  let x;for(let i=0;i<2000;i++){x=service.slice({workBudget:1});if(x.sliceComplete)break}
  assert.equal(x.sliceTarget,6n);assert.throws(()=>service.checkpoint(),/not settled/);
  const restored=HostService.restore({registry,checkpoint:cp});
  for(const at of targets)restored.requestThrough(at);
  drain(service,1);drain(restored,7);
  assert.equal(encodeCheckpoint(restored.checkpoint()),encodeCheckpoint(service.checkpoint()));
});
test("invalid advance policy does not enqueue demand",()=>{
  const {service}=fixture();assert.throws(()=>service.advance({target:8,budget:-1}));
  assert.throws(()=>service.advance({target:8,planBatch:0}));
  assert.deepEqual(service.demand().pending,[]);assert.equal(service.status().settled,true);
});
