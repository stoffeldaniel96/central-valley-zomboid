import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";
import {storageContinuation,validateStorageContinuationRoute,validateRankedProvisioningContinuation} from "./provisioning-continuation.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const town=(dailyLife={},checkpoint=null)=>createAgencyTown({corpus,dailyLife,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
test("travel and credited labor spend effort at the committed occurrence",()=>{
 const t=town();
 for(const [at,expected] of [[1n,12n],[2n,11n],[5n,9n],[7n,8n]]){
  t.scheduler.advance(at);assert.equal(t.ledger.effortState(0n).available,expected);
 }
 assert.equal(t.ledger.serviceContract(t.contracts[0].id).credited,1);
 const e=t.world.events().find(e=>e.activityId==="town.homecoming.v1"&&e.evidence.homecoming.actor===0n);
 const movement=t.world.events(e.evidence.homecoming.arrival-1,1)[0];
 assert.equal(movement.to,"home-000");assert.ok(e.causes.includes(movement.id));
 assert.equal(e.evidence.homecoming.contact.person,1n);
});
test("an exhausted resident selects rest and recovers on completion across restore",()=>{
 const options={initial:0n},a=town(options);
 a.scheduler.advance(1n);assert.equal(a.ledger.effortState(0n).busy.kind,"rest");
 const b=town(options,a.checkpoint());
 for(const t of [a,b]){
  t.scheduler.advance(2n);assert.equal(t.ledger.effortState(0n).available,0n);
  t.scheduler.advance(3n);assert.equal(t.ledger.effortState(0n).available,5n);
 }
 assert.deepEqual(a.checkpoint(),b.checkpoint());
});
test("a homecoming contact can answer or refuse according to their own observation",()=>{
 for(const householdObservations of [true,false]){
  const t=town({householdObservations});t.scheduler.advance(9n);
  const choices=t.world.events().map(e=>e.evidence?.localExpressionDecision).filter(Boolean);
  assert.ok(choices.some(c=>c.actor===0n&&c.phase==="request"&&c.decision.selected==="request"));
  assert.ok(choices.some(c=>c.actor===1n&&c.phase==="response"&&c.decision.selected===(householdObservations?"report":"refuse")));
 }
});
test("four days preserve conservation and exactly restore the daily town",()=>{
 const a=town();a.scheduler.advance(8n);const b=town({},a.checkpoint());
 a.scheduler.advance(96n);while(!b.scheduler.advance(96n,{budget:1}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("opt-in persistent food preparedness enters ordinary ranked activity decisions from verified prior meal records and restores exactly",()=>{
 const options={persistentFoodPressure:true,initial:12n},a=town(options);
 // Establish a genuine observed adult shortfall rather than relying on
 // incidental ordinary-town meal outcomes. No departures can complete
 // while the home approach is closed; pantries open empty.
 const setRoutes=(t,value)=>{
  for(const h of t.layout.homes)t.world.setCondition({region:h.home,id:"route-open",value,reason:"Authored food-pressure fixture approach availability"});
 };
 setRoutes(a,false);a.scheduler.advance(24n);
 for(const h of a.layout.homes){
  assert.equal(a.world.locate(h.actor).region,h.home);
  const n=a.consumption.needState(h.actor);
  assert.equal(n.observedPeriods,1n);assert.equal(n.shortfallStreak,1n);
  assert.equal(n.lastRequired,1n);assert.equal(n.lastAllocated,0n);
  assert.ok(n.event!==null);
 }
 const b=town(options,a.checkpoint());
 setRoutes(a,true);setRoutes(b,true);
 a.scheduler.advance(48n);while(!b.scheduler.advance(48n,{budget:7}).complete){}
 assert.deepEqual(a.checkpoint(),b.checkpoint());
 const choices=a.world.events().map(e=>e.evidence?.cognitiveChoice).filter(d=>d?.input?.graph?.metrics?.foodPreparedness&&d.at>=24n);
 assert.ok(choices.length>0);
 for(const d of choices){
  const n=a.consumption.needState(d.actor,{before:d.openingEventCount+1}),g=d.input.graph;
  assert.equal(g.initial.foodNeedSource,BigInt(n.event??0));assert.equal(g.initial.foodNeedStreak,n.shortfallStreak);
  const streak=n.shortfallStreak<4n?n.shortfallStreak:4n,target=g.metrics.foodPreparedness.scale/4n;
  assert.equal(g.initial.foodPreparedness,(4n-streak)*target+g.initial.food*streak);
 }
 assert.ok(choices.some(d=>d.input.graph.initial.foodNeedStreak>0n&&d.input.graph.initial.foodNeedSource>0n),"A later ranked decision must include the established observed shortfall");
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 assert.throws(()=>town({...options,persistentFoodPressure:false},a.checkpoint()),/checkpoint|profile/i);
});

const localActor=0n,localRegion="market",localHome="home-000",localStart="employment.local-shift-start.v1";
const localEvents=(t,id)=>t.world.entityHistory(localActor).filter(e=>e.activityId===id||e.movementId===id||e.interactionId===id);
const localAt=(t,to)=>t.world.transferEntity({ordinal:localActor,to,reason:"Authored opening workplace location",expectedRevision:t.world.revision});
const localCondition=(t,region,id,value)=>t.world.setCondition({region,id,value,reason:"Authored local work availability"});
const localTown=(options={},checkpoint=null)=>town({localWork:true,initial:12n,...options},checkpoint);
function localOpening(options={}){
 const a=localTown(options);
 localAt(a,localRegion);localCondition(a,localHome,"route-open",false);
 return a;
}
// Keep unrelated cognitive expenditure in the fixture. Reconcile it to
// its actual selected operation, rather than treating all effort loss as work.
function localChoiceCost(t){
 return localEvents(t,"activity.effort-choice.v1").reduce((total,e)=>{
  const {change,decision}=e.evidence,d=t.world.events(decision-1,1)[0].evidence.cognitiveChoice;
  const selected=d.decision.candidates.find(c=>c.id===d.decision.selected),cost=change.before-change.after;
  assert.equal(change.actor,localActor);assert.equal(change.kind,"spend");
  assert.ok(cost>0n);assert.equal(cost,selected.costs.effort);assert.ok(e.causes.includes(decision));
  return total+cost;
 },0n);
}
function localWorkBalance(t,shiftCost){
 // These opening fixtures contain no actual charged movement or completed
 // recovery. Any remaining loss must be supported by cognition or the shift.
 assert.ok(!t.world.entityHistory(localActor).some(e=>["employment.commute.v1","household.provisioning-travel.v1","activity.destination-travel.v1","household.delivery.v1"].includes(e.movementId)));
 assert.ok(!localEvents(t,"activity.effort-rest.v1").some(e=>e.evidence.change.kind==="rest-finish"));
 assert.equal(t.ledger.effortState(localActor).available,12n-localChoiceCost(t)-shiftCost);
}
function localPair(a,b,at){
 a.scheduler.advance(at);while(!b.scheduler.advance(at,{budget:1}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());
}
test("a co-located contracted worker can select an actual shift without home travel or return credit",()=>{
 const a=localOpening(),b=localTown({},a.checkpoint());
 localPair(a,b,2n);
 const [start]=localEvents(a,localStart);assert.ok(start);
 assert.equal(start.region,localRegion);assert.equal(start.at,2n);
 const choice=a.world.events(start.evidence.decision-1,1)[0].evidence.cognitiveChoice;
 const selected=choice.offers.find(o=>o.id===choice.decision.selected);
 assert.equal(selected.input.context.localWork,true);assert.equal(selected.input.context.travelTicks,0n);
 const root=choice.input.graph.actions.find(x=>x.id===choice.input.graph.roots[selected.id]);
 assert.equal(root.delta.effort,-2n);assert.equal(root.delta.atHome,undefined);
 assert.equal(root.successBps,10000);assert.equal(localChoiceCost(a),1n);
 assert.equal(choice.input.opening.quantities.effort,11n);localWorkBalance(a,0n);
 const restored=localTown({},a.checkpoint());
 localPair(a,b,5n);localPair(b,restored,5n);
 assert.equal(a.ledger.serviceContract(a.contracts[0].id).credited,1);
 localWorkBalance(a,2n);
 const production=a.world.events().find(e=>e.kind==="resource-flow"&&e.evidence?.localStart===start.id);
 assert.ok(production&&production.causes.includes(start.id));
 localPair(a,b,7n);localPair(b,restored,7n);
 assert.equal(a.world.locate(localActor).region,localRegion);
 assert.equal(localEvents(a,"employment.commute.v1").length,0);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("a closed workplace prevents co-located shift admission despite the available contract",()=>{
 const a=localOpening();localCondition(a,localRegion,"work-grower",false);
 const b=localTown({},a.checkpoint());localPair(a,b,7n);
 assert.equal(localEvents(a,localStart).length,0);assert.equal(a.ledger.serviceContract(a.contracts[0].id).credited,0);
 assert.equal(a.world.locate(localActor).region,localRegion);
});
test("an interrupted local shift releases its commitment without wages, work effort or compulsory travel",()=>{
 const a=localOpening(),b=localTown({},a.checkpoint());localPair(a,b,2n);
 const [start]=localEvents(a,localStart);assert.ok(start);
 localCondition(a,localRegion,"work-grower",false);localCondition(b,localRegion,"work-grower",false);
 localPair(a,b,3n);
 const [interrupted]=localEvents(a,"employment.shift-interrupted.v1");
 assert.ok(interrupted);assert.equal(interrupted.evidence.arrival,start.id);
 assert.notEqual(a.commitments.owner(localActor),"employment:0-grower");
 localCondition(a,localRegion,"work-grower",true);localCondition(b,localRegion,"work-grower",true);
 localPair(a,b,7n);assert.equal(a.ledger.serviceContract(a.contracts[0].id).credited,0);
 assert.equal(localChoiceCost(a),1n);localWorkBalance(a,0n);assert.equal(localEvents(a,"employment.commute.v1").length,0);
 assert.equal(a.world.locate(localActor).region,localRegion);
});
test("local work is opt-in and an unrecognized remote location does not receive a shift",()=>{
 const legacy=town();localAt(legacy,localRegion);legacy.scheduler.advance(7n);
 assert.equal(legacy.ledger.serviceContract(legacy.contracts[0].id).credited,0);
 const a=localTown({destinationDetours:true,siteDiscovery:true,destinationTravel:true});
 localAt(a,"journey-junction");const b=localTown({destinationDetours:true,siteDiscovery:true,destinationTravel:true},a.checkpoint());localPair(a,b,7n);
 assert.equal(localEvents(a,localStart).length,0);assert.equal(a.ledger.serviceContract(a.contracts[0].id).credited,0);
});

const localCheckout="economy.merchant-checkout.v1",cargoDelivery="economy.merchant-delivery.v1";
const purchaseTown=(options={},checkpoint=null)=>town({localPurchase:true,initial:12n,...options},checkpoint);
function purchaseOpening(options={}){
 const a=purchaseTown(options);localAt(a,localRegion);localCondition(a,localHome,"route-open",false);return a;
}
const localSales=t=>localEvents(t,localCheckout).filter(e=>e.evidence.outcome==="settled"&&e.evidence.request.offer.buyer===localActor);
test("a co-located buyer can rank and settle a purchase into actual collection stock without home travel or pantry credit",()=>{
 const a=purchaseOpening(),b=purchaseTown({},a.checkpoint());
 let sale;
 for(let at=1n;at<=17n&&!sale;at++){localPair(a,b,at);sale=localSales(a)[0];}
 assert.ok(sale,JSON.stringify(a.world.entityHistory(localActor).flatMap(e=>{
  const d=e.evidence?.cognitiveChoice;
  if(d?.offers.some(o=>o.input.context?.localPurchase===true))return [{at:e.at,selected:d.decision.selected,candidates:d.decision.candidates.map(({id,eligible,score,reason})=>({id,eligible,score,reason}))}];
  if(e.activityId==="experience.availability.v1"||e.interactionId===localCheckout)return [{at:e.at,mechanism:e.activityId??e.interactionId,evidence:e.evidence}];
  return [];
 }),(_,v)=>typeof v==="bigint"?String(v)+"n":v));assert.equal(sale.region,localRegion);
 const {request}=sale.evidence,decision=request.localDecision;
 assert.ok(Number.isSafeInteger(decision)&&sale.causes.includes(decision));assert.equal(request.journeyEvent,undefined);
 const d=a.world.events(decision-1,1)[0].evidence.cognitiveChoice,o=d.offers.find(o=>o.id===d.decision.selected),root=d.input.graph.actions.find(x=>x.id===d.input.graph.roots[o.id]);
 assert.equal(o.input.context.localPurchase,true);assert.equal(o.input.context.merchant,request.merchant);
 assert.equal(root.delta.food,undefined);assert.equal(root.delta.cargo,o.input.context.maximum);assert.equal(root.delta.ownedSupplies,root.delta.cargo);
 assert.equal(d.decision.candidates.find(c=>c.id===o.id).costs.effort,0n);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 const stocks=a.ledger.deliveryState(request.merchant,localActor).stocks;
 assert.equal(stocks[0].amount,request.quantity);assert.equal(stocks.at(-1).amount,0n);
 assert.equal(a.ledger.account("cash.0").balance,3n-request.offer.legs[0].amount);
 assert.equal(a.world.locate(localActor).region,localRegion);
 assert.ok(!localEvents(a,"household.provisioning-travel.v1").length&&!localEvents(a,cargoDelivery).length);
 assert.throws(()=>a.ledger.previewCheckout(request,{expectedRevision:a.world.revision}),/Consumed or displaced local purchase decision/);
 const restored=purchaseTown({},a.checkpoint());localPair(a,b,24n);localPair(b,restored,24n);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 assert.equal(a.ledger.deliveryState(request.merchant,localActor).stocks[0].amount,request.quantity);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("co-located procurement cannot settle without an actual eligible local seller",()=>{
 const a=purchaseOpening();
 for(const m of a.layout.merchants)a.world.transferEntity({ordinal:m.actor,to:localHome,reason:"Authored absent merchant",expectedRevision:a.world.revision});
 const b=purchaseTown({},a.checkpoint());localPair(a,b,17n);
 assert.ok(a.world.entityHistory(localActor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.localPurchase===true)));
 assert.equal(localSales(a).length,0);assert.equal(a.ledger.account("cash.0").balance,3n);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);assert.equal(a.world.locate(localActor).region,localRegion);
});
test("local procurement remains opt-in and does not infer availability from an unrelated remote location",()=>{
 const legacy=town();localAt(legacy,localRegion);localCondition(legacy,localHome,"route-open",false);legacy.scheduler.advance(17n);
 assert.equal(localSales(legacy).length,0);
 const options={destinationDetours:true,siteDiscovery:true,destinationTravel:true};
 const a=purchaseTown(options);localAt(a,"journey-junction");
 const b=purchaseTown(options,a.checkpoint());localPair(a,b,17n);
 assert.equal(localSales(a).length,0);assert.equal(a.world.locate(localActor).region,"journey-junction");
 assert.ok(!a.world.entityHistory(localActor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.localPurchase===true)));
});

const deliveryOptions={localDelivery:true};
const blockedCargo="household.return-blocked.v1";
function deliveryOpening(){
 const a=purchaseOpening(deliveryOptions),b=purchaseTown(deliveryOptions,a.checkpoint());
 let sale;
 for(let at=1n;at<=17n&&!sale;at++){localPair(a,b,at);sale=localSales(a)[0];}
 assert.ok(sale,"Expected an independently selected local checkout");
 assert.equal(localEvents(a,cargoDelivery).length,0);assert.equal(localEvents(a,blockedCargo).length,0);
 return {a,b,sale};
}
function cargoRoute(t,value){localCondition(t,localHome,"route-open",value);}
function selectedDeliveries(t){
 return t.world.entityHistory(localActor).filter(e=>{
  const d=e.evidence?.cognitiveChoice;
  return d?.offers.some(o=>o.id===d.decision.selected&&o.input.context?.localDelivery===true);
 });
}
test("already purchased collection stock can return through a distinct selected delivery without any prior obstruction",()=>{
 const {a,b,sale}=deliveryOpening(),{merchant,quantity}=sale.evidence.request;
 cargoRoute(a,true);cargoRoute(b,true);
 assert.throws(()=>a.ledger.carryPurchase({merchant,buyer:localActor,to:localHome,quantity,deliveryContext:{decision:sale.evidence.request.localDecision}},{expectedRevision:a.world.revision}),/Invalid ranked local delivery/);
 const restored=purchaseTown(deliveryOptions,a.checkpoint());
 let delivered;
 for(let at=a.world.time+1n;at<=41n&&!delivered;at++){
  localPair(a,b,at);localPair(b,restored,at);
  delivered=localEvents(a,cargoDelivery)[0];
 }
 assert.ok(delivered,"Expected ranked direct delivery of owned stock");
 assert.equal(delivered.from,localRegion);assert.equal(delivered.to,localHome);
 assert.equal(delivered.evidence.request.quantity,quantity);assert.equal(delivered.evidence.request.returnContext,undefined);
 assert.equal(localEvents(a,blockedCargo).length,0);
 const decision=delivered.evidence.request.deliveryContext.decision,d=a.world.events(decision-1,1)[0],choice=d.evidence.cognitiveChoice,o=choice.offers.find(o=>o.id===choice.decision.selected);
 assert.ok(delivered.causes.includes(decision)&&delivered.causes.includes(sale.id)&&d.causes.includes(sale.id));
 assert.ok(decision>sale.id);assert.equal(o.input.context.localDelivery,true);assert.equal(o.input.context.sourceEvent,sale.id);
 const root=choice.input.graph.actions.find(x=>x.id===choice.input.graph.roots[o.id]);
 assert.equal(root.delta.cargo,-quantity);assert.equal(root.delta.food,quantity);assert.equal(root.delta.atHome,1n);assert.equal(root.delta.ownedSupplies,undefined);
 assert.equal(root.delta.effort,-1n);
 assert.equal(a.ledger.effortState(localActor).available,choice.input.opening.quantities.effort-1n);
 const stock=a.ledger.deliveryState(merchant,localActor).stocks;
 assert.equal(stock[0].amount,0n);
 assert.equal(delivered.evidence.targetStock.amount,0n);
 assert.ok(delivered.resources.some(x=>x.region===localHome&&x.credit===quantity));
 assert.equal(a.world.locate(localActor).region,localHome);
 assert.equal(localSales(a).length,1);
 assert.ok(localEvents(a,"town.homecoming.v1").some(e=>e.evidence.homecoming.arrival===delivered.id));
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("a selected delivery encountering an actual closure preserves collection stock and later ranks recovery",()=>{
 const {a,b,sale}=deliveryOpening(),{merchant,quantity}=sale.evidence.request;
 let blocked;
 for(let at=a.world.time+1n;at<=41n&&!blocked;at++){
  localPair(a,b,at);blocked=localEvents(a,blockedCargo)[0];
 }
 assert.ok(blocked,"Expected actual locally encountered delivery obstruction");
 const attempt=selectedDeliveries(a).find(e=>blocked.causes.includes(e.id));
 assert.ok(attempt);assert.equal(blocked.evidence.previous,attempt.id);
 assert.equal(localEvents(a,cargoDelivery).length,0);assert.equal(a.world.locate(localActor).region,localRegion);
 assert.equal(a.ledger.deliveryState(merchant,localActor).stocks[0].amount,quantity);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 const restored=purchaseTown(deliveryOptions,a.checkpoint());
 for(const t of [a,b,restored])cargoRoute(t,true);
 let delivered;
 for(let at=a.world.time+1n;at<=65n&&!delivered;at++){
  localPair(a,b,at);localPair(b,restored,at);delivered=localEvents(a,cargoDelivery)[0];
 }
 assert.ok(delivered,"Expected independently ranked recovery after actual closure");
 const r=delivered.evidence.request.returnContext;
 assert.ok(r&&r.blocked>=blocked.id);assert.equal(delivered.evidence.request.deliveryContext,undefined);
 assert.ok(delivered.causes.includes(r.blocked)&&delivered.causes.includes(r.decision));
 assert.equal(delivered.evidence.request.quantity,quantity);assert.equal(a.ledger.deliveryState(merchant,localActor).stocks[0].amount,0n);
 assert.equal(a.world.locate(localActor).region,localHome);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("local cargo delivery cannot be offered without stock or while the buyer is absent from its collection site",()=>{
 const {a,b,sale}=deliveryOpening(),{merchant,quantity}=sale.evidence.request;
 assert.ok(!a.world.entityHistory(localActor).some(e=>e.id<sale.id&&e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.localDelivery===true)));
 for(const t of [a,b]){assert.equal(t.world.condition(localHome,"route-open").value,false);localAt(t,localHome);}
 localPair(a,b,41n);
 assert.equal(localEvents(a,cargoDelivery).length,0);assert.equal(localEvents(a,blockedCargo).length,0);
 assert.equal(selectedDeliveries(a).length,0);
 assert.equal(a.ledger.deliveryState(merchant,localActor).stocks[0].amount,quantity);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

const purchaseDestinationOptions={siteDiscovery:true,destinationTravel:true,destinationDetours:true,localPurchase:true,purchaseDestinations:true,initial:12n};
const merchantSite="merchant.grocer",merchantDestinationOwner="activity.destination-travel:purchase-0-grocer",destinationStart="activity.destination-travel-start.v1",destinationMovement="activity.destination-travel.v1";
const purchaseDestinationTown=(checkpoint=null,options={})=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:{...purchaseDestinationOptions,...options},informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function purchaseDestinationOpening({knownSite=true,knownRoute=true,absentSeller=false,options={}}={}){
 const a=purchaseDestinationTown(null,options);
 if(knownSite){
  localAt(a,localRegion);a.agency.siteKnowledge.observe({actor:localActor,site:merchantSite,expectedRevision:a.world.revision});
 }
 localAt(a,"journey-junction");
 if(knownRoute){
  const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
  nav.observe({actor:localActor,node:"journey-junction",edge:"junction.market",mode:"walk",expectedRevision:a.world.revision});
 }
 for(const h of a.layout.homes)localCondition(a,h.home,"route-open",false);
 if(absentSeller)for(const m of a.layout.merchants)a.world.transferEntity({ordinal:m.actor,to:localHome,reason:"Authored absent merchant",expectedRevision:a.world.revision});
 return a;
}
const merchantStarts=t=>localEvents(t,destinationStart).filter(e=>e.evidence.destinationTravel.owner===merchantDestinationOwner);
function merchantArrivals(t){
 const starts=new Set(merchantStarts(t).map(e=>e.id));
 return localEvents(t,destinationMovement).filter(e=>starts.has(e.evidence.destinationTravel.start));
}
test("a known merchant destination ranks from an intermediate origin and actual local checkout remains a distinct decision",()=>{
 const a=purchaseDestinationOpening(),b=purchaseDestinationTown(a.checkpoint());
 let start;
 for(let at=1n;at<=9n&&!start;at++){localPair(a,b,at);start=merchantStarts(a)[0];}
 assert.ok(start,"Expected a ranked merchant-directed journey from the intermediate origin");
 const {context,decision}=start.evidence.destinationTravel,j=context.journey,d=a.world.events(decision-1,1)[0].evidence.cognitiveChoice;
 assert.equal(j.destination.kind,"merchant");assert.equal(j.destination.site,merchantSite);
 assert.deepEqual(j.route.nodes,["journey-junction",localRegion]);assert.equal(j.travelEffort,1n);
 assert.equal(j.activity.minimum.cash,2n);assert.deepEqual(j.activity.delta,{cash:-2n,cargo:1n});
 assert.equal(j.activity.duration,11n-(start.at+j.route.expectedTravelTicks)+1n);
 const root=d.input.graph.actions.find(x=>x.id===d.input.graph.roots[merchantDestinationOwner]);
 const suffix=d.input.graph.actions.find(x=>x.requires.includes(root.id));
 assert.equal(root.delta.cash,undefined);assert.equal(root.delta.cargo,undefined);
 assert.equal(suffix.delta.cargo,1n);assert.equal(suffix.delta.ownedSupplies,1n);assert.equal(suffix.delta.food,undefined);
 assert.equal(localSales(a).length,0);assert.equal(a.ledger.account("cash.0").balance,3n);
 const restored=purchaseDestinationTown(a.checkpoint());
 localPair(a,b,start.at+1n);localPair(b,restored,start.at+1n);
 const arrival=merchantArrivals(a)[0];assert.ok(arrival);assert.equal(arrival.from,"journey-junction");assert.equal(arrival.to,localRegion);
 assert.equal(localSales(a).length,0);assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 let sale;
 for(let at=a.world.time+1n;at<=17n&&!sale;at++){localPair(a,b,at);localPair(b,restored,at);sale=localSales(a)[0];}
 assert.ok(sale,"Expected independent co-located checkout after reaching the merchant");
 assert.ok(sale.id>arrival.id&&sale.evidence.request.localDecision>arrival.id);
 assert.notEqual(sale.evidence.request.localDecision,decision);assert.equal(sale.evidence.request.journeyEvent,undefined);
 assert.equal(a.ledger.deliveryState(sale.evidence.request.merchant,localActor).stocks[0].amount,sale.evidence.request.quantity);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("a remote merchant route requires separate local site recognition and actual route knowledge",()=>{
 for(const options of [{knownSite:false},{knownRoute:false}]){
  const a=purchaseDestinationOpening(options),b=purchaseDestinationTown(a.checkpoint());
  localPair(a,b,17n);
  assert.equal(merchantStarts(a).length,0);assert.equal(localSales(a).length,0);
  assert.equal(a.world.locate(localActor).region,"journey-junction");
  assert.ok(!a.world.entityHistory(localActor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.id===merchantDestinationOwner)));
 }
});
test("merchant destination travel does not remotely infer seller presence or grant a purchase on arrival",()=>{
 const a=purchaseDestinationOpening({absentSeller:true}),b=purchaseDestinationTown(a.checkpoint());
 let arrived;
 for(let at=1n;at<=10n&&!arrived;at++){localPair(a,b,at);arrived=merchantArrivals(a)[0];}
 assert.ok(arrived,"An unseen seller departure must not change known merchant-route access");
 assert.equal(a.world.locate(localActor).region,localRegion);
 localPair(a,b,17n);
 assert.equal(localSales(a).length,0);assert.equal(a.ledger.account("cash.0").balance,3n);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

const workDestinationOptions={siteDiscovery:true,destinationTravel:true,destinationDetours:true,localWork:true,workDestinations:true,initial:12n};
const workSite="workplace.grower",workDestinationOwner="activity.destination-travel:work-0-grower";
const workDestinationTown=(checkpoint=null)=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:workDestinationOptions,informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function workDestinationOpening({site=workSite,knownRoute=true,closedWork=false}={}){
 const a=workDestinationTown();
 if(site!==null){
  localAt(a,localRegion);a.agency.siteKnowledge.observe({actor:localActor,site,expectedRevision:a.world.revision});
 }
 localAt(a,"journey-junction");
 if(knownRoute){
  const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
  nav.observe({actor:localActor,node:"journey-junction",edge:"junction.market",mode:"walk",expectedRevision:a.world.revision});
 }
 for(const h of a.layout.homes)localCondition(a,h.home,"route-open",false);
 if(closedWork)localCondition(a,localRegion,"work-grower",false);
 return a;
}
const workStarts=t=>localEvents(t,destinationStart).filter(e=>e.evidence.destinationTravel.owner===workDestinationOwner);
function workArrivals(t){
 const starts=new Set(workStarts(t).map(e=>e.id));
 return localEvents(t,destinationMovement).filter(e=>starts.has(e.evidence.destinationTravel.start));
}
test("a recognized contracted workplace ranks from an intermediate origin with a timed shift and independent actual production",()=>{
 const a=workDestinationOpening(),b=workDestinationTown(a.checkpoint()),contract=a.contracts.find(c=>c.actor===localActor&&c.employer==="grower").id;
 let start;
 for(let at=1n;at<=9n&&!start;at++){localPair(a,b,at);start=workStarts(a)[0];}
 assert.ok(start,"Expected a ranked contracted workplace journey");
 const {context,decision}=start.evidence.destinationTravel,j=context.journey,d=a.world.events(decision-1,1)[0].evidence.cognitiveChoice;
 assert.equal(j.destination.kind,"workplace");assert.equal(j.destination.site,workSite);assert.deepEqual(j.route.nodes,["journey-junction",localRegion]);
 const arrivalAt=start.at+j.route.expectedTravelTicks,shiftStart=2n+((arrivalAt-2n)/24n+1n)*24n;
 assert.deepEqual(j.activity,{duration:shiftStart+3n+1n-arrivalAt,minimum:{effort:2n},delta:{effort:-2n,cash:3n},successBps:8000});
 const root=d.input.graph.actions.find(x=>x.id===d.input.graph.roots[workDestinationOwner]),suffix=d.input.graph.actions.find(x=>x.requires.includes(root.id));
 assert.equal(root.delta.cash,undefined);assert.equal(root.delta.effort,-1n);assert.equal(suffix.delta.cash,3n);assert.equal(suffix.delta.effort,-2n);
 assert.equal(a.ledger.serviceContract(contract).credited,0);assert.equal(a.ledger.account("cash.0").balance,3n);
 const restored=workDestinationTown(a.checkpoint());
 localPair(a,b,arrivalAt);localPair(b,restored,arrivalAt);
 const arrival=workArrivals(a)[0];assert.ok(arrival);assert.equal(arrival.from,"journey-junction");assert.equal(arrival.to,localRegion);
 assert.equal(a.ledger.serviceContract(contract).credited,0);assert.equal(a.ledger.account("cash.0").balance,3n);
 let shift=localEvents(a,localStart)[0];
 for(let at=a.world.time+1n;at<=shiftStart&&!shift;at++){localPair(a,b,at);localPair(b,restored,at);shift=localEvents(a,localStart)[0];}
 assert.ok(shift,"Expected separately selected local work");
 assert.equal(shift.evidence.contract,contract);assert.ok(shift.evidence.decision>decision);assert.ok(shift.id>arrival.id);
 assert.equal(a.ledger.serviceContract(contract).credited,0);
 localPair(a,b,shift.evidence.workAt);localPair(b,restored,shift.evidence.workAt);
 assert.equal(a.ledger.serviceContract(contract).credited,1);
 const production=a.world.events().find(e=>e.kind==="resource-flow"&&e.evidence?.localStart===shift.id);
 assert.ok(production&&production.causes.includes(shift.id));assert.equal(a.ledger.account("cash.0").balance,3n);
 localPair(a,b,shift.evidence.workAt+1n);localPair(b,restored,shift.evidence.workAt+1n);
 assert.equal(a.ledger.account("cash.0").balance,6n);assert.equal(localEvents(a,"employment.commute.v1").length,0);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("workplace travel does not infer unseen production closure or grant a shift on arrival",()=>{
 const a=workDestinationOpening({closedWork:true}),b=workDestinationTown(a.checkpoint()),contract=a.contracts.find(c=>c.actor===localActor&&c.employer==="grower").id;
 let arrival;
 for(let at=1n;at<=10n&&!arrival;at++){localPair(a,b,at);arrival=workArrivals(a)[0];}
 assert.ok(arrival,"Unseen workplace closure must not erase a known route or contract");
 localPair(a,b,31n);
 assert.equal(localEvents(a,localStart).length,0);assert.equal(a.ledger.serviceContract(contract).credited,0);
 assert.equal(a.ledger.account("cash.0").balance,3n);assert.equal(a.world.locate(localActor).region,localRegion);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("workplace routes require known site, route and matching actual contracted job",()=>{
 for(const options of [{site:null},{knownRoute:false},{site:"workplace.packer"}]){
  const a=workDestinationOpening(options),b=workDestinationTown(a.checkpoint());localPair(a,b,9n);
  assert.equal(workStarts(a).length,0);assert.equal(localEvents(a,localStart).length,0);
  assert.equal(a.world.locate(localActor).region,"journey-junction");
  assert.ok(!a.world.entityHistory(localActor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.journey?.destination?.kind==="workplace")));
 }
});
test("a route to a recognized workplace cannot forecast compensation beyond the last viable shift",()=>{
 const a=workDestinationOpening({knownRoute:false});
 a.scheduler.advance(74n);
 assert.equal(a.world.locate(localActor).region,"journey-junction");
 const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){}
 nav.observe({actor:localActor,node:"journey-junction",edge:"junction.market",mode:"walk",expectedRevision:a.world.revision});
 const b=workDestinationTown(a.checkpoint());localPair(a,b,80n);
 assert.equal(workStarts(a).length,0);
 assert.ok(!a.world.entityHistory(localActor).some(e=>e.at>=74n&&e.evidence?.cognitiveChoice?.offers.some(o=>o.id===workDestinationOwner)));
 assert.equal(a.world.locate(localActor).region,"journey-junction");
});

const portableOptions={portablePurchases:true};
const portableTown=(checkpoint=null)=>purchaseTown(portableOptions,checkpoint);
const portableFlows=t=>t.world.events().filter(e=>e.flowId==="economy.portable-purchase.v1"&&e.evidence.request.buyer===localActor);
const advanceUntil=(a,b,predicate,limit)=>{for(let at=a.world.time+1n;at<=limit&&!predicate();at++)localPair(a,b,at);return predicate()};
test("portable pickup and deposit are independently ranked with actual provenance, conservation and checkpoint parity",()=>{
 const a=purchaseOpening(portableOptions),b=portableTown(a.checkpoint());
 const sale=advanceUntil(a,b,()=>localSales(a)[0],17n);assert.ok(sale);
 const {merchant,quantity}=sale.evidence.request;
 assert.equal(a.ledger.deliveryState(merchant,localActor).portable.quantity,0n);
 for(const t of [a,b])cargoRoute(t,true);
 const pickup=advanceUntil(a,b,()=>portableFlows(a).find(e=>e.evidence.request.phase==="pickup"),41n);assert.ok(pickup,"Expected an independently ranked pickup");
 const inspect=(e,phase)=>{
  const id=e.evidence.request.localDecision,choice=a.world.events(id-1,1)[0],d=choice.evidence.cognitiveChoice,o=d.offers.find(o=>o.id===d.decision.selected),g=d.input.graph,root=g.actions.find(x=>x.id===g.roots[o.id]);
  assert.equal(o.input.context.phase,phase);assert.equal(o.input.context.quantity,quantity);assert.ok(e.causes.includes(id)&&e.causes.includes(o.input.context.sourceEvent)&&choice.causes.includes(o.input.context.sourceEvent));
  assert.equal(root.delta.ownedSupplies,undefined);return {g,root,source:o.input.context.sourceEvent};
 };
 const p=inspect(pickup,"pickup");assert.equal(p.source,sale.id);assert.equal(p.root.delta.food,undefined);assert.equal(p.root.delta.cargo,-quantity);assert.equal(p.root.delta.heldCargo,quantity);
 assert.ok(p.g.actions.some(x=>x.requires.includes(p.root.id+"-travel")&&x.delta.food===quantity));
 assert.equal(a.world.locate(localActor).region,localRegion);assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 assert.equal(a.ledger.deliveryState(merchant,localActor).portable.quantity,quantity);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 const restored=portableTown(a.checkpoint());
 for(const t of [a,b,restored])localAt(t,localHome);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 let deposit;
 for(let at=a.world.time+1n;at<=65n&&!deposit;at++){localPair(a,b,at);localPair(b,restored,at);deposit=portableFlows(a).find(e=>e.evidence.request.phase==="deposit");}
 assert.ok(deposit,"Expected independently ranked deposit");const d=inspect(deposit,"deposit");
 assert.equal(d.source,pickup.id);assert.equal(d.root.delta.food,quantity);assert.equal(d.root.delta.heldCargo,-quantity);
 assert.equal(a.ledger.deliveryState(merchant,localActor).portable.quantity,0n);
 assert.ok(deposit.resources.some(x=>x.region===localHome&&x.credit===quantity));
 assert.equal(localEvents(a,cargoDelivery).length,0);assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("portable operations cannot use a checkout decision or offer remote collection",()=>{
 const a=purchaseOpening(portableOptions),b=portableTown(a.checkpoint()),sale=advanceUntil(a,b,()=>localSales(a)[0],17n);assert.ok(sale);
 const {merchant,quantity,localDecision}=sale.evidence.request,cp=a.world.checkpoint();
 assert.throws(()=>a.ledger.movePortablePurchase({merchant,buyer:localActor,phase:"pickup",quantity,assent:true,localDecision},{expectedRevision:a.world.revision}),/Invalid .*portable purchase/);
 assert.deepEqual(a.world.checkpoint(),cp);
 for(const t of [a,b])localAt(t,localHome);
 localPair(a,b,a.world.time+5n);
 assert.equal(portableFlows(a).length,0);assert.equal(a.ledger.deliveryState(merchant,localActor).stocks[0].amount,quantity);
 assert.ok(!a.world.entityHistory(localActor).some(e=>e.id>sale.id&&e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.kind==="portablePurchase")));
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

const cargoDestinationOptions={localPurchase:true,portablePurchases:true,cargoDestinations:true,siteDiscovery:true,destinationTravel:true,destinationDetours:true,initial:12n};
const cargoDestinationOwner="activity.destination-travel:cargo-0";
const cargoDestinationTown=(checkpoint=null)=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:cargoDestinationOptions,informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function cargoDestinationOpening({held=true,knownSite=true,knownRoute=true,settled=true}={}){
 const a=cargoDestinationTown(),w=a.world,l=a.ledger,nav=a.agency.discovery;
 const observe=(node,edge)=>{while(!nav.sync({budget:2048}).complete){};nav.observe({actor:localActor,node,edge,mode:"walk",expectedRevision:w.revision});};
 if(knownSite)a.agency.siteKnowledge.observe({actor:localActor,site:"storage."+localHome,expectedRevision:w.revision});
 for(const h of a.layout.homes)localCondition(a,h.home,"route-open",false);
 if(knownRoute){
  localAt(a,"journey-junction");observe("journey-junction","junction."+localHome);observe("journey-junction","junction.alternate");
  localAt(a,"journey-alternate");observe("journey-alternate","alternate."+localHome);
 }
 localAt(a,localRegion);if(knownRoute)observe(localRegion,"market.junction");
 if(!settled)return {a,pickup:null,sale:null};
 const seller=a.layout.merchants.find(m=>m.id==="grocer").actor;
 const sale=l.checkout({merchant:"grocer",quantity:1n,buyerAssent:true,offer:{buyer:localActor,seller,purpose:"Authored settled cargo opening",legs:[{from:"cash.0",to:"cash."+seller,amount:2n,method:"cash"}],assessments:[{actor:seller,value:9000,basis:"Local assent"}]}},{expectedRevision:w.revision});
 assert.equal(sale.outcome,"settled");
 const pickup=held?l.movePortablePurchase({merchant:"grocer",buyer:localActor,phase:"pickup",quantity:1n,assent:true},{expectedRevision:w.revision}):null;
 return {a,pickup,sale};
}
const cargoStarts=t=>localEvents(t,destinationStart).filter(e=>e.evidence.destinationTravel.owner===cargoDestinationOwner);
const cargoMoves=t=>{const starts=new Set(cargoStarts(t).map(e=>e.id));return localEvents(t,destinationMovement).filter(e=>starts.has(e.evidence.destinationTravel.start));};
const cargoBlocked=t=>localEvents(t,"activity.destination-travel-blocked.v1").filter(e=>e.evidence.destinationTravel.owner===cargoDestinationOwner);
test("held cargo motivates multi-edge storage travel, survives an encountered closure and reroutes before independent deposit",()=>{
 const {a,pickup}=cargoDestinationOpening(),b=cargoDestinationTown(a.checkpoint()),asset={kind:"purchase",id:"purchase.grocer.0"};
 const first=advanceUntil(a,b,()=>cargoStarts(a)[0],12n);assert.ok(first,"Expected held cargo to motivate travel");
 const j=first.evidence.destinationTravel.context.journey,d=a.world.events(first.evidence.destinationTravel.decision-1,1)[0].evidence.cognitiveChoice;
 assert.deepEqual(j.route.nodes,[localRegion,"journey-junction",localHome]);assert.deepEqual(j.cargo,{merchant:"grocer",asset:asset.id,quantity:1n,sourceEvent:pickup.eventId});
 assert.ok(j.causes.includes(pickup.eventId));assert.deepEqual(j.activity.delta,{heldCargo:-1n,food:1n});
 const root=d.input.graph.actions.find(x=>x.id===d.input.graph.roots[cargoDestinationOwner]),suffix=d.input.graph.actions.find(x=>x.requires.includes(root.id)),deposit=d.input.graph.actions.find(x=>x.requires.includes(suffix.id));
 assert.equal(root.delta.food,undefined);assert.equal(suffix.delta.food,undefined);assert.equal(deposit.delta.food,1n);assert.equal(deposit.delta.ownedSupplies,undefined);
 localPair(a,b,first.at+1n);
 const checkHeld=region=>{const v=a.ledger.custodyLocations(asset);assert.equal(v.quantity,1n);assert.equal(v.lastEvent,pickup.eventId);assert.equal(v.lots[0].region,region);assert.equal(a.world.resource(localHome,"pantry").amount,0n);assert.ok(Object.values(townSummary(a).checks).every(Boolean));};
 assert.equal(cargoMoves(a)[0].to,"journey-junction");checkHeld("journey-junction");
 for(const t of [a,b])localCondition(t,localHome,"cargo-approach-open",false);
 const restored=cargoDestinationTown(a.checkpoint());
 let blocked,arrived;
 for(let at=a.world.time+1n;at<=22n&&!arrived;at++){
  localPair(a,b,at);localPair(b,restored,at);
  blocked=cargoBlocked(a)[0];arrived=cargoMoves(a).find(e=>e.to===localHome);
  if(!arrived)checkHeld(a.world.locate(localActor).region);
 }
 assert.ok(blocked,"Expected actual encountered cargo approach closure");assert.ok(arrived,"Expected alternate route to storage");
 assert.deepEqual(cargoMoves(a).map(e=>e.to),["journey-junction","journey-alternate",localHome]);
 assert.ok(cargoStarts(a).some(e=>e.evidence.destinationTravel.context.journey.previous===blocked.id));
 const flows=portableFlows(a),final=flows.find(e=>e.evidence.request.phase==="deposit");
 // Deposit may be separately selected on the same tick as arrival.
 if(!final)checkHeld(localHome);
 let deposited=final;
 for(let at=a.world.time+1n;at<=23n&&!deposited;at++){localPair(a,b,at);localPair(b,restored,at);deposited=portableFlows(a).find(e=>e.evidence.request.phase==="deposit");}
 assert.ok(deposited);assert.ok(deposited.id>arrived.id);assert.ok(deposited.evidence.request.localDecision>arrived.id);
 assert.equal(a.ledger.custodyLocations(asset).quantity,0n);assert.equal(a.world.resource(localHome,"pantry").amount,1n);
 assert.equal(localEvents(a,cargoDelivery).length,0);assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("storage travel requires held cargo, recognized storage and known route",()=>{
 for(const options of [{held:false},{knownSite:false},{knownRoute:false}]){
  const {a}=cargoDestinationOpening(options),b=cargoDestinationTown(a.checkpoint());
  // No held cargo at the initial decision is not the same as no owned stock.
  // A later independently selected pickup may make travel eligible.
  localPair(a,b,1n);
  assert.equal(cargoStarts(a).length,0);
  assert.ok(!a.world.entityHistory(localActor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.id===cargoDestinationOwner)));
  assert.equal(a.world.resource(localHome,"pantry").amount,0n);
  assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 }
});

test("ordinary autonomous checkout, route-aware pickup, storage travel, deposit and actual consumption form a conserved causal sequence",()=>{
 const {a}=cargoDestinationOpening({settled:false}),b=cargoDestinationTown(a.checkpoint());
 const sale=advanceUntil(a,b,()=>localSales(a)[0],17n);assert.ok(sale,"Expected autonomous checkout");
 const pickup=advanceUntil(a,b,()=>portableFlows(a).find(e=>e.evidence.request.phase==="pickup"),19n);assert.ok(pickup,"Expected autonomous route-aware pickup");
 const q=sale.evidence.request.quantity,merchant=sale.evidence.request.merchant,asset={kind:"purchase",id:"purchase."+merchant+".0"};
 const choice=a.world.events(pickup.evidence.request.localDecision-1,1)[0],d=choice.evidence.cognitiveChoice,o=d.offers.find(x=>x.id===d.decision.selected),r=o.input.context.storageRoute,g=d.input.graph,root=g.actions.find(x=>x.id===g.roots[o.id]),travel=g.actions.find(x=>x.requires.includes(root.id)),futureDeposit=g.actions.find(x=>x.requires.includes(travel.id));
 assert.ok(pickup.causes.includes(sale.id));assert.deepEqual(r.nodes,[localRegion,"journey-junction",localHome]);assert.equal(r.travelTicks,2n);assert.equal(r.travelEffort,2n);
 assert.ok(r.causes.every(id=>choice.causes.includes(id)));assert.equal(root.delta.food,undefined);assert.equal(root.delta.ownedSupplies,undefined);assert.equal(travel.delta.effort,-2n);assert.equal(travel.delta.food,undefined);assert.equal(futureDeposit.delta.food,q);
 assert.equal(a.ledger.custodyLocations(asset).quantity,q);assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 const restored=cargoDestinationTown(a.checkpoint());let deposited;
 for(let at=a.world.time+1n;at<=23n&&!deposited;at++){localPair(a,b,at);localPair(b,restored,at);deposited=portableFlows(a).find(e=>e.evidence.request.phase==="deposit");}
 assert.ok(deposited,"Expected autonomous storage deposit before meal");
 const moves=cargoMoves(a);assert.deepEqual(moves.map(e=>e.to),["journey-junction",localHome]);
 assert.ok(pickup.id>sale.id&&moves[0].id>pickup.id&&deposited.id>moves.at(-1).id&&deposited.evidence.request.localDecision>moves.at(-1).id);
 assert.equal(a.ledger.custodyLocations(asset).quantity,0n);assert.equal(a.world.resource(localHome,"pantry").amount,q);
 localPair(a,b,24n);localPair(b,restored,24n);
 const meal=a.world.events().find(e=>e.interactionId==="household.consumption.v1"&&e.evidence.binding.id===localHome);
 assert.ok(meal&&meal.causes.includes(deposited.id));assert.equal(meal.resources[0].debit,q);assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 assert.ok(meal.evidence.plan.rows.some(x=>x.ordinal===localActor&&x.allocated>0n));
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("route-aware pickup does not invent a storage trip from a missing site or unknown directed route",()=>{
 for(const options of [{knownSite:false},{knownRoute:false}]){
  const {a}=cargoDestinationOpening({...options,held:false}),b=cargoDestinationTown(a.checkpoint());
  localPair(a,b,9n);
  assert.equal(portableFlows(a).length,0);assert.equal(cargoStarts(a).length,0);
  assert.equal(a.ledger.deliveryState("grocer",localActor).stocks[0].amount,1n);
  assert.ok(!a.world.entityHistory(localActor).some(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.kind==="portablePurchase"&&o.input.context.phase==="pickup")));
  assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 }
});

const fullProvisioningOptions={...cargoDestinationOptions,purchaseDestinations:true,localWork:true,homeWeight:0.5};
const fullProvisioningTown=(checkpoint=null)=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:fullProvisioningOptions,informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function homeProvisioningOpening({returnKnown=true}={}){
 const a=fullProvisioningTown(),w=a.world,nav=a.agency.discovery;
 const observe=(node,edge)=>{while(!nav.sync({budget:2048}).complete){};nav.observe({actor:localActor,node,edge,mode:"walk",expectedRevision:w.revision});};
 a.agency.siteKnowledge.observe({actor:localActor,site:"storage."+localHome,expectedRevision:w.revision});
 localAt(a,localRegion);a.agency.siteKnowledge.observe({actor:localActor,site:merchantSite,expectedRevision:w.revision});
 if(returnKnown){observe(localRegion,"market.junction");localAt(a,"journey-junction");observe("journey-junction","junction."+localHome);}
 localAt(a,localHome);
 return a;
}
test("a resident starts at home and ranks merchant access with conditional pickup return and deposit before independently completing the loop",()=>{
 const a=homeProvisioningOpening(),b=fullProvisioningTown(a.checkpoint());
 assert.equal(a.world.locate(localActor).region,localHome);
 const departure=advanceUntil(a,b,()=>merchantStarts(a)[0],8n);assert.ok(departure,"Expected resident to select merchant access from home");
 const {context,decision}=departure.evidence.destinationTravel,j=context.journey,r=j.activity.storageRoute,d=a.world.events(decision-1,1)[0].evidence.cognitiveChoice;
 assert.equal(j.destination.origin,localHome);assert.deepEqual(j.route.nodes,[localHome,localRegion]);assert.deepEqual(r.nodes,[localRegion,"journey-junction",localHome]);
 assert.equal(j.activity.followups.length,3);assert.ok(r.causes.every(x=>d.offers.find(o=>o.id===merchantDestinationOwner).causes.includes(x)));
 const q=j.activity.delta.cargo,root=d.input.graph.actions.find(x=>x.id===d.input.graph.roots[merchantDestinationOwner]),chain=[root];
 while(true){const next=d.input.graph.actions.find(x=>x.requires.includes(chain.at(-1).id));if(!next)break;chain.push(next);}
 assert.equal(chain.length,5);assert.equal(root.delta.atHome,-1n);assert.equal(root.delta.food,undefined);assert.equal(chain[1].delta.cargo,q);assert.equal(chain[2].delta.heldCargo,q);assert.equal(chain[3].delta.effort,-2n);assert.equal(chain[3].delta.atHome,1n);assert.equal(chain[4].delta.food,q);assert.equal(chain[4].delta.ownedSupplies,undefined);
 assert.equal(localSales(a).length,0);assert.equal(portableFlows(a).length,0);
 const restored=fullProvisioningTown(a.checkpoint());
 let deposit;
 for(let at=a.world.time+1n;at<=23n&&!deposit;at++){localPair(a,b,at);localPair(b,restored,at);deposit=portableFlows(a).find(e=>e.evidence.request.phase==="deposit");}
 assert.ok(deposit,"Expected independent actual deposit from a home-origin trip");
 const arrival=merchantArrivals(a)[0],sale=localSales(a)[0],pickup=portableFlows(a).find(e=>e.evidence.request.phase==="pickup"),moves=cargoMoves(a);
 assert.ok(arrival&&sale&&pickup&&moves.length>=2);assert.equal(arrival.from,localHome);assert.equal(arrival.to,localRegion);
 assert.ok(departure.id<arrival.id&&arrival.id<sale.id&&sale.id<pickup.id&&pickup.id<moves[0].id&&moves.find(e=>e.to===localHome).id<deposit.id);
 assert.equal(a.world.resource(localHome,"pantry").amount,deposit.evidence.request.quantity);
 assert.equal(a.ledger.deliveryState(deposit.evidence.request.merchant,localActor).portable.quantity,0n);
 localPair(a,b,24n);localPair(b,restored,24n);
 const meal=a.world.events().find(e=>e.interactionId==="household.consumption.v1"&&e.evidence.binding.id===localHome);
 assert.ok(meal&&meal.id>deposit.id&&meal.resources[0].debit>0n);assert.ok(meal.evidence.plan.rows.some(x=>x.ordinal===localActor&&x.allocated>0n));
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("prospective merchant access does not invent a return path from the hypothetical merchant origin",()=>{
 const a=homeProvisioningOpening({returnKnown:false}),b=fullProvisioningTown(a.checkpoint());localPair(a,b,3n);
 const offers=a.world.entityHistory(localActor).flatMap(e=>e.evidence?.cognitiveChoice?.offers??[]).filter(o=>o.id===merchantDestinationOwner);
 assert.ok(offers.length>0);assert.ok(offers.every(o=>o.input.context.journey.activity?.storageRoute===undefined&&o.input.context.journey.activity?.followups===undefined));
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("scheduled employment duties retain exact fulfillment and missed boundaries for both parties across restoration",()=>{
 const options={employmentDuties:true},a=localOpening(options),b=localTown(options,a.checkpoint()),contract=a.contracts[0].id,employer=a.ledger.serviceContract(contract).debtor;
 const history=t=>t.employmentObligations.history({contract,party:localActor});
 assert.equal(a.employmentObligations.calendar({contract,party:employer}).firstDue,5n);
 localPair(a,b,2n);assert.deepEqual(history(a),[]);
 localPair(a,b,5n);
 const [first]=history(a);assert.equal(first.outcome.status,"fulfilled");assert.equal(first.outcome.occurrence.due,5n);
 const flow=a.world.events(first.outcome.fulfilled-1,1)[0],record=a.world.events(first.event-1,1)[0];
 assert.equal(flow.evidence.contract,contract);assert.ok(record.causes.includes(flow.id));assert.ok(record.causes.includes(first.outcome.started));
 assert.equal(a.ledger.serviceContract(contract).credited,1);
 assert.deepEqual(a.employmentObligations.history({contract,party:employer}),history(a));
 assert.throws(()=>a.employmentObligations.history({contract,party:1n}),/contract party/);
 const restored=localTown(options,a.checkpoint());
 for(const t of [a,b,restored]){if(t.world.locate(localActor).region!==localHome)localAt(t,localHome);}
 localPair(a,b,29n);localPair(b,restored,29n);
 const [p,q]=history(a);assert.equal(q.previous,p.event);assert.equal(q.outcome.status,"not-started");assert.equal(q.outcome.occurrence.sequence,1n);
 assert.equal(q.outcome.fulfilled,null);assert.equal(a.ledger.serviceContract(contract).credited,1);
 const before=a.checkpoint();assert.deepEqual(history(a),history(restored));assert.equal(a.employmentObligations.verifyHistory(),restored.employmentObligations.verifyHistory());assert.deepEqual(a.checkpoint(),before);
});
test("interrupted shift duty is not classified as nonattendance or credited production",()=>{
 const options={employmentDuties:true},a=localOpening(options),b=localTown(options,a.checkpoint()),contract=a.contracts[0].id;
 localPair(a,b,2n);const start=localEvents(a,localStart)[0];assert.ok(start);
 localCondition(a,localRegion,"work-grower",false);localCondition(b,localRegion,"work-grower",false);
 localPair(a,b,3n);const interruption=localEvents(a,"employment.shift-interrupted.v1")[0];assert.ok(interruption);
 localCondition(a,localRegion,"work-grower",true);localCondition(b,localRegion,"work-grower",true);
 localPair(a,b,5n);
 const [r]=a.employmentObligations.history({contract,party:localActor});
 assert.equal(r.outcome.status,"interrupted");assert.equal(r.outcome.started,start.id);assert.equal(r.outcome.interrupted,interruption.id);assert.equal(r.outcome.fulfilled,null);
 assert.equal(a.ledger.serviceContract(contract).credited,0);assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

const attendanceOptions={employmentDuties:true,employmentAttendance:true};
test("local employer recognizes actual start and completion from workplace roster without acquiring private worker motives",()=>{
 const a=localOpening(attendanceOptions),b=localTown(attendanceOptions,a.checkpoint()),contract=a.contracts[0].id,actor=a.ledger.serviceContract(contract).debtor;
 const query={contract,actor,due:5n},view=t=>t.employmentAttendance.assessment(query);
 localPair(a,b,2n);assert.equal(view(a).start,"local-start-recorded");assert.equal(view(a).completion,"unknown");
 const restored=localTown(attendanceOptions,a.checkpoint());
 localPair(a,b,5n);localPair(b,restored,5n);
 const r=view(a);assert.equal(r.start,"local-start-recorded");assert.equal(r.completion,"local-completion-recorded");assert.equal(r.reason,"unknown");assert.equal(r.causes.length,2);
 const rows=a.employmentAttendance.observations({contract,actor}),duty=a.employmentObligations.history({contract,party:actor})[0];
 assert.equal(rows[0].witness,duty.outcome.started);assert.equal(rows[1].witness,duty.outcome.fulfilled);
 for(const row of rows){const e=a.world.events(row.event-1,1)[0];assert.equal(e.ranges[0].start,actor);assert.equal(e.region,localRegion);assert.ok(!e.causes.includes(duty.event));}
 assert.deepEqual(view(restored),r);assert.throws(()=>a.employmentAttendance.observations({contract,actor:localActor}),/observing employer/);
 const before=a.checkpoint();a.employmentAttendance.verifyHistory();assert.deepEqual(a.checkpoint(),before);
});
test("local roster with no qualifying shift records does not diagnose worker absence or misconduct",()=>{
 const a=localOpening(attendanceOptions);localCondition(a,localRegion,"work-grower",false);
 const b=localTown(attendanceOptions,a.checkpoint()),contract=a.contracts[0].id,actor=a.ledger.serviceContract(contract).debtor;
 localPair(a,b,5n);
 const r=a.employmentAttendance.assessment({contract,actor,due:5n});
 assert.equal(r.start,"no-local-start-record");assert.equal(r.completion,"no-local-completion-record");assert.equal(r.reason,"unknown");
 assert.equal(a.world.locate(localActor).region,localRegion);
 assert.equal(a.employmentObligations.history({contract,party:actor})[0].outcome.status,"not-started");
 assert.ok(a.employmentAttendance.observations({contract,actor}).every(x=>x.witness===null));
});
test("remote employer misses local start sample and cannot recover it from authoritative duty history",()=>{
 const a=localOpening(attendanceOptions),contract=a.contracts[0].id,actor=a.ledger.serviceContract(contract).debtor;
 const move=(t,to)=>t.world.transferEntity({ordinal:actor,to,reason:"Authored employer location for attendance test",expectedRevision:t.world.revision});
 move(a,localHome);const b=localTown(attendanceOptions,a.checkpoint());
 localPair(a,b,2n);assert.equal(a.employmentAttendance.assessment({contract,actor,due:5n}).start,"unknown");
 const restored=localTown(attendanceOptions,a.checkpoint());
 for(const t of [a,b,restored])move(t,localRegion);
 localPair(a,b,5n);localPair(b,restored,5n);
 const r=a.employmentAttendance.assessment({contract,actor,due:5n});
 assert.equal(r.start,"unknown");assert.equal(r.completion,"local-completion-recorded");assert.equal(r.reason,"unknown");assert.equal(r.causes.length,1);
 const duty=a.employmentObligations.history({contract,party:actor})[0];assert.equal(duty.outcome.status,"fulfilled");assert.ok(duty.outcome.started);
 assert.deepEqual(restored.employmentAttendance.assessment({contract,actor,due:5n}),r);
});

const relationshipOptions={...attendanceOptions,employmentExplanations:true};
const relationQuery=t=>({contract:t.contracts[0].id,actor:t.ledger.serviceContract(t.contracts[0].id).debtor});
const revision=t=>({expectedRevision:t.world.revision});
function employeeExpression(t,reason,due=5n){
 const {contract}=relationQuery(t),r=t.employmentRelationship;
 const payload=r.prepare({actor:localActor,contract,due,reason,...revision(t)});
 const choice=r.express({actor:localActor,payload:payload.id,...revision(t)});
 assert.ok(choice.expression);
 return {payload,choice,expression:choice.expression};
}
test("employment explanation medium is opt-in and requires attendance and communication",()=>{
 assert.throws(()=>localTown({employmentExplanations:true}),/employment explanation policy/);
 assert.throws(()=>localTown({...relationshipOptions,communication:false}),/local communication/);
 const a=localOpening(attendanceOptions);
 assert.equal(a.employmentRelationship,undefined);
});
test("an employee assertion is not received knowledge, and a considered claim does not establish excusal or truth",()=>{
 const a=localOpening(relationshipOptions),q=relationQuery(a),r=a.employmentRelationship;
 localCondition(a,localRegion,"work-grower",false);
 a.scheduler.advance(5n);
 assert.equal(r.history(q).reviews[0].disposition,"seek-discussion");
 const {payload,expression}=employeeExpression(a,"personal-circumstance");
 assert.equal(payload.evidence.informationPayload.sourceEvent,null);
 assert.throws(()=>r.appraise({actor:q.actor,expression,...revision(a)}),/understood local interpretation/);
 assert.equal(r.history(q).explanations.length,0);
 const interpretation=r.receive({actor:q.actor,expression,attentive:true,...revision(a)});
 const decision=r.appraise({actor:q.actor,expression,...revision(a)});
 assert.equal(decision.result.status,"consider");
 const row=r.history(q).explanations[0];
 assert.equal(row.interpretation,interpretation.id);
 assert.ok(row.causes.includes(interpretation.id));
 assert.equal(row.reason,"personal-circumstance");
 assert.equal(Object.hasOwn(row,"sourceEvent"),false);
 const next=r.review({...q,due:5n,...revision(a)});
 assert.equal(next.result.status,"defer");
 assert.equal(r.history(q).reviews[1].previous,r.history(q).reviews[0].event);
 assert.equal(a.employmentAttendance.assessment({...q,due:5n}).reason,"unknown");
 assert.equal(a.ledger.serviceContract(q.contract).credited,0);
 assert.throws(()=>r.appraise({actor:q.actor,expression,...revision(a)}),/already appraised/);
 assert.equal(r.review({...q,due:5n,...revision(a)}),null);
 const checkpoint=a.checkpoint(),b=localTown(relationshipOptions,checkpoint);
 assert.deepEqual(b.employmentRelationship.history(q),r.history(q));
 assert.equal(b.employmentRelationship.verifyHistory(),r.verifyHistory());
 assert.deepEqual(a.checkpoint(),checkpoint);
 localPair(a,b,8n);
});
test("conflicting claimed inability is withheld on local evidence without retroactive changes to earned work",()=>{
 const a=localOpening(relationshipOptions),q=relationQuery(a),r=a.employmentRelationship;
 a.scheduler.advance(5n);
 assert.equal(a.employmentObligations.history({contract:q.contract,party:localActor})[0].outcome.status,"fulfilled");
 assert.equal(r.history(q).reviews[0].disposition,"retain");
 const {expression}=employeeExpression(a,"unable-to-attend");
 r.receive({actor:q.actor,expression,attentive:true,...revision(a)});
 const decision=r.appraise({actor:q.actor,expression,...revision(a)});
 assert.equal(decision.result.status,"withhold");
 const e=r.history(q).explanations[0];assert.equal(e.conflict,true);
 assert.ok(e.attendance.some(x=>x.status==="local-start-recorded"));
 assert.equal(a.ledger.serviceContract(q.contract).credited,1);
 assert.throws(()=>r.history({contract:q.contract,actor:localActor}),/relevant contract party/);
 assert.throws(()=>r.prepare({actor:q.actor,contract:q.contract,due:5n,reason:"personal-circumstance",...revision(a)}),/relevant contract party/);
 assert.ok(r.verifyHistory()>=2);
});
test("unattended explanation is not appraised and a remote employer receives no automatic knowledge",()=>{
 const a=localOpening(relationshipOptions),q=relationQuery(a),r=a.employmentRelationship;
 const {expression}=employeeExpression(a,"unable-to-attend");
 assert.equal(r.receive({actor:q.actor,expression,attentive:false,...revision(a)}),null);
 assert.throws(()=>r.appraise({actor:q.actor,expression,...revision(a)}),/understood local interpretation/);
 a.world.transferEntity({ordinal:q.actor,to:localHome,reason:"Employer away from roster",...revision(a)});
 localCondition(a,localRegion,"work-grower",false);
 const b=localTown(relationshipOptions,a.checkpoint());
 localPair(a,b,5n);
 assert.deepEqual(r.history(q),{explanations:[],reviews:[]});
 assert.equal(r.review({...q,due:5n,...revision(a)}),null);
 assert.equal(a.employmentAttendance.assessment({...q,due:5n}).completion,"unknown");
});
test("an actual interrupted shift can produce an autonomous local explanation and independent employer review across restoration",()=>{
 const a=localOpening(relationshipOptions),b=localTown(relationshipOptions,a.checkpoint()),q=relationQuery(a);
 localPair(a,b,2n);
 for(const t of [a,b])localCondition(t,localRegion,"work-grower",false);
 localPair(a,b,3n);
 const interruption=localEvents(a,"employment.shift-interrupted.v1")[0];assert.ok(interruption);
 const early=a.employmentRelationship.history(q);
 assert.equal(early.explanations.length,1,"Interrupted local worker can communicate before competing activities occupy the later due boundary");
 assert.equal(early.reviews.length,0);
 const appraisal=a.world.events(early.explanations[0].event-1,1)[0];
 assert.equal(appraisal.at,interruption.at);
 assert.ok(interruption.id<appraisal.id);
 for(const t of [a,b])localCondition(t,localRegion,"work-grower",true);
 const restored=localTown(relationshipOptions,a.checkpoint());
 localPair(a,b,5n);localPair(b,restored,5n);
 const r=a.employmentRelationship.history(q);
 assert.ok(r.reviews.length);
 // The scheduled due-boundary retry must not repeat an already appraised claim.
 assert.equal(r.explanations.length,1);
 assert.deepEqual(r.explanations,early.explanations);
 assert.equal(r.explanations[0].reason,"unable-to-complete");
 const prepared=a.world.events().find(e=>e.evidence?.informationPayload?.sourceEvent===interruption.id);
 assert.ok(prepared);
 assert.ok(prepared.causes.includes(interruption.id));
 assert.ok(!r.explanations[0].causes.includes(interruption.id));
 assert.deepEqual(restored.employmentRelationship.history(q),r);
 assert.equal(a.employmentRelationship.verifyHistory(),restored.employmentRelationship.verifyHistory());
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("interruption opportunity does not communicate with a remote employer and due-boundary retry does not invent a meeting",()=>{
 const a=localOpening(relationshipOptions),q=relationQuery(a);
 a.world.transferEntity({ordinal:q.actor,to:localHome,reason:"Employer away during interruption",...revision(a)});
 const b=localTown(relationshipOptions,a.checkpoint());
 localPair(a,b,2n);
 for(const t of [a,b])localCondition(t,localRegion,"work-grower",false);
 localPair(a,b,3n);
 const interruption=localEvents(a,"employment.shift-interrupted.v1")[0];assert.ok(interruption);
 assert.equal(a.employmentRelationship.history(q).explanations.length,0);
 assert.ok(!a.world.events().some(e=>e.evidence?.informationPayload?.sourceEvent===interruption.id));
 const restored=localTown(relationshipOptions,a.checkpoint());
 localPair(a,b,5n);localPair(b,restored,5n);
 assert.deepEqual(a.employmentRelationship.history(q),{explanations:[],reviews:[]});
 assert.equal(a.employmentRelationship.verifyHistory(),restored.employmentRelationship.verifyHistory());
});

const consequenceOptions={...relationshipOptions,employmentConsequences:true};
test("employment consequences require opt-in and actual personal employer notice",()=>{
 assert.throws(()=>localTown({employmentConsequences:true}),/employment consequence policy/);
 const a=localOpening(relationshipOptions),q=relationQuery(a);
 assert.throws(()=>a.ledger.terminateService(q,revision(a)),/authorized active personal employer/);
 const b=localOpening(consequenceOptions),p=relationQuery(b);
 assert.throws(()=>b.ledger.terminateService({contract:p.contract,actor:localActor},revision(b)),/authorized active personal employer/);
 b.world.transferEntity({ordinal:p.actor,to:localHome,reason:"Employer not present",...revision(b)});
 assert.throws(()=>b.ledger.terminateService(p,revision(b)),/contracted workplace/);
 assert.equal(b.ledger.serviceContract(p.contract).termination,undefined);
});
test("actual termination after work preserves earned but unpaid compensation and suppresses later scheduled duty, work and roster",()=>{
 const a=localOpening(consequenceOptions),q=relationQuery(a);
 a.scheduler.advance(5n);
 const c=a.ledger.serviceContract(q.contract),first=a.employmentObligations.history({contract:q.contract,party:localActor})[0],earned="service:"+q.contract+":"+first.outcome.fulfilled;
 assert.equal(c.credited,1);
 assert.equal(a.ledger.obligation(earned).status,"outstanding");
 if(a.world.locate(localActor).region!==localRegion)localAt(a,localRegion);
 const action=a.ledger.terminateService(q,revision(a));
 assert.equal(action.contract.until,c.until);assert.equal(action.contract.termination.at,5n);
 assert.equal(action.contract.termination.event,action.eventId);
 assert.equal(a.ledger.obligation(earned).status,"outstanding");
 assert.throws(()=>a.ledger.terminateService(q,revision(a)),/authorized active personal employer/);
 const b=localTown(consequenceOptions,a.checkpoint());
 localPair(a,b,29n);
 assert.equal(a.ledger.serviceContract(q.contract).credited,1);
 assert.equal(a.ledger.obligation(earned).status,"cleared");
 assert.deepEqual(a.employmentObligations.history({contract:q.contract,party:localActor}),[first]);
 assert.equal(a.employmentAttendance.observations(q).length,2);
 assert.equal(a.employmentRelationship.history(q).reviews.length,1);
 assert.deepEqual(b.ledger.serviceContract(q.contract),a.ledger.serviceContract(q.contract));
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("termination during a selected shift cancels future production without inventing employee nonattendance",()=>{
 const a=localOpening(consequenceOptions),q=relationQuery(a);
 a.scheduler.advance(2n);
 assert.ok(localEvents(a,localStart).length);
 const notice=a.ledger.terminateService(q,revision(a));
 const b=localTown(consequenceOptions,a.checkpoint());
 localPair(a,b,3n);localPair(a,b,5n);
 assert.equal(a.ledger.serviceContract(q.contract).credited,0);
 assert.equal(a.ledger.serviceContract(q.contract).termination.event,notice.eventId);
 assert.equal(a.employmentObligations.history({contract:q.contract,party:localActor}).length,0);
 assert.equal(a.employmentAttendance.assessment({...q,due:5n}).start,"local-start-recorded");
 assert.equal(a.employmentAttendance.assessment({...q,due:5n}).completion,"unknown");
 assert.equal(localEvents(a,"employment.shift-interrupted.v1").length,0);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("actual local staffing discussion requires a recognized unresolved review and is reconstructable",()=>{
 const a=localOpening(consequenceOptions),q=relationQuery(a);
 localCondition(a,localRegion,"work-grower",false);
 a.scheduler.advance(5n);
 // Bounded autonomous retry must find an available local opportunity
 // without fabricating one while either party is occupied.
 a.scheduler.advance(13n);
 const h=a.employmentStaffing.history(q);
 assert.equal(h.meetings.length,1);
 assert.equal(h.meetings[0].disposition,"discuss");
 assert.equal(h.intents[0].disposition,"discuss");
 const e=a.world.events(h.meetings[0].event-1,1)[0];
 assert.equal(e.kind,"interaction");assert.equal(e.participants.length,2);
 assert.deepEqual(e.causes,[h.intents[0].event]);
 assert.equal(h.termination,null);
 assert.equal(a.employmentStaffing.consider({...q,...revision(a)}),null);
 const b=localTown(consequenceOptions,a.checkpoint());
 assert.deepEqual(b.employmentStaffing.history(q),h);
 assert.equal(b.employmentStaffing.verifyHistory(),a.employmentStaffing.verifyHistory());
 localPair(a,b,16n);
});

test("independently selected local staffing escalation links actual discussion, warning and termination without erasing earlier duty history",()=>{
 const a=localOpening(consequenceOptions),q=relationQuery(a);
 localCondition(a,localRegion,"work-grower",false);
 const b=localTown(consequenceOptions,a.checkpoint());
 localPair(a,b,13n);
 const first=a.employmentStaffing.history(q);
 assert.equal(first.meetings[0]?.disposition,"discuss");
 const restored=localTown(consequenceOptions,a.checkpoint());
 localPair(a,b,37n);localPair(b,restored,37n);
 const second=a.employmentStaffing.history(q);
 assert.deepEqual(second.meetings.map(x=>x.disposition),["discuss","warn"]);
 assert.equal(second.termination,null);
 localPair(a,b,61n);localPair(b,restored,61n);
 const h=a.employmentStaffing.history(q);
 assert.ok(h.termination);
 const intent=h.intents.find(x=>x.event===h.termination.authorization);
 assert.equal(intent?.disposition,"terminate");
 const notice=a.world.events(h.termination.event-1,1)[0];
 assert.ok(notice.causes.includes(intent.event));
 assert.ok(intent.causes.includes(second.meetings[1].event));
 assert.equal(a.employmentObligations.history({contract:q.contract,party:localActor}).length,3);
 localPair(a,b,85n);localPair(b,restored,85n);
 assert.equal(a.employmentObligations.history({contract:q.contract,party:localActor}).length,3);
 assert.deepEqual(restored.employmentStaffing.history(q),h);
 assert.equal(a.employmentStaffing.verifyHistory(),restored.employmentStaffing.verifyHistory());
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

const marketOptions={...consequenceOptions,laborMarket:true};
function twoVacancies(t){
 const other=t.contracts.find(c=>c.employer==="packer"&&t.contracts.filter(r=>r.actor===c.actor).length===1);
 const q=relationQuery(t),p=t.ledger.serviceContract(other.id);
 t.world.transferEntity({ordinal:other.actor,to:localRegion,reason:"Authored local employment encounter",...revision(t)});
 t.ledger.terminateService(q,revision(t));
 t.ledger.terminateService({contract:other.id,actor:p.debtor},revision(t));
 return {q,other,p};
}
test("labor market is opt-in; termination creates employer-specific persistent vacancy and own unemployment",()=>{
 assert.throws(()=>localTown({laborMarket:true}),/labor market policy/);
 const a=localOpening(marketOptions),q=relationQuery(a);
 a.ledger.terminateService(q,revision(a));
 assert.equal(a.laborMarket.status(localActor).employed,false);
 assert.deepEqual(a.laborMarket.vacancies("grower").map(x=>x.contract),[q.contract]);
 assert.equal(a.laborMarket.consider({actor:localActor,employer:"grower",...revision(a)}),null);
 const b=localTown(marketOptions,a.checkpoint());
 assert.deepEqual(b.laborMarket.status(localActor),a.laborMarket.status(localActor));
 assert.deepEqual(b.laborMarket.vacancies("grower"),a.laborMarket.vacancies("grower"));
});
test("local unemployed worker independently accepts replacement position and new agreement owns recurring work, wages and restoration",()=>{
 const a=localOpening(marketOptions),{q,other,p}=twoVacancies(a);
 const r=a.laborMarket.consider({actor:localActor,employer:"packer",...revision(a)});
 assert.ok(r?.contract);
 assert.equal(a.laborMarket.status(localActor).employed,true);
 assert.deepEqual(a.laborMarket.replacements(),[{actor:localActor,employer:"packer",id:r.contract,replaces:other.id}]);
 assert.equal(a.laborMarket.vacancies("packer").length,0);
 assert.equal(a.laborMarket.vacancies("grower").length,1);
 const agreement=a.world.events(r.contract-1,1)[0];
 assert.ok(agreement.evidence.basis);
 const accept=a.world.events(agreement.evidence.basis-1,1)[0];
 assert.equal(accept.interactionId,"employment.hiring-acceptance.v1");
 assert.notEqual(accept.evidence.hiringAcceptance.workerAssent,accept.evidence.hiringAcceptance.employerAssent);
 const b=localTown(marketOptions,a.checkpoint());
 assert.deepEqual(a.checkpoint(),b.checkpoint());
 localPair(a,b,12n);
 assert.equal(a.ledger.serviceContract(r.contract).credited,1);
 assert.equal(a.ledger.serviceContract(q.contract).credited,0);
 assert.ok(a.employmentObligations.history({contract:r.contract,party:localActor}).some(x=>x.outcome.fulfilled!==null));
 assert.equal(a.laborMarket.verifyHistory(),b.laborMarket.verifyHistory());
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("autonomous local replacement search respects remote people and reproduces new bindings across restoration",()=>{
 const a=localOpening(marketOptions),{q,other}=twoVacancies(a);
 a.world.transferEntity({ordinal:other.actor,to:a.layout.homes.find(h=>h.actor===other.actor).home,reason:"Applicant away from actual employer",...revision(a)});
 // Do not assume a resident is idle at the first market sample. A
 // co-present applicant may be resting or occupied by another activity.
 const b=localTown(marketOptions,a.checkpoint());
 localPair(a,b,1n);
 const restored=localTown(marketOptions,a.checkpoint());
 let at=1n;
 while(!a.laborMarket.status(localActor).employed&&at<9n){
  at++;localPair(a,b,at);localPair(b,restored,at);
 }
 assert.ok(a.laborMarket.status(localActor).employed,"An actual later available local opportunity must not be lost to the periodic market phase");
 assert.equal(a.laborMarket.status(other.actor).employed,false);
 assert.equal(a.laborMarket.vacancies("grower").length,1);
 localPair(a,b,12n);localPair(b,restored,12n);
 assert.deepEqual(a.laborMarket.replacements(),restored.laborMarket.replacements());
 assert.equal(a.laborMarket.verifyHistory(),restored.laborMarket.verifyHistory());
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("a resident with another active agreement is not falsely classified as unemployed and does not fill a replacement vacancy",()=>{
 const a=localOpening(marketOptions),q=relationQuery(a);
 const dual=a.layout.homes.find(h=>a.contracts.filter(r=>r.actor===h.actor).length===2);
 const job=a.contracts.find(r=>r.actor===dual.actor&&r.employer==="packer"),c=a.ledger.serviceContract(job.id);
 a.world.transferEntity({ordinal:dual.actor,to:localRegion,reason:"Authored multi-contract local notice",...revision(a)});
 a.ledger.terminateService(q,revision(a));
 a.ledger.terminateService({contract:job.id,actor:c.debtor},revision(a));
 const status=a.laborMarket.status(dual.actor);
 assert.equal(status.employed,true);assert.equal(status.contracts.filter(x=>x.active).length,1);
 assert.equal(a.laborMarket.consider({actor:dual.actor,employer:"grower",...revision(a)}),null);
 assert.equal(a.laborMarket.vacancies("grower").length,1);
 assert.equal(a.laborMarket.replacements().length,0);
});
test("termination of a replacement opens a distinct vacancy and checkpoint contract bindings must agree with hiring journal",()=>{
 const a=localOpening(marketOptions),{other}=twoVacancies(a);
 const r=a.laborMarket.consider({actor:localActor,employer:"packer",...revision(a)});
 assert.ok(r?.contract);
 const c=a.ledger.serviceContract(r.contract);
 a.ledger.terminateService({contract:r.contract,actor:c.debtor},revision(a));
 assert.equal(a.laborMarket.status(localActor).employed,false);
 assert.deepEqual(a.laborMarket.vacancies("packer").map(x=>x.contract),[r.contract]);
 assert.ok(!a.laborMarket.vacancies("packer").some(x=>x.contract===other.id));
 const saved=a.checkpoint(),b=localTown(marketOptions,saved);
 assert.deepEqual(b.laborMarket.vacancies("packer"),a.laborMarket.vacancies("packer"));
 const bad=structuredClone(saved);bad.contracts.pop();
 assert.throws(()=>localTown(marketOptions,bad),/Replacement employment checkpoint does not match journal/);
 assert.equal(b.laborMarket.verifyHistory(),a.laborMarket.verifyHistory());
});

test("occupied co-present hiring parties retain a bounded retry without bypassing their commitments",()=>{
 const a=localOpening(marketOptions),{other,p}=twoVacancies(a);
 a.world.transferEntity({ordinal:other.actor,to:a.layout.homes.find(h=>h.actor===other.actor).home,reason:"Other applicant away",...revision(a)});
 // Explicit fixture reservations isolate the first sample. Actual release
 // remains the commitment owner's responsibility; the market cannot seize it.
 for(const actor of [localActor,p.debtor])assert.ok(a.commitments.acquire(actor,"test:reserved",2n));
 const b=localTown(marketOptions,a.checkpoint());
 localPair(a,b,1n);
 assert.equal(a.laborMarket.status(localActor).employed,false);
 assert.equal(a.laborMarket.vacancies("packer").length,1);
 assert.equal(a.world.events().filter(e=>e.interactionId==="employment.job-inquiry.v1").length,0);
 assert.ok(a.scheduler.pendingExplicit("employment.labor-market").some(x=>x.at===2n));
 const restored=localTown(marketOptions,a.checkpoint());
 // Verify the pending retry itself executes while both parties remain
 // reserved, rather than mistaking release for guaranteed idle time.
 localPair(a,b,2n);localPair(b,restored,2n);
 assert.equal(a.laborMarket.status(localActor).employed,false);
 assert.equal(a.world.events().filter(e=>e.interactionId==="employment.job-inquiry.v1").length,0);
 assert.ok(a.scheduler.pendingExplicit("employment.labor-market").some(x=>x.at===3n));
 for(const t of [a,b,restored])for(const actor of [localActor,p.debtor])assert.ok(t.commitments.release(actor,"test:reserved"));
 let at=2n;
 while(!a.laborMarket.status(localActor).employed&&at<13n){
  at++;localPair(a,b,at);localPair(b,restored,at);
 }
 assert.equal(a.laborMarket.status(localActor).employed,true,"Released parties must eventually have an actual available encounter, not necessarily the very next tick");
 assert.equal(a.laborMarket.replacements()[0].replaces,other.id);
 assert.equal(a.world.events().filter(e=>e.interactionId==="employment.job-inquiry.v1").length,1);
 assert.equal(a.laborMarket.verifyHistory(),restored.laborMarket.verifyHistory());
});

const jobSearchOptions={...marketOptions,...workDestinationOptions,jobSearchDestinations:true,jobSearchWeight:8};
const jobSearchTown=(checkpoint=null,options={})=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:{...jobSearchOptions,...options},informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function jobSearchOpening({knownSite=true,knownRoute=true,vacancy=false}={}){
 const a=jobSearchTown();localAt(a,localRegion);
 const q=relationQuery(a);
 if(knownSite)a.agency.siteKnowledge.observe({actor:localActor,site:"workplace.packer",...revision(a)});
 a.ledger.terminateService(q,revision(a));
 if(vacancy){
  const other=a.contracts.find(c=>c.employer==="packer"&&a.contracts.filter(r=>r.actor===c.actor).length===1),p=a.ledger.serviceContract(other.id);
  a.world.transferEntity({ordinal:other.actor,to:localRegion,reason:"Local notice fixture",...revision(a)});
  a.ledger.terminateService({contract:other.id,actor:p.debtor},revision(a));
  a.world.transferEntity({ordinal:other.actor,to:a.layout.homes.find(h=>h.actor===other.actor).home,reason:"Other resident away",...revision(a)});
 }
 localAt(a,"journey-junction");
 if(knownRoute){const nav=a.agency.discovery;while(!nav.sync({budget:2048}).complete){};nav.observe({actor:localActor,node:"journey-junction",edge:"junction.market",mode:"walk",...revision(a)});}
 for(const h of a.layout.homes)localCondition(a,h.home,"route-open",false);
 return a;
}
const searchStarts=t=>localEvents(t,destinationStart).filter(e=>e.evidence.destinationTravel.context.journey.activity?.jobSearch);
test("job search destinations require the replacement labor market and known workplace travel",()=>{
 assert.throws(()=>localTown({jobSearchDestinations:true}),/job search destination policy/);
 for(const opening of [{knownSite:false},{knownRoute:false}]){
  const a=jobSearchOpening(opening),b=jobSearchTown(a.checkpoint());
  localPair(a,b,9n);assert.equal(searchStarts(a).length,0);assert.equal(a.laborMarket.status(localActor).employed,false);
 }
});
test("unemployed resident ranks an actual inquiry destination without advance vacancy or wage knowledge",()=>{
 const a=jobSearchOpening(),b=jobSearchOpening({vacancy:true});
 assert.deepEqual(a.laborMarket.searchContext(localActor,"packer").causes,b.laborMarket.searchContext(localActor,"packer").causes);
 const a2=jobSearchTown(a.checkpoint()),b2=jobSearchTown(b.checkpoint());
 for(const [x,y] of [[a,a2],[b,b2]]){
  let start;
  for(let at=1n;at<=9n&&!start;at++){localPair(x,y,at);start=searchStarts(x)[0];}
  assert.ok(start,"Expected independently ranked employment inquiry travel");
  const j=start.evidence.destinationTravel.context.journey;
  assert.equal(j.destination.site,"workplace.packer");assert.deepEqual(j.activity.delta,{jobSearchProgress:1n});
  assert.equal(j.activity.successBps,6500);assert.ok(j.activity.jobSearch.causes.every(id=>j.causes.includes(id)));
  assert.equal(x.laborMarket.status(localActor).employed,false);assert.equal(x.ledger.account("cash.0").balance,3n);
  const restored=jobSearchTown(x.checkpoint()),arrival=start.at+j.route.expectedTravelTicks;
  localPair(x,y,arrival);localPair(y,restored,arrival);
  assert.equal(x.laborMarket.status(localActor).employed,x===b);
  assert.equal(x.ledger.account("cash.0").balance,3n);
  assert.equal(x.laborMarket.searchContext(localActor,"packer"),null);
  const interactions=localEvents(x,x===b?"employment.job-inquiry.v1":"employment.job-no-offer.v1");
  assert.equal(interactions.length,1);
  assert.ok(interactions[0].at>=arrival);
  const movement=localEvents(x,destinationMovement).find(e=>e.evidence.destinationTravel.start===start.id);assert.ok(movement);assert.ok(interactions[0].causes.includes(movement.id));
  assert.ok(Object.values(townSummary(x).checks).every(Boolean));
 }
});

const returnWorkOptions={...workDestinationOptions,homeDestination:true,workReturnForecast:true,homeWeight:0.1};
const returnWorkTown=(checkpoint=null,options={})=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:{...returnWorkOptions,...options},informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function returnWorkOpening({knownHome=true,knownReturn=true,closedReturn=false,options={}}={}){
 const a=returnWorkTown(null,options),nav=a.agency.discovery;
 const inspect=(node,edge)=>{while(!nav.sync({budget:2048}).complete){};nav.observe({actor:localActor,node,edge,mode:"walk",...revision(a)});};
 if(knownHome)a.agency.siteKnowledge.observe({actor:localActor,site:"residence."+localHome,...revision(a)});
 localAt(a,localRegion);a.agency.siteKnowledge.observe({actor:localActor,site:workSite,...revision(a)});
 if(knownReturn)inspect(localRegion,"return."+localHome);
 localAt(a,"journey-junction");
 inspect("journey-junction","junction.market");
 if(closedReturn)localCondition(a,localHome,"route-open",false);
 return a;
}
const workOffers=t=>t.world.entityHistory(localActor).flatMap(e=>(e.evidence?.cognitiveChoice?.offers??[]).filter(o=>o.id===workDestinationOwner).map(o=>({event:e,offer:o})));
test("a remote work forecast can account for a separately possible perceived return without reserving labor or paying wages",()=>{
 const a=returnWorkOpening(),b=returnWorkTown(a.checkpoint());
 localPair(a,b,1n);
 const found=workOffers(a).find(x=>x.offer.input.context.journey.activity.homeRoute);
 assert.ok(found,"Expected a ranked return-inclusive work offer");
 assert.ok(workStarts(a)[0],"Expected actual independently selected work travel");
 const {event,offer:o}=found,j=o.input.context.journey,r=j.activity.homeRoute,d=event.evidence.cognitiveChoice;
 assert.deepEqual(r.nodes,[localRegion,localHome]);
 assert.equal(r.travelTicks,1n);assert.equal(r.travelEffort,1n);
 assert.ok(r.causes.every(id=>o.causes.includes(id)&&event.causes.includes(id)));
 assert.ok(event.causes.includes(j.activity.workAgreement));
 const root=d.input.graph.actions.find(x=>x.id===d.input.graph.roots[o.id]),activity=d.input.graph.actions.find(x=>x.requires.includes(root.id)),ret=d.input.graph.actions.find(x=>x.requires.includes(activity.id));
 assert.equal(root.delta.cash,undefined);assert.equal(root.delta.atHome,undefined);
 assert.equal(activity.delta.cash,3n);assert.equal(activity.delta.atHome,undefined);
 assert.deepEqual(ret.delta,{effort:-1n,atHome:1n,time:-1n});
 assert.equal(ret.minimum.effort,1n);assert.equal(d.input.limits.maxDepth,4);
 assert.equal(a.ledger.serviceContract(j.activity.workAgreement).credited,0);
 assert.equal(a.ledger.account("cash.0").balance,3n);
 const restored=returnWorkTown(a.checkpoint());
 localPair(a,b,5n);localPair(b,restored,5n);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 assert.throws(()=>returnWorkTown(a.checkpoint(),{workReturnForecast:false}),/Incompatible/);
});
test("return-inclusive planning uses own observed home and directed route, never an unseen return closure",()=>{
 assert.throws(()=>returnWorkTown(null,{homeDestination:false}),/work return forecast policy/);
 for(const opening of [{knownHome:false},{knownReturn:false}]){
  const a=returnWorkOpening(opening),b=returnWorkTown(a.checkpoint());localPair(a,b,1n);
  const offers=workOffers(a);assert.ok(offers.length);
  assert.ok(offers.every(x=>x.offer.input.context.journey.activity.homeRoute===undefined));
 }
 const a=returnWorkOpening(),b=returnWorkOpening({closedReturn:true});
 for(const t of [a,b])t.scheduler.advance(1n);
 const route=t=>workOffers(t)[0].offer.input.context.journey.activity.homeRoute;
 assert.deepEqual(route(a),route(b));
});

test("a home-origin multi-leg work forecast charges departure and only conditionally restores home presence",()=>{
 const a=returnWorkOpening(),nav=a.agency.discovery;
 localAt(a,localHome);
 localCondition(a,localHome,"route-open",false);
 for(const edge of ["approach."+localHome,"detour."+localHome]){
  while(!nav.sync({budget:2048}).complete){}
  nav.observe({actor:localActor,node:localHome,edge,mode:"walk",...revision(a)});
 }
 const b=returnWorkTown(a.checkpoint());
 localPair(a,b,1n);
 const found=workOffers(a)[0];assert.ok(found);
 const {event,offer:o}=found,j=o.input.context.journey,d=event.evidence.cognitiveChoice;
 assert.deepEqual(j.route.nodes,[localHome,"journey-junction",localRegion]);
 assert.equal(j.activity.homeRoute.region,localHome);
 const root=d.input.graph.actions.find(x=>x.id===d.input.graph.roots[o.id]),chain=[root];
 while(true){const next=d.input.graph.actions.find(x=>x.requires.includes(chain.at(-1).id));if(!next)break;chain.push(next);}
 assert.equal(chain.length,4);assert.equal(root.delta.atHome,-1n);assert.equal(root.delta.cash,undefined);
 assert.equal(chain[1].delta.effort,-1n);assert.equal(chain[1].delta.atHome,undefined);
 assert.equal(chain[2].delta.cash,3n);assert.equal(chain[2].delta.atHome,undefined);
 assert.equal(chain[3].delta.atHome,1n);assert.equal(chain[3].delta.effort,-1n);
 assert.equal(a.ledger.serviceContract(j.activity.workAgreement).credited,0);
 assert.equal(a.ledger.account("cash.0").balance,3n);
 localPair(a,b,5n);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

const anticipationOptions={localWork:true,employmentDuties:true,obligationAnticipation:true,initial:8n,restEvery:1n};
const anticipationTown=(options={},checkpoint=null)=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:{...anticipationOptions,...options},informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function anticipationOpening(options={}){
 const a=anticipationTown(options);localAt(a,localRegion);localCondition(a,localHome,"route-open",false);return a;
}
test("an upcoming shift can outweigh rest but a resident remains free to choose rest and miss the duty",()=>{
 assert.throws(()=>anticipationTown({employmentDuties:false}),/obligation anticipation policy/);
 for(const [weight,fulfilled] of [[2,true],[0.01,false]]){
  const options={obligationWeight:weight},a=anticipationOpening(options),b=anticipationTown(options,a.checkpoint()),contract=a.contracts[0].id;
  localPair(a,b,1n);
  const e=localEvents(a,"shared.cognitive-choice.v1").find(e=>e.evidence.cognitiveChoice.input.graph?.calendar);
  assert.ok(e);
  const d=e.evidence.cognitiveChoice,g=d.input.graph;
  assert.deepEqual(g.calendar.windows,[{agreement:contract,start:2n,due:5n}]);
  const rest=d.offers.find(o=>o.input.context?.kind==="rest");assert.ok(rest);
  assert.ok(rest.causes.includes(contract)&&e.causes.includes(contract));
  const r=d.decision.candidates.find(c=>c.id===rest.id);assert.equal(r.eligible,!fulfilled);
  assert.equal(d.decision.selected===rest.id,!fulfilled);
  assert.deepEqual(a.agency.concerns.replay(e.id).decision,d.decision);
  const restored=anticipationTown(options,a.checkpoint());
  assert.throws(()=>anticipationTown({...options,obligationAnticipation:false},a.checkpoint()),/Incompatible/);
  localPair(a,b,5n);localPair(b,restored,5n);
  const history=a.employmentObligations.history({contract,party:localActor});
  assert.equal(history[0].outcome.status,fulfilled?"fulfilled":"not-started");
  assert.equal(a.ledger.serviceContract(contract).credited,fulfilled?1:0);
  assert.deepEqual(restored.agency.concerns.replay(e.id).decision,d.decision);
  assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 }
});
test("own future employment calendar excludes another worker and later local termination without rewriting the past",()=>{
 const options={...marketOptions,obligationAnticipation:true},a=localOpening(options),contract=a.contracts[0].id,before=a.world.eventCount+1;
 const get=(t,actor,frontier)=>t.employmentObligations.upcoming({actor,at:0n,through:48n,before:frontier});
 const prior=get(a,localActor,before);
 assert.equal(prior[0].agreement,contract);
 const other=a.layout.homes.find(h=>h.actor!==localActor).actor;
 assert.ok(get(a,other,before).every(o=>o.obligor===other&&o.agreement!==contract));
 a.ledger.terminateService(relationQuery(a),revision(a));
 assert.deepEqual(get(a,localActor,before),prior);
 assert.deepEqual(get(a,localActor,a.world.eventCount+1),[]);
 const b=localTown(options,a.checkpoint());
 assert.deepEqual(get(b,localActor,before),prior);
 assert.deepEqual(get(b,localActor,b.world.eventCount+1),[]);
});

test("a work destination only anticipates fulfillment of the matching future shift, never an earlier missed shift",()=>{
 const options={employmentDuties:true,obligationAnticipation:true,obligationWeight:2};
 const a=returnWorkOpening({options}),contract=a.contracts[0].id;
 // A same-boundary arrival can forecast only a strictly later shift.
 const early=returnWorkTown(a.checkpoint(),options);early.scheduler.advance(1n);
 const first=workOffers(early)[0];assert.ok(first);
 const d=first.event.evidence.cognitiveChoice,j=first.offer.input.context.journey;
 assert.equal(j.activity.workDuty.agreement,contract);assert.equal(j.activity.workDuty.due,29n);
 assert.deepEqual(d.input.graph.calendar.windows,[{agreement:contract,start:2n,due:5n}]);
 assert.ok(!Object.values(d.input.graph.calendar.fulfills).includes(contract));
 // After the first start, the next occurrence is the applicable window.
 assert.ok(a.commitments.acquire(localActor,"test:reserved",3n));
 a.scheduler.advance(3n);assert.ok(a.commitments.release(localActor,"test:reserved"));
 const b=returnWorkTown(a.checkpoint(),options);localPair(a,b,5n);
 const later=workOffers(a)[0];assert.ok(later);
 const g=later.event.evidence.cognitiveChoice.input.graph,root=g.roots[later.offer.id];
 assert.deepEqual(g.calendar.windows,[{agreement:contract,start:26n,due:29n}]);
 assert.equal(g.calendar.fulfills[root],undefined);
 assert.equal(g.calendar.fulfills[root+"-activity"],contract);
 assert.ok(later.offer.causes.includes(contract));
 assert.equal(a.ledger.serviceContract(contract).credited,0);
 assert.deepEqual(a.agency.concerns.replay(later.event.id).decision,later.event.evidence.cognitiveChoice.decision);
});

const flexibleOptions={flexibleShopping:true,shoppingWindowTicks:4n};
const flexibleTown=(options={},checkpoint=null)=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:{localPurchase:true,initial:12n,...options},informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function flexibleOpening(options={}){
 const a=flexibleTown(options);
 localAt(a,localRegion);localCondition(a,localHome,"route-open",false);return a;
}
test("a resident occupied at a shopping anchor can independently shop later in its bounded window",()=>{
 const a=flexibleOpening(flexibleOptions),legacy=flexibleOpening(),b=flexibleTown(flexibleOptions,a.checkpoint());
 assert.deepEqual(a.world.checkpoint(),legacy.world.checkpoint());
 for(const t of [a,b,legacy])assert.ok(t.commitments.acquire(localActor,"test:occupied",1n));
 localPair(a,b,1n);legacy.scheduler.advance(1n);
 for(const t of [a,b,legacy]){assert.equal(localSales(t).length,0);assert.ok(t.commitments.release(localActor,"test:occupied"));}
 const restored=flexibleTown(flexibleOptions,a.checkpoint());
 assert.throws(()=>flexibleTown({},a.checkpoint()),/Incompatible/);
 assert.throws(()=>flexibleTown({...flexibleOptions,shoppingWindowTicks:3n},a.checkpoint()),/Incompatible/);
 localPair(a,b,4n);localPair(b,restored,4n);legacy.scheduler.advance(4n);
 const sales=localSales(a);assert.equal(sales.length,1);
 assert.ok(sales[0].at>1n&&sales[0].at<5n);assert.equal(localSales(legacy).length,0);
 const sale=sales[0],d=a.world.events(sale.evidence.request.localDecision-1,1)[0];
 assert.equal(d.at,sale.at);assert.equal(d.evidence.cognitiveChoice.offers.find(o=>o.id===d.evidence.cognitiveChoice.decision.selected).input.context.localPurchase,true);
 assert.equal(a.ledger.account("cash.0").balance,3n-sale.evidence.request.offer.legs[0].amount);
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 assert.equal(a.ledger.deliveryState(sale.evidence.request.merchant,localActor).stocks[0].amount,sale.evidence.request.quantity);
 localPair(a,b,10n);legacy.scheduler.advance(10n);
 assert.equal(localSales(a).length,1);assert.equal(localSales(legacy).length,0);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("an entirely missed flexible shopping window does not cause a catch-up burst or a purchase between windows",()=>{
 const a=flexibleOpening(flexibleOptions),b=flexibleTown(flexibleOptions,a.checkpoint());
 for(const t of [a,b])assert.ok(t.commitments.acquire(localActor,"test:occupied",4n));
 localPair(a,b,4n);
 for(const t of [a,b])assert.ok(t.commitments.release(localActor,"test:occupied"));
 localPair(a,b,10n);
 assert.equal(localSales(a).length,0);
 assert.ok(!a.world.entityHistory(localActor).some(e=>e.at>4n&&e.at<11n&&e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.localPurchase===true)));
 localPair(a,b,14n);
 // Other households may have exhausted the actual available supply; the
 // reopened window is a fresh decision opportunity, not a guaranteed sale.
 const decisions=a.world.entityHistory(localActor).filter(e=>e.evidence?.cognitiveChoice?.offers.some(o=>o.input.context?.localPurchase===true));
 assert.deepEqual(decisions.map(e=>e.at),[11n,12n,13n,14n]);
 for(const e of decisions){const d=e.evidence.cognitiveChoice;assert.ok(d.offers.some(o=>o.id===d.decision.selected&&o.input.context?.localPurchase===true));}
 assert.ok(localSales(a).every(e=>e.at>=11n&&e.at<15n));
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("remote merchant planning uses the same flexible encounter calendar without guaranteeing actual checkout",()=>{
 for(const absentSeller of [false,true]){
  const a=purchaseDestinationOpening({options:flexibleOptions,absentSeller}),b=purchaseDestinationTown(a.checkpoint(),flexibleOptions);
  let start;
  for(let at=1n;at<=4n&&!start;at++){localPair(a,b,at);start=merchantStarts(a)[0];}
  assert.ok(start);
  const j=start.evidence.destinationTravel.context.journey,arrival=start.at+j.route.expectedTravelTicks;
  const encounter=arrival<4n?arrival+1n:11n;
  assert.equal(j.activity.duration,encounter-arrival+1n);
  assert.equal(a.ledger.account("cash.0").balance,3n);
  assert.equal(localSales(a).length,0);
  const r=purchaseDestinationTown(a.checkpoint(),flexibleOptions);
  localPair(a,b,14n);localPair(b,r,14n);
  const move=merchantArrivals(a)[0];assert.ok(move);
  const sale=localSales(a)[0];
  assert.equal(!!sale,!absentSeller);
  if(sale){
   assert.ok(sale.id>move.id&&sale.evidence.request.localDecision>move.id);
   assert.notEqual(sale.evidence.request.localDecision,start.evidence.destinationTravel.decision);
   assert.ok(sale.at>=arrival&&sale.at<5n);
  }else assert.equal(a.ledger.account("cash.0").balance,3n);
  assert.ok(Object.values(townSummary(a).checks).every(Boolean));
 }
});

test("after actual local labor a still-open shopping window can admit a separate buyer decision rather than interrupting the shift",()=>{
 const policy={localWork:true,employmentDuties:true,obligationAnticipation:true,obligationWeight:4,flexibleShopping:true,shoppingWindowTicks:6n};
 const a=flexibleOpening(policy),legacy=flexibleOpening({...policy,flexibleShopping:false}),b=flexibleTown(policy,a.checkpoint());
 assert.deepEqual(a.world.checkpoint(),legacy.world.checkpoint());
 for(const t of [a,b,legacy])assert.ok(t.commitments.acquire(localActor,"test:occupied",1n));
 localPair(a,b,1n);legacy.scheduler.advance(1n);
 for(const t of [a,b,legacy])assert.ok(t.commitments.release(localActor,"test:occupied"));
 localPair(a,b,2n);legacy.scheduler.advance(2n);
 assert.equal(localEvents(a,localStart).length,1);
 assert.equal(localEvents(legacy,localStart).length,1);
 assert.equal(localSales(a).length,0);
 const restored=flexibleTown(policy,a.checkpoint());localPair(a,b,4n);localPair(b,restored,4n);
 assert.equal(localSales(a).length,0);
 const contract=a.contracts[0].id;
 localPair(a,b,6n);legacy.scheduler.advance(6n);localPair(b,restored,6n);
 const outcome=a.employmentObligations.history({contract,party:localActor})[0];
 assert.equal(outcome.outcome.status,"fulfilled");
 assert.equal(a.ledger.serviceContract(contract).credited,1);
 const sale=localSales(a)[0];assert.ok(sale);assert.ok(sale.at>=5n&&sale.at<7n);
 assert.ok(sale.id>outcome.outcome.fulfilled);
 assert.equal(localSales(legacy).length,0);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("flexible shopping rejects invalid policy and forged off-window pending activation",()=>{
 assert.throws(()=>flexibleTown({localPurchase:false,flexibleShopping:true}),/flexible shopping policy/);
 assert.throws(()=>flexibleTown({...flexibleOptions,shoppingWindowTicks:7n}),/flexible shopping policy/);
 const a=flexibleOpening(flexibleOptions),checkpoint=a.checkpoint();
 const task=checkpoint.scheduler.explicit.find(t=>t.rule==="household.provision"&&t.key==="0-grocer");
 assert.equal(task.at,1n);task.at=5n;
 const restored=flexibleTown(flexibleOptions,checkpoint);
 assert.throws(()=>restored.scheduler.advance(5n),/Invalid provisioning window boundary/);
});

const completionOptions={...fullProvisioningOptions,homeWeight:2,homeDestination:true,provisioningContinuation:true,flexibleShopping:true};
const completionTown=(checkpoint=null,options={})=>createAgencyTown({corpus,checkpoint,controls:{households:4,days:4},confidence:1000000n,dailyLife:{...completionOptions,...options},informationValuation:{inspection:0n,recall:0n,evaluation:0n,comparison:0n,repeatSource:0n}});
function completionOpening({knownStorage=true,knownReturn=true,closedReturn=false,options={}}={}){
 const a=completionTown(null,options),w=a.world,nav=a.agency.discovery,observe=(node,edge)=>{while(!nav.sync({budget:2048}).complete){};nav.observe({actor:localActor,node,edge,mode:"walk",...revision(a)});};
 a.agency.siteKnowledge.observe({actor:localActor,site:"residence."+localHome,...revision(a)});
 if(knownStorage)a.agency.siteKnowledge.observe({actor:localActor,site:"storage."+localHome,...revision(a)});
 localAt(a,localRegion);a.agency.siteKnowledge.observe({actor:localActor,site:merchantSite,...revision(a)});
 if(knownReturn)observe(localRegion,"return."+localHome);
 if(closedReturn)localCondition(a,localHome,"route-open",false);
 return a;
}
const completionOffers=t=>t.world.entityHistory(localActor).flatMap(e=>(e.evidence?.cognitiveChoice?.offers??[]).filter(o=>o.input.context?.localPurchase===true).map(o=>({e,o})));
test("local checkout and pickup retain conditional homebound provisioning value while actual custody and pantry effects remain separate",()=>{
 const a=completionOpening(),b=completionTown(a.checkpoint());
 assert.throws(()=>completionTown(a.checkpoint(),{provisioningContinuation:false}),/Incompatible/);
 const sale=advanceUntil(a,b,()=>localSales(a)[0],4n);assert.ok(sale);
 const choice=a.world.events(sale.evidence.request.localDecision-1,1)[0],d=choice.evidence.cognitiveChoice,o=d.offers.find(o=>o.id===d.decision.selected),c=o.input.context,q=c.completionQuantity,g=d.input.graph;
 assert.ok(c.storageRoute);assert.equal(q,sale.evidence.request.quantity);
 assert.deepEqual(c.storageRoute.nodes,[localRegion,localHome]);assert.ok(c.storageRoute.causes.every(id=>o.causes.includes(id)&&choice.causes.includes(id)));
 const root=g.actions.find(x=>x.id===g.roots[o.id]),suffix=storageContinuation({quantity:q,stepTicks:o.input.duration,route:c.storageRoute}),expectedRoot={duration:o.input.duration,minimum:{cash:c.maximum*c.price},delta:{cash:-c.maximum*c.price,cargo:c.maximum}};
 assert.equal(root.delta.food,undefined);assert.equal(root.delta.heldCargo,undefined);assert.equal(root.delta.atHome,undefined);
 assert.equal(d.decision.candidates.find(x=>x.id===o.id).after.atHome,1n);
 validateRankedProvisioningContinuation({choice,offer:o,root:expectedRoot,followups:suffix});
 assert.equal(a.world.resource(localHome,"pantry").amount,0n);assert.equal(portableFlows(a).length,0);
 const restored=completionTown(a.checkpoint()),pickup=advanceUntil(a,b,()=>portableFlows(a).find(e=>e.evidence.request.phase==="pickup"),12n);assert.ok(pickup);
 localPair(b,restored,a.world.time);
 const p=a.world.events(pickup.evidence.request.localDecision-1,1)[0],pd=p.evidence.cognitiveChoice,po=pd.offers.find(o=>o.id===pd.decision.selected),pg=pd.input.graph,pr=pg.actions.find(x=>x.id===pg.roots[po.id]),travel=pg.actions.find(x=>x.requires.includes(pr.id));
 assert.equal(po.input.context.completionHome,true);assert.equal(travel.delta.atHome,1n);assert.equal(pr.delta.food,undefined);
 assert.ok(pickup.id>sale.id);assert.ok(pickup.causes.includes(sale.id));assert.equal(a.world.resource(localHome,"pantry").amount,0n);
 const deposit=advanceUntil(a,b,()=>portableFlows(a).find(e=>e.evidence.request.phase==="deposit"),20n);assert.ok(deposit);localPair(b,restored,a.world.time);
 assert.ok(deposit.id>pickup.id);assert.equal(deposit.participants.region,localHome);assert.equal(a.world.resource(localHome,"pantry").amount,q);
 assert.ok(a.world.entityHistory(localActor).some(e=>e.kind==="transfer"&&e.id>pickup.id&&e.id<deposit.id&&e.to===localHome));
 for(const e of [choice,p])assert.deepEqual(restored.agency.concerns.replay(e.id).decision,e.evidence.cognitiveChoice.decision);
 localPair(a,b,24n);localPair(b,restored,24n);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("local provisioning completion does not infer an unknown storage site or directed home route or observe a remote closure",()=>{
 assert.throws(()=>completionTown(null,{homeDestination:false}),/provisioning continuation policy/);
 for(const options of [{knownStorage:false},{knownReturn:false}]){
  const a=completionOpening(options),b=completionTown(a.checkpoint());localPair(a,b,1n);
  const offers=completionOffers(a);assert.ok(offers.length);
  for(const {e,o} of offers){
   assert.equal(o.input.context.storageRoute,undefined);const g=e.evidence.cognitiveChoice.input.graph,root=g.roots[o.id];
   assert.ok(!g.actions.some(x=>x.requires.includes(root)));
  }
 }
 const a=completionOpening(),b=completionOpening({closedReturn:true});
 for(const t of [a,b])t.scheduler.advance(1n);
 const get=t=>completionOffers(t).map(({o})=>({id:o.id,context:o.input.context}));
 assert.ok(get(a).some(x=>x.context.storageRoute));
 assert.deepEqual(get(b),get(a));
});
test("local continuation rejects forged route direction and altered hypothetical effects",()=>{
 const a=completionOpening();a.scheduler.advance(1n);
 const row=completionOffers(a).find(({o})=>o.input.context.storageRoute);assert.ok(row);
 const {e,o}=row,c=o.input.context,leg=a.ledger.configuration.effort.find(p=>p.actor===localActor).scheduled.leg;
 const evidence={route:c.storageRoute,actor:localActor,region:localRegion,home:localHome,leg,choice:e,offer:o};
 validateStorageContinuationRoute(a.world,evidence);
 assert.throws(()=>validateStorageContinuationRoute(a.world,{...evidence,route:{...c.storageRoute,nodes:[localHome,localRegion]}}),/route witness/);
 const forged=structuredClone(e),d=forged.evidence.cognitiveChoice,g=d.input.graph,root=g.roots[o.id];
 const args={choice:forged,offer:o,root:{duration:o.input.duration,minimum:{cash:c.maximum*c.price},delta:{cash:-c.maximum*c.price,cargo:c.maximum}},followups:storageContinuation({quantity:c.completionQuantity,stepTicks:o.input.duration,route:c.storageRoute})};
 const pickup=g.actions.find(a=>a.requires.includes(root));pickup.delta.food=1n;
 assert.throws(()=>validateRankedProvisioningContinuation(args),/ranked local provisioning continuation/);
});
