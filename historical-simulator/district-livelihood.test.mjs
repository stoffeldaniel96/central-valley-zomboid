import { MacroWorld } from "./macro-world.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { assignedCount,GROUPS } from "./district-livelihood.mjs";
import { regionalCapacityAudit } from "./capacity-audit.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
let passed=0;
const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
const registry=makeDistrictRegistry(),start=(configuration=null,stages)=>startDistrict({registry,livelihood:true,configuration,...(stages?{stages}:{})});
const finish=(r,budget=1000)=>{let n=0;while(!r.status().complete){r.advance({budget});a(++n<100000)}return r};
const pair=(configuration=null,opts={})=>{const ordinary=start(configuration);ordinary.advance();return {ordinary,knox:forkKnox(ordinary,opts)}};
const member=(w,group,range)=>w.groupMembers(group).some(r=>r.start<=range.start&&r.end>=range.end);
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
test(()=>{
  const w=new MacroWorld({id:"exact-workers",count:10});w.partition("world",[{id:"a",count:5},{id:"b",count:5}]);w.defineGroup({id:"workers",members:[{start:1n,end:3n}]});w.defineResource({region:"a",id:"food",unit:"q",amount:0});
  const args={expectedRevision:w.revision,flowId:"produce",kind:"production",boundary:"fixture",outputs:[{region:"a",id:"food",unit:"q",amount:2}],reason:"Fixture exact workers"};
  const worker={region:"a",template:"human",state:"living",count:2,group:"workers"};
  const cp=w.checkpoint();
  for(const ranges of [[{start:0n,end:2n}],[{start:1n,end:2n}],[{start:5n,end:7n}],[{start:1n,end:3n},{start:2n,end:3n}]])throws(()=>w.commitResourceFlow({...args,workers:{...worker,ranges}}));
  throws(()=>w.commitResourceFlow({...args,workers:worker}));same(w.checkpoint(),cp);
  const e=w.commitResourceFlow({...args,workers:{...worker,ranges:[{start:1n,end:3n}]}});
  eq(e.participants.group,"workers");eq(e.participants.ranges[0].start,1n);eq(w.resource("a","food").amount,2n);same(MacroWorld.fromCheckpoint(w.checkpoint()).checkpoint(),w.checkpoint());
});
test(()=>{
  const w=start().world,f=w.groupMembers(GROUPS.food),s=w.groupMembers(GROUPS.service);
  a(f.length&&s.length);a(f.every(x=>s.every(y=>x.end<=y.start||x.start>=y.end)));
  eq(assignedCount(w,"service","town"),30n);eq(assignedCount(w,"food","town"),30n);
  const id=w.identityRanges({ranges:s,template:"human"}).find(r=>r.region==="town").start;
  w.transferEntity({ordinal:id,expectedRevision:w.revision,to:"neighbor",reason:"Fixture worker relocation"});
  eq(assignedCount(w,"service","town"),29n);eq(assignedCount(w,"service","neighbor"),16n);same(w.groupMembers(GROUPS.service),s);
  w.transitionEntity({ordinal:id,expectedRevision:w.revision,to:"incubating",reason:"Fixture worker unavailable"});
  eq(assignedCount(w,"service","neighbor"),15n);same(w.groupMembers(GROUPS.service),s);
});
test(()=>{
  const r=finish(start()),w=r.world,s=districtSnapshot(w);eq(s.total,260n);eq(s.living,260n);eq(s.reanimated,0n);
  const es=w.events().filter(e=>e.reason==="Resolved assigned livelihood production");a(es.length>0);a(es.some(e=>e.participants.region==="neighbor"));
  for(const e of es){eq(e.participants.group,GROUPS.food);a(e.participants.ranges.every(r=>member(w,GROUPS.food,r)));a(e.resources[0].credit<=e.participants.count*8n)}
  a(!w.events().some(e=>e.flowId==="food.production"));
});
test(()=>{
  const o=start(null,[{id:"first",at:6n},{id:"playable",at:36n,playable:true}]);o.advance();
  const w=o.world;const off=w.setCondition({region:"isolation.town",id:"secured",value:false,reason:"Fixture failed empty facility"});
  finish(o);const ev=w.events(),repair=ev.find(e=>e.flowId==="livelihood.repair.town");a(repair);a(repair.causes.includes(off.id));eq(repair.participants.group,GROUPS.service);eq(repair.resources[0].debit,4n);
  const restored=ev.find(e=>e.reason==="Isolation restored after committed repair"&&e.region==="isolation.town");a(restored.causes.includes(repair.id));eq(w.condition("isolation.town","secured").value,true);
  eq(w.resource("town","repair-material").amount,76n);
});
test(()=>{
  const o=start({livelihood:{repairMaterial:0}});o.advance();const w=o.world;w.setCondition({region:"isolation.town",id:"secured",value:false,reason:"Fixture failed empty facility"});finish(o);
  eq(w.condition("isolation.town","secured").value,false);a(!w.events().some(e=>e.flowId==="livelihood.repair.town"));
});
test(()=>{
  const {ordinary,knox}=pair({townStaff:50,contactCap:1,evacuationCap:1,regional:{boundaryCap:0,isolationGuardStaff:1},protection:{shelterAdmission:0}},{playableAt:120n}),prefix=ordinary.world.events();finish(knox);const w=knox.world,s=districtSnapshot(w);same(w.events(0,prefix.length),prefix);
  eq(s.total,260n);eq(Object.values(s.totals).reduce((n,v)=>n+v,0n),260n);
  const es=w.events(),maintenance=es.filter(e=>e.reason==="Resolved assigned isolation maintenance"),replenish=es.filter(e=>e.reason==="Resolved assigned institutional replenishment");a(maintenance.length>0,"Expected assigned maintenance");a(replenish.length>0,"Expected assigned replenishment");
  for(const e of [...maintenance,...replenish]){eq(e.participants.group,GROUPS.service);a(e.participants.ranges.every(r=>member(w,GROUPS.service,r)))}
  for(const region of ["farm","town","refuge","neighbor"])eq(w.resource(region,"repair-material").amount+w.resource("isolation."+region,"maintenance").amount+w.resource("isolation."+region,"spent-maintenance").amount,98n);
});
test(()=>{
  const r=start(),w=r.world,cp=encodeCheckpoint(w.checkpoint()),zones=[{region:"area.local",capacity:100},{region:"area.adjacent",capacity:50},{region:"area.transit",capacity:0}];
  const audit=regionalCapacityAudit(w,{zones});eq(audit.total,260n);eq(audit.excess,110n);eq(audit.uncoveredLiving,0n);eq(audit.completeCoverage,true);eq(audit.met,false);
  const partial=regionalCapacityAudit(w,{zones:[{region:"area.local",capacity:200}]});eq(partial.uncoveredLiving,60n);eq(partial.met,false);
  throws(()=>regionalCapacityAudit(w,{zones:[{region:"area.local",capacity:200},{region:"town",capacity:120}]}));throws(()=>regionalCapacityAudit(w,{zones:[{region:"area.local",capacity:-1}]}));eq(encodeCheckpoint(w.checkpoint()),cp);
});
test(()=>{
  const {knox:x}=pair(),{knox:y}=pair();finish(x);finish(y,1);same(x.checkpoint(),y.checkpoint());
  const {knox:k}=pair();k.advance({budget:60});const cp=decodeCheckpoint(encodeCheckpoint(k.checkpoint())),r=HistoricalRun.restore({registry,checkpoint:cp});finish(k);finish(r,3);same(k.checkpoint(),r.checkpoint());same(k.history.occurrences({limit:50}),r.history.occurrences({limit:50}));
});
test(()=>{
  // Keep the ordinary world, close the primary agricultural hub's road,
  // and let distributed production sustain the public regions.
  const r=start({regional:{boundaryCap:0}},[{id:"first",at:6n},{id:"playable",at:120n,playable:true}]);r.advance();
  const w=r.world,closed=w.setCondition({region:"farm",id:"road-open",value:false,reason:"Fixture hub route outage"});finish(r);
  eq(districtSnapshot(w).living,260n);
  a(!w.events().some(e=>e.reason==="Resolved shipment dispatch"&&e.id>closed.id));
  for(const region of ["town","refuge","neighbor"])a(w.events().some(e=>e.flowId==="livelihood.food."+region&&e.at>60n),"Expected independent local production");
});
console.log(passed+" livelihood and capacity audit tests passed");
