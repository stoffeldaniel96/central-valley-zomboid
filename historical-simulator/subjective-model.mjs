// Semantic content is attributed to a perspective, not asserted as world truth.
const U=1000000n;
const nat=x=>typeof x==="bigint"&&x>=0n;
const id=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const semanticId=x=>id(x)||typeof x==="string"&&x.length<=200&&/^[a-z0-9.-]+\/concept\/[a-z0-9._-]+$/.test(x);
const eventId=x=>Number.isSafeInteger(x)&&x>0;
const stances=new Set(["intention","evaluation","assertion","question","rationale"]);
const kinds=new Set(["thought","memory-encoding","recall"]);
function normalizeSemanticFrame(raw){
 if(!exact(raw,["meaning","other","stance"])||!semanticId(raw.meaning)||raw.other!==null&&!nat(raw.other)||!stances.has(raw.stance))throw Error("Invalid semantic frame");
 return {meaning:raw.meaning,other:raw.other,stance:raw.stance};
}
const sameFrame=(a,b)=>a.meaning===b.meaning&&a.other===b.other&&a.stance===b.stance;
function normalizeSubjectiveRecord(raw){
 if(!exact(raw,["version","actor","kind","frame","confidence","source"])||raw.version!==1||!nat(raw.actor)||!kinds.has(raw.kind)||typeof raw.confidence!=="bigint"||raw.confidence<0n||raw.confidence>U||raw.source!==null&&!eventId(raw.source)||raw.kind!=="thought"&&raw.source===null)throw Error("Invalid subjective record");
 return {...raw,frame:normalizeSemanticFrame(raw.frame)};
}
function validateSubjectiveSource(record,source){
 const r=normalizeSubjectiveRecord(record);
 if(r.source===null){if(source!==null)throw Error("Unexpected subjective source");return r}
 if(!source||source.eventId!==r.source||source.actor!==r.actor)throw Error("Subjective source is not owned by actor");
 const f=normalizeSemanticFrame(source.frame);
 if(r.kind==="memory-encoding"&&(!["thought","expression","reception"].includes(source.kind)||!sameFrame(r.frame,f)))throw Error("Encoding must preserve a recorded subjective frame");
 if(r.kind==="recall"&&(source.kind!=="memory-encoding"||r.frame.other!==f.other))throw Error("Recall must retain the encoded referent");
 if(r.kind==="thought"&&!["thought","expression","reception","memory-encoding","recall"].includes(source.kind))throw Error("Invalid thought source");
 return r;
}
function normalizeUtterance(raw){
 if(!exact(raw,["version","actor","frame","source"])||raw.version!==1||!nat(raw.actor)||raw.source!==null&&!eventId(raw.source))throw Error("Invalid semantic utterance");
 return {...raw,frame:normalizeSemanticFrame(raw.frame)};
}
function validateUtteranceSource(raw,source){
 const u=normalizeUtterance(raw);
 if(u.source===null?source!==null:!source||source.actor!==u.actor||source.eventId!==u.source||!["thought","recall"].includes(source.kind))throw Error("Invalid utterance source");
 // A statement is not required to agree with a linked private thought.
 return u;
}
function normalizeThoughtHypothesis(raw,{actor,before,sources}){
 if(!nat(actor)||!eventId(before)||!exact(raw,["id","frame","assumptions","sourceEvents"])||!id(raw.id)||!Array.isArray(raw.assumptions)||!raw.assumptions.length||raw.assumptions.length>8||raw.assumptions.some(x=>typeof x!=="string"||!x.trim()||x.length>500)||!Array.isArray(raw.sourceEvents)||!raw.sourceEvents.length||raw.sourceEvents.length>8||new Set(raw.sourceEvents).size!==raw.sourceEvents.length||raw.sourceEvents.some(x=>!eventId(x)||x>=before)||!Array.isArray(sources)||sources.length!==raw.sourceEvents.length)throw Error("Invalid retrospective thought hypothesis");
 const frame=normalizeSemanticFrame(raw.frame);
 const rows=raw.sourceEvents.map(e=>{const row=sources.find(x=>x?.eventId===e);if(!row||row.actor!==actor)throw Error("Hypothesis source is not actor-owned");return {...row,frame:normalizeSemanticFrame(row.frame)}});
 if(!rows.some(x=>x.frame.other===frame.other))throw Error("Hypothesis referent lacks prior subjective evidence");
 return {id:raw.id,classification:"retrospective-subjective-hypothesis",frame,assumptions:[...raw.assumptions],sources:rows.map(x=>({eventId:x.eventId,kind:x.kind,frame:x.frame})),status:"conditional-not-recorded"};
}
export {normalizeSemanticFrame,normalizeSubjectiveRecord,validateSubjectiveSource,normalizeUtterance,validateUtteranceSource,normalizeThoughtHypothesis};
