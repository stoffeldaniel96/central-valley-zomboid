import test from "node:test";
import assert from "node:assert/strict";
import {withCommitmentReadiness,bindCommitmentReadiness,dischargeReadiness,assessCommitmentConsumption} from "./commitment-readiness.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {prospectiveExperimentSuite,runMarketExperiment} from "./market-experiment.mjs";
const definition=withCommitmentReadiness({version:1,id:"promise-test",temporal:{version:2},minimumGain:0.1,motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"lot",channel:"need",lower:2,scale:2}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}});
const row={id:"funded",proposer:0n,recipient:1n,status:"agreed",agreementEvent:1,advanceEvent:2,lastEvent:3,terms:{from:4n,until:7n,exchange:{return:{unit:"food",quantity:1n}}}};
function context(stock=1n){return {actor:1n,subject:{template:"human",state:"susceptible",tags:[]},at:4n,horizon:1n,holdings:[{unit:"food",quantity:stock}],measurements:{food:{unit:"lot",value:2}},evidence:[],uses:[],plans:[],timeline:{checkpoints:[{delay:0n,weight:1,changes:{food:{unit:"lot",delta:-1}}},{delay:1n,weight:1,changes:{}}]}}}
test("readiness is a soft preparatory concern, not title reservation or performance",()=>{
 const first=bindCommitmentReadiness(context(),row),last=assessCommitmentConsumption({definition,context:first,unit:"food"});
 assert.equal(last.eligible,false);assert.equal(last.gain,-0.5);
 assert.deepEqual(last.snapshot.evidence,[1,2,3]);
 const surplus=assessCommitmentConsumption({definition,context:bindCommitmentReadiness(context(2n),row),unit:"food"});
 assert.equal(surplus.eligible,true);assert.equal(surplus.gain,0.5);
 const urgent={...definition,motivation:{...definition.motivation,tradeoff:{channelWeights:{need:3,preparedness:1}}}};
 assert.equal(assessCommitmentConsumption({definition:urgent,context:first,unit:"food"}).eligible,true);
 const absent=bindCommitmentReadiness(context()),discharged=dischargeReadiness(first);
 assert.deepEqual(discharged.measurements,absent.measurements);assert.deepEqual(discharged.timeline,absent.timeline);
 assert.equal(compileSubjectiveValuation(definition).evaluate({...discharged,offer:{give:[],receive:[]}}).current.selected.forces.find(f=>f.forceId==="promise-readiness").pressure,0);
 assert.throws(()=>bindCommitmentReadiness({...context(),actor:0n},row),/scope/);
 assert.throws(()=>bindCommitmentReadiness({...context(),at:7n},row),/scope/);
 assert.throws(()=>bindCommitmentReadiness(context(),{...row,advanceEvent:undefined}),/scope/);
});
test("B5 context and preparedness matrices preserve prior single-policy controls",()=>{
 const old=prospectiveExperimentSuite({supply:true}),priority=prospectiveExperimentSuite({supply:true,importance:true}),full=prospectiveExperimentSuite({supply:true,importance:true,readiness:true});
 assert.equal(priority.specs.length,21);assert.equal(priority.comparisons.length,24);
 assert.equal(full.specs.length,25);assert.equal(full.comparisons.length,28);
 assert.deepEqual(priority.specs.slice(0,18),old.specs);assert.deepEqual(full.specs.slice(0,21),priority.specs);
 assert.deepEqual(full.comparisons.slice(0,24),priority.comparisons);
 const byId=new Map(full.specs.map(s=>[s.id,s]));
 const flags={"contextual-importance":"contextualImportance","contextual-downside":"contextualPreferences","capacity-control":"capacitySufficient","commitment-readiness":"commitmentReadiness"};
 for(const p of full.comparisons.slice(19)){
  const a=byId.get(p.control),b=byId.get(p.variant);
  assert.deepEqual(a.checkpoints,b.checkpoints);
  if(p.policy==="funded-return-disruption"){assert.deepEqual(a.market,b.market);assert.deepEqual(b.outages,[{condition:"speech",from:8n,until:12n}]);continue}
  assert.deepEqual(a.outages,b.outages);
  assert.deepEqual([...new Set([...Object.keys(a.market),...Object.keys(b.market)])].filter(k=>!!a.market[k]!==!!b.market[k]),[flags[p.policy]]);
 }
});
test("importance induces actual advances and readiness enables actual return without changing minimum gain or physical rules",()=>{
 const matrix=prospectiveExperimentSuite({supply:true,importance:true,readiness:true}),byId=new Map(matrix.specs.map(s=>[s.id,s]));
 const old=runMarketExperiment(byId.get("motivated-staged-importance"),{diagnostics:true}),spec=byId.get("motivated-staged-importance-readiness");
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:8n});
 const q=old.samples.at(-1).measurement,r=a.samples.at(-1).measurement;
 assert.deepEqual(q.arrangedSupply,{advanced:2,returned:0,unreturned:2,defaulted:2});
 assert.deepEqual(r.arrangedSupply,{advanced:4,returned:4,unreturned:0,defaulted:0});
 assert.equal(r.production.completed,4);assert.equal(r.requirements.fulfilled,28);
 assert.ok([old,a].every(run=>run.samples.every(s=>s.measurement.reconciled&&s.measurement.monetary.held===12n)));
 const readiness=a.diagnostics.traces.filter(t=>t.kind==="commitment-readiness");
 assert.ok(readiness.some(t=>t.consumed&&t.gain>0));assert.ok(readiness.some(t=>!t.consumed&&t.gain<0));
 const appraisal=a.diagnostics.traces.filter(t=>t.kind==="supply-advance"&&t.stage==="proposal-appraisal");
 assert.ok(appraisal.some(t=>t.eligible&&t.gain>0.1));
 assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.diagnostics,b.diagnostics);
});

test("funded-return disruption produces genuine default rather than retroactive removal of funding",()=>{
 const matrix=prospectiveExperimentSuite({supply:true,importance:true,readiness:true,checkpoints:[4n,8n,12n,18n,24n,30n,36n]}),byId=new Map(matrix.specs.map(s=>[s.id,s]));
 const control=runMarketExperiment(byId.get("motivated-staged-importance-readiness"),{diagnostics:true});
 const disrupted=runMarketExperiment(byId.get("motivated-staged-importance-readiness-outage"),{diagnostics:true});
 const q=control.samples.at(-1).measurement,r=disrupted.samples.at(-1).measurement;
 assert.deepEqual(q.arrangedSupply,{advanced:8,returned:8,unreturned:0,defaulted:0});
 assert.deepEqual(r.arrangedSupply,{advanced:2,returned:0,unreturned:2,defaulted:2});
 assert.equal(q.requirements.fulfilled,38);assert.equal(r.requirements.fulfilled,26);
 assert.ok(control.samples.find(s=>s.at===8n).measurement.arrangedSupply.advanced>0);
 assert.deepEqual(control.samples.find(s=>s.at===8n).measurement.arrangedSupply,disrupted.samples.find(s=>s.at===8n).measurement.arrangedSupply);
 assert.ok([control,disrupted].every(run=>run.samples.every(s=>s.measurement.reconciled&&s.measurement.monetary.held===12n)));
});
