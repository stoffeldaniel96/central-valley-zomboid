import {normalizeTerminalService,evaluateTerminalService} from "./terminal-service.mjs";
import {normalizeContextualImportance,resolveContextualImportance} from "./contextual-importance.mjs";
import {normalizeContextualRisk,resolveContextualRisk} from "./contextual-risk.mjs";
// Reference subjective valuation v1. A bounded set of prospective uses,
// not a price oracle or settlement authority. All facts are actor-attributed.
import {normalizeMotivation} from "./motivation-template.mjs";
import {ForceRegistry} from "./forces.mjs";
import {normalizeForceTradeoff,scoreForceComparison} from "./opportunities.mjs";
import {normalizeCarryingForecast,applyCarryingTransitions,applyCarryingExposures,measureCarryingCapacity} from "./carrying-forecast.mjs";
import {normalizeExternalActivities,normalizeExternalGates,missingExternalGates,advanceExternalActivity,normalizeExternalClaims} from "./contingent-forecast.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid subjective valuation contract");return x};
const quantity=x=>{if(typeof x!=="bigint"||x<0n)throw Error("Invalid exact valuation quantity");return x};
const finite=x=>{if(typeof x!=="number"||!Number.isFinite(x))throw Error("Invalid valuation measurement");return x};
const causes=x=>{if(!Array.isArray(x)||x.length>64||x.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(x).size!==x.length)throw Error("Invalid valuation evidence");return [...x].sort(cmp)};
const bounded=(x,max)=>{if(!Array.isArray(x)||x.length>max)throw Error("Invalid bounded valuation alternatives");return x};
function compileSubjectiveValuation(raw){
 plain(raw,["version","id","motivation","minimumGain","temporal","risk","contextualRisk","contextualImportance"]);
 if(raw.version!==1||!token(raw.id))throw Error("Invalid valuation model identity");
 const minimumGain=finite(raw.minimumGain??0);if(minimumGain<0)throw Error("Invalid valuation minimum gain");
 const motivation=normalizeMotivation(raw.motivation),policy=normalizeForceTradeoff(motivation.tradeoff),registry=new ForceRegistry();
 for(const f of motivation.forces)registry.register(f);
 const units=new Map(motivation.forces.map(f=>[f.metric,f.unit]));
 if(raw.temporal!==undefined&&(![1,2].includes(plain(raw.temporal,["version"]).version)))throw Error("Invalid temporal valuation policy");
 let baseRisk=null;
 if(raw.risk!==undefined){
  const r=plain(raw.risk,["version","tailBps","forceWeightsBps"]);
  if(raw.temporal?.version!==2||r.version!==1||!Number.isSafeInteger(r.tailBps)||r.tailBps<1||r.tailBps>10000)throw Error("Invalid prospective risk policy");
  plain(r.forceWeightsBps,motivation.forces.map(f=>f.id));
  if(Object.values(r.forceWeightsBps).some(n=>!Number.isSafeInteger(n)||n<0||n>10000))throw Error("Invalid prospective risk weight");
  baseRisk={version:1,tailBps:r.tailBps,forceWeightsBps:Object.fromEntries(Object.entries(r.forceWeightsBps).sort(([a],[b])=>cmp(a,b)))};
 }
 const contextualRisk=raw.contextualRisk===undefined?null:normalizeContextualRisk(raw.contextualRisk,motivation.forces.map(f=>f.id));
 const contextualImportance=raw.contextualImportance===undefined?null:normalizeContextualImportance(raw.contextualImportance,motivation.forces.map(f=>f.id));
 if(contextualImportance&&raw.temporal?.version!==2)throw Error("Contextual importance requires temporal physical valuation");
 if(contextualRisk&&!baseRisk)throw Error("Contextual risk requires baseline risk policy");
 const definition={version:1,id:raw.id,motivation,minimumGain,...(raw.temporal?{temporal:{version:raw.temporal.version}}:{}),...(baseRisk?{risk:baseRisk}:{}),...(contextualRisk?{contextualRisk}:{}),...(contextualImportance?{contextualImportance}:{})};
 function evaluate(input){
  plain(input,["actor","subject","at","horizon","holdings","measurements","uses","plans","offer","evidence","timeline",...(contextualRisk?["riskContext"]:[]),...(contextualImportance?["importanceContext"]:[])]);
  if(typeof input.actor!=="bigint"||input.actor<0n||typeof input.at!=="bigint"||input.at<0n||typeof input.horizon!=="bigint"||input.horizon<=0n)throw Error("Invalid valuation actor or horizon");
  plain(input.subject,["template","state","tags"]);
  const applicable=registry.applicable(input.subject);
  if(!applicable.length)throw Error("No applicable valuation forces");
  if(policy.weights&&applicable.some(f=>!Object.hasOwn(policy.weights,f.channel)))throw Error("Unweighted applicable valuation channel");
  const metrics=new Map(),evidence=causes(input.evidence??[]);
  const resolved=contextualRisk?resolveContextualRisk(baseRisk,contextualRisk,input.riskContext,{actor:input.actor,at:input.at,evidence}):null;
  const risk=resolved?.risk??baseRisk;
  const importance=contextualImportance?resolveContextualImportance(contextualImportance,input.importanceContext,{actor:input.actor,at:input.at,evidence}):null;
  const effectiveWeight=f=>finite(f.weight*(importance?.multipliersBps[f.id]??10000)/10000);
  plain(input.measurements,[...units.keys()]);
  for(const [metric,unit] of units){
   const m=input.measurements[metric];if(m===undefined||m===null){metrics.set(metric,null);continue}
   plain(m,["unit","value"]);if(m.unit!==unit)throw Error("Incompatible valuation metric unit");
   metrics.set(metric,{unit,value:finite(m.value)});
  }
  const balances=new Map();
  for(const h of bounded(input.holdings,128)){
   plain(h,["unit","quantity"]);if(!token(h.unit)||balances.has(h.unit))throw Error("Duplicate or invalid valuation holding");
   balances.set(h.unit,h.quantity===null?null:quantity(h.quantity));
  }
  const cashflow=definition.temporal?.version===2;
  let timeline=null,reserves=new Map(),inflows=[],needForecasts=[],effort=null,carrying=null,externalActivities=[],terminalService=null;
  const effortValue=n=>n===null?null:{unit:units.get(effort.metric),value:Number(n)};
  function reserveValue(binding,available){
   const n=available.get(binding.holding);
   return n===null?null:{unit:units.get(binding.metric),value:Number(n>binding.cap?binding.cap:n)};
  }
  if(definition.temporal){
   plain(input.timeline,["checkpoints","reserves",...(cashflow?["inflows","effort","needForecasts","carrying","externalActivities","terminalService"]:[])]);
   if(input.timeline.carrying!==undefined)carrying=normalizeCarryingForecast(input.timeline.carrying,{horizon:input.horizon,balances,evidence});
   for(const r of bounded(input.timeline.reserves??[],16)){
    plain(r,["metric","holding","cap"]);
    if(!units.has(r.metric)||!balances.has(r.holding)||reserves.has(r.metric)||typeof r.cap!=="bigint"||r.cap<=0n||r.cap>BigInt(Number.MAX_SAFE_INTEGER)||metrics.get(r.metric)!==null)throw Error("Invalid temporal reserve binding");
    reserves.set(r.metric,{...r});metrics.set(r.metric,reserveValue(r,balances));
   }
   if(input.timeline.effort!==undefined){
    const e=plain(input.timeline.effort,["capacity","available","metric"]);
    if(typeof e.capacity!=="bigint"||e.capacity<=0n||e.capacity>BigInt(Number.MAX_SAFE_INTEGER)||e.available!==null&&(typeof e.available!=="bigint"||e.available<0n||e.available>e.capacity)||e.metric!==undefined&&(!units.has(e.metric)||reserves.has(e.metric)||metrics.get(e.metric)!==null))throw Error("Invalid prospective effort balance");
    effort={...e};if(e.metric!==undefined)metrics.set(e.metric,effortValue(e.available));
   }
   timeline=bounded(input.timeline.checkpoints,8).map((p,i,all)=>{
    plain(p,["delay","weight","changes"]);
    if(typeof p.delay!=="bigint"||p.delay<0n||p.delay>input.horizon||i&&p.delay<=all[i-1].delay||!Number.isSafeInteger(p.weight)||p.weight<1||p.weight>10000)throw Error("Invalid temporal checkpoint");
    plain(p.changes,[...units.keys()].filter(k=>!reserves.has(k)&&k!==effort?.metric));
    const changes=Object.fromEntries(Object.entries(p.changes).map(([k,v])=>{plain(v,["unit","delta"]);if(v.unit!==units.get(k))throw Error("Incompatible temporal change unit");return [k,finite(v.delta)]}));
    return {delay:p.delay,weight:p.weight,changes};
   });
   if(!timeline.length||timeline.at(-1).delay!==input.horizon)throw Error("Temporal checkpoints must include horizon");
   if(input.timeline.terminalService!==undefined){
    if(!cashflow||carrying||effort)throw Error("Terminal service requires physical valuation without carrying or effort continuation");
    terminalService=normalizeTerminalService(input.timeline.terminalService,{horizon:input.horizon,balances,metrics,reserves,evidence,effortMetric:effort?.metric});
   }
  }else if(input.timeline!==undefined)throw Error("Temporal input requires temporal valuation policy");
  // Actor-attributed uncertain future motivational changes, not authoritative
  // events. Joint changes within an outcome preserve correlation; distinct
  // forecasts are independent in this bounded reference operator.
  if(cashflow){
   const ids=new Set();
   needForecasts=bounded(input.timeline.needForecasts??[],8).map(f=>{
    plain(f,["id","delay","outcomes","evidence"]);
    if(!token(f.id)||ids.has(f.id)||typeof f.delay!=="bigint"||f.delay<0n||f.delay>input.horizon)throw Error("Invalid prospective need forecast");
    ids.add(f.id);
    const anchors=causes(f.evidence??[]);
    if(anchors.some(n=>!evidence.includes(n)))throw Error("Missing prospective need causal evidence");
    const outcomes=bounded(f.outcomes,8).map(o=>{
     plain(o,["probabilityBps","changes"]);
     if(!Number.isSafeInteger(o.probabilityBps)||o.probabilityBps<=0||o.probabilityBps>10000)throw Error("Invalid need forecast probability");
     plain(o.changes,[...units.keys()].filter(k=>!reserves.has(k)&&k!==effort?.metric));
     const changes=Object.fromEntries(Object.entries(o.changes).map(([k,v])=>{plain(v,["unit","delta"]);if(v.unit!==units.get(k))throw Error("Incompatible need forecast unit");return [k,{unit:v.unit,delta:finite(v.delta)}]}));
     return {probabilityBps:o.probabilityBps,changes};
    });
    if(outcomes.reduce((n,o)=>n+o.probabilityBps,0)!==10000)throw Error("Need forecast probabilities must sum to 10000");
    return {id:f.id,delay:f.delay,outcomes,evidence:anchors};
   });
  }
  function lots(rows){
   const m=new Map();for(const x of bounded(rows,128)){plain(x,["unit","quantity"]);if(!balances.has(x.unit)||m.has(x.unit)||quantity(x.quantity)===0n)throw Error("Unknown or duplicate valuation lot");m.set(x.unit,x.quantity)}return m;
  }
  if(cashflow){
   const ids=new Set();
   inflows=bounded(input.timeline.inflows??[],8).map(i=>{
    plain(i,["id","delay","outcomes","evidence"]);
    if(!token(i.id)||ids.has(i.id)||typeof i.delay!=="bigint"||i.delay<0n||i.delay>input.horizon)throw Error("Invalid prospective inflow");
    ids.add(i.id);
    const anchors=causes(i.evidence??[]);if(anchors.some(n=>!evidence.includes(n)))throw Error("Missing prospective inflow causal evidence");
    const outcomes=bounded(i.outcomes,8).map(o=>{
     plain(o,["probabilityBps","receive"]);
     if(!Number.isSafeInteger(o.probabilityBps)||o.probabilityBps<=0||o.probabilityBps>10000)throw Error("Invalid inflow probability");
     return {probabilityBps:o.probabilityBps,receive:lots(o.receive)};
    });
    if(outcomes.reduce((n,o)=>n+o.probabilityBps,0)!==10000)throw Error("Prospective inflow probabilities must sum to 10000");
    return {id:i.id,delay:i.delay,outcomes,evidence:anchors};
   });
  }
  if(cashflow)externalActivities=normalizeExternalActivities(input.timeline.externalActivities??[],{actor:input.actor,horizon:input.horizon,evidence,lots});
  const externalById=new Map(externalActivities.map(s=>[s.id,s]));
  const useById=new Map();
  for(const u of bounded(input.uses,64)){
   plain(u,["id","costs","outcomes","evidence","delay",...(timeline?["forecast"]:[]),...(cashflow?["completionDelay","exclusive","effortCost","effortRest","requires","requiresExternal","externalClaims"]:[])]);
   if(!token(u.id)||useById.has(u.id)||typeof u.delay!=="bigint"||u.delay<0n)throw Error("Duplicate or invalid prospective use");
   if(u.exclusive!==undefined&&typeof u.exclusive!=="boolean")throw Error("Invalid prospective activity exclusivity");
   const completion=u.completionDelay??u.delay;
   if(typeof completion!=="bigint"||completion<u.delay)throw Error("Invalid prospective completion delay");
   const effortCost=u.effortCost===undefined?0n:quantity(u.effortCost);
   if(u.effortCost!==undefined&&(!effort||!u.exclusive||!effortCost||effortCost>effort.capacity||completion===u.delay))throw Error("Invalid prospective effort cost");
   if(u.effortRest!==undefined&&(u.effortRest!==true||!effort||!u.exclusive||effortCost||completion===u.delay))throw Error("Invalid prospective rest activity");
   const costs=lots(u.costs),outcomes=bounded(u.outcomes,8).map(o=>{
    plain(o,["probabilityBps","effects",...(cashflow?["costs","receive","effortRecovery"]:[])]);if(!Number.isSafeInteger(o.probabilityBps)||o.probabilityBps<=0||o.probabilityBps>10000)throw Error("Invalid valuation outcome probability");
    plain(o.effects,[...units.keys()].filter(k=>!reserves.has(k)&&k!==effort?.metric));
    const effects=Object.fromEntries(Object.entries(o.effects).map(([k,v])=>{plain(v,["unit","delta"]);if(v.unit!==units.get(k))throw Error("Incompatible prospective effect unit");return [k,{unit:v.unit,delta:finite(v.delta)}]}));
    if(cashflow){
     const actual=o.costs===undefined?costs:lots(o.costs),receive=lots(o.receive??[]);
     if([...actual].some(([unit,n])=>!costs.has(unit)||n>costs.get(unit)))throw Error("Outcome cost exceeds prospective exposure");
     if(completion>u.delay&&(actual.size!==costs.size||[...costs].some(([unit,n])=>actual.get(unit)!==n)))throw Error("Delayed work requires outcome-independent starting costs");
     const recovery=o.effortRecovery===undefined?0n:quantity(o.effortRecovery);
     if(o.effortRecovery!==undefined&&(!effort||!u.exclusive||!recovery||recovery>effort.capacity||completion===u.delay||effortCost||!u.effortRest))throw Error("Invalid prospective effort recovery");
     return {probabilityBps:o.probabilityBps,effects,costs:actual,receive,recovery};
    }
    return {probabilityBps:o.probabilityBps,effects};
   });
   if(outcomes.reduce((n,o)=>n+o.probabilityBps,0)!==10000)throw Error("Prospective outcome probabilities must sum to 10000");
   if(u.forecast!==undefined){
    const f=plain(u.forecast,["version","arrivalBps","conditionalBps","topic"]);
    if(f.version!==1||!token(f.topic)||[f.arrivalBps,f.conditionalBps].some(n=>!Number.isSafeInteger(n)||n<0||n>10000))throw Error("Invalid temporal opportunity forecast");
    const p=Math.floor(f.arrivalBps*f.conditionalBps/10000);
    if(outcomes.length!==(p>0&&p<10000?2:1)||(p>0&&outcomes[0].probabilityBps!==p)||(p<10000&&(outcomes.at(-1).probabilityBps!==10000-p||Object.keys(outcomes.at(-1).effects).length||cashflow&&(outcomes.at(-1).receive.size||outcomes.at(-1).recovery))))throw Error("Temporal opportunity forecast outcome mismatch");
   }
   useById.set(u.id,{id:u.id,costs,outcomes,delay:u.delay,completion,exclusive:u.exclusive===true,effortCost,effortRest:u.effortRest===true,effortBound:effortCost>0n||u.effortRest===true,evidence:causes(u.evidence??[]),requires:u.requires??[],requiresExternal:u.requiresExternal??[],externalClaims:u.externalClaims??[]});
  }
  // AND of OR clauses over explicit completed activity outcomes. A skipped
  // or unselected use cannot satisfy a clause. Same-phase instantaneous
  // actions are not ordered by identifier to manufacture causal success.
  for(const u of useById.values()){
   u.requires=bounded(u.requires,8).map(group=>{
    const seen=new Set();
    const alternatives=bounded(group,8).map(a=>{
     plain(a,["use","outcomes","edge"]);
     const prior=useById.get(a.use);
     if(!prior||prior===u||seen.has(a.use)||prior.completion>u.delay||prior.completion===prior.delay&&prior.completion===u.delay||a.edge!==undefined&&!token(a.edge))throw Error("Invalid prospective prerequisite timing or identity");
     seen.add(a.use);
     const outcomes=bounded(a.outcomes,8);
     if(!outcomes.length||new Set(outcomes).size!==outcomes.length||outcomes.some(i=>!Number.isSafeInteger(i)||i<0||i>=prior.outcomes.length))throw Error("Invalid prospective prerequisite outcomes");
     return {use:a.use,outcomes:[...outcomes].sort(cmp),...(a.edge===undefined?{}:{edge:a.edge})};
    });
    if(!alternatives.length)throw Error("Empty prospective prerequisite clause");
    return alternatives.sort((a,b)=>cmp(a.use,b.use));
   });
  }
  for(const s of externalActivities)s.requires=normalizeExternalGates(s.requires,{delay:s.delay,uses:useById,stages:externalById});
  for(const u of useById.values()){
   u.requiresExternal=normalizeExternalGates(u.requiresExternal,{delay:u.delay,uses:useById,stages:externalById,externalOnly:true});
   u.externalClaims=normalizeExternalClaims(u.externalClaims,{delay:u.delay,stages:externalById,outcomes:u.outcomes});
   if(u.externalClaims.length&&u.completion!==u.delay)throw Error("External stock claim requires immediate exchange");
  }
  const plans=[{id:"retain",uses:[]}],ids=new Set(["retain"]);
  for(const p of bounded(input.plans,cashflow&&input.uses.length>8?512:cashflow&&input.uses.length>6?256:externalActivities.length?128:64)){
   plain(p,["id","uses"]);if(!token(p.id)||ids.has(p.id)||!Array.isArray(p.uses)||!p.uses.length||p.uses.length>8||new Set(p.uses).size!==p.uses.length||p.uses.some(id=>!useById.has(id)))throw Error("Invalid prospective portfolio");
   ids.add(p.id);plans.push({id:p.id,uses:[...p.uses].sort(cmp)});
  }
  plain(input.offer,["give","receive",...(cashflow?["counterpart"]:[])]);
  if(input.offer.counterpart!==undefined&&(typeof input.offer.counterpart!=="bigint"||input.offer.counterpart<0n||input.offer.counterpart===input.actor))throw Error("Invalid prospective offer counterpart");
  const give=lots(input.offer.give),receive=lots(input.offer.receive);
  const after=new Map(balances);let offerStatus="available";
  for(const [unit,n] of give){const b=balances.get(unit);if(b===null){if(offerStatus!=="insufficient")offerStatus="unknown"}else if(b<n)offerStatus="insufficient";else after.set(unit,b-n)}
  for(const [unit,n] of receive){const b=after.get(unit);if(b!==null)after.set(unit,b+n)}
  const observed=Object.fromEntries(metrics),base=registry.evaluate(input.subject,observed);
  const totalWeight=(timeline?.reduce((n,p)=>n+p.weight,0)??1)+(terminalService?.weight??0);
  function assess(plan,available,realizedOffer){
   const costs=new Map(),used=plan.uses.map(id=>useById.get(id));
   for(const u of used)for(const [unit,n] of u.costs)costs.set(unit,(costs.get(unit)??0n)+n);
   const row={id:plan.id,uses:plan.uses,costs:[...costs].sort(([a],[b])=>cmp(a,b)).map(([unit,quantity])=>({unit,quantity})),evidence:[...new Set(used.flatMap(u=>u.evidence))].sort(cmp)};
   if(used.some(u=>u.completion>input.horizon))return {...row,status:"outside-horizon"};
   if(!cashflow&&[...costs].some(([unit,n])=>available.get(unit)!==null&&available.get(unit)<n))return {...row,status:"unavailable"};
   const requiredUnits=new Set([...costs.keys(),...(carrying?.units??[]),...(terminalService?.units??[]),...(cashflow?[...inflows.flatMap(i=>i.outcomes.flatMap(o=>[...o.receive.keys()])),...used.flatMap(u=>u.outcomes.flatMap(o=>[...o.receive.keys()]))]:[])]);
   if([...requiredUnits].some(unit=>available.get(unit)===null)||base.unknown.length||effort?.available===null&&used.some(u=>u.effortBound))return {...row,status:"unknown"};
   if(cashflow)return assessCashflow(row,used,available,realizedOffer);
   // Independent outcomes are an explicit reference assumption. Correlated
   // uses must be represented as one joint use/outcome distribution.
   let outcomes=[{probability:1,effects:{},...(timeline?{scheduled:[]}:{})}];
   for(const u of used){
    if(outcomes.length*u.outcomes.length>256)throw Error("Prospective outcome budget exceeded");
    outcomes=outcomes.flatMap(a=>u.outcomes.map(b=>{
     const effects={...a.effects};for(const [k,v] of Object.entries(b.effects))effects[k]=finite((effects[k]??0)+v.delta);
     return {probability:a.probability*b.probabilityBps/10000,effects,...(timeline?{scheduled:[...a.scheduled,{delay:u.delay,effects:b.effects}]}:{})};
    }));
   }
   const means=new Map(applicable.map(f=>[f.id,0])),worst=new Map(applicable.map(f=>[f.id,0]));
   const evaluated=outcomes.map(o=>{
    if(timeline){
     const changes={},checkpoints=[];
     for(const point of timeline){
      for(const [k,delta] of Object.entries(point.changes))changes[k]=finite((changes[k]??0)+delta);
      const effects={...changes};
      for(const u of o.scheduled)if(u.delay<=point.delay)for(const [k,v] of Object.entries(u.effects))effects[k]=finite((effects[k]??0)+v.delta);
      const remaining=new Map(available);
      for(const u of used)if(u.delay<=point.delay)for(const [unit,n] of u.costs)remaining.set(unit,remaining.get(unit)-n);
      const projected=Object.fromEntries([...metrics].map(([k,v])=>[k,reserves.has(k)?reserveValue(reserves.get(k),remaining):v===null?null:{unit:v.unit,value:finite(v.value+(effects[k]??0))}]));
      const result=registry.evaluate(input.subject,projected);
      for(const f of result.forces){means.set(f.forceId,means.get(f.forceId)+o.probability*(point.weight/totalWeight)*f.pressure);worst.set(f.forceId,Math.max(worst.get(f.forceId),f.pressure))}
      checkpoints.push({delay:point.delay,weight:point.weight,forces:result.forces});
     }
     return {probability:o.probability,effects:o.effects,checkpoints};
    }
    const projected=Object.fromEntries([...metrics].map(([k,v])=>[k,v===null?null:{unit:v.unit,value:finite(v.value+(o.effects[k]??0))}]));
    const result=registry.evaluate(input.subject,projected);
    for(const f of result.forces){means.set(f.forceId,means.get(f.forceId)+o.probability*f.pressure);worst.set(f.forceId,Math.max(worst.get(f.forceId),f.pressure))}
    return {probability:o.probability,effects:o.effects,forces:result.forces};
   });
   const forces=applicable.map(f=>({forceId:f.id,channel:f.channel,weight:f.weight,pressure:finite(means.get(f.id)),worstPressure:worst.get(f.id)}));
   const score=finite(forces.reduce((n,f)=>n+f.pressure*f.weight*(policy.weights?.[f.channel]??1),0));
   const constraintFailures=Object.entries(policy.limits).filter(([id,limit])=>!worst.has(id)||worst.get(id)>limit+1e-12).map(([id])=>id);
   return {...row,status:"estimated",score,forces,constraintFailures,outcomes:evaluated};
  }
  function assessCashflow(row,used,available,realizedOffer){
   // A plan is a scheduled intention, not a preauthorized expenditure.
   // Inflows become available before the same-delay use phase. Use outputs
   // become available only after that entire phase. Insufficient exposure
   // skips the action BEFORE its outcome is sampled.
   const events=[...new Set([...timeline.map(p=>p.delay),...inflows.map(i=>i.delay),...needForecasts.map(f=>f.delay),...externalActivities.map(s=>s.delay),...(carrying?[0n,...carrying.transitions.map(r=>r.delay),...carrying.exposures.map(r=>r.delay)]:[]),...used.flatMap(u=>[u.delay,u.completion])])].sort(cmp);
   const work=[...inflows,...needForecasts,...used,...externalActivities].reduce((n,u)=>n*u.outcomes.length,1);
   if(work>256)throw Error("Prospective outcome budget exceeded");
   const lotsView=m=>[...m].sort(([a],[b])=>cmp(a,b)).map(([unit,quantity])=>({unit,quantity}));
   const credit=(m,receipts)=>{for(const [unit,n] of receipts)m.set(unit,m.get(unit)+n)};
   const debit=(m,costs)=>{for(const [unit,n] of costs)m.set(unit,m.get(unit)-n)};
   const effectsAdd=(a,b)=>{const out={...a};for(const [k,v] of Object.entries(b))out[k]=finite((out[k]??0)+v.delta);return out};
   let branches=[{probability:1,balances:new Map(available),pending:new Map(),scheduled:[],busyUntil:0n,effortBusyUntil:0n,...(effort?{effort:effort.available}:{}),effects:{},checkpoints:[],actions:[],...(carrying?{capacityChecks:[]}: {})}];
   const changes={};
   for(const delay of events){
    // Condition changes apply to opening inventory before new receipts.
    if(carrying&&carrying.transitions.some(r=>r.delay===delay))branches=branches.map(b=>{const next=applyCarryingTransitions(carrying,delay,b.balances);return {...b,balances:next.balances,actions:[...b.actions,...next.actions]}});
    // Completion receipts from earlier actions precede new starts.
    branches=branches.map(b=>{
     const due=b.scheduled.filter(s=>s.delay===delay);if(!due.length)return b;
     const balances=new Map(b.balances);let effects=b.effects,remaining=b.effort,effortBusyUntil=b.effortBusyUntil;
     for(const s of due){credit(balances,s.receive);effects=effectsAdd(effects,s.effects);if(s.recovery){remaining=remaining+s.recovery>effort.capacity?effort.capacity:remaining+s.recovery}else if(s.rest&&effortBusyUntil<delay+1n)effortBusyUntil=delay+1n}
     return {...b,balances,effects,effortBusyUntil,...(effort?{effort:remaining}:{}),scheduled:b.scheduled.filter(s=>s.delay!==delay),actions:[...b.actions,...due.map(s=>({id:s.id,kind:"completion",delay,outcome:s.outcome,receive:lotsView(s.receive),...(s.recovery?{effortRecovery:s.recovery}:{})}))]};
    });
    for(const i of inflows.filter(i=>i.delay===delay).sort((a,b)=>cmp(a.id,b.id))){
     branches=branches.flatMap(b=>i.outcomes.map((o,index)=>{
      const balances=new Map(b.balances);credit(balances,o.receive);
      return {...b,balances,probability:b.probability*o.probabilityBps/10000,actions:[...b.actions,{id:i.id,kind:"inflow",delay,outcome:index,receive:lotsView(o.receive)}]};
     }));
    }
    // Scheduled mandatory carrying exposure follows prior completions and
    // inflows, but precedes discretionary starts at this tick.
    if(carrying&&carrying.exposures.some(r=>r.delay===delay))branches=branches.map(b=>{const next=applyCarryingExposures(carrying,delay,b.balances);return {...b,balances:next.balances,actions:[...b.actions,...next.actions]}});
    for(const stage of externalActivities.filter(s=>s.delay===delay))branches=branches.flatMap(b=>advanceExternalActivity(stage,b,realizedOffer));
    for(const u of used.filter(u=>u.delay===delay).sort((a,b)=>cmp(a.id,b.id))){
     branches=branches.flatMap(b=>{
      const missing=u.requires.map((group,index)=>({group,index})).filter(({group})=>!group.some(a=>b.actions.some(event=>event.id===a.use&&a.outcomes.includes(event.outcome)&&(event.kind==="completion"&&event.delay<=delay||event.kind==="use"&&event.status==="attempted"&&event.completionDelay===undefined&&event.delay<delay))));
      if(missing.length)return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"prerequisite-unsatisfied",clauses:missing.map(x=>x.index)}]}];
      const externalMissing=missingExternalGates(u.requiresExternal,b.actions,delay);
      if(externalMissing.length)return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"external-prerequisite-unsatisfied",clauses:externalMissing}]}];
      if(u.externalClaims.some(c=>(b.externalStock?.get(c.stage+"@"+c.unit)??0n)<c.quantity))return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"external-stock-insufficient"}]}];
      if(u.effortBound&&delay<b.effortBusyUntil)return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"committed-elsewhere"}]}];
      if(u.exclusive&&delay<b.busyUntil)return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"committed-elsewhere"}]}];
      if([...u.costs].some(([unit,n])=>b.balances.get(unit)<n))return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"unfunded"}]}];
      if(u.effortRest&&b.effort===effort.capacity)return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"no-recovery-needed"}]}];
      if(u.effortCost&&b.effort<u.effortCost)return [{...b,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"insufficient-effort"}]}];
      const effortBusyUntil=u.effortCost?u.completion+1n:u.effortBound?u.completion:b.effortBusyUntil;
      const remaining=u.effortCost?b.effort-u.effortCost:b.effort;
      const busyUntil=u.exclusive?(u.completion>delay?u.completion:delay+1n):b.busyUntil;
      return u.outcomes.map((o,index)=>{
       const balances=new Map(b.balances),pending=new Map(b.pending);debit(balances,o.costs);
       if(u.completion>delay)return {...b,balances,pending,busyUntil,effortBusyUntil,...(effort?{effort:remaining}:{}),scheduled:[...b.scheduled,{id:u.id,delay:u.completion,outcome:index,receive:o.receive,effects:o.effects,recovery:o.recovery,rest:u.effortRest}],probability:b.probability*o.probabilityBps/10000,actions:[...b.actions,{id:u.id,kind:"use",delay,status:"attempted",completionDelay:u.completion,costs:lotsView(o.costs),...(u.effortCost?{effortCost:u.effortCost}:{})}]};
       const externalStock=u.externalClaims.length?new Map(b.externalStock):null;
       for(const c of u.externalClaims)if(o.receive.has(c.unit)){const key=c.stage+"@"+c.unit;externalStock.set(key,externalStock.get(key)-c.quantity)}
       for(const [unit,n] of o.receive)pending.set(unit,(pending.get(unit)??0n)+n);
       return {...b,balances,pending,busyUntil,...(externalStock?{externalStock}:{}),probability:b.probability*o.probabilityBps/10000,effects:effectsAdd(b.effects,o.effects),actions:[...b.actions,{id:u.id,kind:"use",delay,status:"attempted",outcome:index,costs:lotsView(o.costs),receive:lotsView(o.receive)}]};
      });
     });
    }
    branches=branches.map(b=>{const balances=new Map(b.balances);credit(balances,b.pending);return {...b,balances,pending:new Map()}});
    if(carrying)branches=branches.map(b=>({...b,capacityChecks:[...b.capacityChecks,{delay,pools:measureCarryingCapacity(carrying,b.balances)}]}));
    // Forecast changes persist through subsequent checkpoints. They do not
    // consume inventory or create title, and cannot recursively invoke evaluation.
    for(const f of needForecasts.filter(f=>f.delay===delay).sort((a,b)=>cmp(a.id,b.id))){
     branches=branches.flatMap(b=>f.outcomes.map((o,index)=>({...b,probability:b.probability*o.probabilityBps/10000,effects:effectsAdd(b.effects,o.changes),actions:[...b.actions,{id:f.id,kind:"need-forecast",delay,outcome:index,changes:o.changes,evidence:f.evidence}]})));
    }
    const point=timeline.find(p=>p.delay===delay);if(!point)continue;
    for(const [k,delta] of Object.entries(point.changes))changes[k]=finite((changes[k]??0)+delta);
    branches=branches.map(b=>{
     const projected=Object.fromEntries([...metrics].map(([k,v])=>[k,reserves.has(k)?reserveValue(reserves.get(k),b.balances):k===effort?.metric?effortValue(b.effort):v===null?null:{unit:v.unit,value:finite(v.value+(changes[k]??0)+(b.effects[k]??0))}]));
     const result=registry.evaluate(input.subject,projected);
     return {...b,checkpoints:[...b.checkpoints,{delay,weight:point.weight,holdings:lotsView(b.balances),...(effort?{effort:b.effort}:{}),forces:result.forces}]};
    });
   }
   if(terminalService){
    // A single later service episode uses the residual inventory, and
    // can select a different option after observing each prefix outcome.
    // Selection is local to this episode, not a clairvoyant global policy.
    const evaluate=(b,balances,service)=>{
     const values=new Map(service.map(s=>[s.metric,s.value]));
     const projected=Object.fromEntries([...metrics].map(([k,v])=>[k,reserves.has(k)?reserveValue(reserves.get(k),balances):v===null?null:{unit:v.unit,value:values.has(k)?values.get(k):finite(v.value+(changes[k]??0)+(b.effects[k]??0))}]));
     return registry.evaluate(input.subject,projected).forces;
    };
    function episodeScore(outcomes){
     const violated=Object.entries(policy.limits).some(([id,limit])=>outcomes.some(o=>!o.forces.some(f=>f.forceId===id)||o.forces.find(f=>f.forceId===id).pressure>limit+1e-12));
     const score=applicable.reduce((sum,f)=>{
      const rows=outcomes.map(o=>({probability:o.probability,pressure:o.forces.find(x=>x.forceId===f.id).pressure})).sort((a,b)=>b.pressure-a.pressure);
      const mean=rows.reduce((n,r)=>n+r.probability*r.pressure,0);
      let pressure=mean;
      if(risk){const mass=risk.tailBps/10000;let left=mass,tail=0;for(const r of rows){const take=Math.min(left,r.probability);tail+=take*r.pressure;left-=take;if(left<=1e-15)break}pressure=mean+(Math.max(mean,tail/mass)-mean)*(risk.forceWeightsBps[f.id]??0)/10000;}
      return sum+pressure*effectiveWeight(f)*(policy.weights?.[f.channel]??1);
     },0);
     return {score:finite(score),violated};
    }
    branches=branches.flatMap(b=>{
     const result=evaluateTerminalService(terminalService,b.balances,{evaluate:(balances,service)=>evaluate(b,balances,service),score:episodeScore,available:b.busyUntil<=terminalService.contactDelay});
     return result.selected.outcomes.map(o=>({...b,balances:o.balances,probability:b.probability*o.probability,actions:[...b.actions,{id:"terminal-service",kind:"terminal-choice",delay:terminalService.contactDelay,selected:result.selected.id,alternatives:result.alternatives},o.action,{id:"terminal-service",kind:"terminal-consumption",delay:terminalService.serviceDelay,service:o.service}],checkpoints:[...b.checkpoints,{delay:terminalService.serviceDelay,weight:terminalService.weight,holdings:lotsView(o.balances),forces:o.forces}]}));
    });
    if(branches.length>256)throw Error("Terminal service outcome budget exceeded");
   }
   const means=new Map(applicable.map(f=>[f.id,0])),worst=new Map(applicable.map(f=>[f.id,0]));
   for(const b of branches)for(const point of b.checkpoints)for(const f of point.forces){means.set(f.forceId,means.get(f.forceId)+b.probability*(point.weight/totalWeight)*f.pressure);worst.set(f.forceId,Math.max(worst.get(f.forceId),f.pressure))}
   // Risk is a subjective blend of the mean and the upper-tail mean of
   // each force's time-weighted trajectory, not a new physical effect.
   // Hard limits still inspect the worst individual checkpoint.
   const forces=applicable.map(f=>{
    const expected=finite(means.get(f.id)),base={forceId:f.id,channel:f.channel,weight:importance?effectiveWeight(f):f.weight,pressure:expected,worstPressure:worst.get(f.id)};
    if(!risk)return base;
    const weightBps=risk.forceWeightsBps[f.id]??0;
    const rows=branches.map(b=>({probability:b.probability,pressure:b.checkpoints.reduce((n,p)=>n+p.weight/totalWeight*p.forces.find(x=>x.forceId===f.id).pressure,0)})).sort((a,b)=>b.pressure-a.pressure);
    const mass=risk.tailBps/10000;
    let left=mass,sum=0;
    for(const row of rows){const take=Math.min(left,row.probability);sum+=take*row.pressure;left-=take;if(left<=1e-15)break}
    if(left>1e-10)throw Error("Incomplete prospective risk probability");
    const tail=finite(Math.min(base.worstPressure,Math.max(expected,sum/mass)));
    return {...base,pressure:finite(expected+(tail-expected)*weightBps/10000),expectedPressure:expected,tailPressure:tail,riskWeightBps:weightBps};
   });
   const score=finite(forces.reduce((n,f)=>n+f.pressure*f.weight*(policy.weights?.[f.channel]??1),0));
   const constraintFailures=Object.entries(policy.limits).filter(([id,limit])=>!worst.has(id)||worst.get(id)>limit+1e-12).map(([id])=>id);
   if(carrying)for(const pool of carrying.pools)if(branches.some(b=>b.capacityChecks.some(c=>c.pools.some(p=>p.id===pool.id&&p.excess>0n))))constraintFailures.push("capacity:"+pool.id);
   const outcomes=branches.map(b=>({probability:b.probability,effects:b.effects,checkpoints:b.checkpoints,actions:b.actions,holdings:lotsView(b.balances),...(effort?{effort:b.effort}:{}),...(carrying?{capacityChecks:b.capacityChecks}:{}),...(b.externalStock?{externalStock:[...b.externalStock].sort(([a],[b])=>cmp(a,b)).map(([key,quantity])=>({key,quantity}))}:{})}));
   return {...row,status:"estimated",score,forces,constraintFailures,outcomes};
  }
  function portfolio(available,realizedOffer=null){
   const rows=plans.map(p=>assess(p,available,realizedOffer)),known=rows.filter(p=>p.status==="estimated"),unknown=rows.some(p=>p.status==="unknown");
   // Hard limits take precedence, then expected weighted pressure. If no
   // plan meets every limit, retain the best estimate but do not authorize.
   known.sort((a,b)=>Number(!!a.constraintFailures.length)-Number(!!b.constraintFailures.length)||a.score-b.score||cmp(a.id,b.id));
   return {complete:!unknown&&known.length>0,selected:known[0]??null,plans:rows};
  }
  const current=portfolio(balances),candidate=offerStatus==="available"?portfolio(after,{give,receive,counterpart:input.offer.counterpart}):null;
  let comparison=null,score=null,reasons=[];
  if(offerStatus!=="available")reasons.push("perceived outgoing holdings "+offerStatus);
  else if(!current.complete||!candidate.complete)reasons.push("unknown prospective valuation");
  else{
   const byId=new Map(current.selected.forces.map(f=>[f.forceId,f])),channels=new Map();
   const forces=candidate.selected.forces.map(f=>{
    const before=byId.get(f.forceId),delta=(before.pressure-f.pressure)*f.weight;
    channels.set(f.channel,(channels.get(f.channel)??0)+delta);
    const view=x=>({status:"known",pressure:x.pressure,worstPressure:x.worstPressure,...(risk?{expectedPressure:x.expectedPressure,tailPressure:x.tailPressure,riskWeightBps:x.riskWeightBps}:{})});
    return {forceId:f.forceId,channel:f.channel,before:view(before),after:view(f),delta,...(importance?{importanceBps:importance.multipliersBps[f.forceId]??10000}:{})};
   });
   comparison={complete:true,forces,channelScores:Object.fromEntries(channels)};
   const assessment=scoreForceComparison(comparison,policy);score=finite(assessment.score);reasons=[...assessment.reasons];
   if(candidate.selected.constraintFailures.some(id=>!carrying||!id.startsWith("capacity:")||Object.hasOwn(policy.limits,id)))reasons.push("prospective outcome violates pressure constraint");
   if(carrying&&candidate.selected.constraintFailures.some(id=>id.startsWith("capacity:")))reasons.push("prospective outcome exceeds carrying capacity");
   if(score<=minimumGain)reasons.push("below minimum valuation gain");
  }
  return {model:structuredClone(definition),...(resolved?{effectiveRisk:structuredClone(risk),riskContext:resolved.context}:{}),...(importance?{effectiveImportance:importance.multipliersBps,importanceContext:importance.context}:{}),actor:input.actor,at:input.at,horizon:input.horizon,evidence,snapshot:structuredClone(input),offer:structuredClone(input.offer),offerStatus,current,candidate,comparison,score,eligible:reasons.length===0,reasons};
 }
 return {definition:structuredClone(definition),evaluate};
}
export {compileSubjectiveValuation};
