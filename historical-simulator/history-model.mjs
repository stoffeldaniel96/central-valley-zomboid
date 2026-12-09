import { normalizeElaborations, planBatches } from "./history-batches.mjs";
const clone=(v,depth=0)=>{
  if(depth>128)throw Error("Historical data nesting limit");
  if(v===undefined||v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="bigint"||typeof v==="number"&&Number.isFinite(v))return v;
  if(Array.isArray(v))return v.map(x=>clone(x,depth+1));
  if(!v||typeof v!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error("Invalid historical data");
  return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,clone(x,depth+1)]));
};
const nonempty=(v,label)=>{if(typeof v!=="string"||!v.trim())throw Error("Invalid "+label);return v};
const kinds=new Set(["transition","transfer","activity","interaction","resource-flow","condition","detail","residue-change","group-change"]);
const mechanisms=new Set(["activity","opportunity","interaction","resource-flow","lifecycle","condition","detail","residue","group","external"]);
const facets=new Set(["occurrence","participant","resource","effect","batch-plan"]);

// This is a projection of committed history, not another simulation or a
// source of world truth. Never infer facts from a caller's reason string.
function projectOccurrence(e){
  if(!kinds.has(e.kind))throw Error("Unsupported committed event kind: "+e.kind);
  const roles=[],effects=[],anchors=[];
  const anchor=(region,relation)=>{
    nonempty(region,"historical region");
    if(!anchors.some(a=>a.region===region&&a.relation===relation))anchors.push({region,relation});
  };
  const role=(key,region,ranges)=>{
    if(!Array.isArray(ranges)||!ranges.length)throw Error("Missing historical role ranges");
    for(const r of ranges)if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start)throw Error("Invalid historical range");
    roles.push({key,region,ranges:[...ranges].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)});
    anchor(region,"participant");
  };
  let mechanism={kind:"external",id:null};
  if(e.activityId)mechanism={kind:"activity",id:e.activityId};
  else if(e.opportunity)mechanism={kind:"opportunity",id:e.opportunity.id};
  else if(e.lifecycle)mechanism={kind:"lifecycle",id:e.lifecycle.requirement};
  else if(e.kind==="transfer"&&e.movementId)mechanism={kind:"external",id:e.movementId};
  else if(e.kind==="interaction")mechanism={kind:"interaction",id:e.interactionId};
  else if(e.kind==="resource-flow")mechanism={kind:"resource-flow",id:e.flowId};
  else if(e.kind==="condition")mechanism={kind:"condition",id:e.condition};
  else if(e.kind==="detail")mechanism={kind:"detail",id:e.profile};
  else if(e.kind==="group-change")mechanism={kind:"group",id:e.groupKind};
  else if(e.kind==="residue-change")mechanism={kind:"residue",id:e.action};
  if(e.region)anchor(e.region,"scope");
  switch(e.kind){
    case "transition":
      for(const [i,p] of e.effects.entries()){
        role("affected:"+i,p.region,p.ranges);
        effects.push({kind:"state",region:p.region,role:"affected:"+i,from:e.from,to:e.to,ranges:p.ranges});
        anchor(p.region,"effect");
      }
      break;
    case "transfer":
      role("moved",e.from,e.ranges);anchor(e.from,"source");anchor(e.to,"destination");
      effects.push({kind:"transfer",from:e.from,to:e.to,role:"moved",ranges:e.ranges});
      break;
    case "activity":
      role(e.assessment?"assessed":"actor",e.region,e.ranges);
      if(e.opportunity?.restoration)effects.push({kind:"reserve",region:e.region,role:"actor",...e.opportunity.restoration});
      break;
    case "interaction":
      for(const p of e.participants)role("participant:"+p.id,e.region,p.ranges);
      for(const p of e.effects)effects.push({kind:"state",region:e.region,role:"participant:"+p.role,from:p.from,to:p.to,ranges:p.ranges});
      if(e.created.length){
        role("created",e.region,e.created);
        effects.push({kind:"creation",region:e.region,role:"created",ranges:e.created});
      }
      break;
    case "resource-flow":
      if(e.participants)role("workers",e.participants.region,e.participants.ranges);
      for(const [i,p] of (e.supportingWorkers??[]).entries())role("support:"+i,p.region,p.ranges);
      for(const [i,p] of (e.effects??[]).entries()){
        const key="subject:"+i;role(key,p.region,p.ranges);
        if(p.from!==p.to)effects.push({kind:"state",region:p.region,role:key,from:p.from,to:p.to,ranges:p.ranges});
        if(p.destination!==p.region){anchor(p.region,"source");anchor(p.destination,"destination");effects.push({kind:"transfer",from:p.region,to:p.destination,role:key,ranges:p.ranges})}
      }
      break;
    case "condition":
      effects.push({kind:"condition",region:e.region,id:e.condition,before:e.before,after:e.after});
      break;
    case "residue-change":
      if(e.fromRegion!==null)anchor(e.fromRegion,"source");
      if(e.toRegion!==null)anchor(e.toRegion,"destination");
      effects.push({kind:"residue",region:e.toRegion??e.fromRegion,recordId:e.recordId,sourceEvent:e.sourceEvent,action:e.action,before:e.before,after:e.after});
      break;
    case "group-change":
      role("member",e.region,e.ranges);
      if(e.instructor)role("instructor",e.region,e.instructor.ranges);
      effects.push({kind:"membership",region:e.region,role:"member",family:e.groupKind,from:e.fromGroup,to:e.toGroup,ranges:e.ranges,...(e.foundedGroup?{foundation:true}:{})});
      break;
    case "detail":
      role("subject",e.region,e.ranges);
      effects.push({kind:"detail",region:e.region,role:"subject",profile:e.profile,before:e.before,after:e.after});
      break;
  }
  if((e.activityId??e.interactionId)==="household.membership.v1"&&e.evidence?.version===1){
    const p=e.evidence;effects.push({kind:"membership",region:e.region,role:e.kind==="interaction"?"participant:member":"actor",family:"household",from:p.from,to:p.to,...(p.action==="found"?{foundation:true}:{}),ranges:[{start:p.actor,end:p.actor+1n}]});
  }
  if((e.activityId??e.interactionId)==="economy.custody.v1"&&e.evidence?.version===1){const p=e.evidence.plan;effects.push({kind:"custody",region:e.region,asset:p.request.asset,from:p.from,to:p.to,amount:p.amount,titleOwner:p.titleOwner});}
  if(e.interactionId==="economy.recurring-agreement.v1"&&e.evidence?.version===1)effects.push({kind:"recurring-agreement",...e.evidence.agreement});
  if(e.activityId==="economy.recurring-due.v1"&&e.evidence?.version===1)effects.push({kind:"payment-obligation",action:"issue",...e.evidence.obligation});
  if(e.interactionId==="economy.service-agreement.v1"&&e.evidence?.version===1)effects.push({kind:"service-agreement",...e.evidence.contract});
  if(e.activityId==="economy.service-earned.v1"&&e.evidence?.version===1)effects.push({kind:"payment-obligation",action:"issue",...e.evidence.obligation});
  if(e.activityId==="economy.claim-collection.v1"&&e.evidence?.version===1){effects.push({kind:"account-posting",region:e.region,...e.evidence.posting});effects.push({kind:"pool-debit",...e.evidence.debit});}
  if(e.activityId==="economy.claim-distribution.v1"&&e.evidence?.version===1){effects.push({kind:"account-posting",region:e.region,...e.evidence.posting});effects.push({kind:"pool-credit",...e.evidence.credit});}
  if(["economy.production-start.v1","economy.production-finish.v1","economy.physical-consumption.v1","economy.exchange.v1","economy.settlement.v1","economy.clearing.v1","economy.repayment.v1","economy.merchant-checkout.v1","economy.procurement.v1","economy.credit-procurement.v1"].includes(e.activityId??e.interactionId)&&e.evidence?.version===1){
    for(const p of e.evidence.postings)effects.push({kind:"account-posting",region:e.region,...p});
    if(e.interactionId==="economy.repayment.v1"&&e.evidence.change.applied)effects.push({kind:"payment-obligation",action:"repayment",...e.evidence.change});
    if(e.evidence.obligation)effects.push({kind:"payment-obligation",action:"issue",...e.evidence.obligation});
    if(e.activityId==="economy.clearing.v1")effects.push({kind:"payment-obligation",action:e.evidence.plan.outcome,id:e.evidence.request.id});
  }
  if(e.interactionId==="economy.obligation-extension.v1"&&e.evidence?.version===1)effects.push({kind:"payment-obligation",action:"extension",...e.evidence.change});
  const resources=e.opportunity?.resources??e.resources??[];
  for(const s of resources){
    anchor(s.region,"stock");
    effects.push({kind:"resource",...s});
  }
  const causes=[...new Set([...(e.causes??[]),...(e.opportunity?.causes??[])])].sort((a,b)=>a-b);
  if(causes.some(c=>!Number.isSafeInteger(c)||c<1||c>=e.id))throw Error("Invalid occurrence cause");
  return clone({eventId:e.id,at:e.at,kind:e.kind,mechanism,reason:e.reason,causes,anchors,roles,effects,
    requirements:e.requirements??[],evidence:e.opportunity?.evidence??e.evidence??null,
    ...(e.assessment?{assessment:true}:{}),lifecycle:e.lifecycle??null,flowKind:e.flowKind??null,boundary:e.boundary??null,...(e.kind==="interaction"?{batches:e.batches,...(e.observation?{observation:true}:{})}:{})});
}

