import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,unlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {createDurableHost,recoverDurableHost} from "./durable-host.node.mjs";
import {readCheckpointGeneration,restoreCheckpointGenerationPaged,writeCheckpointGeneration} from "./checkpoint-segments.node.mjs";
import {encodeCheckpoint,decodeCheckpoint} from "./checkpoint-codec.mjs";
import {registry,fixture,request,reserve,native,drain} from "./durable-host.fixture.mjs";
async function temp(fn){const root=await mkdtemp(join(tmpdir(),"he-durable-host-"));try{await fn(root)}finally{await rm(root,{recursive:true,force:true})}}
const settings={pageRows:2,chunkBytes:256};
test("actual H7 host generation roundtrip and paged journal suffix recovery",()=>temp(async root=>{
 const {service}=fixture(),s=await createDurableHost({directory:join(root,"session"),registry,service,stream:"native",settings});
 const input=request(s,1,reserve);await s.submit({index:1,input});await s.save();
 await s.submit({index:2,input:{op:"target",target:8n}});s.slice({workBudget:0});
 const restored=await recoverDurableHost({directory:join(root,"session"),registry,settings,expectedThrough:2});
 assert.equal(restored.status().simulation.time,8n);assert.equal(restored.status().simulation.leased,1);
 assert.deepEqual(await restored.receipt(1),await s.receipt(1));drain(s);
 assert.deepEqual(restored.status(),s.status());
 const saved=await restored.save(),g=await readCheckpointGeneration(join(root,"session","generations"));
 assert.equal(saved.sha256,g.sha256);assert.equal(g.checkpoint.format,"host-service");
 assert.equal(g.checkpoint.recovery.through,2);assert.ok(g.checkpoint.run.simulation.world.events.length>0);
 const full=join(root,"full");await writeCheckpointGeneration(full,g.checkpoint,{...settings,expectedGeneration:0});
 const paged=await restoreCheckpointGenerationPaged(full,{registry});
 assert.deepEqual(paged.restored.checkpoint(),service.checkpoint());assert.equal(paged.world.total,service.checkpoint().run.simulation.world.total);
 await unlink(join(root,"session","inputs","0000000000000002.json"));
 await assert.rejects(recoverDurableHost({directory:join(root,"session"),registry,settings,expectedThrough:2}),/frontier mismatch/);
}));
test("independent JSON-lines process restores accepted target and exact receipt without a final save",()=>temp(async root=>{
 const script=fileURLToPath(new URL("./host-service.node.mjs",import.meta.url)),dir=join(root,"wire");
 const pack=(id,q)=>({id,version:2,payload:JSON.parse(encodeCheckpoint(q))});
 const run=(args,requests)=>{
  const p=spawnSync(process.execPath,[script,...args],{encoding:"utf8",input:requests.map((q,i)=>JSON.stringify(pack(i,q))).join("\n")+"\n",timeout:60000});
  assert.ifError(p.error);assert.equal(p.status,0,p.stderr);
  return p.stdout.trim().split("\n").map(JSON.parse).map(r=>r.ok?decodeCheckpoint(JSON.stringify(r.payload)):r);
 };
 const first=run(["--durable-new",dir,"wire-a"],[{op:"status"},{op:"durableSubmit",index:1,input:{op:"target",target:8n}},{op:"slice",workBudget:0},{op:"status"},{op:"advance",target:9n}]);
 assert.equal(first[0].simulation.time,4n);assert.equal(first[1].status,"accepted");
 assert.equal(first[3].simulation.settled,false);assert.equal(first[4].ok,false);
 const second=run(["--durable-load",dir],[{op:"status"},{op:"durableReceipt",index:1},{op:"durableSave"},{op:"nativeSavePin",host:"native",nativeSaveId:"save-1"}]);
 assert.equal(second[0].simulation.time,8n);assert.deepEqual(second[1],first[1]);
 assert.equal(second[2].generation,2);assert.equal(second[3].generation,2);
}));
