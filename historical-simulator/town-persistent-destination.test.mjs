import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {destinationTravelMovement,destinationTravelStart,destinationTravelBlocked,createDestinationObstructionCue,createDestinationSurveyOptions,createExploratoryArrivalCue,createHomeArrivalCue,destinationExploratoryArrival,destinationHomeArrival,destinationObjectiveActivity,deferObjective,abandonObjective,readoptObjective} from "./destination-travel.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const actor=0n,home="home-000",junction="journey-junction",alternate="journey-alternate",market="market",site="public-rest.market",owner="activity.destination-travel:rest-0";
const town=(checkpoint=null,inquiry=false,exploration=null,walkWeight=0,arrivalInquiry=false,inspectionCost=2n,hopLimit=1,longDetour=false,backtrackWeight=0,backtrackFixture=false,review=null,alternativeRestSite=false,readoption=null)=>createAgencyTown({corpus,checkpoint,confidence:1000000n,inspectionCost,controls:{households:4,days:4},
 ...(inquiry?{informationValuation:{inspection:exploration===null||exploration===0n?1000000n:100000n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n,...(exploration===null?{}:{exploration}),...(review?{objectiveDeferral:review==="defer"?1000000n:0n,objectiveAbandonment:review==="abandon"?1000000n:0n,objectiveReliefWeight:100}:{}),...(readoption===null?{}:{objectiveReadoption:readoption,objectiveOpportunityWeight:100})}}:{}),
 dailyLife:{initial:longDetour||backtrackFixture?9n:5n,siteDiscovery:true,destinationTravel:true,destinationDetours:true,destinationInquiry:inquiry,destinationExploration:exploration!==null,exploratoryWalkWeight:walkWeight,exploratoryArrivalInquiry:arrivalInquiry,exploratoryHopLimit:hopLimit,destinationLongDetour:longDetour,backtrackWeight,destinationBacktrackFixture:backtrackFixture,objectiveReview:review!==null,objectiveReadoption:readoption!==null,alternativeRestSite,restEvery:1n,restRecovery:1n,awayRestRecovery:12n,awayRestDuration:1n,weight:40}});
