import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
const cases=[["default",{},36],["sustained",{},120],["no isolation upkeep",{isolationMaintenance:0},36],["extended isolation upkeep",{isolationMaintenance:120},120]];
for(const [name,regional,tick] of cases){
  const ordinary=startDistrict({regional:true,configuration:{regional},stages:[{id:"common",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});ordinary.advance();const knox=finish(forkKnox(ordinary,{playableAt:BigInt(tick)}));finish(ordinary);
  const o=districtSnapshot(ordinary.world),k=districtSnapshot(knox.world),events=knox.world.events();
  if(o.total!==k.total||Object.values(k.totals).reduce((a,b)=>a+b,0n)!==k.total)throw Error("Regional conservation failed");
  console.log(JSON.stringify({name,tick,ordinary:{living:o.living,total:o.total},knox:{living:k.living,totals:k.totals,regions:k.regions.map(r=>({region:r.region,living:r.living,reanimated:r.reanimated,staffed:r.staffed})),cargo:k.cargo.map(c=>({region:c.region,food:c.food})),facilityLiving:k.facilities.reduce((n,r)=>n+r.living,0n)},shipments:{dispatches:events.filter(e=>e.reason==="Resolved shipment dispatch").length,arrivals:events.filter(e=>e.reason==="Resolved shipment arrival").length},boundaryArrivals:events.filter(e=>e.reason==="Resolved route arrival"&&e.evidence.mode==="boundary").length,isolationFailures:events.filter(e=>e.reason==="Modeled isolation maintenance failure").length,events:events.length,residue:knox.history.stats().residue},(_,v)=>typeof v==="bigint"?String(v):v));
}
