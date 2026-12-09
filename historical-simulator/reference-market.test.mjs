import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {createReferenceMarket} from "./reference-market.mjs";
import {assessProduction} from "./production-valuation.mjs";
import {projectOccurrence} from "./history-model.mjs";
const consumption="economy.physical-consumption.v1";
const restore=m=>{const copy=createReferenceMarket({world:MacroWorld.fromCheckpoint(m.world.checkpoint()),config:m.config,seed:false,learning:m.learning,generalization:m.generalization,variedQuantities:m.variedQuantities,discoverQuotes:m.discoverQuotes,temporal:m.temporal,productive:m.productive,productionChoice:m.productionChoice,productionLearning:m.productionLearning,upstream:m.upstream,sourcing:m.sourcing,extractionChoice:m.extractionChoice,renewable:m.renewable,renewalBudget:m.renewalBudget,effort:m.effort,effortChoice:m.effortChoice,prospectiveService:m.prospectiveService});copy.scheduler.restoreCheckpoint(m.scheduler.checkpoint());return copy};
const advance=(m,t,budget)=>{while(!m.scheduler.advance(t,budget===undefined?{}:{budget}).complete){}};
const isolate=m=>m.world.transferRanges({expectedRevision:m.world.revision,from:"market",to:"isolated",template:"human",state:"susceptible",ranges:[{start:3n,end:4n}],reason:"supplier isolation"});
test("physical consumption debits title and custody, conserves with a typed boundary and rejects invalid requests",()=>{
 const m=createReferenceMarket(),{world:w,ledger:l}=m;
 const command=q=>l.consumePhysical(q,{expectedRevision:w.revision});
 const r=command({actor:0n,account:"beans.0",quantity:1n,assent:true});
 assert.equal(l.account("beans.0").balance,2n);assert.equal(l.account("beans.boundary").balance,-10n);
 assert.equal(l.custodyState({kind:"account",id:"beans.0"}).lots[0].amount,2n);
 assert.equal(projectOccurrence(w.events(r.eventId-1,1)[0]).effects.filter(x=>x.kind==="account-posting").length,2);
 const count=w.eventCount;
 assert.throws(()=>command({actor:0n,account:"note.0",quantity:1n,assent:true}),/Invalid physical consumption request/);
 assert.throws(()=>command({actor:1n,account:"beans.0",quantity:1n,assent:true}),/Invalid physical consumption request/);
 assert.throws(()=>command({actor:0n,account:"beans.0",quantity:3n,assent:true}),/Invalid physical consumption request/);
 assert.throws(()=>command({actor:0n,account:"beans.0",quantity:1n,assent:false}),/Invalid physical consumption request/);
 assert.equal(w.eventCount,count);
 l.moveCustody({action:"handoff",asset:{kind:"account",id:"beans.0"},actor:0n,recipient:1n,amount:2n},{expectedRevision:w.revision});
 assert.throws(()=>command({actor:0n,account:"beans.0",quantity:1n,assent:true}),/Insufficient physical custody/);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),m.config).stats(),l.stats());
 const bad=w.checkpoint();bad.events[r.eventId-1].evidence.postings[0].delta=99n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),m.config).stats(),/Physical consumption replay mismatch/);
});
test("closed market autonomously produces cash and barter trades, consumes finite resources and conserves all units",()=>{
 const m=createReferenceMarket();advance(m,1n);let s=m.summary();assert.equal(s.settled,2);assert.equal(s.barter,2);assert.equal(s.monetary,0);
 advance(m,2n);s=m.summary();assert.equal(s.monetary,2);assert.equal(s.supplierTrades,1);assert.equal(s.unmet,0);
 assert.equal(m.experience.estimate(0n,"buy-water",1n).probabilityBps,6666);
 assert.equal(m.experience.estimate(1n,"buy-beans",1n).price.median,1n);
 assert.equal(m.experience.estimate(3n,"buy-water",1n).directSamples,0);
 advance(m,8n);s=m.summary();assert.equal(s.settled,6);assert.equal(s.monetary,2);assert.equal(s.barter,4);assert.equal(s.supplierTrades,2);assert.deepEqual(s.consumed,{beans:11n,water:11n});assert.equal(s.unmet,10);
 assert.ok(s.conservation.every(u=>u.held+u.boundary===0n));assert.equal(s.conservation.find(u=>u.unit==="note").held,12n);
 assert.ok(s.holdings.every(h=>h.assets.beans===0n&&h.assets.water===0n));assert.equal(m.world.events().filter(e=>e.activityId===consumption).length,22);
});
test("supplier isolation changes allocation and actual fulfillment without altering nominal money or forcing prices",()=>{
 const a=createReferenceMarket();advance(a,2n);const b=restore(a);isolate(b);
 advance(a,8n);advance(b,8n);const x=a.summary(),y=b.summary();
 assert.equal(x.settled,6);assert.equal(y.settled,5);assert.equal(x.unmet,10);assert.equal(y.unmet,12);
 assert.deepEqual(y.consumed,{beans:10n,water:10n});assert.equal(y.holdings[3].assets.beans,1n);assert.equal(y.holdings[2].assets.water,1n);
 assert.equal(x.conservation.find(u=>u.unit==="note").held,y.conservation.find(u=>u.unit==="note").held);
 assert.ok(y.conservation.every(u=>u.held+u.boundary===0n));
 const lost=b.world.events().filter(e=>e.interactionId==="economy.settlement.v1"&&e.at>2n&&e.evidence.actors.includes(3n));assert.equal(lost.length,0);
});
test("pending negotiations and consumption resume deterministically across checkpoint and budget slicing",()=>{
 const a=createReferenceMarket();let n=0;
 while(!a.world.events().some(e=>e.evidence?.negotiation?.action==="propose")){a.scheduler.advance(1n,{budget:1});assert.ok(++n<30)}
 const b=restore(a);advance(a,8n);advance(b,8n,1);
 assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.deepEqual(a.summary(),b.summary());
});

