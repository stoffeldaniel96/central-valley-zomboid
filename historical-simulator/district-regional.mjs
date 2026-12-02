import { DelayedResourceRoutes } from "./shipments.mjs";
const q=BigInt;
const DEFAULTS={neighbor:60,neighborStaff:15,neighborCapacity:100,neighborShelter:20,townCapacity:180,boundaryCap:4,boundaryPeriod:6,cargoTravelTicks:2,isolationMaintenance:18,isolationMaintenanceCost:1,isolationGuardStaff:8,isolationReleaseCap:4};
function regionalParameters(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid regional parameters");
  const c={...DEFAULTS,...raw};
  for(const [k,v] of Object.entries(c))if(!Object.hasOwn(DEFAULTS,k)||!Number.isSafeInteger(v)||v<0||v>1000000000)throw Error("Invalid regional parameter: "+k);
  if(c.neighborStaff>c.neighbor||c.neighborCapacity<c.neighbor||!c.boundaryPeriod||!c.cargoTravelTicks||!c.isolationMaintenanceCost||!c.isolationGuardStaff||!c.isolationReleaseCap)throw Error("Inconsistent regional parameters");
  return c;
}
const cargoDestinations=["town","refuge","neighbor"];
const cargoLane=r=>"cargo.farm-"+r;
function regionalCargoRegions(){return cargoDestinations.map(r=>({id:cargoLane(r),kind:"cargo-transit",populations:[]}))}
function initializeRegional(w,c,regions){
  for(const r of cargoDestinations)w.defineResource({region:cargoLane(r),id:"food",unit:"q",amount:0});
  for(const r of regions){
    const iso="isolation."+r;
    w.defineCondition({region:iso,id:"secured",value:true});
    w.defineResource({region:iso,id:"maintenance",unit:"q",amount:c.isolationMaintenance});
    w.defineResource({region:iso,id:"spent-maintenance",unit:"q",amount:0});
  }
}
function installRegionalShipments(scheduler,c,resume){
  const routes=new DelayedResourceRoutes({world:scheduler.world});
  for(const r of cargoDestinations){
    const target=q(r==="refuge"?c.refugeCapacity:r==="neighbor"?c.neighborCapacity:c.townCapacity)*q(c.foodCapacityPerCitizen);
    const road=[{region:"farm",id:"road-open",value:true},{region:r,id:"road-open",value:true}];
    routes.add({id:"food.route."+r,from:"farm",to:r,lane:cargoLane(r),resource:"food",unit:"q",capacity:c.foodTransport,target,sourceFloor:q(c.farm)*q(c.mealReserve),travelTicks:c.cargoTravelTicks,
      dispatch:[...road,{region:"farm",id:"staffed",value:true}],arrival:road});
  }
  routes.install(scheduler,{resume});
}
function installIsolationMaintenance(scheduler,c,regions,resume){
  const w=scheduler.world;
  const count=(r,state)=>w.summary(r).byTemplate.human?.counts[state]??0n;
  scheduler.register({id:"isolation.maintenance",execute:({activation,time,schedule})=>{
    const r=activation.payload,iso="isolation."+r,secured=w.condition(iso,"secured");
    if(secured.value&&w.summary(iso).total>0n){
      const staff=w.condition(r,"staffed"),healthy=count(r,"susceptible")+count(r,"resistant"),stock=w.resource(iso,"maintenance").amount,cost=q(c.isolationMaintenanceCost),threshold=q(c.isolationGuardStaff);
      if(staff.value&&healthy>=threshold&&stock>=cost){
        // A finite service converts maintenance stock to spent stock, with
        // the observed regional workforce constraint and causal stock links.
        w.commitResourceFlow({expectedRevision:w.revision,flowId:"isolation.service."+r,kind:"production",inputs:[{region:iso,id:"maintenance",unit:"q",amount:cost}],outputs:[{region:iso,id:"spent-maintenance",unit:"q",amount:cost}],requirements:[{region:r,id:"staffed",value:true},{region:iso,id:"secured",value:true}],reason:"Resolved isolation maintenance",evidence:{healthy,threshold,occupied:w.summary(iso).total}});
      }else{
        w.setCondition({region:iso,id:"secured",value:false,reason:"Modeled isolation maintenance failure",causes:[staff.lastEvent,w.resourceLastEvent(iso,"maintenance")].filter(x=>x!==null),evidence:{healthy,threshold,stock,cost,staffed:staff.value}});
      }
    }
    const security=w.condition(iso,"secured");
    if(!security.value){
      let remaining=q(c.isolationReleaseCap);
      for(const state of ["reanimated","ill","infected-corpse"]){
        const n=count(iso,state)<remaining?count(iso,state):remaining;
        if(n){w.transfer({from:iso,to:r,template:"human",state,count:n,reason:"Resolved failed isolation egress",causes:[security.lastEvent],evidence:{periodCap:q(c.isolationReleaseCap),security:"failed"}});remaining-=n}
      }
    }
    schedule("isolation.maintenance",{key:r,at:time+1n,priority:-1350,payload:r});
  }});
  if(!resume)for(const r of regions)scheduler.schedule("isolation.maintenance",{key:r,at:1n,priority:-1350,payload:r});
}
export { regionalParameters, regionalCargoRegions, initializeRegional, installRegionalShipments, installIsolationMaintenance };
