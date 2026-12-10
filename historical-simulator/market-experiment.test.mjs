import test from "node:test";
import assert from "node:assert/strict";
import {normalizeExperiment,runMarketExperiment,compareExperiments,referenceExperimentSuite,prospectiveExperimentSuite,compareProspectiveExperiments} from "./market-experiment.mjs";
test("experiment specification validates bounded sample times and outage intervals",()=>{
 const checkpoints=[2n,4n,6n],raw={id:"control",checkpoints};
 assert.deepEqual(normalizeExperiment(raw).checkpoints,checkpoints);
 assert.throws(()=>normalizeExperiment({...raw,checkpoints:[4n,2n]}),/Invalid experiment checkpoints/);
 assert.throws(()=>normalizeExperiment({...raw,outages:[{condition:"speech",from:2n,until:7n}]}),/Invalid experiment outage/);
 assert.throws(()=>normalizeExperiment({...raw,outages:[{condition:"speech",from:1n,until:3n},{condition:"speech",from:2n,until:4n}]}),/Overlapping/);
 assert.throws(()=>normalizeExperiment({...raw,market:{seed:false}}),/Invalid experiment specification/);
 const suite=referenceExperimentSuite();assert.equal(new Set(suite.map(s=>s.id)).size,7);for(const s of suite)normalizeExperiment(s);
});
test("actual market experiment is invariant to scheduler slicing and checkpoint restoration",()=>{
 const spec={id:"control",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true},checkpoints:[2n,4n,6n]};
 const a=runMarketExperiment(spec),b=runMarketExperiment(spec,{budget:1,restoreAt:3n});
 assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.final,b.final);assert.deepEqual(a.learning,b.learning);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));assert.equal(a.samples.at(-1).measurement.requirements.observed,24);
 assert.equal(a.samples.at(-1).measurement.extraction.completed,6);assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 assert.equal(a.samples[2].interval.requirements.observed,8);
 assert.ok(compareExperiments(a,b).rows.every(x=>x.unmet===0&&x.settled===0&&x.notesTransferred===0n));
});
test("settled-tick speech interruption suppresses exchange without blocking standing extraction",()=>{
 const spec={id:"control",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true},checkpoints:[2n,4n,6n]};
 const a=runMarketExperiment(spec),b=runMarketExperiment({...spec,id:"outage",outages:[{condition:"speech",from:2n,until:4n}]});
 assert.deepEqual(b.interventions.map(({at,value})=>({at,value})),[{at:2n,value:false},{at:4n,value:true}]);
 assert.equal(b.samples[2].interval.settled,0);assert.equal(b.samples[2].interval.extractionCompleted,2);
 assert.equal(b.samples.at(-1).measurement.extraction.completed,a.samples.at(-1).measurement.extraction.completed);
 assert.equal(b.samples.at(-1).measurement.requirements.observed,24);
 assert.ok(b.samples.every(s=>s.measurement.reconciled));
 const delta=compareExperiments(a,b);assert.equal(delta.rows.at(-1).extractionCompleted,0);
});

test("decision diagnostics retain appraisals without changing authoritative execution",()=>{
 const spec={id:"trace",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true},checkpoints:[2n,4n,6n]};
 const a=runMarketExperiment(spec),b=runMarketExperiment(spec,{diagnostics:true}),c=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:4n});
 const {diagnostics,...report}=b;
 assert.deepEqual(report,a);assert.deepEqual(c.diagnostics,diagnostics);assert.deepEqual(c.final,a.final);
 assert.equal(diagnostics.version,1);
 assert.ok(diagnostics.traces.some(t=>t.kind==="negotiation"&&t.stage==="menu"));
 assert.ok(diagnostics.traces.some(t=>t.kind==="negotiation"&&t.stage==="search"&&t.candidates.length));
 assert.ok(diagnostics.traces.some(t=>t.kind==="negotiation"&&t.stage==="received"));
 assert.ok(diagnostics.traces.some(t=>t.kind==="production"&&t.stage==="blocked"));
 assert.ok(diagnostics.traces.some(t=>t.kind==="production"&&t.stage==="choice"));
 assert.throws(()=>runMarketExperiment(spec,{diagnostics:"yes"}),/Invalid experiment diagnostics policy/);
});

test("rotated reference market exposes both raw suppliers to compatible manufacturers",()=>{
 const spec={id:"rotated",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true},checkpoints:[2n,4n,6n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:4n});
 assert.deepEqual(a.diagnostics,b.diagnostics);assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);
 const contacts=a.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu");
 for(const [actor,other] of [[0n,3n],[1n,2n],[0n,2n],[1n,3n]])assert.ok(contacts.some(t=>t.actor===actor&&t.other===other&&t.at%2n===0n),"missing available counterpart "+actor+"/"+other);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));
});