const events=(t,id)=>t.world.entityHistory(actor).filter(e=>e.activityId===id||e.movementId===id);
const effort=t=>t.ledger.effortState(actor);
const event=(t,id)=>t.world.events(id-1,1)[0];
const move=(t,to)=>t.world.transferEntity({ordinal:actor,to,reason:"Authored opening route and site experience",expectedRevision:t.world.revision});
const condition=(t,region,id,value)=>t.world.setCondition({region,id,value,reason:"External road condition"});
function observe(t,node,edge){const d=t.agency.discovery;while(!d.sync({budget:2048}).complete){}return d.observe({actor,node,edge,mode:"walk",expectedRevision:t.world.revision});}
function setup(alternative=true,inquiry=false,exploration=null,walkWeight=0,arrivalInquiry=false,inspectionCost=2n,hopLimit=1,longDetour=false,backtrackWeight=0,backtrackFixture=false,review=null,alternativeRestSite=false,readoption=null){
 const t=town(null,inquiry,exploration,walkWeight,arrivalInquiry,inspectionCost,hopLimit,longDetour,backtrackWeight,backtrackFixture,review,alternativeRestSite,readoption);condition(t,home,"route-open",false);observe(t,home,"approach."+home);observe(t,home,"detour."+home);
 move(t,junction);observe(t,junction,"junction.market");if(alternative){observe(t,junction,"junction.alternate");move(t,alternate);observe(t,alternate,"alternate.market");}
 move(t,market);t.agency.siteKnowledge.observe({actor,site,expectedRevision:t.world.revision});move(t,home);return t;
}
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++)if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return;}assert.fail("Town did not settle");}
const selected=(t,start)=>event(t,start.evidence.destinationTravel.decision).evidence.cognitiveChoice;
test("multi-edge forecast commits only the first leg and reranks the remaining destination journey from the actual intermediate region",()=>{
 const a=setup();a.scheduler.advance(1n);const first=events(a,destinationTravelStart)[0];assert.ok(first);
 const offer=first.evidence.destinationTravel.context,decision=selected(a,first);
 assert.deepEqual(offer.journey.route.nodes,[home,junction,market]);assert.equal(offer.journey.travelEffort,2n);assert.equal(offer.journey.leg.effort,1n);
 const projection=decision.decision.candidates.find(c=>c.id===owner);
 assert.equal(projection.path.length,3);assert.equal(projection.costs.effort,1n);assert.equal(projection.costs.time,1n);
 assert.equal(a.world.locate(actor).region,home);assert.equal(effort(a).available,5n);
 const b=town(a.checkpoint());pair(a,b,2n);const [firstArrival]=events(a,destinationTravelMovement);
 assert.equal(firstArrival.to,junction);assert.equal(effort(a).available,4n);
 const starts=events(a,destinationTravelStart);assert.equal(starts.length,2);const second=starts[1];
 assert.equal(second.evidence.destinationTravel.context.journey.previous,firstArrival.id);
 assert.ok(selected(a,second).offers.find(o=>o.id===owner).causes.includes(firstArrival.id));
 assert.notEqual(second.evidence.destinationTravel.decision,first.evidence.destinationTravel.decision);
 pair(a,b,3n);assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,market]);assert.equal(effort(a).available,3n);
 assert.equal(events(a,"activity.effort-rest.v1").some(e=>e.evidence.change.kind==="rest-finish"),false);
 pair(a,b,5n);assert.ok(events(a,"activity.effort-rest.v1").some(e=>e.region===market&&e.evidence.change.kind==="rest-finish"));
});
test("a witnessed blocked edge changes only the actor's next route and an independently ranked alternate reaches the same destination",()=>{
 const a=setup();a.scheduler.advance(1n);const closure=condition(a,junction,"market-open",false),b=town(a.checkpoint());
 pair(a,b,2n);const blocked=events(a,destinationTravelBlocked)[0];assert.ok(blocked?.causes.includes(closure.id));
 assert.equal(blocked.evidence.destinationTravel.edge,"junction.market");assert.equal(a.world.locate(actor).region,junction);assert.equal(effort(a).available,4n);
 pair(a,b,3n);const second=events(a,destinationTravelStart)[1];assert.ok(second);
 const j=second.evidence.destinationTravel.context.journey;
 assert.deepEqual(j.route.nodes,[junction,alternate,market]);assert.equal(j.previous,blocked.id);
 assert.ok(j.causes.includes(blocked.id));assert.equal(effort(a).available,4n);
 pair(a,b,5n);assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate,market]);assert.equal(effort(a).available,2n);
});
test("a witnessed obstruction cannot reveal an unobserved alternate route",()=>{
 const a=setup(false);a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const [arrival]=events(a,destinationTravelMovement),[blocked]=events(a,destinationTravelBlocked);
 assert.ok(arrival&&blocked);assert.equal(arrival.to,junction);assert.equal(effort(a).available,4n);
 const b=town(a.checkpoint());pair(a,b,6n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 assert.equal(a.world.locate(actor).region,junction);
 // Being stranded does not suspend unrelated cognitive activity. Account
 // for each subsequent actual debit, rather than assume frozen effort.
 const charges=events(a,"activity.effort-choice.v1").filter(e=>e.id>blocked.id);
 let remaining=4n;
 for(const e of charges){
  const {decision,change}=e.evidence,d=event(a,decision).evidence.cognitiveChoice;
  const winner=d.decision.candidates.find(c=>c.id===d.decision.selected);
  assert.ok(winner&&winner.costs.effort>0n);assert.equal(d.actor,actor);
  assert.ok(e.causes.includes(decision));assert.equal(change.before,remaining);
  remaining-=winner.costs.effort;assert.equal(change.after,remaining);
 }
 assert.equal(effort(a).available,remaining);
 assert.equal(events(a,"activity.effort-rest.v1").length,0);
 assert.deepEqual(a.world.entityHistory(actor).filter(e=>e.kind==="transfer"&&e.id>=arrival.id).map(e=>e.id),[arrival.id]);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 for(const edge of ["junction.alternate","alternate.market"])assert.equal(nav.knownObservation(actor,{edge,mode:"walk"}),null);
});

function obstructedInquiry(){
 const a=setup(false,true);a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const [blocked]=events(a,destinationTravelBlocked);assert.ok(blocked);
 assert.equal(a.world.locate(actor).region,junction);assert.equal(effort(a).available,4n);
 const cue={topologyVersion:"town.local.v1",edge:"junction.market",mode:"walk"};
 const project=createDestinationObstructionCue({world:a.world,navigation:a.agency.discovery});
 assert.deepEqual(project(actor,blocked),cue);
 assert.throws(()=>project(1n,blocked),/witness/);
 assert.throws(()=>project(actor,{...blocked,evidence:{destinationTravel:{...blocked.evidence.destinationTravel,edge:"junction.alternate"}}}),/witness/);
 const concern=a.agency.concerns.concerns(actor).find(c=>c.source===blocked.id);
 assert.ok(concern);assert.deepEqual(concern.cue,cue);
 return {a,blocked,cue};
}
function selectedInspection(t,blocked){
 return t.world.entityHistory(actor).find(e=>{const d=e.evidence?.cognitiveChoice;
  return d?.selectedOperation==="he.navigation.inspect-connection"&&d.offers.some(o=>o.id===d.decision.selected&&o.causes.includes(blocked.id)&&o.input.edge==="junction.market");
 });
}
test("a witnessed destination obstruction opens a local information concern and a selected inspection consumes shared effort without revealing alternatives",()=>{
 const {a,blocked}=obstructedInquiry(),b=town(a.checkpoint(),true);
 pair(a,b,3n);
 const choice=selectedInspection(a,blocked);assert.ok(choice);
 const d=choice.evidence.cognitiveChoice,observation=event(a,d.result.effect);
 assert.equal(observation.region,junction);assert.equal(observation.evidence.discovery.edge,"junction.market");
 assert.equal(observation.evidence.discovery.available,false);assert.equal(d.result.status,"observed");
 const debit=events(a,"activity.effort-choice.v1").find(e=>e.evidence.decision===choice.id);
 assert.ok(debit);assert.equal(debit.evidence.change.before,4n);assert.equal(debit.evidence.change.after,2n);
 assert.equal(effort(a).available,2n);assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.equal(nav.knownObservation(actor,{edge:"junction.alternate",mode:"walk"}),null);
 assert.equal(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
});
test("reopening an obstructed route does not inform the traveler until a ranked local inspection; a new journey decision can then resume travel",()=>{
 const {a,blocked}=obstructedInquiry(),b=town(a.checkpoint(),true);
 const reopening=condition(a,junction,"market-open",true);condition(b,junction,"market-open",true);
 assert.equal(selectedInspection(a,blocked),undefined);assert.equal(events(a,destinationTravelStart).length,1);
 pair(a,b,3n);
 const choice=selectedInspection(a,blocked);assert.ok(choice);
 const observation=event(a,choice.evidence.cognitiveChoice.result.effect);
 assert.equal(observation.evidence.discovery.available,true);assert.ok(observation.causes.includes(reopening.id));
 assert.equal(effort(a).available,2n);assert.equal(a.world.locate(actor).region,junction);
 for(let at=4n;at<=8n&&events(a,destinationTravelMovement).length<2;at++)pair(a,b,at);
 const starts=events(a,destinationTravelStart),arrivals=events(a,destinationTravelMovement);
 assert.equal(starts.length,2);assert.deepEqual(arrivals.map(e=>e.to),[junction,market]);
 const j=starts[1].evidence.destinationTravel.context.journey;
 assert.equal(j.previous,blocked.id);assert.ok(j.route.sourceEvents.includes(observation.id));
 assert.ok(starts[1].id>choice.id);assert.notEqual(starts[1].evidence.destinationTravel.decision,choice.id);
});

function explorationOpening(value,walkWeight=0){
 const a=setup(false,true,value,walkWeight);a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const [blocked]=events(a,destinationTravelBlocked);assert.ok(blocked);
 const subject={topologyVersion:"town.local.v1",edge:"junction.market",mode:"walk"},nav=a.agency.discovery;
 while(!nav.sync({budget:2048}).complete){}
 const before=a.world.checkpoint(),discover=createDestinationSurveyOptions({world:a.world,navigation:nav});
 assert.deepEqual(discover({actor,source:blocked.id,subject,revision:a.world.revision}),[{...subject,edge:"junction.alternate",node:junction}]);
 assert.deepEqual(a.world.checkpoint(),before);assert.equal(nav.knownObservation(actor,{edge:"junction.alternate",mode:"walk"}),null);
 return {a,blocked,subject};
}
function alternateChoice(a,blocked){
 return a.world.entityHistory(actor).find(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.id.includes(".inspect.alternate.")&&o.causes.includes(blocked.id)));
}
test("a stranded traveler can select an unfamiliar locally visible connection survey without discovering remote geometry or moving",()=>{
 const value=1000000n,{a,blocked}=explorationOpening(value),b=town(a.checkpoint(),true,value);
 pair(a,b,3n);
 const choice=alternateChoice(a,blocked);assert.ok(choice);
 const d=choice.evidence.cognitiveChoice,offer=d.offers.find(o=>o.id===d.decision.selected);
 assert.ok(offer.id.includes(".inspect.alternate."));assert.equal(offer.input.edge,"junction.alternate");assert.equal(offer.input.node,junction);
 assert.ok(d.offers.some(o=>o.id.endsWith(".inspect.route")&&o.input.edge==="junction.market"));
 assert.equal(offer.operation,"he.navigation.inspect-connection");assert.equal(offer.view.alternative.source.kind,"local-unknown");
 assert.equal(d.result.status,"observed");const observed=event(a,d.result.effect);assert.equal(observed.evidence.discovery.edge,"junction.alternate");
 const debit=events(a,"activity.effort-choice.v1").find(e=>e.evidence.decision===choice.id);assert.ok(debit);assert.equal(debit.evidence.change.before,4n);assert.equal(debit.evidence.change.after,2n);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.ok(nav.knownObservation(actor,{edge:"junction.alternate",mode:"walk"}));
 assert.equal(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
 pair(a,b,6n);assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 while(!nav.sync({budget:2048}).complete){}
 assert.equal(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
});
test("unfamiliar connection inspection is a ranked possibility, not compulsory discovery",()=>{
 const {a,blocked}=explorationOpening(0n),b=town(a.checkpoint(),true,0n);pair(a,b,3n);
 const choice=alternateChoice(a,blocked);assert.ok(choice);
 const d=choice.evidence.cognitiveChoice,offer=d.offers.find(o=>o.id===d.decision.selected);
 assert.equal(offer.input.edge,"junction.market");assert.ok(!offer.id.includes(".inspect.alternate."));
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.equal(nav.knownObservation(actor,{edge:"junction.alternate",mode:"walk"}),null);
 assert.equal(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
});

test("exploratory movement commits a newly surveyed local edge without forecasting destination arrival or recovery",()=>{
 const value=1000000n,weight=100,{a,blocked}=explorationOpening(value,weight),b=town(a.checkpoint(),true,value,weight);
 pair(a,b,3n);
 const choice=alternateChoice(a,blocked);assert.ok(choice);
 const survey=event(a,choice.evidence.cognitiveChoice.result.effect);assert.equal(survey.evidence.discovery.edge,"junction.alternate");
 assert.equal(effort(a).available,2n);assert.equal(a.world.locate(actor).region,junction);
 pair(a,b,4n);
 const starts=events(a,destinationTravelStart),start=starts[1];assert.equal(starts.length,2);assert.ok(start);
 const {context,decision}=start.evidence.destinationTravel,j=context.journey;
 assert.equal(j.exploratory,true);assert.equal(j.route.status,"unreachable");assert.equal(j.destination.region,market);
 assert.equal(j.leg.region,alternate);assert.equal(j.previous,blocked.id);assert.equal(j.survey,survey.id);
 assert.ok(j.causes.includes(survey.id));assert.equal(j.activity,null);assert.equal(context.actions.length,1);
 assert.deepEqual(context.actions[0].delta,{time:-1n,effort:-1n,explorationAccess:1n});
 const rank=event(a,decision).evidence.cognitiveChoice;
 assert.equal(rank.decision.selected,owner);assert.notEqual(decision,choice.id);
 assert.equal(a.world.locate(actor).region,junction);assert.equal(effort(a).available,2n);
 const restored=town(a.checkpoint(),true,value,weight);pair(a,restored,5n);pair(b,restored,5n);assert.deepEqual(a.checkpoint(),b.checkpoint());
 const arrivals=events(a,destinationTravelMovement);assert.deepEqual(arrivals.map(e=>e.to),[junction,alternate]);assert.equal(effort(a).available,1n);
 assert.equal(a.world.locate(actor).region,alternate);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.equal(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
 pair(a,b,7n);assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 assert.equal(events(a,"activity.effort-rest.v1").length,0);
});
test("high exploratory movement value does not authorize an unsurveyed neighboring connection",()=>{
 const {a,blocked}=explorationOpening(0n,100),b=town(a.checkpoint(),true,0n,100);
 pair(a,b,3n);
 const choice=alternateChoice(a,blocked);assert.ok(choice);assert.equal(choice.evidence.cognitiveChoice.offers.find(o=>o.id===choice.evidence.cognitiveChoice.decision.selected).input.edge,"junction.market");
 pair(a,b,6n);assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 assert.equal(events(a,destinationTravelStart).length,1);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.equal(nav.knownObservation(actor,{edge:"junction.alternate",mode:"walk"}),null);
});

function arrivalOpening(inspectionCost){
 const value=1000000n,weight=100,a=setup(false,true,value,weight,true,inspectionCost);
 const restore=t=>town(t.checkpoint(),true,value,weight,true,inspectionCost);
 a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const b=restore(a);pair(a,b,3n);pair(a,b,4n);pair(a,b,5n);
 const arrivals=events(a,destinationTravelMovement),[cue]=events(a,destinationExploratoryArrival);
 assert.deepEqual(arrivals.map(e=>e.to),[junction,alternate]);assert.ok(cue);
 assert.deepEqual(cue.causes,[arrivals[1].id]);assert.equal(cue.region,alternate);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 const topic={topologyVersion:"town.local.v1",edge:"junction.alternate",mode:"walk"};
 const project=createExploratoryArrivalCue({world:a.world,navigation:nav});
 assert.deepEqual(project(actor,cue),topic);
 assert.throws(()=>project(1n,cue),/witness/);
 assert.throws(()=>project(actor,{...cue,region:market}),/witness/);
 assert.ok(a.agency.concerns.concerns(actor).some(c=>c.source===cue.id));
 const find=createDestinationSurveyOptions({world:a.world,navigation:nav}),before=a.world.checkpoint();
 assert.deepEqual(find({actor,source:cue.id,subject:topic,revision:a.world.revision}),[{...topic,node:alternate,edge:"alternate.market"}]);
 assert.deepEqual(a.world.checkpoint(),before);
 assert.equal(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
 return {a,b,cue,restore,nav};
}
test("exploratory arrival motivates a separate local survey which can close the original route and enable independently ranked destination travel",()=>{
 const {a,b,cue,restore,nav}=arrivalOpening(1n);
 assert.equal(effort(a).available,2n);
 const restored=restore(a);pair(a,restored,6n);pair(b,restored,6n);
 const decision=alternateChoice(a,cue);assert.ok(decision);
 const d=decision.evidence.cognitiveChoice,selected=d.offers.find(o=>o.id===d.decision.selected);
 assert.equal(selected.input.edge,"alternate.market");assert.equal(selected.input.node,alternate);
 assert.ok(selected.causes.includes(cue.id));assert.equal(d.result.status,"observed");
 const observation=event(a,d.result.effect);assert.equal(observation.region,alternate);
 assert.equal(observation.evidence.discovery.available,true);assert.equal(effort(a).available,1n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 for(let at=7n;at<=10n&&events(a,destinationTravelMovement).length<3;at++)pair(a,b,at);
 const starts=events(a,destinationTravelStart),third=starts[2];assert.equal(starts.length,3);
 const j=third.evidence.destinationTravel.context.journey;
 assert.equal(j.exploratory,undefined);assert.equal(j.route.status,"found");assert.deepEqual(j.route.nodes,[alternate,market]);
 assert.ok(j.causes.includes(observation.id));assert.equal(j.previous,cue.evidence.exploratoryArrival.arrival);
 assert.notEqual(third.evidence.destinationTravel.decision,decision.id);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate,market]);
 assert.equal(effort(a).available,0n);
 while(!nav.sync({budget:2048}).complete){}
 assert.ok(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}));
});
test("exploratory arrival alone does not acquire an onward observation when the survey cannot be afforded",()=>{
 const {a,b,cue,nav}=arrivalOpening(2n);assert.equal(effort(a).available,1n);
 pair(a,b,9n);assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 assert.equal(a.world.locate(actor).region,alternate);
 const choice=alternateChoice(a,cue);
 if(choice){const d=choice.evidence.cognitiveChoice;assert.ok(!d.offers.some(o=>o.id===d.decision.selected&&o.input.edge==="alternate.market"));}
 while(!nav.sync({budget:2048}).complete){}
 assert.equal(nav.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
 assert.equal(events(a,"activity.effort-rest.v1").length,0);
});

function recursiveOpening(limit){
 const value=1000000n,weight=100,a=setup(false,true,value,weight,true,1n,limit,true);
 const restore=t=>town(t.checkpoint(),true,value,weight,true,1n,limit,true);
 a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const b=restore(a);
 for(let at=3n;at<=6n;at++)pair(a,b,at);
 const [cue]=events(a,destinationExploratoryArrival),choice=alternateChoice(a,cue);
 assert.ok(cue&&choice);const survey=event(a,choice.evidence.cognitiveChoice.result.effect);
 assert.equal(survey.evidence.discovery.edge,"alternate.far");assert.equal(survey.evidence.discovery.available,true);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 return {a,b,cue,survey,restore};
}
test("bounded recursive exploration chains new surveys and physical legs to the same obstruction before discovering a complete route",()=>{
 const {a,b,cue,survey,restore}=recursiveOpening(2),far="journey-far";
 pair(a,b,7n);
 const starts=events(a,destinationTravelStart),third=starts[2];assert.ok(third);
 const j=third.evidence.destinationTravel.context.journey;
 assert.equal(j.exploratory,true);assert.equal(j.explorationLimit,2);assert.equal(j.explorationLineage.hops,1);
 assert.equal(j.explorationLineage.root,events(a,destinationTravelBlocked)[0].id);
 assert.deepEqual(j.explorationLineage.visited,[alternate,junction].sort());
 assert.equal(j.previous,cue.evidence.exploratoryArrival.arrival);assert.equal(j.survey,survey.id);
 assert.equal(j.activity,null);assert.equal(j.leg.region,far);
 const restored=restore(a);pair(a,restored,8n);pair(b,restored,8n);
 const arrivals=events(a,destinationTravelMovement),cues=events(a,destinationExploratoryArrival);
 assert.deepEqual(arrivals.map(e=>e.to),[junction,alternate,far]);assert.equal(cues.length,2);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.equal(nav.knownObservation(actor,{edge:"far.market",mode:"walk"}),null);
 pair(a,b,9n);const choice=alternateChoice(a,cues[1]);assert.ok(choice);
 const observation=event(a,choice.evidence.cognitiveChoice.result.effect);
 assert.equal(observation.evidence.discovery.edge,"far.market");
 for(let at=10n;at<=13n&&events(a,destinationTravelMovement).length<4;at++)pair(a,b,at);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate,far,market]);
 const final=events(a,destinationTravelStart)[3].evidence.destinationTravel.context.journey;
 assert.equal(final.exploratory,undefined);assert.equal(final.route.status,"found");assert.ok(final.causes.includes(observation.id));
});
test("the same observed continuation does not authorize another exploratory leg after the configured hop limit",()=>{
 const {a,b}=recursiveOpening(1);pair(a,b,11n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 assert.equal(events(a,destinationTravelStart).length,2);assert.equal(a.world.locate(actor).region,alternate);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.ok(nav.knownObservation(actor,{edge:"alternate.far",mode:"walk"}));
 assert.equal(nav.knownObservation(actor,{edge:"far.market",mode:"walk"}),null);
});

function backtrackOpening(weight){
 const value=1000000n,a=setup(false,true,value,100,true,1n,2,false,weight,true);
 const restore=t=>town(t.checkpoint(),true,value,100,true,1n,2,false,weight,true);
 a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const b=restore(a);for(let at=3n;at<=6n;at++)pair(a,b,at);
 const [cue]=events(a,destinationExploratoryArrival),choice=alternateChoice(a,cue);
 assert.ok(cue&&choice);const survey=event(a,choice.evidence.cognitiveChoice.result.effect);
 assert.equal(survey.evidence.discovery.edge,"alternate.junction");assert.equal(survey.evidence.discovery.available,true);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 return {a,b,cue,survey,restore};
}
test("a separately surveyed return connection can motivate ranked backtracking without claiming destination progress",()=>{
 const {a,b,cue,survey,restore}=backtrackOpening(100),opening=effort(a).available;
 pair(a,b,7n);
 const starts=events(a,destinationTravelStart),third=starts[2];assert.equal(starts.length,3);
 const {context,decision}=third.evidence.destinationTravel,j=context.journey;
 assert.equal(j.backtracking,true);assert.equal(j.exploratory,undefined);assert.equal(j.activity,null);
 assert.equal(j.route.status,"unreachable");assert.equal(j.leg.region,junction);assert.equal(j.leg.edge,"alternate.junction");
 assert.equal(j.previous,cue.evidence.exploratoryArrival.arrival);assert.equal(j.survey,survey.id);
 assert.deepEqual(context.actions[0].delta,{time:-1n,effort:-1n,backtrackAccess:1n});
 assert.equal(event(a,decision).evidence.cognitiveChoice.decision.selected,owner);
 assert.equal(effort(a).available,opening);assert.equal(a.world.locate(actor).region,alternate);
 const restored=restore(a);pair(a,restored,8n);pair(b,restored,8n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate,junction]);
 assert.equal(effort(a).available,opening-1n);
 assert.equal(events(a,destinationExploratoryArrival).length,1);
 assert.equal(events(a,"activity.effort-rest.v1").length,0);
 pair(a,b,10n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate,junction]);
});
test("a discovered return edge does not force backtracking or masquerade as a novel exploratory leg",()=>{
 const {a,b}=backtrackOpening(0);pair(a,b,10n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 assert.equal(a.world.locate(actor).region,alternate);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.ok(nav.knownObservation(actor,{edge:"alternate.junction",mode:"walk"}));
 assert.equal(events(a,destinationTravelStart).length,2);
});

function reviewOpening(review){
 const args=[true,null,0,false,1n,1,false,0,false,review],a=setup(false,...args);
 const restore=t=>town(t.checkpoint(),...args);
 a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const b=restore(a),blocked=events(a,destinationTravelBlocked)[0];assert.ok(blocked);
 pair(a,b,3n);const [effect]=events(a,destinationObjectiveActivity);assert.ok(effect);
 const choice=event(a,effect.id+1),d=choice.evidence.cognitiveChoice;
 assert.equal(d.selectedOperation,review==="defer"?deferObjective:abandonObjective);assert.equal(d.result.effect,effect.id);
 assert.ok(d.offers.some(o=>o.operation==="he.navigation.inspect-connection"));
 assert.ok(d.offers.some(o=>o.operation===deferObjective));assert.ok(d.offers.some(o=>o.operation===abandonObjective));
 assert.deepEqual(effect.causes,[blocked.id]);assert.equal(effort(a).available,3n);
 assert.equal(a.world.locate(actor).region,junction);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 assert.equal(a.agency.concerns.replay(choice.id).result.effect,effect.id);
 return {a,b,effect,choice,restore};
}
test("ranked deferral suppresses a destination temporarily without deleting its need or fabricating route knowledge",()=>{
 const {a,b,effect,restore}=reviewOpening("defer"),state=()=>a.agency.objectivePolicy.state(actor,owner,site);
 assert.equal(state().status,"deferred");assert.equal(state().until,7n);
 const restored=restore(a);condition(a,junction,"market-open",true);condition(b,junction,"market-open",true);condition(restored,junction,"market-open",true);
 pair(a,b,6n);pair(restored,b,6n);assert.deepEqual(restored.checkpoint(),a.checkpoint());
 assert.equal(state().status,"deferred");assert.equal(events(a,destinationTravelStart).length,1);
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 assert.ok(nav.knownObservation(actor,{edge:"junction.market",mode:"walk"}));
 assert.equal(events(a,"reference.navigation-discovery.v1").filter(e=>e.evidence.discovery.edge==="junction.market"&&e.id>effect.id).length,0);
 assert.equal(events(a,"activity.effort-rest.v1").length,0);
 pair(a,b,7n);assert.equal(state().status,"active");assert.equal(state().event,effect.id);
 assert.equal(events(a,destinationObjectiveActivity).length,1);
 for(let at=8n;at<=15n&&events(a,destinationTravelMovement).length<2;at++)pair(a,b,at);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,market]);
 assert.equal(events(a,destinationObjectiveActivity).length,1);
});
test("ranked abandonment persists through restore, time and newly acquired usable route evidence",()=>{
 const {a,b,effect,restore}=reviewOpening("abandon"),state=()=>a.agency.objectivePolicy.state(actor,owner,site);
 assert.equal(state().status,"abandoned");assert.equal(state().until,null);
 condition(a,junction,"market-open",true);condition(b,junction,"market-open",true);
 // An explicit new local observation tests the gate independently of the
 // suspended journey's own information concern.
 observe(a,junction,"junction.market");observe(b,junction,"junction.market");
 const restored=restore(a);pair(a,b,12n);pair(restored,b,12n);
 assert.deepEqual(a.checkpoint(),restored.checkpoint());assert.equal(state().event,effect.id);assert.equal(state().status,"abandoned");
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 assert.equal(events(a,destinationTravelStart).length,1);assert.equal(events(a,"activity.effort-rest.v1").length,0);
 assert.equal(events(a,destinationObjectiveActivity).length,1);
});
test("an unresolved route is not itself a disposition when ordinary inspection outranks goal review",()=>{
 const a=setup(false,true,null,0,false,1n,1,false,0,false,"neutral");
 a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const b=town(a.checkpoint(),true,null,0,false,1n,1,false,0,false,"neutral");pair(a,b,3n);
 const blocked=events(a,destinationTravelBlocked)[0],choice=selectedInspection(a,blocked);assert.ok(choice);
 assert.ok(choice.evidence.cognitiveChoice.offers.some(o=>o.operation===abandonObjective));
 assert.equal(events(a,destinationObjectiveActivity).length,0);assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"active");
});

