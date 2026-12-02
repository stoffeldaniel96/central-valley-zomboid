import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {parseGeography} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const city="turlock",raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),policy=readCoordinationTemplate(new URL("./templates/local-association-forces.json",import.meta.url));
const started=performance.now(),i=new SimulatorInspector(refineCompetitionCity(raw,city,policy),{horizon:72});
const advance=(target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch);i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
const d=i.local({city}),rs=i.ranges({region:d.homes[0].id,limit:100}).ranges,founders=[];
for(const r of rs){if(!["susceptible","resistant","incubating"].includes(r.state))continue;for(let id=r.start;id<r.end&&founders.length<2;id++)founders.push(id);if(founders.length===2)break}
const foundation=i.authorizedAssociationAction({city,generation:d.generation,revision:d.revision,request:{action:"found",actor:founders[0],participants:founders,name:"Reference association",purpose:"Voluntary coordination"}});
function record(branch,tick){
 const d=i.local({city,branch}),a=i.activity({branch,window:24}),s=i.status().branches.find(x=>x.branch===branch);
 assert.equal(a.worldTotal,39538223n);assert.ok(d.institutions.every(x=>x.ready+x.impaired===1000000n));
 assert.equal(d.associations[0].id,foundation.id);assert.equal(d.associations[0].count,2n);
 console.log("H6H-M5 consolidated "+JSON.stringify({branch,tick,worldTotal:a.worldTotal,events:s.events,summary:a.summary,roles:d.authority.map(x=>({role:x.role,place:x.facility,holders:x.holders.length,available:x.holders.filter(h=>h.available).length})),supplies:d.organizations.supplies.map(x=>({id:x.id,active:x.active,accepted:x.accepted})),social:d.social,associations:d.associations.map(x=>({id:x.id,count:x.count,status:x.status})),sparse:d.temporal.fields,elapsedMs:performance.now()-started,heapMiB:process.memoryUsage().heapUsed/1048576},(_,v)=>typeof v==="bigint"?String(v):v));
}
advance(23);record("ordinary",23);
i.fork({region:city,count:8});i.organizationSignal({branch:"knox",city,kind:"supply",id:"food-to-retail",active:false});
for(const t of [47,71])for(const branch of ["ordinary","knox"]){advance(t,branch);record(branch,t)}
assert.equal(i.local({city}).organizations.supplies.find(x=>x.id==="food-to-retail").active,true);
assert.equal(i.local({city,branch:"knox"}).organizations.supplies.find(x=>x.id==="food-to-retail").active,false);
const end=i.export();i.restore(end);assert.equal(i.export(),end);
