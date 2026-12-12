// Independent receiver appraisal of understood information. Credibility is
// a committed input, not a guarantee of acceptance or a chosen action.
import {chooseCognitiveOperation,replayCognitiveChoice} from "./cognitive-cycle.mjs";
import {projectCredibilityTrust} from "./source-credibility.mjs";
import {navigationCredibilityDomain} from "./navigation-credibility.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";
const U=1000000n,operation="he.cognition.appraise-navigation-report",ratio=x=>typeof x==="bigint"&&x>=0n&&x<=U,cmp=(a,b)=>a<b?-1:a>b?1:0,eid=x=>Number.isSafeInteger(x)&&x>0;
const event=(w,id)=>w.events(id-1,1)[0],clone=x=>structuredClone(x);
function navigationTrustOperations({world,reports}){
 if(!reports?.boundTo(world))throw Error("Foreign report appraisal authority");
 const profile=reports.configuration();if(!profile.credibilityProfile)throw Error("Report credibility evidence not configured");
 return [{id:operation,version:1,configuration:{reportProfile:profile},execute({actor,input,expectedRevision}){
  const e=reports.appraise({actor,...input,expectedRevision});return {effect:e.id,status:e.evidence.navigationReport.status};
 },verify({world,actor,input,result,before,at}){
  if(result.effect===null)return false;
  const e=event(world,result.effect),r=e?.evidence?.navigationReport;
  if(e?.activityId!=="shared.navigation-report-appraisal.v1"||!e.assessment||r?.profile!==profile.id||r.actor!==actor||r.expression!==input.expression||r.trust!==input.trust||r.selected!==input.selected||r.trustEvidence!==input.trustEvidence||r.status!==result.status||!e.causes.includes(input.trustEvidence)||!e.causes.includes(r.interpretation))return false;
  const c=projectCredibilityTrust(world,{eventId:input.trustEvidence,profile:profile.credibilityProfile,actor,source:r.reporter,domain:navigationCredibilityDomain,at,before:result.effect});
  if(r.trust>c.score)return false;
  if(result.status==="accepted"){projectAcceptedNavigationReport(world,profile,e.id,actor);return true}
  return ["declined","stale","insufficient-confidence"].includes(result.status);
 }}];
}
function chooseNavigationReportTrust({world,reports,exchange,actor,expression,trustEvidence,profile,appraise,trustFractions=[0n,500000n,U],expectedRevision}){
 if(world.revision!==expectedRevision||!reports?.boundTo(world,exchange)||!eid(expression)||!eid(trustEvidence)||!Array.isArray(trustFractions)||!trustFractions.length||trustFractions.length>8||new Set(trustFractions).size!==trustFractions.length||trustFractions.some(x=>!ratio(x))||typeof appraise!=="function")throw Error("Invalid navigation trust choice");
 const operations=navigationTrustOperations({world,reports}),reportProfile=reports.configuration(),view=exchange.read(actor,expression);
 if(view?.information?.status!=="understood"||!view.information.report||!eid(view.interpretation)||reports.inspect(actor,expression)!==null)throw Error("Trust choice requires unappraised understood navigation report");
 const report=view.information.report,reporter=report.reporter,credibility=projectCredibilityTrust(world,{eventId:trustEvidence,profile:reportProfile.credibilityProfile,actor,source:reporter,domain:navigationCredibilityDomain,at:world.time});
 // The configured fractions describe distinct possible discounts of a
 // known source score. No alternative may raise trust above that score.
 const trusts=[...new Set(trustFractions.map(x=>credibility.score*x/U))].sort(cmp),causes=[view.interpretation,trustEvidence].sort(cmp);
 const offers=[{id:"decline",operation,input:{expression,trust:0n,selected:false,trustEvidence},view:{report:clone(report),credibility:{score:credibility.score,samples:credibility.samples},trust:0n,selected:false},causes},...trusts.map(trust=>({id:"trust."+trust,operation,input:{expression,trust,selected:true,trustEvidence},view:{report:clone(report),credibility:{score:credibility.score,samples:credibility.samples},trust,selected:true},causes}))];
 return chooseCognitiveOperation({world,actor,profile,operations,discover:()=>offers,appraise,expectedRevision});
}
function replayNavigationReportTrust(world,eventId,reports){return replayCognitiveChoice(world,eventId,navigationTrustOperations({world,reports}))}
export {chooseNavigationReportTrust,replayNavigationReportTrust,navigationTrustOperations};
