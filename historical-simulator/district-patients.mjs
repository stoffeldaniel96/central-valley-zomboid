import { GROUPS } from "./district-livelihood.mjs";
import { stratifiedRanges } from "./selection.mjs";
const HEALTHY=["susceptible","resistant"],q=BigInt,min=(...xs)=>xs.reduce((a,b)=>a<b?a:b),size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const DEFAULTS={recoveryCap:0,recoveryMaterial:0,recoveryCost:1,dischargeCap:4,dispositionCap:4,dispositionMaterial:48,dispositionCost:1,containmentCap:1,containmentMaterial:12,containmentCost:1,mortuaryCapacity:300,isolationFoodCap:24};
function patientParameters(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid patient parameters");
  const c={...DEFAULTS,...raw};
  for(const [k,v] of Object.entries(c))if(!Object.hasOwn(DEFAULTS,k)||!Number.isSafeInteger(v)||v<0||v>1000000000)throw Error("Invalid patient parameter: "+k);
  if(!c.recoveryCost||!c.dispositionCost||!c.containmentCost)throw Error("Invalid patient service cost");
  return c;
}
const mortuary=r=>"mortuary."+r,iso=r=>"isolation."+r,shelter=r=>"shelter."+r;
function mortuaryRegions(regions){return regions.map(r=>({id:mortuary(r),kind:"mortuary",populations:[]}))}
function initializePatients(w,c,regions){
  for(const r of regions){
    w.defineResource({region:iso(r),id:"food",unit:"q",amount:0});
    for(const [id,amount] of [["recovery-material",c.recoveryMaterial],["disposition-material",c.dispositionMaterial],["containment-material",c.containmentMaterial],["discharge-material",c.dispositionMaterial]]){
      w.defineResource({region:r,id,unit:"q",amount});
      w.defineResource({region:r,id:"spent-"+id,unit:"q",amount:0});
    }
  }
}
function addPatientSupply(network,c,regions){
  if(!c.isolationFoodCap)return;
  for(const r of regions)network.addRoute({id:"isolation.food."+r,from:r,to:iso(r),resource:"food",unit:"q",target:q(c.isolationCapacity)*q(c.mealReserve),capacity:c.isolationFoodCap,sourceFloor:q(c[r])*q(c.mealReserve),requirements:[{region:iso(r),id:"secured",value:true}],period:1,first:1,priority:-25});
}
function installPatients(scheduler,c,regions,resume,labor){
  const w=scheduler.world;
  const count=(r,state)=>w.summary(r).byTemplate.human?.counts[state]??0n;
  const secured=r=>w.condition(r,"secured")?.value===true;
  const stock=(r,id)=>w.resource(r,id).amount;
  const link=(r,id)=>w.condition(r,id)?.lastEvent;
  const line=(region,id,amount)=>({region,id,unit:"q",amount});
  const candidates=r=>{
    const rs=w.groupMembers(GROUPS.service);
    return rs.length?labor.available(w.identityRanges({ranges:rs,template:"human"}).filter(x=>x.region===r&&HEALTHY.includes(x.state))):[];
  };
  // Each serviced subject uses one distinct assigned service worker and
  // finite stock. A single exact transaction commits the outcome and cost.
  function service(r,source,state,{action,to=state,destination=source,cap,material,cost=1,checks=[],causes=[],prior=[]}){
    const pool=candidates(r),available=[...w.ranges(source,state,"human")];
    const n=min(q(cap),size(pool),size(available),stock(r,material)/q(cost));
    if(!n)return 0n;
    const people=stratifiedRanges(available,n,{seed:source+action+w.time+w.eventCount});
    const selected=stratifiedRanges(pool,n,{seed:r+action+w.time+w.eventCount});
    const related=prior.filter(e=>e.effects.some(x=>x.ranges.some(a=>people.some(b=>a.start<b.end&&b.start<a.end)))).map(e=>e.id);
    const selectedWorkers=w.identityRanges({ranges:selected,template:"human"});
    const actor=selectedWorkers[0],primary=[{start:actor.start,end:actor.start+1n}],support=selectedWorkers.map((x,i)=>i===0?{...x,start:x.start+1n}:x).filter(x=>x.start<x.end);
    const e=w.commitResourceFlow({expectedRevision:w.revision,flowId:"patient."+action+"."+source,kind:"production",inputs:[line(r,material,n*q(cost))],outputs:[line(r,"spent-"+material,n*q(cost))],workers:{region:r,template:"human",state:actor.state,count:1n,ranges:primary,group:GROUPS.service},supportingWorkers:support.length?[{region:r,template:"human",states:HEALTHY,group:GROUPS.service,ranges:support}]:[],subject:{region:source,template:"human",state,ranges:people,to,destination},requirements:checks,causes:[...new Set([...causes,...related].filter(x=>x!==null&&x!==undefined))],reason:"Resolved patient service: "+action,evidence:{action,subjectCount:n,material,costPerSubject:q(cost),workerCount:n}});
    labor.claim({id:"work:"+e.id,ranges:selected,end:w.time+1n});prior.push(e);return n;
  }
  scheduler.register({id:"patient.disposition",execute:({activation,time,schedule})=>{
    const r=activation.payload,i=iso(r),s=shelter(r),m=mortuary(r),staff=w.condition(r,"staffed");
    if(staff.value){
      const staffed={region:r,id:"staffed",value:true},secure={region:i,id:"secured",value:true},prior=[];
      // Optional fictional containment is deliberately abstract. No
      // ordinary dead citizen or living patient is converted by this rule.
      if(secured(i)&&c.containmentCap){
        let remaining=q(c.containmentCap);
        for(const state of ["reanimated","infected-corpse"]){
          if(!remaining)break;
          remaining-=service(r,i,state,{action:"containment",to:"destroyed",cap:remaining,material:"containment-material",cost:c.containmentCost,checks:[staffed,secure],prior});
        }
      }
      if(secured(i)&&!count(i,"reanimated")&&!count(i,"infected-corpse")&&c.recoveryCap){
        service(r,i,"ill",{action:"recovery",to:"resistant",cap:c.recoveryCap,material:"recovery-material",cost:c.recoveryCost,checks:[staffed,secure],prior});
      }
      // Discharge only healthy states, into a destination with current
      // food and no modeled active threats. Shelters have actual room.
      let discharge=q(c.dischargeCap);
      for(const state of HEALTHY){
        if(!discharge)break;
        const publicSafe=!count(r,"reanimated")&&!count(r,"infected-corpse")&&!count(r,"ill")&&stock(r,"food")>=q(c.mealReserve);
        const shelterRoom=q(c[r+"Shelter"])-w.summary(s).total;
        const shelterSafe=secured(s)&&shelterRoom>0n&&!count(s,"reanimated")&&!count(s,"infected-corpse")&&!count(s,"ill")&&stock(s,"food")>=q(c.mealReserve);
        const dest=publicSafe?r:shelterSafe?s:null;
        if(dest)discharge-=service(r,i,state,{action:"discharge",destination:dest,cap:min(discharge,dest===s?shelterRoom:discharge,stock(dest,"food")/q(c.mealReserve)),material:"discharge-material",checks:[staffed,...(dest===s?[{region:s,id:"secured",value:true}]:[])],prior});
      }
      let remaining=q(c.dispositionCap);
      for(const source of [i,s,r]){
        // No ordinary removal from an actively threatened container.
        if(count(source,"reanimated")||count(source,"infected-corpse"))continue;
        for(const state of ["dead","destroyed"]){
          const room=q(c.mortuaryCapacity)-w.summary(m).total;
          if(remaining<=0n||room<=0n)break;
          remaining-=service(r,source,state,{action:"mortuary",destination:m,cap:min(room,remaining),material:"disposition-material",cost:c.dispositionCost,checks:[staffed],prior});
        }
      }
    }
    schedule("patient.disposition",{key:r,at:time+1n,priority:-1325,payload:r});
  }});
  if(!resume)for(const r of regions)scheduler.schedule("patient.disposition",{key:r,at:1n,priority:-1325,payload:r});
}
export { patientParameters,mortuaryRegions,initializePatients,addPatientSupply,installPatients };
