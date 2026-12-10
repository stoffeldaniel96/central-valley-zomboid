// Configurable contextual downside sensitivity. A small reference operator,
// not a universal mapping from affect to risk. Pure replay never reads world.
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const event=x=>Number.isSafeInteger(x)&&x>0;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid contextual risk contract");return x};
const bounded=(x,n)=>{if(!Array.isArray(x)||x.length>n)throw Error("Contextual risk budget exceeded");return x};
const clone=x=>structuredClone(x);
const clamp=x=>Number(x<0n?0n:x>10000n?10000n:x);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
function normalizeContextualRisk(raw,forceIds){
 plain(raw,["version","id","inputs","bindings"]);
 if(raw.version!==1||!token(raw.id))throw Error("Invalid contextual risk policy");
 const ids=new Set(),inputs=bounded(raw.inputs,16).map(x=>{
  plain(x,["id","model","field","sourceVersion"]);
  if(![x.id,x.model,x.field].every(token)||ids.has(x.id)||typeof x.sourceVersion!=="string"||!x.sourceVersion.length||x.sourceVersion.length>65536)throw Error("Invalid contextual risk input");
  ids.add(x.id);return {...x};
 }).sort((a,b)=>cmp(a.id,b.id));
 const forces=new Set(),bindings=bounded(raw.bindings,32).map(x=>{
  plain(x,["force","terms"]);
  if(!forceIds.includes(x.force)||forces.has(x.force))throw Error("Invalid contextual risk force binding");
  forces.add(x.force);const seen=new Set(),terms=bounded(x.terms,16).map(t=>{
   plain(t,["input","coefficientBps"]);
   if(!ids.has(t.input)||seen.has(t.input)||!Number.isSafeInteger(t.coefficientBps)||Math.abs(t.coefficientBps)>10000)throw Error("Invalid contextual risk coefficient");
   seen.add(t.input);return {...t};
  }).sort((a,b)=>cmp(a.input,b.input));
  if(!terms.length)throw Error("Empty contextual risk binding");return {force:x.force,terms};
 }).sort((a,b)=>cmp(a.force,b.force));
 if(!inputs.length||!bindings.length||inputs.some(i=>!bindings.some(b=>b.terms.some(t=>t.input===i.id))))throw Error("Unused contextual risk input");
 return {version:1,id:raw.id,inputs,bindings};
}
function normalizeRiskContext(policy,raw,{actor,at,evidence}){
 plain(raw,["version","policy","actor","asOf","validUntil","observations"]);
 if(raw.version!==1||raw.policy!==policy.id||raw.actor!==actor||!nat(actor)||!nat(raw.asOf)||!nat(raw.validUntil)||!nat(at)||raw.asOf>at||at>=raw.validUntil)throw Error("Invalid contextual risk scope or validity");
 const ids=new Set(),sources=new Map(policy.inputs.map(i=>[i.id,i])),observations=bounded(raw.observations,16).map(o=>{
  plain(o,["id","actor","model","field","sourceVersion","value","observedAt","validUntil","anchor"]);
  const i=sources.get(o.id);
  if(!i||ids.has(o.id)||o.actor!==actor||o.model!==i.model||o.field!==i.field||o.sourceVersion!==i.sourceVersion||typeof o.value!=="bigint"||o.value<0n||o.value>U||!nat(o.observedAt)||o.observedAt>raw.asOf||!nat(o.validUntil)||o.validUntil<raw.validUntil)throw Error("Invalid contextual risk observation");
  plain(o.anchor,["at","event","value"]);
  if(!nat(o.anchor.at)||o.anchor.at>o.observedAt||typeof o.anchor.value!=="bigint"||o.anchor.value<0n||o.anchor.value>U||o.anchor.event!==null&&(!event(o.anchor.event)||!evidence.includes(o.anchor.event)))throw Error("Missing or invalid contextual risk evidence");
  ids.add(o.id);return clone(o);
 }).sort((a,b)=>cmp(a.id,b.id));
 if(ids.size!==sources.size)throw Error("Missing contextual risk input");
 return {version:1,policy:policy.id,actor,asOf:raw.asOf,validUntil:raw.validUntil,observations};
}
function resolveContextualRisk(base,policy,context,boundary){
 const snapshot=normalizeRiskContext(policy,context,boundary),values=new Map(snapshot.observations.map(o=>[o.id,o.value]));
 const forceWeightsBps={...base.forceWeightsBps};
 for(const b of policy.bindings){
  // Signed contributions use one fixed-point sum before truncation.
  const adjustment=b.terms.reduce((n,t)=>n+values.get(t.input)*BigInt(t.coefficientBps),0n);
  forceWeightsBps[b.force]=clamp(BigInt(forceWeightsBps[b.force]??0)+adjustment/U);
 }
 return {risk:{...clone(base),forceWeightsBps},context:snapshot};
}
// Live inputs are supplied by trusted scoped readers. Never consult global
// world revision for cache identity. A reader must declare its expiry.
function createContextualRiskCache({maxEntries=128}={}){
 if(!Number.isSafeInteger(maxEntries)||maxEntries<1||maxEntries>4096)throw Error("Invalid contextual risk cache budget");
 const rows=new Map();
 return {resolve(base,policy,context,boundary){
  const normalized=normalizeRiskContext(policy,context,boundary),key=String(boundary.actor)+":"+policy.id;
  const old=rows.get(key);
  if(old&&boundary.at<old.context.validUntil&&same(old.base,base)&&same(old.policy,policy)&&same(old.context.observations,normalized.observations)){
   // A new asOf boundary remains part of the live snapshot, even when
   // the derived weights can be reused.
   rows.delete(key);rows.set(key,old);return {risk:clone(old.risk),context:normalized,reused:true};
  }
  const result=resolveContextualRisk(base,policy,normalized,boundary);
  rows.delete(key);rows.set(key,{base:clone(base),policy:clone(policy),...clone(result)});
  if(rows.size>maxEntries)rows.delete(rows.keys().next().value);
  return {...result,reused:false};
 },size:()=>rows.size};
}
export {normalizeContextualRisk,normalizeRiskContext,resolveContextualRisk,createContextualRiskCache};