test("control and adaptive market variants preserve conservation, and learning forecasts are replayable",()=>{
 const control=createReferenceMarket(),adaptive=createReferenceMarket({learning:true});
 advance(control,8n);advance(adaptive,8n);
 const c=control.learningSummary(),a=adaptive.learningSummary();
 assert.equal(c.enabled,false);assert.equal(c.learned,0);assert.equal(c.audit.verified,0);
 assert.equal(a.enabled,true);assert.ok(a.choices>0);assert.equal(a.learned,a.choices);assert.equal(a.audit.verified,a.choices);assert.equal(a.audit.legacy,0);assert.equal(a.audit.otherPolicy,0);
 assert.ok(a.experienceDriven<=a.choices);assert.ok(a.changedRanking<=a.experienceDriven);
 for(const m of [control,adaptive]){
  const s=m.summary();assert.ok(s.conservation.every(u=>u.held+u.boundary===0n));
  assert.equal(s.conservation.find(u=>u.unit==="note").held,12n);
  assert.ok(s.consumed.beans<=11n&&s.consumed.water<=11n);
 }
 assert.deepEqual(restore(adaptive).learningSummary(),a);
});
test("adaptive market checkpoint, activation budgets and supply disruption retain historical learning evidence",()=>{
 const a=createReferenceMarket({learning:true});advance(a,2n);const b=restore(a),disrupted=restore(a);
 isolate(disrupted);advance(a,8n);advance(b,8n,1);advance(disrupted,8n,1);
 assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
 assert.deepEqual(a.summary(),b.summary());assert.deepEqual(a.learningSummary(),b.learningSummary());
 assert.equal(disrupted.learningSummary().audit.verified,disrupted.learningSummary().choices);
 assert.ok(disrupted.summary().conservation.every(u=>u.held+u.boundary===0n));
 assert.equal(disrupted.summary().conservation.find(u=>u.unit==="note").held,12n);
 const wrong=createReferenceMarket({world:MacroWorld.fromCheckpoint(a.world.checkpoint()),config:a.config,seed:false,learning:false});
 assert.throws(()=>wrong.scheduler.restoreCheckpoint(a.scheduler.checkpoint()),/checkpoint|configuration/i);
});

test("generalizing market variant pins its inference policy and preserves exact historical replay",()=>{
 const generalization={quantityDistanceBps:5000,nearbyWeightBps:5000,otherCounterpartWeightBps:2500};
 const a=createReferenceMarket({learning:true,generalization});advance(a,2n);const b=restore(a);
 advance(a,8n);advance(b,8n,1);
 assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
 assert.deepEqual(a.learningSummary(),b.learningSummary());assert.equal(a.learningSummary().audit.verified,a.learningSummary().choices);
 assert.ok(a.summary().conservation.every(u=>u.held+u.boundary===0n));
 const learned=a.world.events().filter(e=>e.evidence?.negotiation?.learning);
 assert.ok(learned.length>0);assert.ok(learned.every(e=>e.evidence.negotiation.learning.window.generalization.otherCounterpartWeightBps===2500));
 const wrong=createReferenceMarket({world:MacroWorld.fromCheckpoint(a.world.checkpoint()),config:a.config,seed:false,learning:true});
 assert.throws(()=>wrong.scheduler.restoreCheckpoint(a.scheduler.checkpoint()),/checkpoint|configuration/i);
 assert.throws(()=>createReferenceMarket({generalization}),/learning policy/);
});

