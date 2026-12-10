import test from "node:test";
import assert from "node:assert/strict";
import {prospectiveExperimentSuite,runMarketExperiment} from "./market-experiment.mjs";
import {auditMarketRun} from "./market-acceptance.mjs";
const options={checkpoints:[4n,9n,13n,18n],disruption:{from:6n,until:12n},supply:true,importance:true,readiness:true,stagedExtraction:true,contactTimedExtraction:true,terminalServiceExtraction:true};
test("B6 acceptance audits actual coupled standing, capacity and terminal outcomes without an output target",()=>{
 const matrix=prospectiveExperimentSuite(options);
 for(const id of ["standing-rotated-prior","motivated-capacity-staged-importance-readiness-recovery-contact-timed-terminal","motivated-staged-importance-readiness-outage-recovery-contact-timed-terminal"]){
  const spec=matrix.specs.find(s=>s.id===id);
  assert.ok(spec);
  const result=runMarketExperiment(spec,{diagnostics:"recovery"});
  const audit=auditMarketRun(result);
  assert.equal(audit.samples,5);
  if(spec.market.terminalServiceExtraction)assert.ok(audit.terminalChoices>0);
 }
});
test("B6 extended recovery audit survives restoration at a funded post-outage boundary",()=>{
 const matrix=prospectiveExperimentSuite({...options,checkpoints:[9n,18n,27n,36n],disruption:{from:12n,until:24n}});
 const spec=matrix.specs.find(s=>s.id==="motivated-staged-importance-readiness-outage-recovery-contact-timed-terminal");
 assert.ok(spec);
 const ordinary=runMarketExperiment(spec,{diagnostics:"recovery"});
 const restored=runMarketExperiment(spec,{budget:1,restoreAt:26n,diagnostics:"recovery"});
 const a=auditMarketRun(ordinary),b=auditMarketRun(restored);
 assert.deepEqual(a,b);assert.deepEqual(ordinary.samples,restored.samples);
 assert.deepEqual(ordinary.interventions,restored.interventions);
 assert.deepEqual(ordinary.diagnostics,restored.diagnostics);
 assert.deepEqual(ordinary.final,restored.final);
});
