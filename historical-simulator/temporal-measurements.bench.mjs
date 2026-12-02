import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import assert from "node:assert/strict";
import {parseGeography} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),policy=readCoordinationTemplate(new URL("./templates/local-temporal-forces.json",import.meta.url)),city="turlock";
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];const a=i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});if(a.complete&&Number(a.time)<target)throw Error("Horizon reached")}};
const start=performance.now(),i=new SimulatorInspector(refineCompetitionCity(raw,city,policy),{horizon:72});
for(const t of [0,18,19,42,43,66,67,71]){
 advance(i,t);const d=i.local({city,window:1}),a=i.activity({window:24});assert.equal(a.worldTotal,39538223n);
 console.log("H6H-E temporal dynamics "+JSON.stringify({tick:t,fields:d.temporal.fields,groups:d.temporal.groups,leisure:a.summary.leisure,coordinated:a.summary.coordinatedParticipants,elapsedMs:performance.now()-start},(_,v)=>typeof v==="bigint"?String(v):v));
}
