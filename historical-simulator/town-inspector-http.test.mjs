import test from "node:test";
import assert from "node:assert/strict";
import {createInspectorServer} from "./inspector-server.mjs";
test("connected town HTTP laboratory, session protection, bounded reads and interventions",async()=>{
 const s=createInspectorServer({});await new Promise(resolve=>s.listen(0,"127.0.0.1",resolve));const url="http://127.0.0.1:"+s.address().port;
 try{
  const get=async path=>{const r=await fetch(url+path);assert.equal(r.status,200);return r.json()};
  const html=await fetch(url+"/town");assert.equal(html.status,200);assert.match(await html.text(),/Connected town laboratory/);
  const js=await fetch(url+"/town.js");assert.equal(js.status,200);assert.match(await js.text(),/town-citizen-history/);
  const {token}=await get("/api/session");
  const post=(name,body,authorized=true)=>fetch(url+"/api/"+name,{method:"POST",headers:{"Content-Type":"application/json",...(authorized?{"x-inspector-token":token}:{})},body:JSON.stringify(body)});
  assert.equal((await post("town-reset",{},false)).status,403);
  const initial=await get("/api/town-status");assert.equal(initial.time,"0");
  let r=await post("town-advance",{target:24,budget:100000,generation:initial.generation,revision:initial.revision});assert.equal(r.status,200);const advanced=await r.json();assert.equal(advanced.time,"24");assert.equal(advanced.settled,true);
  const h=await get("/api/town-household?id=home-000");assert.equal(h.household.members[0].ordinal,"0");
  const p=await get("/api/town-citizen-history?id=0&limit=1");assert.equal(p.profile.identity.ordinal,"0");
  assert.equal((await get("/api/town-occurrence?eventId="+p.page.rows[0].eventId)).occurrence.eventId,p.page.rows[0].eventId);
  const full=await get("/api/town-citizen-history?id=0&limit=100&indexBudget=10000&scan=10000"),direct=full.page.rows.find(row=>row.roles.length);
  assert.ok(direct);const explanation=await get("/api/town-decision-explanation?id=0&eventId="+direct.eventId+"&revision="+advanced.revision);
  assert.equal(explanation.explanation.classification,"recorded-occurrence-context-only");assert.equal(explanation.explanation.selected,null);
  r=await post("town-corridor",{open:false,generation:advanced.generation,revision:advanced.revision});assert.equal(r.status,200);assert.equal((await r.json()).corridorOpen,false);
  assert.equal((await fetch(url+"/api/town-household?id=home-000&revision="+advanced.revision)).status,400);
 }finally{await new Promise(resolve=>s.close(resolve))}
});
