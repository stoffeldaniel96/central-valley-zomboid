import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
import {serviceCapacity,settleInstitution} from "./institutional-capacity.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-institution-forces.json",import.meta.url));
const advance=(i,target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch);i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
function occurrences(i,kind,match){let after=0,out=[];while(true){const p=i.occurrences({kind,after,limit:100});for(const e of p.occurrences)if(match(e))out.push(i.occurrence({eventId:e.eventId}).occurrence);if(p.complete)break;after=p.next}return out}
const cap=1000000n;
test("institutional feedback conserves capacity points, verifies outcomes and clamps readiness",()=>{
 const p=policy.institutions.policies[0],site={id:"site",purpose:"retail"},c={places:[site],coordination:{obligations:policy.obligations,institutions:{policies:[p]}}},stocks=new Map([[ "institution."+p.id+".ready",600000n],["institution."+p.id+".impaired",400000n]]);
 const cycle={id:p.obligation,place:"site",at:1n,due:3n,roster:[{start:0n,end:100n}],fulfilled:[{start:0n,end:20n}],missed:[{start:20n,end:100n}],cancelled:[]},events=[{assessment:true,count:20n,evidence:{obligation:p.obligation,place:"site",openedAt:1n,deadline:3n,status:"fulfilled"}},{assessment:true,count:80n,evidence:{obligation:p.obligation,place:"site",openedAt:1n,deadline:3n,status:"missed"}}];
 const world={revision:1,resource:(r,id)=>({amount:stocks.get(id)}),resourceLastEvent:()=>null,events:(i,n)=>events.slice(i,i+n),commitResourceFlow:({inputs,outputs,causes})=>{assert.deepEqual(causes,[1,2]);for(const x of inputs)stocks.set(x.id,stocks.get(x.id)-x.amount);for(const x of outputs)stocks.set(x.id,stocks.get(x.id)+x.amount)}};
 assert.throws(()=>settleInstitution(world,c,cycle,[1]),/counts mismatch/);assert.throws(()=>settleInstitution(world,c,cycle,[1,1]),/assessment evidence/);
 settleInstitution(world,c,cycle,[1,2]);assert.equal(stocks.get("institution."+p.id+".ready"),0n);assert.equal([...stocks.values()].reduce((a,b)=>a+b,0n),cap);
 assert.equal(serviceCapacity(world,c,site,"checkout",1000n).capacity,100n);assert.equal(serviceCapacity(world,c,site,"encounter",1000n).capacity,1000n);
});
test("deadline staffing feedback persists and constrains real checkout/encounter service",()=>{
 const baseline=refineCompetitionCity(raw,city,policy),place=baseline.localActivity[0].places.find(p=>p.purpose==="retail"&&p.start===8);
 const data=geographyV1({...baseline,id:baseline.id+"-short-staff-fixture",regions:baseline.regions.map(r=>r.id===place.id?{...r,model:{...r.model,livingCapacity:100n}}:r)});
 assert.deepEqual(geographyV1(data),data);
 const i=new SimulatorInspector(data,{horizon:48}),read=()=>i.local({city}).institutions.find(x=>x.place===place.id);
 assert.equal(read().ready,600000n);advance(i,9);const cp=i.export();advance(i,10);
 assert.ok(read().ready<600000n);assert.equal(read().ready+read().impaired,cap);assert.ok(read().lastEvent);
 const change=i.occurrence({eventId:read().lastEvent}).occurrence;assert.ok(change.causes.length);assert.ok(change.causes.every(id=>i.occurrence({eventId:id}).occurrence.assessment));assert.equal(change.evidence.after,read().ready);
 const end=i.export();i.restore(cp);advance(i,10);assert.equal(i.export(),end);
 advance(i,20);
 const attempts=occurrences(i,"activity",e=>e.mechanism.id==="commerce.checkout-attempt").filter(o=>o.evidence.institution);assert.ok(attempts.length);
 for(const o of attempts){const x=o.evidence.institution;assert.ok(o.evidence.staffCapacity<=x.baseCapacity*x.throughput/cap);if(x.lastEvent!==null)assert.ok(o.causes.includes(x.lastEvent))}
 const encounters=occurrences(i,"interaction",e=>e.mechanism.id==="local.recreation.encounter").filter(o=>o.evidence.institution);assert.ok(encounters.length);
 for(const o of encounters){const x=o.evidence.institution;assert.ok(o.evidence.visitorCapacity<=x.baseCapacity*x.throughput/cap);if(x.lastEvent!==null)assert.ok(o.causes.includes(x.lastEvent))}
 assert.ok(i.feed({region:city,category:"institutions",limit:100}).rows.length);assert.equal(i.activity().worldTotal,39538223n);
 const state=i.local({city}).institutions;assert.ok(state.every(x=>x.ready+x.impaired===cap));i.fork({region:city,count:1});assert.deepEqual(i.local({city,branch:"knox"}).institutions,state);
 console.log("H6H-H institutional state "+JSON.stringify({shortStaff:read(),normal:state.filter(x=>x.place!==place.id),checkoutBatches:attempts.length,encounterBatches:encounters.length},(_,v)=>typeof v==="bigint"?String(v):v));
});
test("invalid or duplicate institutional channel bindings are rejected",()=>{
 const bad=structuredClone(policy);bad.institutions.policies[0].channels=["encounter"];assert.throws(()=>refineCompetitionCity(raw,city,bad),/institutional service channel/);
});
