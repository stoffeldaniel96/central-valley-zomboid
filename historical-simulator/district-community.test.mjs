import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { LaborCalendar } from "./labor-calendar.mjs";
import { CommunitySupply } from "./community-supply.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { GROUPS } from "./district-livelihood.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
let passed=0;const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
test(()=>{
  const n=10n**24n,w=new MacroWorld({id:"locality",count:n});w.partition("world",[{id:"a",count:n/2n},{id:"b",count:n/2n}]);w.defineGroup({id:"workers",members:[{start:2n,end:5n},{start:n/2n-2n,end:n/2n+3n}]});
  const check=()=>{for(const r of ["a","b"]){const expected=w.identityRanges({ranges:w.groupMembers("workers"),template:"human"}).filter(x=>x.region===r);same(w.groupRanges("workers",{region:r,template:"human"}),expected)}};
  check();w.transferRanges({from:"a",to:"b",template:"human",state:"living",ranges:[{start:3n,end:4n}],expectedRevision:w.revision,reason:"Fixture relocation"});check();
  w.commitGroupChange({expectedRevision:w.revision,region:"b",template:"human",states:["living"],kind:"group",fromGroup:"workers",ranges:[{start:3n,end:4n}],reason:"Fixture membership change"});check();eq(size(w.groupRanges("workers")),7n);
});
function setup({renewal=2,workers=true}={}){
  const w=new MacroWorld({id:"supply",count:20});w.defineGroup({id:"staff",members:workers?[{start:0n,end:3n}]:[]});
  for(const [id,amount] of [["raw-material",2],["goods",0],["spent",0]])w.defineResource({region:"world",id,unit:"q",amount});
  const scheduler=new ActivationScheduler({world:w}),labor=new LaborCalendar(w),supply=new CommunitySupply({world:w,labor});
  supply.add({region:"world",group:"staff",states:["living"],rawCap:4,renewal,recipes:[{id:"goods",target:2,limit:2}]});
  supply.install(scheduler);
  scheduler.register({id:"demand",execute:({time,schedule})=>{const n=w.resource("world","goods").amount;if(n)w.commitResourceFlow({expectedRevision:w.revision,kind:"production",flowId:"demand",inputs:[{region:"world",id:"goods",unit:"q",amount:n}],outputs:[{region:"world",id:"spent",unit:"q",amount:n}],reason:"Fixture demand"});schedule("demand",{key:"world",at:time+1n,priority:0})}});
  scheduler.schedule("demand",{key:"world",at:1n,priority:0});return {w,scheduler};
}
test(()=>{
  const {w,scheduler}=setup();scheduler.advance(120n);eq(w.resource("world","spent").amount,240n);
  const ev=w.events(),renewed=ev.filter(e=>e.boundary).reduce((n,e)=>n+e.resources[0].credit,0n);
  eq(w.resource("world","raw-material").amount+w.resource("world","goods").amount+w.resource("world","spent").amount,2n+renewed);eq(w.total,20n);
});
test(()=>{
  const {w,scheduler}=setup({renewal:0});scheduler.advance(120n);eq(w.resource("world","spent").amount,2n);eq(w.resource("world","raw-material").amount,0n);
  const x=setup({workers:false});x.scheduler.advance(120n);eq(x.w.resource("world","spent").amount,0n);eq(x.w.resource("world","raw-material").amount,4n);
});
const registry=makeDistrictRegistry(),start=(configuration={})=>startDistrict({registry,community:true,configuration:{...configuration,regional:{boundaryCap:0,...configuration.regional}},stages:[{id:"prefix",at:6n},{id:"playable",at:120n,playable:true}]}),finish=(r,budget=1000)=>{let i=0;while(!r.status().complete){r.advance({budget});a(++i<500000)}return r};
test(()=>{
  const r=start(),w=r.world;r.advance();const off=w.setCondition({region:"shelter.town",id:"secured",value:false,reason:"Fixture shelter failure"});r.scheduler.advance(7n);
  const repair=w.events().find(e=>e.flowId==="community.shelter-repair.town");a(repair);a(repair.causes.includes(off.id));eq(repair.participants.count+repair.supportingWorkers.reduce((n,p)=>n+p.count,0n),4n);
  const restore=w.events().find(e=>e.reason==="Shelter restored after committed rehabilitation");a(restore.causes.includes(repair.id));eq(w.condition("shelter.town","secured").value,true);eq(w.resource("town","spent-shelter-repair").amount,4n);
  finish(r);a(w.events().some(e=>e.flowId==="community.supply.make.town.repair-material"));eq(w.resource("town","repair-material").amount,80n);eq(districtSnapshot(w).living,260n);
});
test(()=>{
  const r=start({community:{shelterRepairCap:0}});r.advance();const w=r.world;w.setCondition({region:"shelter.town",id:"secured",value:false,reason:"Fixture shelter failure"});finish(r);eq(w.condition("shelter.town","secured").value,false);a(!w.events().some(e=>e.flowId==="community.shelter-repair.town"));
});
test(()=>{
  const o=startDistrict({registry,community:true});o.advance();const k=forkKnox(o,{playableAt:120n});k.advance({budget:100});const cp=decodeCheckpoint(encodeCheckpoint(k.checkpoint())),r=HistoricalRun.restore({registry,checkpoint:cp});finish(k);finish(r,7);same(k.checkpoint(),r.checkpoint());finish(o);eq(districtSnapshot(o.world).living,260n);eq(districtSnapshot(k.world).total,260n);
  const busy=new Map();for(const e of k.world.events().filter(e=>e.kind==="resource-flow"&&e.participants?.group)){const rs=[...e.participants.ranges,...(e.supportingWorkers??[]).flatMap(p=>p.ranges)],previous=busy.get(e.at)??[];a(!rs.some(x=>previous.some(y=>x.start<y.end&&y.start<x.end)),"Duplicate labor");busy.set(e.at,[...previous,...rs])}
});
console.log(passed+" community continuity and membership locality tests passed");
