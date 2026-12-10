import test from "node:test";
import assert from "node:assert/strict";
import {prospectiveExperimentSuite,runMarketExperiment,compareProspectiveExperiments} from "./market-experiment.mjs";
import {createReferenceMarket} from "./reference-market.mjs";

test("extended supply matrix preserves original controls and changes a single policy per new comparison",()=>{
 const base=prospectiveExperimentSuite(),extended=prospectiveExperimentSuite({supply:true}),byId=new Map(extended.specs.map(s=>[s.id,s]));
 assert.equal(extended.specs.length,18);assert.equal(extended.comparisons.length,19);
 assert.deepEqual(extended.specs.slice(0,14),base.specs);assert.deepEqual(extended.comparisons.slice(0,13),base.comparisons);
 const flags={"staged-supply":"stagedSupply","capacity-control":"capacitySufficient","contextual-downside":"contextualPreferences"};
 for(const c of extended.comparisons.slice(13)){
  const a=byId.get(c.control),b=byId.get(c.variant);
  assert.deepEqual(a.checkpoints,b.checkpoints);assert.deepEqual(a.outages,b.outages);
  assert.deepEqual([...new Set([...Object.keys(a.market),...Object.keys(b.market)])].filter(k=>!!a.market[k]!==!!b.market[k]),[flags[c.policy]]);
 }
 const normal=createReferenceMarket(byId.get("motivated-contextual").market),capacity=createReferenceMarket(byId.get("motivated-capacity").market);
 assert.deepEqual(capacity.config.production.map(r=>r.sources?r:{...r,outputs:r.outputs.map(o=>({...o,quantity:2n}))}),normal.config.production);
 assert.ok(capacity.config.production.filter(r=>!r.sources).every(r=>r.outputs.every(o=>o.quantity===4n)));
});

test("capacity and staged supply controls reconcile and staged prospective appraisal replays exactly",()=>{
 const matrix=prospectiveExperimentSuite({supply:true}),byId=new Map(matrix.specs.map(s=>[s.id,s]));
 const control=runMarketExperiment(byId.get("motivated-capacity"),{diagnostics:true});
 const spec=byId.get("motivated-capacity-staged");
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:8n});
 assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.diagnostics,b.diagnostics);
 for(const run of [control,a])for(const s of run.samples){assert.ok(s.measurement.reconciled);assert.equal(s.measurement.monetary.held,12n)}
 const traces=a.diagnostics.traces.filter(t=>t.kind==="supply-advance"&&t.stage==="proposal-appraisal");
 assert.ok(traces.length);assert.ok(traces.every(t=>typeof t.eligible==="boolean"));
 for(const s of a.samples){
  const m=s.measurement.arrangedSupply;
  assert.equal(m.advanced,m.returned+m.unreturned);assert.ok(m.defaulted<=m.unreturned);
  assert.equal(s.measurement.checks.arrangedResidual,0);
 }
 assert.equal(compareProspectiveExperiments(matrix,[control,a]).length,1);
});
