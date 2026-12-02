import { startDistrict,forkKnox,districtSnapshot } from "./district.mjs";
const off={farmShelter:0,townShelter:0,refugeShelter:0,isolationCapacity:0,defenseCap:0};
const cases=[
  ["disabled",off,36],["default",{},36],["default sustained",{},120],
  ["no isolation",{isolationCapacity:0},36],
  ["limited isolation",{isolationCapacity:4,isolationAdmission:2},36],
  ["isolation only",{farmShelter:0,townShelter:0,refugeShelter:0,defenseCap:0},36],
  ["optional care",{careCap:4,careStock:24},36],
  ["shelter supply shortage",{shelterFoodPerSlot:4,shelterSupplyCap:0},72]
];
const finish=r=>{let n=0;while(!r.status().complete){r.advance({budget:1000});if(++n>10000)throw Error("Nonconvergent scenario")}return r};
const result=cases.map(([name,protection,tick])=>{
  const ordinary=startDistrict({protective:true,configuration:{protection},stages:[{id:"ordinary-history",at:6n},{id:"playable",at:BigInt(tick),playable:true}]});
  ordinary.advance();const knox=finish(forkKnox(ordinary,{playableAt:BigInt(tick)}));finish(ordinary);
  const o=districtSnapshot(ordinary.world),s=districtSnapshot(knox.world);
  if(o.living!==o.total||o.reanimated!==0n||Object.values(s.totals).reduce((n,x)=>n+x,0n)!==s.total||s.total!==o.total)throw Error("Scenario conservation failed");
  const capacities=[0,20,100,200].map(maxLiving=>districtSnapshot(knox.world,{maxLiving}).convergence);
  return {name,tick,ordinaryLiving:o.living,living:s.living,reanimated:s.reanimated,destroyed:s.totals.destroyed,dead:s.totals.dead,other:s.total-s.living-s.reanimated-s.totals.destroyed-s.totals.dead,
    sheltered:s.facilities.filter(f=>f.region.startsWith("shelter.")).reduce((n,f)=>n+f.living,0n),
    isolatedReanimated:s.facilities.filter(f=>f.region.startsWith("isolation.")).reduce((n,f)=>n+f.reanimated,0n),
    capacities,events:knox.world.eventCount,residue:knox.history.stats().residue};
});
console.log(JSON.stringify(result,(_,v)=>typeof v==="bigint"?String(v):v,2));
