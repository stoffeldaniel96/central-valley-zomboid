import test from "node:test";
import assert from "node:assert/strict";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { HostService } from "./host-service.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint-codec.mjs";
import { physicalIngressContracts } from "./physical-ingress.mjs";

const big=9007199254740993n,total=big+2n;
const registry=new ScenarioRegistry();
registry.register({id:"realization",version:"1",physicalIngress:[{
  id:"fixture-physical",version:"1",hosts:["a"],template:"human",subjects:[{start:big,end:total}],reportActions:["movement","lifecycle"],
  movement:[{state:"living",from:"farm",to:"town"},{state:"living",from:"town",to:"farm"},{state:"living",from:"farm",to:"lane"}],
  lifecycle:[{region:"farm",from:"living",to:"dead"},{region:"town",from:"living",to:"dead"}]
},{
  id:"effect-only",version:"1",hosts:["a"],template:"human",subjects:[{start:big,end:big+1n}],
  movement:[{state:"living",from:"farm",to:"town"}]
}],initialize:()=>{
  const w=new MacroWorld({id:"realization-world",templates:[{id:"human",states:["living","dead"]}],populations:[{template:"human",state:"living",count:total}]});
  w.partition("world",[{id:"town",count:big},{id:"farm",count:2n},{id:"lane",kind:"transit",count:0n}]);return w;
},bind:({world,resume})=>{
  const scheduler=new ActivationScheduler({world});
  scheduler.register({id:"death",execute:({world,activation})=>world.transitionEntity({ordinal:activation.payload,expectedRevision:world.revision,to:"dead",reason:activation.key})});
  if(!resume)scheduler.schedule("death",{key:"ordinary",at:6n,payload:big});
  return scheduler;
}});
function fixture(options={}){
  const run=HistoricalRun.start({registry,scenario:"realization",branch:"live",stages:[{id:"playable",at:4n,playable:true}]});
  run.advance();return {run,service:new HostService({run,...options})};
}
function q(service,host,sequence,body){
  const s=service.status();return {host,sequence,world:s.world,branch:s.branch,at:s.time,expectedRevision:s.revision,expectedProjectionRevision:s.projectionRevision,...body};
}
const candidate=(ordinal=big,region="farm",state="living")=>({ordinal,region,state,template:"human"});
function cmd(service,host,sequence,body){return service.command(q(service,host,sequence,body)).result}
function reserve(s,host="a",seq=1,candidates=[candidate()]){return cmd(s,host,seq,{kind:"reserve",candidates}).leases[0]}
const leaseBody=l=>({ordinal:l.entity.ordinal,token:l.token});
const native={nativeSession:"native-generation-1",nativeHandle:"handle-1"};
function view(s,host="a"){return s.poll({host}).leases[0]}
function reconcile(s,entries,host="a"){
  const x=s.status();return s.reconcileNative({host,entries,expectedRevision:x.revision,expectedTime:x.time,expectedProjectionRevision:x.projectionRevision});
}
function scan(s,id,budget=1){
  let results=[];
  for(let i=0;i<1000;i++){
    const p=s.selectionSlice({id},{workBudget:budget,maxResults:1});results.push(...p.candidates);
    if(p.complete)return results;
    if(p.phase!=="scanning")throw Error("Selection stopped "+p.phase);
  }
  throw Error("Selection did not finish");
}
test("selection accounts for ranges and candidates; reservation is atomic, exclusive and exact",()=>{
  const {run,service:s}=fixture({maxLeases:2});
  const before=encodeCheckpoint(run.checkpoint()),scope={host:"a",region:"farm",template:"human",state:"living"};
  s.selectionStart({id:"a-scan",...scope});s.selectionStart({id:"b-scan",...scope,host:"b"});
  assert.equal(s.selectionSlice({id:"a-scan"},{workBudget:0}).scannedRanges,0);
  const first=s.selectionSlice({id:"a-scan"},{workBudget:1});assert.equal(first.scannedRanges,1);assert.equal(first.candidates.length,0);
  const rows=scan(s,"a-scan");assert.deepEqual(rows,[candidate(),candidate(big+1n)]);
  assert.throws(()=>reserve(s,"a",1,[rows[0],candidate(big+1n,"town")]),/Stale reservation/);
  assert.equal(s.status().leased,0);
  const l=reserve(s,"a",1,[rows[0]]);assert.equal(l.entity.ordinal,big);assert.equal(l.realization.phase,"reserved");
  assert.equal(s.selectionSlice({id:"b-scan"},{workBudget:1}).blockedReason,"stale-basis");
  assert.throws(()=>reserve(s,"b"),/already reserved/);
  assert.throws(()=>reserve(s,"b",1,[rows[1],rows[1]]),/capacity/);
  assert.equal(s.status().leased,1);assert.equal(encodeCheckpoint(run.checkpoint()),before);
  assert.equal(run.world.total,total);
});
test("managed spawn and return hold exclusivity through acknowledgments, exact retries and stale handle refusal",()=>{
  const {run,service:s}=fixture(),before=encodeCheckpoint(run.checkpoint()),l=reserve(s),p=leaseBody(l);
  assert.throws(()=>cmd(s,"a",2,{kind:"release",...p}),/teardown protocol/);
  assert.throws(()=>cmd(s,"a",2,{kind:"transition",...p,to:"dead",reason:"bad"}),/no causal authority/);
  assert.throws(()=>cmd(s,"a",2,{kind:"spawnAck",...p,...native}),/phase/);
  const begin=q(s,"a",2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession});
  const r=s.command(begin);assert.deepEqual(s.command(begin),r);assert.equal(view(s).realization.phase,"creating");
  assert.throws(()=>cmd(s,"a",3,{kind:"spawnAck",...p,...native,nativeSession:"wrong"}),/Stale native session/);
  const ack=q(s,"a",3,{kind:"spawnAck",...p,...native});
  assert.equal(s.command(ack).result.lease.realization.phase,"active");assert.deepEqual(s.command(ack),s.receipt({host:"a"}).receipt);
  assert.throws(()=>reserve(s,"b"),/already reserved/);
  assert.throws(()=>cmd(s,"a",4,{kind:"beginReturn",...p,...native,nativeHandle:"wrong"}),/Stale native handle/);
  cmd(s,"a",4,{kind:"beginReturn",...p,...native});
  assert.equal(view(s).realization.phase,"returning");assert.throws(()=>reserve(s,"b"),/already reserved/);
  assert.throws(()=>cmd(s,"a",5,{kind:"teardownAck",...p,...native}),/Confirmed native absence/);
  const done=q(s,"a",5,{kind:"teardownAck",...p,...native,confirmedAbsent:true});
  const receipt=s.command(done);assert.deepEqual(s.command(done),receipt);
  const next=reserve(s,"b");assert.equal(next.entity.ordinal,l.entity.ordinal);assert.notEqual(next.token,l.token);
  assert.throws(()=>cmd(s,"a",6,{kind:"teardownAck",...p,...native,confirmedAbsent:true}),/Invalid realization lease/);
  assert.equal(encodeCheckpoint(run.checkpoint()),before);
});
test("ambiguous failed placement is held until confirmed absent; reserved cancellation is pre-spawn only",()=>{
  const {run,service:s}=fixture(),before=encodeCheckpoint(run.checkpoint()),l=reserve(s),p=leaseBody(l);
  cmd(s,"a",2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession});
  assert.throws(()=>cmd(s,"a",3,{kind:"cancelReservation",...p}),/phase/);
  assert.throws(()=>cmd(s,"a",3,{kind:"spawnFailed",...p,nativeSession:native.nativeSession,reason:"placement rejected"}),/Confirmed native absence/);
  assert.equal(view(s).realization.phase,"creating");
  cmd(s,"a",3,{kind:"spawnFailed",...p,nativeSession:native.nativeSession,reason:"placement rejected",confirmedAbsent:true});
  const next=reserve(s,"a",4);cmd(s,"a",5,{kind:"cancelReservation",...leaseBody(next)});
  assert.equal(s.status().leased,0);assert.equal(encodeCheckpoint(run.checkpoint()),before);
});
test("macro evolution is independent; late successful spawn becomes returning instead of being forgotten",()=>{
  const {run,service:s}=fixture(),l=reserve(s),p=leaseBody(l);
  cmd(s,"a",2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession});s.advance({target:6n});
  assert.equal(run.world.locate(big).state,"dead");
  assert.equal(view(s).realization.anchorCurrent,false);
  const ack=cmd(s,"a",3,{kind:"spawnAck",...p,...native});
  assert.equal(ack.teardownRequired,true);assert.equal(ack.lease.realization.phase,"returning");
  assert.throws(()=>reserve(s,"b",1,[candidate(big,"farm","dead")]),/already reserved/);
  cmd(s,"a",4,{kind:"teardownAck",...p,...native,confirmedAbsent:true});
  assert.equal(run.world.locate(big).state,"dead");assert.equal(run.world.total,total);
  const next=reserve(s,"b",1,[candidate(big,"farm","dead")]);assert.equal(next.entity.ordinal,big);
});
test("native reconciliation detects duplicates, orphan tokens and stale anchors without inferring absence",()=>{
  const {service:s}=fixture(),l=reserve(s),p=leaseBody(l),e={...p,...native};
  cmd(s,"a",2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession});
  assert.equal(reconcile(s,[e]).dispositions[0].action,"ack-spawn");
  cmd(s,"a",3,{kind:"spawnAck",...e});
  assert.equal(reconcile(s,[e]).dispositions[0].action,"retain");
  assert.equal(reconcile(s,[e,e]).dispositions[0].action,"quarantine-conflict");
  assert.equal(reconcile(s,[{...e,token:"old"}]).dispositions[0].action,"quarantine-orphan");
  assert.equal(reconcile(s,[]).absenceInferred,false);assert.equal(s.status().leased,1);
  const b=reserve(s,"a",4,[candidate(big+1n)]),bp=leaseBody(b);
  cmd(s,"a",5,{kind:"beginSpawn",...bp,nativeSession:native.nativeSession});
  assert.throws(()=>cmd(s,"a",6,{kind:"spawnAck",...bp,...native}),/already bound/);
  assert.equal(reconcile(s,[{...bp,...native}]).dispositions[0].action,"quarantine-conflict");
  s.advance({target:6n});
  assert.equal(reconcile(s,[e]).dispositions[0].action,"teardown-required");
});
test("managed phases and handle uniqueness survive checkpoints; old checkpoint versions remain readable",()=>{
  const {service:s}=fixture(),l=reserve(s),p=leaseBody(l);
  const begin=q(s,"a",2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession});s.command(begin);
  let cp=decodeCheckpoint(encodeCheckpoint(s.checkpoint())),restored=HostService.restore({registry,checkpoint:cp});
  assert.equal(cp.version,4);assert.deepEqual(restored.command(begin),s.receipt({host:"a"}).receipt);
  assert.equal(view(restored).realization.phase,"creating");
  cmd(restored,"a",3,{kind:"spawnAck",...p,...native});
  cp=restored.checkpoint();const active=HostService.restore({registry,checkpoint:cp});
  assert.deepEqual(view(active),view(restored));assert.equal(reconcile(active,[{...p,...native}]).dispositions[0].action,"retain");
  const bad=decodeCheckpoint(encodeCheckpoint(cp));bad.leases[0].nativeSession=undefined;
  assert.throws(()=>HostService.restore({registry,checkpoint:bad}),/saved native session/);
  assert.throws(()=>HostService.restore({registry,checkpoint:{...cp,version:2}}),/saved realization phase/);
  const legacy=fixture().service;cmd(legacy,"a",1,{kind:"acquire",region:"farm",limit:1});
  const old={...legacy.checkpoint(),version:2};assert.deepEqual(HostService.restore({registry,checkpoint:old}).poll({host:"a"}),legacy.poll({host:"a"}));
});
test("selection is optional, bounded and refuses stale or unsettled observations",()=>{
  const {service:s}=fixture({maxSelectionSessions:1});
  const req={id:"scan",host:"a",region:"farm",template:"human",state:"dead"};
  s.selectionStart(req);assert.equal(s.selectionStart({...req,id:"other"}).blockedReason,"selection-capacity");
  assert.throws(()=>s.selectionStart({...req,state:"living"}),/Conflicting/);
  s.requestThrough(6n);assert.equal(s.selectionSlice({id:"scan"},{workBudget:1}).blockedReason,"mandatory-debt");
  s.advance({target:6n});assert.equal(s.selectionSlice({id:"scan"},{workBudget:1}).blockedReason,"stale-basis");
  assert.equal(s.selectionDrop({id:"scan"}).dropped,true);
  s.selectionStart(req);assert.deepEqual(scan(s,"scan"),[candidate(big,"farm","dead")]);
});