test("production knowledge diagnostic follows directed contacts and replays without changing the economy",()=>{
 const spec={id:"knowledge",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true},checkpoints:[4n,8n,12n]};
 const control=runMarketExperiment(spec);
 const known={...spec,market:{...spec.market,productionKnowledge:true}};
 const a=runMarketExperiment(known,{diagnostics:true}),b=runMarketExperiment(known,{diagnostics:true,budget:1,restoreAt:8n});
 assert.deepEqual(a.samples,control.samples);assert.deepEqual(a.final.world,control.final.world);
 assert.deepEqual(a.diagnostics,b.diagnostics);assert.deepEqual(a.final,b.final);
 const menus=a.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu"&&t.knowledge?.length);
 assert.ok(menus.length);
 assert.ok(menus.every(t=>t.actor<2n&&t.knowledge.every(k=>k.capability.observer===t.actor&&k.capability.actor===t.other&&k.capability.event===t.encounter)));
 assert.ok(menus.some(t=>t.knowledge.some(k=>k.estimate.probabilityBps===null)));
 assert.ok(menus.some(t=>t.knowledge.some(k=>k.observations.some(o=>o.outcome==="completed"))),"expected a communicated completed cycle after raw delivery");
});

test("contingent market experiment preserves controls, scope and checkpoint parity without target tuning",()=>{
 const spec={id:"contingent",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,productionKnowledge:true,contingentSupply:true,contingentPrior:true},checkpoints:[4n,8n,12n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:8n});
 assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.final,b.final);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 const menus=a.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu"&&t.opportunityForecast);
 assert.ok(menus.length);
 const estimates=menus.filter(t=>t.opportunityForecast.status==="estimated");
 assert.ok(estimates.length,"expected at least one bounded contingent opportunity");
 for(const t of estimates){
  const f=t.opportunityForecast;
  assert.equal(f.production.actor,t.actor);assert.equal(f.production.counterpart,t.other);
  assert.equal(f.externalActivity.offer.counterpart,t.other);
  assert.ok(f.externalActivity.delay<f.use.delay&&f.use.delay<t.context.horizon);
  assert.ok(t.context.plans.some(p=>p.id.startsWith("contingent.")));
  assert.ok(t.context.plans.some(p=>p.id.startsWith("plan.")));
  assert.ok(f.evidence.every(e=>t.context.evidence.includes(e)));
 }
});

test("six-tick negotiation horizon extends actual consumption and preserves bounded replay",()=>{
 const spec={id:"long-planning",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,productionKnowledge:true,contingentSupply:true,contingentPrior:true,extendedNegotiationHorizon:true},checkpoints:[4n,8n,12n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:8n});
 assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.final,b.final);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 const menus=a.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu");
 assert.ok(menus.length);
 for(const t of menus){
  assert.equal(t.context.horizon,6n);
  for(const unit of ["beans","water"]){
   const uses=t.context.uses.filter(u=>u.id.startsWith("consume-"+unit+"-"));
   const next=2n-t.at%2n;
   assert.deepEqual(uses.map(u=>u.delay).sort((a,b)=>a<b?-1:a>b?1:0),[next,next+2n,next+4n]);
  }
  assert.ok(t.context.plans.length<=512);assert.ok(t.context.plans.every(p=>p.uses.length<=8));
 }
 assert.ok(menus.some(t=>t.opportunityForecast?.contacts?.some(c=>c.delay>=4n)));
 const production=a.diagnostics.traces.filter(t=>t.kind==="production"&&t.stage==="choice"&&t.choice?.snapshot);
 assert.ok(production.every(t=>t.choice.snapshot.horizon===4n));
});

test("physical ordinary purchase policy is explicit, conserves resources and replays the coupled market",()=>{
 const spec={id:"physical-purchase",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,physicalPurchaseForecast:true},checkpoints:[2n,4n,6n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:4n});
 assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.final,b.final);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 const purchases=a.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu").flatMap(t=>t.context.uses.filter(u=>u.id.startsWith("exchange-")));
 assert.ok(purchases.length);
 for(const u of purchases){
  const unit=u.id.slice("exchange-".length).split(".")[0];
  assert.deepEqual(u.costs,[{unit:"note",quantity:1n}]);
  assert.ok(u.outcomes.every(o=>Object.keys(o.effects).length===0));
  const p=Math.floor(u.forecast.arrivalBps*u.forecast.conditionalBps/10000);
  if(p)assert.deepEqual(u.outcomes[0].receive,[{unit,quantity:1n}]);
  if(p<10000){assert.deepEqual(u.outcomes.at(-1).costs,[]);assert.deepEqual(u.outcomes.at(-1).receive,[])}
 }
 const legacy=runMarketExperiment({...spec,market:{...spec.market,physicalPurchaseForecast:false}},{diagnostics:true});
 const old=legacy.diagnostics.traces.find(t=>t.kind==="negotiation"&&t.stage==="menu");
 assert.ok(old.context.uses.some(u=>u.id.startsWith("exchange-")&&u.outcomes.some(o=>Object.keys(o.effects).length)));
 assert.throws(()=>runMarketExperiment({...spec,market:{...spec.market,prospectiveService:false}}),/Invalid physical purchase forecast policy/);
});

