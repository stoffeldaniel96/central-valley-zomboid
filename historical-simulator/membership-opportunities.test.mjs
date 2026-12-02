import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-membership-forces.json",import.meta.url));
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
const roles=i=>i.local({city}).authority.filter(a=>a.role==="purchasing-representative");
test("role appointments require independently eligible approvers and candidate, and persist through replay",()=>{
 const data=refineCompetitionCity(raw,city,policy);assert.deepEqual(geographyV1(data),data);
 const i=new SimulatorInspector(data,{horizon:48});assert.ok(roles(i).every(a=>a.holders.length===2));advance(i,8);const cp=i.export();advance(i,12);
 const r=roles(i);assert.ok(r.every(a=>a.holders.length===3));
 for(const a of r){
  const o=i.occurrence({eventId:a.lastMembershipEvent}).occurrence,e=o.evidence;assert.equal(e.action,"appoint");assert.equal(e.approvers.length,2);assert.equal(e.quorum,2);
  assert.equal(new Set(e.approvers).size,2);assert.ok(!e.approvers.includes(e.subject));assert.ok(e.decision.approvers.every(x=>x.projection.eligible));assert.equal(e.decision.candidate.id,e.subject);assert.ok(e.decision.candidate.projection.eligible);
  assert.equal(o.roles.find(x=>x.key==="instructor").ranges.reduce((n,r)=>n+r.end-r.start,0n),2n);
  assert.ok(i.citizen({id:e.subject}).authority.some(x=>x.role===a.role&&x.available));
  const pin=i.local({city}),before=i.export(),request={actor:e.approvers[0],subject:e.subject,organization:a.organization,role:a.role,facility:a.facility,action:"revoke"};
  assert.throws(()=>i.authorizedRoleChange({city,generation:pin.generation,revision:pin.revision,request}),/approvers/);assert.equal(i.export(),before);
  assert.throws(()=>i.authorizedRoleChange({city,generation:pin.generation,revision:pin.revision,request:{...request,approvers:[e.approvers[0],e.approvers[0]]}}),/approvers/);assert.equal(i.export(),before);
 }
 const end=i.export();i.restore(cp);advance(i,12);assert.equal(i.export(),end);assert.equal(i.activity().worldTotal,39538223n);
 console.log("H6H-M2/M3 independently authorized appointments "+JSON.stringify(r.map(a=>({facility:a.facility,holders:a.holders.length,event:a.lastMembershipEvent}))));
});
test("a vacancy does not force appointment without independently eligible parties",()=>{
 for(const party of ["approver","candidate"]){
  const p=structuredClone(policy);p.membership.policies[0][party].motivation.activation[0].above=1;
  const i=new SimulatorInspector(refineCompetitionCity(raw,city,p),{horizon:24});advance(i,12);assert.ok(roles(i).every(a=>a.holders.length===2&&a.lastMembershipEvent===null),party);
 }
});