test("heterogeneous quantity market preserves conservation and quote-discovery policy across checkpoint slicing",()=>{
 const generalization={quantityDistanceBps:5000,nearbyWeightBps:5000,otherCounterpartWeightBps:2500};
 const control=createReferenceMarket({variedQuantities:true});
 const exact=createReferenceMarket({variedQuantities:true,learning:true});
 const adaptive=createReferenceMarket({variedQuantities:true,learning:true,generalization,discoverQuotes:true});
 advance(adaptive,2n);const resumed=restore(adaptive);
 for(const m of [control,exact,adaptive,resumed]){
  advance(m,8n,m===resumed?1:undefined);
  const s=m.summary();assert.ok(s.conservation.every(u=>u.held+u.boundary===0n));
  assert.equal(s.conservation.find(u=>u.unit==="note").held,12n);
 }
 assert.deepEqual(adaptive.world.checkpoint(),resumed.world.checkpoint());assert.deepEqual(adaptive.scheduler.checkpoint(),resumed.scheduler.checkpoint());
 const a=adaptive.learningSummary();assert.equal(a.audit.verified,a.choices);assert.ok(a.discoveredSelections<=a.discoveredAlternatives);
 assert.deepEqual(a,resumed.learningSummary());
 const wrong=createReferenceMarket({world:MacroWorld.fromCheckpoint(adaptive.world.checkpoint()),config:adaptive.config,seed:false,variedQuantities:true,learning:true,generalization});
 assert.throws(()=>wrong.scheduler.restoreCheckpoint(adaptive.scheduler.checkpoint()),/checkpoint|configuration/i);
 assert.throws(()=>createReferenceMarket({discoverQuotes:true}),/learning policy/);
});

test("temporal market values recurring requirements while preserving authoritative consumption and conservation",()=>{
 const control=createReferenceMarket(),a=createReferenceMarket({temporal:true,learning:true});
 advance(a,2n);const b=restore(a);
 advance(control,8n);advance(a,8n);advance(b,8n,1);
 for(const m of [control,a,b]){
  const s=m.summary();assert.ok(s.conservation.every(u=>u.held+u.boundary===0n));assert.equal(s.conservation.find(u=>u.unit==="note").held,12n);
  assert.ok(s.consumed.beans<=11n&&s.consumed.water<=11n);
 }
 assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.deepEqual(a.summary(),b.summary());
 const ts=a.world.events().filter(e=>e.evidence?.negotiation?.snapshot);
 assert.ok(ts.length>0);
 assert.ok(ts.every(e=>{const s=e.evidence.negotiation.snapshot;return s.horizon===4n&&s.timeline.checkpoints.at(-1).delay===4n&&s.uses.some(u=>u.forecast?.arrivalBps===10000)}));
 assert.equal(a.learningSummary().audit.verified,a.learningSummary().choices);
 assert.throws(()=>createReferenceMarket({world:MacroWorld.fromCheckpoint(a.world.checkpoint()),config:a.config,seed:false,learning:true}),/temporal valuation policy/);
});

test("productive reference market replenishes finite goods without minting currency",()=>{
 const m=createReferenceMarket({productive:true}),w=m.world,l=m.ledger;
 advance(m,1n);assert.deepEqual(m.summary().production,{started:2,completed:0,produced:{beans:0n,water:0n}});
 assert.equal(l.account("bean-input.3").balance,11n);assert.equal(l.account("water-input.2").balance,11n);
 const copy=restore(m);advance(m,8n);advance(copy,8n,1);
 const s=m.summary();assert.deepEqual(s.production,{started:8,completed:8,produced:{beans:8n,water:8n}});
 assert.equal(l.account("bean-input.3").balance,8n);assert.equal(l.account("water-input.2").balance,8n);
 assert.ok(s.conservation.every(u=>u.held+u.boundary===0n));assert.equal(s.conservation.find(u=>u.unit==="note").held,12n);
 for(const unit of ["beans","water"])assert.equal(s.conservation.find(u=>u.unit===unit).held+s.consumed[unit],11n+s.production.produced[unit]);
 assert.deepEqual(w.checkpoint(),copy.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
 const e=w.events().find(e=>e.activityId==="economy.production-finish.v1");assert.equal(projectOccurrence(e).effects.filter(x=>x.kind==="account-posting").length,2);
 const forged=w.checkpoint();forged.events[e.id-1].evidence.postings[0].delta+=1n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(forged),m.config).verifyHistory(),/production replay mismatch/i);
});
test("production dependency interruption loses committed inputs without crediting outputs",()=>{
 const m=createReferenceMarket({productive:true});advance(m,1n);
 m.world.setCondition({region:"market",id:"production-access",value:false,reason:"reference production interruption"});
 advance(m,2n);assert.equal(m.summary().production.completed,0);
 assert.equal(m.ledger.account("bean-input.3").balance,11n);
 m.world.setCondition({region:"market",id:"production-access",value:true,reason:"reference production recovery"});
 advance(m,4n);assert.deepEqual(m.summary().production,{started:4,completed:2,produced:{beans:2n,water:2n}});
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
});

