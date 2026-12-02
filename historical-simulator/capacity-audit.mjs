function quantity(v){if(typeof v==="number"&&!Number.isSafeInteger(v)||!["number","bigint","string"].includes(typeof v)||typeof v==="string"&&!/^\d+$/.test(v))throw Error("Invalid capacity");const n=BigInt(v);if(n<0n)throw Error("Negative capacity");return n}
function regionalCapacityAudit(world,{zones,template="human",states=["susceptible","resistant","incubating","ill"]}={}){
  if(!Array.isArray(zones)||!zones.length||!Array.isArray(states)||!states.length||new Set(states).size!==states.length)throw Error("Invalid capacity audit");
  const t=world.templates().find(t=>t.id===template);if(!t||states.some(s=>typeof s!=="string"||t.states&&!t.states.includes(s)))throw Error("Invalid audited states");
  const covered=new Set(),ids=new Set(),rows=[];
  const count=region=>{const c=world.summary(region).byTemplate[template]?.counts??{};return states.reduce((n,s)=>n+(c[s]??0n),0n)};
  for(const zone of zones){
    if(typeof zone.region!=="string"||ids.has(zone.region))throw Error("Invalid or duplicate capacity zone");
    ids.add(zone.region);for(const leaf of world.leafIds(zone.region)){if(covered.has(leaf))throw Error("Overlapping capacity zones");covered.add(leaf)}
    const living=count(zone.region),capacity=quantity(zone.capacity),excess=living>capacity?living-capacity:0n;
    rows.push({region:zone.region,living,capacity,excess,met:excess===0n});
  }
  const total=count("world"),coveredLiving=rows.reduce((n,r)=>n+r.living,0n),uncoveredLiving=total-coveredLiving;
  return {world:world.id,time:world.time,revision:world.revision,template,states:[...states],total,coveredLiving,uncoveredLiving,completeCoverage:covered.size===world.leafIds().length,met:uncoveredLiving===0n&&rows.every(r=>r.met),excess:rows.reduce((n,r)=>n+r.excess,0n),zones:rows};
}
export { regionalCapacityAudit };
