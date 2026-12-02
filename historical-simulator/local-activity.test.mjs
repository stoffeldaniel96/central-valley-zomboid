import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineLocalCity} from "./local-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
import {startGeographic,makeGeographicRegistry} from "./geographic-world.mjs";
import {homeGroup,roleGroup} from "./local-activity.mjs";
const base=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8"));
const data=refineLocalCity(base);
function advance(i,branch,target){
 while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){
  const s=i.status().branches.find(b=>b.branch===branch);i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});
 }
}
test("local contract preserves city demographics and allocates no extra citizens",()=>{
 const d=geographyV1(data),c=d.localActivity[0],city=d.regions.find(r=>r.id===c.city),homes=c.homes.map(h=>d.regions.find(r=>r.id===h));
 assert.equal(city.population,72740n);assert.equal(homes.reduce((n,r)=>n+r.population,0n),city.population);
 assert.equal(homes.reduce((n,r)=>n+r.demographics.adults,0n),54702n);
 assert.equal(d.regions.find(r=>r.id==="world").population,39538223n);
 assert.throws(()=>geographyV1({...d,localActivity:[{...c,homes:[c.homes[0],c.homes[0]]}]}),/Invalid local/);
});
test("actual daily activity, exact returns, ordinary encounters, finite food and deterministic restore",()=>{
 const i=new SimulatorInspector(data,{horizon:48}),c=data.localActivity[0],city=c.city;
 const before=i.local({city});assert.equal(before.citySummary.total,72740n);assert.equal(before.homes.reduce((n,h)=>n+h.atHome,0n),72740n);
 advance(i,"ordinary",7);let s=i.local({city});assert.ok(s.lanes.reduce((n,l)=>n+l.present,0n)>30000n);assert.equal(s.places.find(p=>p.purpose==="school").present,0n);
 advance(i,"ordinary",8);s=i.local({city});const school=s.places.find(p=>p.purpose==="school");assert.ok(school.visitorPresent>10000n);assert.ok(school.staffPresent>0n);assert.ok(school.activity.school>10000n);assert.ok(school.activity.ordinaryEncounters>0n);assert.ok(s.places.find(p=>p.purpose==="food-work").staffPresent>15000n);
 const ranges=i.ranges({region:school.id,limit:10}).ranges;const student=ranges.find(r=>r.end>r.start);const id=student.start;const citizen=i.citizen({id});assert.ok(citizen.local.home);assert.equal(citizen.entity.region,school.id);assert.ok(citizen.local.assignments.some(a=>a.place===school.id));
 const checkpoint=i.export();advance(i,"ordinary",18);s=i.local({city});assert.ok(s.places.find(p=>p.purpose==="retail").activity.shopping>0n);advance(i,"ordinary",23);s=i.local({city});assert.ok(s.places.find(p=>p.purpose==="recreation").activity.leisure>0n);assert.ok(s.homes.reduce((n,h)=>n+h.atHome,0n)>70000n);
 assert.ok(i.citizen({id}).entity.region===citizen.local.home||i.citizen({id}).entity.region.startsWith("travel."));
 const a=i.activity({window:24});assert.equal(a.present+a.transit,39538223n);assert.ok(a.summary.attendance>0n&&a.summary.school>0n&&a.summary.shopping>0n&&a.summary.leisure>0n);
 assert.equal(i.regions().summary.counts.dead??0n,0n);
 const final=i.export();i.restore(checkpoint);advance(i,"ordinary",23);assert.equal(i.export(),final);
});
test("Knox fork in a detailed city preserves identities and uses actual co-location",()=>{
 const i=new SimulatorInspector(data,{horizon:24}),c=data.localActivity[0];advance(i,"ordinary",8);
 i.fork({region:c.city,count:12});advance(i,"knox",16);const a=i.activity({branch:"knox",window:16}),s=i.local({branch:"knox",city:c.city});
 assert.equal(a.present+a.transit,39538223n);assert.ok(s.citySummary.counts.reanimated>0n||s.citySummary.counts.ill>0n||s.citySummary.counts["infected-corpse"]>0n);assert.ok(a.summary.interactions>0n);
 assert.equal(i.regions({branch:"ordinary"}).summary.counts.incubating??0n,0n);
});
