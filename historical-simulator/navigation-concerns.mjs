// Discover actor-known route cues from encoding, belief ingestion or
// opt-in recognized arrivals. The cue retains identity, never the original content.
import {createNavigationAcquisition,navigationInformationAppraisal} from "./navigation-acquisition.mjs";
import {installCognitiveConcerns} from "./cognitive-concerns.mjs";
import {navigationCognitionOperations,navigationTopicOffers} from "./navigation-cognition.mjs";
import {navigationBeliefPredicate} from "./navigation-beliefs.mjs";
import {navigationReportMemory} from "./navigation-memory.mjs";
import {createDestinationObstructionCue,createExploratoryArrivalCue,createHomeArrivalCue,destinationHomeArrival,destinationExploratoryArrival,destinationTravelBlocked} from "./destination-travel.mjs";
const memoryActivity="shared.typed-memory.v1",beliefActivity="shared.belief-evidence.v1";
function installNavigationConcerns(scheduler,{id,from,memory,beliefs,appraisalProfile,appraise,syncBudget=2048,maxRevisions=4,recallWindow=4n,acquisition=null,informationValuation=null,destinationObstructions=false,destinationExploration=false,exploratoryArrivalInquiry=false,homeArrivals=null,objectivePolicy=null,...options}){
 const valuation=informationValuation===null?null:navigationInformationAppraisal(informationValuation);
 if(valuation){
  if(appraise!==undefined||!acquisition)throw Error("Use one acquisition appraisal");
  appraise=valuation.appraise;
 }
 const world=scheduler.world,operations=navigationCognitionOperations({world,memory,beliefs}),mp=memory.configuration(),bp=beliefs.configuration();
 if(!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||!Number.isSafeInteger(maxRevisions)||maxRevisions<0||maxRevisions>4||typeof recallWindow!=="bigint"||recallWindow<1n||typeof appraisalProfile!=="string"||!appraisalProfile.length||typeof appraise!=="function")throw Error("Invalid navigation concern model");
 const modelProfile={id:appraisalProfile,version:1,kind:"navigation-concerns",...(valuation?{valuation:valuation.configuration}:{}),syncBudget,maxRevisions,recallWindow};
 const arrivals=acquisition?.arrivals;
 if(typeof destinationObstructions!=="boolean"||destinationObstructions&&!acquisition||typeof destinationExploration!=="boolean"||destinationExploration&&!destinationObstructions||typeof exploratoryArrivalInquiry!=="boolean"||exploratoryArrivalInquiry&&!destinationExploration)throw Error("Invalid destination obstruction concern policy");
 const obstructionCue=destinationObstructions?createDestinationObstructionCue({world,navigation:acquisition.discovery}):null;
 if(obstructionCue)modelProfile.destinationObstructions=true;
 if(destinationExploration)modelProfile.destinationExploration=true;
 const waypointCue=exploratoryArrivalInquiry?createExploratoryArrivalCue({world,navigation:acquisition.discovery}):null;
 if(waypointCue)modelProfile.exploratoryArrivalInquiry=true;
 if(homeArrivals&&!acquisition)throw Error("Home arrival inquiry requires acquisition");
 const homeCue=homeArrivals?createHomeArrivalCue({world,navigation:acquisition.discovery,homeArrivals}):null;
 if(homeCue)modelProfile.homeArrivals=structuredClone(homeArrivals);
 if(objectivePolicy!==null&&(!destinationObstructions||!objectivePolicy.boundTo(world)))throw Error("Invalid destination objective concern binding");
 if(objectivePolicy){modelProfile.objectivePolicy=objectivePolicy.configuration();operations.push(...objectivePolicy.operations);}
 if(arrivals)modelProfile.arrivals=arrivals.profile;
 const sources=acquisition===null?null:createNavigationAcquisition(scheduler,{id,memory,beliefs,commitments:options.commitments,
  channels:options.channels??["attention"],recallWindow,syncBudget,acquisition:{...acquisition,...(destinationExploration?{destinationExploration:true}:{}),...(homeArrivals?{homeArrivals}:{})}});
 if(sources)operations.push(...sources.operations);
 const controller=installCognitiveConcerns(scheduler,{...options,id,from,modelProfile,activities:[memoryActivity,beliefActivity,...(obstructionCue?[destinationTravelBlocked]:[]),...(waypointCue?[destinationExploratoryArrival]:[]),...(homeCue?[destinationHomeArrival]:[]),...(objectivePolicy?.configuration().readoption?["reference.navigation-discovery.v1"]:[]),...(arrivals?[arrivals.profile.activity,...(arrivals.profile.blockedActivity?[arrivals.profile.blockedActivity]:[]),...(arrivals.profile.cargoBlockedActivity?[arrivals.profile.cargoBlockedActivity]:[])]:[])],operations,appraise,
 identify({actor,event}){
  if(event.activityId==="reference.navigation-discovery.v1")return objectivePolicy?.identifyReadoption(actor,event)??null;
  if(homeCue&&event.activityId===destinationHomeArrival)return homeCue(actor,event);
  if(waypointCue&&event.activityId===destinationExploratoryArrival)return waypointCue(actor,event);
  if(obstructionCue&&event.activityId===destinationTravelBlocked)return obstructionCue(actor,event);
  if(arrivals&&(event.activityId===arrivals.profile.activity||event.activityId===arrivals.profile.blockedActivity||event.activityId===arrivals.profile.cargoBlockedActivity))return arrivals.identify(actor,event);
  if(event.activityId===memoryActivity){
   const r=event.evidence?.typedMemory;
   if(r?.profile!==mp.id||r.kind!=="encode"||r.binding!==navigationReportMemory)return null;
   const {topologyVersion,edge,mode}=memory.projectEncoding(actor,event.id).content;
   return {topologyVersion,edge,mode};
  }
  const r=event.evidence?.beliefEvidence;
  if(r?.profile!==bp.id||r.kind!=="ingest"||r.claim?.predicate!==navigationBeliefPredicate)return null;
  return beliefs.projectIngestion(actor,event.id).subject;
 },
 prepare(){
  const a=memory.sync({budget:syncBudget}),b=beliefs.sync({budget:syncBudget});return a.complete&&b.complete&&(!sources||sources.prepare());
 },
 discover({actor,at,revision,concern,previous}){
  if(homeCue&&world.events(concern.source-1,1)[0].activityId===destinationHomeArrival){
   const [base]=navigationTopicOffers({actor,subject:concern.cue,topic:"route",revision,previous:null,allowRecallAdmission:false,memory,beliefs,maxRevisions});
   return sources.explore({actor,revision,concern},base.view,2);
  }
  if(concern.cue.objectiveReadoption){
   const {objectiveReadoption,...subject}=concern.cue;
   const [base]=navigationTopicOffers({actor,subject,topic:"route",revision,previous:null,allowRecallAdmission:false,memory,beliefs,maxRevisions});
   return objectivePolicy.readoptOffers({actor,concern},base.view);
  }
  if(objectivePolicy?.suppressed(actor,concern))return [];
  const offers=navigationTopicOffers({actor,subject:concern.cue,topic:"route",revision,previous,allowRecallAdmission:previous!==null&&previous.at<at&&at-previous.at<=recallWindow,memory,beliefs,maxRevisions});
  if(sources)offers.push(...sources.discover({actor,at,revision,concern,previous},offers[0].view));
  if(destinationExploration&&sources)offers.push(...sources.explore({actor,revision,concern},offers[0].view,16-offers.length));
  if(objectivePolicy)offers.push(...objectivePolicy.offers({actor,concern},offers[0].view).slice(0,16-offers.length));
  return offers;
 },
 // Only a selected supported evaluation settles the reference concern.
 // Disagreement, absent recall and inaction leave finite retries open.
 settle(choice){
  sources?.start(choice);
  return choice.operation==="he.cognition.readopt-destination"&&choice.result?.status==="readopted"||choice.operation==="he.cognition.abandon-destination"&&choice.result?.status==="abandoned"||choice.operation==="he.cognition.evaluate-navigation"&&choice.result?.status==="supported";
 }
 });
 return sources?Object.freeze({...controller,pendingInquiries:sources.install(controller.replay)}):controller;
}
export {installNavigationConcerns};
