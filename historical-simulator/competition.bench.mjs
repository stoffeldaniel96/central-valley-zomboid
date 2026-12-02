import {performance} from "node:perf_hooks";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {parseGeography} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-opportunity-competition.json",import.meta.url));
const sum=(rs,f)=>rs.reduce((n,r)=>n+f(r),0n),advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];const a=i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});if(a.complete&&Number(a.time)<target)throw Error("Horizon reached")}};
for(const [label,weight] of [["provisioning-preferred",.15],["recreation-preferred",10]]){
 const p=structuredClone(policy);p.policies.find(x=>x.purpose==="recreation"&&x.role==="visitor").weight=weight;
 const i=new SimulatorInspector(refineCompetitionCity(raw,city,p),{horizon:72}),start=performance.now();
 for(const tick of [18,23,42,47,66,71]){
  advance(i,tick);const d=i.local({city,window:tick%24===18?1:24}),a=i.activity({window:tick%24===18?1:24});
  const row={label,tick,retailTransit:sum(d.places.filter(x=>x.purpose==="retail"),x=>x.lanePresent),recreationTransit:sum(d.places.filter(x=>x.purpose==="recreation"),x=>x.lanePresent),coordinatedParticipants:a.summary.coordinatedParticipants,contestedBatches:a.summary.contestedBatches,delivered:a.summary.acquisitionDelivered,homeFood:sum(d.homes,x=>x.food),events:i.status().branches[0].events,elapsedMs:performance.now()-start};
  assert.equal(a.present+a.transit,39538223n);assert.equal(a.worldTotal,39538223n);
  console.log("H6H-D coordination comparison "+JSON.stringify(row,(_,v)=>typeof v==="bigint"?String(v):v));
 }
}
