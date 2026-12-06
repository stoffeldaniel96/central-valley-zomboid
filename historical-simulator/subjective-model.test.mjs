import test from "node:test";
import assert from "node:assert/strict";
import {normalizeSemanticFrame,validateSubjectiveSource,validateUtteranceSource,normalizeThoughtHypothesis} from "./subjective-model.mjs";
const frame={meaning:"perceived-support",other:2n,stance:"evaluation"},actor=1n;
const source={eventId:4,actor,kind:"reception",frame};
const rec=(kind,patch={})=>({version:1,actor,kind,frame,confidence:800000n,source:4,...patch});
test("semantic frames are typed, perspective-local and reject malformed identifiers",()=>{
 assert.deepEqual(normalizeSemanticFrame(frame),frame);assert.throws(()=>normalizeSemanticFrame({...frame,other:-1n}),/frame/);assert.throws(()=>normalizeSemanticFrame({...frame,meaning:"__proto__"}),/frame/);assert.throws(()=>normalizeSemanticFrame({...frame,objective:true}),/frame/);
});
test("memory encoding preserves the actor's frame, not an alternate interpretation",()=>{
 assert.deepEqual(validateSubjectiveSource(rec("memory-encoding"),source),rec("memory-encoding"));
 assert.throws(()=>validateSubjectiveSource(rec("memory-encoding",{frame:{...frame,meaning:"harm"}}),source),/preserve/);
 assert.throws(()=>validateSubjectiveSource(rec("memory-encoding"),{...source,actor:2n}),/owned/);
 assert.throws(()=>validateSubjectiveSource(rec("memory-encoding"),{...source,kind:"recall"}),/preserve/);
});
test("recollection can change meaning but not original referent or encoding",()=>{
 const encoding={...source,kind:"memory-encoding"},r=rec("recall",{frame:{...frame,meaning:"perceived-intrusion"},confidence:300000n});
 assert.deepEqual(validateSubjectiveSource(r,encoding),r);assert.deepEqual(encoding.frame,frame);
 assert.throws(()=>validateSubjectiveSource({...r,frame:{...r.frame,other:3n}},encoding),/referent/);
 assert.throws(()=>validateSubjectiveSource(r,source),/encoded/);
});
test("explicit thought and spoken rationale can diverge; no inferred private source",()=>{
 const thought=rec("thought",{source:null});assert.deepEqual(validateSubjectiveSource(thought,null),thought);
 const utterance={version:1,actor,frame:{...frame,meaning:"self-protection",stance:"rationale"},source:4};
 assert.deepEqual(validateUtteranceSource(utterance,{...source,kind:"thought"}),utterance);
 assert.throws(()=>validateUtteranceSource(utterance,source),/source/);
 assert.throws(()=>validateSubjectiveSource({...thought,confidence:1000001n},null),/record/);
});
test("retrospective hypotheses remain conditional, reject future and foreign evidence",()=>{
 const h={id:"possible-thought",frame:{...frame,meaning:"uncertainty"},assumptions:["The actor questioned the received meaning"],sourceEvents:[4]},ctx={actor,before:5,sources:[source]};
 const a=normalizeThoughtHypothesis(h,ctx);assert.equal(a.status,"conditional-not-recorded");assert.equal(a.classification,"retrospective-subjective-hypothesis");assert.deepEqual(normalizeThoughtHypothesis(h,ctx),a);
 assert.throws(()=>normalizeThoughtHypothesis(h,{...ctx,before:4}),/hypothesis/);
 assert.throws(()=>normalizeThoughtHypothesis(h,{...ctx,sources:[{...source,actor:2n}]}),/owned/);
 assert.throws(()=>normalizeThoughtHypothesis({...h,frame:{...frame,other:3n}},ctx),/referent/);
});
