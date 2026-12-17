// Opt-in detailed single-market town. Contracts, groceries, travel,
// service credit, pay and meals remain with the existing town providers.
import {homecoming,conversation,expression,trust,intake} from "./town-homecoming.mjs";
import {installNavigationIntake} from "./navigation-intake.mjs";
import {townDailyLife} from "./town-daily-life.mjs";
import {installEmploymentRelationship} from "./employment-relationship.mjs";
import {installEmploymentStaffing} from "./employment-staffing.mjs";
import {createTown} from "./heterogeneous-town.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {createReferenceActionRuntime} from "./reference-shared-actions.mjs";
import {LocalSemanticExchange,perceptionCapability} from "./local-semantic-exchange.mjs";
import {observeAction,navigationObservationCapability} from "./reference-navigation-action.mjs";
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {NavigationDiscovery} from "./navigation-discovery.mjs";
import {informationSchemas} from "./information-payload.mjs";
import {NavigationReports} from "./navigation-reports.mjs";
import {createNavigationMemory} from "./navigation-memory.mjs";
import {createNavigationBeliefs,navigationBeliefPredicate,firsthandNavigationBelief} from "./navigation-beliefs.mjs";
import {createNavigationCredibility} from "./navigation-credibility.mjs";
import {installNavigationConcerns} from "./navigation-concerns.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {createSituatedRecognition,physicalAction,restCapability} from "./situated-recognition.mjs";
import {SituatedDiscovery,installSituatedDiscovery} from "./situated-discovery.mjs";
import {installSituatedReports} from "./situated-reports.mjs";
import {installDestinationTravel,createDestinationObjectivePolicy} from "./destination-travel.mjs";
import {restTerms} from "./activity-effort.mjs";

