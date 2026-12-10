import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {readPersistentRiskContext} from "./persistent-risk-context.mjs";
import {normalizeContextualRisk,createContextualRiskCache} from "./contextual-risk.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const lot=(unit,quantity)=>({unit,quantity});
const effect=(unit,delta)=>({unit,delta});
const risk={version:1,tailBps:2000,forceWeightsBps:{food:0}};
const profile={version:1,id:"test.affect",template:"human",scope:[{start:0n,end:2n}],fields:[{id:"stress",initial:"0",operator:{version:1,id:"stress.recovery",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"4"},feedback:[{id:"strain",kind:"activity",mechanism:"test.strain",rolePrefix:"actor",operation:"impulse",amount:"1000000"}]}]};
const definition={version:1,id:"risk-test",motivation:{version:1,id:"risk-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:4,scale:4}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}},temporal:{version:2},risk};
function fixture(){
 const w=new MacroWorld({id:"contextual-risk-test",count:2n,initialState:"susceptible"}),state=new PersistentModelState(w,profile);
 const policy=normalizeContextualRisk({version:1,id:"test.risk",inputs:[{id:"stress",model:profile.id,field:"stress",sourceVersion:state.configurationKey()}],bindings:[{force:"food",terms:[{input:"stress",coefficientBps:10000}]}]},["food"]);
 const model=compileSubjectiveValuation({...definition,contextualRisk:policy});
 function read(actor){const p=readPersistentRiskContext({world:w,policy,actor,states:[state]});assert.equal(p.status,"ready");return p}
 function snapshot(actor){const p=read(actor);return {actor,subject:{template:"human",state:"susceptible",tags:[]},at:w.time,horizon:4n,holdings:[lot("note",0n)],measurements:{food:{unit:"meal",value:0}},uses:[{id:"risky",delay:1n,costs:[lot("note",1n)],outcomes:[{probabilityBps:9000,effects:{food:effect("meal",4)}},{probabilityBps:1000,effects:{}}],evidence:[]},{id:"safe",delay:1n,costs:[lot("note",1n)],outcomes:[{probabilityBps:10000,effects:{food:effect("meal",3)}}],evidence:[]}],plans:[{id:"risky-plan",uses:["risky"]},{id:"safe-plan",uses:["safe"]}],offer:{give:[],receive:[lot("note",1n)]},evidence:p.evidence,riskContext:p.context,timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}]}}}
 function strain(actor){return w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"test.strain",template:"human",state:"susceptible",ranges:[{start:actor,end:actor+1n}],reason:"Experienced strain"}).id}
 return {w,state,policy,model,read,snapshot,strain};
}
test("same external menu with different actor history changes portfolio selection and historical replay stays pinned",()=>{
 const f=fixture();const before=f.model.evaluate(f.snapshot(0n));assert.equal(before.candidate.selected.id,"risky-plan");
 const event=f.strain(0n),after=f.model.evaluate(f.snapshot(0n)),other=f.model.evaluate(f.snapshot(1n));
 assert.equal(after.effectiveRisk.forceWeightsBps.food,10000);assert.equal(after.candidate.selected.id,"safe-plan");assert.ok(after.evidence.includes(event));
 assert.equal(other.candidate.selected.id,"risky-plan");assert.equal(other.effectiveRisk.forceWeightsBps.food,0);
 assert.deepEqual(after.snapshot.uses,before.snapshot.uses);assert.deepEqual(after.snapshot.measurements,before.snapshot.measurements);
 assert.deepEqual(compileSubjectiveValuation(f.model.definition).evaluate(before.snapshot),before);
 assert.deepEqual(compileSubjectiveValuation(f.model.definition).evaluate(after.snapshot),after);
 assert.throws(()=>f.model.evaluate({...after.snapshot,actor:1n}),/scope/);
 assert.throws(()=>f.model.evaluate({...after.snapshot,evidence:[]}),/evidence/);
 f.w.advanceLifecycle(8n);
 const later=f.model.evaluate(f.snapshot(0n));assert.equal(later.effectiveRisk.forceWeightsBps.food,2500);assert.equal(later.candidate.selected.id,"risky-plan");
 assert.throws(()=>f.model.evaluate({...after.snapshot,at:8n}),/validity/);
 assert.deepEqual(f.model.evaluate(after.snapshot),after);
 const restored=MacroWorld.fromCheckpoint(f.w.checkpoint()),state=new PersistentModelState(restored,profile);
 const read=readPersistentRiskContext({world:restored,policy:f.policy,actor:0n,states:[state]});
 assert.deepEqual(read.context,later.snapshot.riskContext);
});
test("cache reuses same scoped evidence after irrelevant world event, invalidates relevant state and elapsed time",()=>{
 const f=fixture(),cache=createContextualRiskCache({maxEntries:1});
 const resolve=()=>{const p=f.read(0n);return cache.resolve(risk,f.policy,p.context,{actor:0n,at:f.w.time,evidence:p.evidence})};
 assert.equal(resolve().reused,false);f.strain(1n);assert.equal(resolve().reused,true);
 f.strain(0n);assert.equal(resolve().reused,false);assert.equal(resolve().reused,true);
 f.w.advanceLifecycle(1n);assert.equal(resolve().reused,false);
 assert.equal(cache.size(),1);
});
test("bounded source preparation, version and observation identity prevent accidental cross-context reuse",()=>{
 const f=fixture();f.strain(0n);
 const paused=readPersistentRiskContext({world:f.w,policy:f.policy,actor:0n,states:[f.state],budget:0});
 assert.equal(paused.status,"work-budget");assert.equal(paused.work,0);
 const p=f.read(0n);assert.equal(p.work,1);
 const snapshot=f.snapshot(0n);
 assert.throws(()=>f.model.evaluate({...snapshot,riskContext:{...snapshot.riskContext,observations:[{...snapshot.riskContext.observations[0],sourceVersion:"other"}]}}),/observation/);
 assert.throws(()=>f.model.evaluate({...snapshot,riskContext:{...snapshot.riskContext,observations:[]}}),/Missing contextual risk input/);
 assert.throws(()=>compileSubjectiveValuation({...definition,contextualRisk:{...f.policy,bindings:[{force:"unbound",terms:[{input:"stress",coefficientBps:1}]}]}}),/force binding/);
});

