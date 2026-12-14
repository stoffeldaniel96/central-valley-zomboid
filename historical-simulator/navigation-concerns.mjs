// Discover actor-known route cues only from committed memory encoding or
// belief ingestion. The cue retains identity, never the original content.
import {installCognitiveConcerns} from "./cognitive-concerns.mjs";
import {navigationCognitionOperations,navigationTopicOffers} from "./navigation-cognition.mjs";
import {navigationBeliefPredicate} from "./navigation-beliefs.mjs";
import {navigationReportMemory} from "./navigation-memory.mjs";
const memoryActivity="shared.typed-memory.v1",beliefActivity="shared.belief-evidence.v1";
function installNavigationConcerns(scheduler,{id,from,memory,beliefs,appraisalProfile,appraise,syncBudget=2048,maxRevisions=4,recallWindow=4n,...options}){
 const world=scheduler.world,operations=navigationCognitionOperations({world,memory,beliefs}),mp=memory.configuration(),bp=beliefs.configuration();
 if(!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||!Number.isSafeInteger(maxRevisions)||maxRevisions<0||maxRevisions>4||typeof recallWindow!=="bigint"||recallWindow<1n||typeof appraisalProfile!=="string"||!appraisalProfile.length||typeof appraise!=="function")throw Error("Invalid navigation concern model");
 const modelProfile={id:appraisalProfile,version:1,kind:"navigation-concerns",syncBudget,maxRevisions,recallWindow};
 return installCognitiveConcerns(scheduler,{...options,id,from,modelProfile,activities:[memoryActivity,beliefActivity],operations,appraise,
 identify({actor,event}){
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
  const a=memory.sync({budget:syncBudget}),b=beliefs.sync({budget:syncBudget});return a.complete&&b.complete;
 },
 discover({actor,at,revision,concern,previous}){
  return navigationTopicOffers({actor,subject:concern.cue,topic:"route",revision,previous,allowRecallAdmission:previous!==null&&previous.at<at&&at-previous.at<=recallWindow,memory,beliefs,maxRevisions});
 },
 // Only a selected supported evaluation settles the reference concern.
 // Disagreement, absent recall and inaction leave finite retries open.
 settle({operation,result}){return operation==="he.cognition.evaluate-navigation"&&result?.status==="supported"}
 });
}
export {installNavigationConcerns};
