// Read-only bridge to authoritative event-sourced temporal projections.
// Names are consumer-defined; the bridge owns no psychological state.
import {persistentObservation} from "./persistent-decision.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const ratio=x=>typeof x==="bigint"&&x>=0n&&x<=U;
function createPersistentEncounterBindings(world,{state,actors=[],scopes=[],syncBudget=2048}){
 if(!state?.boundTo(world)||!Array.isArray(actors)||actors.length>4096||!Array.isArray(scopes)||scopes.length>64||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000)throw Error("Invalid persistent encounter binding");
 const profile=JSON.parse(state.configurationKey()),fields=new Map(profile.fields.map(f=>[f.id,f])),people=new Map(),intervals=[];
 const scope=profile.scope.map(r=>({start:BigInt(r.start),end:BigInt(r.end)}));
 function containing(ranges,start,end){
  let lo=0,hi=ranges.length;while(lo<hi){const m=(lo+hi)>>1;if(ranges[m].end<=start)lo=m+1;else hi=m}
  const r=ranges[lo];return r&&r.start<=start&&r.end>=end?r:null;
 }
 function mappings(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||!Object.keys(raw).length||Object.keys(raw).length>64)throw Error("Invalid persistent encounter fields");
  const entries=[];
  for(const [key,b] of Object.entries(raw).sort(([a],[b])=>cmp(a,b))){
   const f=fields.get(b?.field);
   if(!token(key)||!f||f.operator.unit!=="micro-ratio"||BigInt(f.operator.min)<0n||BigInt(f.operator.max)>U||b.inverse!==undefined&&typeof b.inverse!=="boolean")throw Error("Invalid persistent encounter field");
   entries.push([key,{field:b.field,inverse:b.inverse??false}]);
  }
  return new Map(entries);
 }
 for(const a of actors){
  if(typeof a.actor!=="bigint"||a.actor<0n||a.actor>=world.total||people.has(a.actor)||!containing(scope,a.actor,a.actor+1n))throw Error("Invalid persistent encounter actor");
  people.set(a.actor,mappings(a.fields));
 }
 for(const s of scopes){
  if(!Array.isArray(s?.ranges)||!s.ranges.length||intervals.length+s.ranges.length>10000)throw Error("Invalid persistent encounter scope");
  const fs=mappings(s.fields);
  for(const r of s.ranges){
   if(typeof r?.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start||!containing(scope,r.start,r.end))throw Error("Invalid persistent encounter scope");
   intervals.push({start:r.start,end:r.end,fields:fs});
  }
 }
 intervals.sort((a,b)=>cmp(a.start,b.start));
 const compressed=[];
 for(const r of intervals){
  const last=compressed.at(-1);
  if(last&&last.end>r.start)throw Error("Overlapping persistent encounter scopes");
  if(last&&last.end===r.start&&JSON.stringify([...last.fields])===JSON.stringify([...r.fields]))last.end=r.end;
  else compressed.push({...r});
 }
 function resolve(actor){if(typeof actor!=="bigint"||actor<0n||actor>=world.total)return null;return people.get(actor)??containing(compressed,actor,actor+1n)?.fields??null}
 const names=new Set([...people.values(),...compressed.map(r=>r.fields)].flatMap(fs=>[...fs.keys()]));
 const config={version:1,projection:state.configurationKey(),syncBudget,actors:[...people].sort(([a],[b])=>cmp(a,b)).map(([actor,fs])=>({actor,fields:Object.fromEntries(fs)})),...(compressed.length?{scopes:compressed.map(r=>({start:r.start,end:r.end,fields:Object.fromEntries(r.fields)}))}:{})};
 return {boundTo:w=>w===world,configuration:()=>structuredClone(config),prepare:()=>state.sync({budget:syncBudget}).complete,
  keys:actor=>[...(resolve(actor)?.keys()??[])],
  names:()=>[...names].sort(cmp),
  stats:()=>({explicitActors:people.size,scopeIntervals:compressed.length,coveredIdentities:compressed.reduce((n,r)=>n+r.end-r.start,0n)}),
  read({actor,keys,expectedRevision}){
   if(world.revision!==expectedRevision||!Array.isArray(keys)||keys.length>64||new Set(keys).size!==keys.length||!keys.every(token))throw Error("Invalid persistent encounter read");
   const fs=resolve(actor),observations=[],values={};
   for(const key of [...keys].sort(cmp)){
    const b=fs?.get(key);if(!b)continue;
    const observation=persistentObservation({world,state,field:b.field,actor,time:world.time,expectedRevision});
    if(observation.unit!=="micro-ratio"||!ratio(observation.value))throw Error("Invalid persistent encounter ratio");
    const value=b.inverse?U-observation.value:observation.value;
    values[key]=value;observations.push({key,inverse:b.inverse,value,observation});
   }
   return {values,observations,causes:[...new Set(observations.map(o=>o.observation.anchor.event).filter(Number.isSafeInteger))].sort(cmp)};
  }
 };
}
export {createPersistentEncounterBindings};
