// Shared semantic evidence is carried inside the existing authoritative event.
// This is provenance of modeled admission, not a claim of subjective experience.
import {reportMeaning,requestMeaning,informationContext,informationSchema,projectInformationPayload} from "./information-payload.mjs";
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
// Bounded actor-owned context references for explicit expression decisions.
// Participation alone is not evidence of what another actor understood.
function validateActionContext(world,actor,ids){
 if(!Array.isArray(ids)||ids.length>64||new Set(ids).size!==ids.length||ids.some(id=>!eid(id)||id>world.eventCount))throw Error("Invalid shared action context");
 for(const id of ids){
  const e=world.events(id-1,1)[0],owned=e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===actor&&e.ranges[0].end===actor+1n;
  const l=e?.evidence?.localSignal,k=e?.evidence?.semanticKnowledge,a=e?.evidence?.sharedAction;
  const payload=owned&&e.assessment&&e.activityId==="shared.information-payload.v1"&&projectInformationPayload(world,id).actor===actor;
  const interpretation=owned&&!e.assessment&&e.activityId==="shared.local-signal.v1"&&l?.phase==="interpretation"&&l.recipient===actor;
  const grant=owned&&e.assessment&&e.activityId==="shared.semantic-knowledge.v1"&&k?.actor===actor;
  const expression=e?.kind==="interaction"&&e.interactionId==="reference.semantic-contact"&&a?.action==="cogr.common-person/concept/speak-action"&&a.actor===actor&&e.evidence.semanticContact?.sender===actor&&e.participants?.some(p=>p.id==="sender"&&p.count===1n&&p.ranges?.length===1&&p.ranges[0].start===actor&&p.ranges[0].end===actor+1n);
  if(e?.id!==id||!(interpretation||grant||expression||payload))throw Error("Shared action context is not actor-owned");
 }
 return [...ids].sort((a,b)=>a-b);
}
function validateSharedAction(world,raw,{action,binding,actor,parameters,at=world.time}){
 if(raw===null)return {evidence:null,causes:[]};
 if(!exact(raw,["version","corpusRevision","semanticSha256","action","binding","actor","parameters","fidelity","recognition",...(raw?.lifecycleStart===undefined?[]:["lifecycleStart"]),...(raw?.contextEvents===undefined?[]:["contextEvents"])])||raw.version!==1||! /^[a-f0-9]{40}$/.test(raw.corpusRevision)||!(raw.semanticSha256===null||typeof raw.semanticSha256==="string"&&/^[a-f0-9]{64}$/.test(raw.semanticSha256))||!concept(raw.action)||raw.action!==action||!exact(raw.binding,["id","version"])||raw.binding.id!==binding.id||raw.binding.version!==binding.version||!nat(raw.actor)||raw.actor!==actor||!exact(raw.parameters,Object.keys(parameters))||!same(raw.parameters,parameters)||raw.fidelity!=="reference-exact-person")throw Error("Invalid shared action provenance");
 const causes=validateRecognitionEvidence(world,actor,raw.recognition);
 if(raw.contextEvents!==undefined)causes.push(...validateActionContext(world,actor,raw.contextEvents));
 if(raw.lifecycleStart!==undefined){
  const id=raw.lifecycleStart;
  if(!eid(id)||id>world.eventCount)throw Error("Invalid sustained action cause");
  const e=world.events(id-1,1)[0],l=e?.evidence?.actionLifecycle;
  if(e?.id!==id||e.kind!=="activity"||e.activityId!=="shared.action-lifecycle.v1"||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||l?.version!==1||l.phase!=="started"||l.actor!==actor||l.action!==action||l.fidelity!==raw.fidelity||l.due!==at||!l.parameters||!same(l.parameters,parameters))throw Error("Invalid sustained action start provenance");
  causes.push(id);
 }
 const report=action==="cogr.common-person/concept/speak-action"&&[reportMeaning,requestMeaning].includes(parameters.meaning)?informationContext(world,actor,raw.contextEvents,raw.corpusRevision,parameters.meaning):null;
 if(report&&raw.recognition===null)throw Error("Report requires actor recognition evidence");
 if(raw.recognition!==null){
  const required=action==="cogr.common-person/concept/speak-action"?["concept:"+action,"concept:"+parameters.meaning,"capability:communication.speak_local"]:["concept:"+action,"capability:he.navigation.local-observation"];
  if(report)required.push(...informationSchema(report.schema,report.schemaVersion).concepts.map(id=>"concept:"+id));
  const actual=new Set(raw.recognition.map(r=>r.kind+":"+r.id));
  if(actual.size!==required.length||required.some(id=>!actual.has(id)))throw Error("Missing or incompatible action recognition evidence");
 }
 return {evidence:structuredClone(raw),causes:[...new Set(causes)].sort((a,b)=>a-b)};
}
// Explicit single-occurrence inspection; never reinterpret foreign attachments
// or infer recognition from participation. Historical grants are checked at
// their recorded causal frontier, not against the actor's present knowledge.
function projectSharedAction(world,eventId){
 if(!eid(eventId)||eventId>world.eventCount)throw Error("Invalid shared action query");
 const e=world.events(eventId-1,1)[0],raw=e?.evidence?.sharedAction;
 if(raw===undefined)return null;
 if(e.id!==eventId)throw Error("Invalid shared action event");
 let expected;
 if(e.kind==="interaction"&&e.interactionId==="reference.semantic-contact"){
  const c=e.evidence.semanticContact,u=e.evidence.semanticUtterance;
  if(!c||!u||c.received!==null||u.actor!==c.sender||u.frame.meaning!==c.intention||u.frame.other!==c.recipient||u.frame.stance!=="intention"||!["request","refusal","accept","acknowledge","report"].includes(c.intention)||!["sender","recipient"].every((role,i)=>e.participants?.some(p=>p.id===role&&p.count===1n&&p.ranges?.length===1&&p.ranges[0].start===(i?c.recipient:c.sender)&&p.ranges[0].end===p.ranges[0].start+1n)))throw Error("Invalid shared expression history");
  expected={action:"cogr.common-person/concept/speak-action",binding:{id:"he.semantic.local-expression",version:1},actor:c.sender,parameters:{actor:c.sender,recipient:c.recipient,meaning:c.intention==="report"?reportMeaning:"cogr.common-communication/concept/"+c.intention}};
 }else if(e.kind==="activity"&&e.activityId==="reference.navigation-discovery.v1"){
  const d=e.evidence.discovery,actor=e.ranges?.[0]?.start;
  if(!d||e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].end!==actor+1n)throw Error("Invalid shared observation history");
  expected={action:"cogr.common-person/concept/observe-action",binding:{id:"he.navigation.observe-local-connection",version:1},actor,parameters:{actor,node:d.node,edge:d.edge,mode:d.mode}};
 }else throw Error("Unsupported shared action authority");
 const checked=validateSharedAction(world,raw,{...expected,at:e.at});
 if(checked.causes.some(id=>id>=e.id||!e.causes.includes(id)))throw Error("Invalid historical recognition chronology");
 return {classification:"recorded-shared-action-admission",eventId:e.id,at:e.at,recognitionVerification:raw.recognition===null?"not-recorded":"grant-links-and-cohort-claims",evidence:checked.evidence};
}
function verifySharedActionRecognition(world,eventId,actorKnowledge){
 const projected=projectSharedAction(world,eventId);if(!projected)return null;
 const raw=projected.evidence;
 if(raw.recognition===null)return {...projected,recognitionVerification:"not-recorded"};
 if(!actorKnowledge?.boundTo(world)||actorKnowledge.configuration().source.revision!==raw.corpusRevision)throw Error("Incompatible historical recognition profile");
 const requirements=raw.action==="cogr.common-person/concept/speak-action"?{knowledge:[raw.action,raw.parameters.meaning],capabilities:["communication.speak_local"]}:{knowledge:[raw.action],capabilities:["he.navigation.local-observation"]};
 if([reportMeaning,requestMeaning].includes(raw.parameters.meaning)){const p=informationContext(world,raw.actor,raw.contextEvents,raw.corpusRevision,raw.parameters.meaning);if(p)requirements.knowledge.push(...informationSchema(p.schema,p.schemaVersion).concepts)}
 const reconstructed=actorKnowledge.evidenceBefore(raw.actor,eventId,requirements);
 const sorted=rows=>[...rows].sort((a,b)=>a.kind+":"+a.id<b.kind+":"+b.id?-1:a.kind+":"+a.id>b.kind+":"+b.id?1:0);
 const a=sorted(raw.recognition),b=sorted(reconstructed.rows);
 if(a.length!==b.length||a.some((r,i)=>!same(r,b[i])||!b[i].known))throw Error("Historical recognition evidence differs from reconstructed state");
 return {...projected,recognitionVerification:"reconstructed-against-configured-profile"};
}
export {validateActionContext,validateSharedAction,validateRecognitionEvidence,projectSharedAction,verifySharedActionRecognition};
