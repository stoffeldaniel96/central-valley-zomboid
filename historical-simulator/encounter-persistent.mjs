// Read-only bridge to authoritative event-sourced temporal projections.
// Names are consumer-defined; the bridge owns no psychological state.
import {persistentObservation} from "./persistent-decision.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const ratio=x=>typeof x==="bigint"&&x>=0n&&x<=U;
function createPersistentEncounterBindings(world,{state,actors,syncBudget=2048}){
 if(!state?.boundTo(world)||!Array.isArray(actors)||actors.length>4096||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000)throw Error("Invalid persistent encounter binding");
 const profile=JSON.parse(state.configurationKey()),fields=new Map(profile.fields.map(f=>[f.id,f])),people=new Map();
 for(const a of actors){
  if(typeof a.actor!=="bigint"||a.actor<0n||a.actor>=world.total||people.has(a.actor)||!profile.scope.some(r=>BigInt(r.start)<=a.actor&&a.actor<BigInt(r.end))||!a.fields||typeof a.fields!=="object"||Array.isArray(a.fields)||!Object.keys(a.fields).length||Object.keys(a.fields).length>64)throw Error("Invalid persistent encounter actor");
  const entries=[];
  for(const [key,b] of Object.entries(a.fields).sort(([a],[b])=>cmp(a,b))){
   const f=fields.get(b?.field);
   if(!token(key)||!f||f.operator.unit!=="micro-ratio"||BigInt(f.operator.min)<0n||BigInt(f.operator.max)>U||b.inverse!==undefined&&typeof b.inverse!=="boolean")throw Error("Invalid persistent encounter field");
   entries.push([key,{field:b.field,inverse:b.inverse??false}]);
  }
  people.set(a.actor,new Map(entries));
 }
 const config={version:1,projection:state.configurationKey(),syncBudget,actors:[...people].sort(([a],[b])=>cmp(a,b)).map(([actor,fs])=>({actor,fields:Object.fromEntries(fs)}))};
 return {boundTo:w=>w===world,configuration:()=>structuredClone(config),prepare:()=>state.sync({budget:syncBudget}).complete,
  keys:actor=>[...(people.get(actor)?.keys()??[])],
  read({actor,keys,expectedRevision}){
   if(world.revision!==expectedRevision||!Array.isArray(keys)||keys.length>64||new Set(keys).size!==keys.length||!keys.every(token))throw Error("Invalid persistent encounter read");
   const fs=people.get(actor),observations=[],values={};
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
