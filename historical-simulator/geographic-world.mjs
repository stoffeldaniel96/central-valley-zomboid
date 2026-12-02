import {bindContinuity} from "./realization.mjs";
import {initializeLocalActivity,installLocalActivity} from "./local-activity.mjs";
import { geographyV1 } from "./geography.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ScenarioRegistry, HistoricalRun } from "./scenario.mjs";
import { ActivationScheduler, createMaintenanceRule } from "./activation.mjs";
import { OpportunityRegistry, OpportunityResolver } from "./opportunities.mjs";
import { InteractionRegistry, InteractionEngine } from "./interactions.mjs";
import { registerReferenceForces } from "./forces.mjs";
import { DelayedResourceRoutes } from "./shipments.mjs";
import { proportionalTravel } from "./district-mobility.mjs";
import { stratifiedRanges, selectExact, selectedTransfer } from "./selection.mjs";
import { encodeCheckpoint } from "./checkpoint.mjs";

const HEALTHY=["susceptible","resistant"],LIVING=[...HEALTHY,"incubating","ill"],STATES=[...LIVING,"dead","infected-corpse","reanimated","destroyed"];
const FOOD="geography.food-workers",SERVICE="geography.service-workers";
const min=(...xs)=>xs.reduce((a,b)=>a<b?a:b),size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const sum=(cs,states)=>states.reduce((n,s)=>n+(cs[s]??0n),0n);
const counts=(w,r)=>w.summary(r).byTemplate.human?.counts??{};
const stock=(w,r,id)=>w.resource(r,id).amount;
const line=(region,id,amount)=>({region,id,unit:"q",amount});
const condition=(w,r,id)=>w.condition(r,id);
const links=(...cs)=>cs.map(c=>c?.lastEvent).filter(x=>x!==null&&x!==undefined);
const lane=(r,mode)=>"travel."+mode+"."+r.id,cargo=r=>"cargo."+r.id,road=r=>"road."+r.id;
function model(d){
 const p=d.policy,children=new Map(d.regions.map(r=>[r.id,[]])),regions=new Map(d.regions.map(r=>[r.id,r]));
 for(const r of d.regions)if(r.parent!==null)children.get(r.parent).push(r);
 const leaves=d.regions.filter(r=>r.model),resistant=new Map();
 function composition(r){const n=r.model?r.model.resistant:children.get(r.id).reduce((s,c)=>s+composition(c),0n);resistant.set(r.id,n);return n}composition(regions.get("world"));
 const populations=r=>[{template:"human",state:"susceptible",count:r.population-resistant.get(r.id)},{template:"human",state:"resistant",count:resistant.get(r.id)}];
 const travel=d.connections.flatMap(r=>[...(r.people?[{...r,mode:"people",lane:lane(r,"people"),cap:r.people}]:[]),...(r.horde?[{...r,mode:"horde",lane:lane(r,"horde"),cap:r.horde}]:[])]);
 const cargos=d.connections.filter(r=>r.food);
 return {p,children,regions,leaves,populations,travel,cargos};
}
function template(p){
 const timer=(id,state,to,capacity)=>({id,states:[state],onExhaustion:to,capacity,drain:1,forceId:"fixture.timer."+id,metric:"fixture.timer."+id});
 return {id:"human",tags:["human","requires:energy"],states:STATES,lifecycle:{transitions:[
 ...HEALTHY.map(from=>({from,to:"dead",via:"exhaustion"})),
 ...HEALTHY.map(from=>({from,to:"incubating",via:"external"})),
 ...HEALTHY.map(from=>({from,to:"incubating",via:"interaction"})),
 {from:"incubating",to:"ill",via:"exhaustion"},{from:"ill",to:"infected-corpse",via:"exhaustion"},{from:"infected-corpse",to:"reanimated",via:"exhaustion"},{from:"reanimated",to:"destroyed",via:"external"},{from:"infected-corpse",to:"destroyed",via:"external"}
 ],requirements:[{id:"nutrition",forceId:"viability.energy",metric:"energyBalance",states:HEALTHY,capacity:p.nutritionReserve,drain:1,onExhaustion:"dead",resource:{id:"food",unit:"q",perReserve:1}},timer("incubation","incubating","ill",p.incubation),timer("illness","ill","infected-corpse",p.illness),timer("reanimation","infected-corpse","reanimated",p.reanimation)]}};
}
function initialize(d){
 const {p,children,regions,leaves,populations,travel,cargos}=model(d),w=new MacroWorld({id:d.id,templates:[template(p)],populations:populations(regions.get("world"))});
 const transit=[...travel.map(r=>({id:r.lane,kind:"transit",populations:[]})),...cargos.map(r=>({id:cargo(r),kind:"cargo-transit",populations:[]}))];
 function partition(r){
  const cs=children.get(r.id);if(!cs.length)return;
  const defs=cs.map(c=>({id:c.id,kind:c.model?"geographic-area":c.kind,populations:populations(c)}));
  if(r.id==="world")defs.push(...transit);
  // MacroWorld requires a real partition. Preserve unary administrative
  // levels with an explicitly empty structural leaf, never new identities.
  if(defs.length===1)defs.push({id:"travel.empty."+r.id,kind:"structural-empty",populations:[]});
  w.partition(r.id,defs);for(const c of cs)partition(c);
 }
 partition(regions.get("world"));
 w.defineCondition({region:"world",id:"outbreak",value:false});
 const memberships={food:[],service:[],adults:[],minors:[]};
 for(const r of leaves){
  const m=r.model,all=[...w.ranges(r.id)];
  let rs=all;
  if(r.demographics){const adults=stratifiedRanges(all,r.demographics.adults,{seed:r.id+":age"}),split=selectExact(all,adults);rs=split.selected;memberships.adults.push(...adults);memberships.minors.push(...split.rest)}
  const food=stratifiedRanges(rs,m.foodWorkers,{seed:r.id+":food"}),rest=selectExact(rs,food).rest,service=stratifiedRanges(rest,m.serviceWorkers,{seed:r.id+":service"});
  memberships.food.push(...food);memberships.service.push(...service);
  for(const [id,amount] of [["food",m.initialFood],["service-material",m.serviceStock],["spent-service",0]])w.defineResource({region:r.id,id,unit:"q",amount});
  for(const [id,value] of [["staffed",true],["alert",false],["operational",true]])w.defineCondition({region:r.id,id,value});
 }
 w.defineGroup({id:FOOD,kind:"occupation",members:memberships.food});w.defineGroup({id:SERVICE,kind:"occupation",members:memberships.service});
 if(leaves.some(r=>r.demographics)){w.defineGroup({id:"geography.adults",kind:"demographic",members:memberships.adults});w.defineGroup({id:"geography.minors",kind:"demographic",members:memberships.minors})}
 initializeLocalActivity(w,d.localActivity??[]);
 bindContinuity(w);
 for(const r of d.connections)w.defineCondition({region:r.from,id:road(r),value:r.open});
 for(const r of cargos)w.defineResource({region:cargo(r),id:"food",unit:"q",amount:0});
 for(const r of travel)w.defineResource({region:r.lane,id:"food",unit:"q",amount:0});
 return w;
}
function bind(d,{world:w,resume}){
 // Also binds legacy geographic checkpoints that predate this optional detail profile.
 bindContinuity(w);
 const {p,regions,leaves,travel,cargos}=model(d),scheduler=new ActivationScheduler({world:w}),routes=new Map(travel.map(r=>[r.lane,r])),edges=new Map(d.connections.map(r=>[r.id,r])),incoming=new Map(leaves.map(r=>[r.id,[]]));
 for(const r of travel)if(r.mode==="people")incoming.get(r.to).push(r);
 const local=(group,r)=>w.groupRanges(group,{region:r,template:"human"}).filter(x=>HEALTHY.includes(x.state));
 // Local group intersections avoid whole-world occupational membership
 // scans during movement and contact selection.
 const select=(rs,n,seed)=>stratifiedRanges(rs,n,{seed,strata:rs.length?[FOOD,SERVICE].map(id=>({id,ranges:w.groupRanges(id,{region:rs[0].region,template:"human"})})):[]});
 const set=(r,id,value,reason,evidence,causes=[])=>{if(condition(w,r,id).value!==value)return w.setCondition({region:r,id,value,reason,evidence,causes})};
 function production(region,group,rs,maximum,make){
  const chosen=stratifiedRanges(rs,min(size(rs),maximum),{seed:region+":"+group+":"+w.time});
  const actual=selectExact(rs,chosen).selected;
  for(const state of HEALTHY){const ranges=actual.filter(r=>r.state===state),count=size(ranges);if(count)w.commitResourceFlow({expectedRevision:w.revision,kind:"production",...make(count),workers:{region,template:"human",state,count,ranges,group}})}
 }
 scheduler.register({id:"geo.economy",execute:({activation,time,schedule})=>{
  const region=activation.payload,m=regions.get(region).model,cs=counts(w,region),staff=local(SERVICE,region),healthy=size(staff),visible=sum(cs,["ill","reanimated"]),food=local(FOOD,region);
  set(region,"staffed",healthy>=m.staffThreshold,"Observed assigned institutional staffing",{healthy,threshold:m.staffThreshold,source:m.source});
  if(visible>=m.alertThreshold)set(region,"alert",true,"Observed geographic emergency",{visible,threshold:m.alertThreshold,source:m.source});
  const alert=condition(w,region,"alert"),staffed=condition(w,region,"staffed");
  let room=m.foodTarget>stock(w,region,"food")?m.foodTarget-stock(w,region,"food"):0n;
  if(room&&m.foodPerWorker)production(region,FOOD,food,(room+m.foodPerWorker-1n)/m.foodPerWorker,n=>{
   const produced=min(room,n*m.foodPerWorker);room-=produced;
   return {flowId:"geo.food."+region,boundary:"Authored agricultural production boundary",outputs:[line(region,"food",produced)],reason:"Resolved local food production",evidence:{source:m.source,perWorker:m.foodPerWorker}};
  });
  if(alert.value&&staffed.value&&healthy&&stock(w,region,"service-material")){
   production(region,SERVICE,staff,1n,()=>({flowId:"geo.service."+region,inputs:[line(region,"service-material",1n)],outputs:[line(region,"spent-service",1n)],requirements:[{region,id:"staffed",value:true},{region,id:"alert",value:true}],reason:"Resolved emergency institutional service",evidence:{source:m.source}}));
  }else if(!alert.value&&staffed.value&&m.serviceRenewal&&stock(w,region,"service-material")<m.serviceTarget){
   const need=min(m.serviceRenewal,m.serviceTarget-stock(w,region,"service-material"));
   production(region,SERVICE,staff,need,n=>({flowId:"geo.material."+region,boundary:"Authored local service material boundary",outputs:[line(region,"service-material",n)],reason:"Resolved institutional material replenishment",evidence:{source:m.source}}));
  }
  set(region,"operational",staffed.value&&(!alert.value||stock(w,region,"service-material")>0n),"Observed institutional operating capacity",{staffed:staffed.value,alert:alert.value,materials:stock(w,region,"service-material")},[...links(alert,staffed),w.resourceLastEvent(region,"service-material")].filter(x=>x!==null));
  schedule("geo.economy",{key:region,at:time+1n,priority:-100,payload:region});
 }});
 const shipments=new DelayedResourceRoutes({world:w});
 for(const r of cargos){const check={region:r.from,id:road(r),value:true};shipments.add({id:"geo.food-route."+r.id,from:r.from,to:r.to,lane:cargo(r),resource:"food",unit:"q",capacity:r.food,target:regions.get(r.to).model.foodTarget,sourceFloor:r.foodFloor,travelTicks:r.travelTicks,period:r.period,dispatch:[check],arrival:[check]})}
 shipments.install(scheduler,{resume});
 const opportunities=new OpportunityRegistry();
 opportunities.register({id:"geo.meal",selector:{all:["requires:energy","phase:metabolic"]},facts:["accessible"],effect:{kind:"activity",restore:{requirement:"nutrition",amount:p.mealReserve}},costs:[{id:"food",unit:"q",perEntity:p.mealReserve}]});
 const resolver=new OpportunityResolver({world:w,registry:opportunities,forces:registerReferenceForces()});
 scheduler.register(createMaintenanceRule({registry:opportunities,resolver,context:()=>({tags:["phase:metabolic"],facts:{accessible:true}}),priority:-10}));
 const interactions=new InteractionRegistry();
 for(const [id,source,target,cap] of [["geo.contact","ill","susceptible",p.contactCap],["geo.bite.susceptible","reanimated","susceptible",p.biteCap],["geo.bite.resistant","reanimated","resistant",p.biteCap]])if(cap)interactions.register({id,roles:[{id:"source",selector:{all:["human"],states:[source]}},{id:"target",selector:{all:["human"],states:[target]},to:"incubating"}],requirements:[{region:"world",id:"outbreak",value:true}],period:1,first:1,priority:10,maxBatches:cap});
 new InteractionEngine({world:w,registry:interactions,selectRanges:select}).install(scheduler,{resume});
 const arrive=(schedule,r,at,payload)=>schedule("geo.arrive",{key:r.lane,at,priority:-1400,payload});
 scheduler.register({id:"geo.depart",execute:({activation,time,schedule})=>{
  const r=routes.get(activation.payload);if(!r)throw Error("Unknown travel lane");
  const access=condition(w,r.from,road(r));
  if(access.value&&!w.summary(r.lane).total){
   const from=counts(w,r.from),to=counts(w,r.to),dest=sum(to,LIVING),capacity=regions.get(r.to).model.livingCapacity;
   const reserved=incoming.get(r.to).reduce((n,x)=>n+sum(counts(w,x.lane),LIVING),0n),room=capacity>dest+reserved?capacity-dest-reserved:0n;
   const alert=condition(w,r.from,"alert"),destinationAlert=condition(w,r.to,"alert");
   const carryPerPerson=p.mealReserve*(1n+(r.travelTicks+p.mealReserve-1n)/p.mealReserve);
   const selected=r.mode==="people"?(!destinationAlert.value?proportionalTravel(LIVING.slice(0,3).map(state=>({state,count:from[state]??0n})),min(room,r.cap,stock(w,r.from,"food")/carryPerPerson)):[]):dest>sum(from,LIVING)&&(from.reanimated??0n)>0n?[{state:"reanimated",count:min(r.cap,from.reanimated)}]:[];
   if(selected.length){
    const due=time+r.travelTicks,departures=[];
    for(const x of selected)departures.push(selectedTransfer(w,{from:r.from,to:r.lane,template:"human",state:x.state,count:x.count,reason:"Resolved geographic departure",causes:links(access,alert,destinationAlert),evidence:{route:r.id,mode:r.mode,destination:r.to,departedAt:time,earliestArrival:due,source:r.source}},select).id);
    if(r.mode==="people"){
     const amount=selected.reduce((n,x)=>n+x.count,0n)*carryPerPerson;
     w.commitResourceFlow({expectedRevision:w.revision,kind:"transport",flowId:"geo.travel-food."+r.id,inputs:[line(r.from,"food",amount)],outputs:[line(r.lane,"food",amount)],causes:departures,reason:"Resolved carried travel food",evidence:{route:r.id}});
    }
    arrive(schedule,r,due,{lane:r.lane,departures,departedAt:time,earliestArrival:due});
   }
  }
  schedule("geo.depart",{key:r.lane,at:time+r.period,priority:0,payload:r.lane});
 }});
 scheduler.register({id:"geo.arrive",execute:({activation,time,schedule})=>{
  const a=activation.payload,r=routes.get(a.lane);
  if(!r||a.earliestArrival!==a.departedAt+r.travelTicks||time<a.earliestArrival||!Array.isArray(a.departures)||!a.departures.length||a.departures.some(id=>{const e=w.events(id-1,1)[0];return !e||e.kind!=="transfer"||e.to!==r.lane||e.from!==r.from||e.at!==a.departedAt||e.evidence?.route!==r.id}))throw Error("Invalid geographic travel manifest");
  const access=condition(w,r.from,road(r)),current=counts(w,r.lane);
  if(!access.value||r.mode==="people"&&sum(counts(w,r.to),LIVING)+sum(current,LIVING)>regions.get(r.to).model.livingCapacity){arrive(schedule,r,time+1n,a);return}
  const arrivals=[];
  for(const state of STATES){const n=current[state]??0n;if(n)arrivals.push(w.transfer({from:r.lane,to:r.to,template:"human",state,count:n,reason:"Resolved geographic arrival",causes:[...a.departures,...links(access)],evidence:{route:r.id,mode:r.mode,origin:r.from,departedAt:a.departedAt,arrivedAt:time}}).id)}
  const remainder=stock(w,r.lane,"food");if(remainder)w.commitResourceFlow({expectedRevision:w.revision,kind:"transport",flowId:"geo.travel-food.arrival."+r.id,inputs:[line(r.lane,"food",remainder)],outputs:[line(r.to,"food",remainder)],causes:arrivals,reason:"Resolved arrival of carried food",evidence:{route:r.id}});
 }});
 scheduler.register({id:"geo.road",execute:({activation})=>{const {route,open}=activation.payload??{},r=edges.get(route);if(!r||typeof open!=="boolean")throw Error("Invalid geographic route signal");set(r.from,road(r),open,"Explicit geographic route availability",{route,source:"scenario-signal"})}});
 scheduler.register({id:"geo.introduce",execute:({activation})=>{
  const {region,count}=activation.payload??{},n=BigInt(count);
  if((!regions.get(region)?.model&&!(d.localActivity??[]).some(c=>c.city===region))||n<=0n||n>(counts(w,region).susceptible??0n)||condition(w,"world","outbreak").value)throw Error("Invalid geographic outbreak introduction");
  const eligible=[...w.ranges(region,"susceptible","human")],seed="introduction:"+region+":"+w.time;
  const ranges=regions.get(region).model?select(eligible,n,seed):stratifiedRanges(eligible,n,{seed});
  const e=w.transitionRanges({expectedRevision:w.revision,template:"human",from:"susceptible",to:"incubating",ranges,reason:"Explicit fictional geographic outbreak introduction",evidence:{region,source:"scenario-signal"}});
  set("world","outbreak",true,"Outbreak introduced",{region,source:"scenario-signal"},[e.id]);
 }});
 installLocalActivity(scheduler,d.localActivity??[],{resume,regions});
 if(!resume){for(const r of leaves)scheduler.schedule("geo.economy",{key:r.id,at:1n,priority:-100,payload:r.id});for(const r of travel)scheduler.schedule("geo.depart",{key:r.lane,at:r.period,priority:0,payload:r.lane})}
 return scheduler;
}
function makeGeographicRegistry(raw){
 const d=geographyV1(raw),{leaves,travel,cargos}=model(d),registry=new ScenarioRegistry(),expected=encodeCheckpoint(d);
 const check=configuration=>{const actual=geographyV1(configuration);if(encodeCheckpoint(actual)!==expected)throw Error("Geographic dataset mismatch");return actual};
 const sites=[...leaves.map(r=>r.id),...travel.map(r=>r.lane),...cargos.map(cargo)].map(region=>({id:"record."+region,region,medium:"geographic-register"}));
 const localSites=new Set((d.localActivity??[]).flatMap(c=>c.places.map(p=>p.id)));
 const hooks=sites.flatMap(s=>[{id:s.id+".stock",kind:"stock-record",facet:"resource",site:s.id},...["condition","transfer","transition","interaction"].map((kind,i)=>({id:s.id+"."+kind,kind:["service-record","movement-record","population-record","interaction-record"][i],facet:"effect",match:{kind,effect:["condition","transfer","state","state"][i]},site:s.id}))]);
 for(const s of sites)if(localSites.has(s.region)){hooks.push({id:s.id+".attendance",kind:"activity-record",facet:"occurrence",match:{kind:"activity",mechanism:"activity",relation:"scope"},site:s.id},{id:s.id+".encounter",kind:"encounter-record",facet:"occurrence",match:{kind:"interaction",relation:"scope"},site:s.id})}
 registry.register({id:"geographic-world",version:"1",initialize:config=>initialize(check(config)),bind:args=>bind(check(args.configuration),args),historicalSites:sites,historicalHooks:hooks});return registry;
}
function startGeographic(raw,{registry=makeGeographicRegistry(raw),branch="ordinary",stages=[{id:"ordinary-prefix",at:6n},{id:"playable",at:36n,playable:true}]}={}){
 return HistoricalRun.start({registry,scenario:"geographic-world",configuration:geographyV1(raw),branch,stages});
}
function forkGeographicKnox(run,{region,count,at=run.world.time+1n,playableAt=36n,branch="knox",signals=[]}){
 return run.fork({branch,stages:[{id:"outbreak-history",at:playableAt,playable:true}],signals:[{rule:"geo.introduce",key:"outbreak",at,priority:-2000,payload:{region,count}},...signals]});
}
function geographicSnapshot(run){
 const w=run.world,totals=Object.fromEntries(STATES.map(s=>[s,counts(w,"world")[s]??0n]));
 return {time:w.time,total:w.total,totals,living:sum(totals,LIVING),events:w.eventCount,residue:run.history.stats().residue,regions:w.leafIds().map(region=>({region,counts:counts(w,region),food:w.resource(region,"food")?.amount??null,operational:condition(w,region,"operational")?.value??null}))};
}
export {makeGeographicRegistry,startGeographic,forkGeographicKnox,geographicSnapshot};