const topologyVersion="town.local.v1",mode="walk";
const road=h=>"approach."+h.home,returnRoad=h=>"return."+h.home;
const sync=p=>{while(!p.sync({budget:2048}).complete){}};
function localRoads(world,layout,route,confidence,strandedReturns=false,destinationDetours=false,destinationLongDetour=false,destinationBacktrackFixture=false,cargoDestinations=false){
 const nodes=[...layout.homes.map(h=>h.home),layout.merchants[0].region,...(destinationDetours?["journey-junction","journey-alternate"]:[]),...(destinationLongDetour?["journey-far"]:[])].map(id=>({id,region:id}));
 const globalGraph={version:1,id:topologyVersion,scopes:[{id:"town",parent:null,kind:"region"}],
  nodes:nodes.map(({id})=>({id,scope:"town",kind:"point"})),
  edges:layout.homes.map(h=>({id:road(h),from:h.home,to:h.area,kind:"link",ticks:1n,capacity:layout.population,modes:[mode],requires:[]}))};
 const candidates=layout.homes.map(h=>{
  const {region,id}=route(h);
  return {edge:road(h),visible:true,pathKind:"established",effort:0n,risk:0n,confidence,condition:{region,id},engineering:null};
 });
 if(strandedReturns)for(const h of layout.homes){
  const edge=returnRoad(h),{region,id}=route(h);
  globalGraph.edges.push({id:edge,from:h.area,to:h.home,kind:"link",ticks:1n,capacity:layout.population,modes:[mode],requires:[]});
  candidates.push({edge,visible:true,pathKind:"established",effort:0n,risk:0n,confidence,condition:{region,id},engineering:null});
 }
 if(destinationDetours){
  const add=(id,from,to,condition=null)=>{
   globalGraph.edges.push({id,from,to,kind:"link",ticks:1n,capacity:layout.population,modes:[mode],requires:[]});
   candidates.push({edge:id,visible:true,pathKind:"established",effort:0n,risk:0n,confidence,condition,engineering:null});
  };
  for(const h of layout.homes)add("detour."+h.home,h.home,"journey-junction");
  add("junction.market","journey-junction",layout.merchants[0].region,{region:"journey-junction",id:"market-open"});
  add("junction.alternate","journey-junction","journey-alternate");
  if(destinationLongDetour){add("alternate.far","journey-alternate","journey-far");add("far.market","journey-far",layout.merchants[0].region);}
  else if(destinationBacktrackFixture)add("alternate.junction","journey-alternate","journey-junction");
  else add("alternate.market","journey-alternate",layout.merchants[0].region);
  if(cargoDestinations){
   add("market.junction",layout.merchants[0].region,"journey-junction");
   for(const h of layout.homes){
    add("junction."+h.home,"journey-junction",h.home,{region:h.home,id:"cargo-approach-open"});
    add("alternate."+h.home,"journey-alternate",h.home);
   }
  }
 }
 return new NavigationDiscovery({world,globalGraph,topologyVersion,nodes,candidates});
}
function createAgencyTown({corpus,confidence=850000n,capacity=12n,inspectionCost=2n,informationValuation={},dailyLife=null,...options}){
 const daily=dailyLife===null?null:townDailyLife(dailyLife,capacity);
 const communication=dailyLife?.communication??!!daily,householdObservations=dailyLife?.householdObservations??communication;
 if(typeof communication!=="boolean"||typeof householdObservations!=="boolean"||householdObservations&&!communication)throw Error("Invalid household communication policy");
 if(daily?.employmentExplanations&&!communication)throw Error("Employment explanations require local communication");
 const agencyModel={daily,
  effort(layout){
   if(layout.connected)throw Error("Town agency requires direct single-market routes");
   if(daily)return layout.homes.map(({actor,home,area})=>daily.profile(actor,home,area));
   return layout.homes.map(({actor})=>({actor,capacity,initial:capacity,restDuration:1n,restRecovery:1n}));
  },
  install({scheduler,ledger,competition,commitments,households,layout,route,seed,purchaseForecast=null,workForecast=null,cargoForecast=null,employment=null,onJobSearchArrival=null,onWorkplaceArrival=null}){
   const world=scheduler.world,discovery=localRoads(world,layout,route,confidence,daily?.strandedReturns??false,daily?.destinationDetours??false,daily?.destinationLongDetour??false,daily?.destinationBacktrackFixture??false,daily?.cargoDestinations??false);
   const homes=new Map(layout.homes.map(h=>[h.actor,h]));
   const capabilities=["communication.speak_local",perceptionCapability,navigationObservationCapability,...(daily?.restRecognition?[restCapability]:[])];
   const knowledge=new ActorSemanticKnowledge({world,corpus,id:"town.residents",capabilities,
    cohorts:[{id:"residents",ranges:layout.homes.map(h=>({start:h.actor,end:h.actor+(communication?h.size:1n)})),
     knowledge:[observeAction,...informationSchemas()[0].concepts,...(communication?conversation:[]),...(daily?.restRecognition?[physicalAction]:[])],capabilities:communication?capabilities:[perceptionCapability,navigationObservationCapability,...(daily?.restRecognition?[restCapability]:[])]},...(daily?.employmentExplanations?[{id:"employers",ranges:layout.employers.map(e=>({start:e.actor,end:e.actor+1n})),knowledge:conversation,capabilities:["communication.speak_local",perceptionCapability]}]:[])]});
   const {runtime}=createReferenceActionRuntime({world,corpus,actorKnowledge:knowledge,discovery,speechProjectionTicks:1,informationReports:true,situatedReports:daily?.siteDiscovery??false,employmentExplanations:daily?.employmentExplanations??false});
   const exchange=new LocalSemanticExchange({world,corpus,actorKnowledge:knowledge,informationReports:true,situatedReports:daily?.siteDiscovery??false,employmentExplanations:daily?.employmentExplanations??false});
   const reports=new NavigationReports({world,knowledge,exchange,topologyVersion,credibilityProfile:"reference.source-credibility"});
   const credibility=createNavigationCredibility({world,reports,discovery});
   const memory=createNavigationMemory({world,reports}),beliefs=createNavigationBeliefs({world,discovery,reports,memory});
   const observe=()=>({perceived:true,permission:true}),gate=createSemanticOpportunityGate({runtime,observe});
   const pin=encodeCheckpoint({version:1,...(daily?{communication,householdObservations}:{}),knowledge:knowledge.configuration(),discovery:discovery.configuration()});
   scheduler.register({id:"town.local-awareness",saveState:()=>pin,loadState:value=>{
    if(value!==pin)throw Error("Incompatible town awareness profile");
   },execute:()=>{throw Error("Town profile has no direct activation")}});
   // Initial experience is explicit, actor-owned and restricted to the
   // person's home approach. No further observation or admission is seeded.
   if(seed)for(const h of layout.homes)for(let actor=h.actor;actor<h.actor+(householdObservations?h.size:1n);actor++){
    sync(knowledge);sync(discovery);
    const r=gate.commit({world,actor,time:world.time,revision:world.revision,projectionTicks:1},
     {action:observeAction,inputs:{actor,node:h.home,edge:road(h),mode},fidelity:"reference-exact-person"});
    if(!r.result?.id)throw Error("Missing local opening experience");
    if(actor!==h.actor)continue;
    sync(beliefs);
    beliefs.ingest({actor,binding:firsthandNavigationBelief,sourceEvent:r.result.id,expectedRevision:world.revision});
   }
   const arrivals=daily?homecoming({world,knowledge,discovery,households,homes,road,communication,...(daily.strandedReturns?{returnRoad,cargoReturns:daily.cargoReturns}:{})}):null;
   if(communication)installNavigationIntake(scheduler,{id:"town.intake",from:0,memory,beliefs,reports,
    appraisalProfile:"town.usage.v1",appraise:intake,commitments,channels:["encoding"]});
   const unavailable=()=>{throw Error("No town communication model installed")};
   const recognition=daily?.restRecognition?createSituatedRecognition({world,knowledge,id:"town.rest-recognition",requirements:{knowledge:[physicalAction],capabilities:[restCapability]}}):null;
   const siteKnowledge=daily?.siteDiscovery?new SituatedDiscovery({world,corpus,knowledge,id:"town.rest-sites",sites:[...[...new Set([...layout.homes.map(h=>h.area),...(daily.alternativeRestSite?["journey-alternate"]:[])])].map(region=>({id:"public-rest."+region,region,kind:"rest",visible:true})),...(daily.homeDestination?layout.homes.map(h=>({id:"residence."+h.home,region:h.home,kind:"home",visible:true})):[]),...(daily.cargoDestinations?layout.homes.map(h=>({id:"storage."+h.home,region:h.home,kind:"storage",visible:true})):[]),...(daily.purchaseDestinations?layout.merchants.map(m=>({id:"merchant."+m.id,region:m.region,kind:"merchant",visible:true})):[]),...(daily.workDestinations?layout.employers.map(e=>({id:"workplace."+e.id,region:e.region,kind:"workplace",visible:true})):[])],requirements:{knowledge:[observeAction,physicalAction],capabilities:[perceptionCapability,restCapability]}}):null;
   const siteReports=siteKnowledge?installSituatedReports(scheduler,{exchange,knowledge}):null;
   if(siteKnowledge)installSituatedDiscovery(scheduler,{discovery:siteKnowledge,actors:layout.homes.map(h=>h.actor)});
   daily?.install({scheduler,ledger,competition,commitments,layout,seed,recognition,discovery:siteKnowledge,reports:daily?.reportPlanning?siteReports:null});
   const homeArrivals=daily?.homeArrivalInquiry?layout.homes.map(h=>({actor:h.actor,node:h.home,region:h.home,site:"residence."+h.home,profile:"town.rest-sites"})):null;
   const objectivePolicy=daily?.objectiveReview?createDestinationObjectivePolicy({world,navigation:discovery,deferTicks:daily.objectiveDeferTicks,readoption:daily.objectiveReadoption}):null;
   let destinationTravel=null;
   if(daily?.destinationTravel){
    const profiles=new Map(ledger.configuration.effort.map(p=>[p.actor,p]));
    destinationTravel=installDestinationTravel(scheduler,{ledger,commitments,competition,navigation:discovery,discovery:siteKnowledge,reports:daily.reportPlanning?siteReports:null,recognition,seed,every:1n,onJobSearchArrival,onWorkplaceArrival,exploratoryWalk:daily.exploratoryWalkWeight>0,exploratoryArrivalInquiry:daily.exploratoryArrivalInquiry,exploratoryHopLimit:daily.exploratoryHopLimit,backtracking:daily.backtrackWeight>0,homeArrivalInquiry:daily.homeArrivalInquiry,objectivePolicy,
     journeys:layout.homes.flatMap(h=>[
      {id:"rest-"+h.actor,actor:h.actor,...(daily.destinationDetours?{destinationNode:h.area}:{edge:road(h)}),mode,profile:"town.rest-sites",site:"public-rest."+h.area,kind:"rest"},
      ...(daily.alternativeRestSite?(profiles.get(h.actor).restSites??[]).filter(s=>s.discovery&&s.region!==h.area).map(s=>({id:"rest-"+h.actor+"-alternate",actor:h.actor,destinationNode:s.region,mode,profile:s.discovery.profile,site:s.discovery.site,kind:"rest"})):[]),
      ...(daily.homeDestination?[{id:"home-"+h.actor,actor:h.actor,destinationNode:h.home,mode,profile:"town.rest-sites",site:"residence."+h.home,kind:"home"}]:[]),
      ...(daily.cargoDestinations?[{id:"cargo-"+h.actor,actor:h.actor,destinationNode:h.home,mode,profile:"town.rest-sites",site:"storage."+h.home,kind:"storage"}]:[]),
      ...(daily.purchaseDestinations?layout.merchants.map(m=>({id:"purchase-"+h.actor+"-"+m.id,actor:h.actor,destinationNode:m.region,mode,profile:"town.rest-sites",site:"merchant."+m.id,kind:"merchant"})):[]),
      ...(daily.workDestinations?layout.employers.filter(e=>daily.laborMarket||h.access.includes(e.id)).map(e=>({id:"work-"+h.actor+"-"+e.id,actor:h.actor,destinationNode:e.region,mode,profile:"town.rest-sites",site:"workplace."+e.id,kind:"workplace"})):[])
     ]),
     forecast({actor,destination,balance,travelEffort,travelTicks}){
      if(destination.kind==="storage")return cargoForecast?.({actor,destination,travelTicks})??null;
      if(destination.kind==="merchant")return purchaseForecast?.({actor,destination,travelTicks})??null;
      if(destination.kind==="workplace")return workForecast?.({actor,destination,travelTicks})??null;
      if(destination.kind==="home")return daily.homeDestination&&homes.get(actor)?.home===destination.region&&destination.site==="residence."+destination.region?{arrivalDelta:{atHome:1n}}:null;
      const site=restTerms(profiles.get(actor),destination.region);if(!site?.discovery||site.discovery.site!==destination.site)return null;
      const gap=balance.capacity-balance.available+travelEffort,recovery=gap<site.recovery?gap:site.recovery;
      return {duration:site.duration+1n,minimum:{},delta:{effort:recovery},successBps:10000};
     }});
   }
   const concerns=installNavigationConcerns(scheduler,{id:"town.approach",from:0,initialDelay:1n,priority:3,
    competition,commitments,memory,beliefs,destinationObstructions:daily?.destinationInquiry??false,destinationExploration:daily?.destinationExploration??false,exploratoryArrivalInquiry:daily?.exploratoryArrivalInquiry??false,homeArrivals,objectivePolicy,recallWindow:8n,appraisalProfile:"town.information",informationValuation:{repeatInspection:250000n,...informationValuation},
    effort:{ledger,defaultCost:1n,costs:{"he.navigation.inspect-connection":inspectionCost}},
    acquisition:{runtime,knowledge,exchange,reports,discovery,arrivals,profile:"town.local",observe,
     // Daily rest starts at priority 11 and completes at 12. Deliver the
     // reply after these real commitments, not before their admission.
     ...(daily?{responsePriority:13}:{}),
     perceiveSubject:()=>true,attend:()=>communication,appraise:communication?expression:unavailable,
     rankedTrust:{credibility,profile:"town.trust",appraise:communication?trust:unavailable}}});
   function routeExpectation(actor,direction="out"){
    const h=homes.get(actor);if(!h)throw Error("Unknown resident");
    sync(beliefs);
    const subject={topologyVersion,edge:direction==="return"?returnRoad(h):road(h),mode};
    const b=beliefs.inspect({actor,predicate:navigationBeliefPredicate,subject,expectedRevision:world.revision});
    // Unknown approaches have a neutral prior. Retained support shifts it
    // toward either extreme. Never consult the current road condition.
    const support=value=>b.scores.find(x=>x.value===value).support;
    return 5000+Number((support(true)-support(false))/200n);
   }
   const employmentRelationship=daily?.employmentExplanations?installEmploymentRelationship(scheduler,{...employment,runtime,knowledge,exchange,commitments,seed}):null;
   const employmentStaffing=daily?.employmentConsequences?installEmploymentStaffing(scheduler,{...employment,relationship:employmentRelationship,commitments,seed}):null;
   return {concerns,beliefs,discovery,knowledge,routeExpectation,...(employmentStaffing?{employmentStaffing}:{}),...(employmentRelationship?{employmentRelationship}:{}),...(destinationTravel?{previewKnownRoute:destinationTravel.previewKnownRoute}:{}),...(objectivePolicy?{objectivePolicy}:{}),...(siteKnowledge?{siteKnowledge,siteReports}:{}),...(daily?{arrivals,reports,memory,exchange,credibility}:{})};
  }
 };
 return createTown({...options,agencyModel});
}
export {createAgencyTown};
