import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import { geographyV1, geographyAudit, stringifyGeography, parseGeography } from "./geography.mjs";
import { syntheticGeography,californiaPopulation2020 } from "./geographic-inputs.mjs";
import { makeGeographicRegistry,startGeographic,forkGeographicKnox,geographicSnapshot } from "./geographic-world.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
const finish=(run,budget=10000)=>{let attempts=0;while(!run.status().complete){run.advance({budget});assert.ok(++attempts<100000)}return run};
const stages=[{id:"prefix",at:6n},{id:"playable",at:24n,playable:true}];
const first="district.000000";
const fresh=()=>syntheticGeography(4,100n);
const pair=()=>{const data=fresh(),ordinary=startGeographic(data,{stages});ordinary.advance();return {data,ordinary,knox:forkGeographicKnox(ordinary,{region:first,count:8,playableAt:24n})}};
test("versioned input rejects inconsistent populations, provenance, routes and models",()=>{
 for(const mutate of [d=>d.version=2,d=>d.regions[0].population++,d=>d.regions[1].populationSource="absent",d=>d.connections[0].to="world",d=>d.connections.push({...d.connections[0],id:"duplicate-edge"}),d=>d.regions[1].model.foodWorkers=1000,d=>d.regions[1].parent=d.regions[1].id,d=>d.regions[1].id=d.regions[2].id,d=>d.referenceDate="2020-02-31",d=>d.policy.mealReserve=100,d=>d.regions[1].population=Number.MAX_SAFE_INTEGER+1]){
  const d=fresh();mutate(d);assert.throws(()=>geographyV1(d),/Geography v1/);
 }
 const d=fresh(),normalized=geographyV1(d);d.regions.reverse();d.connections.reverse();d.sources.reverse();assert.deepEqual(geographyV1(d),normalized);
});
test("Census controls conserve municipality, county and statewide counts without double allocation",()=>{
 const d=californiaPopulation2020(),audit=geographyAudit(d),run=startGeographic(d),w=run.world;
 assert.equal(audit.population,39538223n);assert.equal(audit.leaves,4);assert.equal(audit.assumedModels,4);assert.equal(audit.assumedConnections,2);
 assert.equal(w.summary("turlock").total,72740n);assert.equal(w.summary("modesto").total,218464n);assert.equal(w.summary("us-ca-06099").total,552878n);assert.equal(w.summary("us-ca").total,39538223n);assert.equal(w.total,39538223n);
 assert.equal(w.summary("stanislaus-remainder").total,261674n);assert.equal(w.summary("california-remainder").total,38985345n);
 assert.equal(w.eventCount,0);
});
test("ordinary world, cargo, travel and causal archive share one authoritative population",()=>{
 const {ordinary}=pair();finish(ordinary);const w=ordinary.world,s=geographicSnapshot(ordinary),events=w.events();
 assert.equal(s.total,400n);assert.equal(s.totals.reanimated,0n);assert.ok(!condition(w,"outbreak"));
 const departures=events.filter(e=>e.reason==="Resolved geographic departure"),arrivals=events.filter(e=>e.reason==="Resolved geographic arrival");
 assert.ok(departures.length&&arrivals.length);
 for(const e of arrivals){assert.ok(e.causes.some(id=>events[id-1].reason==="Resolved geographic departure"));assert.ok(e.at-e.evidence.departedAt>=2n)}
 const cargo=events.find(e=>e.reason==="Resolved shipment arrival");assert.ok(cargo);assert.ok(cargo.causes.some(id=>events[id-1].reason==="Resolved shipment dispatch"));
 assert.ok(events.some(e=>e.reason==="Resolved local food production"));assert.ok(events.some(e=>e.reason==="Resolved carried travel food"));assert.ok(events.some(e=>e.reason==="Resolved arrival of carried food"));
 assert.ok(ordinary.history.available({site:"record."+first,kind:"movement-record"}).residue.length);
 let end=0n;for(const r of w.ownershipRanges()){assert.equal(r.start,end);end=r.end}assert.equal(end,w.total);
});
const condition=(w,id)=>w.condition("world",id).value;
test("Knox fork preserves common prefix, evolves exact identities, records institution activity and residue",()=>{
 const {ordinary,knox}=pair(),prefix=ordinary.world.events();assert.deepEqual(knox.world.events(),prefix);finish(knox);
 const w=knox.world,s=geographicSnapshot(knox),events=w.events(),seed=events.find(e=>e.reason==="Explicit fictional geographic outbreak introduction");
 assert.equal(s.total,400n);assert.ok(s.totals.reanimated>0n);assert.equal(seed.count,8n);assert.ok(condition(w,"outbreak"));
 assert.ok(events.some(e=>e.reason==="Observed geographic emergency"));assert.ok(events.some(e=>e.reason==="Resolved emergency institutional service"));assert.ok(events.some(e=>e.kind==="interaction"));
 assert.ok(knox.history.available({site:"record."+first,kind:"population-record"}).residue.length);
 const id=seed.effects[0].ranges[0].start;assert.ok(w.entityHistory(id).some(e=>e.to==="reanimated"));
 assert.ok(!events.some(e=>e.created?.length));assert.deepEqual(w.events(0,prefix.length),prefix);
});
test("geographic restore, input-order determinism and bounded advancement",()=>{
 const {data,knox}=pair();knox.advance({budget:17});
 const registry=makeGeographicRegistry(data),restored=HistoricalRun.restore({registry,checkpoint:decodeCheckpoint(encodeCheckpoint(knox.checkpoint()))});
 finish(knox);finish(restored,3);assert.equal(encodeCheckpoint(restored.checkpoint()),encodeCheckpoint(knox.checkpoint()));
 const changed=structuredClone(data);changed.regions[1].model.foodTarget++;
 assert.throws(()=>HistoricalRun.restore({registry:makeGeographicRegistry(changed),checkpoint:knox.checkpoint()}),/Geographic dataset mismatch/);
});
test("directed route closure delays existing travelers and cargo without duplicate arrivals",()=>{
 const d=fresh(),r=startGeographic(d,{stages:[{id:"start",at:3n},{id:"end",at:10n}]});r.advance();
 const child=r.fork({branch:"closure",stages:[{id:"closed",at:6n},{id:"open",at:10n}],signals:[
 {rule:"geo.road",key:"close",at:4n,priority:-2000,payload:{route:"ring.0",open:false}},
 {rule:"geo.road",key:"open",at:7n,priority:-2000,payload:{route:"ring.0",open:true}}]});
 child.advance();assert.ok(child.world.summary("travel.people.ring.0").total>0n);assert.ok(!child.world.events().some(e=>e.reason==="Resolved geographic arrival"&&e.evidence.route==="ring.0"));
 finish(child);assert.ok(child.world.events().some(e=>e.reason==="Resolved geographic arrival"&&e.evidence.route==="ring.0"&&e.at===7n));assert.equal(child.world.total,400n);
});

