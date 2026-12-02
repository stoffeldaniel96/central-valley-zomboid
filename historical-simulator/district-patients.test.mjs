import { MacroWorld } from "./macro-world.mjs";
import { projectOccurrence } from "./history-model.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
let passed=0;const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
test(()=>{
  const w=new MacroWorld({id:"service",count:20});w.partition("world",[{id:"public",count:10},{id:"facility",count:10},{id:"archive",count:0}]);w.defineGroup({id:"staff",members:[{start:0n,end:3n}]});w.defineResource({region:"public",id:"material",unit:"q",amount:4});w.defineResource({region:"public",id:"spent",unit:"q",amount:0});
  const args={expectedRevision:w.revision,flowId:"fixture",kind:"production",inputs:[{region:"public",id:"material",unit:"q",amount:2}],outputs:[{region:"public",id:"spent",unit:"q",amount:2}],workers:{region:"public",template:"human",state:"living",count:1,ranges:[{start:0n,end:1n}],group:"staff"},subject:{region:"facility",template:"human",state:"living",destination:"archive",ranges:[{start:10n,end:12n}]},reason:"Fixture service"};
  const cp=w.checkpoint();throws(()=>w.commitResourceFlow({...args,subject:{...args.subject,region:"public",ranges:[{start:0n,end:1n}]}}));throws(()=>w.commitResourceFlow({...args,subject:{...args.subject,ranges:[{start:9n,end:12n}]}}));throws(()=>w.commitResourceFlow({...args,inputs:[{region:"public",id:"material",unit:"q",amount:5}]}));throws(()=>w.commitResourceFlow({...args,expectedRevision:w.revision-1}));same(w.checkpoint(),cp);
  const e=w.commitResourceFlow(args);eq(e.effects[0].count,2n);eq(w.locate(10n).region,"archive");eq(w.locate(12n).region,"facility");eq(w.total,20n);eq(w.resource("public","material").amount,2n);eq(projectOccurrence(e).roles.length,2);a(projectOccurrence(e).effects.some(x=>x.kind==="transfer"&&x.to==="archive"));a(w.entityHistory(10n).some(x=>x.id===e.id));same(MacroWorld.fromCheckpoint(w.checkpoint()).checkpoint(),w.checkpoint());
});
const registry=makeDistrictRegistry(),start=(configuration={})=>startDistrict({registry,patients:true,configuration:{...configuration,regional:{boundaryCap:0,...configuration.regional},workforce:{trainingCap:0,...configuration.workforce}},stages:[{id:"prefix",at:6n},{id:"playable",at:36n,playable:true}]}),finish=(r,budget=1000)=>{let i=0;while(!r.status().complete){r.advance({budget});a(++i<100000)}return r};
const patient=(w,r="town")=>[...w.ranges(r,"susceptible","human")].at(-1).end-1n;
const infect=(w,id)=>w.transitionEntity({ordinal:id,expectedRevision:w.revision,to:"incubating",reason:"Fixture infection"});
const move=(w,id,to)=>w.transferEntity({ordinal:id,expectedRevision:w.revision,to,reason:"Fixture transfer"});
const event=(w,action)=>w.events().find(e=>e.evidence?.action===action);
test(()=>{
  const r=start({patients:{recoveryCap:2,recoveryMaterial:4}}),w=r.world;r.advance();const id=patient(w);infect(w,id);move(w,id,"isolation.town");r.scheduler.advance(10n);
  const care=event(w,"recovery");a(care,"Expected recovery");eq(care.effects[0].from,"ill");eq(care.effects[0].to,"resistant");eq(w.locate(id).state,"resistant");eq(w.locate(id).region,"town");const discharge=event(w,"discharge");a(discharge);eq(discharge.effects[0].destination,"town");a(discharge.causes.includes(care.id));eq(w.resource("town","recovery-material").amount,3n);eq(w.resource("town","spent-recovery-material").amount,1n);eq(w.summary("isolation.town").total,0n);
  finish(r);a(r.history.available({site:"isolation.town.records",kind:"patient-record"}).residue.some(x=>x.eventId===care.id));a(r.history.available({site:"town.records",kind:"disposition-record"}).residue.some(x=>x.eventId===discharge.id));
});
test(()=>{
  const r=start({patients:{containmentCap:0,dischargeCap:0}}),w=r.world;r.advance();const id=patient(w);infect(w,id);move(w,id,"isolation.town");r.scheduler.advance(10n);eq(w.locate(id).state,"ill");a(!event(w,"recovery"));r.scheduler.advance(14n);eq(w.locate(id).state,"infected-corpse");r.scheduler.advance(15n);eq(w.locate(id).state,"reanimated");a(!event(w,"mortuary"));
});
test(()=>{
  const r=start({patients:{containmentCap:1,containmentMaterial:2,dispositionMaterial:2}}),w=r.world;r.advance();const id=patient(w);infect(w,id);move(w,id,"isolation.town");r.scheduler.advance(14n);const c=event(w,"containment"),m=event(w,"mortuary");a(c,"Expected finite containment");a(m,"Expected actual mortuary disposition");a(m.causes.includes(c.id));eq(w.locate(id).state,"destroyed");eq(w.locate(id).region,"mortuary.town");eq(w.summary("isolation.town").total,0n);eq(w.resource("town","containment-material").amount,1n);eq(w.resource("town","disposition-material").amount,1n);eq(w.total,260n);a(w.entityHistory(id).some(e=>e.id===m.id));
});
test(()=>{
  const r=start({protection:{ordinaryDeathReanimation:1},patients:{mortuaryCapacity:1,dispositionMaterial:4}}),w=r.world;r.advance();const ids=[patient(w),patient(w)-1n];for(const id of ids){w.transitionEntity({ordinal:id,expectedRevision:w.revision,to:"dead",reason:"Fixture ordinary death"});move(w,id,"isolation.town")}r.scheduler.advance(8n);
  eq(w.summary("mortuary.town").total,1n);eq(w.summary("isolation.town").total,1n);for(const id of ids)eq(w.locate(id).state,"dead");eq(w.resource("town","disposition-material").amount,3n);a(!event(w,"containment"));
});
test(()=>{
  const r=start({patients:{recoveryCap:2,recoveryMaterial:0,containmentMaterial:0,dispositionMaterial:0}}),w=r.world;r.advance();const id=patient(w);infect(w,id);move(w,id,"isolation.town");r.scheduler.advance(16n);eq(w.locate(id).state,"reanimated");a(!event(w,"recovery")&&!event(w,"containment")&&!event(w,"mortuary"));
});
test(()=>{
  const r=start({patients:{recoveryCap:2,recoveryMaterial:4,dischargeCap:0}}),w=r.world;r.advance();const id=patient(w);infect(w,id);move(w,id,"isolation.town");r.scheduler.advance(10n);eq(w.locate(id).state,"resistant");eq(w.locate(id).region,"isolation.town");a(w.resource("isolation.town","food").amount>0n);const cp=decodeCheckpoint(encodeCheckpoint(r.checkpoint())),restored=HistoricalRun.restore({registry,checkpoint:cp});finish(r);finish(restored,1);same(r.checkpoint(),restored.checkpoint());eq(w.locate(id).state,"resistant");
});
test(()=>{
  const o=startDistrict({registry,patients:true});o.advance();const k=forkKnox(o,{playableAt:120n});finish(k);finish(o);eq(districtSnapshot(o.world).living,260n);const w=k.world,s=districtSnapshot(w);eq(s.total,260n);eq(Object.values(s.totals).reduce((n,v)=>n+v,0n),260n);
  const busy=new Map();for(const e of w.events().filter(e=>e.kind==="resource-flow"&&e.participants?.group)){const rs=[...e.participants.ranges,...(e.supportingWorkers??[]).flatMap(p=>p.ranges)],previous=busy.get(e.at)??[];a(!rs.some(x=>previous.some(y=>x.start<y.end&&y.start<x.end)),"Duplicate economic/service worker");busy.set(e.at,[...previous,...rs])}
});
console.log(passed+" patient service and mortuary continuity tests passed");