test("needs-driven production distinguishes surplus from useful output and reconstructs active work",()=>{
 const stocked=createReferenceMarket({productive:true,productionChoice:true});
 advance(stocked,1n);assert.equal(stocked.summary().production.started,0);
 const m=createReferenceMarket({productive:true,productionChoice:true}),w=m.world,l=m.ledger;
 for(const [actor,unit] of [[2n,"water"],[3n,"beans"]])l.consumePhysical({actor,account:unit+"."+actor,quantity:8n,assent:true},{expectedRevision:w.revision});
 assert.throws(()=>l.producePhysical({actor:2n,recipe:"water",phase:"start",start:null,assent:true},{expectedRevision:w.revision}),/Missing productive valuation proof/);
 advance(m,1n);
 const starts=w.events().filter(e=>e.activityId==="economy.production-start.v1");
 assert.equal(starts.length,2);assert.ok(starts.every(e=>e.evidence.request.valuation.eligible&&e.evidence.request.valuation.gain>0));
 assert.equal(l.productionState(2n).status,"active");assert.equal(l.productionState(3n).status,"active");
 const copy=restore(m);advance(m,4n);advance(copy,4n,1);
 assert.deepEqual(w.checkpoint(),copy.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
 assert.ok(m.summary().production.completed>=2);
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
 assert.equal(m.summary().conservation.find(u=>u.unit==="note").held,12n);
 const forged=w.checkpoint();forged.events[starts[0].id-1].evidence.request.valuation.gain+=1;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(forged),m.config).verifyHistory(),/productive valuation replay mismatch/i);
});

test("production experience distinguishes missed and completed cycles across actor-local replay",()=>{
 const m=createReferenceMarket({productive:true,productionLearning:true}),{world:w,ledger:l}=m;
 advance(m,1n);assert.equal(l.productionEstimate(3n,"beans").probabilityBps,6666);
 isolate(m);advance(m,2n);
 assert.equal(l.productionEstimate(3n,"beans").missed,0);
 assert.equal(l.productionEstimate(2n,"water").probabilityBps,7500);
 w.transferRanges({expectedRevision:w.revision,from:"isolated",to:"market",template:"human",state:"susceptible",ranges:[{start:3n,end:4n}],reason:"supplier returns"});
 const b=restore(m);advance(m,3n);advance(b,3n,1);
 assert.equal(l.productionEstimate(3n,"beans").probabilityBps,5000);
 assert.equal(l.productionEstimate(3n,"beans").missed,1);
 assert.equal(l.productionEstimate(2n,"water").completed,1);
 const starts=w.events().filter(e=>e.activityId==="economy.production-start.v1"&&e.at===3n);
 assert.equal(starts.length,2);
 for(const e of starts){
  const q=e.evidence.request,forecast=e.evidence.experience;
  assert.deepEqual(forecast,l.productionEstimate(q.actor,q.recipe));
  assert.ok(forecast.causes.every(c=>e.causes.includes(c)));
 }
 assert.deepEqual(w.checkpoint(),b.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),b.scheduler.checkpoint());
 assert.throws(()=>l.productionEstimate(2n,"beans"),/experience scope/);
 const forged=w.checkpoint();forged.events[starts[0].id-1].evidence.experience.probabilityBps+=1;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(forged),m.config).verifyHistory(),/production replay mismatch/i);
});
test("learned productive appraisal must use the independently reconstructed completion forecast",()=>{
 const m=createReferenceMarket({productive:true,productionChoice:true,productionLearning:true}),{world:w,ledger:l}=m;
 for(const [actor,unit] of [[2n,"water"],[3n,"beans"]])l.consumePhysical({actor,account:unit+"."+actor,quantity:8n,assent:true},{expectedRevision:w.revision});
 advance(m,1n);
 const e=w.events().find(e=>e.activityId==="economy.production-start.v1");assert.ok(e);
 const q=e.evidence.request,proof=q.valuation,recipe=m.config.production.find(r=>r.id===q.recipe),{offer,plans,uses,...base}=proof.snapshot;
 assert.equal(e.evidence.experience.probabilityBps,6666);
 const work=uses.find(u=>u.id==="productive-work");assert.equal(work.outcomes.find(o=>o.receive?.length).probabilityBps,6666);
 const terms=rows=>rows.map(x=>({unit:m.config.accounts.find(a=>a.id===x.account).unit,quantity:x.quantity}));
 const substituted=assessProduction({definition:recipe.valuation,context:{...base,uses:uses.filter(u=>u.id!=="productive-work")},costs:terms(recipe.inputs),receive:terms(recipe.outputs),duration:recipe.duration,probabilityBps:10000,evidence:work.evidence});
 assert.equal(substituted.eligible,true);
 const bad=w.checkpoint();bad.events[e.id-1].evidence.request.valuation=substituted;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),m.config).verifyHistory(),/Production experience appraisal mismatch/);
 const b=restore(m);advance(m,4n);advance(b,4n,1);
 assert.deepEqual(w.checkpoint(),b.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),b.scheduler.checkpoint());
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
});

