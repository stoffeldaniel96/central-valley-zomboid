import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import assert from "node:assert/strict";
import {parseGeography} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),policy=readCoordinationTemplate(new URL("./templates/local-institution-forces.json",import.meta.url)),city="turlock";
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
for(const [label,initial] of [["high-readiness",1000000],["low-readiness",100000]]){
 const config=structuredClone(policy);for(const p of config.institutions.policies)p.initial=initial;
 const start=performance.now(),i=new SimulatorInspector(refineCompetitionCity(raw,city,config),{horizon:72});
 for(const tick of [20,44,68,71]){
  advance(i,tick);const d=i.local({city,window:24}),a=i.activity({window:24});
  assert.equal(a.worldTotal,39538223n);assert.ok(d.institutions.every(x=>x.ready+x.impaired===1000000n));
  console.log("H6H-H institutional comparison "+JSON.stringify({label,tick,institutions:d.institutions,checkoutAttempts:a.summary.checkoutAttempts,checkoutCompleted:a.summary.shopping,checkoutUnfulfilled:a.summary.checkoutUnfulfilled,leisure:a.summary.leisure,acquisitionDelivered:a.summary.acquisitionDelivered,elapsedMs:performance.now()-start},(_,v)=>typeof v==="bigint"?String(v):v));
 }
}