// Declarative historical hooks choose which committed facts can be discovered.
// Names describe record categories, never an assertion that an item exists.
// Hook definitions belong to the versioned scenario provider, not save data.
function historicalHooks(definitions=[]){
  if(!Array.isArray(definitions))throw Error("Invalid historical hooks");
  const seen=new Set();
  return definitions.map(h=>{
    if(!h||typeof h!=="object")throw Error("Invalid historical hook");
    const id=nonempty(h.id,"hook id"),kind=nonempty(h.kind,"residue kind");
    if(seen.has(id)||!facets.has(h.facet))throw Error("Invalid or duplicate historical hook");
    seen.add(id);
    const match=h.match??{};
    if(!match||typeof match!=="object"||Array.isArray(match)||Object.keys(match).some(k=>!["kind","mechanism","rule","role","effect","relation"].includes(k)))throw Error("Invalid historical hook selector");
    if(match.kind!==undefined&&!kinds.has(match.kind)||match.mechanism!==undefined&&!mechanisms.has(match.mechanism))throw Error("Unknown historical selector");
    for(const k of ["rule","role","effect","relation"])if(match[k]!==undefined)nonempty(match[k],k);
    if(match.role!==undefined&&h.facet!=="participant"||match.effect!==undefined&&h.facet!=="effect"||match.relation!==undefined&&h.facet!=="occurrence")throw Error("Selector does not apply to facet");
    return clone({id,kind,facet:h.facet,match,...(h.site===undefined?{}:{site:nonempty(h.site,"historical site")})});
  });
}

