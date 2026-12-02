import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
for(const [name,configuration,tick] of [["default",{},120],["no renewal",{community:{rawRenewal:0}},120],["no conversion",{community:{manufactureCap:0}},120],["sustained",{},360]]){
  const o=startDistrict({community:true,configuration,stages:[{id:"common",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});o.advance();const k=finish(forkKnox(o,{playableAt:BigInt(tick)}));finish(o);
  const s=districtSnapshot(k.world),ev=k.world.events();
  console.log(JSON.stringify({name,tick,ordinary:districtSnapshot(o.world).living,totals:s.totals,renewal:ev.filter(e=>e.reason==="Resolved bounded local material renewal").reduce((n,e)=>n+e.resources[0].credit,0n),conversion:ev.filter(e=>e.reason==="Resolved local material conversion").reduce((n,e)=>n+e.resources[1].credit,0n),rehabilitation:ev.filter(e=>e.reason==="Resolved shelter rehabilitation").length,events:ev.length,residue:k.history.stats().residue},(_,v)=>typeof v==="bigint"?String(v):v));
}