test("returning checkpoint cannot reacquire a missing native handle without explicit teardown confirmation",()=>{
  const {run,service:s}=fixture(),l=reserve(s),p=leaseBody(l),before=encodeCheckpoint(run.checkpoint());
  cmd(s,"a",2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession});
  cmd(s,"a",3,{kind:"spawnAck",...p,...native});
  const ret=q(s,"a",4,{kind:"beginReturn",...p,...native});const receipt=s.command(ret);
  const restored=HostService.restore({registry,checkpoint:s.checkpoint()});
  assert.deepEqual(restored.command(ret),receipt);
  assert.equal(restored.status().realizations.returning,1);
  assert.throws(()=>reserve(restored,"b"),/already reserved/);
  assert.equal(reconcile(restored,[]).absenceInferred,false);
  assert.equal(reconcile(restored,[{...p,...native}]).dispositions[0].action,"teardown-required");
  assert.throws(()=>cmd(restored,"a",5,{kind:"teardownAck",...p,...native,nativeSession:"new-generation",confirmedAbsent:true}),/Stale native session/);
  cmd(restored,"a",5,{kind:"teardownAck",...p,...native,confirmedAbsent:true});
  assert.equal(restored.status().leased,0);
  assert.equal(encodeCheckpoint(restored.checkpoint().run),before);
});
test("stale reserved anchor cannot begin native creation; fresh selection excludes all lease phases",()=>{
  const {service:s}=fixture(),l=reserve(s),p=leaseBody(l);
  s.selectionStart({id:"leased",host:"b",region:"farm",template:"human",state:"living"});
  assert.deepEqual(scan(s,"leased"),[candidate(big+1n)]);
  s.advance({target:6n});
  assert.throws(()=>cmd(s,"a",2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession}),/Stale spawn anchor/);
  assert.equal(view(s).realization.phase,"reserved");
  s.selectionStart({id:"dead",host:"b",region:"farm",template:"human",state:"dead"});
  assert.deepEqual(scan(s,"dead"),[]);
  cmd(s,"a",2,{kind:"cancelReservation",...p});
  s.selectionStart({id:"fresh-dead",host:"b",region:"farm",template:"human",state:"dead"});
  assert.deepEqual(scan(s,"fresh-dead"),[candidate(big,"farm","dead")]);
});

