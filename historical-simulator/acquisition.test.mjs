import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineAcquisitionCity,readAcquisitionTemplate} from "./acquisition-pilot.mjs";
import {compileMotivation} from "./motivation-template.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock";
const load=name=>readAcquisitionTemplate(new URL("./templates/"+name+".json",import.meta.url));
const food=load("residential-food-acquisition"),materials=load("residential-maintenance-acquisition");
const subject={template:"human",state:"eligible",tags:["phase:active","can:acquire","scope:residential-demand"]};
const measurements=(stock,effort,risk)=>({"available-reserve":{unit:"q-per-member",value:stock},"journey-effort":{unit:"ratio",value:effort},"projected-exposure":{unit:"ratio",value:risk}});
test("generic motivation policies combine independent channels and reject unknown or unsafe candidates",()=>{
 const m=compileMotivation(food.motivation),current=measurements(5,0,0);
 const r=m.rank({subject,current,candidates:[{id:"distant",after:measurements(28,1,.2)},{id:"near",after:measurements(28,.1,0)},{id:"unsafe",after:measurements(28,0,.9)},{id:"unknown",after:{"available-reserve":{unit:"q-per-member",value:28}}}]});
 assert.equal(r.selected,"near");assert.ok(r.candidates.find(x=>x.id==="unsafe").reasons.some(r=>r.includes("pressure constraint")));assert.equal(r.candidates.find(x=>x.id==="unknown").eligible,false);
 assert.equal(m.evaluate({subject,current:measurements(20,0,0),after:measurements(28,.1,0)}).active,false);
 const reversed=structuredClone(food.motivation);reversed.tradeoff.channelWeights.effort=20;
 assert.equal(compileMotivation(reversed).evaluate({subject,current,after:measurements(28,.1,0)}).eligible,false);
 // An unrelated motivation uses the same evaluator; no acquisition terms.
 const affiliation=compileMotivation({version:1,id:"affiliation",forces:[{id:"social.contact",channel:"social",metric:"contact",unit:"ratio",lower:1,scale:1}],activation:[{force:"social.contact",above:0}]});
 assert.equal(affiliation.evaluate({subject,current:{contact:{unit:"ratio",value:0}},after:{contact:{unit:"ratio",value:.5}}}).eligible,true);
});
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];const a=i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});if(a.complete&&Number(a.time)<target)throw Error("Horizon reached")}};
const sum=(rs,f)=>rs.reduce((n,r)=>n+f(r),0n);
test("declarative food policy produces actual trips and retains force projection as evidence",()=>{
 const data=refineAcquisitionCity(raw),i=new SimulatorInspector(data,{horizon:24});assert.deepEqual(geographyV1(data),data);
 advance(i,23);const a=i.activity({window:24});assert.ok(a.summary.shoppingIntentions>0n&&a.summary.groceryDelivered>0n);
 const rows=i.occurrences({region:city,kind:"activity",limit:100}); // bounded generic query, inspect feed separately
 let cursor;let found=null;
 for(let page=0;page<12;page++){const f=i.feed({region:city,category:"commerce",limit:100,...(cursor===undefined?{}:{before:cursor,generation:i.status().generation,revision:i.local({city}).revision})});const row=f.rows.find(x=>x.mechanism.id==="commerce.replenishment-intention");if(row){found=i.occurrence({eventId:row.eventId}).occurrence;break}if(f.complete)break;cursor=f.nextBefore}
 assert.ok(found?.evidence.motivation.eligible);assert.equal(found.evidence.acquisitionTemplate,food.id);assert.equal(a.present+a.transit,39538223n);
});
test("same acquisition executor transfers a different finite resource with no domain branch",()=>{
 const data=refineAcquisitionCity(raw,city,materials),i=new SimulatorInspector(data,{horizon:24}),before=i.local({city});assert.equal(before.acquisition.stock,"maintenance-supplies");
 const supplierIds=data.localActivity[0].places.filter(p=>p.purpose===materials.supplierPurpose).map(p=>p.id);
 // Local inspector stocks and committed resource deltas reconcile without
 // assuming a physical store, named products, or a new population.
 advance(i,23);const d=i.local({city}),a=i.activity({window:24}),stores=d.places.filter(p=>p.purpose===materials.destinationPurpose);
 assert.ok(a.summary.groceryDelivered>0n);assert.equal(sum(d.homes,h=>h.food)-sum(before.homes,h=>h.food),a.summary.groceryDelivered);
 assert.equal(a.summary.groceryPurchased,a.summary.groceryDelivered+sum(stores,p=>p.cargo));
 assert.ok(i.feed({region:city,category:"commerce",limit:100}).rows.some(r=>r.summary.includes("maintenance-supplies")));
 assert.equal(a.present+a.transit,39538223n);assert.ok(supplierIds.length>0);
});
test("configuration alone changes behavior and checkpoint namespace",()=>{
 const restricted=structuredClone(food);restricted.siteRisk=.95;
 const data=refineAcquisitionCity(raw,city,restricted);assert.notEqual(data.id,refineAcquisitionCity(raw).id);
 const i=new SimulatorInspector(data,{horizon:24});advance(i,23);assert.equal(i.activity({window:24}).summary.shoppingIntentions,0n);
 const invalid=structuredClone(food);invalid.measurements["available-reserve"]="missing";assert.throws(()=>refineAcquisitionCity(raw,city,invalid),/measurement binding/);
});
