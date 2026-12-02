import { proportionalTravel } from "./district-mobility.mjs";
const q=BigInt,min=(...xs)=>xs.reduce((a,b)=>a<b?a:b),HEALTHY=["susceptible","resistant"];
const GROUPS={food:"workforce.food",service:"workforce.service"};
const DEFAULTS={foodWorkerPercent:25,foodPerWorker:8,serviceThresholdPercent:40,repairMaterial:80,repairCost:4,replenishCap:3,localFoodCapacity:24,shelterProduction:1};
function livelihoodParameters(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid livelihood parameters");
  const c={...DEFAULTS,...raw};
  for(const [k,v] of Object.entries(c))if(!Object.hasOwn(DEFAULTS,k)||!Number.isSafeInteger(v)||v<0||v>1000000000)throw Error("Invalid livelihood parameter: "+k);
  if(c.foodWorkerPercent>100||c.serviceThresholdPercent<1||c.serviceThresholdPercent>100||!c.foodPerWorker||!c.repairCost||!c.localFoodCapacity||c.shelterProduction>1)throw Error("Inconsistent livelihood parameters");
  return c;
}
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
function take(ranges,count){
  const picked=[],rest=[];let n=count;
  for(const r of ranges){const k=min(n,r.end-r.start);if(k)picked.push({...r,end:r.start+k});if(k<r.end-r.start)rest.push({...r,start:r.start+k});n-=k}
  if(n)throw Error("Insufficient workforce");return {picked,rest};
}
function allocate(ranges,count){
  const states=HEALTHY.map(state=>({state,count:size(ranges.filter(r=>r.state===state))}));
  const allocations=proportionalTravel(states,count),picked=[],rest=[];
  for(const state of HEALTHY){const a=take(ranges.filter(r=>r.state===state),allocations.find(p=>p.state===state)?.count??0n);picked.push(...a.picked);rest.push(...a.rest)}
  return {picked,rest};
}
function initializeLivelihood(w,c,regions){
  const members={food:[],service:[]};
  for(const r of regions){
    const available=[...w.ranges(r)].filter(x=>x.template==="human"&&HEALTHY.includes(x.state));
    const service=allocate(available,min(size(available),q(c[r+"Staff"])));
    const food=allocate(service.rest,min(size(service.rest),q(c[r])*q(c.foodWorkerPercent)/100n));
    members.service.push(...service.picked);members.food.push(...food.picked);
    w.defineResource({region:r,id:"repair-material",unit:"q",amount:c.repairMaterial});
  }
  for(const role of Object.keys(GROUPS))w.defineGroup({id:GROUPS[role],kind:"occupation",members:members[role].map(({start,end})=>({start,end}))});
}
function assigned(w,role,region){
  const members=w.groupMembers(GROUPS[role]);
  if(!members.length)return [];
  return w.identityRanges({ranges:members,template:"human"}).filter(r=>r.region===region&&HEALTHY.includes(r.state));
}
function assignedCount(w,role,region){return size(assigned(w,role,region))}
function staffingThreshold(c,r){return (q(c[r+"Staff"])*q(c.serviceThresholdPercent)+99n)/100n}
const stock=(w,r,id)=>w.resource(r,id).amount;
const line=(region,id,amount)=>({region,id,unit:"q",amount});
function installLivelihood(scheduler,c,regions,resume,{labor=null}={}){
  const w=scheduler.world;
  const availableWorkers=(role,region)=>{const rs=assigned(w,role,region);return labor?labor.available(rs):rs};
  const claim=(e,ranges)=>{if(labor)labor.claim({id:"work:"+e.id,ranges,end:w.time+1n})};
  const support=(service,region)=>{if(!labor)return [];const remaining=service.map((r,i)=>i===0?{...r,start:r.start+1n}:r).filter(r=>r.start<r.end);return remaining.length?[{region,template:"human",group:GROUPS.service,states:HEALTHY,ranges:remaining}]:[]};
  const consume=(pool,n)=>{const a=take(pool,n);pool.splice(0,pool.length,...a.rest);return a.picked};
  // Split a mixed-state workforce into exact homogeneous ledger participants.
  // One worker is allocated at most once in each institutional service tick.
  function work(pool,n,role,region,make){
    const picked=consume(pool,n);
    for(const state of HEALTHY){
      const ranges=picked.filter(r=>r.state===state),count=size(ranges);if(!count)continue;
      const request=make(count);
      const e=w.commitResourceFlow({expectedRevision:w.revision,kind:"production",...request,workers:{region,template:"human",state,count,ranges,group:GROUPS[role]}});claim(e,ranges);
    }
  }
  scheduler.register({id:"livelihood.food",execute:({activation,time,schedule})=>{
    const region=activation.payload,publicRegion=region.startsWith("shelter.")?region.slice(8):region,isShelter=region!==publicRegion;
    const pool=availableWorkers("food",region),capacity=q(isShelter?c[publicRegion+"Shelter"]:publicRegion==="town"?c.townCapacity:publicRegion==="neighbor"?c.neighborCapacity:publicRegion==="refuge"?c.refugeCapacity:c.farm)*q(c.localFoodCapacity);
    let room=capacity>stock(w,region,"food")?capacity-stock(w,region,"food"):0n;
    const available=room?min(size(pool),(room+q(c.foodPerWorker)-1n)/q(c.foodPerWorker)):0n;
    if(available)work(pool,available,"food",region,count=>{
      const amount=min(room,count*q(c.foodPerWorker));room-=amount;
      return {flowId:"livelihood.food."+region,boundary:"Declared local agricultural output",outputs:[line(region,"food",amount)],reason:"Resolved assigned livelihood production",evidence:{perWorker:q(c.foodPerWorker),capacity,occupation:GROUPS.food}};
    });
    schedule("livelihood.food",{key:region,at:time+1n,priority:-40,payload:region});
  }});
  scheduler.register({id:"livelihood.institution",execute:({activation,time,schedule})=>{
    const r=activation.payload,iso="isolation."+r,pool=availableWorkers("service",r),healthy=size(pool),threshold=q(c.isolationGuardStaff),cost=q(c.isolationMaintenanceCost),staff=w.condition(r,"staffed"),secured=w.condition(iso,"secured");
    const occupied=w.summary(iso).total;
    const materials=()=>stock(w,r,"repair-material"),upkeep=()=>stock(w,iso,"maintenance");
    // Replenish finite support by converting real local material, not by
    // resetting the stock. Reserve labor for today's essential service.
    const serviceWorkers=occupied&&secured.value&&staff.value&&healthy>=threshold?threshold:0n;
    const replenish=min(q(c.replenishCap),materials(),size(pool)>serviceWorkers?size(pool)-serviceWorkers:0n,q(c.isolationMaintenance)>upkeep()?q(c.isolationMaintenance)-upkeep():0n);
    if(replenish&&staff.value)work(pool,replenish,"service",r,count=>({flowId:"livelihood.replenish."+r,inputs:[line(r,"repair-material",count)],outputs:[line(iso,"maintenance",count)],requirements:[{region:r,id:"staffed",value:true}],reason:"Resolved assigned institutional replenishment",evidence:{occupation:GROUPS.service}}));
    if(occupied&&secured.value){
      if(staff.value&&size(pool)>=threshold&&upkeep()>=cost){
        // Each homogeneous participant batch pays its share; total cost
        // is allocated once. A zero-cost share is recorded as a stock
        // conversion only if it has a positive debit, so choose one
        // actual service worker for the conversion, reserve the rest.
        const service=consume(pool,threshold);
        const actor=service[0],ranges=[{...actor,end:actor.start+1n}];
        const e=w.commitResourceFlow({expectedRevision:w.revision,flowId:"isolation.service."+r,kind:"production",inputs:[line(iso,"maintenance",cost)],outputs:[line(iso,"spent-maintenance",cost)],requirements:[{region:r,id:"staffed",value:true},{region:iso,id:"secured",value:true}],workers:{region:r,template:"human",state:actor.state,count:1n,ranges,group:GROUPS.service},supportingWorkers:support(service,r),reason:"Resolved assigned isolation maintenance",evidence:{assignedAvailable:healthy,threshold,occupied,supportingStaff:service.map(({start,end,state})=>({start,end,state}))}});claim(e,service);
      }else w.setCondition({region:iso,id:"secured",value:false,reason:"Modeled isolation maintenance failure",causes:[staff.lastEvent,w.resourceLastEvent(iso,"maintenance")].filter(x=>x!==null),evidence:{assignedAvailable:healthy,threshold,stock:upkeep(),cost}});
    }
    const security=w.condition(iso,"secured");
    if(!security.value){
      let remaining=q(c.isolationReleaseCap);
      for(const state of ["reanimated","ill","infected-corpse"]){
        const count=w.summary(iso).byTemplate.human?.counts[state]??0n,n=min(count,remaining);
        if(n){w.transfer({from:iso,to:r,template:"human",state,count:n,reason:"Resolved failed isolation egress",causes:[security.lastEvent],evidence:{periodCap:q(c.isolationReleaseCap)}});remaining-=n}
      }
      // Restore only an empty facility, with no observed public reanimated
      // citizens and adequate assigned staff/materials. No free security reset.
      if(!w.summary(iso).total&&staff.value&&size(pool)>=threshold&&!(w.summary(r).byTemplate.human?.counts.reanimated??0n)&&materials()>=q(c.repairCost)){
        const service=consume(pool,threshold),actor=service[0];
        const e=w.commitResourceFlow({expectedRevision:w.revision,flowId:"livelihood.repair."+r,kind:"production",inputs:[line(r,"repair-material",q(c.repairCost))],outputs:[line(iso,"spent-maintenance",q(c.repairCost))],requirements:[{region:r,id:"staffed",value:true},{region:iso,id:"secured",value:false}],workers:{region:r,template:"human",state:actor.state,count:1n,ranges:[{...actor,end:actor.start+1n}],group:GROUPS.service},supportingWorkers:support(service,r),reason:"Resolved assigned institutional repair",evidence:{threshold,supportingStaff:service.map(({start,end,state})=>({start,end,state}))}});claim(e,service);
        w.setCondition({region:iso,id:"secured",value:true,reason:"Isolation restored after committed repair",causes:[e.id],evidence:{empty:true,assignedAvailable:healthy}});
      }
    }
    schedule("livelihood.institution",{key:r,at:time+1n,priority:-1350,payload:r});
  }});
  if(!resume)for(const r of regions){
    scheduler.schedule("livelihood.food",{key:r,at:1n,priority:-40,payload:r});
    if(c.shelterProduction)scheduler.schedule("livelihood.food",{key:"shelter."+r,at:1n,priority:-40,payload:"shelter."+r});
    scheduler.schedule("livelihood.institution",{key:r,at:1n,priority:-1350,payload:r});
  }
}
export { livelihoodParameters, initializeLivelihood, assignedCount, staffingThreshold, installLivelihood, GROUPS };
