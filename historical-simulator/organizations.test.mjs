import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-organization-forces.json",import.meta.url));
const advance=(i,target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch);i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
test("organizations have stable identities independent of access, staff and facility occupancy",()=>{
 const d=refineCompetitionCity(raw,city,policy);assert.deepEqual(geographyV1(d),d);
 const i=new SimulatorInspector(d,{horizon:48}),snapshot=(branch="ordinary")=>i.local({city,branch}).organizations,retail=()=>snapshot().organizations.find(o=>o.id==="retail-provider"),before=retail(),site=before.facilities[0].id;
 assert.equal(before.facilities.length,2);assert.ok(before.assigned>0n);
 i.organizationSignal({city,kind:"facility",id:site,active:false});const cp=i.export();advance(i,1);assert.ok(i.feed({region:city,category:"organizations",limit:100}).rows.some(r=>r.headline.includes("Facility")));advance(i,20);
 const after=retail();assert.equal(after.identity,before.identity);assert.equal(after.assigned,before.assigned);assert.equal(after.accessibleFacilities,1);assert.equal(after.facilities.find(f=>f.id===site).present,0n);assert.ok(after.facilities.find(f=>f.id===site).stocks.length);
 assert.ok(snapshot().supplies[0].active);
 const end=i.export();i.restore(cp);advance(i,20);assert.equal(i.export(),end);
 i.fork({region:city,count:1});assert.deepEqual(snapshot("knox"),snapshot());i.organizationSignal({branch:"knox",city,kind:"facility",id:site,active:true});advance(i,21,"knox");assert.equal(snapshot("knox").organizations.find(o=>o.id==="retail-provider").accessibleFacilities,2);assert.equal(retail().accessibleFacilities,1);
 assert.equal(i.activity().worldTotal,39538223n);
});
test("directed supply relationship blocks and restores actual resource flow without removing physical stock",()=>{
 const i=new SimulatorInspector(refineCompetitionCity(raw,city,policy),{horizon:48}),snapshot=()=>i.local({city}).organizations;
 i.organizationSignal({city,kind:"supply",id:"food-to-retail",active:false});advance(i,20);assert.equal(snapshot().supplies[0].active,false);assert.equal(i.activity({window:24}).summary.acquisitionRestocked,0n);
 i.organizationSignal({city,kind:"supply",id:"food-to-retail",active:true});advance(i,23);assert.equal(snapshot().supplies[0].active,true);
 assert.ok(i.activity({window:24}).summary.acquisitionRestocked>0n);
 let after=0,found=false;while(true){const p=i.occurrences({kind:"resource-flow",after,limit:100});for(const e of p.occurrences)if(e.mechanism.id==="commerce.restock"){const o=i.occurrence({eventId:e.eventId}).occurrence;assert.equal(o.evidence.supplyRelationship.id,"food-to-retail");assert.ok(o.causes.includes(snapshot().supplies[0].lastEvent));found=true}if(p.complete)break;after=p.next}assert.ok(found);
});
test("ambiguous facility operators and invalid supply links fail validation",()=>{
 const bad=structuredClone(policy);bad.organizations.organizations[0].purposes.push("retail");assert.throws(()=>refineCompetitionCity(raw,city,bad),/multiple operators/);
 const b=structuredClone(policy);b.organizations.supplies[0].supplier="missing";assert.throws(()=>refineCompetitionCity(raw,city,b),/supply relationship/);
});
