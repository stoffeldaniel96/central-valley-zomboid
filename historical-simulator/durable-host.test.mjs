import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {DurableHostSession} from "./durable-host.mjs";
import {HostService} from "./host-service.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {clone,registry,fixture,request,reserve,native,drain,fullParts} from "./durable-host.fixture.mjs";
const hash=s=>createHash("sha256").update(s,"utf8").digest("hex");
class Store{
 rows=[];generations=[];fault=null;
 async latestInput(){return this.rows.length}
 async read(i){return clone(this.rows[i-1])}
 async append(record){
  if(this.fault==="before-input"){this.fault=null;throw Error("before link")}
  if(record.index!==this.rows.length+1)throw Error("input conflict");
  this.rows.push(clone(record));
  if(this.fault==="after-input"){this.fault=null;throw Error("after link")}
 }
 async save(parts,prior){
  if(this.fault==="before-save"){this.fault=null;throw Error("before manifest")}
  if(prior!==this.generations.length)throw Error("generation conflict");
  const state=fullParts(parts),generation=prior+1,sha256=hash(encodeCheckpoint(state));
  this.generations.push({state,generation,sha256});
  if(this.fault==="after-save"){this.fault=null;throw Error("after manifest")}
  return {generation,sha256};
 }
 async load(){
  const g=clone(this.generations.at(-1));return {...g,service:HostService.restore({registry,checkpoint:g.state})};
 }
}
async function start(store=new Store(),limits={}){
 const {service}=fixture(),session=await DurableHostSession.create({service,store,hash,stream:"stream-a",...limits});return {store,s:session,service};
}
const recover=(store,options={})=>DurableHostSession.recover({store,hash,...options});
async function submit(s,index,input){return s.submit({index,input})}
test("accepted global inputs replay exact suffix, old receipts survive and demand survives incomplete slices",async()=>{
 const {store,s,service}=await start();
 const first=request(s,1,reserve),a=await submit(s,1,first);
 await submit(s,2,request(s,2,{kind:"beginSpawn",ordinal:native.ordinal,token:native.token,nativeSession:native.nativeSession}));
 await submit(s,3,request(s,3,{kind:"spawnAck",...native}));
 const saved=await s.save();assert.equal(saved.through,3);
 const pin=s.nativeSavePin({host:"a",nativeSaveId:"save-a"});
 await submit(s,4,{op:"target",target:8n});s.slice({workBudget:0});
 assert.equal(s.status().simulation.settled,false);
 const restored=await recover(store,{expectedGeneration:2,expectedThrough:4});
 assert.equal(restored.status().simulation.time,8n);drain(s);
 assert.deepEqual(restored.status(),s.status());
 assert.deepEqual(await submit(restored,1,first),a);
 assert.equal((await submit(restored,1,{...first,command:{...first.command,host:"other"}})).status,"conflict");
 assert.equal(restored.read("receipt",{host:"a",sequence:1}).status,"retired");
 assert.equal(restored.read("poll",{host:"a"}).leases[0].realization.phase,"active");
 assert.equal(restored.compareNativePin(pin).classification,"native-behind");
 await restored.save();const current=restored.nativeSavePin({host:"a",nativeSaveId:"save-b"});
 assert.equal(restored.compareNativePin(current).classification,"matching-he-generation");
 assert.equal(restored.compareNativePin({...current,stream:"other"}).classification,"foreign-lineage");
 assert.equal(restored.compareNativePin({...current,generation:100}).classification,"native-ahead");
 assert.equal(restored.compareNativePin({...current,sha256:"1".repeat(64)}).classification,"pin-conflict");
 assert.equal(restored.compareNativePin(current).nativePublicationVerified,false);
 assert.deepEqual(store.generations.at(-1).state.run,service.checkpoint().run);
});
test("crash before durable input publication loses only the private attempt; retry uses same identity token",async()=>{
 const {store,s}=await start(),input=request(s,1,reserve);store.fault="before-input";
 await assert.rejects(submit(s,1,input),/requires recovery/);
 assert.equal(s.status().state,"recovery-required");assert.equal(s.status().simulation,undefined);
 assert.throws(()=>s.read("poll",{host:"a"}),/requires recovery/);
 const restored=await recover(store);assert.equal(restored.status().simulation.leased,0);
 assert.equal((await restored.receipt(1)).status,"not-accepted");
 const a=await submit(restored,1,input);assert.equal(a.outcome.result.leases[0].token,"1");
 assert.equal(restored.status().simulation.leased,1);
});
test("ambiguous input publication recovers accepted receipt without double application",async()=>{
 const {store,s}=await start(),input=request(s,1,reserve);store.fault="after-input";
 await assert.rejects(submit(s,1,input),/requires recovery/);
 const restored=await recover(store,{expectedThrough:1});
 const receipt=await restored.receipt(1);
 assert.equal(receipt.status,"accepted");assert.deepEqual(await submit(restored,1,input),receipt);
 assert.equal(restored.status().simulation.leased,1);
 assert.equal(restored.read("poll",{host:"a"}).leases[0].token,"1");
});
test("save failure before and after immutable manifest publication is resolved on reopen",async()=>{
 const {store,s}=await start();await submit(s,1,request(s,1,reserve));store.fault="before-save";
 await assert.rejects(s.save(),/requires recovery/);
 let restored=await recover(store);assert.equal(restored.status().saved.generation,1);assert.equal(restored.status().simulation.leased,1);
 store.fault="after-save";await assert.rejects(restored.save(),/requires recovery/);
 restored=await recover(store,{expectedGeneration:2,expectedThrough:1});
 assert.equal(restored.status().saved.through,1);assert.equal(restored.status().simulation.leased,1);
 assert.equal(restored.nativeSavePin({host:"a",nativeSaveId:"native"}).generation,2);
});
test("recovery refuses a missing confirmed suffix, wrong lineage, tampered input and incompatible receipt",async()=>{
 const {store,s}=await start();await submit(s,1,request(s,1,reserve));
 await assert.rejects(recover(store,{expectedThrough:2}),/frontier mismatch/);
 await assert.rejects(recover(store,{expectedStream:"other"}),/generation identity mismatch/);
 const original=clone(store.rows[0]);store.rows[0].input.command.host="other";
 await assert.rejects(recover(store),/checksum mismatch/);
 store.rows[0]=clone(original);store.rows[0].outcome.result.leases[0].token="2";
 const {hash:_,...payload}=store.rows[0];store.rows[0].hash=hash(encodeCheckpoint(payload));
 await assert.rejects(recover(store),/replay receipt mismatch/);
});
test("mandatory debt, ordering, input limits and rejected application cannot leak private state",async()=>{
 const {store,s}=await start(new Store(),{maxInputs:3});
 await assert.rejects(submit(s,2,{op:"target",target:8n}),/Out-of-order/);
 await submit(s,1,{op:"target",target:8n});
 await assert.rejects(submit(s,2,{op:"target",target:9n}),/settled boundary/);
 await assert.rejects(s.save(),/settled boundary/);
 assert.throws(()=>s.nativeSavePin({host:"a",nativeSaveId:"native"}),/settled boundary/);
 drain(s);assert.throws(()=>s.nativeSavePin({host:"a",nativeSaveId:"native"}),/current confirmed/);
 await assert.rejects(submit(s,2,request(s,2,reserve)),/requires recovery/);
 const restored=await recover(store,{maxInputs:3});assert.equal(restored.status().through,1);
 await submit(restored,2,request(restored,1,reserve));
 await submit(restored,3,{op:"target",target:9n});drain(restored);
 await assert.rejects(submit(restored,4,{op:"target",target:10n}),/Invalid durable input index/);
 assert.equal(restored.status().state,"ready");
});
test("host parts capture pins projection metadata and world history across later inputs",()=>{
 const {service}=fixture(),before=service.checkpoint(),parts=service.checkpointParts(),b=service.status();
 service.command({host:"a",sequence:1,world:b.world,branch:b.branch,at:b.time,expectedRevision:b.revision,expectedProjectionRevision:b.projectionRevision,...reserve});
 service.advance({target:8n});
 const restored=HostService.restoreParts({registry,parts,historyOptions:{historyPageRows:2,historyCachePages:0}});
 assert.equal(encodeCheckpoint(restored.service.checkpoint()),encodeCheckpoint(before));
 assert.equal(restored.world.total,service.checkpoint().run.simulation.world.total);
});

