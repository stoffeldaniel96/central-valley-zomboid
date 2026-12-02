// Data-only motivation policies. The caller supplies measured observations
// and an explicitly hypothetical candidate; no world mutations or decisions
// about physical feasibility occur in this layer.
import {ForceRegistry} from "./forces.mjs";
import {normalizeForceTradeoff,scoreForceComparison} from "./opportunities.mjs";
const plain=(x,keys,label)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid "+label);return x};
const token=(x,label)=>{if(typeof x!=="string"||!/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)||["constructor","prototype","__proto__"].includes(x))throw Error("Invalid "+label);return x};
const number=(x,min,max,label)=>{if(typeof x!=="number"||!Number.isFinite(x)||x<min||x>max)throw Error("Invalid "+label);return x};
function normalizeMotivation(raw){
 plain(raw,["version","id","forces","activation","tradeoff"],"motivation template");
 if(raw.version!==1||!Array.isArray(raw.forces)||!raw.forces.length||raw.forces.length>32||!Array.isArray(raw.activation)||!raw.activation.length||raw.activation.length>32)throw Error("Invalid motivation template");
 const id=token(raw.id,"motivation id"),registry=new ForceRegistry(),forceIds=new Set(),channels=new Set(),metrics=new Map();
 const forces=raw.forces.map(f=>{
  plain(f,["id","channel","metric","unit","selector","tags","weight","lower","upper","scale"],"motivation force");
  for(const k of ["id","channel","metric","unit"])token(f[k],"force "+k);
  if(metrics.has(f.metric)&&metrics.get(f.metric)!==f.unit)throw Error("Incompatible metric units");
  metrics.set(f.metric,f.unit);forceIds.add(f.id);channels.add(f.channel);registry.register(f);
  // Keep the input form: normalized ForceRegistry definitions use null
  // bounds, whereas register expects omitted bounds.
  return structuredClone(f);
 });
 const seen=new Set(),activation=raw.activation.map(a=>{
  plain(a,["force","above"],"activation threshold");if(!forceIds.has(a.force)||seen.has(a.force))throw Error("Unknown or duplicate activation force");seen.add(a.force);
  return {force:a.force,above:number(a.above,0,1,"activation threshold")};
 });
 const tradeoff=raw.tradeoff??{};plain(tradeoff,["channelWeights","maxPressure"],"force tradeoff");normalizeForceTradeoff(tradeoff);
 if(Object.keys(tradeoff.channelWeights??{}).some(k=>!channels.has(k))||Object.keys(tradeoff.maxPressure??{}).some(k=>!forceIds.has(k)))throw Error("Unknown force tradeoff reference");
 return {version:1,id,forces,activation,tradeoff:structuredClone(tradeoff)};
}
function compileMotivation(raw){
 const definition=normalizeMotivation(raw),registry=new ForceRegistry();for(const f of definition.forces)registry.register(f);
 const policy=normalizeForceTradeoff(definition.tradeoff);
 function evaluate({subject,current,after}){
  const observed=registry.evaluate(subject,current),comparison=registry.compare(subject,current,after),byId=new Map(observed.forces.map(f=>[f.forceId,f]));
  // Any configured trigger may activate. A missing applicable measurement
  // is unknown rather than false and cannot authorize a candidate.
  const active=definition.activation.some(a=>{const f=byId.get(a.force);return f?.status==="known"&&f.pressure>a.above});
  const {score,reasons}=scoreForceComparison(comparison,policy);
  if(!active)reasons.unshift("no active motivation");
  return {template:definition.id,active,eligible:reasons.length===0,score,reasons,observed,comparison};
 }
 function rank({subject,current,candidates}){
  if(!Array.isArray(candidates)||candidates.length>256)throw Error("Invalid motivation candidates");
  const ids=new Set(),rows=candidates.map(c=>{const id=token(c.id,"candidate id");if(ids.has(id))throw Error("Duplicate motivation candidate");ids.add(id);return {id,...evaluate({subject,current,after:c.after})}});
  const ranked=rows.filter(x=>x.eligible).sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0));
  return {candidates:rows,selected:ranked[0]?.id??null};
 }
 return {definition,evaluate,rank};
}
export {normalizeMotivation,compileMotivation};
