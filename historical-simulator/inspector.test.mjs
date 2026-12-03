import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {SimulatorInspector} from "./inspector.mjs";
import {createInspectorServer} from "./inspector-server.mjs";
import {parseGeography} from "./geography.mjs";
import {syntheticGeography} from "./geographic-inputs.mjs";
const make=()=>new SimulatorInspector(syntheticGeography(4,1000n),{horizon:48});
const advance=(i,branch,ticks)=>{let n=0;while(n<ticks){const r=i.advance({branch,ticks:ticks-n,budget:2048});n+=r.completed;if(r.complete)break}};
test("settled inspection, bounded work and deterministic bookmark continuation",()=>{
 const i=make();const initial=i.regions({region:"world"});
 assert.equal(initial.summary.total,4000n);
 const pending=i.advance({budget:1});assert.equal(pending.settled,false);assert.throws(()=>i.regions(),/Unsettled/);assert.throws(()=>i.export(),/Unsettled/);
 advance(i,"ordinary",6);i.mark("prefix");const saved=i.export();advance(i,"ordinary",8);const expected=i.export();
 i.rewind("prefix");assert.equal(i.export(),saved);advance(i,"ordinary",8);assert.equal(i.export(),expected);
 assert.throws(()=>i.ranges({generation:0}),/Stale/);
});
test("branch comparison, exact citizen trace and independent residue",()=>{
 const i=make(),leaf=i.metadata().regions.find(r=>r.model).id;
 advance(i,"ordinary",6);const before=i.regions({region:leaf});i.fork({region:leaf,count:"8"});
 assert.equal(i.compare().aligned,true);assert.equal(i.compare().prefix.time,6n);assert.equal(i.regions({branch:"knox",region:leaf}).summary.total,before.summary.total);
 advance(i,"knox",20);assert.equal(i.compare().aligned,false);advance(i,"ordinary",20);
 const comparison=i.compare();assert.equal(comparison.aligned,true);assert.equal(comparison.knox.summary.total,4000n);assert.ok(comparison.delta.reanimated>0n);
 let after=0,seed;do{const p=i.occurrences({branch:"knox",kind:"transition",after});seed=p.occurrences.find(e=>e.reason.includes("outbreak introduction"));after=p.next;if(p.complete)break}while(!seed);
 assert.ok(seed);const o=i.occurrence({branch:"knox",eventId:seed.eventId}).occurrence;
 const id=o.roles[0].ranges[0].start;let p=i.citizen({branch:"knox",id}),events=[...p.events];while(!p.complete){p=i.citizen({branch:"knox",id,after:p.next,revision:p.revision,generation:p.generation});events.push(...p.events)}
 assert.ok(p.recent);assert.equal(p.recent.eventId,events.at(-1).eventId);assert.ok(events.some(e=>e.eventId===seed.eventId));assert.ok(events.some(e=>e.kind==="transition"&&e.at>seed.at));
 let r=i.residue({branch:"knox",region:leaf,kind:"population-record"}),found=r.residue.find(x=>x.eventId===seed.eventId);
 while(!found&&!r.complete){r=i.residue({branch:"knox",region:leaf,kind:"population-record",after:r.next,revision:r.revision,generation:r.generation});found=r.residue.find(x=>x.eventId===seed.eventId)}
 assert.ok(found);assert.equal(i.trace({branch:"knox",region:leaf,id:found.id}).occurrence.eventId,seed.eventId);
 assert.throws(()=>i.residue({branch:"knox",region:leaf,after:1}),/unpinned/);
 const checkpoint=i.export();advance(i,"ordinary",5);advance(i,"knox",5);const continued=i.export();i.restore(checkpoint);advance(i,"ordinary",5);advance(i,"knox",5);assert.equal(i.export(),continued);
});
test("California population controls, bounded range pages and route stock inspection",()=>{
 const d=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),i=new SimulatorInspector(d,{horizon:24});
 assert.equal(i.regions().summary.total,39538223n);const t=i.regions({region:"turlock"});assert.equal(t.summary.total,72740n);assert.equal(t.groups["geography.adults"],54702n);assert.equal(t.groups["geography.minors"],18038n);
 const a=i.ranges({region:"turlock",limit:1});assert.equal(a.ranges.length,1);const b=i.ranges({region:"turlock",limit:1,after:a.next,revision:a.revision,generation:a.generation});assert.equal(b.ranges.length,1);assert.notEqual(a.ranges[0].start,b.ranges[0].start);
 assert.ok(i.routes({region:"turlock"}).routes.length);assert.equal(i.capacity().audit.total,39538223n);
 advance(i,"ordinary",6);i.fork({region:"turlock",count:8});advance(i,"knox",12);
 const routes=i.routes({branch:"knox",region:"turlock"});assert.ok(routes.routes.every(r=>r.lanes.every(l=>l.food>=0n&&l.summary.total>=0n)));
 assert.equal(i.regions({branch:"knox"}).summary.total,39538223n);
});
test("local HTTP API, authorization, static assets and checkpoint round trip",async()=>{
 const i=make(),s=createInspectorServer(i);await new Promise(resolve=>s.listen(0,"127.0.0.1",resolve));const url="http://127.0.0.1:"+s.address().port;
 try{
  const request=(path,opts)=>fetch(url+path,opts);
  assert.equal((await request("/")).status,200);assert.match(await (await request("/app.js")).text(),/renderView/);assert.equal((await request("/style.css")).status,200);assert.equal((await request("/missing")).status,404);
  assert.equal((await request("/api/status",{headers:{origin:"https://example.org"}})).status,403);
  const {token}=await (await request("/api/session")).json();const post=(path,body,auth=token)=>request("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json","X-Inspector-Token":auth},body:JSON.stringify(body)});
  assert.equal((await post("advance",{ticks:1},"bad")).status,403);
  assert.equal((await post("advance",{ticks:6})).status,200);
  const region=await (await request("/api/region?region=world")).json();assert.equal(region.summary.total,"4000");
  const evidence=await (await request("/api/citizen-history?id=0&indexBudget=1&limit=1")).json();assert.equal(evidence.profile.identity.ordinal,"0");assert.ok(evidence.page.cursor);const continued=await (await request("/api/citizen-history?id=0&cursor="+encodeURIComponent(evidence.page.cursor))).json();assert.equal(continued.page.after,evidence.page.next);assert.equal((await request("/api/citizen-history?id=1&cursor="+encodeURIComponent(evidence.page.cursor))).status,400);
  const encoded=await (await request("/api/checkpoint")).json();assert.equal(typeof encoded,"string");
  assert.equal((await post("advance",{ticks:1})).status,200);assert.equal((await post("restore",{encoded})).status,200);
  assert.equal(await (await request("/api/checkpoint")).json(),encoded);
  assert.equal((await post("restore",{encoded:"invalid"})).status,400);
 }finally{await new Promise((resolve,reject)=>s.close(e=>e?reject(e):resolve()))}
});

