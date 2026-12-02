import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
for(const laborConstrained of [false,true])for(const tick of [36,120]){
 const o=startDistrict({workforce:true,laborConstrained,stages:[{id:"common",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});o.advance();const k=finish(forkKnox(o,{playableAt:BigInt(tick)}));finish(o);
 const s=districtSnapshot(k.world),ev=k.world.events(),n=phase=>ev.filter(e=>e.kind==="group-change"&&e.evidence?.phase===phase).reduce((n,e)=>n+e.count,0n);
 console.log(JSON.stringify({laborConstrained,tick,ordinary:districtSnapshot(o.world).living,totals:s.totals,enrolled:n("enrollment"),qualified:n("completion"),interrupted:n("interruption"),instructorLoss:ev.filter(e=>e.evidence?.reason==="assigned instructor unavailable").reduce((n,e)=>n+e.count,0n),supportEvents:ev.filter(e=>e.supportingWorkers?.length).length,events:ev.length,residue:k.history.stats().residue},(_,v)=>typeof v==="bigint"?String(v):v));
}
