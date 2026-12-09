// Opt-in integration pilot over the existing geographic world and scheduler.
// Observed city controls, inferred households and synthetic schedules remain
// distinct. Exact focus identities are selected from compressed assignments.
import {geographyV1} from "./geography.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
import {makeGeographicRegistry} from "./geographic-world.mjs";
import {ScenarioRegistry,HistoricalRun} from "./scenario.mjs";
import {encodeCheckpoint} from "./checkpoint.mjs";
import {HouseholdIndex} from "./households.mjs";
import {assignmentGroup} from "./local-activity.mjs";
import {stratifiedRanges} from "./selection.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {createPersistentEncounterBindings} from "./encounter-persistent.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {availabilityReportProvider} from "./encounter-exchange.mjs";
import {installSocietalDomains} from "./societal-domain.mjs";
import {merchantCheckoutProvider} from "./merchant-encounter.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
const U=1000000n,scenario="societal-geography-v1",source="societal-geography-assumptions",range=n=>[{start:n,end:n+1n}];
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const intervals=rs=>rs.map(({start,end})=>({start,end})).sort((a,b)=>cmp(a.start,b.start));
function intersect(a,b){
 const out=[];let i=0,j=0;
 while(i<a.length&&j<b.length){const start=a[i].start>b[j].start?a[i].start:b[j].start,end=a[i].end<b[j].end?a[i].end:b[j].end;if(start<end)out.push({start,end});if(a[i].end<=b[j].end)i++;else j++}return out;
}
function subtract(a,b){
 const out=[];let j=0;for(const r of a){let start=r.start;while(j<b.length&&b[j].end<=start)j++;for(let k=j;k<b.length&&b[k].start<r.end;k++){if(b[k].start>start)out.push({start,end:b[k].start});if(b[k].end>start)start=b[k].end;if(start>=r.end)break}if(start<r.end)out.push({start,end:r.end})}return out;
}
// Use the exact observed municipal control, not a synthetic downsample.
// Other counties and intercity flows are intentionally outside this pilot.
function prepareSocietalGeography(raw,city="turlock"){
 const d=geographyV1(raw),r=d.regions.find(r=>r.id===city);
 if(!r?.model||!r.demographics||d.localActivity?.length)throw Error("Societal pilot requires a demographic municipal leaf");
 const isolated=geographyV1({...d,id:d.id+"-"+city+"-municipal-extent",regions:[{id:"world",parent:null,kind:"world",name:r.name+" municipal simulation extent",population:r.population,populationSource:r.populationSource,demographics:r.demographics},{...r,parent:"world"}],connections:[]});
 const weekly=refineWeeklyCity(isolated,city),c=weekly.localActivity[0],p=c.places.find(p=>p.purpose==="retail");
 // Extend the first retail visitor window one tick and repeat daily, giving
 // scheduled arrivals a full co-occupancy interval before homeward travel.
 const places=c.places.map(x=>x.id===p.id?{...x,end:x.end+1,visitorDays:[0,1,2,3,4,5,6]}:x);
 return geographyV1({...weekly,id:weekly.id+"-societal-v1",sources:[...weekly.sources,{id:source,kind:"synthetic",reference:"HE integrated societal pilot v1",description:"Municipal boundary excludes external flows. First retail visitor window extended by one tick and repeated daily; focus offers, stock, payment terms and personal pressures are synthetic reference inputs."}],localActivity:[{...c,places}]});
}
function siteFor(data){const c=data.localActivity?.[0],p=c?.places.find(p=>p.purpose==="retail");if(!c||c.version!==2||!p||!data.sources.some(s=>s.id===source))throw Error("Invalid societal geographic pilot data");return {c,p}}
const keys={buyer:"society.focus.customer",seller:"society.focus.representative",stock:"society.shelf",collection:"society.collection",payment:"society.payment"};
function focus(w,data){
 const {c,p}=siteFor(data),households=new HouseholdIndex(w,data),workers=intervals([...w.groupMembers("geography.food-workers"),...w.groupMembers("geography.service-workers")]);
 const pick=(role,excludeWorkers)=>{
  const assignment=intervals(w.groupMembers(assignmentGroup(c,p,role)));
  for(const home of c.homes){
   const residents=households.baselineAssetLayout(home).adults,eligible=intersect(intersect(intervals(residents),assignment),intervals([...w.ranges(home,"susceptible","human")]));
   const candidates=excludeWorkers?subtract(eligible,workers):eligible;
   if(candidates.length)return stratifiedRanges(candidates,1n,{seed:data.id+":"+role+":"+home})[0].start;
  }
  throw Error("No eligible societal focus "+role);
 };
 return {buyer:pick("visitor",true),seller:pick("staff",false)};
}
function initialize(w,data){
 const {p}=siteFor(data),{buyer,seller}=focus(w,data);
 if(buyer===seller)throw Error("Overlapping societal focus");
 w.defineGroup({id:keys.buyer,kind:"societal-focus",members:range(buyer)});
 w.defineGroup({id:keys.seller,kind:"societal-grant",members:range(seller)});
 w.defineResource({region:p.id,id:keys.stock,unit:"lot",amount:2n});
 w.defineResource({region:p.id,id:keys.collection,unit:"lot",amount:0n});
 w.defineCondition({region:p.id,id:keys.payment,value:true});
 return w;
}
function one(w,id){const rs=w.groupMembers(id);if(rs.length!==1||rs[0].end!==rs[0].start+1n)throw Error("Invalid societal focus group");return rs[0].start}
function bindings(w,data){
 const {c,p}=siteFor(data),buyer=one(w,keys.buyer),seller=one(w,keys.seller),unit="deposit.cent",org="society.shop",owner=(kind,id)=>({kind,id}),account=(id,owner,opening,signers)=>({id,owner,opening,signers,unit});
 const economy={version:1,source,accounts:[account("society.buyer",owner("individual",String(buyer)),2000n,[buyer]),account("society.shop",owner("organization",org),0n,[seller]),account("society.boundary",owner("boundary","opening"),-2000n,[])],settlement:{version:1,units:[{unit,form:"claim",denomination:"USD",issuer:"reference.bank"}],terminals:[{id:"society.terminal",region:p.id,units:[unit],requires:[{region:p.id,id:keys.payment,value:true}]}],credentials:[{id:"society.card",account:"society.buyer",holder:buyer}],acceptance:[{actor:seller,minimum:6000}],custody:{version:1,sites:[],initial:[]},authority:[{id:"society.sale",organization:org,region:p.id,group:keys.seller,staffGroup:assignmentGroup(c,p,"staff"),permissions:["sale"],requires:[{region:p.id,id:"operational",value:true}]}],merchants:[{id:org,region:p.id,stock:keys.stock,unit:"lot",owner:owner("organization",org),prices:[{unit,perLot:500n}],collection:[{buyer,stock:keys.collection}]}]}};
 const ledger=new EconomicLedger(w,economy);
 const merchant=merchantCheckoutProvider({world:w,ledger,offers:[{id:"purchase",merchant:org,buyer,seller,quantity:1n,from:"society.buyer",to:"society.shop",amount:500n,assessment:9000,grant:"society.sale",terminal:"society.terminal",credential:"society.card"}]});
 const experience=new ExperienceLedger(w,{version:1,topics:[{id:"two-lots",region:p.id,stock:keys.stock,unit:"lot",quantity:2n,source}],actors:[buyer,seller],samples:4,maxAgeTicks:48n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}});
 const report={...availabilityReportProvider({ledger:experience}),normalizePayload(raw){if(!raw||Object.keys(raw).length!==1||raw.topic!=="two-lots")throw Error("Invalid pilot report topic");return {topic:raw.topic}}};
 const field=(id,initial,rate,mechanism,rolePrefix)=>({id,initial:String(initial),operator:{version:1,id:"society."+id,unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"linear",rate:String(rate)},feedback:[{id:"relief",kind:"interaction",mechanism,rolePrefix,operation:"impulse",amount:"-1000000"}]});
 const model={version:1,id:"society.needs",template:"human",scope:range(buyer),fields:[field("supplies",U,10000n,"economy.merchant-checkout.v1","participant:party."+(buyer<seller?0:1)),field("information",650000n,0n,"experience.report.v1","participant:listener")]};
 const state=new PersistentModelState(w,model),persistent=createPersistentEncounterBindings(w,{state,actors:[{actor:buyer,fields:{supplies:{field:"supplies"},information:{field:"information"}}}],syncBudget:2048});
 const householdIndex=new HouseholdIndex(w,data);
 return {c,p,buyer,seller,ledger,experience,merchant,report,state,persistent,householdIndex};
}
function install(scheduler,data,{resume}){
 const w=scheduler.world,{c,p,buyer,seller,merchant,report,experience,persistent}=bindings(w,data);
 const context=createEncounterContext(w,{actors:[buyer,seller].map(actor=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:p.id,visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U}]}]});
 const rolePairs=[{requester:"customer",responder:"representative"}];
 const domains=[{version:1,id:"commerce",offers:[{id:"supplies",operator:merchant.id,request:{need:"supplies",relief:U,burdens:{expense:150000n}},response:{need:"income",relief:U},payload:{offer:"purchase"},rolePairs}]},{version:1,id:"information",offers:[{id:"availability",operator:report.id,request:{need:"information",relief:U},response:{need:"help",relief:U},payload:{topic:"two-lots"},rolePairs}]}];
 const agency=installSocietalDomains(scheduler,{domains,operators:[merchant,report],persistent,encounterContext:context,actors:[{actor:buyer,requests:["commerce.supplies","information.availability"],pressures:{expense:0n},pressureFields:["supplies","information"]},{actor:seller,requests:[],pressures:{income:U,help:U}}]});
 installSpatialEncounters(scheduler,{sites:[{id:"society.retail",region:p.id,every:1n,ratePerTick:U,maxPairs:1n,roles:[{id:"customer",template:"human",state:"susceptible",group:keys.buyer,activity:"shopping",mode:"walking"},{id:"representative",template:"human",state:"susceptible",group:keys.seller,activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}],agency,seed:!resume});
 const observationTask=at=>({key:"stock",at,priority:-10,payload:{region:p.id,actor:seller}});
 scheduler.register({id:"society.observe",execute({world,time,activation,schedule}){
  if(activation.key!=="stock"||activation.payload?.region!==p.id||activation.payload?.actor!==seller||Number(time%BigInt(c.dayTicks))!==p.visitorStart+1)throw Error("Invalid societal observation activation");
  const person=world.locate(seller);if(person.region===p.id&&["susceptible","resistant","incubating"].includes(person.state))experience.observe(seller,"two-lots",{expectedRevision:world.revision});
  schedule("society.observe",observationTask(time+BigInt(c.dayTicks)));
 }});
 scheduler.register({id:"society.payment",execute({world,activation}){
  const {available}=activation.payload??{};if(typeof available!=="boolean")throw Error("Invalid payment signal");
  if(world.condition(p.id,keys.payment).value!==available)world.setCondition({region:p.id,id:keys.payment,value:available,reason:"Explicit payment infrastructure signal",evidence:{source:"scenario-signal"}});
 }});
 if(!resume)scheduler.schedule("society.observe",observationTask(BigInt(p.visitorStart+1)));
}
function makeSocietalGeographicRegistry(data){
 data=geographyV1(data);siteFor(data);
 const base=makeGeographicRegistry(data).get("geographic-world"),expected=encodeCheckpoint(data),check=config=>{if(encodeCheckpoint(geographyV1(config))!==expected)throw Error("Societal geography mismatch")};
 const registry=new ScenarioRegistry();
 registry.register({id:scenario,version:"1",historicalSites:base.historyContract.sites,historicalHooks:base.historyContract.hooks,historicalElaborations:base.historyContract.elaborations,initialize(config){check(config);return initialize(base.initialize(config),data)},bind(args){check(args.configuration);const scheduler=base.bind(args);install(scheduler,data,args);return scheduler}});
 return registry;
}
function startSocietalGeographic(data,{registry=makeSocietalGeographicRegistry(data),branch="ordinary",stages=[{id:"prefix",at:17n},{id:"first",at:19n},{id:"second",at:43n,playable:true}]}={}){
 return HistoricalRun.start({registry,scenario,configuration:data,branch,stages});
}
function createSocietalGeographicInspector(world,data){
 const {p,buyer,seller,ledger,experience,state,householdIndex}=bindings(world,data);
 return {read({syncBudget=2048}={}){
 const ready=state.sync({budget:syncBudget});
 return {time:world.time,population:world.total,site:p.id,buyer,seller,buyerHousehold:householdIndex.locate(buyer),sellerHousehold:householdIndex.locate(seller),stock:world.resource(p.id,keys.stock).amount,collection:world.resource(p.id,keys.collection).amount,payment:world.condition(p.id,keys.payment),buyerBalance:ledger.account("society.buyer").balance,organizationBalance:ledger.account("society.shop").balance,economy:ledger.stats(),expectation:experience.expectation(buyer,"two-lots"),pressures:ready.complete?Object.fromEntries(["supplies","information"].map(k=>[k,state.measure(k,range(buyer)).segments[0]])):null,projectionComplete:ready.complete,projectionCursor:ready.cursor};
 }};
}
function inspectSocietalGeographic(world,data,options){return createSocietalGeographicInspector(world,data).read(options)}
export {prepareSocietalGeography,makeSocietalGeographicRegistry,startSocietalGeographic,createSocietalGeographicInspector,inspectSocietalGeographic};
