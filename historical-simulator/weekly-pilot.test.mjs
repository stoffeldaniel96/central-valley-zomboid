import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8"));
const data=refineWeeklyCity(raw),city="turlock";
const advance=(i,target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch);const a=i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});if(a.complete&&Number(a.time)<target)throw Error("Horizon reached")}};
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0n);
test("weekly profile retains sourced housing and demography, unique destinations and real school references",()=>{
 const c=data.localActivity[0];assert.equal(c.version,2);assert.equal(c.homes.length,8);assert.equal(c.places.length,20);
 const schools=c.places.filter(p=>p.purpose==="school");assert.equal(schools.length,12);assert.ok(schools.every(p=>p.reference&&p.days.length===5));
 assert.equal(new Set(c.places.map(p=>p.id)).size,20);assert.deepEqual(geographyV1(data),data);
 const homes=data.regions.filter(r=>c.homes.includes(r.id));assert.equal(sum(homes,r=>r.population),72740n);assert.equal(sum(homes,r=>r.demographics.adults),54702n);assert.equal(sum(homes,r=>r.demographics.occupiedHousing),24163n);assert.equal(sum(homes,r=>r.demographics.groupQuarters),1979n);
 assert.throws(()=>geographyV1({...data,localActivity:[{...c,places:c.places.map((p,i)=>i===0?{...p,days:[9]}:p)}]}),/Invalid local/);
});
test("persistent household partition, exact members, staggered departures and checkpoint replay",()=>{
 const i=new SimulatorInspector(data,{horizon:36}),initial=i.local({city});assert.equal(sum(initial.homes,h=>h.households.households),24163n);assert.equal(sum(initial.homes,h=>h.households.householdPopulation),70761n);assert.equal(sum(initial.homes,h=>h.households.groupQuarters),1979n);
 const home=initial.homes[0].id,p=i.households({home,limit:2});assert.equal(p.households.length,2);assert.equal(p.next,2n);
 const q=i.households({home,after:p.next,limit:2});assert.notEqual(p.households[0].id,q.households[0].id);
 const hh=p.households[0],id=hh.members[0].ordinal;assert.equal(i.citizen({id}).household.id,hh.id);assert.ok(hh.members.some(m=>m.age==="adult"));
 advance(i,6);const early=i.local({city});assert.ok(sum(early.lanes,l=>l.present)>0n);
 assert.equal(early.places.filter(p=>p.purpose==="school").reduce((n,p)=>n+p.present,0n),0n);
 advance(i,9);const a=i.local({city});assert.ok(sum(a.places.filter(p=>p.purpose==="school"),p=>p.visitorPresent)>9000n);assert.ok(a.places.filter(p=>p.purpose==="school"&&p.present>0n).length>=10);
 assert.equal(i.citizen({id}).household.id,hh.id);assert.deepEqual(i.households({home,limit:1}).households[0].members.map(m=>m.ordinal),hh.members.map(m=>m.ordinal));
 const cp=i.export();advance(i,23);const b=i.local({city});assert.ok(sum(b.places,p=>p.activity.shopping)>0n);assert.ok(sum(b.places,p=>p.activity.leisure)>0n);
 assert.equal(i.activity().present+i.activity().transit,39538223n);assert.equal(i.regions().summary.counts.dead??0n,0n);
 const result=i.export();i.restore(cp);advance(i,23);assert.equal(i.export(),result);
});
test("weekly schedules differ by destination and weekday; no extra identities",()=>{
 const i=new SimulatorInspector(data,{horizon:48});advance(i,9);const mon=i.local({city});advance(i,33);const tue=i.local({city});
 assert.equal(mon.weekday,0);assert.equal(tue.weekday,1);
 const alternate=mon.places.find(p=>p.id.endsWith("service-b"));assert.equal(alternate.present,0n);
 // Late shift departs at phase 9 on Tuesday and arrives phase 10.
 advance(i,34);const shifted=i.local({city});assert.ok(shifted.places.find(p=>p.id===alternate.id).staffPresent>0n);
 assert.equal(i.activity().worldTotal,39538223n);
});
