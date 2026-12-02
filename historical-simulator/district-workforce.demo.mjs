import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
for(const [name,configuration,tick] of [["default",null,36],["sustained",null,120],["training disabled",{workforce:{trainingCap:0}},120],["larger courses",{workforce:{trainingCap:8,trainingMaterial:100}},120]]){
 const o=startDistrict({workforce:true,configuration,stages:[{id:"common",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});o.advance();const k=finish(forkKnox(o,{playableAt:BigInt(tick)}));finish(o);
 const s=districtSnapshot(k.world),ev=k.world.events(),n=phase=>ev.filter(e=>e.evidence?.phase===phase&&e.kind==="group-change").reduce((n,e)=>n+e.count,0n);
 console.log(JSON.stringify({name,tick,ordinary:districtSnapshot(o.world).living,totals:s.totals,enrolled:n("enrollment"),qualified:n("completion"),interrupted:n("interruption"),events:ev.length,residue:k.history.stats().residue},(_,v)=>typeof v==="bigint"?String(v):v));
}