const alternativeOwner=owner+"-alternate",alternativeSite="public-rest."+alternate;
function substituteOpening(familiar){
 const args=[true,null,0,false,1n,1,false,0,false,"abandon",true],a=setup(false,...args);
 const restore=t=>town(t.checkpoint(),...args);
 // Authored opening geographical experience. Both alternatives have a
 // known approach, but only the familiar case knows the second rest site.
 move(a,junction);observe(a,junction,"junction.alternate");
 if(familiar){move(a,alternate);a.agency.siteKnowledge.observe({actor,site:alternativeSite,expectedRevision:a.world.revision});}
 move(a,home);
 a.scheduler.advance(1n);const first=events(a,destinationTravelStart)[0];assert.ok(first);
 const decision=selected(a,first);assert.equal(decision.decision.selected,owner);
 const option=decision.offers.find(o=>o.id===alternativeOwner);
 assert.equal(!!option,familiar);
 if(option){
  assert.equal(option.input.context.journey.destination.site,alternativeSite);
  assert.equal(option.input.context.journey.activity.delta.effort,6n);
  assert.deepEqual(option.input.context.journey.route.nodes,[home,junction,alternate]);
  assert.ok(option.causes.includes(option.input.context.journey.destination.source.event));
 }
 condition(a,junction,"market-open",false);const b=restore(a);
 pair(a,b,2n);const blocked=events(a,destinationTravelBlocked)[0];assert.ok(blocked);
 pair(a,b,3n);const disposition=events(a,destinationObjectiveActivity)[0];assert.ok(disposition);
 assert.equal(disposition.evidence.destinationObjective.status,"abandoned");
 assert.equal(disposition.evidence.destinationObjective.site,site);
 assert.equal(a.agency.objectivePolicy.state(actor,alternativeOwner,alternativeSite).status,"active");
 assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"abandoned");
 assert.equal(a.world.locate(actor).region,junction);
 assert.equal(events(a,"activity.effort-rest.v1").length,0);
 return {a,b,restore,disposition};
}
test("a familiar substitute destination competes for the same need and actually provides recovery after abandonment of the original",()=>{
 const {a,b,restore,disposition}=substituteOpening(true);
 let start;
 for(let at=4n;at<=9n&&!start;at++){pair(a,b,at);start=events(a,destinationTravelStart).find(e=>e.evidence.destinationTravel.owner===alternativeOwner);}
 assert.ok(start);const j=start.evidence.destinationTravel.context.journey;
 assert.equal(j.destination.site,alternativeSite);assert.equal(j.previous,null);assert.equal(j.exploratory,undefined);
 assert.equal(j.leg.region,alternate);assert.equal(start.region,junction);
 assert.ok(start.id>disposition.id);assert.equal(selected(a,start).decision.selected,alternativeOwner);
 const restored=restore(a);pair(a,restored,a.world.time+1n);pair(b,restored,b.world.time+1n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,alternate]);
 let finish;
 for(let at=a.world.time+1n,end=a.world.time+12n;at<=end&&!finish;at++){pair(a,b,at);finish=events(a,"activity.effort-rest.v1").find(e=>e.region===alternate&&e.evidence.change.kind==="rest-finish");}
 assert.ok(finish);const begin=event(a,finish.evidence.request.start);
 assert.equal(begin.region,alternate);assert.equal(finish.evidence.change.after-finish.evidence.change.before,6n);
 assert.equal(event(a,begin.evidence.request.decision).evidence.cognitiveChoice.selectedOperation,"he.activity.rest-intent");
 assert.ok(finish.id>start.id);assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"abandoned");
 assert.ok(!events(a,"activity.effort-rest.v1").some(e=>e.region===market));
});
test("knowledge of a road to an unfamiliar substitute site is not knowledge of a usable destination objective",()=>{
 const {a,b}=substituteOpening(false);pair(a,b,10n);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 assert.equal(a.agency.siteKnowledge.known(actor,alternativeSite),null);
 assert.equal(events(a,"activity.effort-rest.v1").length,0);
 assert.ok(!a.world.entityHistory(actor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.id===alternativeOwner)));
 assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"abandoned");
});

