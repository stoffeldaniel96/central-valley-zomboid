import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCommerceCity} from "./commerce-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),data=refineCommerceCity(raw),city="turlock",config=data.localActivity[0],stores=config.places.filter(p=>p.purpose==="retail");
const sum=(rows,f)=>rows.reduce((n,r)=>n+f(r),0n);
const advance=(i,target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch);const r=i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});if(r.complete&&Number(r.time)<target)throw Error("Horizon reached")}};
test("commerce is optional, explicit, finite, and retains geographic controls",()=>{
 assert.deepEqual(geographyV1(data),data);assert.equal(config.shoppingPercent,0);
 assert.equal(data.regions.find(r=>r.id==="world").population,39538223n);
 assert.throws(()=>geographyV1({...data,localActivity:[{...config,commerce:{...config.commerce,carryPerShopper:0}}]}),/Invalid commerce/);
});
test("grocery demand commits exact journeys and finite stock transfer; checkpoint replay preserves cargo",()=>{
 const i=new SimulatorInspector(data,{horizon:48});advance(i,15);
 const d=i.local({city}),a=i.activity({window:24});assert.ok(a.summary.shoppingIntentions>0n);assert.equal(a.summary.groceryDelivered,0n);
 const cp=i.export();advance(i,17);const pending=i.local({city});assert.ok(sum(pending.places.filter(p=>p.purpose==="retail"),p=>p.cargo)>0n);
 const cargoCheckpoint=i.export();advance(i,23);const end=i.local({city}),activity=i.activity({window:24});
 assert.ok(activity.summary.checkoutAttempts>0n&&activity.summary.shopping>0n&&activity.summary.groceryDelivered>0n);
 assert.equal(activity.summary.groceryPurchased,activity.summary.groceryDelivered+sum(end.places.filter(p=>p.purpose==="retail"),p=>p.cargo));
 assert.equal(activity.present+activity.transit,39538223n);
 const result=i.export();i.restore(cargoCheckpoint);advance(i,23);assert.equal(i.export(),result);
 i.restore(cp);advance(i,23);assert.equal(i.export(),result);
});
test("delivery disruption changes supply without scripting shoppers or adding food",()=>{
 const i=new SimulatorInspector(data,{horizon:48});const store=stores[0].id;
 const initial=i.local({city});assert.equal(initial.places.find(p=>p.id===store).deliveryOpen,true);
 i.commerceSupply({place:store,open:false});advance(i,23);const d=i.local({city}),p=d.places.find(p=>p.id===store);
 assert.equal(p.deliveryOpen,false);assert.equal(p.activity.groceryRestocked,0n);assert.ok(p.activity.checkoutAttempts>0n);
 assert.ok(p.food<initial.places.find(p=>p.id===store).food);
 i.commerceSupply({place:store,open:true});advance(i,25);assert.ok(i.local({city}).places.find(p=>p.id===store).food>p.food);
 assert.equal(i.activity().worldTotal,39538223n);
});

test("historical feed is bounded and grounded in committed commerce events",()=>{
 const i=new SimulatorInspector(data,{horizon:24});advance(i,23);const p=i.feed({region:city,category:"commerce",limit:10});
 assert.ok(p.rows.length>0);assert.ok(p.scanned<=2048);assert.ok(p.rows.every(r=>r.classification==="committed-batch-projection"&&r.category==="commerce"&&r.summary.length>0));
 for(const r of p.rows)assert.equal(i.occurrence({eventId:r.eventId}).occurrence.eventId,r.eventId);
 assert.throws(()=>i.feed({region:city,before:p.nextBefore}),/pinned snapshot/);
 const older=i.feed({region:city,category:"commerce",before:p.nextBefore,generation:p.generation,revision:p.revision});assert.ok(older.rows.every(r=>r.eventId<p.rows.at(-1).eventId));
});
