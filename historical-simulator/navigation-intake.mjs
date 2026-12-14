// First event-driven cognitive concern: newly accepted actor-owned route
// assertions. Encoding and direct belief admission compete, neither follows
// automatically from report acceptance. No historical topic lookup.
import {installCognitiveEvents} from "./cognitive-events.mjs";
import {navigationReportMemory} from "./navigation-memory.mjs";
import {reportedNavigationBelief} from "./navigation-beliefs.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const U=1000000n,ratio=x=>typeof x==="bigint"&&x>0n&&x<=U,cmp=(a,b)=>a<b?-1:a>b?1:0,clone=x=>structuredClone(x);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
const appraisalActivity="shared.navigation-report-appraisal.v1",encoding="he.cognition.encode-navigation-report",admission="he.cognition.admit-navigation-report";
function navigationIntakeOperations({world,reports,memory,beliefs=null}){
 if(!reports?.boundTo(world)||!memory?.boundTo(world)||beliefs!==null&&!beliefs.boundTo(world))throw Error("Foreign navigation intake authority");
 const rp=reports.configuration(),mp=memory.configuration(),bp=beliefs?.configuration()??null,b=mp.bindings.find(x=>x.id===navigationReportMemory),source=bp?.sources.find(x=>x.id===reportedNavigationBelief);
 if(!b||!same(b.configuration.reportProfile,rp)||bp!==null&&(!source||!same(source.configuration.reportProfile,rp)))throw Error("Incompatible navigation intake profiles");
 const operations=[{id:encoding,version:1,configuration:{report:rp,memory:mp},execute({actor,input,expectedRevision}){
  const e=memory.encode({actor,binding:navigationReportMemory,sourceEvent:input.report,strength:input.strength,expectedRevision});
  return {effect:e.id,status:"encoded"};
 },verify({actor,input,result}){
  if(result.status!=="encoded"||result.effect===null)return false;
  const row=memory.projectEncoding(actor,result.effect);
  return row.binding===navigationReportMemory&&row.sourceEvent===input.report&&row.strength===input.strength;
 }}];
 if(beliefs!==null)operations.push({id:admission,version:1,configuration:{report:rp,beliefs:bp},execute({actor,input,expectedRevision}){
  const r=beliefs.ingest({actor,binding:reportedNavigationBelief,sourceEvent:input.report,expectedRevision});
  return {effect:r.event?.id??null,status:r.status};
 },verify({world,actor,input,result}){
  const r=projectAcceptedNavigationReport(world,rp,input.report,actor);
  if(r.attribution!=="named")return false;
  if(result.effect===null)return ["duplicate-origin","conflicting-origin","superseded-observation","lineage-limit"].includes(result.status);
  const e=world.events(result.effect-1,1)[0],b=e?.evidence?.beliefEvidence;
  return result.status==="ingested"&&e?.activityId==="shared.belief-evidence.v1"&&e.assessment&&b?.profile===bp.id&&b.actor===actor&&b.kind==="ingest"&&b.binding===reportedNavigationBelief&&b.sourceEvent===input.report;
 }});
 return operations;
}
function installNavigationIntake(scheduler,{id,from,reports,memory,beliefs=null,appraisalProfile,appraise,strengths=[500000n,U],syncBudget=2048,...options}){
 const world=scheduler.world,operations=navigationIntakeOperations({world,reports,memory,beliefs}),rp=reports.configuration();
 if(!Array.isArray(strengths)||!strengths.length||strengths.length>8||new Set(strengths).size!==strengths.length||strengths.some(x=>!ratio(x))||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||typeof appraisalProfile!=="string"||!appraisalProfile.length||typeof appraise!=="function")throw Error("Invalid navigation intake policy");
 const ordered=[...strengths].sort(cmp);
 // Pin the source-specific model data separately from callback identity.
 const configuration={strengths:ordered,syncBudget,appraisalProfile};
 const pinned=operations.map(o=>({...o,configuration:{...o.configuration,intake:configuration}}));
 return installCognitiveEvents(scheduler,{...options,id,from,operations:pinned,triggerProfile:appraisalProfile,activities:[appraisalActivity],appraise,
 prepare(){
  const a=memory.sync({budget:syncBudget}),b=beliefs?.sync({budget:syncBudget});
  return a.complete&&(b===undefined||b.complete);
 },
 discover({actor,event,revision}){
  const e=event.evidence?.navigationReport;
  if(e?.profile!==rp.id||e.status!=="accepted")return [];
  const r=projectAcceptedNavigationReport(world,rp,event.id,actor),preview=memory.previewEncoding({actor,binding:navigationReportMemory,sourceEvent:event.id,expectedRevision:revision});
  const {confidence,...values}=r.values,view={report:{...clone(values),reporter:r.reporter,observer:r.attribution==="named"?r.observer:null,confidence:r.confidence}};
  const offers=preview.status==="available"?ordered.map(strength=>({id:"encode."+strength,operation:encoding,input:{report:event.id,strength},view:{...clone(view),strength},causes:[event.id]})):[];
  if(beliefs!==null&&r.attribution==="named")offers.push({id:"admit",operation:admission,input:{report:event.id},view:clone(view),causes:[event.id]});
  return offers;
 }});
}
export {navigationIntakeOperations,installNavigationIntake};