function activate(s,ordinal=big,host="a"){
  const l=reserve(s,host,1,[candidate(ordinal)]),p=leaseBody(l);
  cmd(s,host,2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession});
  cmd(s,host,3,{kind:"spawnAck",...p,...native});return p;
}
function physical(s,p,over={}){
  const e=s.poll({host:"a"}).leases.find(l=>l.entity.ordinal===p.ordinal).entity;
  return {kind:"physicalIngress",...p,...native,observationSequence:1n,
    observed:{region:e.region,template:e.template,state:e.state},contract:"fixture-physical",contractVersion:"1",
    action:"movement",disposition:"effect",to:"town",reason:"physical movement",evidenceRef:"native-log:1",...over};
}
function settle(s){for(let i=0;i<1000;i++)if(s.slice({workBudget:5}).complete)return;throw Error("Settlement did not converge")}
test("physical movement is an exact committed effect with structured provenance and no identity duplication",()=>{
  const {run,service:s}=fixture(),p=activate(s),base=s.status();
  const req=q(s,"a",4,physical(s,p));
  const result=s.command(req).result;
  assert.equal(result.classification,"accepted-external-effect");assert.equal(result.event.count,1n);
  assert.equal(result.event.ranges[0].start,big);assert.equal(result.event.evidence.hostSequence,4n);
  assert.equal(result.event.evidence.observedRevision,base.revision);assert.equal(result.event.evidence.observationSequence,1n);
  assert.equal(result.event.evidence.evidenceRef,"native-log:1");assert.equal(result.event.evidence.source,"trusted-host-report");
  assert.equal(run.world.locate(big).region,"town");assert.equal(run.world.total,total);
  assert.equal(s.status().settled,false);assert.deepEqual(s.command(req).result,result);
  assert.throws(()=>s.poll({host:"a"}),/not settled/);settle(s);
  assert.equal(view(s).realization.anchorCurrent,true);assert.equal(view(s).realization.anchor.region,"town");
  assert.equal(reconcile(s,[{...p,...native}]).dispositions[0].action,"retain");
  const cp=s.checkpoint(),restored=HostService.restore({registry,checkpoint:cp});
  assert.deepEqual(restored.command(req).result,result);assert.equal(view(restored).realization.observationSequence,1n);
  assert.throws(()=>cmd(restored,"a",5,physical(restored,p,{to:"farm"})),/Out-of-order physical observation/);
  const next=cmd(restored,"a",5,physical(restored,p,{to:"farm",observationSequence:2n,causes:[result.event.id]}));
  assert.deepEqual(next.event.causes,[result.event.id]);settle(restored);
  assert.equal(view(restored).entity.region,"farm");assert.equal(restored.status().leased,1);
});
test("reported observations and attempted actions are assessments only, not accepted effects",()=>{
  const {run,service:s}=fixture(),p=activate(s),base=s.status();
  const report=cmd(s,"a",4,physical(s,p,{disposition:"reported",to:"unknown-place"}));
  assert.equal(report.classification,"host-reported-observation");assert.equal(report.event.assessment,true);
  assert.equal(run.world.locate(big).region,"farm");settle(s);
  const attempt=cmd(s,"a",5,physical(s,p,{disposition:"attempted",action:"lifecycle",to:"dead",observationSequence:2n,causes:[report.event.id]}));
  assert.equal(attempt.classification,"host-reported-attempt");assert.equal(attempt.event.assessment,true);
  assert.equal(run.world.locate(big).state,"living");settle(s);
  assert.equal(s.status().eventCount,base.eventCount+2);
  const inquiry=s.inquiry({version:1,id:"explain-physical",basis:s.inquiryBasis(),mode:"explain",eventId:attempt.event.id});
  assert.equal(inquiry.nodes[0].evidence.classification,"host-reported-attempt");
  assert.equal(inquiry.nodes[1].evidence.classification,"host-reported-observation");
});
test("lifecycle effect uses existing external transition and requires native teardown without extra death",()=>{
  const {run,service:s}=fixture(),p=activate(s,big+1n),before=s.status().eventCount;
  const death=cmd(s,"a",4,physical(s,p,{action:"lifecycle",to:"dead",reason:"host death"}));
  assert.equal(death.event.kind,"transition");assert.equal(death.event.via,"external");
  assert.equal(death.event.count,1n);assert.equal(death.teardownRequired,true);
  assert.equal(run.world.locate(big+1n).state,"dead");settle(s);
  assert.equal(view(s).realization.phase,"returning");
  assert.throws(()=>reserve(s,"b",1,[candidate(big+1n,"farm","dead")]),/already reserved/);
  assert.throws(()=>cmd(s,"a",5,physical(s,p,{observationSequence:2n})),/phase/);
  cmd(s,"a",5,{kind:"teardownAck",...p,...native,confirmedAbsent:true});
  assert.equal(s.status().eventCount,before+1);assert.equal(run.world.total,total);
  s.advance({target:6n});assert.equal(run.world.locate(big).state,"dead");assert.equal(run.world.locate(big+1n).state,"dead");
});
test("physical admission fails closed for unknown contract, forbidden edge, stale identity, wrong handle and future evidence",()=>{
  const {run,service:s}=fixture(),p=activate(s),base=encodeCheckpoint(s.checkpoint()),body=physical(s,p);
  for(const [over,error] of [
    [{contract:"missing"},/not authorized/],[{contractVersion:"2"},/not authorized/],
    [{to:"unknown"},/edge not authorized/],[{to:"lane"},/cannot bypass transit provider/],[{observed:{region:"town",template:"human",state:"living"}},/Stale physical anchor/],
    [{nativeHandle:"wrong"},/Stale native handle/],[{causes:[s.status().eventCount+1]},/Invalid physical causal links/],
    [{observationSequence:2n},/Out-of-order/],[{damage:10},/Invalid physical observation field/]
  ])assert.throws(()=>cmd(s,"a",4,{...body,...over}),error);
  assert.equal(encodeCheckpoint(s.checkpoint()),base);
  const stale=q(s,"a",4,body);s.advance({target:6n});
  assert.throws(()=>s.command(stale),/Stale host observation/);
  assert.throws(()=>cmd(s,"a",4,physical(s,p,{observed:{region:"farm",template:"human",state:"dead"}})),/Stale physical anchor/);
  assert.equal(run.world.locate(big).state,"dead");assert.equal(s.receipt({host:"a"}).latestSequence,3n);
});
test("physical contract is pinned to scenario and not granted by representation or mutable request",()=>{
  const {service:s}=fixture(),p=activate(s,big,"b"),e=view(s,"b").entity;
  const req={kind:"physicalIngress",...p,...native,observationSequence:1n,
    observed:{region:e.region,template:e.template,state:e.state},contract:"fixture-physical",contractVersion:"1",
    action:"movement",disposition:"effect",to:"town",reason:"not authorized"};
  assert.throws(()=>cmd(s,"b",4,req),/not authorized/);
  const cp=s.checkpoint(),bad=decodeCheckpoint(encodeCheckpoint(cp));bad.run.physicalIngress.find(c=>c.id==="fixture-physical").hosts.push("b");
  assert.throws(()=>HostService.restore({registry,checkpoint:bad}),/Physical ingress provider contract mismatch/);
  const contracts=s.physicalContracts();contracts.find(c=>c.id==="fixture-physical").hosts.push("b");
  assert.throws(()=>cmd(s,"b",4,req),/not authorized/);
  assert.equal(view(s,"b").realization.observationSequence,0n);
});