test("upstream input negotiation enables actual later productive work and conserves both stages",()=>{
 const m=createReferenceMarket({productive:true,productionChoice:true,temporal:true,upstream:true}),{world:w,ledger:l}=m;
 const consume=(actor,unit,quantity)=>l.consumePhysical({actor,account:unit+"."+actor,quantity,assent:true},{expectedRevision:w.revision});
 for(const [actor,unit,quantity] of [[0n,"beans",3n],[1n,"water",3n],[2n,"water",6n],[3n,"beans",6n]])consume(actor,unit,quantity);
 w.setCondition({region:"market",id:"speech",value:false,reason:"isolate initial market opportunity"});
 advance(m,1n);assert.equal(m.summary().production.started,0);assert.equal(m.summary().upstream.trades,0);
 w.setCondition({region:"market",id:"speech",value:true,reason:"restore market opportunity"});
 advance(m,2n);
 const acquisitions=w.events().filter(e=>e.interactionId==="economy.settlement.v1"&&e.evidence.outcome==="settled"&&e.evidence.offer.legs.some(x=>/^(bean|water)-input\.[01]$/.test(x.from)));
 assert.ok(acquisitions.length>0);
 const b=restore(m);advance(m,4n);advance(b,4n,1);
 const starts=w.events().filter(e=>e.activityId==="economy.production-start.v1"),ends=w.events().filter(e=>e.activityId==="economy.production-finish.v1");
 assert.ok(starts.some(e=>acquisitions.some(a=>e.causes.includes(a.id))));
 assert.ok(ends.some(e=>starts.some(a=>e.causes.includes(a.id))));
 const summary=m.summary();assert.ok(summary.upstream.trades>0);assert.ok(summary.production.completed>0);
 for(const unit of ["bean-input","water-input"])assert.equal(summary.upstream.holdings.reduce((n,p)=>n+p.assets[unit],0n)+summary.upstream.consumed[unit],12n);
 assert.ok(summary.conservation.every(u=>u.held+u.boundary===0n));assert.equal(summary.conservation.find(u=>u.unit==="note").held,12n);
 assert.deepEqual(w.checkpoint(),b.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),b.scheduler.checkpoint());
 assert.throws(()=>createReferenceMarket({world:MacroWorld.fromCheckpoint(w.checkpoint()),config:m.config,seed:false,productive:true,productionChoice:true,temporal:true}),/temporal valuation policy/);
});

test("environmental sourcing conserves finite reserves across recharge, timed extraction and checkpoint restoration",()=>{
 const m=createReferenceMarket({productive:true,productionChoice:true,productionLearning:true,temporal:true,upstream:true,sourcing:true}),{world:w,ledger:l}=m;
 const units=["bean-input","water-input"];
 advance(m,1n);
 for(const [i,unit] of units.entries()){
  assert.deepEqual(m.summary().sources[unit],{reserve:11n,accessible:0n,committed:1n,extracted:0n,pendingOrLost:1n});
  assert.equal(l.account(unit+"."+i).balance,0n);
  assert.equal(l.productionState(BigInt(i)).status,"active");
 }
 const starts=w.events().filter(e=>e.interactionId==="economy.production-start.v1");
 assert.equal(starts.length,2);
 for(const e of starts){
  const flow=w.events().find(a=>a.flowId==="reference.recharge-"+e.resources[0].unit);
  assert.ok(flow);assert.ok(e.causes.includes(flow.id));
  assert.equal(e.resources[0].debit,1n);
 }
 const copy=restore(m);advance(m,2n);advance(copy,2n,1);
 for(const unit of units)assert.deepEqual(m.summary().sources[unit],{reserve:11n,accessible:0n,committed:1n,extracted:1n,pendingOrLost:0n});
 const ends=w.events().filter(e=>e.activityId==="economy.production-finish.v1"&&e.evidence.request.recipe.startsWith("extract-"));
 assert.equal(ends.length,2);assert.ok(ends.every(e=>starts.some(a=>e.causes.includes(a.id))));
 advance(m,26n);advance(copy,26n,1);
 const summary=m.summary();
 for(const unit of units){
  const s=summary.sources[unit];
  assert.equal(s.reserve+s.accessible+s.committed,12n);
  assert.equal(s.reserve,0n);assert.equal(s.extracted,12n);
  assert.equal(summary.upstream.holdings.reduce((n,p)=>n+p.assets[unit],0n)+summary.upstream.consumed[unit],s.extracted);
 }
 assert.ok(summary.conservation.every(u=>u.held+u.boundary===0n));
 assert.equal(summary.conservation.find(u=>u.unit==="note").held,12n);
 assert.deepEqual(w.checkpoint(),copy.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
 const bad=w.checkpoint();bad.events[starts[0].id-1].evidence.extraction[0].debit+=1n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),m.config).verifyHistory(),/production replay mismatch/i);
});
test("recharge outage and interrupted extraction do not create raw material or refund committed stock",()=>{
 const m=createReferenceMarket({productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true}),w=m.world;
 advance(m,1n);
 w.setCondition({region:"market",id:"extraction-access",value:false,reason:"interrupted extraction"});
 advance(m,2n);
 w.setCondition({region:"market",id:"recharge-access",value:false,reason:"interrupted recharge"});
 w.setCondition({region:"market",id:"extraction-access",value:true,reason:"extraction restored"});
 advance(m,5n);
 for(const unit of ["bean-input","water-input"])assert.deepEqual(m.summary().sources[unit],{reserve:11n,accessible:0n,committed:1n,extracted:0n,pendingOrLost:1n});
 w.setCondition({region:"market",id:"recharge-access",value:true,reason:"recharge restored"});
 // Tick 5's scheduled recharge was already processed during the outage.
 // Restoration at that settled boundary cannot retroactively run it.
 advance(m,8n);
 for(const unit of ["bean-input","water-input"])assert.deepEqual(m.summary().sources[unit],{reserve:10n,accessible:0n,committed:2n,extracted:1n,pendingOrLost:1n});
 advance(m,10n);
 for(const unit of ["bean-input","water-input"])assert.deepEqual(m.summary().sources[unit],{reserve:9n,accessible:0n,committed:3n,extracted:2n,pendingOrLost:1n});
 for(const unit of ["bean-input","water-input"])assert.deepEqual(w.events().filter(e=>e.flowId==="reference.recharge-"+unit).map(e=>e.at),[1n,7n,9n]);
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
});

