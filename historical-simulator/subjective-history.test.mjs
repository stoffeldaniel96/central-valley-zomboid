import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {commitSemanticContact,DirectedRelationshipState} from "./relationship-reference.mjs";
import {subjectiveSource,projectSubjectiveFact,commitSubjectiveRecord,commitSemanticUtterance,elaborateSubjectiveThought} from "./subjective-history.mjs";
const U=1000000n,neutral={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:500000n,neuroticism:500000n};
const received={meaning:"perceived-criticism",appraisal:{intensity:U,disposition:neutral,interpretation:{warmth:-U,reliability:0n,competence:0n,harm:U,threat:0n,benefit:0n}}};
const world=()=>new MacroWorld({id:"subjective-history",count:3n,initialState:"susceptible"});
const say=(w,r=received)=>commitSemanticContact(w,{sender:0n,recipient:1n,intention:"offer-support",received:r});
const record=(w,actor,kind,source,frame,confidence=U)=>commitSubjectiveRecord(w,{expectedRevision:w.revision,actor,kind,source,frame,confidence});
const utter=(w,actor,recipient,frame,source)=>commitSemanticUtterance(w,{expectedRevision:w.revision,actor,recipient,frame,source,received});
const frame=(meaning,other=0n,stance="evaluation")=>({meaning,other,stance});
test("explicit thought and distinct spoken rationale preserve private source and actual recipient perspective",()=>{
 const w=world(),thought=record(w,1n,"thought",null,frame("want-reassurance")),speech=utter(w,1n,0n,frame("self-protection",0n,"rationale"),thought.id);
 assert.deepEqual(speech.causes,[thought.id]);assert.equal(projectSubjectiveFact(w,thought,1n).classification,"committed-modeled-thought");assert.equal(projectSubjectiveFact(w,thought,0n),null);
 assert.equal(projectSubjectiveFact(w,speech,1n).classification,"committed-expressed-rationale");assert.equal(projectSubjectiveFact(w,speech,0n),null);
 assert.deepEqual(subjectiveSource(w,speech,0n).frame,frame("perceived-criticism",1n));assert.equal(subjectiveSource(w,speech,0n).sourceEvent,undefined);
 assert.equal(subjectiveSource(w,speech,1n).frame.meaning,"self-protection");assert.equal(subjectiveSource(w,speech,2n),null);
 const state=new DirectedRelationshipState(w);state.sync();assert.equal(state.measure(0n,1n).contacts,1);assert.equal(state.measure(1n,0n),null);
});
test("encoding preserves actor meaning, recall can diverge without changing original occurrence",()=>{
 const w=world(),contact=say(w),enc=record(w,1n,"memory-encoding",contact.id),other=record(w,0n,"memory-encoding",contact.id);
 assert.deepEqual(enc.evidence.subjectiveRecord.frame,frame("perceived-criticism"));assert.deepEqual(other.evidence.subjectiveRecord.frame,frame("offer-support",1n,"intention"));
 w.advanceLifecycle(4n);const recalled=record(w,1n,"recall",enc.id,frame("perceived-support"),400000n);
 assert.equal(projectSubjectiveFact(w,recalled,1n).confidence,400000n);assert.equal(projectSubjectiveFact(w,enc,1n).frame.meaning,"perceived-criticism");assert.equal(w.events(0,1)[0].evidence.semanticContact.received.meaning,"perceived-criticism");
 const restored=MacroWorld.fromCheckpoint(w.checkpoint());assert.deepEqual(projectSubjectiveFact(restored,restored.events(recalled.id-1,1)[0],1n),projectSubjectiveFact(w,recalled,1n));
});
test("unaware contact, unrelated participation, stale writes and foreign memory are rejected without mutation",()=>{
 const w=world(),contact=say(w,null),enc=record(w,0n,"memory-encoding",contact.id),cp=w.checkpoint();
 assert.equal(subjectiveSource(w,contact,1n),null);assert.throws(()=>record(w,1n,"memory-encoding",contact.id),/frame|owned/);assert.throws(()=>record(w,2n,"recall",enc.id,frame("invented",1n)),/owned/);
 assert.throws(()=>commitSubjectiveRecord(w,{expectedRevision:w.revision+1,actor:0n,kind:"thought",frame:frame("new"),confidence:U}),/Stale/);
 assert.throws(()=>utter(w,1n,0n,frame("invented"),enc.id),/source/);assert.deepEqual(w.checkpoint(),cp);
});
test("retrospective thought is bounded by actor-owned evidence and never mutates history",()=>{
 const w=world(),c=say(w),boundary=say(w),cp=w.checkpoint(),h={id:"uncertain",frame:frame("question-support"),assumptions:["Recipient questioned intent"],sourceEvents:[c.id]};
 const a=elaborateSubjectiveThought(w,{actor:1n,eventId:boundary.id,hypotheses:[h]});assert.equal(a.candidates[0].status,"conditional-not-recorded");assert.deepEqual(elaborateSubjectiveThought(w,{actor:1n,eventId:boundary.id,hypotheses:[h]}),a);assert.deepEqual(w.checkpoint(),cp);
 assert.throws(()=>elaborateSubjectiveThought(w,{actor:1n,eventId:c.id,hypotheses:[h]}),/boundary/);assert.throws(()=>elaborateSubjectiveThought(w,{actor:2n,eventId:boundary.id,hypotheses:[h]}),/participate/);
 const thought=record(w,1n,"thought",c.id,frame("certain"));assert.throws(()=>elaborateSubjectiveThought(w,{actor:1n,eventId:thought.id,hypotheses:[h]}),/replace/);
});

test("direct semantic-contact admission rejects a foreign private source or unknown referent",()=>{
 const w=world(),t=record(w,1n,"thought",null,frame("private")),cp=w.checkpoint();
 const request={sender:0n,recipient:1n,intention:"reason",received,causes:[t.id],utteranceEvidence:{version:1,actor:0n,frame:frame("reason",1n,"rationale"),source:t.id}};
 assert.throws(()=>commitSemanticContact(w,request),/utterance source/);
 assert.throws(()=>commitSemanticContact(w,{...request,causes:[],utteranceEvidence:{...request.utteranceEvidence,source:null,frame:frame("reason",99n,"rationale")}}),/actor/);
 assert.deepEqual(w.checkpoint(),cp);
 const ordinary=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.ordinary-participation",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Ordinary activity without subjective evidence"});
 assert.equal(subjectiveSource(w,ordinary,0n),null);
 assert.throws(()=>record(w,0n,"memory-encoding",ordinary.id,frame("imagined")),/owned/);
});
