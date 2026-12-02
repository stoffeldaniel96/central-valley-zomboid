import {normalizeReportRequirement,assessReport} from "./epistemic-context.mjs";
// Individual role-bound opportunities, not an institution's own cognition.
// This reference adapter only opens a customer acceptance permission;
// external availability and actual stock flow remain independent.
import {normalizeMotivation,compileMotivation} from "./motivation-template.mjs";
import {authoritySnapshot,commitAuthorizedAction} from "./organizational-authority.mjs";
import {acceptanceId,relationId} from "./organizations.mjs";
import {acquisitionSpec} from "./acquisition-template.mjs";
import {allocateOpportunities} from "./opportunity-competition.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid representative opportunity contract")};
const ratio=x=>{if(typeof x!=="number"||!Number.isFinite(x)||x<0||x>1)throw Error("Invalid representative opportunity ratio");return x};
function normalizeRepresentativePolicies(raw,{authority,organizations,temporal,commerce,places}){
 plain(raw,["version","policies"]);if(raw.version!==1||!authority||!Array.isArray(raw.policies)||!raw.policies.length||raw.policies.length>32)throw Error("Invalid representative policies");
 const ids=new Set();
 return {version:1,policies:raw.policies.map(p=>{
  plain(p,["id","organization","role","relationship","effort","weight","motivation","measurements","requiresReport"]);
  const grant=authority.roles.find(r=>r.organization===p.organization&&r.id===p.role),link=organizations.supplies.find(r=>r.id===p.relationship);
  if(!token(p.id)||ids.has(p.id)||!grant?.permissions.includes("supply-acceptance:customer")||link?.customer!==p.organization||link.initiallyAccepted===undefined||grant.facilities.some(id=>places.find(s=>s.id===id)?.purpose!==commerce.destinationPurpose)||typeof p.weight!=="number"||!Number.isFinite(p.weight)||p.weight<=0||p.weight>1000000)throw Error("Invalid representative policy scope");
  ids.add(p.id);const motivation=normalizeMotivation(p.motivation),measurements={};plain(p.measurements,[...new Set(motivation.forces.map(f=>f.metric))]);
  for(const f of motivation.forces){const b=p.measurements[f.metric];if(f.unit!=="ratio"||!(["unaddressedReserveDeficit","effort"].includes(b)||typeof b==="string"&&b.startsWith("temporal:")&&temporal?.fields.some(x=>x.id===b.slice(9))))throw Error("Invalid representative measurement binding");measurements[f.metric]=b}
  const requiresReport=p.requiresReport===undefined?null:normalizeReportRequirement(p.requiresReport,{organizations});
  if(requiresReport?.topic===p.relationship)throw Error("Self-dependent report requirement");
  return {id:p.id,organization:p.organization,role:p.role,relationship:p.relationship,...(requiresReport?{requiresReport}:{}),effort:ratio(p.effort),weight:p.weight,motivation,measurements};
 }).sort((a,b)=>a.id.localeCompare(b.id))};
}
function compileRepresentativePolicies(c){
 return (c.coordination?.representatives?.policies??[]).map(p=>({policy:p,model:compileMotivation(p.motivation)}));
}
function resolveRepresentativeOpportunities(w,c,compiled,{assignmentGroup,regions,ledger,social}){
 if(!compiled.length)return [];
 const q=acquisitionSpec(c),holders=authoritySnapshot(w,c,assignmentGroup),offers=[],capacities=new Map();
 for(const {policy:p,model} of compiled){
  const external=w.condition(c.city,relationId(p.relationship)),acceptance=w.condition(c.city,acceptanceId(p.relationship));
  if(!external.value||acceptance.value)continue;
  const key="accept:"+p.relationship;capacities.set(key,1n);
  for(const role of holders.filter(r=>r.organization===p.organization&&r.role===p.role)){
   const stock=w.resource(role.facility,q.stock).amount,target=q.initial?regions.get(c.city).population*BigInt(q.initial.destinationTargetPerCity):regions.get(role.facility).model.foodTarget;
   const deficit=target>stock&&target>0n?Number((target-stock)*1000000n/target)/1000000:0;
   for(const holder of role.holders.filter(h=>h.available)){
    const id=holder.id,ranges=[{start:id,end:id+1n}],current={},after={};
    let epistemic=null;
    if(p.requiresReport){
     if(!social)throw Error("Missing representative epistemic context");
     const report=social.report(id,p.requiresReport.topic),sourceTime=report?w.events(report.sourceEvent-1,1)[0].at:undefined;
     epistemic=assessReport(p.requiresReport,report,{time:w.time,sourceTime});
     if(!epistemic.eligible)continue;
    }
    for(const [metric,b] of Object.entries(p.measurements)){
     let before,value,evidence;
     if(b==="unaddressedReserveDeficit"){before=deficit;value=0;evidence="local recorded stock deficit with acceptance disabled; projection removes authorization barrier, not shortage";}
     else if(b==="effort"){before=0;value=p.effort;evidence="configured incremental administrative effort";}
     else{before=ledger.measure(b.slice(9),ranges,w.time).value;value=before;evidence="individual temporal measurement; no assumed relief"}
     current[metric]={unit:"ratio",value:before,evidence};after[metric]={unit:"ratio",value,evidence};
    }
    const request={actor:id,organization:p.organization,role:p.role,kind:"supply",id:p.relationship,active:true},projection=model.evaluate({subject:{template:"human",state:holder.state,tags:["scope:delegated-action","role:"+p.role]},current,after});
    const causes=[...new Set([external.lastEvent,acceptance.lastEvent,w.resourceLastEvent(role.facility,q.stock),...(epistemic?[epistemic.report.sourceEvent,epistemic.report.heardEvent]:[])].filter(x=>x!==null))];
    offers.push({id:JSON.stringify([p.id,role.facility,String(id)]),ranges,maximum:1n,weight:p.weight,claims:[{key,perEntity:1n}],project:()=>projection,request,causes,policy:p.id,stock,target,epistemic});
   }
  }
 }
 const plan=allocateOpportunities({candidates:offers,capacities,seed:c.city+":"+w.time}),byId=new Map(offers.map(o=>[o.id,o])),results=[];
 for(const a of plan.allocations){
  const o=byId.get(a.id);
  // No autonomous organization actor or invented private belief. The
  // reference HE resolves a plausible opportunity for this exact holder.
  results.push(commitAuthorizedAction(w,c,o.request,assignmentGroup,{expectedRevision:w.revision,causes:o.causes,decision:{policy:o.policy,...(o.epistemic?{epistemic:o.epistemic}:{}),projection:a.projection,rankedScore:a.score,stock:o.stock,target:o.target,classification:"individual role-bound projected opportunity; approval does not guarantee delivery"}}));
 }
 return results;
}
export {normalizeRepresentativePolicies,compileRepresentativePolicies,resolveRepresentativeOpportunities};
