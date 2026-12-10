import assert from "node:assert/strict";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir=mkdtempSync(join(tmpdir(),"historical-host-"));
const script=fileURLToPath(new URL("./host-service.node.mjs",import.meta.url));
const path=join(dir,"host.json");
function run(args,requests){
  const r=spawnSync(process.execPath,[script,...args],{encoding:"utf8",input:requests.map(q=>JSON.stringify(q)).join("\n")+"\n",timeout:30000});
  assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
  const lines=r.stdout.trim().split("\n").map(JSON.parse);
  assert.equal(lines.length,requests.length);
  for(let i=0;i<lines.length;i++)assert.equal(lines[i].id,requests[i].id);
  return lines;
}
try{
  const [status,events,invalid,saved]=run([],[
    {id:1,op:"status"},{id:2,op:"events",after:0,limit:1},{id:3,op:"invalid"},{id:4,op:"save",path}
  ]);
  assert.equal(status.ok,true);assert.equal(status.result.time,"4");assert.equal(events.ok,true);
  assert.equal(events.result.events[0].id,1);assert.equal(invalid.ok,false);assert.equal(saved.ok,true);
  const [restored,advanced,history]=run(["--load",path],[{id:5,op:"status"},{id:6,op:"advance",target:"8"},{id:7,op:"events",after:0,limit:100}]);
  assert.deepEqual(restored.result,status.result);assert.equal(advanced.ok,true);assert.equal(history.ok,true);assert.equal(history.result.time,"8");
  const packed=(id,q)=>({id,version:2,payload:JSON.parse(encodeCheckpoint(q))});
  const unpack=r=>decodeCheckpoint(JSON.stringify(r.payload));
  const results=run([],[
    packed(8,{op:"status"}),packed(9,{op:"requestThrough",target:9007199254740993n}),
    packed(10,{op:"slice",workBudget:0}),packed(11,{op:"status"}),
    packed(12,{op:"events"}),{id:13,version:99,op:"status"}
  ]);
  assert.equal(unpack(results[0]).time,4n);
  assert.deepEqual(unpack(results[1]).pending,[9007199254740993n]);
  assert.equal(unpack(results[2]).admission.admitted,0);
  assert.equal(unpack(results[3]).tickDebt,9007199254740989n);
  assert.equal(unpack(results[3]).revision,null);
  assert.equal(results[4].ok,false);assert.equal(results[5].ok,false);
  const [ib,tb]=run([],[packed(14,{op:"inquiryBasis"}),packed(15,{op:"timelineBasis"})]);
  assert.equal(ib.ok,true);assert.equal(tb.ok,true);
  const timelineBasis=unpack(tb),inquiryBasis=unpack(ib);
  const request={version:1,id:"render",basis:timelineBasis,boundaries:[timelineBasis.time],scope:{regions:["world"]}};
  const output=run([],[
    packed(16,{op:"inquiry",request:{version:1,id:"history",mode:"committed-history",basis:inquiryBasis},options:{workBudget:1}}),
    packed(17,{op:"previewStart",request,options:{workBudget:1}}),
    packed(18,{op:"previewSlice",id:"render"}),
    packed(19,{op:"previewSlice",id:"render"}),
    packed(20,{op:"previewFrames",id:"render"}),
    packed(21,{op:"status"}),
    packed(22,{op:"previewDrop",id:"render"})
  ]);
  assert.ok(output.every(x=>x.ok),JSON.stringify(output));
  assert.equal(unpack(output[0]).results.length,1);
  const rendered=unpack(output[4]);assert.equal(rendered.complete,true);assert.equal(rendered.frames.length,1);
  assert.equal(rendered.frames[0].time,4n);assert.equal(rendered.authority,"conditional-branch");
  assert.equal(unpack(output[5]).time,4n);assert.equal(unpack(output[6]).dropped,true);
  console.log("Native host JSON-lines v1/v2, errors, exact demand, save, restore, inquiries and isolated preview passed");
}finally{rmSync(dir,{recursive:true,force:true})}