test("physical provider normalization is idempotent, explicit, and exact for compressed subject ranges",()=>{
  const base={id:"only",version:"1",hosts:["z","a"],template:"human",subjects:[{start:big+1n,end:total},{start:big,end:big+1n}],
    movement:[{state:"living",from:"farm",to:"town"}]};
  const c=physicalIngressContracts([base]);
  assert.deepEqual(c,physicalIngressContracts(c));assert.deepEqual(c[0].reportActions,[]);
  assert.deepEqual(c[0].subjects,[{start:big,end:total}]);
  assert.throws(()=>physicalIngressContracts([{...base,subjects:undefined}]),/Explicit physical subject scope/);
  assert.throws(()=>physicalIngressContracts([{...base,subjects:[{start:big,end:total},{start:big+1n,end:total}]}]),/Overlapping/);
  assert.throws(()=>physicalIngressContracts([{...base,subjects:[{start:Number(big),end:total}]}]),/Invalid subject start/);
  assert.deepEqual(physicalIngressContracts([{...base,subjects:"all"}])[0].subjects,"all");
});
test("effect-only contract denies report and identity outside explicit range; valid effect roundtrips checkpoint",()=>{
  const {service:s}=fixture(),p=activate(s,big+1n);
  assert.throws(()=>cmd(s,"a",4,physical(s,p,{contract:"effect-only"})),/not authorized/);
  const other=fixture().service,k=activate(other);
  assert.throws(()=>cmd(other,"a",4,physical(other,k,{contract:"effect-only",disposition:"attempted"})),/report not authorized/);
  const result=cmd(other,"a",4,physical(other,k,{contract:"effect-only"}));
  settle(other);const cp=other.checkpoint(),restored=HostService.restore({registry,checkpoint:cp});
  assert.equal(view(restored).realization.lastObservationEvent,result.event.id);
  const bad=decodeCheckpoint(encodeCheckpoint(cp));bad.leases[0].observationSequence=2n;
  assert.throws(()=>HostService.restore({registry,checkpoint:bad}),/observation evidence mismatch/);
  bad.leases[0].lastObservationEvent=0;
  assert.throws(()=>HostService.restore({registry,checkpoint:bad}),/observation event/);
});
