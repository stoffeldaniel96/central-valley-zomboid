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

test("contact-timed matrix preserves the native recovery controls and adds only contact-timing variants",()=>{
 const old=prospectiveExperimentSuite({...options,stagedExtraction:true}),full=prospectiveExperimentSuite({...options,stagedExtraction:true,contactTimedExtraction:true});
 assert.equal(full.specs.length,35);assert.equal(full.comparisons.length,40);
 assert.deepEqual(full.specs.slice(0,30),old.specs);assert.deepEqual(full.comparisons.slice(0,34),old.comparisons);
 const byId=new Map(full.specs.map(s=>[s.id,s]));
 for(const p of full.comparisons.slice(34)){
  const a=byId.get(p.control),b=byId.get(p.variant);
  assert.deepEqual(a.checkpoints,b.checkpoints);
  if(p.policy==="funded-return-disruption"){
   assert.deepEqual(a.market,b.market);assert.deepEqual(b.outages,[{condition:"speech",from:8n,until:12n}]);
  }else{
   assert.equal(p.policy,"contact-timed-extraction");
   assert.deepEqual(b.market,{...a.market,contactTimedExtraction:true});assert.deepEqual(a.outages,b.outages);
  }
 }
 assert.throws(()=>prospectiveExperimentSuite({contactTimedExtraction:true}),/Invalid contact-timed extraction matrix option/);
});
test("coupled contact-timed extraction uses the same future contact for note and raw tenders and restores exactly",()=>{
 const matrix=prospectiveExperimentSuite({...options,stagedExtraction:true,contactTimedExtraction:true});
 const spec=matrix.specs.find(s=>s.id==="motivated-staged-importance-readiness-outage-recovery-contact-timed");
 const a=runMarketExperiment(spec,{diagnostics:"recovery"}),b=runMarketExperiment(spec,{diagnostics:"recovery",budget:1,restoreAt:8n});
 assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.final,b.final);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled&&s.measurement.monetary.held===12n));
 const traces=a.diagnostics.traces,forecast=traces.filter(t=>t.kind==="extraction"&&t.stage==="contact-timed"&&t.exchanges);
 assert.ok(forecast.length);
 for(const t of forecast){
  const [note,raw]=t.exchanges;
  assert.equal(note.use.id,"trade-note");assert.equal(raw.use.id,"trade-raw");
  assert.equal(note.use.delay,1n);assert.equal(raw.use.delay,note.use.delay);
  assert.equal(t.contact.actor,t.actor);
  assert.equal(note.use.forecast.arrivalBps,raw.use.forecast.arrivalBps);
  assert.equal(note.use.forecast.arrivalBps,t.contact.probabilityBps);
  for(const x of t.exchanges){
   assert.equal(x.exchange.asOf,t.at);
   assert.equal(x.use.forecast.conditionalBps,x.exchange.probabilityBps);
   assert.ok(x.use.evidence.length<=64);
  }
 }
 const choices=traces.filter(t=>t.kind==="production"&&t.stage==="choice"&&t.recipe.startsWith("extract-"));
 assert.ok(choices.some(t=>t.choice.opportunities?.includes("trade-note")));
 assert.ok(choices.every(t=>!t.choice.opportunities?.includes("trade-immediate")));
 const alternatives=traces.filter(t=>t.kind==="extraction"&&t.stage==="alternatives");
 assert.ok(alternatives.some(t=>t.diagnostic.alternatives.some(x=>x.use==="trade-note"&&x.retain)));
 const plain=runMarketExperiment(spec);
 assert.deepEqual(a.final,plain.final);assert.deepEqual(a.samples,plain.samples);
});

test("terminal service matrix preserves all matched contact-timing controls",()=>{
 const opts={...options,stagedExtraction:true,contactTimedExtraction:true};
 const old=prospectiveExperimentSuite(opts),full=prospectiveExperimentSuite({...opts,terminalServiceExtraction:true});
 assert.equal(full.specs.length,40);assert.equal(full.comparisons.length,46);
 assert.deepEqual(full.specs.slice(0,35),old.specs);assert.deepEqual(full.comparisons.slice(0,40),old.comparisons);
 const byId=new Map(full.specs.map(s=>[s.id,s]));
 for(const p of full.comparisons.slice(40)){
  const a=byId.get(p.control),b=byId.get(p.variant);
  assert.deepEqual(a.checkpoints,b.checkpoints);
  if(p.policy==="funded-return-disruption"){
   assert.deepEqual(a.market,b.market);assert.deepEqual(b.outages,[{condition:"speech",from:8n,until:12n}]);
  }else{
   assert.equal(p.policy,"terminal-service-extraction");
   assert.deepEqual(b.market,{...a.market,terminalServiceExtraction:true});assert.deepEqual(a.outages,b.outages);
  }
 }
 assert.throws(()=>prospectiveExperimentSuite({terminalServiceExtraction:true}),/Invalid terminal service matrix option/);
});
test("terminal service is an actor-local optional forecast with deterministic coupled restoration",()=>{
 const matrix=prospectiveExperimentSuite({...options,stagedExtraction:true,contactTimedExtraction:true,terminalServiceExtraction:true});
 const spec=matrix.specs.find(s=>s.id==="motivated-staged-importance-readiness-outage-recovery-contact-timed-terminal");
 const a=runMarketExperiment(spec,{diagnostics:"recovery"}),b=runMarketExperiment(spec,{diagnostics:"recovery",budget:1,restoreAt:8n});
 assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.final,b.final);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled&&s.measurement.monetary.held===12n));
 const forecasts=a.diagnostics.traces.filter(t=>t.kind==="extraction"&&t.stage==="terminal-service");
 assert.ok(forecasts.length);
 assert.ok(forecasts.some(t=>t.forecast.options.length===2));
 for(const t of forecasts){
  assert.equal(t.forecast.contactDelay,8n);assert.equal(t.forecast.serviceDelay,9n);
  assert.equal((t.at+t.forecast.serviceDelay)%2n,0n);
  assert.equal(t.forecast.weight,1);
  assert.deepEqual(t.forecast.requirements.map(r=>[r.metric,r.quantity]),[["beans",1n],["water",1n]]);
  for(const o of t.forecast.options){assert.ok(o.evidence.length>0&&o.evidence.length<=64);assert.equal(o.receive.length,1);assert.equal(o.receive[0].quantity,1n);}
  if(t.at>=8n&&t.at<12n)assert.equal(t.forecast.options.length,0);
 }
 const reports=a.diagnostics.traces.filter(t=>t.kind==="extraction"&&t.stage==="alternatives"&&t.diagnostic.terminalService);
 assert.equal(reports.length,forecasts.length);
 for(const t of reports)for(const p of [t.diagnostic.terminalService.retain,t.diagnostic.terminalService.work].filter(Boolean)){
  assert.ok(Math.abs(p.routes.reduce((n,r)=>n+r.selectionProbability,0)-1)<1e-10);
  assert.ok(p.routes.every(r=>r.receiptProbability<=r.selectionProbability+1e-10));
  assert.ok(p.expectedService.every(s=>s.quantity>=0&&s.quantity<=1+1e-10));
 }
 const plain=runMarketExperiment(spec);
 assert.deepEqual(a.final,plain.final);assert.deepEqual(a.samples,plain.samples);
});
