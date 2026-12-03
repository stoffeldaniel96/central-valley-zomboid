// H6I-C7d: deliberately small closed-cash, finite-input reference economy.
// Synthetic rates, no external inflows, no claim of a representative town.
import {MacroWorld} from "./macro-world.mjs";
import {HouseholdIndex} from "./households.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {HouseholdConsumption,installHouseholdConsumption} from "./household-consumption.mjs";
import {installProvisioningJourneys} from "./household-journeys.mjs";
import {installEmployment} from "./employment.mjs";
import {installProcurement} from "./procurement.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installActivityCompetition} from "./activity-competition.mjs";
const day=24n,rawOpening=56n,retailOpening=2n,cashOpening=6n;
const region="market",home="home",road="road",unit="lot",money="cash.unit";
const worker=0n,retailer=1n,producer=2n,minor=3n;
const data={referenceDate:"2000-04-01",localActivity:[{version:2,city:"reference",source:"synthetic reference household",homes:[home]}],regions:[{id:home,demographics:{groupQuarters:0n,occupiedHousing:1n}}]};
const binding={household:{home,index:0n},buyer:worker,merchant:"retail",delivery:{region:home,stock:"pantry"}};
const requirements={version:1,source:"synthetic daily lots",unit,horizonPeriods:1n,periodTicks:day,rates:[{age:"adult",state:"susceptible",perPeriod:1n},{age:"minor",state:"susceptible",perPeriod:1n}]};
const policy={tenderReserve:1n,bindings:{goods:"goodsReserve",money:"tenderReserve"},motivation:{version:1,id:"reference-provisioning",forces:[{id:"provision",metric:"goods",unit:"ratio",channel:"need",lower:1,scale:1},{id:"retain-tender",metric:"money",unit:"ratio",channel:"budget",lower:1,scale:1}],activation:[{force:"provision",above:0}],tradeoff:{channelWeights:{need:1,budget:1}}}};
const line=(region,id,amount)=>({region,id,unit,amount});
const account=(id,ordinal,opening)=>({id,owner:ordinal===null?{kind:"boundary",id:"opening"}:{kind:"individual",id:String(ordinal)},unit:money,opening,signers:ordinal===null?[]:[ordinal]});
const condition=(region,id)=>({region,id,value:true});
const offer=(buyer,seller,from,to,amount,purpose)=>({buyer,seller,purpose,legs:[{from,to,amount,method:"cash"}],assessments:[{actor:seller,value:9000,basis:"authored reference recipient accepts cash"}]});
function configuration(){
 return {version:1,source:"synthetic 28-day circular economy",accounts:[account("worker",worker,4n),account("retailer",retailer,0n),account("producer",producer,2n),account("boundary",null,-cashOpening)],settlement:{
  version:1,units:[{unit:money,form:"physical",denomination:"USD",issuer:"reference.us"}],terminals:[],credentials:[],acceptance:[worker,retailer,producer].map(actor=>({actor,minimum:5000})),
  era:{version:1,calendar:{startDate:"2000-04-01",minutesPerTick:60},source:"synthetic cash-only calendar fixture",methods:[{id:"cash",form:"physical",units:[money],introduced:"1900-01-01",deployment:"portable",senderAccess:"open",recipientAccess:"open",workflow:"immediate"}],deployments:[],enrollments:[]},
  custody:{version:1,sites:[],initial:[]},deferred:{version:1,rules:[],services:[{id:"production",kind:"resource-flow",mechanism:"reference.daily-production",unit:money,rate:2n,maxTicks:28n*day,accrual:"automatic"}]},
  merchants:[{id:"retail",region,stock:"shelf",unit,owner:{kind:"individual",id:String(retailer)},prices:[{unit:money,perLot:1n}],collection:[{buyer:worker,stock:"collection",delivery:{carryLimit:2n,stops:[{region:road,stock:"cargo",requires:[condition(road,"passable")]},{region:home,stock:"pantry",requires:[condition(road,"passable")]}]}}]}],
  procurement:[{id:"wholesale",merchant:"retail",supplier:{stock:"supplier",owner:{kind:"individual",id:String(producer)}},prices:[{unit:money,perLot:1n}],requires:[condition(region,"supplier-open")]}]
 }};
}
function createReferenceEconomy({checkpoint=null,independent=false,competitive=null}={}){
 if(checkpoint){independent=checkpoint.independent??false;competitive=checkpoint.competitive??null;}
 if(competitive!==null){if(!["income","goods"].includes(competitive))throw Error("Unknown reference competition");independent=true;}
 const config=configuration(),world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"reference-circular-economy",count:4n,initialState:"susceptible"});
 let contract;
 if(!checkpoint){
  world.partition("world",[{id:region,count:4n},{id:road,count:0n},{id:home,count:0n}]);
  world.defineGroup({id:"local.reference.home.home",members:[{start:worker,end:worker+1n},{start:minor,end:minor+1n}]});
  world.defineGroup({id:"geography.adults",members:[{start:0n,end:3n}]});world.defineGroup({id:"geography.minors",members:[{start:3n,end:4n}]});
  for(const [r,id,amount] of [[region,"raw",rawOpening],[region,"supplier",0n],[region,"shelf",retailOpening],[region,"collection",0n],[road,"cargo",0n],[home,"pantry",0n]])world.defineResource(line(r,id,amount));
  for(const [r,id] of [[region,"work-open"],[region,"supplier-open"],[road,"passable"]])world.defineCondition(condition(r,id));
  const ledger=new EconomicLedger(world,config);
  contract=ledger.agreeService({policy:"production",debtor:producer,worker,duration:28n*day,debtorAssent:true,workerAssent:true},{expectedRevision:world.revision}).eventId;
  world.transferRanges({expectedRevision:world.revision,from:region,to:home,template:"human",state:"susceptible",ranges:[{start:worker,end:worker+1n},{start:minor,end:minor+1n}],reason:"Initial reference household placement"});
 }else contract=checkpoint.contract;
 const ledger=new EconomicLedger(world,config),households=new HouseholdIndex(world,data),scheduler=new ActivationScheduler({world}),seed=!checkpoint;
 const commitments=independent?installActivityCommitments(scheduler):null;
 const competition=competitive===null?null:installActivityCompetition(scheduler,{commitments,motivation:{version:1,id:"reference-time-choice",forces:[{id:"income",metric:"income",unit:"ratio",channel:"income",lower:1,scale:1},{id:"goods",metric:"goods",unit:"ratio",channel:"goods",lower:1,scale:1}],activation:[{force:"income",above:0},{force:"goods",above:0}],tradeoff:{channelWeights:{income:competitive==="income"?2:1,goods:competitive==="goods"?2:1}}},measure:({opportunity})=>{
  const measurement=(income,goods)=>({income:{unit:"ratio",value:income,evidence:"reference projected tender reserve"},goods:{unit:"ratio",value:goods,evidence:"reference projected household stock reserve"}});
  const ratio=(n,d)=>d>0n?Number((n>=d?d:n)*1000000n/d)/1000000:0;
  const cash=ledger.account("worker").balance,goods=ledger.deliveryState("retail",worker).stocks.reduce((n,s)=>n+s.amount,0n),current=measurement(ratio(cash,6n),ratio(goods,2n));
  const after=opportunity.context.kind==="employment"?measurement(ratio(cash+opportunity.context.rate,6n),ratio(goods,2n)):measurement(ratio(cash>2n?cash-2n:0n,6n),ratio(goods+2n,2n));
  return {current,after};
 }});
 const consumption=new HouseholdConsumption({world,households,bindings:[{id:"household-food",household:binding.household,delivery:binding.delivery,requirements,firstAt:day}]});
 installHouseholdConsumption(scheduler,consumption,{seed});
 installEmployment(scheduler,{ledger,commitments,competition,jobs:[{id:"work",contract,firstAt:independent?6n:3n,...(competitive?{competitive:true}:{}),workEvery:day,...(independent?{commute:{route:[{region:home,requires:[]},{region:road,requires:[condition(road,"passable")]},{region,requires:[condition(road,"passable")]}],edgeTicks:1n,shiftTicks:3n}}:{}),inputs:[line(region,"raw",2n)],outputs:[line(region,"supplier",2n)],requires:[condition(region,"work-open")],payDelay:1n,retryEvery:day,maxPayAttempts:2}],payment:({obligation})=>({id:obligation.id,reduction:obligation.remaining,debtorAssent:true,offer:offer(producer,worker,"producer","worker",obligation.remaining,"pay earned compensation")})},{seed});
 installProcurement(scheduler,{ledger,policies:[{id:"restock",procurement:"wholesale",buyer:retailer,seller:producer,account:"retailer",target:2n,maxQuantity:2n,firstAt:independent?17n:4n,every:day}],offer:({quantity})=>({procurement:"wholesale",quantity,buyerAssent:true,offer:offer(retailer,producer,"retailer","producer",quantity,"wholesale replenishment")})},{seed});
 installProvisioningJourneys(scheduler,{ledger,households,commitments,competition,journeys:[{id:"shop",binding,requirements,policy,tenderAccount:"worker",firstAt:competitive?1n:independent?11n:1n,idleTicks:20n,stepTicks:1n,maxQuantity:2n}],offers:({maximum})=>Array.from({length:Number(maximum)},(_,i)=>{const quantity=BigInt(i+1);return {id:String(quantity),request:{merchant:"retail",quantity,buyerAssent:true,offer:offer(worker,retailer,"worker","retailer",quantity,"household supplies")}}})},{seed});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {world,ledger,households,scheduler,consumption,contract,commitments,competition,checkpoint:()=>({world:world.checkpoint(),scheduler:scheduler.checkpoint(),contract,independent,competitive})};
}
function referenceSummary(pilot){
 const {world:w,ledger:l,consumption,contract}=pilot,events=w.events(),sum=(xs,fn)=>xs.reduce((n,e)=>n+fn(e),0n);
 const production=events.filter(e=>e.flowId==="reference.daily-production"),sales=events.filter(e=>e.interactionId==="economy.merchant-checkout.v1"&&e.evidence.outcome==="settled"),wholesale=events.filter(e=>e.interactionId==="economy.procurement.v1"&&e.evidence.outcome==="settled"),wages=events.filter(e=>e.interactionId==="economy.repayment.v1"&&e.evidence.change.applied>0n),meals=events.filter(e=>e.interactionId==="household.consumption.v1"),shortages=events.filter(e=>e.activityId==="household.provisioning-shortfall.v1"&&e.evidence.sequence===0||e.activityId==="household.provisioning-shortfall.v1"&&e.evidence.sequence===1&&e.evidence.plan.consumed>0n);
 const stock=Object.fromEntries([[region,"raw"],[region,"supplier"],[region,"shelf"],[region,"collection"],[road,"cargo"],[home,"pantry"]].map(([r,id])=>[id,w.resource(r,id).amount]));
 const balances=Object.fromEntries(["worker","retailer","producer","boundary"].map(id=>[id,l.account(id).balance]));
 const produced=sum(production,e=>e.resources.find(r=>r.id==="supplier").credit),sold=sum(sales,e=>e.evidence.request.quantity),procured=sum(wholesale,e=>e.evidence.request.quantity),paid=sum(wages,e=>e.evidence.change.applied),consumed=sum(meals,e=>e.resources[0].debit),unfulfilled=sum(shortages,e=>e.evidence.plan.shortfall);
 const earned=BigInt(l.serviceContract(contract).credited)*2n,outstanding=l.stats().obligations.units.reduce((n,u)=>n+u.payable,0n);
 const checks={money:balances.worker+balances.retailer+balances.producer===cashOpening&&balances.boundary===-cashOpening,raw:stock.raw+produced===rawOpening,goods:stock.supplier+stock.shelf+stock.collection+stock.cargo+stock.pantry+consumed===retailOpening+produced,wages:earned===paid+outstanding,population:w.total===4n};
 if(Object.values(checks).some(x=>!x))throw Error("Reference economy conservation failure");
 return {time:w.time,events:w.eventCount,stock,balances,produced,sold,procured,earned,paid,outstanding,consumed,unfulfilled,checks,consumption:consumption.verify()};
}
function runReferenceEconomy({disruption=false,independent=false}={}){
 const pilot=createReferenceEconomy({independent}),weeks=[];
 for(let d=1;d<=28;d++){
  if(disruption&&(d===8||d===11))pilot.world.setCondition({region,id:"work-open",value:d===11,reason:d===8?"Reference workplace interruption":"Reference workplace reopens"});
  pilot.scheduler.advance(BigInt(d)*day);
  if(d%7===0)weeks.push(referenceSummary(pilot));
 }
 return {weeks,final:weeks.at(-1)};
}
export {createReferenceEconomy,referenceSummary,runReferenceEconomy};
