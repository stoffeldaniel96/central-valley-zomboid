import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {IntentionState} from "./intention-state.mjs";
import {installDirectedContactSearch} from "./directed-contact.mjs";
import {createMarketSearchExperience,installMarketContactAgency} from "./market-contact-agency.mjs";
import {projectMarketContactChoice} from "./market-contact-choice.mjs";
import {runMarketExperiment} from "./market-experiment.mjs";

const lot=(unit,quantity=1n)=>({unit,quantity}),range=a=>[{start:a,end:a+1n}];
const definition={version:1,id:"controlled-market-search",minimumGain:0.1,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
function fixture({absent=false,acquire=false,checkpoint=null}={}){
 const w=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"market-search-test",count:2n,initialState:"susceptible"});
 if(!checkpoint)w.partition("world",[{id:"market",count:absent?1n:2n},{id:"elsewhere",count:absent?1n:0n}]);
 const scheduler=new ActivationScheduler({world:w}),intentions=new IntentionState(w,{maxActivePerActor:1}),commitments=installActivityCommitments(scheduler),searchExperience=createMarketSearchExperience(w);
 // Explicit synthetic exchange observer: this isolates intention/search feedback.
 // The actual reference-market experiment below exercises the real ledger.
 const observed=()=>w.events().filter(e=>e.interactionId==="test.acquisition");
 const experience={negotiatedOutcomes:actor=>actor===0n?observed().map(e=>({sourceEvent:e.id,sourceAt:e.at,counterpart:1n,region:"market",outcome:"settled",receive:[lot("food")]})):[]};
 const search=installDirectedContactSearch(scheduler,{intentions,commitments,sites:[{region:"market",duration:1n,coverageBps:10000}],agency:{configuration:()=>({version:1,acquire}),dispatch({eventId}){if(acquire)w.commitInteraction({expectedRevision:w.revision,region:"market",interactionId:"test.acquisition",batches:1n,roles:[{id:"buyer",template:"human",state:"susceptible",count:1n,ranges:range(0n)},{id:"seller",template:"human",state:"susceptible",count:1n,ranges:range(1n)}],observation:true,reason:"Controlled acquisition observation",causes:[eventId],evidence:{contact:eventId}})}}});
 const provider={configuration:()=>({version:1}),opportunities({actor,at}){
  if(at!==1n)return [];
  const meal={id:"eat",delay:2n,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]};
  const passive={id:"exchange-food.0",delay:1n,costs:[lot("note")],outcomes:[{probabilityBps:10000,effects:{},costs:[],receive:[]}],evidence:[]};
  const route={counterpart:1n,region:"market",product:"food",tender:"note"};
  const proof=projectMarketContactChoice({definition,context:{actor,subject:{template:"human",state:"susceptible",tags:[]},at,horizon:4n,holdings:[lot("note"),lot("food",0n)],measurements:{food:{unit:"meal",value:0}},evidence:[],timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}]},uses:[meal,passive],plans:[{id:"meal",uses:["eat"]},{id:"passive",uses:["exchange-food.0","eat"]}]},route,duration:1n,searchBps:5000,exchangeBps:5000});
  return [{route,eligible:proof.eligible,gain:proof.gain,proof,evidence:[]}];
 }};
 installMarketContactAgency(scheduler,{intentions,commitments,search,searchExperience,experience,provider,actors:[0n],seed:!checkpoint});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {w,scheduler,intentions,commitments,searchExperience,observed,checkpoint:()=>({world:w.checkpoint(),scheduler:scheduler.checkpoint()})};
}
test("selected market search forms an intention, occupies time and recognizes only observed acquisition",()=>{
 const a=fixture({acquire:true});a.scheduler.advance(1n);
 assert.equal(a.intentions.active(0n)[0].status,"pursuing");assert.ok(a.commitments.owner(0n));assert.equal(a.observed().length,0);
 const b=fixture({acquire:true,checkpoint:a.checkpoint()});a.scheduler.advance(3n);while(!b.scheduler.advance(3n,{budget:1}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());
 const i=a.intentions.get(0n,"acquire-food-1");
 assert.equal(i.status,"fulfilled");assert.equal(i.outcomeEvent,a.observed()[0].id);assert.equal(a.commitments.owner(0n),null);
 const c=fixture();c.scheduler.advance(3n);
 const unfulfilled=c.intentions.get(0n,"acquire-food-1");
 assert.equal(unfulfilled.status,"deferred");assert.equal(unfulfilled.lastAttempt.outcome,"failed");assert.equal(c.observed().length,0);
});
test("directed contact without a retained message is censored, not a success or a stock observation",()=>{
 const a=fixture();a.scheduler.advance(2n);
 const scope={actor:0n,counterpart:1n,region:"market",at:2n,messages:[]};
 const unknown=a.searchExperience.estimate(scope);assert.equal(unknown.unknown,1);assert.equal(unknown.completed,0);assert.equal(unknown.probabilityBps,5000);
 const contact=a.w.events().find(e=>e.interactionId==="agency.directed-contact.v1");
 assert.ok(!unknown.causes.includes(contact.id));
 const received=a.searchExperience.estimate({...scope,messages:[{encounter:contact.id,counterpart:1n,region:"market",sourceAt:2n,sourceEvent:contact.id}]});
 assert.equal(received.completed,1);assert.equal(received.probabilityBps,6666);
 assert.equal(a.searchExperience.estimate({...scope,actor:1n,counterpart:0n}).unknown,0);
 const b=fixture({absent:true});b.scheduler.advance(2n);
 const failed=b.searchExperience.estimate(scope);assert.equal(failed.failed,1);assert.equal(failed.probabilityBps,3333);assert.equal(failed.completed,0);
});
test("actual directed-market policy replays and reconciles without requiring a selected search",()=>{
 const spec={id:"active-market-contact",market:{productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,extractionChoice:true,extendedExtractionHorizon:true,contingentExtraction:true,productionKnowledge:true,rememberedProduction:true,physicalPurchaseForecast:true,observedPurchaseForecast:true,purchaseContactPrior:true,activeContactSearch:true},checkpoints:[4n,8n,12n,18n]};
 const a=runMarketExperiment(spec,{diagnostics:true}),b=runMarketExperiment(spec,{diagnostics:true,budget:1,restoreAt:8n});
 assert.deepEqual(a.samples,b.samples);assert.deepEqual(a.final,b.final);assert.deepEqual(a.diagnostics,b.diagnostics);
 const control=runMarketExperiment({...spec,id:"passive-market-contact",market:{...spec.market,activeContactSearch:false}});
 assert.ok(a.samples.every(s=>s.measurement.reconciled));assert.ok(control.samples.every(s=>s.measurement.reconciled));
 assert.equal(a.samples.at(-1).measurement.monetary.held,12n);
 const appraisals=a.diagnostics.traces.filter(t=>t.kind==="market-contact");
 assert.ok(appraisals.some(t=>t.candidates.length));
 for(const t of appraisals)for(const c of t.candidates){
  assert.equal(c.forecast.capability.observer,t.actor);
  assert.equal(c.forecast.capability.actor,c.route.counterpart);
  assert.equal(c.forecast.arrival.actor,t.actor);
  assert.ok(c.forecast.passiveContacts.length);
  assert.ok(!Object.hasOwn(c,"proof"));
 }
 assert.ok(appraisals.every(t=>t.chosen===null||t.candidates.some(c=>c.eligible&&c.gain>0&&c.route.counterpart===t.chosen.counterpart&&c.route.product===t.chosen.product&&c.route.tender===t.chosen.tender)));
});
