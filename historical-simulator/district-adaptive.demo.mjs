import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
import { GROUPS } from "./district-livelihood.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
for(const adaptive of [false,true])for(const tick of [36,120]){
  const o=startDistrict({livelihood:true,adaptive,stages:[{id:"common",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});o.advance();const k=finish(forkKnox(o,{playableAt:BigInt(tick)}));finish(o);
  const s=districtSnapshot(k.world),seed=k.world.events().find(e=>e.reason==="Explicit fictional outbreak introduction"),selected=seed.effects.flatMap(e=>e.ranges);
  const initialExposure=Object.fromEntries(Object.entries(GROUPS).map(([role,id])=>[role,selected.reduce((n,r)=>n+k.world.groupMembers(id).reduce((v,m)=>{const a=r.start>m.start?r.start:m.start,b=r.end<m.end?r.end:m.end;return v+(a<b?b-a:0n)},0n),0n)]));
  console.log(JSON.stringify({adaptive,tick,ordinary:districtSnapshot(o.world).living,totals:s.totals,initialExposure,events:k.world.eventCount,residue:k.history.stats().residue},(_,v)=>typeof v==="bigint"?String(v):v));
}
