import {validateRecognitionEvidence} from "./shared-semantic-evidence.mjs";
// Sparse event-backed subjective records. No global mind allocation, and no
// interpretation of arbitrary participation or engine attribution as memory.
import {projectOccurrence} from "./history-model.mjs";
import {semanticContact,commitSemanticContact} from "./relationship-reference.mjs";
import {normalizeSemanticFrame,normalizeSubjectiveRecord,validateSubjectiveSource,normalizeUtterance,validateUtteranceSource,normalizeThoughtHypothesis} from "./subjective-model.mjs";
const mechanism="reference.subjective-record.v1";
const living=new Set(["susceptible","resistant","incubating","ill"]);
const eventId=x=>Number.isSafeInteger(x)&&x>0;
const human=(w,a)=>{if(typeof a!=="bigint"||a<0n||a>=w.total||w.locate(a).template!=="human")throw Error("Invalid subjective actor");return w.locate(a)};
const frameFor=(w,f)=>{const frame=normalizeSemanticFrame(f);if(frame.other!==null)human(w,frame.other);return frame};
function eventAt(w,id){if(!eventId(id)||id>w.eventCount)throw Error("Invalid subjective source event");const e=w.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing subjective event");return e}
function chronology(e,source){if(source!==null&&(!eventId(source)||source>=e.id||!e.causes.includes(source)))throw Error("Invalid subjective source chronology")}
function rawRecord(w,e){
 if(e.kind!=="activity"||e.activityId!==mechanism)return null;
 const r=normalizeSubjectiveRecord(e.evidence?.subjectiveRecord);human(w,r.actor);frameFor(w,r.frame);
 if(e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==r.actor||e.ranges[0].end!==r.actor+1n)throw Error("Invalid subjective record participation");
 chronology(e,r.source);return r;
}
function rawUtterance(w,e,contact){
 if(!contact||e.evidence?.semanticUtterance===undefined)return null;
 const u=normalizeUtterance(e.evidence.semanticUtterance);frameFor(w,u.frame);
 if(u.actor!==contact.sender||u.frame.meaning!==contact.intention)throw Error("Invalid semantic utterance participation");
 chronology(e,u.source);return u;
}
// Immediate source lookup; each referenced event has its own independent
// provenance. No recursive traversal or arbitrary global historical evidence.
function subjectiveSource(w,e,actor){
 const r=rawRecord(w,e);if(r)return r.actor===actor?{eventId:e.id,actor,kind:r.kind,frame:r.frame}:null;
 const c=semanticContact(w,e);if(!c)return null;
 const u=rawUtterance(w,e,c);
 if(c.sender===actor)return {eventId:e.id,actor,kind:"expression",frame:u?.frame??{meaning:c.intention,other:c.recipient,stance:"intention"}};
 if(c.recipient===actor&&c.received!==null)return {eventId:e.id,actor,kind:"reception",frame:{meaning:c.received.meaning,other:c.sender,stance:"evaluation"}};
 return null;
}
const lookup=(w,actor,source)=>source===null?null:subjectiveSource(w,eventAt(w,source),actor);
function projectSubjectiveFact(w,e,actor){
 const r=rawRecord(w,e);
 if(r&&r.actor===actor){
  validateSubjectiveSource(r,lookup(w,actor,r.source));
  return {kind:"semantic-"+r.kind,classification:"committed-modeled-"+r.kind,frame:r.frame,confidence:r.confidence,sourceEvent:r.source};
 }
 const c=semanticContact(w,e),u=rawUtterance(w,e,c);
 if(u&&u.actor===actor){
  validateUtteranceSource(u,lookup(w,actor,u.source));
  return {kind:"semantic-utterance",classification:u.frame.stance==="rationale"?"committed-expressed-rationale":"committed-modeled-utterance",frame:u.frame,recipient:c.recipient,sourceEvent:u.source};
 }
 return null;
}
function commitSubjectiveRecord(w,{expectedRevision,actor,kind,frame,confidence,source=null,sharedThought=null,retrieval=null}){
 if(w.revision!==expectedRevision)throw Error("Stale subjective record");
 const p=human(w,actor);if(!living.has(p.state))throw Error("Subjective record requires living actor");
 const prior=lookup(w,actor,source);
 const record=validateSubjectiveSource({version:1,actor,kind,frame:frameFor(w,frame===undefined&&kind==="memory-encoding"?prior?.frame:frame),confidence,source},prior);
 let retrievalCauses=[];
 if(retrieval!==null){
  if(!Array.isArray(retrieval.candidates)||!retrieval.candidates.length||retrieval.candidates.length>256||new Set(retrieval.candidates.map(x=>x?.encoding)).size!==retrieval.candidates.length)throw Error("Invalid modeled recall candidates");
  for(const c of retrieval.candidates){
   const witness=eventAt(w,c.encoding),f=projectSubjectiveFact(w,witness,actor);
   if(f?.kind!=="semantic-memory-encoding"||f.confidence!==c.confidence||witness.at!==c.encodedAt||c.age!==w.time-witness.at||typeof c.score!=="bigint"||c.score<0n||c.score>f.confidence||f.frame.meaning!==c.frame?.meaning||f.frame.other!==c.frame?.other||f.frame.stance!==c.frame?.stance)throw Error("Invalid modeled recall candidate evidence");
   retrievalCauses.push(c.encoding);
  }
  const selected=retrieval.candidates[0];
  if(kind!=="recall"||retrieval.version!==1||retrieval.actor!==actor||retrieval.at!==w.time||retrieval.status!=="selected"||retrieval.selected!==source||selected.encoding!==source||selected.score!==record.confidence||selected.frame.meaning!==record.frame.meaning||selected.frame.other!==record.frame.other||selected.frame.stance!==record.frame.stance)throw Error("Invalid modeled recall selection");
 }
 let causes=retrieval===null?(source===null?[]:[source]):retrievalCauses.sort((a,b)=>a-b);
 if(sharedThought!==null){
  if(kind!=="thought"||sharedThought.version!==1||sharedThought.actor!==actor||sharedThought.meaning!==record.frame.meaning||! /^[a-f0-9]{40}$/.test(sharedThought.corpusRevision)||!(sharedThought.semanticSha256===null||typeof sharedThought.semanticSha256==="string"&&/^[a-f0-9]{64}$/.test(sharedThought.semanticSha256))||!Array.isArray(sharedThought.recognition)||sharedThought.recognition.length!==1||sharedThought.recognition[0].kind!=="concept"||sharedThought.recognition[0].id!==record.frame.meaning)throw Error("Invalid shared thought evidence");
  causes=[...new Set([...causes,...validateRecognitionEvidence(w,actor,sharedThought.recognition)])].sort((a,b)=>a-b);
 }
 return w.recordParticipation({expectedRevision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Explicit modeled subjective record",causes,evidence:{subjectiveRecord:record,...(sharedThought===null?{}:{sharedThought:structuredClone(sharedThought)}),...(retrieval===null?{}:{memoryRetrieval:structuredClone(retrieval)})}});
}
function commitSemanticUtterance(w,{expectedRevision,actor,recipient,frame,received,source=null,sharedAction=null}){
 if(w.revision!==expectedRevision)throw Error("Stale semantic utterance");
 const a=human(w,actor),b=human(w,recipient);
 if(!living.has(a.state)||!living.has(b.state)||a.region!==b.region||actor===recipient)throw Error("Utterance requires living co-located participants");
 const utterance=validateUtteranceSource({version:1,actor,frame:frameFor(w,frame),source},lookup(w,actor,source));
 return commitSemanticContact(w,{expectedRevision,sender:actor,recipient,intention:utterance.frame.meaning,received,causes:source===null?[]:[source],utteranceEvidence:utterance,sharedAction});
}
function elaborateSubjectiveThought(w,{actor,eventId:id,hypotheses}={}){
 human(w,actor);const e=eventAt(w,id),o=projectOccurrence(e);
 if(!o.roles.some(r=>r.ranges.some(x=>x.start<=actor&&actor<x.end)))throw Error("Actor did not participate in retrospective boundary");
 const known=rawRecord(w,e);if(known?.actor===actor&&known.kind==="thought")throw Error("Hypotheses cannot replace a recorded thought");
 if(!Array.isArray(hypotheses)||!hypotheses.length||hypotheses.length>8||new Set(hypotheses.map(h=>h?.id)).size!==hypotheses.length)throw Error("Invalid retrospective thought hypotheses");
 const candidates=hypotheses.map(h=>{
  if(!Array.isArray(h?.sourceEvents)||!h.sourceEvents.length||h.sourceEvents.length>8||h.sourceEvents.some(s=>!eventId(s)||s>=id))throw Error("Invalid retrospective source boundary");
  frameFor(w,h.frame);
  return normalizeThoughtHypothesis(h,{actor,before:id,sources:h.sourceEvents.map(s=>lookup(w,actor,s))});
 });
 return {actor,eventId:id,at:e.at,through:id-1,classification:"retrospective-subjective-hypotheses",candidates,limitations:["Participation does not establish conscious experience","Conditional on supplied assumptions; not recorded thoughts or recollections"]};
}
export {subjectiveSource,projectSubjectiveFact,commitSubjectiveRecord,commitSemanticUtterance,elaborateSubjectiveThought};