test("observed ordinary purchase forecasts retain unknown availability and replay with contingent alternatives",()=>{
 const spec={id:"observed-purchase",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,physicalPurchaseForecast:true,observedPurchaseForecast:true,purchaseContactPrior:true,productionKnowledge:true,contingentSupply:true,contingentPrior:true,extendedNegotiationHorizon:true},checkpoints:[2n,4n,6n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:4n});
 assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 const menus=a.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu");
 assert.ok(menus.length);
 let estimated=0;
 for(const t of menus){
  assert.ok(t.purchaseForecasts.length);
  for(const d of t.purchaseForecasts){
   const u=t.context.uses.find(u=>u.id==="exchange-"+d.unit+".0");
   assert.ok(u);assert.ok(u.outcomes.every(o=>Object.keys(o.effects).length===0));
   assert.ok(d.candidates.every(c=>c.availability.status==="unknown"&&c.exchange.actor===t.actor&&c.exchange.counterpart===c.counterpart&&c.anchorAt<=t.at));
   if(d.status==="estimated"){
    estimated++;
    assert.equal(u.delay,d.selected.delay);
    assert.equal(u.outcomes[0].probabilityBps,d.selected.probabilityBps);
    assert.deepEqual(u.outcomes[0].receive,[{unit:d.unit,quantity:1n}]);
    assert.ok(u.delay<t.context.horizon);
   }
  }
 }
 assert.ok(estimated);
 assert.throws(()=>runMarketExperiment({...spec,market:{...spec.market,physicalPurchaseForecast:false}}),/Invalid observed purchase forecast policy/);
});

test("long extraction chain policy adds conditional opportunities without mutating resources or breaking replay",()=>{
 const market={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,extractionChoice:true,extendedExtractionHorizon:true,contingentExtraction:true};
 const spec={id:"extraction-chain",market,checkpoints:[2n,4n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:2n});
 assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));
 assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 const traces=a.diagnostics.traces.filter(t=>t.kind==="extraction"&&t.stage==="chain");
 assert.ok(traces.length);
 for(const t of traces){
  const f=t.forecast;
  assert.equal(f.status,"estimated");
  assert.equal(f.uses.length,2);
  assert.equal(f.externalActivities.length,1);
  const stage=f.externalActivities[0];
  assert.notEqual(stage.actor,t.actor);
  assert.deepEqual(stage.requires,[[{kind:"activity",id:"upstream-sale",outcomes:[0]}]]);
  assert.deepEqual(f.uses[1].requiresExternal,[[{kind:"external",id:stage.id,outcomes:[0]}]]);
 }
 const long=runMarketExperiment({...spec,market:{...market,contingentExtraction:false}},{diagnostics:true});
 assert.ok(long.samples.every(s=>s.measurement.reconciled));
 assert.ok(!long.diagnostics.traces.some(t=>t.kind==="extraction"&&t.stage==="chain"));
 assert.throws(()=>runMarketExperiment({...spec,market:{...market,extendedExtractionHorizon:false}}),/Invalid extraction chain policy/);
});

test("remembered production policy uses earlier communicated capability and restores subjective memory",()=>{
 const market={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,extractionChoice:true,extendedExtractionHorizon:true,contingentExtraction:true,productionKnowledge:true,rememberedProduction:true};
 const spec={id:"remembered-production",market,checkpoints:[2n,4n,6n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:2n});
 assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.diagnostics,b.diagnostics);
 assert.ok(a.samples.every(s=>s.measurement.reconciled));
 const traces=a.diagnostics.traces.filter(t=>t.kind==="extraction"&&t.stage==="chain");
 assert.ok(traces.some(t=>t.forecast.status==="unknown"&&t.forecast.reason==="no fresh communicated capability"));
 const remembered=traces.filter(t=>t.remembered);
 assert.ok(remembered.length);
 for(const t of remembered){
  assert.equal(t.remembered.capability.observer,t.actor);
  assert.ok(t.remembered.capability.observedAt<t.at);
  assert.equal(t.remembered.estimate.asOf,t.at);
  assert.ok(t.remembered.evidence.every(e=>t.forecast.evidence.includes(e)));
 }
 assert.throws(()=>runMarketExperiment({...spec,market:{...market,productionKnowledge:false}}),/Invalid remembered production policy/);
});


