// Direct single-market approaches. A forecast includes both legs and
// any credited shift. Actual expenditure follows committed events only.
import {installEffortRecovery} from "./effort-activation.mjs";
import {defaultSituatedReportPolicy} from "./situated-reports.mjs";
import {pressureWeight,applyObservedFoodPressure} from "./observed-need.mjs";
function townDailyLife({leg=1n,shift=2n,restDuration=2n,restRecovery=5n,restEvery=4n,weight=0.4,initial=null,immediateInterruptions=true,strandedReturns=true,cargoReturns=strandedReturns,awayRecovery=strandedReturns,awayRestDuration=3n,awayRestRecovery=2n,restRecognition=true,siteDiscovery=false,reportPlanning=false,destinationTravel=false,destinationDetours=false,destinationInquiry=false,destinationExploration=false,exploratoryWalkWeight=0,exploratoryArrivalInquiry=false,exploratoryHopLimit=1,destinationLongDetour=false,backtrackWeight=0,destinationBacktrackFixture=false,objectiveReview=false,objectiveDeferTicks=4n,alternativeRestSite=false,alternativeRestRecovery=6n,objectiveReadoption=false,actorEnergyWeights=[],persistentFoodPressure=false,homeDestination=false,homeArrivalInquiry=false,localWork=false,localPurchase=false,flexibleShopping=false,shoppingWindowTicks=4n,localDelivery=false,purchaseDestinations=false,workDestinations=false,workReturnForecast=false,portablePurchases=false,cargoDestinations=false,provisioningContinuation=false,workEarningsUse=false,remoteEarningsUse=false,workReadiness=false,paymentCollection=false,homeWeight=2,employmentDuties=false,obligationAnticipation=false,routeAwareObligations=false,obligationWeight=1,employmentAttendance=false,employmentExplanations=false,employmentConsequences=false,laborMarket=false,jobSearchDestinations=false,jobSearchWeight=3},capacity){
 const positive=x=>typeof x==="bigint"&&x>0n;
 if(![leg,shift,restDuration,restRecovery,restEvery,capacity,awayRestDuration,awayRestRecovery].every(positive)||restDuration>999999n||awayRestDuration>999999n||typeof awayRecovery!=="boolean"||typeof restRecognition!=="boolean"||typeof siteDiscovery!=="boolean"||typeof reportPlanning!=="boolean"||typeof destinationTravel!=="boolean"||typeof destinationDetours!=="boolean"||typeof destinationInquiry!=="boolean"||typeof destinationExploration!=="boolean"||typeof exploratoryArrivalInquiry!=="boolean"||!Number.isSafeInteger(exploratoryHopLimit)||exploratoryHopLimit<1||exploratoryHopLimit>16||exploratoryHopLimit>1&&!exploratoryArrivalInquiry||typeof destinationLongDetour!=="boolean"||destinationLongDetour&&!destinationDetours||!Number.isFinite(backtrackWeight)||backtrackWeight<0||backtrackWeight>0&&!exploratoryArrivalInquiry||typeof objectiveReview!=="boolean"||objectiveReview&&!destinationInquiry||typeof objectiveReadoption!=="boolean"||objectiveReadoption&&!objectiveReview||!positive(objectiveDeferTicks)||objectiveDeferTicks>8n||typeof alternativeRestSite!=="boolean"||alternativeRestSite&&(!destinationDetours||!destinationTravel)||!positive(alternativeRestRecovery)||typeof destinationBacktrackFixture!=="boolean"||destinationBacktrackFixture&&(!destinationDetours||destinationLongDetour)||exploratoryArrivalInquiry&&!(exploratoryWalkWeight>0)||!Number.isFinite(exploratoryWalkWeight)||exploratoryWalkWeight<0||exploratoryWalkWeight>0&&!destinationExploration||destinationExploration&&!destinationInquiry||destinationInquiry&&!destinationDetours||destinationDetours&&!destinationTravel||destinationTravel&&!siteDiscovery||reportPlanning&&!siteDiscovery||siteDiscovery&&(!awayRecovery||!restRecognition)||
    typeof cargoReturns!=="boolean"||cargoReturns&&!strandedReturns||typeof strandedReturns!=="boolean"||typeof immediateInterruptions!=="boolean"||!Number.isFinite(weight)||weight<=0||initial!==null&&(typeof initial!=="bigint"||initial<0n||initial>capacity))throw Error("Invalid town daily effort policy");
 if(typeof workDestinations!=="boolean"||workDestinations&&(!localWork||!destinationDetours))throw Error("Invalid work destination policy");
 if(typeof workReturnForecast!=="boolean"||workReturnForecast&&(!workDestinations||!homeDestination))throw Error("Invalid work return forecast policy");
 if(typeof purchaseDestinations!=="boolean"||purchaseDestinations&&(!localPurchase||!destinationDetours))throw Error("Invalid purchase destination policy");
 if(typeof localDelivery!=="boolean"||localDelivery&&(!localPurchase||!cargoReturns))throw Error("Invalid local delivery policy");
 if(typeof cargoDestinations!=="boolean"||cargoDestinations&&(!portablePurchases||!destinationDetours))throw Error("Invalid cargo destination policy");
 if(typeof workReadiness!=="boolean"||workReadiness&&(!remoteEarningsUse||!routeAwareObligations))throw Error("Invalid workplace readiness policy");
 if(typeof paymentCollection!=="boolean"||paymentCollection&&(!workReadiness||!strandedReturns))throw Error("Invalid compensation collection policy");
 if(typeof remoteEarningsUse!=="boolean"||remoteEarningsUse&&(!workEarningsUse||!workReturnForecast))throw Error("Invalid remote prospective earnings policy");
 if(typeof workEarningsUse!=="boolean"||workEarningsUse&&(!provisioningContinuation||!localWork||!workDestinations))throw Error("Invalid prospective earnings policy");
 if(typeof provisioningContinuation!=="boolean"||provisioningContinuation&&(!cargoDestinations||!purchaseDestinations||!homeDestination))throw Error("Invalid provisioning continuation policy");
 if(typeof portablePurchases!=="boolean"||portablePurchases&&(!localPurchase||localDelivery))throw Error("Invalid portable purchase policy");
 if(typeof localPurchase!=="boolean")throw Error("Invalid local purchase policy");
 if(typeof flexibleShopping!=="boolean"||flexibleShopping&&!localPurchase||!positive(shoppingWindowTicks)||shoppingWindowTicks>6n)throw Error("Invalid flexible shopping policy");
 if(typeof localWork!=="boolean")throw Error("Invalid local work policy");
 if(typeof employmentDuties!=="boolean"||employmentDuties&&!localWork)throw Error("Invalid employment duty policy");
 if(typeof obligationAnticipation!=="boolean"||obligationAnticipation&&!employmentDuties||!Number.isFinite(obligationWeight)||obligationWeight<=0)throw Error("Invalid obligation anticipation policy");
 if(typeof routeAwareObligations!=="boolean"||routeAwareObligations&&(!obligationAnticipation||!workDestinations))throw Error("Invalid route-aware obligation policy");
 if(typeof employmentAttendance!=="boolean"||employmentAttendance&&!employmentDuties)throw Error("Invalid employment attendance policy");
 if(typeof employmentExplanations!=="boolean"||employmentExplanations&&!employmentAttendance)throw Error("Invalid employment explanation policy");
 if(typeof employmentConsequences!=="boolean"||employmentConsequences&&!employmentExplanations)throw Error("Invalid employment consequence policy");
 if(typeof laborMarket!=="boolean"||laborMarket&&!employmentConsequences)throw Error("Invalid labor market policy");
 if(typeof jobSearchDestinations!=="boolean"||jobSearchDestinations&&(!laborMarket||!workDestinations||!destinationDetours)||!Number.isFinite(jobSearchWeight)||jobSearchWeight<=0)throw Error("Invalid job search destination policy");
 if(typeof homeArrivalInquiry!=="boolean"||homeArrivalInquiry&&!homeDestination)throw Error("Invalid home arrival inquiry policy");
 if(!Number.isFinite(homeWeight)||homeWeight<=0)throw Error("Invalid home preference weight");
 if(typeof homeDestination!=="boolean"||homeDestination&&(!destinationDetours||!strandedReturns))throw Error("Invalid home destination policy");
 if(typeof persistentFoodPressure!=="boolean")throw Error("Invalid persistent food pressure");
 if(!Array.isArray(actorEnergyWeights)||actorEnergyWeights.length>4096||actorEnergyWeights.some(x=>typeof x?.actor!=="bigint"||x.actor<0n||!Number.isFinite(x.weight)||x.weight<=0)||new Set(actorEnergyWeights.map(x=>x.actor)).size!==actorEnergyWeights.length)throw Error("Invalid individual energy valuations");
 const personal=structuredClone(actorEnergyWeights).sort((a,b)=>a.actor<b.actor?-1:a.actor>b.actor?1:0);
 const roundTrip=2n*leg;
 return {
  immediateInterruptions,strandedReturns,cargoReturns,awayRecovery,restRecognition,siteDiscovery,reportPlanning,destinationTravel,destinationDetours,destinationInquiry,destinationExploration,exploratoryWalkWeight,exploratoryArrivalInquiry,exploratoryHopLimit,destinationLongDetour,backtrackWeight,destinationBacktrackFixture,objectiveReview,objectiveDeferTicks,alternativeRestSite,alternativeRestRecovery,objectiveReadoption,persistentFoodPressure,homeDestination,homeArrivalInquiry,localWork,localPurchase,flexibleShopping,shoppingWindowTicks,localDelivery,purchaseDestinations,workDestinations,workReturnForecast,portablePurchases,cargoDestinations,provisioningContinuation,workEarningsUse,remoteEarningsUse,workReadiness,paymentCollection,employmentDuties,obligationAnticipation,routeAwareObligations,obligationWeight,employmentAttendance,employmentExplanations,employmentConsequences,laborMarket,jobSearchDestinations,jobSearchWeight,
  profile(actor,home,area){
   const homeRecovery=restRecovery>capacity?capacity:restRecovery;
   const publicRest=(region,recovery)=>({region,duration:awayRestDuration,recovery:recovery>capacity?capacity:recovery,condition:"public-rest-open",...(siteDiscovery?{discovery:{profile:"town.rest-sites",site:"public-rest."+region,...(reportPlanning?{report:defaultSituatedReportPolicy()}:{})}}:{})});
   return {actor,initial:initial??capacity,capacity,restDuration,restRecovery:homeRecovery,scheduled:{leg,shift},...(awayRecovery?{restSites:[{region:home,duration:restDuration,recovery:homeRecovery,condition:null},publicRest(area,awayRestRecovery),...(alternativeRestSite?[publicRest("journey-alternate",alternativeRestRecovery)]:[])]}:{})};
  },
  motivation(base){
   const m=structuredClone(base);
   if(workReturnForecast)m.id+="-work-return";
   if(provisioningContinuation)m.id+="-provisioning-continuation";
   if(workEarningsUse)m.id+="-earnings-use";
   if(remoteEarningsUse)m.id+="-remote-earnings";
   if(workReadiness)m.id+="-work-readiness";
   if(paymentCollection)m.id+="-collect";
   if(routeAwareObligations)m.id+="-route-slack";
   if(obligationAnticipation){
    m.id+="-obligation";m.forces.push({id:"keep-duty",metric:"dutyOpportunity",channel:"obligation",unit:"ratio",lower:1,scale:1});
    m.activation.push({force:"keep-duty",above:0});m.tradeoff.channelWeights.obligation=obligationWeight;
   }
   m.forces.push({id:"recover",metric:"energy",channel:"energy",unit:"ratio",lower:1,scale:1});
   m.activation.push({force:"recover",above:0});
   m.tradeoff.channelWeights.energy=weight;
   if(localPurchase){m.forces.push({id:"owned-supplies",metric:"ownedSupplies",channel:"supply-preparedness",unit:"ratio",lower:1,scale:1});m.activation.push({force:"owned-supplies",above:0});m.tradeoff.channelWeights["supply-preparedness"]=2;}
   if(persistentFoodPressure){m.forces.push({id:"persistent-food-preparedness",metric:"foodPreparedness",channel:"food-preparedness",unit:"ratio",lower:1,scale:1});m.activation.push({force:"persistent-food-preparedness",above:0});m.tradeoff.channelWeights["food-preparedness"]=pressureWeight;}
   if(exploratoryWalkWeight>0){m.forces.push({id:"explore-access",metric:"explorationAccess",channel:"exploration-access",unit:"ratio",lower:1,scale:1});m.activation.push({force:"explore-access",above:0});m.tradeoff.channelWeights["exploration-access"]=exploratoryWalkWeight;}
   if(backtrackWeight>0){m.forces.push({id:"retreat-access",metric:"backtrackAccess",channel:"backtrack-access",unit:"ratio",lower:1,scale:1});m.activation.push({force:"retreat-access",above:0});m.tradeoff.channelWeights["backtrack-access"]=backtrackWeight;}
   if(jobSearchDestinations){m.forces.push({id:"employment-search",metric:"jobSearchProgress",channel:"employment-search",unit:"ratio",lower:1,scale:1});m.activation.push({force:"employment-search",above:0});m.tradeoff.channelWeights["employment-search"]=jobSearchWeight;}
   if(strandedReturns){m.forces.push({id:"return-home",metric:"atHome",channel:"home",unit:"ratio",lower:1,scale:1});m.activation.push({force:"return-home",above:0});m.tradeoff.channelWeights.home=homeWeight;}
   return m;
  },
  actorMotivations(base,layout){
   const actors=new Set(layout.homes.map(h=>h.actor));
   return personal.map(({actor,weight})=>{
    if(!actors.has(actor))throw Error("Unknown daily motivation actor");
    const m=this.motivation(base);m.tradeoff.channelWeights.energy=weight;
    return {actor,motivation:m};
   });
  },
  observedNeed(graph,need,target){if(persistentFoodPressure)applyObservedFoodPressure(graph,need,target);},
  price(graph,alternatives,balance){
   graph.initial.effort=balance.available;
   graph.metrics.energy={quantity:"effort",unit:"ratio",scale:balance.capacity};
   if(exploratoryWalkWeight>0){graph.initial.explorationAccess=0n;graph.metrics.explorationAccess={quantity:"explorationAccess",unit:"ratio",scale:1n};}
   if(backtrackWeight>0){graph.initial.backtrackAccess=0n;graph.metrics.backtrackAccess={quantity:"backtrackAccess",unit:"ratio",scale:1n};}
   const kinds=new Map(alternatives.map(x=>[graph.roots[x.owner],x.context.kind]));
   const localPurchases=new Set(alternatives.filter(x=>x.context.localPurchase===true).flatMap(x=>{const id=graph.roots[x.owner];return x.context.completionQuantity?[id,...[0,1,2].map(i=>id+"-completion-"+i)]:[id]}));
   const earningsActions=new Set(alternatives.filter(x=>x.context.earningsUse).flatMap(x=>[0,1,2,3].map(i=>graph.roots[x.owner]+"-earnings-"+i)));
   const localShifts=new Set(alternatives.filter(x=>x.context.localWork===true).map(x=>graph.roots[x.owner]));
   const portableActions=new Set(alternatives.filter(x=>x.context.kind==="portablePurchase").flatMap(x=>[graph.roots[x.owner]+"-travel",graph.roots[x.owner]+"-deposit"]));
   const destinationActions=new Set(alternatives.filter(x=>x.context.kind==="destination").flatMap(x=>[graph.roots[x.owner],graph.roots[x.owner]+"-activity",graph.roots[x.owner]+"-remaining",...[0,1,2].map(i=>graph.roots[x.owner]+"-followup-"+i),...[0,1,2,3].map(i=>graph.roots[x.owner]+"-earnings-"+i)]));
   for(const action of graph.actions){
    const kind=kinds.get(action.id);
    // The hypothetical purchase following pay also needs a round trip.
    if(kind==="workReadiness"||kind==="compensationCollection"||action.id.includes("-ready-")||action.id.includes("-collect-")||earningsActions.has(action.id)||localPurchases.has(action.id)||destinationActions.has(action.id)||kind==="rest"||kind==="portablePurchase"||portableActions.has(action.id)||!kind&&!action.delta.food)continue;
    const cost=localShifts.has(action.id)?shift:kind==="return"?leg:roundTrip+(kind==="employment"?shift:0n);
    action.minimum.effort=cost;action.delta.effort=-cost;
   }
  },
  install({scheduler,ledger,commitments,competition,layout,seed,recognition=null,discovery=null,reports=null}){
   installEffortRecovery(scheduler,{ledger,commitments,competition,homes:layout.homes.map(h=>({actor:h.actor,region:h.home})),
    priority:11,first:1n,every:restEvery,seed,immediateInterruptions,recognition,discovery,reports});
  }
 };
}
export {townDailyLife};