function readoptionOpening(value){
 const args=[true,null,0,false,1n,1,false,0,false,"abandon",false,value],a=setup(false,...args);
 const restore=t=>town(t.checkpoint(),...args);
 a.scheduler.advance(1n);condition(a,junction,"market-open",false);a.scheduler.advance(2n);
 const b=restore(a);pair(a,b,3n);
 const [abandoned]=events(a,destinationObjectiveActivity);assert.ok(abandoned);
 assert.equal(abandoned.evidence.destinationObjective.status,"abandoned");
 condition(a,junction,"market-open",true);condition(b,junction,"market-open",true);
 pair(a,b,4n);assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"abandoned");
 const survey=observe(a,junction,"junction.market"),other=observe(b,junction,"junction.market");assert.equal(other.id,survey.id);
 assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"abandoned");
 assert.equal(events(a,destinationTravelStart).length,1);
 return {a,b,restore,abandoned,survey};
}
test("fresh firsthand evidence can motivate explicit re-adoption without erasing abandonment or committing movement",()=>{
 const {a,b,restore,abandoned,survey}=readoptionOpening(1000000n);
 pair(a,b,4n);const restored=restore(a);pair(a,restored,5n);pair(b,restored,5n);
 const dispositions=events(a,destinationObjectiveActivity),adopted=dispositions[1];assert.equal(dispositions.length,2);
 assert.equal(adopted.evidence.destinationObjective.status,"readopted");
 assert.equal(adopted.evidence.destinationObjective.abandonment,abandoned.id);
 assert.equal(adopted.evidence.destinationObjective.observation,survey.id);
 const choice=event(a,adopted.id+1);assert.equal(choice.evidence.cognitiveChoice.selectedOperation,readoptObjective);
 assert.equal(a.agency.concerns.replay(choice.id).result.effect,adopted.id);
 assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"active");
 assert.equal(a.world.locate(actor).region,junction);assert.equal(events(a,destinationTravelStart).length,1);
 assert.equal(effort(a).available,2n);
 for(let at=6n;at<=10n&&events(a,destinationTravelMovement).length<2;at++)pair(a,b,at);
 const starts=events(a,destinationTravelStart);assert.equal(starts.length,2);
 assert.ok(starts[1].evidence.destinationTravel.context.journey.causes.includes(adopted.id));
 assert.ok(starts[1].evidence.destinationTravel.context.journey.route.sourceEvents.includes(survey.id));
 assert.notEqual(starts[1].evidence.destinationTravel.decision,choice.id);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction,market]);
 assert.equal(a.agency.concerns.replay(choice.id).result.effect,adopted.id);
});
test("a newly usable route is an opportunity to reconsider, not compulsory re-adoption",()=>{
 const {a,b,abandoned,survey}=readoptionOpening(0n);pair(a,b,9n);
 assert.equal(a.agency.objectivePolicy.state(actor,owner,site).status,"abandoned");
 assert.equal(a.agency.objectivePolicy.state(actor,owner,site).event,abandoned.id);
 assert.equal(events(a,destinationObjectiveActivity).length,1);
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[junction]);
 assert.ok(a.world.entityHistory(actor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.operation===readoptObjective&&o.causes.includes(survey.id))));
});

