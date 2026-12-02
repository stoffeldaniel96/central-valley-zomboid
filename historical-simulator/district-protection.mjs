import { selectedTransfer } from "./selection.mjs";
import { proportionalTravel } from "./district-mobility.mjs";

// Synthetic protective-response provider. No physical tactics are specified.
// All state changes use the existing authoritative macro-world transactions.
const REGIONS=["farm","town","refuge"],HEALTHY=["susceptible","resistant"],WALKING=[...HEALTHY,"incubating"];
const DEFAULTS={farmShelter:12,townShelter:36,refugeShelter:20,shelterAdmission:12,shelterFoodPerSlot:48,shelterSupplyCap:80,
  isolationCapacity:12,isolationAdmission:4,responseStock:12,defenseCap:2,careStock:0,careCap:0,breachThreshold:12,shelterStaff:4,breachCap:4,ordinaryDeathReanimation:0};
const q=BigInt,min=(...xs)=>xs.reduce((a,b)=>a<b?a:b);
const counts=(w,r)=>w.summary(r).byTemplate.human?.counts??{};
const total=(w,r)=>w.summary(r).total;
const sum=(c,s)=>s.reduce((n,k)=>n+(c[k]??0n),0n);
const shelter=r=>"shelter."+r,isolation=r=>"isolation."+r;
const links=(...checks)=>checks.map(c=>c?.lastEvent).filter(x=>x!==null&&x!==undefined);
function protectionParameters(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid protection parameters");
  const c={...DEFAULTS,...raw};
  for(const [k,v] of Object.entries(c))if(!Object.hasOwn(DEFAULTS,k)||!Number.isSafeInteger(v)||v<0||v>1000000000)throw Error("Invalid protection parameter: "+k);
  if(c.shelterStaff===0||c.breachThreshold===0||c.careCap>0&&!c.careStock||c.ordinaryDeathReanimation>1)throw Error("Inconsistent protection parameters");
  return c;
}
function protectiveRegions(regions=REGIONS){
  return regions.flatMap(r=>[{id:shelter(r),kind:"shelter",populations:[]},{id:isolation(r),kind:"isolation",populations:[]}]);
}
function initializeProtection(w,c,regions=REGIONS){
  for(const r of regions){
    for(const region of [r,shelter(r)]){
      w.defineResource({region,id:"response",unit:"q",amount:c.responseStock});
      w.defineResource({region,id:"care",unit:"q",amount:c.careStock});
      w.defineCondition({region,id:"response-active",value:false});
    }
    w.defineResource({region:shelter(r),id:"food",unit:"q",amount:q(c[r+"Shelter"])*q(c.shelterFoodPerSlot)});
    w.defineCondition({region:shelter(r),id:"admission-open",value:false});
    w.defineCondition({region:shelter(r),id:"secured",value:true});
  }
}
function addProtectionSupply(network,c,regions=REGIONS,{localSupply=false}={}){
  if(!c.shelterSupplyCap)return;
  for(const r of regions)if(c[r+"Shelter"]&&c.shelterFoodPerSlot){
    network.addRoute({id:"shelter.supply."+r,from:r,to:shelter(r),resource:"food",unit:"q",target:q(c[r+"Shelter"])*q(c.shelterFoodPerSlot),capacity:c.shelterSupplyCap,
      sourceFloor:q(c[r])*q(c.mealReserve),requirements:[...(localSupply?[]:[{region:r,id:"supply-available",value:true}]),{region:shelter(r),id:"admission-open",value:true},{region:shelter(r),id:"secured",value:true}],period:1,first:1,priority:-25});
  }
}
function registerProtectionInteractions(registry,c){
  const common={requirements:[{region:"world",id:"outbreak",value:true},{id:"response-active",value:true}],containerKinds:["district","shelter"],period:1,first:1};
  const responder={id:"responder",selector:{all:["human"],states:HEALTHY}};
  if(c.defenseCap)registry.register({...common,id:"response.defense",roles:[responder,{id:"threat",selector:{all:["human"],states:["reanimated"]},to:"destroyed"}],costs:[{id:"response",unit:"q",perBatch:1}],priority:1,maxBatches:c.defenseCap});
  if(c.careCap)registry.register({...common,id:"response.care",roles:[responder,{id:"patient",selector:{all:["human"],states:["ill"]},to:"resistant"}],costs:[{id:"care",unit:"q",perBatch:1}],priority:2,maxBatches:c.careCap});
}
function installProtection(scheduler,{configuration:c,resume=false,regions=REGIONS,maintainedIsolation=false,selectRanges=null}){
  const w=scheduler.world;
  const condition=(r,id)=>w.condition(r,id);
  const set=(r,id,value,reason,evidence,causes=[])=>{
    if(condition(r,id).value!==value)return w.setCondition({region:r,id,value,reason,evidence,causes});
    return null;
  };
  const transfer=(from,to,state,n,reason,evidence,causes=[])=>selectedTransfer(w,{from,to,template:"human",state,count:n,reason,evidence,causes},selectRanges);
  scheduler.register({id:"protection.observation",execute:({activation,time,schedule})=>{
    const r=activation.payload,s=shelter(r),iso=isolation(r),alert=condition(r,"alert"),staff=condition(r,"staffed");
    if(alert.value&&staff.value&&c[r+"Shelter"]>0){
      set(s,"admission-open",true,"Emergency shelter authorized",{capacity:q(c[r+"Shelter"]),observedAlert:true},links(alert,staff));
    }
    // Authorization persists after institutional failure; security and food
    // determine whether the existing occupants can actually remain.
    const secured=condition(s,"secured"),publicThreat=counts(w,r).reanimated??0n,shelterHealthy=sum(counts(w,s),HEALTHY);
    if(secured.value&&total(w,s)>0n&&publicThreat>=q(c.breachThreshold)&&shelterHealthy<q(c.shelterStaff)){
      set(s,"secured",false,"Modeled shelter security failure",{publicThreat,threatThreshold:q(c.breachThreshold),shelterHealthy,staffThreshold:q(c.shelterStaff)},links(alert));
    }
    set(r,"response-active",alert.value&&staff.value,"Institutional response availability",{alert:alert.value,staffed:staff.value},links(alert,staff));
    const authorization=condition(s,"admission-open");
    set(s,"response-active",authorization.value&&shelterHealthy>=q(c.shelterStaff),"Shelter response availability",{healthy:shelterHealthy,threshold:q(c.shelterStaff)},links(authorization));
    // Isolation is a finite local container, not a state change. Only
    // observable illness is admitted; latent infection is not detected.
    let room=q(c.isolationCapacity)>total(w,iso)?q(c.isolationCapacity)-total(w,iso):0n,allowance=q(c.isolationAdmission);
    if(alert.value&&staff.value&&(!maintainedIsolation||condition(iso,"secured").value)){
      for(const from of [r,s]){
        const n=min(room,allowance,counts(w,from).ill??0n);
        if(n){
          transfer(from,iso,"ill",n,"Resolved symptomatic isolation",{capacity:q(c.isolationCapacity),occupancyBefore:q(c.isolationCapacity)-room,periodCap:q(c.isolationAdmission)},links(alert,staff,...(maintainedIsolation?[condition(iso,"secured")]:[])));
          room-=n;allowance-=n;
        }
      }
    }
    // A shelter without food may be abandoned. Do not heal, teleport to a
    // distant region, or remove a person to satisfy a convergence quota.
    const security=condition(s,"secured"),food=w.resource(s,"food").amount;
    if(total(w,s)>0n&&food<q(c.mealReserve)&&w.resource(r,"food").amount>=q(c.mealReserve)){
      for(const p of proportionalTravel(WALKING.map(state=>({state,count:counts(w,s)[state]??0n})),q(c.shelterAdmission))){
        transfer(s,r,p.state,p.count,"Resolved shelter departure",{reason:"local food shortage",shelterFood:food,publicFood:w.resource(r,"food").amount},[w.resourceLastEvent(s,"food"),w.resourceLastEvent(r,"food")].filter(id=>id!==null));
      }
    }else if(authorization.value&&security.value&&food>=q(c.mealReserve)){
      let space=q(c[r+"Shelter"])>total(w,s)?q(c[r+"Shelter"])-total(w,s):0n;
      const choices=proportionalTravel(WALKING.map(state=>({state,count:counts(w,r)[state]??0n})),min(space,q(c.shelterAdmission)));
      for(const p of choices){
        transfer(r,s,p.state,p.count,"Resolved shelter admission",{capacity:q(c[r+"Shelter"]),occupancyBefore:q(c[r+"Shelter"])-space,periodCap:q(c.shelterAdmission),shelterFood:food},links(authorization,security));
        space-=p.count;
      }
    }
    if(!security.value){
      const n=min(q(c.breachCap),counts(w,r).reanimated??0n);
      if(n)transfer(r,s,"reanimated",n,"Resolved shelter ingress",{security:"failed",periodCap:q(c.breachCap)},links(security));
    }
    schedule("protection.observation",{key:r,at:time+1n,priority:-1300,payload:r});
  }});
  // Explicit scenario/host input. Only changes the declared condition,
  // never fabricates physical objects or unobserved damage.
  scheduler.register({id:"protection.security",execute:({activation})=>{
    const {region,secured}=activation.payload??{};
    if(!regions.includes(region)||typeof secured!=="boolean")throw Error("Invalid shelter security signal");
    set(shelter(region),"secured",secured,"Explicit shelter security signal",{input:"scenario-signal"});
  }});
  if(!resume)for(const r of regions)scheduler.schedule("protection.observation",{key:r,at:1n,priority:-1300,payload:r});
}
export { protectionParameters, protectiveRegions, initializeProtection, addProtectionSupply, registerProtectionInteractions, installProtection };