test("contextual importance changes value without changing deficit, probability or downside preference",()=>{
 const f=fixture(),{risk:unused,...base}=definition,policy={...f.policy,id:"test.importance"};
 const model=compileSubjectiveValuation({...base,minimumGain:0.95,contextualImportance:policy});
 const snapshot=actor=>{const {riskContext,...s}=f.snapshot(actor);return {...s,importanceContext:{...riskContext,policy:policy.id}}};
 const before=model.evaluate(snapshot(0n));
 assert.equal(before.effectiveImportance.food,10000);assert.equal(before.eligible,false);
 f.strain(0n);const after=model.evaluate(snapshot(0n)),other=model.evaluate(snapshot(1n));
 assert.equal(after.effectiveImportance.food,20000);assert.equal(after.eligible,true);
 assert.equal(after.score,before.score*2);assert.equal(other.score,before.score);
 assert.deepEqual(after.candidate.selected.outcomes,before.candidate.selected.outcomes);
 assert.deepEqual(after.snapshot.measurements,before.snapshot.measurements);
 assert.equal(after.candidate.selected.forces[0].pressure,before.candidate.selected.forces[0].pressure);
 assert.deepEqual(compileSubjectiveValuation(model.definition).evaluate(after.snapshot),after);
 const combined=compileSubjectiveValuation({...definition,contextualRisk:f.policy,contextualImportance:policy});
 const both=combined.evaluate({...f.snapshot(0n),importanceContext:after.snapshot.importanceContext});
 assert.equal(both.effectiveRisk.forceWeightsBps.food,10000);assert.equal(both.effectiveImportance.food,20000);
 assert.equal(both.candidate.selected.id,"safe-plan");
 assert.equal(both.score,1.5);
 f.w.advanceLifecycle(8n);
 const later=model.evaluate(snapshot(0n));assert.equal(later.effectiveImportance.food,12500);
 assert.throws(()=>model.evaluate({...after.snapshot,at:8n}),/validity/);
 assert.throws(()=>model.evaluate({...after.snapshot,actor:1n}),/scope/);
 assert.throws(()=>model.evaluate({...after.snapshot,evidence:[]}),/evidence/);
 assert.deepEqual(model.evaluate(after.snapshot),after);
});
test("decreasing importance cannot erase a hard worst-pressure limit",()=>{
 const f=fixture();f.strain(0n);
 const policy={...f.policy,id:"test.importance",bindings:[{force:"food",terms:[{input:"stress",coefficientBps:-10000}]}]};
 const model=compileSubjectiveValuation({...definition,motivation:{...definition.motivation,tradeoff:{channelWeights:{need:1},maxPressure:{food:0.2}}},contextualImportance:policy});
 const {riskContext,...s}=f.snapshot(0n),v=model.evaluate({...s,importanceContext:{...riskContext,policy:policy.id}});
 assert.equal(v.effectiveImportance.food,1000);assert.equal(v.eligible,false);
 assert.ok(v.candidate.selected.constraintFailures.includes("food"));
});