const homeOwner="activity.destination-travel:home-0",homeSite="residence."+home;
function homeReturnTown(checkpoint=null){
 return createAgencyTown({corpus,checkpoint,confidence:1000000n,controls:{households:4,days:4},dailyLife:{initial:0n,
  siteDiscovery:true,destinationTravel:true,destinationDetours:true,alternativeRestSite:true,homeDestination:true,
  restEvery:1n,awayRestDuration:1n,weight:0.4}});
}
function homeReturnOpening(known){
 const a=homeReturnTown();
 a.agency.siteKnowledge.observe({actor,site:homeSite,expectedRevision:a.world.revision});
 if(known){move(a,market);observe(a,market,"return."+home);}
 move(a,alternate);a.agency.siteKnowledge.observe({actor,site:alternativeSite,expectedRevision:a.world.revision});
 if(known)observe(a,alternate,"alternate.market");
 return a;
}
test("a recovered resident ranks a known journey home from an alternate site without fictitious rest or food credit",()=>{
 const a=homeReturnOpening(true),b=homeReturnTown(a.checkpoint());
 pair(a,b,1n);assert.equal(effort(a).busy?.kind,"rest");
 let first,arrival;
 for(let at=2n;at<=16n&&!arrival;at++){
  pair(a,b,at);
  first??=events(a,destinationTravelStart).find(e=>e.evidence.destinationTravel.owner===homeOwner);
  arrival=events(a,destinationTravelMovement).find(e=>e.to===home);
 }
 assert.ok(first&&arrival);
 const j=first.evidence.destinationTravel.context.journey,c=selected(a,first);
 assert.deepEqual(j.route.nodes,[alternate,market,home]);assert.equal(j.destination.site,homeSite);
 assert.equal(j.activity,null);assert.deepEqual(j.arrivalDelta,{atHome:1n});
 const root=c.input.graph.actions.find(x=>x.id===c.input.graph.roots[homeOwner]);
 assert.equal(root.delta.atHome,undefined);
 assert.ok(c.input.graph.actions.some(x=>x.requires.includes(root.id)&&x.delta.atHome===1n));
 assert.equal(a.world.locate(actor).region,home);assert.equal(a.world.resource(home,"pantry").amount,0n);
 const restored=homeReturnTown(a.checkpoint());pair(a,restored,a.world.time+1n);pair(b,restored,b.world.time+1n);
 const moves=events(a,destinationTravelMovement).filter(e=>event(a,e.evidence.destinationTravel.start).evidence.destinationTravel.owner===homeOwner);
 assert.deepEqual(moves.map(e=>e.to),[market,home]);
 const rest=events(a,"activity.effort-rest.v1").find(e=>e.region===alternate&&e.evidence.change.kind==="rest-finish");
 assert.ok(rest&&rest.id<first.id);
 for(let at=a.world.time+1n;at<=48n;at++)pair(a,b,at);
 assert.ok(a.world.entityHistory(actor).some(e=>e.id>arrival.id&&e.evidence?.cognitiveChoice?.offers.some(o=>["employment","provisioning"].includes(o.input?.context?.kind))));
});
test("home familiarity does not grant an unknown return path from a recovered alternate site",()=>{
 const a=homeReturnOpening(false),b=homeReturnTown(a.checkpoint());pair(a,b,12n);
 assert.equal(a.world.locate(actor).region,alternate);assert.equal(effort(a).available,12n);
 // Local recovery may repeat, but no fabricated reverse connection or return.
 assert.ok(!events(a,destinationTravelStart).some(e=>e.evidence.destinationTravel.owner===homeOwner));
 assert.ok(!a.world.entityHistory(actor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.id===homeOwner)));
});