test("extend a completed branch, preserve history and restore different horizons",()=>{
 const d=syntheticGeography(4,1000n),i=new SimulatorInspector(d,{horizon:6}),leaf=i.metadata().regions.find(r=>r.model).id;
 advance(i,"ordinary",3);i.fork({region:leaf,count:8});advance(i,"ordinary",3);advance(i,"knox",3);
 const before=i.status();assert.ok(before.branches.every(b=>b.complete));const checkpoint=i.export();i.mark("six");
 i.extend({ticks:6});assert.equal(i.status().horizon,12);assert.ok(i.status().branches.every(b=>!b.complete&&b.time===6n));
 assert.equal(i.status().branches[1].events,before.branches[1].events);
 advance(i,"ordinary",6);advance(i,"knox",6);const continued=i.export();i.restore(checkpoint);assert.equal(i.status().horizon,6);i.extend({ticks:6});advance(i,"ordinary",6);advance(i,"knox",6);assert.equal(i.export(),continued);
 i.rewind("six");assert.equal(i.status().horizon,6);
 const old=i.regions();i.reset({horizon:24});assert.equal(i.status().branches.length,1);assert.equal(i.status().branches[0].time,0n);assert.equal(i.status().marks.length,0);assert.throws(()=>i.ranges({generation:old.generation}),/Stale/);
});
test("activity reflects committed participants, conservation, windows and restore",()=>{
 const i=make();let a=i.activity();assert.equal(a.present+a.transit,a.worldTotal);assert.equal(a.summary.events,0);assert.equal(a.summary.meals,0n);
 advance(i,"ordinary",12);a=i.activity({window:12});assert.equal(a.present+a.transit,4000n);assert.ok(a.summary.meals>0n);assert.ok(a.summary.work>0n);assert.ok(a.summary.departures>0n);assert.ok(a.summary.arrivals>0n);
 const recent=i.activity({window:1});assert.ok(recent.summary.events<=a.summary.events);assert.equal(recent.from,recent.through);assert.equal(recent.coverage.connectedAreas,4);
 const checkpoint=i.export();advance(i,"ordinary",5);i.activity();i.restore(checkpoint);const restored=i.activity({window:12});assert.deepEqual(restored.rows,a.rows);assert.deepEqual(restored.routes,a.routes);
 const leaves=i.metadata().regions.filter(r=>r.model);i.fork({region:leaves[0].id,count:8});advance(i,"knox",12);const k=i.activity({branch:"knox",window:12});assert.ok(k.rows.some(r=>r.affected>0n));assert.ok(k.summary.interactions>0n);assert.equal(k.present+k.transit,k.worldTotal);
});
test("bundled map covers all 58 authored counties with no fictional subdivisions",()=>{
 const d=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),map=JSON.parse(readFileSync(new URL("./inspector-ui/california-map.json",import.meta.url),"utf8"));
 assert.equal(map.dataset,d.id);assert.deepEqual(map.features.map(f=>f.id).sort(),d.regions.filter(r=>r.kind==="county").map(r=>r.id).sort());assert.deepEqual(map.points.map(p=>p.id).sort(),["modesto","turlock"]);assert.ok(map.features.every(f=>f.polygons.length>0));
});
