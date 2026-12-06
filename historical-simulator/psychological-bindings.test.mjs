import test from "node:test";
import assert from "node:assert/strict";
import {createBindingRegistry,compileBoundSchedule} from "./model-bindings.mjs";
import {registerPsychologicalBindings} from "./psychological-bindings.mjs";
import {compilePsychology,referencePsychologyProfile} from "./psychology-reference.mjs";
import {compileRelationship,referenceRelationshipProfile} from "./relationship-reference.mjs";
const U=1000000n,traits=["openness","conscientiousness","extraversion","agreeableness","neuroticism"],dims=["familiarity","affection","trust","respect","resentment","fear","obligation"],p=Object.fromEntries(traits.map(k=>[k,500000n]));
function fixture(options={}){const r=createBindingRegistry();registerPsychologicalBindings(r,options);r.register({id:"test.effect",version:1,kind:"effect",authority:"test",inputs:{value:"quantity"},run:()=>{}});r.seal();return r}
const run=(r,id,x)=>r.resolve({id,version:1},"operator").run(x);
test("identity-keyed dispositions and typed appraisal match reference including signed affect and explicit demands",()=>{
 const r=fixture(),m=compilePsychology(referencePsychologyProfile()),scope={seed:"seed",world:"world",actor:2n**70n},d=run(r,"psychology.dispositions",scope);
 assert.deepEqual(d,m.dispositions(scope));assert.deepEqual(run(r,"psychology.dispositions",scope),d);
 const perception={threat:800000n,control:0n,goalCongruence:-U,socialSafety:0n},biological={hunger:10000n,thirst:0n,pain:0n,fatigue:0n,aversion:0n},conflict={valueAction:0n,beliefInconsistency:0n};
 const x={...scope,...d,...perception,...biological,...conflict,occurrence:"event-1",demandMask:1n,intensity:U,...Object.fromEntries(traits.map(k=>["demand_"+k,U]))};
 const a=run(r,"psychology.appraise",x),b=m.appraise({scope,occurrence:x.occurrence,disposition:d,perception,biological,conflict,behavior:{demands:{openness:U},intensity:U}});
 for(const [k,v] of Object.entries(b.impulses))assert.equal(a[k],v);
 assert.equal(a.signal_dispositionalEffort,b.signals.dispositionalEffort);assert.equal(a.signal_cognitiveConflict,0n);assert.ok(a.valence<0n);
 assert.throws(()=>run(r,"psychology.appraise",{...x,demandMask:32n}),/demand/);
});
test("relationship update and interpretation retain signed axes and explicit no reception",()=>{
 const r=fixture(),a=run(r,"psychology.interpret-expression",{intention:"offer-support",trust:-U,aware:true,intensity:U,...p});assert.equal(a.meaning,"perceived-intrusion");assert.ok(a.warmth<0n);
 const b=run(r,"psychology.interpret-expression",{intention:"offer-support",trust:-U,aware:false,intensity:U,...p});assert.equal(b.received,false);assert.equal(b.meaning,"unreceived");
 const before=Object.fromEntries(dims.map(k=>[k,0n])),{meaning,received,...interpretation}=a;
 const result=run(r,"psychology.relationship-update",{...Object.fromEntries(dims.map(k=>["before_"+k,before[k]])),...p,...interpretation,intensity:U});
 const expected=compileRelationship(referenceRelationshipProfile()).evaluate(before,{disposition:p,intensity:U,interpretation});
 for(const k of dims){assert.equal(result["after_"+k],expected.after[k]);assert.equal(result["signal_"+k],expected.signals[k])}
});
test("configured binding fingerprint pins profile changes without altering legacy unconfigured shape",()=>{
 const raw={version:1,id:"test",inputs:{trust:"integer"},operators:[{id:"p",binding:{id:"psychology.interpersonal-pressure",version:1},args:{trust:"trust"}}],effect:{binding:{id:"test.effect",version:1},args:{value:"p.affiliation"}},tasks:[{key:"a",firstAt:0n,every:null,priority:0,inputs:{trust:100000n}}]};
 const r=fixture();assert.equal(compileBoundSchedule(raw,r).profile(),compileBoundSchedule(raw,fixture()).profile());
 const base=referencePsychologyProfile(),changed={...base,noise:"10000"};
 const a=r.resolve({id:"psychology.appraise",version:1},"operator").definition,b=fixture({psychology:changed}).resolve({id:"psychology.appraise",version:1},"operator").definition;
 assert.notEqual(a.configurationFingerprint,b.configurationFingerprint);assert.equal(r.resolve({id:"test.effect",version:1},"effect").definition.configurationFingerprint,undefined);
 const appraiseRaw={...raw,inputs:{seed:"text",world:"text",actor:"quantity"},operators:[{id:"p",binding:{id:"psychology.dispositions",version:1},args:{seed:"seed",world:"world",actor:"actor"}}],effect:{...raw.effect,args:{value:"p.openness"}},tasks:[{...raw.tasks[0],inputs:{seed:"s",world:"w",actor:1n}}]};
 assert.notEqual(compileBoundSchedule(appraiseRaw,r).profile(),compileBoundSchedule(appraiseRaw,fixture({psychology:changed})).profile());
});
test("semantic comparison distinguishes absent referent from exact identity zero",()=>{
 const r=fixture(),a={a_meaning:"doubt",a_other:0n,a_hasOther:false,a_stance:"evaluation",b_meaning:"doubt",b_other:0n,b_hasOther:true,b_stance:"evaluation"};
 assert.deepEqual(run(r,"semantic.same-frame",a),{same:false});assert.deepEqual(run(r,"semantic.same-frame",{...a,a_hasOther:true}),{same:true});assert.throws(()=>run(r,"semantic.same-frame",{...a,a_other:1n}),/referent/);
});
