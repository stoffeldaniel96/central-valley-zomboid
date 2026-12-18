// R4 sustained reference workload. External conditions and opening
// familiarity are authored; every subsequent individual decision is autonomous.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";
import {summarizeR4Liveness,summarizeR4Provisioning,provisioningHoldings,summarizeR4RouteSlack} from "./r4-liveness.mjs";
import {verifyDestinationTravel,destinationTravelMovement,destinationTravelStart,destinationTravelBlocked,destinationObjectiveActivity} from "./destination-travel.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const actor=0n,home="home-000",junction="journey-junction",alternate="journey-alternate",market="market";
const owner="activity.destination-travel:rest-0",site="public-rest.market",alternativeOwner=owner+"-alternate",alternativeSite="public-rest."+alternate;
const integratedScenarios=["provisioning","provisioning-moderate"],workReturnScenarios=["work-return-control","work-return-enabled"],shoppingScenarios=["shopping-window-control","shopping-window-enabled"],continuationScenarios=["provisioning-continuation-control","provisioning-continuation-enabled"],routeSlackScenarios=["route-slack-control","route-slack-enabled"],earningsUseScenarios=["earnings-use-control","earnings-use-enabled"],remoteEarningsScenarios=["remote-earnings-control","remote-earnings-enabled"],readinessScenarios=["readiness-control","readiness-enabled"],collectionScenarios=["payment-collection-control","payment-collection-enabled"],legacyScenarios=["ordinary","substitute","mixed"],scenarios=[...legacyScenarios,...integratedScenarios,...workReturnScenarios,...shoppingScenarios,...continuationScenarios,...routeSlackScenarios,...earningsUseScenarios,...remoteEarningsScenarios,...readinessScenarios,...collectionScenarios];
function createR4Town({scenario="ordinary",days=8,checkpoint=null,dailyOverrides=null,households=4}={}){
 if(!scenarios.includes(scenario)||!Number.isSafeInteger(days)||days<8||days>28||!Number.isSafeInteger(households)||households<2||households>128||dailyOverrides!==null&&(typeof dailyOverrides!=="object"||Array.isArray(dailyOverrides)))throw Error("Invalid R4 reference workload");
 const collection=collectionScenarios.includes(scenario),readiness=readinessScenarios.includes(scenario)||collection,remoteEarnings=remoteEarningsScenarios.includes(scenario)||readiness,earningsUse=earningsUseScenarios.includes(scenario)||remoteEarnings,routeSlack=routeSlackScenarios.includes(scenario)||earningsUse,continuation=continuationScenarios.includes(scenario)||routeSlack,shopping=shoppingScenarios.includes(scenario)||continuation,workReturn=workReturnScenarios.includes(scenario)||shopping,integrated=integratedScenarios.includes(scenario)||workReturn,substitute=scenario==="substitute"||scenario==="mixed",mixed=scenario==="mixed";
 return createAgencyTown({corpus,checkpoint,controls:{households,days},confidence:substitute?1000000n:850000n,inspectionCost:substitute?1n:2n,
  informationValuation:substitute?{inspection:1000000n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n,exploration:0n,objectiveAbandonment:1000000n,objectiveReliefWeight:100,objectiveReadoption:1000000n,objectiveOpportunityWeight:100}:
   {inspection:650000n,exploration:500000n,objectiveDeferral:300000n,objectiveAbandonment:200000n,objectiveReadoption:500000n},
  dailyLife:{siteDiscovery:true,destinationTravel:true,destinationDetours:true,destinationInquiry:true,destinationExploration:true,
   exploratoryWalkWeight:substitute?1:0.2,exploratoryArrivalInquiry:true,exploratoryHopLimit:3,backtrackWeight:substitute?1:0.2,
   objectiveReview:true,objectiveReadoption:true,alternativeRestSite:true,
   ...(integrated?{localWork:true,workDestinations:true,localPurchase:true,purchaseDestinations:true,portablePurchases:true,cargoDestinations:true,persistentFoodPressure:true,homeWeight:scenario==="provisioning-moderate"?0.5:2}:{}),
   ...(workReturn?{homeDestination:true,workReturnForecast:scenario==="work-return-enabled"||shopping}:{}),
   ...(shopping?{employmentDuties:true,obligationAnticipation:true,flexibleShopping:scenario==="shopping-window-enabled"||continuation,provisioningContinuation:scenario==="provisioning-continuation-enabled"||routeSlack,routeAwareObligations:scenario==="route-slack-enabled"||earningsUse,workEarningsUse:scenario==="earnings-use-enabled"||remoteEarnings,remoteEarningsUse:scenario==="remote-earnings-enabled"||readiness,workReadiness:scenario==="readiness-enabled"||collection,paymentCollection:scenario==="payment-collection-enabled"}:{}),
   ...(substitute?{initial:5n,restEvery:1n,restRecovery:1n,awayRestRecovery:12n,awayRestDuration:1n,weight:mixed?0.4:40,...(mixed?{actorEnergyWeights:[{actor:0n,weight:40}]}:{})}:{}),
   ...(dailyOverrides??{})}});
}
function condition(t,region,id,value){
 t.world.setCondition({region,id,value,reason:"R4 authored external availability change"});
}
function opening(t){
 const w=t.world,nav=t.agency.discovery;
 const move=to=>w.transferEntity({ordinal:actor,to,reason:"R4 authored opening familiarity",expectedRevision:w.revision});
 const observe=(node,edge)=>{
  while(!nav.sync({budget:2048}).complete){}
  nav.observe({actor,node,edge,mode:"walk",expectedRevision:w.revision});
 };
 condition(t,home,"route-open",false);
 observe(home,"approach."+home);observe(home,"detour."+home);
 move(junction);observe(junction,"junction.market");observe(junction,"junction.alternate");
 move(market);t.agency.siteKnowledge.observe({actor,site,expectedRevision:w.revision});
 move(alternate);t.agency.siteKnowledge.observe({actor,site:alternativeSite,expectedRevision:w.revision});
 move(home);
}
// Identical opening encounters for both integrated scenarios. Initial
// awareness already supplies the directed home approach; return is a
// separately observed directed edge, not inferred from the outbound edge.
function provisioningOpening(t,{recognizeHome=false}={}){
 const w=t.world,nav=t.agency.discovery;
 if(w.time!==0n)throw Error("Provisioning familiarity must precede execution");
 for(const h of t.layout.homes){
  const actor=h.actor,move=to=>w.transferEntity({ordinal:actor,to,reason:"R4 authored opening familiarity",expectedRevision:w.revision});
  t.agency.siteKnowledge.observe({actor,site:"storage."+h.home,expectedRevision:w.revision});
  if(recognizeHome)t.agency.siteKnowledge.observe({actor,site:"residence."+h.home,expectedRevision:w.revision});
  move(h.area);
  for(const m of t.layout.merchants.filter(m=>m.region===h.area))t.agency.siteKnowledge.observe({actor,site:"merchant."+m.id,expectedRevision:w.revision});
  for(const e of t.layout.employers.filter(e=>e.region===h.area))t.agency.siteKnowledge.observe({actor,site:"workplace."+e.id,expectedRevision:w.revision});
  while(!nav.sync({budget:2048}).complete){}
  nav.observe({actor,node:h.area,edge:"return."+h.home,mode:"walk",expectedRevision:w.revision});
  move(h.home);
 }
}
function settle(t,target,budget=undefined){
 if(budget===undefined){t.scheduler.advance(target);return 1}
 for(let n=1;n<=50000;n++)if(t.scheduler.advance(target,{budget}).complete)return n;
 throw Error("R4 sliced run did not settle");
}
const get=(w,id)=>w.events(id-1,1)[0];
// Separate paired diagnostic: measure opportunities, selected local actions,
// and actual settlements by calendar position, not just total attempts.
function shoppingCalendar(t,rows,window){
 if(typeof window!=="bigint"||window<1n||window>6n)throw Error("Invalid shopping diagnostic window");
 const homes=new Map(t.layout.homes.map(h=>[h.actor,h])),bin=()=>({offered:0,eligible:0,selected:0,settled:0,quantity:0n,reasons:{}});
 const people=new Map([...homes.keys()].map(actor=>[actor,{actor,anchor:bin(),inside:bin()}]));
 function position(actor,at){
  const h=homes.get(actor),p=people.get(actor);
  assert.ok(h&&at>=h.startAt,"Unknown or premature shopping subject");
  const offset=(at-h.startAt)%24n,anchor=[0n,10n,16n].find(x=>offset>=x&&offset<x+window);
  assert.notEqual(anchor,undefined,"Shopping outside configured window");
  return offset===anchor?p.anchor:p.inside;
 }
 for(const e of rows){
  const d=e.evidence?.cognitiveChoice;
  if(d?.profile==="town.approach"&&homes.has(d.actor))for(const o of d.offers)if(o.input?.context?.localPurchase===true){
   const p=position(d.actor,e.at),r=d.decision.candidates.find(x=>x.id===o.id);assert.ok(r,"Missing shopping opportunity candidate");
   p.offered++;if(r.eligible)p.eligible++;else{const reason=r.reason??"unspecified";p.reasons[reason]=(p.reasons[reason]??0)+1;}
   if(d.decision.selected===o.id)p.selected++;
  }
  if(e.interactionId==="economy.merchant-checkout.v1"&&e.evidence.outcome==="settled"){
   const q=e.evidence.request;
   if(homes.has(q.offer.buyer)&&q.localDecision!==undefined){
    const p=position(q.offer.buyer,e.at);p.settled++;p.quantity+=q.quantity;
   }
  }
 }
 for(const p of people.values())for(const b of [p.anchor,p.inside]){assert.ok(b.settled<=b.selected&&b.selected<=b.eligible&&b.eligible<=b.offered);assert.equal(Object.values(b.reasons).reduce((a,n)=>a+n,0),b.offered-b.eligible);}
 const duties={fulfilled:0,"not-started":0,interrupted:0,"started-unfulfilled":0};
 for(const c of t.contracts)for(const row of t.employmentObligations.history({contract:c.id,party:c.actor}))duties[row.outcome.status]++;
 assert.equal(Object.values(duties).reduce((a,b)=>a+b,0),t.employmentObligations.verifyHistory());
 return {window,actors:[...people.values()],duties};
}
function auditR4Town(t,{requireSelection=true,shoppingWindow=null,routeSlack=false,earningsUse=false,remoteEarnings=false,readiness=false,collection=false}={}) {
 const w=t.world,revision=w.revision,frontier=w.eventCount,summary=townSummary(t),rows=w.events(),counts={choices:0,selected:0,journeyStarts:0,journeyArrivals:0,obstructions:0,dispositions:0,restCompletions:0,workFlows:0};
 const profiles=new Map(t.ledger.configuration.effort.map(p=>[p.actor,p]));
 for(const e of rows){
  assert.ok((e.causes??[]).every(id=>Number.isSafeInteger(id)&&id>0&&id<e.id),"invalid historical cause "+e.id);
  const d=e.evidence?.cognitiveChoice;
  if(d?.profile==="town.approach"){
   counts.choices++;if(d.decision.selected!==null)counts.selected++;
   const replay=t.agency.concerns.replay(e.id);
   assert.deepEqual(replay.decision,d.decision);assert.deepEqual(replay.result,d.result);
  }
  if(e.activityId===destinationTravelStart){
   counts.journeyStarts++;
   const v=e.evidence.destinationTravel,choice=get(w,v.decision).evidence.cognitiveChoice;
   assert.equal(choice.actor,v.actor);assert.equal(choice.decision.selected,v.owner);
   assert.ok(v.decision<e.id);
  }
  if(e.movementId===destinationTravelMovement){
   counts.journeyArrivals++;
   const v=e.evidence.destinationTravel,p=profiles.get(v.actor);
   assert.ok(p?.scheduled);verifyDestinationTravel(w,e,p.scheduled.leg);
  }
  if(e.activityId===destinationTravelBlocked)counts.obstructions++;
  if(e.activityId===destinationObjectiveActivity){
   counts.dispositions++;
   const v=e.evidence.destinationObjective,d=get(w,e.id+1).evidence.cognitiveChoice;
   assert.equal(d.actor,v.actor);assert.equal(d.result.effect,e.id);assert.equal(d.result.status,v.status);
   const historical=t.agency.objectivePolicy.state(v.actor,v.owner,v.site,{before:e.id+2,at:e.at});
   assert.equal(historical.event,e.id);assert.equal(historical.status,v.status==="readopted"?"active":v.status);
  }
  if(e.activityId==="activity.effort-rest.v1"&&e.evidence.change.kind==="rest-finish"){
   counts.restCompletions++;
   const v=e.evidence.change,start=get(w,e.evidence.request.start),p=profiles.get(v.actor);
   assert.equal(start.region,e.region);assert.equal(start.evidence.change.kind,"rest-start");
   assert.ok(start.id<e.id&&start.at<e.at);assert.ok(v.after>v.before&&v.after<=p.capacity);
  }
  if(e.flowId?.startsWith("town.production."))counts.workFlows++;
 }
 assert.ok(counts.journeyArrivals<=counts.journeyStarts);
 if(requireSelection)assert.ok(counts.choices>0&&counts.selected>0);
 for(const [actor,p] of profiles){
  const s=t.ledger.effortState(actor);assert.ok(s.available>=0n&&s.available<=p.capacity);
 }
 assert.ok(Object.values(summary.checks).every(Boolean));
 assert.equal(w.revision,revision);assert.equal(w.eventCount,frontier);
 const liveness=summarizeR4Liveness({rows,actors:[...profiles.keys()],produced:summary.produced,consumed:summary.consumed,workFlows:counts.workFlows});
 for(const p of liveness.actors){p.location=w.locate(p.actor).region;p.effort=t.ledger.effortState(p.actor);p.commitment=t.commitments.owner(p.actor);}
 const provisioning={actors:summarizeR4Provisioning({rows,actors:[...profiles.keys()]}),holdings:provisioningHoldings(t)};
 const earnings=earningsUse?{localShiftOffers:0,wageFundedOffers:0,wageFundedEligible:0,wageFundedSelected:0}:null;
 if(earnings)for(const e of rows){
  const d=e.evidence?.cognitiveChoice;if(d?.profile!=="town.approach")continue;
  for(const o of d.offers.filter(o=>o.input?.context?.localWork)){
   earnings.localShiftOffers++;
   if(!o.input.context.earningsUse)continue;
   earnings.wageFundedOffers++;
   if(d.decision.candidates.find(c=>c.id===o.id)?.eligible)earnings.wageFundedEligible++;
   if(d.decision.selected===o.id)earnings.wageFundedSelected++;
  }
 }
 const remote=remoteEarnings?{workplaceOffers:0,eligible:0,selected:0,wageFundedOffers:0,wageFundedEligible:0,wageFundedSelected:0,spendingPath:0}:null;
 if(remote)for(const e of rows){
  const d=e.evidence?.cognitiveChoice;if(d?.profile!=="town.approach")continue;
  for(const o of d.offers.filter(o=>o.input?.context?.journey?.destination.kind==="workplace")){
   const c=d.decision.candidates.find(c=>c.id===o.id),funded=o.input.context.journey.activity?.earningsUse;
   remote.workplaceOffers++;if(c?.eligible)remote.eligible++;if(d.decision.selected===o.id)remote.selected++;
   if(!funded)continue;
   remote.wageFundedOffers++;if(c?.eligible)remote.wageFundedEligible++;if(d.decision.selected===o.id)remote.wageFundedSelected++;
   if(c?.path.some(p=>p.id===d.input.graph.roots[o.id]+"-earnings-0"))remote.spendingPath++;
  }
 }
 const ready=readiness?{offered:0,eligible:0,selected:0,started:0,finished:0,restWithContinuation:0,restWithContinuationSelected:0}:null;
 if(ready)for(const e of rows){
  if(e.activityId==="employment.readiness-start.v1")ready.started++;
  if(e.activityId==="employment.readiness-finish.v1")ready.finished++;
  const d=e.evidence?.cognitiveChoice;if(d?.profile!=="town.approach")continue;
  for(const o of d.offers){
   const c=d.decision.candidates.find(c=>c.id===o.id);
   if(o.input?.context?.kind==="workReadiness"){ready.offered++;if(c?.eligible)ready.eligible++;if(d.decision.selected===o.id)ready.selected++;}
   if(o.input?.context?.kind==="rest"&&d.input.graph.actions.some(a=>a.id===d.input.graph.roots[o.id]+"-ready-work")){ready.restWithContinuation++;if(d.decision.selected===o.id)ready.restWithContinuationSelected++;}
  }
 }
 const collected=collection?{offered:0,eligible:0,selected:0,notSelected:0,started:0,finished:0,outcomes:{}}:null;
 if(collected)for(const e of rows){
  if(e.activityId==="employment.compensation-wait-start.v1")collected.started++;
  if(e.activityId==="employment.compensation-wait-finish.v1")collected.finished++;
  if(e.activityId==="employment.compensation-outcome.v1"){const outcome=e.evidence?.collectionOutcome?.outcome;if(typeof outcome==="string")collected.outcomes[outcome]=(collected.outcomes[outcome]??0)+1;}
  const d=e.evidence?.cognitiveChoice;if(d?.profile!=="town.approach")continue;
  for(const o of d.offers)if(o.input?.context?.kind==="compensationCollection"){
   const c=d.decision.candidates.find(c=>c.id===o.id);collected.offered++;if(c?.eligible)collected.eligible++;
   if(d.decision.selected===o.id)collected.selected++;else collected.notSelected++;
  }
 }
 return {summary,counts,liveness,provisioning,...(ready?{readiness:ready}:{}),...(remote?{remoteEarnings:remote}:{}),...(earnings?{earningsUse:earnings}:{}),...(collected?{collection:collected}:{}),...(routeSlack?{routeSlack:summarizeR4RouteSlack(rows)}:{}),...(shoppingWindow===null?{}:{shopping:shoppingCalendar(t,rows,shoppingWindow)})};
}
function runR4Reference({scenario="ordinary",days=8,budget=31,compare=true,onProgress=null}={}){
 if(!Number.isSafeInteger(budget)||budget<1||budget>100000||typeof compare!=="boolean"||onProgress!==null&&typeof onProgress!=="function")throw Error("Invalid R4 reference run budget or progress observer");
 const options={scenario,days},a=createR4Town(options),shopping=shoppingScenarios.includes(scenario)||continuationScenarios.includes(scenario)||routeSlackScenarios.includes(scenario)||earningsUseScenarios.includes(scenario)||remoteEarningsScenarios.includes(scenario)||readinessScenarios.includes(scenario)||collectionScenarios.includes(scenario),workReturn=workReturnScenarios.includes(scenario)||shopping,integrated=integratedScenarios.includes(scenario)||workReturn,substitute=scenario==="substitute"||scenario==="mixed";
 if(substitute)opening(a);else if(integrated)provisioningOpening(a,{recognizeHome:workReturn});
 const progress=(phase,day)=>onProgress?.({scenario,days,phase,day,compare});
 let b=compare?createR4Town({...options,checkpoint:a.checkpoint()}):null,passes=0;
 const advance=target=>{
  settle(a,target);
  if(b){passes+=settle(b,target,budget);assert.deepEqual(b.checkpoint(),a.checkpoint());}
 };
 const change=(region,id,value)=>{condition(a,region,id,value);if(b)condition(b,region,id,value)};
 if(substitute){
  advance(1n);
  // Only the environment changes after initialization. No authored
  // movements, surveys, goal changes, or recovery after tick zero.
  change(junction,"market-open",false);
  if(b)b=createR4Town({...options,checkpoint:b.checkpoint()});
  advance(3n);
  assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"abandoned");
 }
 const daily=[];
 for(let day=1;day<=days;day++){
  if(substitute&&day===3)change(junction,"market-open",true);
  advance(BigInt(day)*24n);
  const summary=townSummary(a);assert.ok(Object.values(summary.checks).every(Boolean));
  const provisioning={actors:summarizeR4Provisioning({rows:a.world.events(),actors:a.layout.homes.map(h=>h.actor)}),holdings:provisioningHoldings(a)};
  daily.push({day,events:summary.events,produced:summary.produced,consumed:summary.consumed,earned:summary.earned,paid:summary.paid,outstanding:summary.outstanding,provisioning});
  if(b&&day===Math.floor(days/2))b=createR4Town({...options,checkpoint:b.checkpoint()});
  progress("day",day);
 }
 progress("audit",days);
 const auditOptions={requireSelection:!integrated,earningsUse:earningsUseScenarios.includes(scenario)||remoteEarningsScenarios.includes(scenario)||readinessScenarios.includes(scenario)||collectionScenarios.includes(scenario),remoteEarnings:remoteEarningsScenarios.includes(scenario)||readinessScenarios.includes(scenario)||collectionScenarios.includes(scenario),readiness:readinessScenarios.includes(scenario)||collectionScenarios.includes(scenario),collection:collectionScenarios.includes(scenario),routeSlack:routeSlackScenarios.includes(scenario)||earningsUseScenarios.includes(scenario)||remoteEarningsScenarios.includes(scenario)||readinessScenarios.includes(scenario)||collectionScenarios.includes(scenario),...(shopping?{shoppingWindow:scenario==="shopping-window-control"?1n:4n}:{})},before=a.checkpoint(),result=auditR4Town(a,auditOptions);
 assert.deepEqual(a.checkpoint(),before);
 if(b)assert.deepEqual(auditR4Town(b,auditOptions),result);
 if(scenario==="ordinary")assert.ok(result.counts.workFlows>0&&result.counts.restCompletions>0);
 else if(substitute){
  const rows=a.world.entityHistory(actor),abandoned=rows.find(e=>e.activityId===destinationObjectiveActivity&&e.evidence.destinationObjective.status==="abandoned");
  assert.ok(abandoned);
  const substitute=rows.find(e=>e.activityId===destinationTravelStart&&e.evidence.destinationTravel.owner===alternativeOwner);
  assert.ok(substitute&&substitute.id>abandoned.id);
  assert.ok(rows.some(e=>e.activityId==="activity.effort-rest.v1"&&e.evidence.change.kind==="rest-finish"&&e.region===alternate&&e.id>substitute.id));
  // The old objective must not restart unless an independently selected
  // later re-adoption is present. A reopened condition alone is insufficient.
  for(const e of rows.filter(e=>e.id>abandoned.id&&e.activityId===destinationTravelStart&&e.evidence.destinationTravel.owner===owner)){
   assert.ok(rows.some(q=>q.id>abandoned.id&&q.id<e.id&&q.activityId===destinationObjectiveActivity&&q.evidence.destinationObjective.status==="readopted"&&q.evidence.destinationObjective.owner===owner));
  }
  assert.ok(result.counts.obstructions>0&&result.counts.dispositions>0);
 }
 if(scenario==="mixed"){
  assert.equal(result.liveness.classification,"economic-activity-observed","Mixed town must demonstrate actual economic activity");
  assert.ok(result.liveness.actors.some(p=>p.actor!==actor&&p.opportunities.employment.selected>0));
 }
 progress("complete",days);
 return {version:1,scenario,days,compare,passes,daily,...result};
}
export {createR4Town,auditR4Town,runR4Reference,provisioningOpening,integratedScenarios,workReturnScenarios,shoppingScenarios,continuationScenarios,routeSlackScenarios,earningsUseScenarios,remoteEarningsScenarios,readinessScenarios,collectionScenarios,legacyScenarios,scenarios};
