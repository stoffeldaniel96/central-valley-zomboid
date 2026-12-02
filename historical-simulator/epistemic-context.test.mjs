import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessReport} from "./epistemic-context.mjs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-epistemic-forces.json",import.meta.url)),gate=policy.representatives.policies.find(p=>p.requiresReport).requiresReport;
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
const supply=(i,id)=>i.local({city}).organizations.supplies.find(s=>s.id===id);
const primary=i=>supply(i,"food-to-retail"),secondary=i=>supply(i,"supplemental-food-to-retail");
test("report admissibility distinguishes missing, wrong, direct, distant and stale reports",()=>{
 const r={topic:gate.topic,value:true,hops:1,at:25n,sourceEvent:10,heardEvent:20,from:42n};
 const check=(report,time=26n,sourceTime=2n)=>assessReport(gate,report,{time,sourceTime});
 assert.equal(check(null).reason,"unreported");assert.equal(check({...r,value:false}).reason,"reported-value");
 assert.equal(check({...r,hops:0}).reason,"transmission-depth");assert.equal(check({...r,hops:5}).reason,"transmission-depth");
 assert.equal(check(r).eligible,true);assert.equal(check(r,27n).reason,"stale-source");assert.throws(()=>check(r,24n),/chronology/);
});
test("received reports causally enable a second individual's delegated decision",()=>{
 const data=refineCompetitionCity(raw,city,policy);assert.deepEqual(geographyV1(data),data);
 const i=new SimulatorInspector(data,{horizon:48});advance(i,8);const cp=i.export();
 assert.equal(primary(i).accepted,false);assert.equal(secondary(i).accepted,false);assert.ok(i.local({city}).epistemic.every(x=>x.assessment.reason==="unreported"));
 advance(i,18);assert.equal(primary(i).accepted,true);assert.equal(secondary(i).accepted,true);
 const first=i.occurrence({eventId:primary(i).acceptanceEvent}).occurrence,second=i.occurrence({eventId:secondary(i).acceptanceEvent}).occurrence;
 const action=i.occurrence({eventId:second.causes[0]}).occurrence,k=action.evidence.decision.epistemic;
 assert.notEqual(first.evidence.authority.actor,second.evidence.authority.actor);
 assert.ok(i.local({city}).epistemic.some(x=>x.actor===second.evidence.authority.actor&&x.assessment.eligible));assert.equal(k.report.sourceEvent,first.eventId);assert.ok(k.report.hops>=1);assert.ok(k.eligible);assert.ok(action.causes.includes(k.report.sourceEvent)&&action.causes.includes(k.report.heardEvent));
 const received=i.occurrence({eventId:k.report.heardEvent}).occurrence;assert.equal(received.evidence.report.to,second.evidence.authority.actor);
 assert.ok(i.citizen({id:second.evidence.authority.actor}).social.flatMap(s=>s.reports).some(r=>r.topic===gate.topic&&r.heardEvent===k.report.heardEvent));
 assert.equal(i.activity().worldTotal,39538223n);const end=i.export();i.restore(cp);advance(i,18);assert.equal(i.export(),end);
 console.log("H6H-L2 epistemic decision "+JSON.stringify({primaryActor:first.evidence.authority.actor,secondaryActor:second.evidence.authority.actor,primaryAt:first.at,receivedAt:received.at,secondaryAt:second.at,sourceAge:k.sourceAge},(_,v)=>typeof v==="bigint"?String(v):v));
});
test("global approval alone does not authorize an uninformed individual",()=>{
 for(const mode of ["no-sharing","expired"]){
  const p=structuredClone(policy);if(mode==="no-sharing")p.social.policies.find(x=>x.purpose==="retail").shareReports=false;else p.representatives.policies.find(x=>x.requiresReport).requiresReport.maxSourceAge=0;
  const i=new SimulatorInspector(refineCompetitionCity(raw,city,p),{horizon:24});advance(i,18);assert.equal(primary(i).accepted,true);assert.equal(secondary(i).active,true);assert.equal(secondary(i).accepted,false,mode);
 }
 const p=structuredClone(policy);delete p.social;assert.throws(()=>refineCompetitionCity(raw,city,p),/require social provider/);
});
