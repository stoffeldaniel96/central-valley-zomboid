import { communityParameters,initializeCommunity,installCommunity } from "./district-community.mjs";
import { patientParameters,mortuaryRegions,initializePatients,addPatientSupply,installPatients } from "./district-patients.mjs";
import { LaborCalendar } from "./labor-calendar.mjs";
import { workforceParameters,initializeWorkforce,installWorkforce,OCCUPATIONS } from "./district-workforce.mjs";
import { groupSelection } from "./selection.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { ScenarioRegistry, HistoricalRun } from "./scenario.mjs";
import { ActivationScheduler, createMaintenanceRule } from "./activation.mjs";
import { ResourceNetwork } from "./network.mjs";
import { OpportunityRegistry, OpportunityResolver } from "./opportunities.mjs";
import { InteractionRegistry, InteractionEngine } from "./interactions.mjs";
import { registerReferenceForces } from "./forces.mjs";
import { mobilityParameters, transitRegions, installMobility } from "./district-mobility.mjs";
import { protectionParameters, protectiveRegions, initializeProtection, addProtectionSupply, registerProtectionInteractions, installProtection } from "./district-protection.mjs";
import { installDeathPolicy } from "./district-death-policy.mjs";
import { regionalParameters, regionalCargoRegions, initializeRegional, installRegionalShipments, installIsolationMaintenance } from "./district-regional.mjs";
import { livelihoodParameters, initializeLivelihood, assignedCount, staffingThreshold, installLivelihood, GROUPS } from "./district-livelihood.mjs";