// Sites are authored recording features in the baseline, not generated
// objects. A hook can write an entry only where its committed fact occurred.
function historicalContract({hooks=[],sites=[],elaborations=[]}={}){
  if(!Array.isArray(sites))throw Error("Invalid historical sites");
  const known=new Set();
  const normalized=sites.map(s=>{
    const id=nonempty(s.id,"site id"),region=nonempty(s.region,"site region"),medium=nonempty(s.medium,"site medium");
    if(known.has(id))throw Error("Duplicate historical site");
    if(s.portable!==undefined&&typeof s.portable!=="boolean")throw Error("Invalid site portability");
    known.add(id);return {id,region,medium,...(s.portable?{portable:true}:{})};
  });
  const checked=historicalHooks(hooks);
  for(const h of checked)if(h.site!==undefined&&!known.has(h.site))throw Error("Unknown historical hook site");
  return {hooks:checked,sites:normalized,elaborations:normalizeElaborations(elaborations)};
}

function hookFacts(o,h){
  const m=h.match;
  if(m.kind!==undefined&&m.kind!==o.kind||m.mechanism!==undefined&&m.mechanism!==o.mechanism.kind||m.rule!==undefined&&m.rule!==o.mechanism.id)return [];
  switch(h.facet){
    case "occurrence":return o.anchors.filter(a=>m.relation===undefined||a.relation===m.relation).map(a=>({region:a.region,fact:{relation:a.relation}}));
    case "participant":return o.roles.filter(r=>m.role===undefined||r.key===m.role).map(r=>({region:r.region,fact:{role:r.key,ranges:r.ranges}}));
    case "batch-plan":return o.elaboration?.status==="ready"?[{region:o.anchors.find(a=>a.relation==="scope").region,fact:o.elaboration}]:[];
    case "resource":return o.effects.filter(e=>e.kind==="resource").map(e=>({region:e.region,fact:e}));
    case "effect":return o.effects.filter(e=>m.effect===undefined||e.kind===m.effect).flatMap(e=>e.kind==="transfer"?[{region:e.from,fact:{...e,relation:"source"}},{region:e.to,fact:{...e,relation:"destination"}}]:[{region:e.region,fact:e}]);
  }
}



// Deterministically resolve a residue identifier to an actual earlier event,
// exact hook fact and authored recording site. No residue registry is needed
// for records whose state has never changed.
function residueSource({id,event,contract}){
  let key;
  try{key=JSON.parse(id)}catch{throw Error("Invalid residue id")}
  if(!Array.isArray(key)||key.length!==3||!Number.isSafeInteger(key[0])||key[0]<1||typeof key[1]!=="string"||!Number.isSafeInteger(key[2])||key[2]<0||JSON.stringify(key)!==id||event?.id!==key[0])throw Error("Invalid residue source");
  const hook=contract.hooks.find(h=>h.id===key[1]);
  if(!hook||hook.site===undefined)throw Error("Residue is not an authored record");
  const site=contract.sites.find(s=>s.id===hook.site),o=projectOccurrence(event);
  if(o.kind==="interaction"){
    const rule=contract.elaborations.find(r=>r.interaction===o.mechanism.id);
    if(rule)o.elaboration=planBatches(o,rule);
  }
  const fact=hookFacts(o,hook)[key[2]];
  if(!site||!fact||fact.region!==site.region)throw Error("Residue has no committed source at site");
  return {id,eventId:event.id,site:site.id,region:site.region};
}

export { projectOccurrence, historicalHooks, historicalContract, hookFacts, residueSource };
