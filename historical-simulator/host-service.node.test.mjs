import assert from "node:assert/strict";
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
  console.log("Native host JSON-lines, errors, save, restore and continuation passed");
}finally{rmSync(dir,{recursive:true,force:true})}
