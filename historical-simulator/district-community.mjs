import { CommunitySupply } from "./community-supply.mjs";
import { GROUPS,staffingThreshold } from "./district-livelihood.mjs";
import { stratifiedRanges } from "./selection.mjs";
const q=BigInt,min=(...xs)=>xs.reduce((a,b)=>a<b?a:b),size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const HEALTHY=["susceptible","resistant"];
const DEFAULTS={rawInitial:24,rawCapacity:48,rawRenewal:4,manufactureCap:2,manufacturePeriod:1,shelterRepairCap:1,shelterRepairCost:4,shelterRepairWorkers:4};
function communityParameters(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid community parameters");
  const c={...DEFAULTS,...raw};
  for(const [k,v] of Object.entries(c))if(!Object.hasOwn(DEFAULTS,k)||!Number.isSafeInteger(v)||v<0||v>1000000000)throw Error("Invalid community parameter: "+k);
  if(c.rawInitial>c.rawCapacity||!c.manufacturePeriod||!c.shelterRepairCost||!c.shelterRepairWorkers||c.shelterRepairCap>1)throw Error("Inconsistent community parameters");
  return c;
}
function initializeCommunity(w,c,regions){
  for(const region of regions){
    w.defineResource({region,id:"raw-material",unit:"q",amount:c.rawInitial});
    w.defineResource({region,id:"spent-shelter-repair",unit:"q",amount:0});
  }
}
function installCommunity(scheduler,c,regions,resume,labor){
  const w=scheduler.world,supply=new CommunitySupply({world:w,labor});
  for(const region of regions)supply.add({region,group:GROUPS.service,rawCap:c.rawCapacity,renewal:c.rawRenewal,period:c.manufacturePeriod,recipes:[
    {id:"repair-material",target:c.repairMaterial,limit:c.manufactureCap},
    {id:"disposition-material",target:c.dispositionMaterial,limit:c.manufactureCap},
    {id:"discharge-material",target:c.dispositionMaterial,limit:c.manufactureCap},
    {id:"training-material",target:c.trainingMaterial,limit:c.manufactureCap}
  ]});
  // Recovery and containment materials intentionally do not regenerate.
  supply.install(scheduler,{resume});
  scheduler.register({id:"community.rehabilitate",execute:({activation,time,schedule})=>{
    const r=activation.payload,s="shelter."+r,secured=w.condition(s,"secured"),staff=w.condition(r,"staffed");
    const healthy=w.groupRanges(GROUPS.service,{region:r,template:"human"}).filter(x=>HEALTHY.includes(x.state)),workers=labor.available(healthy),n=q(c.shelterRepairWorkers);
    const threats=region=>{const counts=w.summary(region).byTemplate.human?.counts??{};return (counts.reanimated??0n)+(counts["infected-corpse"]??0n)+(counts.ill??0n)};
    if(c.shelterRepairCap&&!secured.value&&staff.value&&!threats(r)&&!threats(s)&&size(workers)>=n&&w.resource(r,"repair-material").amount>=q(c.shelterRepairCost)){
      const chosen=stratifiedRanges(workers,n,{seed:r+"shelter-repair"+time}),rs=w.identityRanges({ranges:chosen,template:"human"}),actor=rs[0],support=rs.map((x,i)=>i===0?{...x,start:x.start+1n}:x).filter(x=>x.start<x.end),cost=q(c.shelterRepairCost);
      const e=w.commitResourceFlow({expectedRevision:w.revision,flowId:"community.shelter-repair."+r,kind:"production",inputs:[{region:r,id:"repair-material",unit:"q",amount:cost}],outputs:[{region:r,id:"spent-shelter-repair",unit:"q",amount:cost}],workers:{region:r,template:"human",state:actor.state,count:1n,ranges:[{start:actor.start,end:actor.start+1n}],group:GROUPS.service},supportingWorkers:support.length?[{region:r,template:"human",states:HEALTHY,group:GROUPS.service,ranges:support}]:[],requirements:[{region:r,id:"staffed",value:true},{region:s,id:"secured",value:false}],reason:"Resolved shelter rehabilitation",evidence:{workerCount:n,materialCost:cost}});
      labor.claim({id:"work:"+e.id,ranges:chosen,end:time+1n});
      w.setCondition({region:s,id:"secured",value:true,reason:"Shelter restored after committed rehabilitation",causes:[e.id]});
    }
    schedule("community.rehabilitate",{key:r,at:time+1n,priority:-1315,payload:r});
  }});
  if(!resume)for(const r of regions)scheduler.schedule("community.rehabilitate",{key:r,at:1n,priority:-1315,payload:r});
}
export { communityParameters,initializeCommunity,installCommunity };