test("authored statewide JSON reconciles all counties and persistent Turlock age cohorts",()=>{
 const d=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),audit=geographyAudit(d);
 assert.deepEqual(parseGeography(stringifyGeography(d)),d);
 assert.equal(d.regions.filter(r=>r.kind==="county").length,58);assert.equal(audit.leaves,60);assert.equal(audit.population,39538223n);assert.equal(audit.demographicPopulation,72740n);
 const r=startGeographic(d),w=r.world,size=rs=>rs.reduce((n,x)=>n+x.end-x.start,0n);
 assert.equal(w.total,39538223n);assert.equal(w.summary("us-ca-06099").total,552878n);assert.equal(w.summary("turlock").total,72740n);
 assert.equal(size(w.groupRanges("geography.adults",{region:"turlock"})),54702n);assert.equal(size(w.groupRanges("geography.minors",{region:"turlock"})),18038n);
 const minors=w.groupRanges("geography.minors",{region:"turlock"});for(const role of ["geography.food-workers","geography.service-workers"])for(const a of w.groupRanges(role,{region:"turlock"}))assert.ok(minors.every(b=>a.end<=b.start||a.start>=b.end));
 const invalid=structuredClone(d);invalid.regions.find(r=>r.id==="turlock").demographics.adults=1n;assert.throws(()=>geographyV1(invalid),/inconsistent model/);
});
