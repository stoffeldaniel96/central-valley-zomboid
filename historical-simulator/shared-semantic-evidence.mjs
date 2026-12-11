// Shared semantic evidence is carried inside the existing authoritative event.
// This is provenance of modeled admission, not a claim of subjective experience.
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const concept=x=>typeof x==="string"&&/^[a-z0-9.-]+\/concept\/[a-z0-9._-]+$/.test(x)&&x.length<=200;
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const nat=x=>typeof x==="bigint"&&x>=0n;
const eid=x=>Number.isSafeInteger(x)&&x>0;
const same=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&b[k]===v);
function validateRecognitionEvidence(world,actor,rows){
 if(rows===null)return [];
 if(!Array.isArray(rows)||!rows.length||rows.length>128)throw Error("Invalid shared recognition evidence");
 const ids=new Set(),causes=new Set();
 for(const r of rows){
  if(!exact(r,["kind","id","known","sourceEvent","cohort"])||!["concept","capability"].includes(r.kind)||!(r.kind==="concept"?concept(r.id):token(r.id))||r.known!==true||!(r.cohort===null||token(r.cohort))||!(r.sourceEvent===null||eid(r.sourceEvent))||ids.has(r.kind+":"+r.id))throw Error("Invalid shared recognition row");
  ids.add(r.kind+":"+r.id);
  if(r.sourceEvent===null){if(r.cohort===null)throw Error("Missing recognition provenance");continue}
  if(r.cohort!==null||r.sourceEvent>world.eventCount)throw Error("Invalid recognition source");
  const e=world.events(r.sourceEvent-1,1)[0],k=e?.evidence?.semanticKnowledge;
  if(e?.id!==r.sourceEvent||e.kind!=="activity"||e.activityId!=="shared.semantic-knowledge.v1"||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||k?.actor!==actor||k.kind!==r.kind||k.id!==r.id||k.known!==true)throw Error("Recognition source is not an actor-owned grant");
  causes.add(r.sourceEvent);
 }
 return [...causes].sort((a,b)=>a-b);
}
function validateSharedAction(world,raw,{action,binding,actor,parameters}){
 if(raw===null)return {evidence:null,causes:[]};
 if(!exact(raw,["version","corpusRevision","semanticSha256","action","binding","actor","parameters","fidelity","recognition"])||raw.version!==1||! /^[a-f0-9]{40}$/.test(raw.corpusRevision)||!(raw.semanticSha256===null||typeof raw.semanticSha256==="string"&&/^[a-f0-9]{64}$/.test(raw.semanticSha256))||!concept(raw.action)||raw.action!==action||!exact(raw.binding,["id","version"])||raw.binding.id!==binding.id||raw.binding.version!==binding.version||!nat(raw.actor)||raw.actor!==actor||!exact(raw.parameters,Object.keys(parameters))||!same(raw.parameters,parameters)||raw.fidelity!=="reference-exact-person")throw Error("Invalid shared action provenance");
 const causes=validateRecognitionEvidence(world,actor,raw.recognition);
 if(raw.recognition!==null&&!raw.recognition.some(r=>r.kind==="concept"&&r.id===action))throw Error("Missing action recognition evidence");
 return {evidence:structuredClone(raw),causes};
}
export {validateSharedAction,validateRecognitionEvidence};
