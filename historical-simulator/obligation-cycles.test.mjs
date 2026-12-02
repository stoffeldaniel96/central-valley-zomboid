import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ObligationCycles} from "./obligation-cycles.mjs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const r=(start,end)=>({start:BigInt(start),end:BigInt(end)}),sum=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
test("deadline accounting distinguishes exact fulfillment, nonfulfillment and cancellation",()=>{
 const c=new ObligationCycles();c.open({id:"duty",place:"site",at:1n,due:3n,ranges:[r(0,100)]});
 c.credit({place:"elsewhere",eventId:1,at:2n,ranges:[r(0,100)]});
 c.credit({place:"site",eventId:2,at:2n,ranges:[r(0,40)]});
 c.credit({place:"site",eventId:3,at:2n,ranges:[r(20,60)]});
 c.credit({place:"site",eventId:4,at:4n,ranges:[r(60,100)]});
 const s=c.checkpoint(),d=new ObligationCycles().restore(s,{time:2n,eventCount:3,policies:[{id:"duty",purpose:"work",deadlineOffset:2}],places:[{id:"site",purpose:"work"}],identityLimit:100n});
 assert.deepEqual(d.checkpoint(),s);assert.deepEqual(d.settle(2n,{living:()=>[r(0,90)]}),[]);
 const [o]=d.settle(3n,{living:()=>[r(0,90)]});assert.equal(sum(o.fulfilled),60n);assert.equal(sum(o.missed),30n);assert.equal(sum(o.cancelled),10n);assert.deepEqual(o.causes,[2,3]);assert.deepEqual(d.checkpoint(),[]);
});
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-obligation-forces.json",import.meta.url));
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
function assessments(i,tick){let after=0,out=[];while(true){const p=i.occurrences({kind:"activity",after,limit:100});for(const e of p.occurrences)if(e.at===BigInt(tick)&&e.mechanism.id.startsWith("obligation."))out.push(i.occurrence({eventId:e.eventId}).occurrence);if(p.complete)break;after=p.next}return out}
test("missed attendance changes persistent arrears and is not exported as a conscious experience",()=>{
 const baseline=refineCompetitionCity(raw,city,policy),site=baseline.localActivity[0].places.find(p=>p.purpose==="service-work"&&p.start===7);
 // Constrain actual service capacity to make nonfulfillment observable.
 const d=geographyV1({...baseline,id:baseline.id+"-capacity-fixture",regions:baseline.regions.map(r=>r.id===site.id?{...r,model:{...r.model,livingCapacity:1000n}}:r)});
 const i=new SimulatorInspector(d,{horizon:48});advance(i,7);
 const pending=i.local({city}).obligationCycles.find(p=>p.place===site.id);assert.ok(pending&&pending.roster>1000n);assert.equal(pending.credited,0n);
 const cp=i.export();advance(i,8);assert.ok(i.local({city}).obligationCycles.find(p=>p.place===site.id).credited>0n);
 advance(i,9);const a=assessments(i,9).filter(o=>o.evidence.place===site.id),tot=status=>a.filter(o=>o.evidence.status===status).reduce((n,o)=>n+sum(o.roles.flatMap(r=>r.ranges)),0n);
 assert.equal(tot("fulfilled")+tot("missed")+tot("cancelled"),pending.roster);assert.ok(tot("fulfilled")>0n&&tot("missed")>0n);
 const missed=a.find(o=>o.evidence.status==="missed");assert.equal(missed.assessment,true);assert.equal(missed.roles[0].key,"assessed");const id=missed.roles[0].ranges[0].start;
 assert.equal(i.citizen({id}).temporal.find(f=>f.id==="service-arrears").value,.25);
 assert.ok(i.feed({region:city,category:"obligations",limit:100}).rows.some(r=>r.headline.includes("missed")));
 assert.equal(i.activity({window:24}).summary.obligationsMissed,tot("missed"));
 assert.ok(i.realization({id,limit:100}).context.evidence.records.every(e=>!e.mechanism.id?.startsWith("obligation.")));
 const end=i.export();i.restore(cp);advance(i,9);assert.equal(i.export(),end);
 advance(i,23);assert.equal(i.citizen({id}).temporal.find(f=>f.id==="service-arrears").value,.25);
 assert.equal(i.activity().worldTotal,39538223n);
 console.log("H6H-G obligation deadline "+JSON.stringify({roster:pending.roster,fulfilled:tot("fulfilled"),missed:tot("missed"),cancelled:tot("cancelled")},(_,v)=>typeof v==="bigint"?String(v):v));
});
