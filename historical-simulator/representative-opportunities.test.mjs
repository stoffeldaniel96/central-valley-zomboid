import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-representative-forces.json",import.meta.url));
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
const supply=i=>i.local({city}).organizations.supplies[0];
test("available individuals evaluate a role-bound opportunity and approve without fabricating delivery",()=>{
 const data=refineCompetitionCity(raw,city,policy);assert.deepEqual(geographyV1(data),data);
 const i=new SimulatorInspector(data,{horizon:48});assert.equal(supply(i).accepted,false);assert.equal(supply(i).active,true);
 advance(i,8);assert.equal(supply(i).accepted,false);const cp=i.export();
 advance(i,11);assert.equal(supply(i).accepted,true);
 const change=i.occurrence({eventId:supply(i).acceptanceEvent}).occurrence;
 assert.equal(change.evidence.customerAcceptance,true);assert.equal(change.evidence.source,"delegated-individual");
 const a=change.causes.map(id=>i.occurrence({eventId:id}).occurrence).find(o=>o.mechanism.id==="organization.authorized-action");
 assert.ok(a);assert.equal(a.roles[0].ranges[0].end-a.roles[0].ranges[0].start,1n);assert.equal(a.evidence.actor,change.evidence.authority.actor);assert.ok(a.evidence.decision.projection.eligible);assert.ok(a.evidence.decision.stock<a.evidence.decision.target);
 const end=i.export();i.restore(cp);advance(i,11);assert.equal(i.export(),end);
 assert.ok(i.activity({window:24}).summary.acquisitionRestocked>0n);assert.equal(i.activity().worldTotal,39538223n);
 i.organizationSignal({city,kind:"supply",id:"food-to-retail",active:false});advance(i,12);assert.equal(supply(i).active,false);assert.equal(supply(i).accepted,true);
 assert.equal(i.activity({window:1}).summary.acquisitionRestocked,0n);
});
test("external interruption prevents a new approval; no holder or force policy means no autonomous decision",()=>{
 const blocked=new SimulatorInspector(refineCompetitionCity(raw,city,policy),{horizon:24});blocked.organizationSignal({city,kind:"supply",id:"food-to-retail",active:false});advance(blocked,11);assert.equal(supply(blocked).accepted,false);assert.equal(supply(blocked).active,false);
 const absent=new SimulatorInspector(refineCompetitionCity(raw,city,policy),{horizon:24});for(const facility of policy.authority.roles.find(r=>r.role==="purchasing-representative").facilities)absent.organizationSignal({city,kind:"facility",id:facility,active:false});advance(absent,11);assert.equal(supply(absent).accepted,false);
 const high=structuredClone(policy);high.representatives.policies[0].motivation.activation[0].above=1;const refused=new SimulatorInspector(refineCompetitionCity(raw,city,high),{horizon:24});advance(refused,11);assert.equal(supply(refused).accepted,false);
});