function ordinaryArrivalTown(value,checkpoint=null){
 return createAgencyTown({corpus,checkpoint,confidence:1000000n,inspectionCost:1n,controls:{households:4,days:4},
  informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n,exploration:value},
  dailyLife:{initial:5n,siteDiscovery:true,destinationTravel:true,destinationDetours:true,alternativeRestSite:true,
   homeDestination:true,homeArrivalInquiry:true,restEvery:1n,awayRestDuration:1n,weight:0.4}});
}
function ordinaryArrivalOpening(value){
 const a=ordinaryArrivalTown(value);
 a.agency.siteKnowledge.observe({actor,site:homeSite,expectedRevision:a.world.revision});
 move(a,market);observe(a,market,"return."+home);
 move(a,alternate);a.agency.siteKnowledge.observe({actor,site:alternativeSite,expectedRevision:a.world.revision});
 move(a,junction);observe(a,junction,"junction.alternate");
 // The approach to the alternative site and the later market-to-home
 // segment are known; the connection from the site is not.
 return a;
}
test("ordinary destination arrival opens ranked local inquiry for a separately recognized home",()=>{
 const value=1000000n,a=ordinaryArrivalOpening(value),b=ordinaryArrivalTown(value,a.checkpoint());
 let cue;
 for(let at=1n;at<=8n&&!cue;at++){pair(a,b,at);cue=events(a,destinationHomeArrival)[0];}
 assert.ok(cue);assert.equal(cue.region,alternate);
 const proof=cue.evidence.homeArrival;
 assert.equal(event(a,proof.arrival).to,alternate);
 assert.equal(event(a,proof.homeDiscovery).evidence.situatedDiscovery.site,homeSite);
 while(!a.agency.discovery.sync({budget:2048}).complete){}
 assert.equal(a.agency.discovery.knownObservation(actor,{edge:"alternate.market",mode:"walk"}),null);
 const homeArrivals=a.layout.homes.map(h=>({actor:h.actor,node:h.home,region:h.home,site:"residence."+h.home,profile:"town.rest-sites"}));
 const topic=createHomeArrivalCue({world:a.world,navigation:a.agency.discovery,homeArrivals})(actor,cue);
 const options=createDestinationSurveyOptions({world:a.world,navigation:a.agency.discovery,homeArrivals});
 const query=subject=>options({actor,source:cue.id,subject,revision:a.world.revision});
 const expected=[{topologyVersion:topic.topologyVersion,node:alternate,edge:"alternate.market",mode:"walk"}];
 assert.deepEqual(query(topic),expected);
 assert.deepEqual(query({edge:topic.edge,mode:topic.mode,topologyVersion:topic.topologyVersion}),expected);
 assert.deepEqual(query({...topic,edge:"return."+home}),[]);
 assert.ok(!events(a,destinationTravelStart).some(e=>e.evidence.destinationTravel.owner===homeOwner));
 const restored=ordinaryArrivalTown(value,a.checkpoint());
 let survey,arrival;
 for(let at=a.world.time+1n;at<=24n&&!arrival;at++){
  pair(a,b,at);pair(b,restored,at);
  survey??=events(a,"reference.navigation-discovery.v1").find(e=>e.id>cue.id&&e.evidence.discovery.edge==="alternate.market");
  arrival=events(a,destinationTravelMovement).find(e=>e.to===home);
 }
 assert.ok(survey&&arrival);
 const choice=a.world.entityHistory(actor).find(e=>e.evidence?.cognitiveChoice?.result?.effect===survey.id);
 assert.equal(choice.evidence.cognitiveChoice.selectedOperation,"he.navigation.inspect-connection");
 assert.ok(choice.causes.includes(cue.id));assert.equal(a.agency.concerns.replay(choice.id).result.effect,survey.id);
 const starts=events(a,destinationTravelStart).filter(e=>e.evidence.destinationTravel.owner===homeOwner);
 assert.equal(starts.length,2);assert.ok(starts[0].id>choice.id);
 assert.ok(starts[0].evidence.destinationTravel.context.journey.route.sourceEvents.includes(survey.id));
 assert.deepEqual(events(a,destinationTravelMovement).map(e=>e.to),[alternate,market,home]);
});
test("ordinary arrival does not automatically survey an unknown home connection without information value",()=>{
 const value=0n,a=ordinaryArrivalOpening(value),b=ordinaryArrivalTown(value,a.checkpoint());pair(a,b,16n);
 const [cue]=events(a,destinationHomeArrival);assert.ok(cue);
 assert.ok(a.world.entityHistory(actor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.operation==="he.navigation.inspect-connection"&&o.input.edge==="alternate.market"&&o.causes.includes(cue.id))));
 assert.ok(!events(a,"reference.navigation-discovery.v1").some(e=>e.id>cue.id&&e.evidence.discovery.edge==="alternate.market"));
 assert.equal(a.world.locate(actor).region,alternate);
 assert.ok(!events(a,destinationTravelStart).some(e=>e.evidence.destinationTravel.owner===homeOwner));
});