test("motivated extraction requires useful prospective trade, not simply accessible environmental stock",()=>{
 const options={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,extractionChoice:true};
 // Isolate raw-material barter from an already funded immediate purchase.
 // This is a distinct zero-note control, with no currency created or lost.
 const config=structuredClone(createReferenceMarket(options).config);
 for(const a of config.accounts)if(a.unit==="note")a.opening=0n;
 const stocked=createReferenceMarket({...options,config});
 advance(stocked,1n);
 for(const unit of ["bean-input","water-input"]){assert.equal(stocked.summary().sources[unit].committed,0n);assert.equal(stocked.summary().sources[unit].accessible,1n)}
 const m=createReferenceMarket({...options,config}),{world:w,ledger:l}=m;
 for(const [actor,unit] of [[0n,"beans"],[1n,"water"]])l.consumePhysical({actor,account:unit+"."+actor,quantity:3n,assent:true},{expectedRevision:w.revision});
 w.setCondition({region:"market",id:"speech",value:false,reason:"no currently known exchange channel"});
 advance(m,1n);
 for(const unit of ["bean-input","water-input"])assert.equal(m.summary().sources[unit].committed,0n);
 advance(m,2n);w.setCondition({region:"market",id:"speech",value:true,reason:"exchange channel returns"});
 assert.throws(()=>l.producePhysical({actor:0n,recipe:"extract-bean-input",phase:"start",start:null,assent:true},{expectedRevision:w.revision}),/Missing productive valuation proof/);
 advance(m,3n);
 const starts=w.events().filter(e=>e.interactionId==="economy.production-start.v1");
 assert.equal(starts.length,2);
 for(const e of starts){
  const proof=e.evidence.request.valuation;
  assert.ok(proof.eligible&&proof.gain>0);
  assert.deepEqual(proof.snapshot.measurements,{beans:{unit:"lot",value:2},water:{unit:"lot",value:2}});
  assert.equal(proof.snapshot.uses.find(u=>u.id==="productive-work").exclusive,true);
  assert.ok(proof.snapshot.uses.some(u=>u.id==="trade-raw"));
  assert.ok(proof.snapshot.uses.some(u=>u.id==="trade-immediate"));
  const flow=w.events().filter(a=>a.flowId==="reference.recharge-"+e.resources[0].unit).at(-1);
  assert.ok(e.causes.includes(flow.id));
 }
 const copy=restore(m);advance(m,6n);advance(copy,6n,1);
 assert.deepEqual(w.checkpoint(),copy.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
 for(const unit of ["bean-input","water-input"]){
  const s=m.summary().sources[unit];assert.ok(s.extracted>=1n);assert.equal(s.reserve+s.accessible+s.committed,12n);
 }
 const bad=w.checkpoint(),proof=bad.events[starts[0].id-1].evidence.request.valuation;
 delete proof.snapshot.uses.find(u=>u.id==="productive-work").exclusive;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),m.config).verifyHistory(),/Productive valuation terms mismatch/);
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
});

