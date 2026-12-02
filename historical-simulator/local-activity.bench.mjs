import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {parseGeography} from "./geography.mjs";
import {refineLocalCity} from "./local-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const data=refineLocalCity(parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8"))),i=new SimulatorInspector(data,{horizon:72});
const points=[0,7,8,15,16,17,18,19,20,21,22,23,24,31,32,47,48,55,56,71,72],start=performance.now();
for(const target of points){
 while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.max(1,target-Number(s.time)),budget:4096})}
 const d=i.local({city:"turlock",window:24}),a=i.activity({window:24});
 const n=rs=>rs.reduce((n,r)=>n+r.present,0n);
 console.log("H6F daily cycle "+JSON.stringify({tick:d.time,day:d.day,phase:d.phase,residences:n(d.homes),places:Object.fromEntries(d.places.map(p=>[p.purpose,{present:p.present,staff:p.staffPresent,visitors:p.visitorPresent}])),localTransit:n(d.lanes),total:d.citySummary.total,worldTotal:a.worldTotal,worldDead:i.status().branches[0].summary.counts.dead??0n,attendance:d.places.reduce((n,p)=>n+p.activity.attendance,0n),school:d.places.reduce((n,p)=>n+p.activity.school,0n),retail:d.places.reduce((n,p)=>n+p.activity.shopping,0n),leisure:d.places.reduce((n,p)=>n+p.activity.leisure,0n),events:i.status().branches[0].events,segments:i.status().branches[0].summary.segments},(_,v)=>typeof v==="bigint"?String(v):v));
}
console.log("H6F local multi-day workload milliseconds "+(performance.now()-start).toFixed(1));
