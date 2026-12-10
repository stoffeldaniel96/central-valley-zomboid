import test from "node:test";
import assert from "node:assert/strict";
import {prospectiveExperimentSuite,runMarketExperiment,compareExperiments} from "./market-experiment.mjs";
const options={supply:true,importance:true,readiness:true};
test("recovery matrix preserves existing commitment controls and isolates staged extraction",()=>{
 const old=prospectiveExperimentSuite(options),full=prospectiveExperimentSuite({...options,stagedExtraction:true});
 assert.equal(full.specs.length,30);assert.equal(full.comparisons.length,34);
 assert.deepEqual(full.specs.slice(0,25),old.specs);assert.deepEqual(full.comparisons.slice(0,28),old.comparisons);
 const byId=new Map(full.specs.map(s=>[s.id,s]));
 for(const p of full.comparisons.slice(28)){
  const a=byId.get(p.control),b=byId.get(p.variant);
  assert.deepEqual(a.checkpoints,b.checkpoints);
  if(p.policy==="funded-return-disruption"){
   assert.deepEqual(a.market,b.market);assert.deepEqual(b.outages,[{condition:"speech",from:8n,until:12n}]);
  }else{
   assert.equal(p.policy,"staged-extraction-forecast");assert.deepEqual(a.outages,b.outages);
   assert.deepEqual(b.market,{...a.market,stagedExtraction:true});
  }
 }
 assert.throws(()=>prospectiveExperimentSuite({stagedExtraction:true}),/Invalid staged extraction matrix option/);
});
test("actual staged extraction appraisal remains physical, scoped, reconciled and replayable across an outage",()=>{
 const suite=prospectiveExperimentSuite({...options,stagedExtraction:true}),byId=new Map(suite.specs.map(s=>[s.id,s]));
 const spec=byId.get("motivated-staged-importance-readiness-outage-recovery");
 const a=runMarketExperiment(spec,{diagnostics:"recovery"}),b=runMarketExperiment(spec,{diagnostics:"recovery",budget:1,restoreAt:8n});
 assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled&&s.measurement.monetary.held===12n));
 assert.equal(a.diagnostics.mode,"recovery");assert.ok(a.diagnostics.traces.every(t=>t.kind!=="negotiation"));
 const staged=a.diagnostics.traces.filter(t=>t.kind==="extraction"&&t.stage==="staged"&&t.forecast.status==="estimated");
 assert.ok(staged.length,"expected a remembered staged supply opportunity");
 for(const t of staged){
  assert.ok(t.actor<2n);const [fund,delivery]=t.forecast.uses;
  assert.ok(delivery.delay>fund.delay);assert.deepEqual(delivery.requires,[[{use:fund.id,outcomes:[0]}]]);
  assert.ok(fund.outcomes.every(o=>!o.receive?.length));assert.ok(delivery.outcomes.every(o=>Object.keys(o.effects).length===0));
  assert.ok(t.forecast.evidence.length<=64);
 }
 const choices=a.diagnostics.traces.filter(t=>t.kind==="production"&&t.stage==="choice"&&t.recipe.startsWith("extract-")&&t.choice.opportunities?.includes("staged-delivery"));
 assert.ok(choices.length,"expected staged alternatives inside actual extraction appraisal");
 const control=runMarketExperiment(byId.get("motivated-staged-importance-readiness-outage"),{diagnostics:"recovery"});
 assert.ok(control.diagnostics.traces.every(t=>t.kind!=="extraction"||t.stage!=="staged"));
 const delta=compareExperiments(control,a).rows.at(-1);
 for(const k of ["advanced","returned","unreturned","defaulted"])assert.equal(delta.arrangedSupply[k],a.samples.at(-1).measurement.arrangedSupply[k]-control.samples.at(-1).measurement.arrangedSupply[k]);
 const plain=runMarketExperiment(spec);
 assert.deepEqual(plain.final,a.final);assert.deepEqual(plain.samples,a.samples);
});
