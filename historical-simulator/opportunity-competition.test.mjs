import test from "node:test";
import assert from "node:assert/strict";
import {allocateOpportunities,overlapCount} from "./opportunity-competition.mjs";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const ranges=(start,end)=>[{start:BigInt(start),end:BigInt(end)}];
const offer=(id,rs,maximum,weight,claims,score=1)=>({id,ranges:rs,maximum:BigInt(maximum),weight,claims,project:({count})=>({eligible:count>0n,score})});
test("shared opportunities allocate exact identities, capacities and fractional final carrying claims",()=>{
 const candidates=[offer("work",ranges(0,8),8,2,[{key:"worksite",perEntity:1n}]),offer("acquire-a",ranges(4,14),10,1,[{key:"site-a",perEntity:1n},{key:"demand",perEntity:3n,partial:true}]),offer("acquire-b",ranges(4,20),16,.9,[{key:"site-b",perEntity:1n},{key:"demand",perEntity:3n,partial:true}])],capacities=new Map([["worksite",6n],["site-a",2n],["site-b",10n],["demand",10n]]);
 const p=allocateOpportunities({candidates,capacities,seed:"fixture"});
 assert.equal(p.allocations[0].id,"work");assert.equal(p.allocations[0].allocated,6n);assert.equal(p.remaining.get("demand"),0n);
 assert.equal(p.allocations.filter(x=>x.id.startsWith("acquire")).reduce((n,r)=>n+r.debits.find(d=>d.key==="demand").amount,0n),10n);
 for(let i=0;i<p.allocations.length;i++)for(let j=0;j<i;j++)assert.equal(overlapCount(p.allocations[i].ranges,p.allocations[j].ranges),0n);
 assert.equal(capacities.get("demand"),10n);assert.deepEqual(allocateOpportunities({candidates:[...candidates].reverse(),capacities,seed:"fixture"}),p);
});
test("later candidates are reprojected against remaining capacity and do not execute rejected alternatives",()=>{
 const a=offer("a",ranges(0,4),4,2,[{key:"common",perEntity:1n}]),b={...offer("b",ranges(4,8),4,1,[{key:"common",perEntity:1n}]),project:({count})=>({eligible:count>=3n,score:1})};
 const p=allocateOpportunities({candidates:[a,b],capacities:new Map([["common",6n]])});assert.equal(p.allocations.length,1);assert.equal(p.decisions[1].reason,"force-policy");assert.equal(p.remaining.get("common"),2n);
});
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock";
const template=readCoordinationTemplate(new URL("./templates/local-opportunity-competition.json",import.meta.url));
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];const a=i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});if(a.complete&&Number(a.time)<target)throw Error("Horizon reached")}};
const sum=(rs,f)=>rs.reduce((n,r)=>n+f(r),0n);
test("configured competition changes the allocation of actual overlapping recreation and acquisition departures",()=>{
 const high=structuredClone(template);high.policies.find(p=>p.purpose==="recreation"&&p.role==="visitor").weight=10;
 const lowData=refineCompetitionCity(raw,city,template),highData=refineCompetitionCity(raw,city,high);
 assert.deepEqual(geographyV1(lowData),lowData);assert.notEqual(lowData.id,highData.id);
 const lo=new SimulatorInspector(lowData,{horizon:24}),hi=new SimulatorInspector(highData,{horizon:24});
 for(const i of [lo,hi])advance(i,18);
 const l=lo.local({city,window:1}),h=hi.local({city,window:1}),recreation=d=>sum(d.places.filter(p=>p.purpose==="recreation"),p=>p.lanePresent),acquisition=d=>sum(d.places.filter(p=>p.purpose==="retail"),p=>p.lanePresent);
 assert.ok(acquisition(l)>0n&&recreation(h)>0n);assert.ok(recreation(h)>recreation(l));
 // Spare capacity can allow a different adult to shop instead. Verify
 // identity substitution rather than requiring aggregate demand to fall.
 function laneRanges(i,d,purpose){const out=[];for(const p of d.places.filter(p=>p.purpose===purpose)){let after=0;while(true){const r=i.ranges({region:p.lane,after,limit:100});out.push(...r.ranges);if(r.complete)break;after=r.next}}return out}
 const la=laneRanges(lo,l,"retail"),hr=laneRanges(hi,h,"recreation"),ha=laneRanges(hi,h,"retail");
 assert.ok(overlapCount(la,hr)>0n);assert.equal(overlapCount(ha,hr),0n);
 console.log("H6H-D overlapping window "+JSON.stringify({lowRecreation:recreation(l),highRecreation:recreation(h),lowAcquisition:acquisition(l),highAcquisition:acquisition(h),switchedToRecreation:overlapCount(la,hr)},(_,v)=>typeof v==="bigint"?String(v):v));
 const cp=lo.export();advance(lo,23);const end=lo.export();lo.restore(cp);advance(lo,23);assert.equal(lo.export(),end);
 for(const i of [lo,hi]){advance(i,23);const a=i.activity({window:24});assert.equal(a.present+a.transit,39538223n);assert.ok(a.summary.acquisitionDelivered>0n);assert.ok(a.summary.contestedBatches>0&&a.summary.coordinatedParticipants>0n);const feed=i.feed({region:city,category:"competition",limit:25});assert.ok(feed.rows.length>0&&feed.rows.every(r=>r.competition));}
});
