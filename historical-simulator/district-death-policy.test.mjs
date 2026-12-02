import { MacroWorld } from "./macro-world.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";

let passed=0;const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
const registry=makeDistrictRegistry(),start=()=>startDistrict({registry,protective:true,configuration:{protection:{ordinaryDeathReanimation:1}}});
const finish=r=>{while(!r.status().complete)r.advance({budget:1000});return r};
const kill=(w,ordinal)=>w.transitionEntity({ordinal,expectedRevision:w.revision,to:"dead",reason:"Explicit fixture ordinary mortality"});
test(()=>{
  const n=10n**24n,w=new MacroWorld({id:"exact",count:n});w.partition("world",[{id:"a",count:n/2n},{id:"b",count:n/2n}]);
  const ranges=[{start:n/2n-2n,end:n/2n+3n},{start:n-4n,end:n-1n}];
  eq(w.identityRanges({ranges,state:"living"}).length,3);
  const ev=w.transitionRanges({ranges,expectedRevision:w.revision,template:"human",from:"living",to:"dead",reason:"Exact compressed fixture"});
  eq(ev.count,8n);eq(ev.effects.length,2);eq(w.summary().counts.dead,8n);eq(w.locate(n/2n-3n).state,"living");eq(w.locate(n-1n).state,"living");eq(w.locate(n/2n).state,"dead");
  eq(w.total,n);same(MacroWorld.fromCheckpoint(w.checkpoint()).checkpoint(),w.checkpoint());
});
test(()=>{
  const w=new MacroWorld({id:"atomic",count:10});w.partition("world",[{id:"a",count:5},{id:"b",count:5}]);const death=w.transition({region:"a",from:"living",to:"dead",count:1,reason:"fixture"});
  const cp=w.checkpoint(),req={expectedRevision:w.revision,template:"human",from:"living",to:"dead",reason:"fixture"};
  throws(()=>w.transitionRanges({...req,ranges:[{start:1n,end:3n},{start:2n,end:4n}]}));
  throws(()=>w.transitionRanges({...req,ranges:[{start:0n,end:2n}]}));
  throws(()=>w.transitionRanges({...req,ranges:[{start:8n,end:11n}]}));
  throws(()=>w.transitionRanges({...req,ranges:[{start:1n,end:2n}],expectedRevision:w.revision-1}));
  throws(()=>w.transitionRanges({...req,ranges:[{start:1n,end:2n}],causes:[death.id+1]}));
  same(w.checkpoint(),cp);
  const e=w.transitionRanges({...req,ranges:[{start:8n,end:9n},{start:1n,end:3n}],causes:[death.id]});eq(e.count,3n);same(e.causes,[death.id]);eq(w.summary().counts.dead,4n);
});
test(()=>{
  const r=start(),w=r.world;const id=[...w.ranges("farm","susceptible","human")][0].start;kill(w,id);finish(r);
  eq(w.locate(id).state,"dead");eq(districtSnapshot(w).reanimated,0n);a(!w.events().some(e=>e.evidence?.policy==="post-outbreak-ordinary-death-v1"));
});
test(()=>{
  const o=start(),w=o.world,pre=[...w.ranges("farm","susceptible","human")][0].start;const preEvent=kill(w,pre);o.advance();
  const k=finish(forkKnox(o,{playableAt:7n})),v=k.world,id=pre+1n,other=pre+2n;
  const death=kill(v,id),death2=kill(v,other);
  const move=v.transferEntity({ordinal:id,expectedRevision:v.revision,to:"refuge",reason:"Fixture movement of deceased identity",causes:[death.id]});
  v.transitionEntity({ordinal:other,expectedRevision:v.revision,to:"destroyed",reason:"Fixture terminal disposition",causes:[death2.id]});
  k.scheduler.advance(7n);
  eq(v.locate(pre).state,"dead");eq(v.locate(id).state,"infected-corpse");eq(v.locate(id).region,"refuge");eq(v.locate(other).state,"destroyed");
  const e=v.events().find(e=>e.evidence?.deathEvent===death.id);a(e);eq(e.effects[0].region,"refuge");eq(e.effects[0].ranges[0].start,id);a(e.causes.includes(death.id));a(e.causes.includes(v.condition("world","outbreak").lastEvent));
  a(!v.events().some(e=>e.evidence?.deathEvent===preEvent.id||e.evidence?.deathEvent===death2.id));eq(v.total,200n);
  k.scheduler.advance(9n);eq(v.locate(id).state,"reanimated");
  a(v.entityHistory(id).some(e=>e.id===move.id));a(v.entityHistory(id).some(e=>e.id===death.id));a(v.entityHistory(id).some(e=>e.to==="reanimated"));eq(o.world.locate(id).state,"susceptible");
  a(k.history.available({site:"refuge.records",kind:"population-record"}).residue.some(r=>r.eventId===e.id));
});
test(()=>{
  const o=start();o.advance();const k=finish(forkKnox(o,{playableAt:7n})),w=k.world;
  const id=[...w.ranges("farm","susceptible","human")][0].start;kill(w,id);
  const cp=decodeCheckpoint(encodeCheckpoint(k.checkpoint())),r=HistoricalRun.restore({registry,checkpoint:cp});
  eq(r.world.locate(id).state,"dead");k.scheduler.advance(10n);while(!r.scheduler.advance(10n,{budget:1}).complete){}
  same(k.checkpoint(),r.checkpoint());eq(r.world.locate(id).state,"reanimated");
});
test(()=>{
  const c={foodReserve:8,initialFoodPerCitizen:2,mealReserve:2,protection:{ordinaryDeathReanimation:1,isolationCapacity:0,farmShelter:0,townShelter:0,refugeShelter:0,defenseCap:0}};
  const o=startDistrict({registry,protective:true,configuration:c});o.advance();
  const k=finish(forkKnox(o,{playableAt:120n,signals:[{rule:"district.road",key:"close-farm",at:7n,priority:-2100,payload:{region:"farm",open:false}},{rule:"district.road",key:"close-refuge",at:7n,priority:-2100,payload:{region:"refuge",open:false}}]}));
  const ev=k.world.events(),ordinaryDeaths=ev.filter(e=>e.to==="dead"&&e.lifecycle?.requirement==="nutrition"&&e.id>k.world.condition("world","outbreak").lastEvent);
  a(ordinaryDeaths.length>0,"Expected resource-caused ordinary deaths");
  for(const death of ordinaryDeaths)a(ev.some(e=>e.evidence?.deathEvent===death.id),"Missing ordinary-death response");
  eq(k.world.total,200n);eq(Object.values(districtSnapshot(k.world).totals).reduce((n,v)=>n+v,0n),200n);
});
console.log(passed+" exact range and fictional ordinary-death tests passed");