test("native missing-object reconciliation is read-only and requires exact generation/handle and explicit absence",async()=>{
 const {s}=await start();await submit(s,1,request(s,1,reserve));
 const missing=entries=>{const b=s.status().simulation;return s.read("reconcileMissing",{host:"a",entries,expectedTime:b.time,expectedRevision:b.revision,expectedProjectionRevision:b.projectionRevision})};
 const e={ordinal:native.ordinal,token:native.token};
 assert.equal(missing([e]).dispositions[0].action,"verify-native-absence");
 assert.equal(missing([{...e,confirmedAbsent:true}]).dispositions[0].action,"cancel-reservation");
 await submit(s,2,request(s,2,{kind:"beginSpawn",...e,nativeSession:native.nativeSession}));
 const c={...e,nativeSession:native.nativeSession,confirmedAbsent:true};
 assert.equal(missing([c]).dispositions[0].action,"ack-spawn-failure");
 assert.equal(missing([{...c,nativeSession:"foreign"}]).dispositions[0].action,"quarantine-conflict");
 await submit(s,3,request(s,3,{kind:"spawnAck",...native}));
 const a={...native,confirmedAbsent:true};
 assert.equal(missing([a]).dispositions[0].action,"begin-return");
 await submit(s,4,request(s,4,{kind:"beginReturn",...native}));
 assert.equal(missing([a]).dispositions[0].action,"ack-teardown");
 assert.equal(missing([a]).absenceIndependentlyVerified,false);
 assert.equal(s.status().simulation.leased,1);
 await submit(s,5,request(s,5,{kind:"teardownAck",...native,confirmedAbsent:true}));
 assert.equal(s.status().simulation.leased,0);
 assert.equal(missing([a]).dispositions[0].action,"quarantine-conflict");
});