test("renewable sourcing extends extraction beyond opening reserves with explicit boundary credits",()=>{
 const options={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true};
 const m=createReferenceMarket(options),w=m.world;
 advance(m,2n);const copy=restore(m);
 advance(m,26n);advance(copy,26n,1);
 const summary=m.summary();
 for(const unit of ["bean-input","water-input"]){
  const s=summary.sources[unit];
  assert.deepEqual(s,{reserve:11n,accessible:0n,committed:13n,extracted:13n,pendingOrLost:0n,renewed:12n});
  assert.equal(12n+s.renewed,s.reserve+s.accessible+s.committed);
  const events=w.events().filter(e=>e.flowId==="reference.renew-"+unit);
  assert.equal(events.length,12);assert.ok(events.every(e=>e.boundary==="reference.external-renewal:"+unit&&e.resources[0].credit===1n));
  assert.equal(summary.upstream.holdings.reduce((n,p)=>n+p.assets[unit],0n)+summary.upstream.consumed[unit],s.extracted);
 }
 assert.equal(summary.conservation.find(u=>u.unit==="note").held,12n);
 assert.ok(summary.conservation.every(u=>u.held+u.boundary===0n));
 assert.deepEqual(w.checkpoint(),copy.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
});
test("renewal outage is distinct from recharge and extraction, and a finite source budget cannot reset",()=>{
 const options={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,renewalBudget:2n};
 const m=createReferenceMarket(options),w=m.world;
 advance(m,2n);w.setCondition({region:"market",id:"renewal-access",value:false,reason:"environmental interruption"});
 advance(m,6n);
 for(const unit of ["bean-input","water-input"])assert.deepEqual(m.summary().sources[unit],{reserve:9n,accessible:0n,committed:3n,extracted:3n,pendingOrLost:0n,renewed:0n});
 w.setCondition({region:"market",id:"renewal-access",value:true,reason:"environmental recovery"});
 advance(m,8n);const copy=restore(m);
 advance(m,12n);advance(copy,12n,1);
 for(const unit of ["bean-input","water-input"]){
  const s=m.summary().sources[unit];assert.deepEqual(s,{reserve:8n,accessible:0n,committed:6n,extracted:6n,pendingOrLost:0n,renewed:2n});
  assert.deepEqual(w.events().filter(e=>e.flowId==="reference.renew-"+unit).map(e=>e.at),[7n,9n]);
 }
 assert.deepEqual(w.checkpoint(),copy.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
 assert.throws(()=>createReferenceMarket({...options,renewalBudget:3n,world:MacroWorld.fromCheckpoint(w.checkpoint()),config:m.config,seed:false}).scheduler.restoreCheckpoint(m.scheduler.checkpoint()),/Incompatible renewal checkpoint/);
});

test("effort-limited extraction alternates actual work and recovery without duplicating stock or time",()=>{
 const m=createReferenceMarket({productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,effort:true}),{world:w,ledger:l}=m;
 advance(m,1n);
 for(const actor of [0n,1n]){
  const state=l.effortState(actor);
  assert.equal(state.available,1n);assert.equal(state.busy.kind,"work");
  assert.throws(()=>l.rest({actor,phase:"start",start:null,assent:true},{expectedRevision:w.revision}),/already committed/);
 }
 const initial=w.events().filter(e=>e.interactionId==="economy.production-start.v1");
 assert.equal(initial.length,2);assert.ok(initial.every(e=>e.evidence.effort.before===3n&&e.evidence.effort.after===1n));
 advance(m,3n);
 for(const [i,unit] of ["bean-input","water-input"].entries()){
  assert.equal(m.summary().sources[unit].committed,1n);
  assert.equal(m.summary().sources[unit].accessible,1n);
  const state=l.effortState(BigInt(i));assert.equal(state.busy.kind,"rest");assert.equal(state.available,1n);
  assert.throws(()=>l.previewProduction({actor:BigInt(i),recipe:"extract-"+unit,phase:"start",start:null,assent:true}),/already committed/);
 }
 const b=restore(m);advance(m,4n);advance(b,4n,1);
 for(const actor of [0n,1n])assert.equal(l.effortState(actor).available,3n);
 advance(m,6n);advance(b,6n,1);
 for(const unit of ["bean-input","water-input"]){const s=m.summary().sources[unit];assert.equal(s.committed,2n);assert.equal(s.extracted,2n);assert.equal(s.reserve+s.accessible+s.committed,12n)}
 assert.deepEqual(w.checkpoint(),b.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),b.scheduler.checkpoint());
 const bad=w.checkpoint();bad.events[initial[0].id-1].evidence.effort.after=2n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),m.config).verifyHistory(),/Physical production replay mismatch/);
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
});
test("interrupted rest does not restore capacity and rest history cannot invent recovery",()=>{
 const m=createReferenceMarket({productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,effort:true}),{world:w,ledger:l}=m;
 advance(m,3n);assert.equal(l.effortState(0n).busy.kind,"rest");
 w.transferRanges({expectedRevision:w.revision,from:"market",to:"isolated",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"rest interrupted by relocation"});
 advance(m,4n);assert.equal(l.effortState(0n).available,1n);assert.equal(l.effortState(1n).available,3n);
 advance(m,5n);assert.equal(l.effortState(0n).busy.kind,"rest");
 advance(m,6n);assert.equal(l.effortState(0n).available,3n);
 const e=w.events().find(e=>e.activityId==="activity.effort-rest.v1"&&e.evidence.request.actor===0n&&e.evidence.request.phase==="finish");
 assert.ok(e);assert.equal(e.region,"isolated");assert.equal(e.at,6n);
 const bad=w.checkpoint();bad.events[e.id-1].evidence.change.after=4n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),m.config).verifyHistory(),/Rest replay mismatch/);
});

