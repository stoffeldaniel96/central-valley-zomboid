import test from "node:test";
import assert from "node:assert/strict";
import {interpersonalOpening,interpretExpression,referenceInterpersonalPolicy} from "./interpersonal-model.mjs";
const U=1000000n,neutral={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:500000n,neuroticism:500000n};
test("signed trust maps to bounded independent pressures and immutable hypothetical alternatives",()=>{
 for(const trust of [-U,-10001n,-10000n,0n,10000n,10001n,U]){
  const x=interpersonalOpening(trust),q=x.quantities;
  assert.equal(q.trustOffset,trust+U);assert.ok(q.affiliation>=0n&&q.protection>=0n);assert.equal(q.affiliation*q.protection,0n);
  assert.equal(q.affiliation,trust>10000n?trust-10000n:0n);assert.equal(q.protection,trust< -10000n?-trust-10000n:0n);
  assert.equal(x.graph.actions[0].delta.affiliation,-q.affiliation);assert.equal(x.graph.actions[1].delta.protection,-q.protection);
 }
 const a=referenceInterpersonalPolicy();a.motivation.forces[0].upper=1;assert.equal(referenceInterpersonalPolicy().motivation.forces[0].upper,0);
 assert.throws(()=>interpersonalOpening(U+1n),/ratio/);
});
test("identical expression diverges with receiver's trust, no awareness is no reception",()=>{
 const input={intention:"offer-support",disposition:neutral,aware:true};
 const a=interpretExpression({...input,trust:U}),b=interpretExpression({...input,trust:-U});
 assert.equal(a.meaning,"perceived-support");assert.equal(b.meaning,"perceived-intrusion");assert.ok(a.appraisal.interpretation.reliability>b.appraisal.interpretation.reliability);
 assert.equal(interpretExpression({...input,trust:U,aware:false}),null);
 assert.deepEqual(interpretExpression({...input,trust:U}),a);
});
test("receiver disposition affects interpretation; outputs satisfy relationship ratio bounds",()=>{
 const base={intention:"set-boundary",trust:0n,aware:true,disposition:neutral};
 const calm=interpretExpression({...base,disposition:{...neutral,neuroticism:0n}}),sensitive=interpretExpression({...base,disposition:{...neutral,neuroticism:U}});
 assert.ok(calm.appraisal.interpretation.threat<sensitive.appraisal.interpretation.threat);
 for(const intention of ["offer-support","set-boundary"])for(const trust of [-U,0n,U])for(const n of [0n,U]){
  const r=interpretExpression({...base,intention,trust,disposition:{...neutral,neuroticism:n,agreeableness:U-n}});
  for(const [k,v] of Object.entries(r.appraisal.interpretation))assert.ok(v>=(["warmth","reliability","competence"].includes(k)?-U:0n)&&v<=U);
 }
 assert.throws(()=>interpretExpression({...base,aware:1}),/expression/);
 assert.throws(()=>interpretExpression({...base,disposition:{...neutral,neuroticism:U+1n}}),/ratio/);
});
