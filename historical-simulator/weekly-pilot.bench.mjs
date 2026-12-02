import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {parseGeography} from "./geography.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const data=refineWeeklyCity(parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8"))),i=new SimulatorInspector(data,{horizon:168});
const targets=[0,6,9,10,23,33,47,105,119,129,153,168],start=performance.now(),sum=(rs,f)=>rs.reduce((n,r)=>n+f(r),0n);
for(const t of targets){
 while(Number(i.status().branches[0].time)<t||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,t-Number(s.time))),budget:4096})}
 const d=i.local({city:"turlock",window:24}),a=i.activity({window:24}),schools=d.places.filter(p=>p.purpose==="school"),status=i.status().branches[0],schoolPresent=sum(schools,p=>p.visitorPresent);
 assert.equal(a.present+a.transit,39538223n);assert.equal(status.summary.counts.dead??0n,0n);
 if([5,6].includes(d.weekday))assert.equal(schoolPresent,0n);
 console.log("H6G weekly cycle "+JSON.stringify({tick:d.time,day:d.day,weekday:d.weekday,phase:d.phase,city:d.citySummary.total,residences:sum(d.homes,r=>r.present),destinations:sum(d.places,r=>r.present),localTransit:sum(d.lanes,r=>r.present),schoolPresent,schoolsOpen:schools.filter(p=>p.days.includes(d.weekday)).length,households:sum(d.homes,r=>r.households.households),attendance:sum(d.places,p=>p.activity.attendance),retail:sum(d.places,p=>p.activity.shopping),leisure:sum(d.places,p=>p.activity.leisure),events:status.events,segments:status.summary.segments,worldDead:status.summary.counts.dead??0n,elapsedMs:performance.now()-start},(_,v)=>typeof v==="bigint"?String(v):v));
}
