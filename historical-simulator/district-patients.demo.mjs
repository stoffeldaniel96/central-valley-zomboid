import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
for(const [name,configuration,tick] of [["default",{},36],["sustained",{},120],["no containment",{patients:{containmentCap:0}},120],["optional recovery",{patients:{recoveryCap:2,recoveryMaterial:24}},120]]){
  const o=startDistrict({patients:true,configuration,stages:[{id:"common",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});o.advance();const k=finish(forkKnox(o,{playableAt:BigInt(tick)}));finish(o);
  const s=districtSnapshot(k.world),ev=k.world.events(),n=action=>ev.filter(e=>e.evidence?.action===action&&e.kind==="resource-flow").reduce((n,e)=>n+e.effects[0].count,0n);
  console.log(JSON.stringify({name,tick,ordinary:districtSnapshot(o.world).living,totals:s.totals,recovery:n("recovery"),discharge:n("discharge"),containment:n("containment"),mortuary:n("mortuary"),mortuaryOccupants:s.facilities.filter(r=>r.region.startsWith("mortuary.")).reduce((n,r)=>n+r.counts.dead+r.counts.destroyed,0n),events:ev.length,residue:k.history.stats().residue},(_,v)=>typeof v==="bigint"?String(v):v));
}