test("valued recovery restores a fatigued supplier before useful later production and replays its exact reserve",()=>{
 const options={productive:true,productionChoice:true,effort:true,effortChoice:true};
 const config=structuredClone(createReferenceMarket(options).config);
 config.effort.find(p=>p.actor===2n).initial=1n;
 const m=createReferenceMarket({...options,config}),{world:w,ledger:l}=m;
 l.consumePhysical({actor:2n,account:"water.2",quantity:8n,assent:true},{expectedRevision:w.revision});
 w.setCondition({region:"market",id:"speech",value:false,reason:"isolate individual work and recovery"});
 assert.throws(()=>l.rest({actor:2n,phase:"start",start:null,assent:true},{expectedRevision:w.revision}),/Missing rest valuation proof/);
 advance(m,1n);
 const start=w.events().find(e=>e.activityId==="activity.effort-rest.v1"&&e.evidence.request.actor===2n&&e.evidence.request.phase==="start");
 assert.ok(start);assert.ok(start.evidence.request.valuation.eligible);
 assert.deepEqual(start.evidence.request.valuation.snapshot.timeline.effort,{capacity:3n,available:1n,metric:"effort"});
 assert.equal(l.effortState(2n).available,1n);assert.equal(l.effortState(2n).busy.kind,"rest");
 const copy=restore(m);advance(m,2n);advance(copy,2n,1);
 assert.equal(l.effortState(2n).available,3n);
 const recovered=w.events().find(e=>e.activityId==="activity.effort-rest.v1"&&e.evidence.request.actor===2n&&e.evidence.request.phase==="finish");
 assert.ok(recovered);assert.ok(recovered.causes.includes(start.id));
 advance(m,4n);advance(copy,4n,1);
 const work=w.events().find(e=>e.activityId==="economy.production-start.v1"&&e.evidence.request.actor===2n);
 assert.ok(work);assert.equal(work.at,3n);assert.ok(work.causes.includes(recovered.id));
 assert.equal(work.evidence.request.valuation.snapshot.timeline.effort.available,3n);
 assert.equal(work.evidence.request.valuation.snapshot.uses.find(u=>u.id==="productive-work").effortCost,2n);
 assert.equal(l.effortState(2n).available,1n);
 assert.ok(w.events().some(e=>e.activityId==="economy.production-finish.v1"&&e.evidence.request.start===work.id));
 assert.deepEqual(w.checkpoint(),copy.world.checkpoint());assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
 const bad=w.checkpoint();bad.events[start.id-1].evidence.request.valuation.snapshot.timeline.effort.available=2n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),m.config).verifyHistory(),/Rest effort observation mismatch/);
 const badWork=w.checkpoint();badWork.events[work.id-1].evidence.request.valuation.snapshot.uses.find(u=>u.id==="productive-work").effortCost=1n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(badWork),m.config).verifyHistory(),/Productive valuation terms mismatch/);
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
});

test("prospective service accounting is a separate checkpoint-bound experimental policy",()=>{
 const options={productive:true,productionChoice:true,temporal:true,upstream:true,prospectiveService:true};
 const m=createReferenceMarket(options);
 advance(m,4n);const copy=restore(m);
 advance(m,6n);advance(copy,6n,1);
 assert.deepEqual(m.world.checkpoint(),copy.world.checkpoint());
 assert.deepEqual(m.scheduler.checkpoint(),copy.scheduler.checkpoint());
 assert.ok(m.summary().conservation.every(u=>u.held+u.boundary===0n));
 const legacy=createReferenceMarket({...options,prospectiveService:false,world:MacroWorld.fromCheckpoint(m.world.checkpoint()),config:m.config,seed:false});
 assert.throws(()=>legacy.scheduler.restoreCheckpoint(m.scheduler.checkpoint()),/incompatible/i);
});
