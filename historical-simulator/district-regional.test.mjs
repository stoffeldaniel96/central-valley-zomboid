import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { DelayedResourceRoutes } from "./shipments.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";

let passed=0;
const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
const makeCargo=()=>{
  const w=new MacroWorld({id:"cargo-fixture",count:1});w.partition("world",[{id:"a",count:1},{id:"b",count:0},{id:"lane",kind:"cargo-transit",count:0}]);
  for(const [region,amount] of [["a",100],["b",10],["lane",0]])w.defineResource({region,id:"goods",unit:"q",amount});
  w.defineCondition({region:"a",id:"dispatch",value:true});w.defineCondition({region:"b",id:"arrival",value:true});return w;
};
const route={id:"goods",from:"a",to:"b",lane:"lane",resource:"goods",unit:"q",capacity:30,target:50,sourceFloor:10,travelTicks:3,dispatch:[{region:"a",id:"dispatch",value:true}],arrival:[{region:"b",id:"arrival",value:true}]};
const bindCargo=(w,resume=false)=>{
  const scheduler=new ActivationScheduler({world:w}),routes=new DelayedResourceRoutes({world:w});routes.add(route);routes.install(scheduler,{resume});return scheduler;
};
const goods=(w,r)=>w.resource(r,"goods").amount,stockTotal=w=>["a","b","lane"].reduce((n,r)=>n+goods(w,r),0n);
test(()=>{
  const w=makeCargo(),s=bindCargo(w);s.advance(1n);eq(goods(w,"a"),70n);eq(goods(w,"lane"),30n);eq(goods(w,"b"),10n);eq(stockTotal(w),110n);
  const dispatch=w.events()[0];eq(dispatch.flowId,"goods.dispatch");eq(dispatch.evidence.earliestArrival,4n);
  s.advance(3n);eq(goods(w,"b"),10n);eq(w.eventCount,1);
  w.setCondition({region:"b",id:"arrival",value:false,reason:"Closed fixture receiving route"});
  s.advance(6n);eq(goods(w,"lane"),30n);eq(goods(w,"b"),10n);
  w.setCondition({region:"a",id:"dispatch",value:false,reason:"No further dispatch"});
  const open=w.setCondition({region:"b",id:"arrival",value:true,reason:"Receiving route reopened"});s.advance(7n);
  eq(goods(w,"lane"),0n);eq(goods(w,"b"),40n);eq(stockTotal(w),110n);
  const arrival=w.events().find(e=>e.flowId==="goods.arrival");eq(arrival.at,7n);a(arrival.causes.includes(dispatch.id));a(arrival.causes.includes(open.id));eq(w.total,1n);
});
test(()=>{
  const w=makeCargo(),s=bindCargo(w);s.advance(1n);w.setCondition({region:"a",id:"dispatch",value:false,reason:"Stop dispatch"});
  const transfer=(from,to,n)=>w.commitResourceFlow({expectedRevision:w.revision,flowId:"fixture.other",kind:"transport",inputs:[{region:from,id:"goods",unit:"q",amount:n}],outputs:[{region:to,id:"goods",unit:"q",amount:n}],reason:"Fixture stock transfer"});
  transfer("a","b",20n);s.advance(4n);eq(goods(w,"lane"),30n);eq(goods(w,"b"),30n);
  const cp=decodeCheckpoint(encodeCheckpoint({world:w.checkpoint(),scheduler:s.checkpoint()})),r=MacroWorld.fromCheckpoint(cp.world),sr=bindCargo(r,true);sr.restoreCheckpoint(cp.scheduler);
  transfer("b","a",10n);r.commitResourceFlow({expectedRevision:r.revision,flowId:"fixture.other",kind:"transport",inputs:[{region:"b",id:"goods",unit:"q",amount:10n}],outputs:[{region:"a",id:"goods",unit:"q",amount:10n}],reason:"Fixture stock transfer"});
  s.advance(5n);sr.advance(5n);eq(goods(w,"b"),50n);eq(goods(w,"lane"),0n);eq(stockTotal(w),110n);same(w.checkpoint(),r.checkpoint());same(s.checkpoint(),sr.checkpoint());
});
test(()=>{
  const w=makeCargo(),routes=new DelayedResourceRoutes({world:w});routes.add(route);
  throws(()=>routes.add({...route,id:"duplicate"}));throws(()=>routes.add({...route,id:"bad",lane:"b",to:"lane"}));
  const invalid=new DelayedResourceRoutes({world:w});throws(()=>invalid.add({...route,travelTicks:0}));throws(()=>invalid.add({...route,arrival:[{region:"b",id:"missing",value:true}]}));
  const s=bindCargo(w);s.advance(1n);const cp=s.checkpoint(),r=MacroWorld.fromCheckpoint(w.checkpoint()),sr=bindCargo(r,true);
  cp.explicit.find(t=>t.rule==="shipments.arrival").payload.amount=31n;sr.restoreCheckpoint(cp);throws(()=>sr.advance(4n));eq(goods(r,"lane"),30n);eq(goods(r,"b"),10n);
});
const registry=makeDistrictRegistry(),start=(configuration=null,stages)=>startDistrict({registry,regional:true,configuration,...(stages?{stages}:{})});
const finish=(r,budget=1000)=>{let n=0;while(!r.status().complete){r.advance({budget});a(++n<100000)}return r};
const pair=(configuration=null,opts={})=>{const ordinary=start(configuration);ordinary.advance();return {ordinary,knox:forkKnox(ordinary,opts)}};
const conserved=r=>{const s=districtSnapshot(r.world);eq(s.total,260n);eq(Object.values(s.totals).reduce((n,x)=>n+x,0n),s.total);let end=0n;for(const p of r.world.ownershipRanges()){eq(p.start,end);end=p.end}eq(end,s.total);eq(r.world.summary("area.local").total+r.world.summary("area.adjacent").total+r.world.summary("area.transit").total,s.total)};
test(()=>{
  const r=start(),w=r.world;eq(w.summary("area.local").total,200n);eq(w.summary("area.adjacent").total,60n);eq(w.summary("area.transit").total,0n);
  r.advance();conserved(r);const departure=w.events().find(e=>e.reason==="Resolved route departure"&&e.evidence.mode==="boundary");a(departure);
  const ordinal=departure.ranges[0].start;eq(w.locate(ordinal).region,departure.to);const snapshot=districtSnapshot(w);a(snapshot.cargo.some(c=>c.food>0n));
  finish(r);conserved(r);eq(districtSnapshot(w).living,260n);eq(districtSnapshot(w).reanimated,0n);a(w.events().some(e=>e.reason==="Resolved route arrival"&&e.evidence.mode==="boundary"&&e.causes.includes(departure.id)));a(w.entityHistory(ordinal).some(e=>e.id===departure.id));
});
test(()=>{
  const {ordinary,knox}=pair();const prefix=ordinary.world.events();same(knox.world.events(),prefix);finish(knox);finish(ordinary);conserved(knox);conserved(ordinary);same(knox.world.events(0,prefix.length),prefix);eq(districtSnapshot(ordinary.world).living,260n);
  const es=knox.world.events(),failed=es.find(e=>e.reason==="Modeled isolation maintenance failure");a(failed,"Expected isolation maintenance failure");a(es.some(e=>e.reason==="Resolved failed isolation egress"&&e.causes.includes(failed.id)));a(!es.some(e=>e.reason==="Resolved symptomatic isolation"&&e.to===failed.region&&e.at>=failed.at));
  for(const region of ["farm","town","refuge","neighbor"])eq(knox.world.resource("isolation."+region,"maintenance").amount+knox.world.resource("isolation."+region,"spent-maintenance").amount,18n);
  a(knox.history.available({site:"isolation.town.records",kind:"service-record"}).residue.some(r=>r.eventId===failed.id)||knox.history.available({site:failed.region+".records",kind:"service-record"}).residue.some(r=>r.eventId===failed.id));
  for(const e of es.filter(e=>e.reason==="Resolved shipment arrival")){a(e.at>=e.evidence.earliestArrival);a(e.causes.some(id=>es[id-1].reason==="Resolved shipment dispatch"));eq(e.resources[0].debit,e.resources[1].credit)}
});
test(()=>{
  const {knox}=pair(null,{playableAt:120n});finish(knox);conserved(knox);
  const es=knox.world.events();a(es.some(e=>e.reason==="Resolved route arrival"&&e.evidence.destination==="neighbor"));a(es.some(e=>e.kind==="interaction"&&e.region==="neighbor"),"Expected cross-area outbreak spread");
  const before=encodeCheckpoint(knox.checkpoint());districtSnapshot(knox.world,{maxLiving:0});eq(encodeCheckpoint(knox.checkpoint()),before);
});
test(()=>{
  const {knox}=pair(null,{signals:[{rule:"district.road",key:"close",at:7n,priority:-2100,payload:{region:"neighbor",open:false}},{rule:"district.road",key:"reopen",at:12n,priority:-2100,payload:{region:"neighbor",open:true}}]});finish(knox);
  const es=knox.world.events();a(!es.some(e=>e.reason==="Resolved route arrival"&&e.evidence.destination==="neighbor"&&e.at>=7n&&e.at<12n));a(!es.some(e=>e.flowId==="food.route.neighbor.arrival"&&e.at>=7n&&e.at<12n));a(es.some(e=>e.flowId==="food.route.neighbor.arrival"&&e.at>=12n));conserved(knox);
});
test(()=>{
  const {knox:x}=pair(),{knox:y}=pair();finish(x);finish(y,1);same(x.checkpoint(),y.checkpoint());same(districtSnapshot(x.world),districtSnapshot(y.world));
  const {knox:k}=pair();k.advance({budget:40});const cp=decodeCheckpoint(encodeCheckpoint(k.checkpoint())),restored=HistoricalRun.restore({registry,checkpoint:cp});finish(k);finish(restored,3);same(k.checkpoint(),restored.checkpoint());same(k.history.available({site:"neighbor.records",limit:20}),restored.history.available({site:"neighbor.records",limit:20}));
});
console.log(passed+" regional continuity and shipment tests passed");
