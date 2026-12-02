import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
import { regionalCapacityAudit } from "./capacity-audit.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
for(const [name,configuration,tick] of [["default",null,36],["sustained",null,120],["no repair material",{livelihood:{repairMaterial:0}},120],["extended support",{regional:{isolationMaintenance:120},livelihood:{repairMaterial:200}},120]]){
  const o=startDistrict({livelihood:true,configuration,stages:[{id:"common",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});o.advance();const k=finish(forkKnox(o,{playableAt:BigInt(tick)}));finish(o);
  const ordinary=districtSnapshot(o.world),knox=districtSnapshot(k.world),events=k.world.events();
  if(ordinary.total!==knox.total||Object.values(knox.totals).reduce((a,b)=>a+b,0n)!==knox.total)throw Error("Population conservation failed");
  console.log(JSON.stringify({name,tick,ordinary:ordinary.living,totals:knox.totals,regions:knox.regions.map(r=>({region:r.region,living:r.living,staffed:r.staffed,food:r.food})),production:events.filter(e=>e.reason==="Resolved assigned livelihood production").length,replenishment:events.filter(e=>e.reason==="Resolved assigned institutional replenishment").length,repair:events.filter(e=>e.reason==="Resolved assigned institutional repair").length,isolationFailures:events.filter(e=>e.reason==="Modeled isolation maintenance failure").length,audit:regionalCapacityAudit(k.world,{zones:[{region:"area.local",capacity:20},{region:"area.adjacent",capacity:10},{region:"area.transit",capacity:0}]}),events:events.length,residue:k.history.stats().residue},(_,v)=>typeof v==="bigint"?String(v):v));
}
