// Synthetic 14-day competing market, not a calibrated historical economy.
// Every quantity and price is a test assumption; no opening money is added later.
import {MacroWorld} from "./macro-world.mjs";
import {HouseholdIndex} from "./households.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {HouseholdConsumption,installHouseholdConsumption} from "./household-consumption.mjs";
import {installProvisioningJourneys} from "./household-journeys.mjs";
import {installCompetingProcurement} from "./procurement.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installActivityCompetition} from "./activity-competition.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
const day=24n,unit="lot",money="cash.unit",buyers=[0n,1n],homes=["home-a","home-b"],retail=[{id:"a",region:"market-a",actor:2n,price:2n,opening:2n},{id:"b",region:"market-b",actor:3n,price:3n,opening:2n}],suppliers=[{id:"a-cheap",merchant:"a",actor:4n,price:1n,opening:4n},{id:"a-backup",merchant:"a",actor:5n,price:2n,opening:18n},{id:"b-supply",merchant:"b",actor:6n,price:1n,opening:24n}];
const account=(actor)=>"cash."+actor,opening=[40n,40n,4n,4n,0n,0n,0n],totalCash=88n,stockOpening=50n;
const resource=(region,id,amount,u=unit)=>({region,id,unit:u,amount});
const condition=(region,id)=>({region,id,value:true});
const offer=(buyer,seller,amount,purpose)=>({buyer,seller,purpose,legs:[{from:account(buyer),to:account(seller),amount,method:"cash"}],assessments:[{actor:seller,value:9000,basis:"synthetic local recipient accepts cash"}]});
const binding=(buyer,m)=>({household:{home:homes[Number(buyer)],index:0n},buyer,merchant:m.id,delivery:{region:homes[Number(buyer)],stock:"pantry"}});
const requirements={version:1,source:"synthetic daily commodity requirement",unit,horizonPeriods:1n,periodTicks:day,rates:[{age:"adult",state:"susceptible",perPeriod:1n}]};
const policy={tenderReserve:1n,bindings:{goods:"goodsReserve",money:"tenderReserve"},motivation:{version:1,id:"market-purchase",forces:[{id:"provision",metric:"goods",unit:"ratio",channel:"need",lower:1,scale:1},{id:"retain",metric:"money",unit:"ratio",channel:"budget",lower:1,scale:1}],activation:[{force:"provision",above:0}],tradeoff:{channelWeights:{need:2,budget:1}}}};
const data={localActivity:[{version:2,city:"market",source:"synthetic households",homes}],regions:homes.map(id=>({id,demographics:{groupQuarters:0n,occupiedHousing:1n}}))};
function configuration(){
 return {version:1,source:"synthetic competing market",accounts:[...opening.map((n,i)=>({id:account(i),owner:{kind:"individual",id:String(i)},unit:money,opening:n,signers:[BigInt(i)]})),{id:"boundary",owner:{kind:"boundary",id:"opening"},unit:money,opening:-totalCash,signers:[]}],settlement:{
  version:1,units:[{unit:money,form:"physical",denomination:"USD",issuer:"reference.us"}],terminals:[],credentials:[],acceptance:opening.map((_,i)=>({actor:BigInt(i),minimum:5000})),
  era:{version:1,calendar:{startDate:"2000-04-01",minutesPerTick:60},source:"synthetic cash-only fixture",methods:[{id:"cash",form:"physical",units:[money],introduced:"1900-01-01",deployment:"portable",senderAccess:"open",recipientAccess:"open",workflow:"immediate"}],deployments:[],enrollments:[]},custody:{version:1,sites:[],initial:[]},
  merchants:retail.map(m=>({id:m.id,region:m.region,stock:"shelf",unit,owner:{kind:"individual",id:String(m.actor)},prices:[{unit:money,perLot:m.price}],collection:buyers.map(b=>({buyer:b,stock:"collection."+b,delivery:{sharedFinal:true,carryLimit:1n,stops:[{region:homes[Number(b)],stock:"pantry",requires:[condition(homes[Number(b)],"route-"+m.id)]}]}}))})),
  procurement:suppliers.map(s=>({id:s.id,merchant:s.merchant,supplier:{stock:s.id,owner:{kind:"individual",id:String(s.actor)}},prices:[{unit:money,perLot:s.price}],requires:[condition(retail.find(m=>m.id===s.merchant).region,"open")]}))
 }};
}
function createCompetingMarket({checkpoint=null,explore=false}={}){
 if(checkpoint)explore=checkpoint.explore??false;
 if(typeof explore!=="boolean")throw Error("Invalid market exploration mode");
 const world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"competing-market",count:7n,initialState:"susceptible"}),seed=!checkpoint;
 if(seed){
  // Exact identity order: buyers, sellers, then suppliers.
  world.partition("world",[{id:homes[0],count:1n},{id:homes[1],count:1n},{id:retail[0].region,count:1n},{id:retail[1].region,count:1n},{id:"supplier-start",count:3n}]);
  world.defineGroup({id:"geography.adults",members:[{start:0n,end:7n}]});world.defineGroup({id:"geography.minors",members:[]});
  for(const b of buyers){const h=homes[Number(b)];world.defineGroup({id:"local.market.home."+h,members:[{start:b,end:b+1n}]});world.defineResource(resource(h,"pantry",0n));for(const m of retail)world.defineCondition(condition(h,"route-"+m.id));}
  for(const m of retail){world.defineResource(resource(m.region,"shelf",m.opening));world.defineResource(resource(m.region,"operating-input",14n,"shift"));world.defineCondition(condition(m.region,"open"));for(const b of buyers)world.defineResource(resource(m.region,"collection."+b,0n));}
  for(const s of suppliers)world.defineResource(resource(retail.find(m=>m.id===s.merchant).region,s.id,s.opening));
  for(const s of suppliers)world.transferRanges({expectedRevision:world.revision,from:"supplier-start",to:retail.find(m=>m.id===s.merchant).region,template:"human",state:"susceptible",ranges:[{start:s.actor,end:s.actor+1n}],reason:"initial supplier placement"});
 }
 const ledger=new EconomicLedger(world,configuration()),households=new HouseholdIndex(world,data),scheduler=new ActivationScheduler({world}),commitments=installActivityCommitments(scheduler);
 const experience=new ExperienceLedger(world,{version:1,actors:buyers,topics:retail.map(m=>({id:m.id,region:m.region,stock:"shelf",unit,quantity:1n,source:"reference local display"})),samples:8,maxAgeTicks:7n*day,priorSuccess:3,priorFailure:1});
 const competition=installActivityCompetition(scheduler,{commitments,...(explore?{exploration:{version:1,maxBonusBps:5000,staleTicks:7n*day},evidence:({actor,opportunity})=>{const e=experience.expectation(actor,opportunity.context.merchant);return {samples:e.samples,latestAt:e.latest?.at??null}}}:{}),motivation:{version:1,id:"market-choice",forces:[{id:"goods",metric:"goods",unit:"ratio",channel:"goods",lower:1,scale:1},{id:"cash",metric:"cash",unit:"ratio",channel:"cash",lower:1,scale:1}],activation:[{force:"goods",above:0}],tradeoff:{channelWeights:{goods:2,cash:1}}},measure:({actor,opportunity})=>{
  const c=opportunity.context,prob=experience.expectation(actor,c.merchant).probabilityBps/10000,ratio=n=>Number(n>40n?40n:n)/40;
  return {current:{goods:{unit:"ratio",value:0},cash:{unit:"ratio",value:ratio(c.balance)}},after:{goods:{unit:"ratio",value:prob},cash:{unit:"ratio",value:ratio(c.balance-c.price)}}};
 }});
 const consumption=new HouseholdConsumption({world,households,bindings:buyers.map(b=>({id:"household-"+b,household:{home:homes[Number(b)],index:0n},delivery:{region:homes[Number(b)],stock:"pantry"},requirements,firstAt:day}))});
 installHouseholdConsumption(scheduler,consumption,{seed});
 // Each open day uses one explicitly finite operating input. This is an
 // authored operating requirement, not a synthetic monetary rent payment.
 scheduler.register({id:"market.operations",execute:({world,time,activation,schedule})=>{
  const m=retail.find(x=>x.id===activation.key);if(!m||time%day!==0n)throw Error("Invalid market operation boundary");
  const person=world.locate(m.actor),stock=world.resource(m.region,"operating-input"),open=person.region===m.region&&person.template==="human"&&["susceptible","resistant","incubating"].includes(person.state)&&stock.amount>=1n;
  if(open)world.commitInteraction({expectedRevision:world.revision,region:m.region,interactionId:"reference.market-operation",batches:1n,roles:[{id:"operator",template:"human",state:person.state,count:1n,ranges:[{start:m.actor,end:m.actor+1n}]}],costs:[{region:m.region,id:"operating-input",unit:"shift",amount:1n}],reason:"Retail operator uses finite operating input"});
  if(world.condition(m.region,"open").value!==open)world.setCondition({region:m.region,id:"open",value:open,reason:"Reference daily operating availability"});
  schedule("market.operations",{key:m.id,at:time+day,priority:1});
 }});
 if(seed)for(const m of retail)scheduler.schedule("market.operations",{key:m.id,at:0n,priority:1});
 installCompetingProcurement(scheduler,{ledger,policies:retail.map(m=>({id:m.id,buyer:m.actor,account:account(m.actor),target:2n,maxQuantity:2n,firstAt:12n,every:day,suppliers:suppliers.filter(s=>s.merchant===m.id).map(s=>({procurement:s.id,seller:s.actor}))})),offer:({policy,supplier,state,quantity})=>({procurement:supplier.procurement,quantity,buyerAssent:true,offer:offer(policy.buyer,supplier.seller,quantity*state.quote.perLot,"wholesale supplies")}),score:({state,quantity})=>Number(quantity)/Number(state.quote.perLot)},{seed});
 installProvisioningJourneys(scheduler,{households,ledger,commitments,competition,observeArrival:({world,buyer,merchant})=>experience.observe(buyer,merchant,{expectedRevision:world.revision}),journeys:buyers.flatMap(b=>retail.map(m=>({id:String(b)+"-"+m.id,binding:binding(b,m),requirements,policy,tenderAccount:account(b),firstAt:1n,idleTicks:20n,stepTicks:1n,maxQuantity:1n,departureEvery:day}))),offers:({journey,maximum})=>{const m=retail.find(x=>x.id===journey.binding.merchant);if(!world.condition(m.region,"open").value)return [];return [{id:"one",request:{merchant:m.id,quantity:maximum,buyerAssent:true,offer:offer(journey.binding.buyer,m.actor,maximum*m.price,"household supplies")}}]}},{seed});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {world,ledger,experience,competition,scheduler,consumption,checkpoint:()=>({world:world.checkpoint(),scheduler:scheduler.checkpoint(),explore})};
}
function marketSummary({world:w,ledger:l,experience,consumption}){
 const es=w.events(),sum=(xs,fn)=>xs.reduce((n,x)=>n+fn(x),0n),sales=es.filter(e=>e.interactionId==="economy.merchant-checkout.v1"&&e.evidence.outcome==="settled"),wholesale=es.filter(e=>e.interactionId==="economy.procurement.v1"&&e.evidence.outcome==="settled"),meals=es.filter(e=>e.interactionId==="household.consumption.v1"),consumed=sum(meals,e=>e.resources[0].debit);
 const merchants=retail.map(m=>{const s=sales.filter(e=>e.evidence.request.merchant===m.id),p=wholesale.filter(e=>suppliers.some(x=>x.merchant===m.id&&x.id===e.evidence.request.procurement)),revenue=sum(s,e=>e.evidence.request.offer.legs[0].amount),cost=sum(p,e=>e.evidence.request.offer.legs[0].amount);return {id:m.id,sold:sum(s,e=>e.evidence.request.quantity),revenue,procurementCost:cost,netCash:revenue-cost,balance:l.account(account(m.actor)).balance,stock:w.resource(m.region,"shelf").amount,operatingInputs:w.resource(m.region,"operating-input").amount}});
 const supplierRows=suppliers.map(s=>({id:s.id,sold:sum(wholesale.filter(e=>e.evidence.request.procurement===s.id),e=>e.evidence.request.quantity),stock:w.resource(retail.find(m=>m.id===s.merchant).region,s.id).amount,balance:l.account(account(s.actor)).balance}));
 const customerRows=buyers.map(b=>({id:b,balance:l.account(account(b)).balance,pantry:w.resource(homes[Number(b)],"pantry").amount,expectations:retail.map(m=>({merchant:m.id,probabilityBps:experience.expectation(b,m.id).probabilityBps}))}));
 const cargo=sum(retail,m=>sum(buyers,b=>w.resource(m.region,"collection."+b).amount)),goods=sum(merchants,m=>m.stock)+sum(supplierRows,s=>s.stock)+sum(customerRows,c=>c.pantry)+cargo+consumed;
 const operatingUsed=sum(es.filter(e=>e.interactionId==="reference.market-operation"),e=>e.resources[0].debit),checks={cash:sum(merchants,m=>m.balance)+sum(supplierRows,s=>s.balance)+sum(customerRows,c=>c.balance)===totalCash&&l.account("boundary").balance===-totalCash,goods:goods===stockOpening,operating:sum(merchants,m=>m.operatingInputs)+operatingUsed===28n,population:w.total===7n,merchantCash:merchants.every(m=>m.balance===4n+m.netCash)};
 if(Object.values(checks).some(v=>!v))throw Error("Market conservation failure");
 return {time:w.time,events:w.eventCount,consumed,merchants,suppliers:supplierRows,customers:customerRows,checks,consumption:consumption.verify()};
}
function runCompetingMarket({disruption=false,explore=false}={}){
 const market=createCompetingMarket({explore}),days=[];
 for(let d=1;d<=14;d++){
  if(disruption&&(d===5||d===9))for(const h of homes)market.world.setCondition({region:h,id:"route-a",value:d===9,reason:d===5?"Reference access interruption":"Reference access restored"});
  market.scheduler.advance(BigInt(d)*day);days.push(marketSummary(market));
 }
 return {days,final:days.at(-1)};
}
export {createCompetingMarket,marketSummary,runCompetingMarket};
