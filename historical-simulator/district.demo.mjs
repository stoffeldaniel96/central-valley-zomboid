import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
const ordinary=startDistrict({mobile:process.argv.includes('--mobile'),protective:process.argv.includes('--protective')});ordinary.advance();const knox=forkKnox(ordinary);
finish(ordinary);finish(knox);
console.log(JSON.stringify({ordinary:districtSnapshot(ordinary.world,{maxLiving:20}),knox:districtSnapshot(knox.world,{maxLiving:20}),events:{ordinary:ordinary.world.eventCount,knox:knox.world.eventCount},archive:{ordinary:ordinary.history.stats(),knox:knox.history.stats()}},(_,v)=>typeof v==="bigint"?String(v):v,2));
