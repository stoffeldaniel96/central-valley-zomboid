import test from "node:test";
import assert from "node:assert/strict";
import {interpretExpression} from "./interpersonal-model.mjs";
import {replayInterpersonalInterpretation,verifyInterpretationSource} from "./interpersonal-evidence.mjs";
const U=1000000n,disposition={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:500000n,neuroticism:500000n};
function fixture(trust=0n){
 const actor=1n,other=0n,at=7n,model="reference.relationship",anchor=trust===0n?{value:0n,at:0n,event:null}:{value:trust,at:6n,event:4};
 const prior={actor,other,at,revision:12,model,field:"trustOffset",unit:"offset-micro-ratio",signedValue:trust,value:trust+U,anchor:{...anchor,value:anchor.value+U}};
 return {contact:{version:1,sender:other,recipient:actor,intention:"offer-support",received:interpretExpression({intention:"offer-support",trust,disposition,aware:true})},evidence:{version:1,policy:"reference.interpersonal.v1",aware:true,prior},source:{actor,other,at,model,relationship:trust===0n?null:{values:{trust},anchors:{trust:anchor}},causes:anchor.event===null?[]:[4]}};
}
test("recorded model replay does not claim historical source verification",()=>{
 const {contact,evidence}=fixture(-900000n),r=replayInterpersonalInterpretation(contact,evidence);
 assert.equal(r.classification,"verified-interpretation-model-replay");assert.equal(r.sourceVerification,"recorded-input-only");assert.equal(r.result.meaning,"perceived-intrusion");
 for(const change of [x=>x.received.meaning="perceived-support",x=>x.received.appraisal.interpretation.warmth+=1n,x=>x.recipient=2n]){
  const copy=structuredClone(contact);change(copy);assert.throws(()=>replayInterpersonalInterpretation(copy,evidence),/mismatch|input/);
 }
 const wrong=structuredClone(evidence);wrong.policy="reference.other";assert.throws(()=>replayInterpersonalInterpretation(contact,wrong),/replay/);
});
test("unaware expression is not an interpretation or memory",()=>{
 const {contact,evidence}=fixture();contact.received=null;evidence.aware=false;evidence.prior=null;
 assert.deepEqual(replayInterpersonalInterpretation(contact,evidence),{classification:"recorded-no-modeled-reception",policy:"reference.interpersonal.v1",result:null,sourceVerification:"not-applicable"});
 assert.throws(()=>replayInterpersonalInterpretation(contact,{...evidence,prior:fixture().evidence.prior}),/Unaware/);
});
test("exact pre-contact source compares directed identity, anchor, value and causal edge",()=>{
 for(const trust of [0n,-900000n,500000n]){
  const {evidence,source}=fixture(trust);assert.equal(verifyInterpretationSource(evidence.prior,source),"verified-pre-contact-projection");
  assert.throws(()=>verifyInterpretationSource(evidence.prior,{...source,at:8n}),/source mismatch/);
  assert.throws(()=>verifyInterpretationSource(evidence.prior,{...source,other:2n}),/source mismatch/);
  if(trust!==0n){assert.throws(()=>verifyInterpretationSource(evidence.prior,{...source,causes:[]}),/source mismatch/);assert.throws(()=>verifyInterpretationSource(evidence.prior,{...source,relationship:null}),/source mismatch/);}
 }
});