// H5A reference district. All quantities are fictional fixture parameters,
// not epidemiological estimates, canon dates, or a map of actual California.
// The only human identity namespace is MacroWorld's existing ordinal ledger.
const REGIONS=["farm","town","refuge"];
const HEALTHY=["susceptible","resistant"];
const LIVING=[...HEALTHY,"incubating","ill"];
const STATES=[...LIVING,"dead","infected-corpse","reanimated","destroyed"];
const DEFAULTS={
  farm:40,town:120,refuge:40,resistantPercent:10,
  initialFoodPerCitizen:12,foodCapacityPerCitizen:24,foodProduction:500,foodTransport:350,
  foodReserve:12,foodDrain:1,mealReserve:4,
  incubation:3,illness:4,reanimation:2,contactCap:12,biteCap:8,
  farmStaff:15,townStaff:30,refugeStaff:10,alertThreshold:4,
  refugeCapacity:85,evacuationCap:8
};
function config(raw=null){
  if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");
  const c={...DEFAULTS,...raw};
  for(const [k,v] of Object.entries(c)){
    if(!Object.hasOwn(DEFAULTS,k)||!Number.isSafeInteger(v)||v<0||v>1000000000)throw Error("Invalid district parameter: "+k);
    if(!["resistantPercent","refuge"].includes(k)&&v===0)throw Error("Zero district parameter: "+k);
  }
  if(c.resistantPercent>100||c.mealReserve>c.foodReserve||c.foodDrain>=c.foodReserve||c.refugeCapacity<c.refuge||c.farmStaff>c.farm||c.townStaff>c.town||c.refugeStaff>Math.max(c.refuge,c.refugeCapacity)||c.initialFoodPerCitizen>c.foodCapacityPerCitizen)throw Error("Inconsistent district parameters");
  return c;
}
const q=n=>BigInt(n),min=(...xs)=>xs.reduce((a,b)=>a<b?a:b);
const count=(w,r,s)=>w.summary(r).byTemplate.human?.counts[s]??0n;
const sum=(counts,states)=>states.reduce((n,s)=>n+(counts[s]??0n),0n);
const cohort=(c,r)=>{
  const resistant=q(c[r])*q(c.resistantPercent)/100n;
  return [{template:"human",state:"susceptible",count:q(c[r])-resistant},{template:"human",state:"resistant",count:resistant}];
};
function humanTemplate(c,{protective=false,patients=false}={}){
  const edges=[
    ...HEALTHY.map(from=>({from,to:"dead",via:"exhaustion"})),
    ...HEALTHY.map(from=>({from,to:"incubating",via:"external"})),
    ...HEALTHY.map(from=>({from,to:"incubating",via:"interaction"})),
    {from:"incubating",to:"ill",via:"exhaustion"},{from:"ill",to:"infected-corpse",via:"exhaustion"},
    {from:"infected-corpse",to:"reanimated",via:"exhaustion"},{from:"reanimated",to:"destroyed",via:"external"},
    {from:"infected-corpse",to:"destroyed",via:"external"},
    ...(protective?[{from:"reanimated",to:"destroyed",via:"interaction"},{from:"ill",to:"resistant",via:"interaction"}]:[]),
    ...(patients?[{from:"infected-corpse",to:"destroyed",via:"interaction"}]:[]),
    ...(protective&&c.ordinaryDeathReanimation?[...HEALTHY.map(from=>({from,to:"dead",via:"external"})),{from:"dead",to:"infected-corpse",via:"external"},{from:"dead",to:"destroyed",via:"external"}]:[])
  ];
  // Timers follow the individual range on transfer. They begin on entering
  // a phase; the generic mandatory deadline machinery commits progression.
  const timer=(id,state,to,capacity)=>({id,states:[state],onExhaustion:to,capacity,drain:1,forceId:"fixture.timer."+id,metric:"fixture.timer."+id});
  return {id:"human",tags:["human","requires:energy"],states:STATES,lifecycle:{transitions:edges,requirements:[
    {id:"nutrition",forceId:"viability.energy",metric:"energyBalance",states:HEALTHY,capacity:c.foodReserve,drain:c.foodDrain,onExhaustion:"dead",resource:{id:"food",unit:"q",perReserve:1}},
    timer("incubation","incubating","ill",c.incubation),
    timer("illness","ill","infected-corpse",c.illness),
    timer("reanimation","infected-corpse","reanimated",c.reanimation)
  ]}};
}
function mobileConfig(raw=null){
  if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");
  const {mobility={},...base}=raw??{};return {...config(base),...mobilityParameters(mobility)};
}
function protectiveConfig(raw=null){
  if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");
  const {protection={},...base}=raw??{};return {...mobileConfig(base),...protectionParameters(protection)};
}
function regionalConfig(raw=null){
  if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");
  const {regional={},...base}=raw??{},c={...protectiveConfig(base),...regionalParameters(regional)};
  if(c.townCapacity<c.town)throw Error("Town capacity below initial population");return c;
}
function livelihoodConfig(raw=null){if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");const {livelihood={},...base}=raw??{};return {...regionalConfig(base),...livelihoodParameters(livelihood)}}
function workforceConfig(raw=null){if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");const {workforce={},...base}=raw??{};return {...livelihoodConfig(base),...workforceParameters(workforce)}}
function patientConfig(raw=null){if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");const {patients={},...base}=raw??{};return {...workforceConfig(base),...patientParameters(patients)}}
function communityConfig(raw=null){if(raw!==null&&(!raw||typeof raw!=="object"||Array.isArray(raw)))throw Error("Invalid district configuration");const {community={},...base}=raw??{};return {...patientConfig(base),...communityParameters(community)}}
function initializeDistrict(raw,{mobile=false,protective=false,regional=false,livelihood=false,adaptive=false,workforce=false,laborConstrained=false,patients=false,community=false}={}){
  const c=community?communityConfig(raw):patients?patientConfig(raw):workforce?workforceConfig(raw):livelihood?livelihoodConfig(raw):regional?regionalConfig(raw):protective?protectiveConfig(raw):mobile?mobileConfig(raw):config(raw),regions=regional?[...REGIONS,"neighbor"]:REGIONS;
  const composition=rs=>HEALTHY.map(state=>({template:"human",state,count:rs.reduce((n,r)=>n+cohort(c,r).find(p=>p.state===state).count,0n)}));
  const populations=composition(regions);
  const w=new MacroWorld({id:community?"reference-district-community":patients?"reference-district-patients":laborConstrained?"reference-district-labor":workforce?"reference-district-workforce":adaptive?"reference-district-adaptive":livelihood?"reference-district-livelihood":regional?"reference-district-regional":protective?"reference-district-protective":mobile?"reference-district-mobile":"reference-district",templates:[humanTemplate(c,{protective,patients})],populations});
  const leaves=rs=>rs.map(r=>({id:r,kind:"district",populations:cohort(c,r)}));
  if(regional){
    w.partition("world",[{id:"area.local",kind:"area",populations:composition(REGIONS)},{id:"area.adjacent",kind:"area",populations:composition(["neighbor"])},{id:"area.transit",kind:"area",populations:[]}]);
    w.partition("area.local",[...leaves(REGIONS),...protectiveRegions(REGIONS),...(patients?mortuaryRegions(REGIONS):[])]);
    w.partition("area.adjacent",[...leaves(["neighbor"]),...protectiveRegions(["neighbor"]),...(patients?mortuaryRegions(["neighbor"]):[])]);
    w.partition("area.transit",[...transitRegions(true),...regionalCargoRegions()]);
  }else w.partition("world",[...leaves(REGIONS),...(mobile?transitRegions():[]),...(protective?protectiveRegions():[])]);
  w.defineCondition({region:"world",id:"outbreak",value:false});
  for(const r of regions){
    w.defineResource({region:r,id:"food",unit:"q",amount:q(c[r])*q(c.initialFoodPerCitizen)});
    w.defineCondition({region:r,id:"staffed",value:q(c[r])>=q(c[r+"Staff"])});
    w.defineCondition({region:r,id:"alert",value:false});
    w.defineCondition({region:r,id:"road-open",value:true});
    w.defineCondition({region:r,id:"supply-available",value:q(c.farm)>=q(c.farmStaff)});
  }
  if(protective)initializeProtection(w,c,regions);
  if(regional)initializeRegional(w,c,regions);
  if(livelihood)initializeLivelihood(w,c,regions);
  if(workforce)initializeWorkforce(w,c,regions);
  if(patients)initializePatients(w,c,regions);
  if(community)initializeCommunity(w,c,regions);
  return w;
}
function bindDistrict({world:w,configuration, resume=false,mobile=false,protective=false,regional=false,livelihood=false,adaptive=false,workforce=false,laborConstrained=false,patients=false,community=false}){
  const c=community?communityConfig(configuration):patients?patientConfig(configuration):workforce?workforceConfig(configuration):livelihood?livelihoodConfig(configuration):regional?regionalConfig(configuration):protective?protectiveConfig(configuration):mobile?mobileConfig(configuration):config(configuration),scheduler=new ActivationScheduler({world:w}),regions=regional?[...REGIONS,"neighbor"]:REGIONS;
  const labor=laborConstrained?new LaborCalendar(w):null;
  const selectRanges=adaptive?(runs,n,seed)=>groupSelection(w,workforce?OCCUPATIONS:Object.values(GROUPS),runs,n,seed):null;
  const condition=(region,id)=>w.condition(region,id);
  const links=(...checks)=>checks.map(x=>x?.lastEvent).filter(x=>x!==null&&x!==undefined);
  const set=(region,id,value,reason,evidence,causes=[])=>{
    if(condition(region,id).value!==value)return w.setCondition({region,id,value,reason,evidence,causes});
    return null;
  };
  const network=new ResourceNetwork({world:w});
  for(const region of regions){
    const sources=[{region:"farm",id:"staffed",value:true},...(region==="farm"?[]:[{region,id:"road-open",value:true}]),...(regional?[{region:"farm",id:"road-open",value:true}]:[])];
    network.addDerivedCondition({id:"supply."+region,target:{region,id:"supply-available"},sources});
  }
  const target=r=>q(r==="refuge"?c.refugeCapacity:c[r])*q(c.foodCapacityPerCitizen);
  if(!livelihood)network.addProduction({id:"food.production",boundary:"reference agricultural output",outputs:[{region:"farm",id:"food",unit:"q",perBatch:1,target:target("farm")}],requirements:[{region:"farm",id:"staffed",value:true}],maxBatches:c.foodProduction,period:1,first:1,priority:-40});
  if(!regional)for(const region of ["town","refuge"])network.addRoute({id:"food.route."+region,from:"farm",to:region,resource:"food",unit:"q",target:target(region),capacity:c.foodTransport,sourceFloor:q(c.farm)*q(c.mealReserve),requirements:[{region,id:"supply-available",value:true}],period:1,first:1,priority:-30});
  if(protective)addProtectionSupply(network,c,regions,{localSupply:livelihood});
  if(patients)addPatientSupply(network,c,regions);
  network.install(scheduler,{resume});
  const opportunities=new OpportunityRegistry();
  opportunities.register({id:"nutrition.meal",selector:{all:["requires:energy","phase:metabolic"]},facts:["accessible"],effect:{kind:"activity",restore:{requirement:"nutrition",amount:c.mealReserve}},costs:[{id:"food",unit:"q",perEntity:c.mealReserve}]});
  const resolver=new OpportunityResolver({world:w,registry:opportunities,forces:registerReferenceForces()});
  scheduler.register(createMaintenanceRule({registry:opportunities,resolver,context:()=>({tags:["phase:metabolic"],facts:{accessible:true}}),priority:-10}));
  const interactions=new InteractionRegistry();
  const register=(id,source,target,cap)=>interactions.register({id,roles:[{id:"source",selector:{all:["human"],states:[source]}},{id:"target",selector:{all:["human"],states:[target]},to:"incubating"}],requirements:[{region:"world",id:"outbreak",value:true}],period:1,first:1,priority:10,maxBatches:cap});
  register("knox.contact","ill","susceptible",c.contactCap);
  register("knox.bite.susceptible","reanimated","susceptible",c.biteCap);
  register("knox.bite.resistant","reanimated","resistant",c.biteCap);
  if(protective)registerProtectionInteractions(interactions,c);
  new InteractionEngine({world:w,registry:interactions,selectRanges}).install(scheduler,{resume});

  // An explicit scenario input, not a spontaneous event generator.
  // All initial infected subjects are existing living ordinals.
  scheduler.register({id:"knox.introduce",execute:({activation})=>{
    const {region,count:n}=activation.payload??{};
    if(!regions.includes(region)||!Number.isSafeInteger(n)||n<1||q(n)>count(w,region,"susceptible")||condition("world","outbreak").value)throw Error("Invalid or repeated outbreak introduction");
    const args={region,template:"human",from:"susceptible",to:"incubating",count:n,reason:"Explicit fictional outbreak introduction",evidence:{input:"scenario-signal",region,count:q(n)}};
    const seed=adaptive?w.transitionRanges({...args,ranges:selectRanges([...w.ranges(region,"susceptible","human")],q(n),JSON.stringify([String(w.time),region,"introduction"])),expectedRevision:w.revision}):w.transition(args);
    set("world","outbreak",true,"Outbreak introduced",{input:"scenario-signal"},[seed.id]);
  }});
  scheduler.register({id:"district.road",execute:({activation})=>{
    const {region,open}=activation.payload??{};
    if(!regions.includes(region)||typeof open!=="boolean")throw Error("Invalid road signal");
    set(region,"road-open",open,"Explicit road availability signal",{input:"scenario-signal"});
  }});

  // A bounded reference provider, not a universal institutional model.
  // Record the measurements that actually satisfy the threshold. Do not
  // fabricate individual worker assignments or infer causal event IDs.
  scheduler.register({id:"district.observation",execute:({activation,time,schedule})=>{
    const r=activation.payload,counts=w.summary(r).byTemplate.human?.counts??{};
    const healthy=labor?labor.available(w.groupMembers(GROUPS.service).length?w.identityRanges({ranges:w.groupMembers(GROUPS.service),template:"human"}).filter(x=>x.region===r&&HEALTHY.includes(x.state)):[]).reduce((n,x)=>n+x.end-x.start,0n):livelihood?assignedCount(w,"service",r):sum(counts,HEALTHY),threshold=livelihood?staffingThreshold(c,r):q(c[r+"Staff"]),visible=sum(counts,["ill","reanimated"]),alertThreshold=q(c.alertThreshold);
    set(r,"staffed",healthy>=threshold,"Institutional staffing threshold",{healthy,threshold,states:HEALTHY,...(livelihood?{occupation:"workforce.service"}:{})});
    if(visible>=alertThreshold)set(r,"alert",true,"Observed local emergency",{visible,threshold:alertThreshold,states:["ill","reanimated"]});
    schedule("district.observation",{key:r,at:time+1n,priority:-1500,payload:r});
  }});
  if(!mobile)scheduler.register({id:"district.evacuation",execute:({activation,time,schedule})=>{
    const region=activation.payload,alert=condition(region,"alert"),sourceRoad=condition(region,"road-open"),targetRoad=condition("refuge","road-open");
    const occupancy=sum(w.summary("refuge").byTemplate.human?.counts??{},LIVING),capacity=q(c.refugeCapacity);
    let room=occupancy<capacity?capacity-occupancy:0n,remaining=q(c.evacuationCap);
    if(alert.value&&sourceRoad.value&&targetRoad.value){
      for(const state of HEALTHY){
        const n=min(room,remaining,count(w,region,state));
        if(n){
          w.transfer({from:region,to:"refuge",template:"human",state,count:n,reason:"Resolved district evacuation",causes:links(alert,sourceRoad,targetRoad),evidence:{route:"declared-road",destinationCapacity:capacity,occupancyBefore:capacity-room,periodCap:q(c.evacuationCap),state}});
          room-=n;remaining-=n;
        }
      }
    }
    schedule("district.evacuation",{key:region,at:time+1n,priority:0,payload:region});
  }});
  if(!resume){
    for(const r of regions)scheduler.schedule("district.observation",{key:r,at:1n,priority:-1500,payload:r});
    if(!mobile)for(const r of ["town","farm"])scheduler.schedule("district.evacuation",{key:r,at:1n,priority:0,payload:r});
  }
  if(mobile)installMobility(scheduler,{configuration:c,resume,regional,selectRanges});
  if(protective)installProtection(scheduler,{configuration:c,resume,regions,maintainedIsolation:regional,selectRanges});
  if(regional){installRegionalShipments(scheduler,c,resume);if(livelihood)installLivelihood(scheduler,c,regions,resume,{labor});else installIsolationMaintenance(scheduler,c,regions,resume)}
  if(workforce)installWorkforce(scheduler,c,regions,resume,{labor});
  if(patients)installPatients(scheduler,c,regions,resume,labor);
  if(community)installCommunity(scheduler,c,regions,resume,labor);
  if(protective&&c.ordinaryDeathReanimation)installDeathPolicy(scheduler);
  return scheduler;
}
function districtHistory({protective=false,regional=false,workforce=false,patients=false}={}){
  const publicRegions=regional?[...REGIONS,"neighbor"]:REGIONS;
  const regions=[...publicRegions,...(protective?protectiveRegions(publicRegions).map(r=>r.id):[]),...(patients?mortuaryRegions(publicRegions).map(r=>r.id):[])];
  const sites=regions.map(region=>({id:region+".records",region,medium:"district-register"}));
  const hooks=sites.flatMap(s=>[
    {id:s.id+".stock",kind:"stock-record",facet:"resource",site:s.id},
    {id:s.id+".condition",kind:"service-record",facet:"effect",match:{kind:"condition",effect:"condition"},site:s.id},
    {id:s.id+".transfer",kind:"movement-record",facet:"effect",match:{kind:"transfer",effect:"transfer"},site:s.id},
    {id:s.id+".mortality",kind:"population-record",facet:"effect",match:{kind:"transition",effect:"state"},site:s.id},
    {id:s.id+".interaction",kind:"interaction-record",facet:"effect",match:{kind:"interaction",effect:"state"},site:s.id},
    ...(patients?[{id:s.id+".patient-state",kind:"patient-record",facet:"effect",match:{kind:"resource-flow",effect:"state"},site:s.id},{id:s.id+".patient-movement",kind:"disposition-record",facet:"effect",match:{kind:"resource-flow",effect:"transfer"},site:s.id}]:[]),
    ...(workforce?[{id:s.id+".occupation",kind:"occupation-record",facet:"effect",match:{kind:"group-change",effect:"membership"},site:s.id}]:[])
  ]);
  return {historicalSites:sites,historicalHooks:hooks};
}
function makeDistrictRegistry(registry=new ScenarioRegistry()){
  registry.register({id:"reference-district",version:"1",initialize:initializeDistrict,bind:bindDistrict,...districtHistory()});
  registry.register({id:"reference-district-mobile",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true}),bind:args=>bindDistrict({...args,mobile:true}),...districtHistory()});
  registry.register({id:"reference-district-protective",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true}),...districtHistory({protective:true})});
  registry.register({id:"reference-district-regional",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true,regional:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true,regional:true}),...districtHistory({protective:true,regional:true})});
  registry.register({id:"reference-district-livelihood",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true,regional:true,livelihood:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true,regional:true,livelihood:true}),...districtHistory({protective:true,regional:true})});
  registry.register({id:"reference-district-adaptive",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true,regional:true,livelihood:true,adaptive:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true,regional:true,livelihood:true,adaptive:true}),...districtHistory({protective:true,regional:true})});
  registry.register({id:"reference-district-workforce",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true}),...districtHistory({protective:true,regional:true,workforce:true})});
  registry.register({id:"reference-district-labor",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true,laborConstrained:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true,laborConstrained:true}),...districtHistory({protective:true,regional:true,workforce:true})});
  registry.register({id:"reference-district-patients",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true,laborConstrained:true,patients:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true,laborConstrained:true,patients:true}),...districtHistory({protective:true,regional:true,workforce:true,patients:true})});
  registry.register({id:"reference-district-community",version:"1",initialize:raw=>initializeDistrict(raw,{mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true,laborConstrained:true,patients:true,community:true}),bind:args=>bindDistrict({...args,mobile:true,protective:true,regional:true,livelihood:true,adaptive:true,workforce:true,laborConstrained:true,patients:true,community:true}),...districtHistory({protective:true,regional:true,workforce:true,patients:true})});
  return registry;
}
function startDistrict({registry=makeDistrictRegistry(),configuration=null,branch="ordinary",mobile=false,protective=false,regional=false,livelihood=false,adaptive=false,workforce=false,laborConstrained=false,patients=false,community=false,stages=[{id:"ordinary-history",at:6n},{id:"playable",at:36n,playable:true}]}={}){
  return HistoricalRun.start({registry,scenario:community?"reference-district-community":patients?"reference-district-patients":laborConstrained?"reference-district-labor":workforce?"reference-district-workforce":adaptive?"reference-district-adaptive":livelihood?"reference-district-livelihood":regional?"reference-district-regional":protective?"reference-district-protective":mobile?"reference-district-mobile":"reference-district",configuration,branch,stages});
}
function forkKnox(run,{branch="knox",at=run.world.time+1n,region="town",count=8,playableAt=36n,signals=[]}={}){
  return run.fork({branch,stages:[{id:"outbreak-history",at:playableAt,playable:true}],signals:[{rule:"knox.introduce",key:"initial-exposure",at,priority:-2000,payload:{region,count}},...signals]});
}
function districtSnapshot(w,{maxLiving=null}={}){
  const publicRegions=["reference-district-regional","reference-district-livelihood","reference-district-adaptive","reference-district-workforce","reference-district-labor","reference-district-patients","reference-district-community"].includes(w.id)?[...REGIONS,"neighbor"]:REGIONS;
  const regions=publicRegions.map(region=>{
    const counts=w.summary(region).byTemplate.human?.counts??{};
    return {region,counts:Object.fromEntries(STATES.map(s=>[s,counts[s]??0n])),living:sum(counts,LIVING),reanimated:counts.reanimated??0n,food:w.resource(region,"food").amount,staffed:w.condition(region,"staffed").value,alert:w.condition(region,"alert").value,supply:w.condition(region,"supply-available").value};
  });
  const other=w.leafIds().filter(id=>!publicRegions.includes(id)).map(region=>{
    const counts=w.summary(region).byTemplate.human?.counts??{};
    return {region,counts:Object.fromEntries(STATES.map(s=>[s,counts[s]??0n])),living:sum(counts,LIVING),reanimated:counts.reanimated??0n};
  });
  const transit=other.filter(r=>r.region.startsWith("transit.")),facilities=other.filter(r=>!r.region.startsWith("transit.")&&!r.region.startsWith("cargo.")).map(r=>({...r,food:w.resource(r.region,"food")?.amount??null,secured:w.condition(r.region,"secured")?.value??null}));
  const totals=Object.fromEntries(STATES.map(s=>[s,[...regions,...other].reduce((n,r)=>n+r.counts[s],0n)])),living=sum(totals,LIVING);
  if(maxLiving!==null&&(!Number.isSafeInteger(maxLiving)||maxLiving<0))throw Error("Invalid living convergence limit");
  const cargo=other.filter(r=>r.region.startsWith("cargo.")).map(r=>({...r,food:w.resource(r.region,"food").amount}));
  return {time:w.time,total:w.total,totals,living,reanimated:totals.reanimated,regions,...(cargo.length?{cargo}:{}),...(transit.length?{transit}:{}),...(facilities.length?{facilities}:{}),convergence:maxLiving===null?null:{maximumLiving:q(maxLiving),met:living<=q(maxLiving),excess:living>q(maxLiving)?living-q(maxLiving):0n}};
}
export { makeDistrictRegistry, startDistrict, forkKnox, districtSnapshot, config as districtConfiguration };
