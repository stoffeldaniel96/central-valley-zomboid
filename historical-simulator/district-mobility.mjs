import { selectedTransfer } from "./selection.mjs";
const STATES=["susceptible","resistant","incubating","ill","dead","infected-corpse","reanimated","destroyed"];
const LIVING=STATES.slice(0,4),WALKING=STATES.slice(0,3);
const routes=[
  {id:"evac-town-refuge",from:"town",to:"refuge",kind:"evacuation"},
  {id:"evac-farm-refuge",from:"farm",to:"refuge",kind:"evacuation"},
  {id:"horde-town-farm",from:"town",to:"farm",kind:"horde"},
  {id:"horde-town-refuge",from:"town",to:"refuge",kind:"horde"},
  {id:"horde-farm-town",from:"farm",to:"town",kind:"horde"},
  {id:"horde-refuge-town",from:"refuge",to:"town",kind:"horde"}
].map(r=>({...r,lane:"transit."+r.id}));
const sum=(counts,states)=>states.reduce((n,s)=>n+(counts[s]??0n),0n);
const min=(...xs)=>xs.reduce((a,b)=>a<b?a:b);
const counts=(w,r)=>w.summary(r).byTemplate.human?.counts??{};
const conditionLinks=(...cs)=>cs.map(c=>c.lastEvent).filter(x=>x!==null);
function mobilityParameters(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid mobility parameters");
  const out={travelTicks:2,hordeCap:6,...raw};
  for(const [k,v] of Object.entries(out))if(!["travelTicks","hordeCap"].includes(k)||!Number.isSafeInteger(v)||v<1||v>1000000000)throw Error("Invalid mobility parameter: "+k);
  return out;
}
// Exact bounded proportional selection over observable eligible cohorts.
// Incubating people may walk because they have no modeled symptoms. The
// provider does not preferentially target hidden infection for evacuation.
function proportionalTravel(cohorts,maximum){
  if(typeof maximum!=="bigint"||maximum<0n||!Array.isArray(cohorts)||cohorts.some(c=>typeof c.count!=="bigint"||c.count<0n)||new Set(cohorts.map(c=>c.state)).size!==cohorts.length)throw Error("Invalid travel allocation");
  const total=cohorts.reduce((n,c)=>n+c.count,0n),n=min(total,maximum);
  if(!total||!n)return [];
  const parts=cohorts.map((c,i)=>({state:c.state,i,count:c.count*n/total,remainder:c.count*n%total}));
  let remaining=n-parts.reduce((s,p)=>s+p.count,0n);
  for(const p of [...parts].sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:a.i-b.i)){
    if(!remaining)break;
    p.count++;remaining--;
  }
  return parts.filter(p=>p.count).map(({state,count})=>({state,count}));
}
const boundaryRoutes=[{id:"boundary-town-neighbor",from:"town",to:"neighbor",kind:"boundary"},{id:"boundary-neighbor-town",from:"neighbor",to:"town",kind:"boundary"},{id:"horde-town-neighbor",from:"town",to:"neighbor",kind:"horde"},{id:"horde-neighbor-town",from:"neighbor",to:"town",kind:"horde"}].map(r=>({...r,lane:"transit."+r.id}));
function transitRegions(regional=false){return [...routes,...(regional?boundaryRoutes:[])].map(r=>({id:r.lane,kind:"transit",populations:[]}))}
function installMobility(scheduler,{configuration:c,resume=false,regional=false,selectRanges=null}){
  const activeRoutes=[...routes,...(regional?boundaryRoutes:[])];
  const w=scheduler.world,byId=new Map(activeRoutes.map(r=>[r.id,r]));
  const road=r=>[w.condition(r.from,"road-open"),w.condition(r.to,"road-open")];
  const open=r=>road(r).every(c=>c.value);
  const scheduleDeparture=(schedule,r,at)=>schedule("district.departure",{key:r.id,at,priority:r.kind==="horde"?5:0,payload:r.id});
  const scheduleArrival=(schedule,r,at,payload)=>schedule("district.arrival",{key:r.id,at,priority:-1400,payload});
  const reserved=to=>activeRoutes.filter(r=>r.to===to&&r.kind!=="horde").reduce((n,r)=>n+sum(counts(w,r.lane),LIVING),0n);
  const capacityFor=r=>BigInt(r.kind==="evacuation"?c.refugeCapacity:r.to==="neighbor"?c.neighborCapacity:c.townCapacity);
  scheduler.register({id:"district.departure",execute:({activation,time,schedule})=>{
    const r=byId.get(activation.payload);if(!r)throw Error("Unknown mobility route");
    // One outstanding trip per directed mode-specific lane. The lane is a
    // real leaf; all participants retain their identity and lifecycle clocks.
    if(w.summary(r.lane).total===0n&&open(r)){
      const from=counts(w,r.from),to=counts(w,r.to),checks=road(r);
      let selected=[],evidence;
      if(r.kind!=="horde"){
        const alert=w.condition(r.from,"alert"),destinationAlert=w.condition(r.to,"alert"),occupancy=sum(to,LIVING),inTransit=reserved(r.to),capacity=capacityFor(r);
        const room=capacity>occupancy+inTransit?capacity-occupancy-inTransit:0n;
        const cap=BigInt(r.kind==="evacuation"?c.evacuationCap:c.boundaryCap);
        // The boundary fixture has a declared periodic gross travel demand
        // during ordinary history; after alerts, only travel toward an
        // unalerted destination is admitted. It is not a return commute.
        const allowed=r.kind==="evacuation"?alert.value:!destinationAlert.value&&(alert.value||time%BigInt(c.boundaryPeriod)===0n);
        if(allowed){
          selected=proportionalTravel(WALKING.map(state=>({state,count:from[state]??0n})),min(room,cap));
          checks.push(alert);if(r.kind==="boundary")checks.push(destinationAlert);
          evidence={mode:r.kind,destinationCapacity:capacity,occupancyBefore:occupancy,reservedBefore:inTransit,periodCap:cap,...(r.kind==="boundary"?{demand:alert.value?"emergency":"declared-periodic"}:{})};
        }
      }else{
        const sourceLiving=sum(from,LIVING),destinationLiving=sum(to,LIVING),n=min(from.reanimated??0n,BigInt(c.hordeCap));
        // Deliberately simple fictional movement opportunity: a connected
        // destination with a larger living population. No abstract zombie spawn.
        if(n&&destinationLiving>sourceLiving){selected=[{state:"reanimated",count:n}];evidence={mode:r.kind,sourceLiving,destinationLiving,periodCap:BigInt(c.hordeCap)}}
      }
      if(selected.length){
        const departures=[],due=time+BigInt(c.travelTicks);
        for(const p of selected){
          const event=selectedTransfer(w,{from:r.from,to:r.lane,template:"human",state:p.state,count:p.count,reason:"Resolved route departure",causes:conditionLinks(...checks),evidence:{...evidence,route:r.id,origin:r.from,destination:r.to,departedAt:time,earliestArrival:due}},selectRanges);
          departures.push(event.id);
          if(r.kind!=="horde")evidence.reservedBefore+=p.count;
        }
        scheduleArrival(schedule,r,due,{route:r.id,departures,departedAt:time,earliestArrival:due});
      }
    }
    scheduleDeparture(schedule,r,time+1n);
  }});
  scheduler.register({id:"district.arrival",execute:({activation,time,schedule})=>{
    const p=activation.payload,r=byId.get(p.route);
    if(!r||time<p.earliestArrival||p.earliestArrival!==p.departedAt+BigInt(c.travelTicks))throw Error("Invalid route arrival");
    if(!w.summary(r.lane).total)return;
    const checks=road(r);
    if(!checks.every(c=>c.value)){scheduleArrival(schedule,r,time+1n,p);return}
    // Living places reserved at departure; the reference fixture admits
    // no other living ingress to refuge. If a host introduces extra living
    // entities, retain the trip until capacity permits admission.
    const current=counts(w,r.lane);
    if(r.kind!=="horde"&&sum(counts(w,r.to),LIVING)+sum(current,LIVING)>capacityFor(r)){
      scheduleArrival(schedule,r,time+1n,p);return;
    }
    // Transit models a travelling cohort/carrier, not a detailed vehicle:
    // its current states arrive, including those who died during the trip.
    for(const state of STATES){
      const n=current[state]??0n;if(!n)continue;
      w.transfer({from:r.lane,to:r.to,template:"human",state,count:n,reason:"Resolved route arrival",causes:[...p.departures,...conditionLinks(...checks)],evidence:{mode:r.kind,route:r.id,origin:r.from,destination:r.to,departedAt:p.departedAt,earliestArrival:p.earliestArrival,arrivedAt:time}});
    }
  }});
  if(!resume)for(const r of activeRoutes)scheduleDeparture((id,q)=>scheduler.schedule(id,q),r,1n);
}
export { mobilityParameters, proportionalTravel, transitRegions, installMobility };