test("contextual preference policy binds actor-specific decaying experience across the real coupled market and preserves replay",()=>{
 const market={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,extractionChoice:true,extendedExtractionHorizon:true,contingentExtraction:true,productionKnowledge:true,rememberedProduction:true,physicalPurchaseForecast:true,observedPurchaseForecast:true,purchaseContactPrior:true,activeContactSearch:true,contextualPreferences:true};
 const spec={id:"contextual-market",market,checkpoints:[4n,8n,12n,18n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:8n});
 assert.deepEqual(a.final,b.final);assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.diagnostics,b.diagnostics);
 const control=runMarketExperiment({...spec,market:{...market,contextualPreferences:false}},{diagnostics:true});
 assert.ok(a.samples.every(s=>s.measurement.reconciled));assert.ok(control.samples.every(s=>s.measurement.reconciled));
 assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 const menus=a.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu");
 assert.ok(menus.some(t=>t.context.riskContext.observations.some(o=>o.value>0n)));
 assert.ok(menus.some(t=>t.context.riskContext.observations.every(o=>o.value===0n)));
 for(const t of menus){
  const c=t.context.riskContext;assert.equal(c.actor,t.actor);assert.equal(c.asOf,t.at);assert.equal(c.validUntil,t.at+1n);
  assert.ok(c.observations.every(o=>o.actor===t.actor&&o.observedAt===t.at&&(o.anchor.event===null||t.context.evidence.includes(o.anchor.event))));
 }
 assert.ok(control.diagnostics.traces.filter(t=>t.kind==="negotiation"&&t.stage==="menu").every(t=>!t.context.riskContext));
 const appraisals=a.diagnostics.traces.filter(t=>t.kind==="market-contact");
 assert.ok(appraisals.some(t=>t.candidates.length));
 assert.ok(appraisals.every(t=>t.chosen===null||t.candidates.some(c=>c.eligible&&c.gain>0)));
 assert.throws(()=>runMarketExperiment({...spec,market:{...market,prospectiveService:false}}),/policy/);
});


test("B6 comparison matrix pins independent policy contrasts and preserves separate standing controls",()=>{
 const matrix=prospectiveExperimentSuite(),byId=new Map(matrix.specs.map(s=>[s.id,s]));
 assert.equal(byId.size,14);assert.equal(matrix.comparisons.length,13);
 const flags={"motivated-extraction":"extractionChoice","contingent-contact-prior":"contingentPrior","physical-receipt":"physicalPurchaseForecast","observed-contact-and-exchange":"observedPurchaseForecast","ordinary-contact-prior":"purchaseContactPrior","extraction-horizon":"extendedExtractionHorizon","contingent-extraction":"contingentExtraction","remembered-capability":"rememberedProduction","directed-acquisition":"activeContactSearch","contextual-downside":"contextualPreferences"};
 for(const s of matrix.specs)normalizeExperiment(s);
 for(const p of matrix.comparisons){
  const a=byId.get(p.control),b=byId.get(p.variant);
  assert.deepEqual(a.checkpoints,b.checkpoints);
  const changed=[...new Set([...Object.keys(a.market),...Object.keys(b.market)])].filter(k=>!!a.market[k]!==!!b.market[k]);
  if(p.policy==="speech-disruption"){assert.deepEqual(changed,[]);assert.equal(b.outages.length,1)}
  else{assert.deepEqual(changed,[flags[p.policy]]);assert.deepEqual(a.outages,b.outages)}
 }
 const measurement={requirements:{fulfilled:1,unmet:0},settlements:{settled:1},monetary:{transferred:0n},production:{completed:0},extraction:{completed:0},recovery:{completed:0}};
 const report=id=>({spec:{id},samples:[{at:4n,measurement}]});
 const compared=compareProspectiveExperiments(matrix,[report("motivated-contextual"),report("motivated-directed"),report("standing-rotated-prior")]);
 assert.equal(compared.length,1);assert.equal(compared[0].policy,"contextual-downside");assert.equal(compared[0].control,"motivated-directed");
 assert.throws(()=>compareProspectiveExperiments(matrix,[report("motivated-contextual"),report("motivated-contextual")]),/Duplicate/);
 assert.equal(prospectiveExperimentSuite({disruption:null}).specs.length,13);
});
