// Bounded subjective production memory. This stores delivered statements,
// never consults counterpart state, and does not refresh knowledge on read.
import {normalizeProductionAdvertisements,nextAdvertisedCycle} from "./production-knowledge.mjs";
import {estimateObservedActivity} from "./contingent-experience.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const event=x=>Number.isSafeInteger(x)&&x>0;
const links=xs=>[...new Set(xs)].sort(cmp);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
function createProductionMemory({maxAge=12n,maxRoutes=64,maxReports=8}={}){
 if(!nat(maxAge)||!Number.isSafeInteger(maxRoutes)||maxRoutes<1||maxRoutes>4096||!Number.isSafeInteger(maxReports)||maxReports<1||maxReports>32)throw Error("Invalid production memory policy");
 const policy={version:1,maxAge,maxRoutes,maxReports};
 let rows=new Map();
 const key=(observer,ad)=>[observer,ad.actor,ad.region,ad.mechanism].join("@");
 function normalize(row){
  const c=row?.capability,ad=normalizeProductionAdvertisements([row?.advertisement])[0];
  if(!c||!nat(c.observer)||c.observer===ad.actor||c.actor!==ad.actor||c.mechanism!==ad.mechanism||!nat(c.observedAt)||!event(c.event)||c.delay!==nextAdvertisedCycle(ad,c.observedAt).due-c.observedAt||!same(c.input,ad.input)||!same(c.output,ad.output)||!Array.isArray(row.evidence)||row.evidence.length>64||row.evidence.some(x=>!event(x))||!row.evidence.includes(c.event)||!Array.isArray(row.observations)||row.observations.length>64)throw Error("Invalid remembered production capability");
  for(const o of row.observations){
   if(o.observer!==c.observer||o.actor!==ad.actor||o.mechanism!==ad.mechanism||!nat(o.sourceAt)||!nat(o.observedAt)||o.sourceAt>o.observedAt||o.sourceAt<ad.first+ad.duration||(o.sourceAt-ad.first-ad.duration)%ad.every!==0n||o.observedAt>c.observedAt||!event(o.event)||!["completed","failed","unknown"].includes(o.outcome)||!Array.isArray(o.causes)||o.causes.length>64||!o.causes.includes(o.event)||o.causes.some(x=>!event(x)||x>c.event))throw Error("Invalid remembered production report");
  }
  if(new Set(row.observations.map(o=>o.event)).size!==row.observations.length||new Set(row.observations.map(o=>o.sourceAt)).size!==row.observations.length)throw Error("Duplicate remembered production report");
  return structuredClone({capability:c,advertisement:ad,observations:row.observations,evidence:links(row.evidence)});
 }
 function prune(at){
  for(const [k,r] of rows)if(at-r.capability.observedAt>maxAge)rows.delete(k);
  while(rows.size>maxRoutes){
   const [k]=[...rows].sort(([ak,a],[bk,b])=>cmp(a.capability.observedAt,b.capability.observedAt)||cmp(a.capability.event,b.capability.event)||cmp(ak,bk))[0];rows.delete(k);
  }
 }
 function remember(delivered){
  const r=normalize(delivered),c=r.capability,k=key(c.observer,r.advertisement),old=rows.get(k);
  if(old&&(old.capability.observedAt>c.observedAt||old.capability.event>c.event))throw Error("Out-of-order production memory");
  const observations=new Map();
  // Changed terms invalidate previous outcome interpretation. Silence
  // or a censored report never overwrites a previously known result.
  if(old&&same(old.advertisement,r.advertisement))for(const o of old.observations)observations.set(o.sourceAt,o);
  for(const o of r.observations){
   const previous=observations.get(o.sourceAt);
   // Delivery identity can change as the speaker's observation window
   // rolls forward. The advertised due tick identifies the cycle.
   if(previous&&previous.outcome!=="unknown"&&o.outcome==="unknown")continue;
   observations.set(o.sourceAt,o);
  }
  r.observations=[...observations.values()].filter(o=>c.observedAt-o.sourceAt<=maxAge).sort((a,b)=>cmp(b.sourceAt,a.sourceAt)||cmp(b.event,a.event)).slice(0,maxReports).sort((a,b)=>cmp(a.event,b.event));
  // Keep advertisement provenance separate from retained report provenance.
  const evidence=links([...r.evidence,...r.observations.flatMap(o=>o.causes)]);
  if(evidence.length>64)throw Error("Production memory evidence budget exceeded");
  r.evidence=evidence;rows.set(k,r);prune(c.observedAt);
 }
 function recall({observer,counterpart,region,mechanism,at,prior=null}){
  if(!nat(at))throw Error("Invalid production memory time");
  const r=rows.get(key(observer,{actor:counterpart,region,mechanism}));
  if(!r||at<r.capability.observedAt||at-r.capability.observedAt>maxAge)return null;
  const observations=r.observations.filter(o=>at-o.sourceAt<=maxAge);
  const estimate=estimateObservedActivity({actor:observer,counterpart,mechanism,at,maxAge,observations,prior});
  return structuredClone({...r,observations,estimate,evidence:links([...r.evidence.filter(e=>!r.observations.some(o=>o.causes.includes(e))||e===r.capability.event),...estimate.causes])});
 }
 function checkpoint(){return structuredClone({policy,rows:[...rows].sort(([a],[b])=>cmp(a,b)).map(([,r])=>r)});}
 function restore(state,{at,before}){
  if(!same(state?.policy,policy)||!Array.isArray(state.rows)||state.rows.length>maxRoutes||!nat(at)||!event(before))throw Error("Incompatible production memory checkpoint");
  const restored=new Map();
  for(const raw of state.rows){
   const r=normalize(raw),k=key(r.capability.observer,r.advertisement);
   if(restored.has(k)||r.capability.observedAt>at||r.capability.event>=before||r.observations.length>maxReports||r.evidence.some(e=>e>=before)||r.observations.some(o=>o.causes.some(e=>e>=before)))throw Error("Invalid production memory checkpoint");
   restored.set(k,r);
  }
  rows=restored;
 }
 return {remember,recall,checkpoint,restore};
}
export {createProductionMemory};
