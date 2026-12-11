// Reference comparison: agreement of a named received route assertion with
// the recipient's independent same-tick survey. It measures reliability of
// the immediate reporter, not the moral intent of any participant.
import {SourceCredibility,installSourceCredibility} from "./source-credibility.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";
const binding="he.credibility.navigation-comparison",domain="he.credibility.navigation-availability";
function navigationCredibilityBinding({reports,discovery}){
 const reportProfile=reports.configuration(),topologyVersion=discovery.topologyVersion();
 if(reportProfile.topologyVersion!==topologyVersion)throw Error("Incompatible credibility topology");
 return {id:binding,version:1,domain,configuration:{reportProfile,topologyVersion,comparison:"same-observation-tick"},compare(world,{actor,report,check}){
  if(!reports.boundTo(world)||!discovery.boundTo(world))throw Error("Foreign credibility authority");
  const r=projectAcceptedNavigationReport(world,reportProfile,report.id,actor),d=check.evidence?.discovery;
  if(check.activityId!=="reference.navigation-discovery.v1"||check.assessment||d?.version!==1||d.topologyVersion!==topologyVersion||typeof d.available!=="boolean")throw Error("Credibility check requires firsthand navigation survey");
  if(r.attribution!=="named"||r.observer===actor||r.reporter===actor||r.origin===check.id||d.edge!==r.values.edge||d.mode!==r.values.mode||d.node!==r.values.node||check.at!==r.values.observedAt)return null;
  return {source:r.reporter,origin:r.origin,agrees:r.values.available===d.available};
 }};
}
function createNavigationCredibility({world,reports,discovery,...policy}){
 if(!reports.boundTo(world)||!discovery.boundTo(world))throw Error("Foreign credibility authority");
 return new SourceCredibility({...policy,world,bindings:[navigationCredibilityBinding({reports,discovery})]});
}
function installNavigationCredibility(scheduler,{reports,discovery,...policy}){
 if(!reports.boundTo(scheduler.world)||!discovery.boundTo(scheduler.world))throw Error("Foreign credibility authority");
 return installSourceCredibility(scheduler,{...policy,bindings:[navigationCredibilityBinding({reports,discovery})]});
}
export {binding as navigationCredibilityComparison,domain as navigationCredibilityDomain,navigationCredibilityBinding,createNavigationCredibility,installNavigationCredibility};
