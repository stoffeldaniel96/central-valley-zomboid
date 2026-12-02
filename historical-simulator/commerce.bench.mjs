import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {parseGeography} from "./geography.mjs";
import {refineCommerceCity} from "./commerce-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const data=refineCommerceCity(parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8"))),city="turlock",stores=data.localActivity[0].places.filter(p=>p.purpose==="retail"),sum=(rs,f)=>rs.reduce((n,r)=>n+f(r),0n);
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
const start=performance.now(),i=new SimulatorInspector(data,{horizon:96});advance(i,23);const prefix=i.export(),results={};
for(const branch of ["ordinary","interrupted"]){
 i.restore(prefix);
 if(branch==="interrupted")for(const p of stores)i.commerceSupply({place:p.id,open:false});
 for(const t of [47,71,95]){
  advance(i,t);const d=i.local({city,window:24}),a=i.activity({window:24}),p=d.places.filter(p=>p.purpose==="retail"),dead=i.status().branches[0].summary.counts.dead??0n;
  assert.equal(a.present+a.transit,39538223n);
  const row={branch,tick:t,homeFood:sum(d.homes,h=>h.food),storeFood:sum(p,p=>p.food),intentions:a.summary.shoppingIntentions,checkoutAttempts:a.summary.checkoutAttempts,fulfilled:a.summary.shopping,unfulfilled:a.summary.checkoutUnfulfilled,purchased:a.summary.groceryPurchased,delivered:a.summary.groceryDelivered,restocked:a.summary.groceryRestocked,carried:sum(p,p=>p.cargo),dead,events:i.status().branches[0].events,elapsedMs:performance.now()-start};
  console.log("H6H-B grocery counterfactual "+JSON.stringify(row,(_,v)=>typeof v==="bigint"?String(v):v));
  results[branch]=row;
 }
}
assert.ok(results.ordinary.restocked>0n);
assert.equal(results.interrupted.restocked,0n);
assert.ok(results.interrupted.storeFood<results.ordinary.storeFood);
assert.ok(results.interrupted.unfulfilled>0n||results.interrupted.homeFood<results.ordinary.homeFood);