const farHomeWaypoint="journey-far";
function exploratoryHomeTown({checkpoint=null,knownSuffix=true,limit=2,value=1000000n}={}){
 return createAgencyTown({corpus,checkpoint,confidence:1000000n,inspectionCost:1n,controls:{households:4,days:4},
  informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n,exploration:value},
  dailyLife:{initial:9n,siteDiscovery:true,destinationTravel:true,destinationDetours:true,alternativeRestSite:true,
   destinationInquiry:true,destinationExploration:true,exploratoryWalkWeight:100,exploratoryArrivalInquiry:true,exploratoryHopLimit:limit,destinationLongDetour:true,
   homeDestination:true,homeArrivalInquiry:true,restEvery:1n,awayRestDuration:1n,weight:0.4}});
}
function exploratoryHomeOpening(options={}){
 const a=exploratoryHomeTown(options);
 a.agency.siteKnowledge.observe({actor,site:homeSite,expectedRevision:a.world.revision});
 if(options.knownSuffix!==false){move(a,market);observe(a,market,"return."+home);}
 move(a,alternate);a.agency.siteKnowledge.observe({actor,site:alternativeSite,expectedRevision:a.world.revision});
 move(a,junction);observe(a,junction,"junction.alternate");
 const restore=t=>exploratoryHomeTown({...options,checkpoint:t.checkpoint()});
 return {a,b:restore(a),restore};
}
const homeStarts=t=>events(t,destinationTravelStart).filter(e=>e.evidence.destinationTravel.owner===homeOwner);
const homeMoves=t=>events(t,destinationTravelMovement).filter(e=>event(t,e.evidence.destinationTravel.start).evidence.destinationTravel.owner===homeOwner);
function advanceTo(a,b,predicate,limit=32n){
 for(let at=a.world.time+1n;at<=limit&&!predicate();at++)pair(a,b,at);
 assert.ok(predicate(),"Expected autonomous home-route milestone");
}
test("an ordinary arrival and a newly selected local survey authorize exploratory home travel before a complete route exists",()=>{
 const {a,b,restore}=exploratoryHomeOpening();
 advanceTo(a,b,()=>events(a,destinationHomeArrival).length>0);
 const [cue]=events(a,destinationHomeArrival);
 assert.equal(cue.region,alternate);assert.equal(homeStarts(a).length,0);
 while(!a.agency.discovery.sync({budget:2048}).complete){}
 assert.equal(a.agency.discovery.knownObservation(actor,{edge:"far.market",mode:"walk"}),null);
 advanceTo(a,b,()=>homeStarts(a).length>0);
 const [start]=homeStarts(a),j=start.evidence.destinationTravel.context.journey;
 assert.equal(j.exploratory,true);assert.equal(j.previous,cue.id);assert.equal(j.route.status,"unreachable");
 assert.equal(j.destination.site,homeSite);assert.equal(j.leg.region,farHomeWaypoint);
 assert.deepEqual(j.explorationLineage,{root:cue.id,hops:0,visited:[alternate]});
 assert.equal(event(a,j.survey).evidence.discovery.edge,"alternate.far");assert.ok(j.survey>cue.id);
 assert.equal(j.activity,null);assert.equal(j.arrivalDelta,undefined);
 assert.deepEqual(start.evidence.destinationTravel.context.actions[0].delta,{time:-1n,effort:-1n,explorationAccess:1n});
 const restored=restore(a);
 pair(a,b,a.world.time+1n);pair(b,restored,b.world.time);
 assert.equal(a.world.locate(actor).region,farHomeWaypoint);
 while(!a.agency.discovery.sync({budget:2048}).complete){}
 assert.equal(a.agency.discovery.knownObservation(actor,{edge:"far.market",mode:"walk"}),null);
 let arrival;
 advanceTo(a,b,()=>!!(arrival=homeMoves(a).find(e=>e.to===home)));
 pair(b,restored,b.world.time);
 const starts=homeStarts(a);assert.equal(starts.length,3);
 assert.equal(starts[1].evidence.destinationTravel.context.journey.exploratory,undefined);
 assert.deepEqual(starts[1].evidence.destinationTravel.context.journey.route.nodes,[farHomeWaypoint,market,home]);
 assert.deepEqual(homeMoves(a).map(e=>e.to),[farHomeWaypoint,market,home]);
 const [waypoint]=events(a,destinationExploratoryArrival);
 assert.equal(waypoint.evidence.exploratoryArrival.arrival,homeMoves(a)[0].id);
 const survey=events(a,"reference.navigation-discovery.v1").find(e=>e.id>waypoint.id&&e.evidence.discovery.edge==="far.market");
 assert.ok(survey&&starts[1].evidence.destinationTravel.context.journey.causes.includes(survey.id));
});
test("a second unknown homeward waypoint retains the original inquiry and a bounded visited lineage",()=>{
 const {a,b,restore}=exploratoryHomeOpening({knownSuffix:false});
 advanceTo(a,b,()=>homeStarts(a).length>=2);
 const [first,second]=homeStarts(a),cue=events(a,destinationHomeArrival)[0],j=second.evidence.destinationTravel.context.journey;
 assert.equal(first.evidence.destinationTravel.context.journey.exploratory,true);
 assert.equal(j.exploratory,true);assert.equal(j.route.status,"unreachable");assert.equal(j.leg.region,market);
 assert.deepEqual(j.explorationLineage,{root:cue.id,hops:1,visited:[alternate,farHomeWaypoint].sort()});
 assert.equal(j.previous,homeMoves(a)[0].id);assert.equal(event(a,j.survey).evidence.discovery.edge,"far.market");
 assert.ok(j.causes.includes(cue.id));assert.equal(j.arrivalDelta,undefined);
 const restored=restore(a);pair(a,b,a.world.time+1n);pair(b,restored,b.world.time);
 assert.deepEqual(homeMoves(a).map(e=>e.to),[farHomeWaypoint,market]);
 assert.equal(events(a,destinationExploratoryArrival).length,2);
 while(!a.agency.discovery.sync({budget:2048}).complete){}
 assert.equal(a.agency.discovery.knownObservation(actor,{edge:"return."+home,mode:"walk"}),null);
});
test("a fresh available continuation cannot exceed the home exploration hop limit",()=>{
 const {a,b}=exploratoryHomeOpening({knownSuffix:false,limit:1});
 advanceTo(a,b,()=>events(a,"reference.navigation-discovery.v1").some(e=>e.evidence.discovery.edge==="far.market"));
 pair(a,b,a.world.time+6n);
 assert.equal(a.world.locate(actor).region,farHomeWaypoint);
 assert.deepEqual(homeMoves(a).map(e=>e.to),[farHomeWaypoint]);
 assert.equal(homeStarts(a).length,1);
});
test("high movement valuation cannot replace the missing selected local home survey",()=>{
 const {a,b}=exploratoryHomeOpening({value:0n});
 advanceTo(a,b,()=>events(a,destinationHomeArrival).length>0);
 pair(a,b,a.world.time+8n);
 assert.equal(a.world.locate(actor).region,alternate);
 assert.equal(homeStarts(a).length,0);
 assert.ok(!events(a,"reference.navigation-discovery.v1").some(e=>e.evidence.discovery.edge==="alternate.far"));
});
test("an externally placed resident cannot manufacture an ordinary arrival home exploration root",()=>{
 const a=exploratoryHomeTown();
 a.agency.siteKnowledge.observe({actor,site:homeSite,expectedRevision:a.world.revision});
 move(a,alternate);a.agency.siteKnowledge.observe({actor,site:alternativeSite,expectedRevision:a.world.revision});
 observe(a,alternate,"alternate.far");
 const b=exploratoryHomeTown({checkpoint:a.checkpoint()});pair(a,b,12n);
 assert.equal(events(a,destinationHomeArrival).length,0);
 assert.equal(homeStarts(a).length,0);assert.equal(a.world.locate(actor).region,alternate);
});
