import {localActivityV1} from "./local-activity.mjs";
// H5H: versioned, host-neutral authored geographic and demographic inputs.
// JSON-safe decimal strings preserve population quantities without rounding.
// Administrative totals are checks, not extra people. Only leaf populations
// allocate identities. Route and economic assumptions must name their source.
const fail=m=>{throw Error("Geography v1: "+m)};
const obj=(v,keys,where)=>{if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))fail("invalid "+where);return v};
const str=(v,k)=>{if(typeof v!=="string"||!v.trim())fail("missing "+k);return v};
const id=(v,k)=>{if(!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(str(v,k)))fail("invalid "+k);return v};
const amount=(v,k,min=0n)=>{if(typeof v==="number"&&!Number.isSafeInteger(v)||typeof v!=="number"&&typeof v!=="bigint"&&!(typeof v==="string"&&/^(0|[1-9][0-9]*)$/.test(v)))fail("invalid "+k);const n=BigInt(v);if(n<min)fail("negative/zero "+k);return n};
const arr=(v,k)=>{if(!Array.isArray(v))fail("invalid "+k);return v};
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
const unique=(items,k)=>{const m=new Map();for(const x of items){if(m.has(x.id))fail("duplicate "+k+" "+x.id);m.set(x.id,x)}return m};
function geographyV1(raw){
 obj(raw,["format","version","id","referenceDate","sources","regions","connections","policy","localActivity"],"dataset");
 if(raw.format!=="historical-geography"||raw.version!==1)fail("unsupported format/version");
 const dataset=id(raw.id,"dataset id"),referenceDate=str(raw.referenceDate,"reference date");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(referenceDate)||!Number.isFinite(Date.parse(referenceDate))||new Date(referenceDate).toISOString().slice(0,10)!==referenceDate)fail("invalid reference date");
 const sources=arr(raw.sources,"sources").map(s=>{obj(s,["id","kind","reference","description"],"source");if(!["observed","derived","assumption","synthetic"].includes(s.kind))fail("source kind");return {id:id(s.id,"source id"),kind:s.kind,reference:str(s.reference,"source reference"),description:str(s.description,"source description")}}).sort(byId);
 const sourceMap=unique(sources,"source"),source=v=>{if(!sourceMap.has(v))fail("unknown source "+v);return v};
 const regions=arr(raw.regions,"regions").map(r=>{
  obj(r,["id","parent","kind","name","population","populationSource","model","demographics"],"region");
  const out={id:id(r.id,"region id"),parent:r.parent===null?null:id(r.parent,"parent"),kind:id(r.kind,"region kind"),name:str(r.name,"region name"),population:amount(r.population,"population"),populationSource:source(r.populationSource)};
  if(out.id!=="world"&&(/^(travel|cargo|record)\./.test(out.id)||out.id==="transit"))fail("reserved region id");
  if(r.demographics!==undefined){
   const a=obj(r.demographics,["source","adults","occupiedHousing","housingUnits","groupQuarters"],"demographics");
   out.demographics={source:source(a.source)};
   for(const k of ["adults","occupiedHousing","housingUnits","groupQuarters"])out.demographics[k]=amount(a[k],k);
   if(out.demographics.adults>out.population||out.demographics.groupQuarters>out.population||out.demographics.occupiedHousing>out.demographics.housingUnits)fail("inconsistent demographics "+out.id);
  }
  if(r.model!==undefined){
   const m=obj(r.model,["source","resistant","foodWorkers","serviceWorkers","livingCapacity","initialFood","foodTarget","foodPerWorker","staffThreshold","serviceStock","serviceTarget","serviceRenewal","alertThreshold"],"leaf model");
   out.model={source:source(m.source)};
   for(const k of ["resistant","foodWorkers","serviceWorkers","livingCapacity","initialFood","foodTarget","foodPerWorker","staffThreshold","serviceStock","serviceTarget","serviceRenewal","alertThreshold"])out.model[k]=amount(m[k],k,k==="alertThreshold"?1n:0n);
   if(out.model.resistant>out.population||out.model.foodWorkers+out.model.serviceWorkers>(out.demographics?.adults??out.population)||out.model.livingCapacity<out.population||out.model.initialFood>out.model.foodTarget||out.model.serviceStock>out.model.serviceTarget||out.model.staffThreshold>out.model.serviceWorkers)fail("inconsistent model "+out.id);
  }return out;
 }).sort(byId);
 const map=unique(regions,"region"),root=map.get("world"),children=new Map(regions.map(r=>[r.id,[]]));
 if(!root||root.parent!==null||!root.population)fail("world root required");
 for(const r of regions)if(r.id!=="world"){if(!map.has(r.parent)||r.parent===r.id)fail("invalid parent "+r.id);children.get(r.parent).push(r)}
 const visited=new Set(),leaves=[];
 function visit(r){if(visited.has(r.id))fail("cycle "+r.id);visited.add(r.id);const cs=children.get(r.id);
  if(cs.length){if(r.model||cs.reduce((n,c)=>n+c.population,0n)!==r.population)fail("administrative population mismatch "+r.id);for(const c of cs)visit(c);if(r.demographics&&cs.every(c=>c.demographics))for(const k of ["adults","occupiedHousing","housingUnits","groupQuarters"])if(cs.reduce((n,c)=>n+c.demographics[k],0n)!==r.demographics[k])fail("demographic aggregate mismatch "+r.id)}
  else{if(!r.model||r.id==="world")fail("leaf model required "+r.id);leaves.push(r)}
 }
 visit(root);if(visited.size!==regions.length)fail("disconnected/cyclic regions");
 const leafIds=new Set(leaves.map(r=>r.id));
 const connections=arr(raw.connections,"connections").map(r=>{
  obj(r,["id","from","to","source","travelTicks","period","people","horde","food","foodFloor","open"],"connection");
  const out={id:id(r.id,"connection id"),from:id(r.from,"origin"),to:id(r.to,"destination"),source:source(r.source)};
  if(!leafIds.has(out.from)||!leafIds.has(out.to)||out.from===out.to||typeof r.open!=="boolean")fail("invalid directed connection "+out.id);
  for(const k of ["travelTicks","period","people","horde","food","foodFloor"])out[k]=amount(r[k],k,["travelTicks","period"].includes(k)?1n:0n);
  if(!out.people&&!out.horde&&!out.food)fail("empty connection "+out.id);
  return {...out,open:r.open}
 }).sort(byId);
 unique(connections,"connection");const edges=new Set();for(const r of connections){const k=JSON.stringify([r.from,r.to]);if(edges.has(k))fail("duplicate directed connection");edges.add(k)}
 const p=obj(raw.policy,["source","nutritionReserve","mealReserve","incubation","illness","reanimation","contactCap","biteCap"],"policy");
 const policy={source:source(p.source)};for(const k of ["nutritionReserve","mealReserve","incubation","illness","reanimation","contactCap","biteCap"])policy[k]=amount(p[k],k,["contactCap","biteCap"].includes(k)?0n:1n);
 if(policy.nutritionReserve<=1n||policy.mealReserve>policy.nutritionReserve)fail("invalid nutrition policy");
 const localActivity=raw.localActivity===undefined?undefined:localActivityV1(raw.localActivity,map,sourceMap);
 return {format:raw.format,version:1,id:dataset,referenceDate,sources,regions,connections,policy,...(localActivity===undefined?{}:{localActivity})};
}
function geographyAudit(raw){const d=geographyV1(raw),parents=new Set(d.regions.map(r=>r.parent)),leaves=d.regions.filter(r=>!parents.has(r.id)),sources=new Map(d.sources.map(s=>[s.id,s]));
 return {dataset:d.id,referenceDate:d.referenceDate,population:d.regions.find(r=>r.id==="world").population,regions:d.regions.length,leaves:leaves.length,connections:d.connections.length,populationBySource:Object.fromEntries(d.sources.map(s=>[s.id,leaves.filter(r=>r.populationSource===s.id).reduce((n,r)=>n+r.population,0n)])),assumedConnections:d.connections.filter(r=>["assumption","synthetic"].includes(sources.get(r.source).kind)).length,assumedModels:leaves.filter(r=>["assumption","synthetic"].includes(sources.get(r.model.source).kind)).length,demographicPopulation:leaves.filter(r=>r.demographics).reduce((n,r)=>n+r.population,0n),policySource:d.policy.source};
}
function stringifyGeography(raw){return JSON.stringify(geographyV1(raw),(_,v)=>typeof v==="bigint"?String(v):v,2)}
function parseGeography(text){return geographyV1(JSON.parse(text))}
export {geographyV1,geographyAudit,stringifyGeography,parseGeography};
