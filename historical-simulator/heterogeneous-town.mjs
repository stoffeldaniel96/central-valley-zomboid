import {installWorkReadiness,readinessFor,readinessActions,verifyReadinessGraph} from "./work-readiness.mjs";
import {installCompensationCollection,verifyCollectionGraph,paymentSuccessBps} from "./compensation-collection.mjs";
import {routeSlackCalendar} from "./obligation-route-slack.mjs";
import {verifyRemoteEarningsUse} from "./work-earnings-journey.mjs";
import {earningsUseQuantity,earningsContinuation,verifyEarningsUse} from "./earnings-use.mjs";
import {storageContinuation} from "./provisioning-continuation.mjs";
// H6I-D1: shared bounded synthetic town, not cloned economies.
import {MacroWorld} from "./macro-world.mjs";
import {HouseholdIndex} from "./households.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {HouseholdConsumption,installHouseholdConsumption} from "./household-consumption.mjs";
import {installProvisioningJourneys,nextProvisioningEncounter} from "./household-journeys.mjs";
import {planHouseholdPurchase} from "./household-provisioning.mjs";
import {portableCargoWitness} from "./portable-cargo-destination.mjs";
import {installEmployment} from "./employment.mjs";
import {installLaborMarket} from "./replacement-labor-market.mjs";
import {installEmploymentObligations} from "./employment-obligations.mjs";
import {installEmploymentAttendance} from "./employment-attendance.mjs";
import {installCompetingProcurement} from "./procurement.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installActivityCompetition} from "./activity-competition.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
import {installSupplierFreight,supplierFreightMechanism} from "./supplier-freight.mjs";
import {installRecurringExpenses} from "./recurring-expenses.mjs";
import {liquidityBudget} from "./temporal-liquidity.mjs";
import {installTownCapital,installEncounterRepayment} from "./town-capital.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
const day=24n,market="market",east="market-east",west="market-west",crossing="crossing",money="cash.unit",unit="lot";
const maxFood=(need,stock)=>need>stock?need-stock:0n;
const min=(a,b)=>a<b?a:b,sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0n);
const acct=a=>"cash."+a,stock=(id,amount,region=market)=>({region,id,unit,amount}),cond=(region,id)=>({region,id,value:true});
const offer=(buyer,seller,amount,purpose)=>({buyer,seller,purpose,legs:[{from:acct(buyer),to:acct(seller),amount,method:"cash"}],assessments:[{actor:seller,value:9000,basis:"synthetic participant accepts local cash"}]});
const requirements={version:1,source:"synthetic household food lots",unit,horizonPeriods:1n,periodTicks:day,rates:[{age:"adult",state:"susceptible",perPeriod:1n},{age:"minor",state:"susceptible",perPeriod:1n}]};
const policy={tenderReserve:1n,bindings:{goods:"goodsReserve",money:"tenderReserve"},motivation:{version:1,id:"town-checkout",forces:[{id:"food",metric:"goods",unit:"ratio",channel:"need",lower:1,scale:1},{id:"retain",metric:"money",unit:"ratio",channel:"budget",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:2,budget:1}}}};
const motivation={version:1,id:"town-activity",forces:[{id:"cash",metric:"cash",unit:"ratio",channel:"income",lower:1,scale:1},{id:"food",metric:"food",unit:"ratio",channel:"need",lower:1,scale:1}],activation:[{force:"cash",above:0},{force:"food",above:0}],tradeoff:{channelWeights:{income:1,need:2}}};
function townLayout({households=8,days=14,connected=false,freight=false,financial=false}={}){
 if(typeof financial!=="boolean"||financial&&!connected||typeof freight!=="boolean"||freight&&!connected||typeof connected!=="boolean"||!Number.isSafeInteger(households)||households<2||households>128||!Number.isSafeInteger(days)||days<4||days>28)throw Error("Invalid bounded town controls");
 let cursor=0n;
 const homes=Array.from({length:households},(_,i)=>{const size=i%3===0?2n:1n,actor=cursor;cursor+=size;return {id:"home-"+String(i).padStart(3,"0"),actor,size,opening:BigInt(3+i%5*2),startAt:1n+BigInt(i%2),access:i%4===0?["grower"]:i%4===1?["packer"]:["grower","packer"]}});
 const n=BigInt(households),duration=BigInt(days)*day;
 const employers=[{id:"grower",actor:cursor++,rate:3n,shift:3n,raw:n*BigInt(days)*2n,opening:n*6n,price:1n},{id:"packer",actor:cursor++,rate:4n,shift:4n,raw:n*BigInt(days)*2n,opening:n*8n,price:2n}];
 const merchants=[{id:"grocer",actor:cursor++,price:2n,opening:n*3n,shelf:n},{id:"market-shop",actor:cursor++,price:3n,opening:n*4n,shelf:n}];
 for(const [i,e] of employers.entries())e.region=connected?[east,west][i]:market;
 for(const [i,m] of merchants.entries())m.region=connected?[east,west][i]:market;
 for(const [i,h] of homes.entries())Object.assign(h,{home:h.id,index:0n,pantry:"pantry",area:connected?[east,west][i%2]:market});
 const operators=connected?[...employers,...merchants].map(p=>({id:"operator-"+p.id,actor:p.actor,size:1n,home:p.region,area:p.region,index:employers.some(e=>e.actor===p.actor)?0n:1n,pantry:"pantry."+p.id,startAt:freight&&p.id==="packer"?19n:p.region===east?16n:11n,access:[],operator:true})):[],residences=[...homes,...operators];
 return {controls:{households,days,...(connected?{connected:true}:{}),...(freight?{freight:true}:{}),...(financial?{financial:true}:{})},connected,freight,financial,homes,operators,residences,employers,merchants,population:cursor,duration,totalCash:sum([...homes,...employers,...merchants],x=>x.opening),rawOpening:sum(employers,x=>x.raw),goodsOpening:sum(merchants,x=>x.shelf)};
}
const ranges=a=>[{start:a,end:a+1n}],binding=(h,m)=>({household:{home:h.home,index:h.index},buyer:h.actor,merchant:m.id,delivery:{region:h.home,stock:h.pantry}}),collection=(m,h)=>"collection."+m.id+"."+h.actor,cargoStock=(m,h)=>"cargo."+m.id+"."+h.actor,supplier=e=>"supply."+e.id,raw=e=>"raw."+e.id,shelf=m=>"shelf."+m.id;
const routeCondition=(l,h)=>cond(h.home,l.connected?"route-"+h.id:"route-open");
const crossCondition=()=>cond(crossing,"open");
const destinations=(l,h)=>l.merchants.filter(m=>m.region!==h.home&&m.actor!==h.actor);
const suppliersFor=(l,m)=>l.employers.filter(e=>e.region===m.region);
const freightId="grocer-packer-freight",freightStock="freight.packer",remoteStock="remote.packer";
function deliveryStops(l,h,m){
 const remote=l.connected&&h.area!==m.region;
 return [...(remote?[{region:crossing,stock:cargoStock(m,h),requires:[crossCondition()]}]:[]),{region:h.home,stock:h.pantry,requires:[routeCondition(l,h),...(remote?[crossCondition()]:[])]}];
}
function commuteRoute(l,h,e){
 const remote=l.connected&&h.area!==e.region;
 return [{region:h.home,requires:[]},...(remote?[{region:crossing,requires:[routeCondition(l,h),crossCondition()]},{region:e.region,requires:[crossCondition()]}]:[{region:e.region,requires:[routeCondition(l,h)]}])];
}
function configuration(l,portablePurchases=false,employmentConsequences=false){
 const parties=[...l.homes,...l.employers,...l.merchants];
 return {version:1,source:"synthetic heterogeneous town v1",accounts:[...parties.map(x=>({id:acct(x.actor),owner:{kind:"individual",id:String(x.actor)},unit:money,opening:x.opening,signers:[x.actor]})),{id:"boundary",owner:{kind:"boundary",id:"opening"},unit:money,opening:-l.totalCash,signers:[]}],settlement:{
 version:1,units:[{unit:money,form:"physical",denomination:"USD",issuer:"reference.us"}],terminals:[],credentials:[],acceptance:parties.map(x=>({actor:x.actor,minimum:5000})),
 era:{version:1,calendar:{startDate:"2000-04-01",minutesPerTick:60},source:"synthetic dated cash-only town fixture",methods:[{id:"cash",form:"physical",units:[money],introduced:"1900-01-01",deployment:"portable",senderAccess:"open",recipientAccess:"open",workflow:"immediate"}],deployments:[],enrollments:[]},custody:{version:1,sites:[],initial:[]},deferred:{version:1,rules:[],...(l.financial?{recurring:true}:{}),services:l.employers.map(e=>({id:e.id,kind:"resource-flow",mechanism:"town.production."+e.id,unit:money,rate:e.rate,maxTicks:l.duration,accrual:"automatic",...(employmentConsequences?{termination:"local-employer-notice"}:{})}))},
 merchants:l.merchants.map(m=>({id:m.id,region:m.region,stock:shelf(m),unit,owner:{kind:"individual",id:String(m.actor)},prices:[{unit:money,perLot:m.price}],collection:l.residences.filter(h=>destinations(l,h).includes(m)).map(h=>({buyer:h.actor,stock:collection(m,h),delivery:{sharedFinal:true,carryLimit:2n,stops:deliveryStops(l,h,m),...(portablePurchases?{portableAsset:"purchase."+m.id+"."+h.actor}:{})}}))})),
 procurement:[...l.merchants.flatMap(m=>suppliersFor(l,m).map(e=>({id:m.id+"-"+e.id,merchant:m.id,supplier:{stock:supplier(e),owner:{kind:"individual",id:String(e.actor)}},prices:[{unit:money,perLot:e.price}],requires:[cond(e.region,"supply-"+e.id)]}))),...(l.freight?[{id:freightId,merchant:"grocer",supplier:{stock:remoteStock,owner:{kind:"individual",id:String(l.employers[1].actor)}},prices:[{unit:money,perLot:1n}],requires:[cond(east,"freight-sale-open")]}]:[])] }};
}
function createTown({controls={},checkpoint=null,agencyModel=null,branch=checkpoint?.branch??"town",consumptionExecution=checkpoint?.consumptionExecution??"legacy"}={}){
 if(!["legacy","compiled"].includes(consumptionExecution)||checkpoint&&(checkpoint.consumptionExecution??"legacy")!==consumptionExecution)throw Error("Incompatible town consumption execution");
 if(typeof branch!=="string"||!branch.trim()||checkpoint?.branch!==undefined&&checkpoint.branch!==branch)throw Error("Invalid town branch scope");
 const l=townLayout(checkpoint?.controls??controls),seed=!checkpoint,world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"heterogeneous-town-v1",count:l.population,initialState:"susceptible"}),config=configuration(l,agencyModel?.daily?.portablePurchases??false,agencyModel?.daily?.employmentConsequences??false);
 if(agencyModel!==null)config.effort=agencyModel.effort(l);
 let contracts,expenses=[];
 if(seed){
 world.partition("world",[...l.homes.map(h=>({id:h.id,count:h.size})),...(agencyModel?.daily?.destinationDetours?[{id:"journey-junction",count:0n},{id:"journey-alternate",count:0n}]:[]),...(agencyModel?.daily?.destinationLongDetour?[{id:"journey-far",count:0n}]:[]),...(l.connected?[{id:"business-start",count:4n},{id:east,count:0n},{id:west,count:0n},{id:crossing,count:0n}]:[{id:market,count:4n}])]);
 world.defineGroup({id:"geography.adults",members:[...l.homes.map(h=>ranges(h.actor)[0]),{start:l.employers[0].actor,end:l.population}]});world.defineGroup({id:"geography.minors",members:l.homes.filter(h=>h.size>1n).map(h=>ranges(h.actor+1n)[0])});
 const residenceRegions=[...new Set(l.residences.map(h=>h.home))];
 for(const region of residenceRegions)world.defineGroup({id:"local.town.home."+region,members:l.residences.filter(h=>h.home===region).map(h=>({start:h.actor,end:h.actor+h.size}))});
 for(const h of l.residences){world.defineResource(stock(h.pantry,0n,h.home));world.defineCondition(routeCondition(l,h));if(agencyModel?.daily?.cargoDestinations)world.defineCondition(cond(h.home,"cargo-approach-open"));}
 if(agencyModel?.daily?.awayRecovery)world.defineCondition(cond(market,"public-rest-open"));
 if(agencyModel?.daily?.alternativeRestSite)world.defineCondition(cond("journey-alternate","public-rest-open"));
 if(agencyModel?.daily?.destinationDetours)world.defineCondition(cond("journey-junction","market-open"));
 if(l.connected){
  world.defineCondition(crossCondition());

 }
 for(const e of l.employers){world.defineResource(stock(raw(e),e.raw,e.region));world.defineResource(stock(supplier(e),0n,e.region));world.defineCondition(cond(e.region,"work-"+e.id));world.defineCondition(cond(e.region,"supply-"+e.id))}
 for(const m of l.merchants){world.defineResource(stock(shelf(m),m.shelf,m.region));for(const h of l.residences.filter(h=>destinations(l,h).includes(m))){world.defineResource(stock(collection(m,h),0n,m.region));if(l.connected&&h.area!==m.region)world.defineResource(stock(cargoStock(m,h),0n,crossing))}}
 if(l.freight){world.defineResource(stock(freightStock,0n,crossing));world.defineResource(stock(remoteStock,0n,east));world.defineCondition(cond(east,"freight-sale-open"))}
 if(l.connected){
  for(const p of [...l.employers,...l.merchants])world.transferRanges({expectedRevision:world.revision,from:"business-start",to:p.region,template:"human",state:"susceptible",ranges:ranges(p.actor),reason:"Authored business operator residence and workplace placement"});
 }
 const ledger=new EconomicLedger(world,config);contracts=[];
 for(const h of l.homes){const move=(from,to)=>world.transferRanges({expectedRevision:world.revision,from,to,template:"human",state:"susceptible",ranges:ranges(h.actor),reason:"Authored initial contract encounter and residence placement"});let current=h.home;
 for(const e of l.employers.filter(e=>h.access.includes(e.id))){if(current!==e.region){move(current,e.region);current=e.region}const id=ledger.agreeService({policy:e.id,debtor:e.actor,worker:h.actor,duration:l.duration,debtorAssent:true,workerAssent:true},{expectedRevision:world.revision}).eventId;contracts.push({actor:h.actor,employer:e.id,id});if(l.financial&&!expenses.some(x=>x.debtor===h.actor)){const agreement=ledger.agreeRecurring({debtor:h.actor,creditor:e.actor,unit:money,amount:1n,firstDelay:1n,every:day,installments:l.controls.days,purpose:"authored household fixed expense",debtorAssent:true,creditorAssent:true},{expectedRevision:world.revision}).eventId;expenses.push({agreement,debtor:h.actor,kind:"household"})}}move(current,h.home)}
 if(l.financial)for(const m of l.merchants){const e=l.employers.find(e=>e.region===m.region);for(const [debtor,creditor,kind,amount] of [[m.actor,e.actor,"retail",2n],[e.actor,m.actor,"producer",1n]]){const agreement=ledger.agreeRecurring({debtor,creditor,unit:money,amount,firstDelay:10n,every:day,installments:l.controls.days,purpose:"authored "+kind+" fixed expense",debtorAssent:true,creditorAssent:true},{expectedRevision:world.revision}).eventId;expenses.push({agreement,debtor,kind})}}
 }else {contracts=structuredClone(checkpoint.contracts);expenses=checkpoint.expenses??[];}
 const ledger=new EconomicLedger(world,config),data={referenceDate:"2000-04-01",localActivity:[{version:2,city:"town",source:"synthetic heterogeneous household controls",homes:[...new Set(l.residences.map(h=>h.home))]}],regions:[...new Set(l.residences.map(h=>h.home))].map(id=>({id,demographics:{groupQuarters:0n,occupiedHousing:BigInt(l.residences.filter(h=>h.home===id).length)}}))},households=new HouseholdIndex(world,data),scheduler=new ActivationScheduler({world}),commitments=installActivityCommitments(scheduler);
 const homes=new Map(l.residences.map(h=>[h.actor,h])),merchants=new Map(l.merchants.map(m=>[m.id,m])),employers=new Map(l.employers.map(e=>[e.id,e]));
 const experience=new ExperienceLedger(world,{version:1,actors:l.residences.map(h=>h.actor),topics:l.merchants.map(m=>({id:m.id,region:m.region,stock:shelf(m),unit,quantity:1n,source:"observed local shelf"})),samples:8,maxAgeTicks:7n*day,priorSuccess:3,priorFailure:1});
 function plan({actor,alternatives}){
 const h=homes.get(actor),cash=ledger.account(acct(actor)).balance,food=world.resource(h.home,h.pantry).amount,cargo=sum(destinations(l,h),m=>sum(ledger.deliveryState(m.id,actor).stocks.slice(0,-1),s=>s.amount)),initial={cash,food,cargo,time:48n},roots={},actions=[];
 const portable=agencyModel?.daily?.portablePurchases===true;
 const portableStates=portable?destinations(l,h).map(m=>ledger.deliveryState(m.id,actor).portable):[];
 const held=sum(portableStates,s=>sum(s.lots.filter(l=>l.holder.kind==="person"&&l.holder.id===actor),l=>l.amount));
 if(portable)initial.heldCargo=held;
 const add=(id,ticks,minimum,delta,requires=[],successBps=10000)=>actions.push({id,ticks,minimum:{...minimum,time:BigInt(ticks)},delta:{...delta,time:-BigInt(ticks)},requires,successBps});
 const shop=(id,m,ticks,balance,requires)=>{const quantity=min(h.size>food?h.size-food:1n,balance/m.price)||1n;add(id,ticks,{cash:quantity*m.price},{cash:-quantity*m.price,food:quantity},requires,experience.expectation(actor,m.id).probabilityBps)};
 for(const [i,x] of alternatives.entries()){const id="choice-"+i;roots[x.owner]=id;
 if(x.context.kind==="rest")add(id,Number(x.duration),{},{effort:x.context.recovery});
 else if(x.context.kind==="workReadiness")add(id,Number(x.duration),{},{});
 else if(x.context.kind==="compensationCollection"){
  const c=x.context.collection;
  add(id,Number(x.duration),{},{});
  add(id+"-collect-pay",1,{},{cash:c.amount},[id],paymentSuccessBps);
  const h=c.homeRoute;
  if(h)add(id+"-collect-home",Number(h.travelTicks),{effort:h.travelEffort},{effort:-h.travelEffort,atHome:1n},[id+"-collect-pay"],h.successBps);
 }
 else if(x.context.kind==="destination"){
  const chain=x.context.actions,names=new Map(chain.map((a,i)=>[a.id,i===0?id:(a.id.startsWith("journey-followup-")||a.id.startsWith("journey-earnings-"))?id+"-"+a.id.slice("journey-".length):a.id==="journey-activity"?id+"-activity":id+"-remaining"]));
  for(const [i,a] of chain.entries())actions.push({...a,id:names.get(a.id),requires:a.requires.map(k=>names.get(k)),...(a.exclusiveGroup?{exclusiveGroup:id+"-"+a.exclusiveGroup.slice("journey-".length)}:{}),delta:{...a.delta,...(i===0&&agencyModel.daily.strandedReturns&&world.locate(actor).region===h.home?{atHome:-1n}:{})}});
 }
 else if(x.context.kind==="return"){const carried=x.context.cargo??0n;add(id,Number(x.duration),carried?{cargo:carried}:{},{atHome:1n,...(carried?{cargo:-carried,food:carried}:{})});}
 else if(x.context.kind==="portablePurchase"){
  const c=x.context,q=c.quantity;
  if(c.phase==="pickup"){
   add(id,Number(x.duration),{cargo:q},{cargo:-q,heldCargo:q});
   // A route-aware pickup uses the same perceived path as storage travel.
   // The legacy direct reference remains available only outside that mode.
   const route=c.storageRoute,effort=route?.travelEffort??ledger.configuration.effort.find(p=>p.actor===actor).scheduled.leg;
   if(c.completionHome){
    const suffix=storageContinuation({quantity:q,stepTicks:x.duration,route,alreadyPickedUp:true});
    let previous=id;for(const [i,a] of suffix.entries()){const key=id+(i===0?"-travel":"-deposit");add(key,Number(a.duration),a.minimum,a.delta,[previous],a.successBps);previous=key;}
   }else{
    add(id+"-travel",Number(route?.travelTicks??c.travelTicks),{heldCargo:q,effort},{effort:-effort},[id],route?.successBps??(agency?agency.routeExpectation(actor,"return"):5000));
    add(id+"-deposit",1,{heldCargo:q},{heldCargo:-q,food:q},[id+"-travel"]);
   }
  }else add(id,Number(x.duration),{heldCargo:q},{heldCargo:-q,food:q});
 }
 else if(x.context.kind==="employment"){add(id,Number(x.duration),{},{});add(id+"-pay",1,{},{cash:x.context.rate},[id],8000);if(x.context.earningsUse){let previous=id+"-pay";for(const [i,a] of earningsContinuation(x.context.earningsUse).entries()){const key=id+"-earnings-"+i;add(key,Number(a.duration),a.minimum,a.delta,[previous],a.successBps);previous=key;}}if(!x.context.localWork&&!portable)for(const m of destinations(l,h))if(food<h.size)shop(id+"-"+m.id,m,2*deliveryStops(l,h,m).length+1,cash+x.context.rate,[id+"-pay"])}
 else if(x.context.localPurchase){
  const c=x.context,m=merchants.get(c.merchant),quantity=c.maximum;
  add(id,Number(x.duration),{cash:quantity*m.price},{cash:-quantity*m.price,cargo:quantity},[],experience.expectation(actor,m.id).probabilityBps);
  if(c.completionQuantity!==undefined){
   let previous=id;for(const [i,a] of storageContinuation({quantity:c.completionQuantity,stepTicks:x.duration,route:c.storageRoute}).entries()){
    const key=id+"-completion-"+i;add(key,Number(a.duration),a.minimum,a.delta,[previous],a.successBps);previous=key;
   }
  }
 }
 else{const m=merchants.get(x.context.merchant),carried=sum(ledger.deliveryState(m.id,actor).stocks.slice(0,-1),s=>s.amount);if(carried>0n)add(id,Number(x.duration),{cargo:carried},{cargo:-carried,food:carried});else shop(id,m,Number(x.duration),cash,[])}
 const ready=readinessFor(alternatives,x,world.time);if(ready)actions.push(...readinessActions(id,world.time,x.duration,ready));
 }
 if(agency){
  const probability=agency.routeExpectation(actor);
  const departures=new Set(alternatives.filter(x=>!x.context.localWork&&!x.context.localPurchase&&!["rest","destination","portablePurchase","workReadiness","compensationCollection"].includes(x.context.kind)).map(x=>roots[x.owner]));
  const returns=new Set(alternatives.filter(x=>x.context.kind==="return").map(x=>roots[x.owner]));
  for(const action of actions)if(departures.has(action.id))action.successBps=Math.floor(action.successBps*(returns.has(action.id)?agency.routeExpectation(actor,"return"):probability)/10000);
 }
 const reserve=l.financial?liquidityBudget({world,ledger},{actor,account:acct(actor),agreements:expenses.filter(x=>x.debtor===actor).map(x=>x.agreement),through:world.time+day,expectedRevision:world.revision}).reserve:0n;
 const graph={initial,roots,actions,metrics:{cash:{quantity:"cash",unit:"ratio",scale:h.size*3n+2n+reserve},food:{quantity:"food",unit:"ratio",scale:h.size}}};
 if(agencyModel?.daily?.jobSearchDestinations){graph.initial.jobSearchProgress=h.operator||laborMarket?.status(actor).employed?1n:0n;graph.metrics.jobSearchProgress={quantity:"jobSearchProgress",unit:"ratio",scale:1n};}
 if(agencyModel?.daily?.strandedReturns){graph.initial.atHome=world.locate(actor).region===h.home?1n:0n;graph.metrics.atHome={quantity:"atHome",unit:"ratio",scale:1n};}
 if(agencyModel?.daily?.localPurchase){
  graph.initial.ownedSupplies=food+cargo+sum(portableStates,s=>s.quantity);graph.metrics.ownedSupplies={quantity:"ownedSupplies",unit:"ratio",scale:h.size};
  for(const a of graph.actions){const delta=(a.delta.food??0n)+(a.delta.cargo??0n)+(a.delta.heldCargo??0n);if(delta!==0n)a.delta.ownedSupplies=delta;}
 }
 if(agencyModel?.daily)agencyModel.daily.price(graph,alternatives,ledger.effortState(actor));
 if(agencyModel?.daily?.persistentFoodPressure)agencyModel.daily.observedNeed(graph,consumption.needState(actor),h.size);
 return graph;
 }
 const daily=agencyModel?.daily;
 function anticipate({actor,alternatives,roots,at,before}){
  const rows=employmentObligations.upcoming({actor,at,before,through:at+48n});
  const windows=rows.map(({agreement,start,due})=>({agreement,start,due})),fulfills={};
  for(const x of alternatives){
   const ready=readinessFor(alternatives,x,at);
   if(ready&&windows.some(w=>w.agreement===ready.contract&&w.due===ready.workAt))fulfills[roots[x.owner]+"-ready-work"]=ready.contract;
   const v=x.context,journey=v.kind==="destination"?v.journey:null;
   const work=v.kind==="employment"?{agreement:v.contract,due:v.workAt}:journey?.destination.kind==="workplace"?journey.activity?.workDuty:null;
   if(!work||!windows.some(w=>w.agreement===work.agreement&&w.due===work.due))continue;
   const contract=ledger.serviceContract(work.agreement);
   if(contract.worker!==actor||contract.region!==(journey?journey.destination.region:v.workplace)||
      journey&&journey.destination.site!=="workplace."+contract.policy)throw Error("Invalid anticipated work commitment");
   fulfills[roots[x.owner]+(journey?"-activity":"")]=work.agreement;
  }
  const calendar={version:1,at,windows,fulfills};
  return daily.routeAwareObligations?routeSlackCalendar(calendar,{alternatives,roots,home:homes.get(actor).home,
   workplace:agreement=>ledger.serviceContract(agreement).region,
   blockedRegion:id=>Number.isSafeInteger(id)&&id<before?world.events(id-1,1)[0]?.region:null}):calendar;
 }
 let laborMarket=null;
 const competition=installActivityCompetition(scheduler,{commitments,motivation:daily?daily.motivation(motivation):motivation,...(daily?{actorMotivations:daily.actorMotivations(motivation,l)}:{}),instrumental:{horizonTicks:48,discountTicks:24,maxDepth:daily?.remoteEarningsUse?7:daily?.cargoDestinations&&daily?.purchaseDestinations?6:daily?.workReturnForecast?4:3,maxNodes:128},individualResources:daily?["cash","time","effort"]:["cash","time"],effortLedger:daily?ledger:null,...(daily?.obligationAnticipation?{anticipation:{configuration:{version:1,kind:daily.routeAwareObligations?"employment-route-calendar":"employment-calendar",lookahead:48n},project:anticipate}}:{}),...(daily?.workEarningsUse?{planVerification:{configuration:{version:1,kind:daily.workReadiness?(daily.paymentCollection?"work-readiness-collection":"work-readiness"):daily.remoteEarningsUse?"local-and-remote-earnings-use":"local-earnings-use"},verify:verifyEarningsPlan}}:{}),plan});
 const consumption=new HouseholdConsumption({world,households,trackNeeds:daily?.persistentFoodPressure??false,bindings:l.residences.map(h=>({id:h.id,household:{home:h.home,index:h.index},delivery:{region:h.home,stock:h.pantry},requirements,firstAt:day}))});
 installHouseholdConsumption(scheduler,consumption,{seed,execution:consumptionExecution});
 const onReturn=daily?(actor,id)=>agency.arrivals.recognize(actor,id):null;
 const openingContracts=contracts.filter(c=>c.replaces===undefined);
 const replacementLead=e=>BigInt(Math.max(...l.homes.map(h=>commuteRoute(l,h,e).length-1)))+e.shift+1n;
 function jobFor(c){const h=homes.get(c.actor),e=employers.get(c.employer),route=commuteRoute(l,h,e),firstAt=c.replaces===undefined?h.startAt+BigInt(route.length-1)+e.shift:ledger.serviceContract(c.id).openedAt+replacementLead(e);return {id:String(c.actor)+"-"+e.id+(c.replaces===undefined?"":":"+c.id),contract:c.id,firstAt,workEvery:day,competitive:true,...(daily?.localWork?{localWork:true}:{}),commute:{route,edgeTicks:1n,shiftTicks:e.shift},inputs:[stock(raw(e),2n,e.region)],outputs:[stock(supplier(e),2n,e.region)],requires:[cond(e.region,"work-"+e.id)],payDelay:1n,retryEvery:day,maxPayAttempts:4}}
 const employmentJobs=openingContracts.map(jobFor);
 const collectionProvider=daily?.paymentCollection?installCompensationCollection(scheduler,{competition,commitments,ledger,jobs:employmentJobs,seed,continuation:collectionForecast}):null;
 const employmentProvider=installEmployment(scheduler,{ledger,commitments,competition,onReturn,...(daily?.workEarningsUse?{earningsForecast:localEarningsForecast}:{}),dynamicJobs:daily?.laborMarket??false,...(daily?.employmentExplanations?{onInterrupted:(actor,event)=>agency.employmentRelationship.onInterrupted(actor,event)}:{}),...(collectionProvider?{onCredited:collectionProvider.credited,beforeCredited:collectionProvider.prepare,onPaymentAttempt:collectionProvider.paymentAttempt}:{}),immediateInterruptions:daily?.immediateInterruptions??false,strandedReturns:daily?.strandedReturns??false,jobs:employmentJobs,payment:({contract,obligation})=>{const amount=min(obligation.remaining,ledger.account(acct(contract.debtor)).balance);if(amount<=0n)return {version:1,debtorAssent:false,reason:"insufficient-liquidity"};return {id:obligation.id,reduction:amount,debtorAssent:true,offer:offer(contract.debtor,contract.worker,amount,"town earned compensation")}}},{seed});
 const readinessProvider=daily?.workReadiness?installWorkReadiness(scheduler,{competition,commitments,ledger,forecast:readinessForecast,jobForContract:id=>{const c=contracts.find(x=>x.id===id);return c&&jobFor(c);}}):null;
 const employmentObligations=daily?.employmentDuties?installEmploymentObligations(scheduler,{ledger,jobs:employmentJobs,seed}):null;
 const employmentAttendance=daily?.employmentAttendance?installEmploymentAttendance(scheduler,{ledger,obligations:employmentObligations,jobs:employmentJobs,seed}):null;
 if(!l.financial)installCompetingProcurement(scheduler,{ledger,policies:l.merchants.map(m=>({id:m.id,buyer:m.actor,account:acct(m.actor),target:BigInt(l.controls.households)*2n,maxQuantity:BigInt(l.controls.households)*2n,firstAt:10n,every:day,suppliers:suppliersFor(l,m).map(e=>({procurement:m.id+"-"+e.id,seller:e.actor}))})),offer:({policy,supplier,state,quantity})=>({procurement:supplier.procurement,quantity,buyerAssent:true,offer:offer(policy.buyer,supplier.seller,quantity*state.quote.perLot,"town wholesale")}),score:({state,quantity})=>Number(quantity)/Number(state.quote.perLot)},{seed});
 const capital=new Map();
 if(l.financial){
  installRecurringExpenses(scheduler,{ledger,agreements:expenses.map(x=>({agreement:x.agreement,retryEvery:day,payDelay:1n,maxPayAttempts:8,dueAware:true,...(x.kind!=="producer"?{recognitionOnly:true}:{})})),payment:({agreement,obligation})=>{const reduction=min(obligation.remaining,ledger.account(acct(agreement.debtor)).balance);return reduction>0n?{id:obligation.id,reduction,debtorAssent:true,offer:offer(agreement.debtor,agreement.creditor,reduction,"town fixed expense settlement")}:null}},{seed});
  const encounters=contracts.flatMap(c=>{
   const h=homes.get(c.actor),e=employers.get(c.employer),agreements=expenses.filter(x=>x.kind==="household"&&x.debtor===c.actor&&ledger.recurringAgreement(x.agreement).creditor===e.actor).map(x=>x.agreement);
   const firstAt=h.startAt+BigInt(commuteRoute(l,h,e).length-1)+e.shift+1n;
   return agreements.length?[{id:String(c.actor)+"-"+e.id,actor:c.actor,creditor:e.actor,owner:"employment:"+c.actor+"-"+e.id,agreements,firstAt,every:day,until:l.duration}]:[];
  });
  installEncounterRepayment(scheduler,{ledger,commitments,encounters,offer,reserve:({actor})=>{const h=homes.get(actor),food=world.resource(h.home,h.pantry).amount;return maxFood(h.size,food)*l.merchants.reduce((p,m)=>min(p,m.price),l.merchants[0].price)}},{seed});
  for(const m of l.merchants){const suppliers=[...suppliersFor(l,m).map(e=>({procurement:m.id+"-"+e.id,seller:e.actor})),...(l.freight&&m.id==="grocer"?[{procurement:freightId,seller:l.employers[1].actor}]:[])];capital.set(m.id,installTownCapital(scheduler,{ledger,merchant:m,agreements:expenses.filter(x=>x.debtor===m.actor).map(x=>x.agreement),suppliers,target:BigInt(l.controls.households)*2n,offer},{seed}))}
 }
 const provisioningJourneys=l.residences.flatMap(h=>destinations(l,h).map(m=>({id:String(h.actor)+"-"+m.id,binding:binding(h,m),requirements,policy,tenderAccount:acct(h.actor),firstAt:h.startAt,idleTicks:20n,stepTicks:1n,maxQuantity:2n,...(daily?.localPurchase?{localPurchase:true}:{}),...(daily?.provisioningContinuation?{purchaseContinuation:true}:{}),...(daily?.localDelivery?{localDelivery:true}:{}),departureEvery:day,departureOffsets:h.operator?[0n]:[0n,10n,16n],...(daily?.flexibleShopping?{departureWindowTicks:daily.shoppingWindowTicks}:{})})));
 installProvisioningJourneys(scheduler,{households,ledger,commitments,competition,onReturn,strandedReturns:daily?.cargoReturns??false,...(daily?.cargoDestinations?{pickupRoute:({actor,region})=>agency.previewKnownRoute({actor,kind:"storage",site:"storage."+region})}:{}),observeArrival:({world,buyer,merchant})=>experience.observe(buyer,merchant,{expectedRevision:world.revision}),journeys:provisioningJourneys,offers:({journey,maximum})=>{const m=merchants.get(journey.binding.merchant);return Array.from({length:Number(maximum)},(_,i)=>{const quantity=BigInt(i+1);return {id:String(quantity),request:{merchant:m.id,quantity,buyerAssent:true,offer:offer(journey.binding.buyer,m.actor,quantity*m.price,"town household supplies")}}})}},{seed});
 if(l.freight)installSupplierFreight(scheduler,{ledger,commitments,routes:[{id:"packer-east",carrier:l.employers[1].actor,buyer:l.merchants[0].actor,account:acct(l.merchants[0].actor),procurement:freightId,firstAt:11n,every:day,stepTicks:1n,capacity:BigInt(l.controls.households),reserve:0n,stops:[{region:west,stock:supplier(l.employers[1]),requires:[]},{region:crossing,stock:freightStock,requires:[crossCondition()]},{region:east,stock:remoteStock,requires:[crossCondition()]}]}],dispatch:({maximum})=>maximum,offer:({route,state,maximum})=>{
  if(l.financial)return capital.get("grocer").freightOffer(route.procurement);
  const target=BigInt(l.controls.households)*2n,quantity=state.stock.amount<target?min(maximum,target-state.stock.amount):0n;
  return quantity>0n?{procurement:route.procurement,quantity,buyerAssent:true,offer:offer(route.buyer,route.carrier,quantity*state.quote.perLot,"local settlement of transported wholesale stock")}:null;
 }},{seed});
 // A remote purchase forecast uses the same household binding, quote and
 // encounter calendar as the eventual local checkout. No remote shelf or
 // seller presence read and no automatic execution on arrival.
 const purchaseBindings=new Map(provisioningJourneys.map(c=>[c.id,c]));
 function localEarningsForecast({actor,workplace,contract,workAt,rate,payDelay}){
  const h=homes.get(actor);if(!h||h.home===workplace)return null;
  const paidAt=workAt+payDelay,cash=ledger.account(acct(actor)).balance;
  const storageRoute=agency.previewKnownRoute({actor,kind:"storage",site:"storage."+h.home,origin:workplace});
  if(!storageRoute)return null;
  const choices=[];
  for(const {eventId,values:v} of agency.siteKnowledge.planningSources(actor)){
   if(v.kind!=="merchant"||v.region!==workplace)continue;
   const merchant=v.site.slice("merchant.".length),c=purchaseBindings.get(String(actor)+"-"+merchant);if(!c)continue;
   const route=ledger.purchaseRoute(merchant,actor,c.tenderAccount),price=route.quote.perLot;
   if(!route.portableAsset)continue;
   const q=planHouseholdPurchase({world,households,ledger},{binding:c.binding,requirements:c.requirements,expectedRevision:world.revision});
   if(!q.complete||!q.shortfall)continue;
   const quantity=earningsUseQuantity({shortfall:q.shortfall,maximum:c.maxQuantity,carryLimit:route.carryLimit,cash,rate,price});
   if(!quantity)continue;
   const encounter=nextProvisioningEncounter(c,paidAt),finish=encounter+3n*c.stepTicks+storageRoute.travelTicks;
   if(finish>=l.duration||finish-world.time>48n)continue;
   choices.push({version:1,merchant,merchantEvent:eventId,price,quantity,paidAt,encounter,stepTicks:c.stepTicks,storageRoute,successBps:experience.expectation(actor,merchant).probabilityBps,
    causes:[...new Set([contract,eventId,...storageRoute.causes])].sort((a,b)=>a-b)});
  }
  return choices.sort((a,b)=>a.quantity!==b.quantity?a.quantity>b.quantity?-1:1:a.quantity*a.price!==b.quantity*b.price?a.quantity*a.price<b.quantity*b.price?-1:1:a.encounter!==b.encounter?a.encounter<b.encounter?-1:1:a.merchant<b.merchant?-1:a.merchant>b.merchant?1:0)[0]??null;
 }
 function readinessForecast({actor,contract,workAt,arrival,region,shiftStart,rate,payDelay}){
  const paidAt=workAt+payDelay,h=homes.get(actor),shiftEffort=effortProfiles.get(actor)?.scheduled?.shift;
  if(!h||!shiftEffort||paidAt>=l.duration||paidAt-world.time>48n)return null;
  const u=localEarningsForecast({actor,workplace:region,contract,workAt,rate,payDelay}),r=agency.previewKnownRoute({actor,kind:"home",site:"residence."+h.home,origin:region});
  const homeRoute=r&&paidAt+r.travelTicks<l.duration&&paidAt+r.travelTicks-world.time<=48n?r:null;
  return {version:1,actor,contract,region,arrival,workAt,shiftStart,paidAt,rate,shiftEffort,...(u?{earningsUse:u}:{}),...(homeRoute?{homeRoute}:{}),causes:[...new Set([arrival,contract,...(u?.causes??[]),...(homeRoute?.causes??[])])].sort((a,b)=>a-b)};
 }
 function collectionForecast({actor,region,paymentAt}){
  if(!daily?.strandedReturns)return null;
  const h=homes.get(actor);if(!h||!h.home||h.home===region)return null;
  const household=households.household(h.home,h.index);
  if(!household.members.some(m=>m.ordinal===actor&&m.age==="adult"))return null;
  const route=agency.previewKnownRoute({actor,kind:"home",site:"residence."+h.home,origin:region});
  if(!route||paymentAt+route.travelTicks-world.time>48n)return null;
  return {homeRoute:route};
 }
 function verifyEarningsPlan(d){
  const alternatives=d.offers.map(o=>o.input).filter(x=>x?.context&&x.owner);
  for(const o of d.offers){
   const x=o.input,ready=x?.context&&readinessFor(alternatives,x,d.at);
   if(!ready){
    const root=d.input.graph.roots[o.id];
    if(x?.context?.kind==="workReadiness"||root&&d.input.graph.actions.some(a=>a.id.startsWith(root+"-ready-")))return false;
    continue;
   }
   if(!daily.workReadiness)return false;
   const c=contracts.find(x=>x.id===ready.contract),job=c&&jobFor(c),contract=job&&ledger.serviceContract(job.contract),profile=effortProfiles.get(d.actor)?.scheduled,u=ready.earningsUse,b=u&&purchaseBindings.get(String(d.actor)+"-"+u.merchant);
   if(!profile||!job)return false;
   verifyReadinessGraph(world,{d,offer:o,ready,job,contract,home:homes.get(d.actor).home,...profile,duration:l.duration,binding:b,quote:b&&ledger.purchaseRoute(u.merchant,d.actor,b.tenderAccount),nextEncounter:nextProvisioningEncounter});
  }
  for(const o of d.offers){
   const c=o.input?.context,j=c?.journey,a=j?.activity;
   if(c?.kind==="compensationCollection"){
    if(!daily.paymentCollection)return false;
    const profile=effortProfiles.get(d.actor)?.scheduled;
    const homeRow=homes.get(d.actor),household=homeRow&&households.household(homeRow.home,homeRow.index),resident=!!household?.members.some(m=>m.ordinal===d.actor&&m.age==="adult");
    if(c.collection?.homeRoute&&(!profile||!resident))return false;
    verifyCollectionGraph(world,{d,offer:o,collection:c.collection,ledger,jobForContract:id=>{const row=contracts.find(x=>x.id===id);return row&&jobFor(row);},home:resident?homeRow.home:null,leg:profile?.leg??null});
    continue;
   }
   const root=d.input.graph.roots[o.id];
   if(root&&d.input.graph.actions.some(x=>x.id===root+"-collect-pay"))return false;
   if(a?.earningsUse){
    if(!daily.remoteEarningsUse)return false;
    const u=a.earningsUse,b=purchaseBindings.get(String(d.actor)+"-"+u.merchant),contractRow=contracts.find(x=>x.id===a.workAgreement),job=contractRow&&jobFor(contractRow),profile=effortProfiles.get(d.actor)?.scheduled;
    if(!b||!job||!profile)return false;
    verifyRemoteEarningsUse(world,{d,offer:o,job,contract:ledger.serviceContract(a.workAgreement),binding:b,quote:ledger.purchaseRoute(u.merchant,d.actor,b.tenderAccount),home:homes.get(d.actor).home,...profile,duration:l.duration,nextEncounter:nextProvisioningEncounter});
   }
   if(j&&!a?.earningsUse&&d.input.graph.actions.some(x=>x.id.startsWith(d.input.graph.roots[o.id]+"-earnings-")))return false;
   if(!c?.earningsUse){
    if(c?.kind==="employment"&&c.localWork){
     const g=d.input.graph,pay=g.roots[o.id]+"-pay";
     if(g.actions.some(a=>a.requires.includes(pay)))return false;
    }
    continue;
   }
   if(c.kind!=="employment"||!c.localWork)return false;
   const u=c.earningsUse,b=purchaseBindings.get(String(d.actor)+"-"+u.merchant),contractRow=contracts.find(j=>j.id===c.contract),job=contractRow&&jobFor(contractRow),
    profile=effortProfiles.get(d.actor)?.scheduled;
   if(!b||!job||!profile)return false;
   verifyEarningsUse(world,{d,offer:o,job,contract:ledger.serviceContract(c.contract),binding:b,quote:ledger.purchaseRoute(u.merchant,d.actor,b.tenderAccount),home:homes.get(d.actor).home,...profile,duration:l.duration,nextEncounter:nextProvisioningEncounter});
  }
  return true;
 }
 function purchaseForecast({actor,destination,travelTicks}){
  if(!daily?.purchaseDestinations||destination.kind!=="merchant"||typeof travelTicks!=="bigint"||travelTicks<=0n)return null;
  const merchant=destination.site.slice("merchant.".length),c=purchaseBindings.get(String(actor)+"-"+merchant);
  if(!c?.localPurchase||destination.site!=="merchant."+merchant)return null;
  const b=c.binding,route=ledger.purchaseRoute(merchant,actor,c.tenderAccount);
  if(route.stops[0].region!==destination.region)return null;
  const hh=households.household(b.household.home,b.household.index);
  if(!hh.members.some(m=>m.ordinal===actor&&m.age==="adult"))return null;
  const q=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,expectedRevision:world.revision});
  if(!q.complete||!q.shortfall)return null;
  const quantity=min(min(q.shortfall,c.maxQuantity),min(route.carryLimit,ledger.account(c.tenderAccount).balance/route.quote.perLot));
  if(quantity<=0n)return null;
  const arrival=world.time+travelTicks,encounter=nextProvisioningEncounter(c,arrival),duration=encounter-arrival+c.stepTicks,cost=quantity*route.quote.perLot;
  if(travelTicks+duration>48n||encounter>=l.duration)return null;
  const activity={duration,minimum:{cash:cost},delta:{cash:-cost,cargo:quantity},successBps:experience.expectation(actor,merchant).probabilityBps};
  if(!daily.cargoDestinations)return activity;
  const home=route.stops.at(-1).region,storageRoute=agency.previewKnownRoute({actor,kind:"storage",site:"storage."+home,origin:destination.region});
  if(!storageRoute||travelTicks+duration+storageRoute.travelTicks+2n*c.stepTicks>48n||encounter+storageRoute.travelTicks+3n*c.stepTicks>=l.duration)return activity;
  // The future collection is not yet owned. Conditional pickup consumes only
  // the projected checkout stock. Return and deposit are separate suffixes.
  return {...activity,storageRoute,followups:storageContinuation({quantity,stepTicks:c.stepTicks,route:storageRoute})};
 }
 // Forecast a reachable contracted shift from the very same job schedule
 // used for local admission. The forecast neither starts work nor reads
 // remote production conditions, employer presence, funds or raw stock.
 const workBindings=new Map(employmentJobs.map(c=>[c.id,c])),effortProfiles=new Map((ledger.configuration.effort??[]).map(p=>[p.actor,p]));
 function workForecast({actor,destination,travelTicks}){
  if(!daily?.workDestinations||destination.kind!=="workplace"||typeof travelTicks!=="bigint"||travelTicks<=0n)return null;
  const employer=destination.site.slice("workplace.".length),c=workBindings.get(String(actor)+"-"+employer);
  if(destination.site!=="workplace."+employer)return null;
  const contract=c?.localWork?ledger.serviceContract(c.contract):null,effort=effortProfiles.get(actor)?.scheduled?.shift;
  if(!contract||contract.termination||world.time>=contract.until){
   if(!daily.jobSearchDestinations||destination.source.kind!=="firsthand"||!laborMarket||world.time+travelTicks+1n>=l.duration)return null;
   const search=laborMarket.searchContext(actor,employer);
   if(!search)return null;
   // Conditional value of a local inquiry, not a remote vacancy, expected
   // wage, production reservation, or guarantee of employer presence.
   return {duration:1n,minimum:{},delta:{jobSearchProgress:1n},successBps:6500,jobSearch:search};
  }
  if(contract.worker!==actor||contract.region!==destination.region||contract.accrual!=="automatic"||typeof effort!=="bigint"||effort<=0n)return null;
  const arrival=world.time+travelTicks,first=c.firstAt-c.commute.shiftTicks;
  // Strictly later: arrival does not reserve a same-tick shift boundary.
  const shiftStart=arrival<first?first:first+((arrival-first)/c.workEvery+1n)*c.workEvery;
  const workAt=shiftStart+c.commute.shiftTicks,paidAt=workAt+c.payDelay,duration=paidAt-arrival;
  if(workAt>=(contract.termination?.at??contract.until)||paidAt>=l.duration||travelTicks+duration>48n)return null;
  const activity={duration,minimum:{effort},delta:{effort:-effort,cash:contract.rate},successBps:8000,...(daily.obligationAnticipation?{workDuty:{agreement:contract.id,due:workAt}}:{})};
  const earningsUse=daily.remoteEarningsUse?localEarningsForecast({actor,workplace:destination.region,contract:contract.id,workAt,rate:contract.rate,payDelay:c.payDelay}):null;
  const funded=earningsUse?{...activity,workAgreement:contract.id,earningsUse}:activity;
  if(!daily.workReturnForecast)return funded;
  const home=homes.get(actor)?.home,homeRoute=home&&agency.previewKnownRoute({actor,kind:"home",site:"residence."+home,origin:destination.region});
  if(!homeRoute||travelTicks+duration+homeRoute.travelTicks>48n||paidAt+homeRoute.travelTicks>=l.duration)return funded;
  // A conditional return is not a scheduled commute, a reservation or a
  // guaranteed wage. It relies on retained directed observations.
  return {...funded,homeRoute,workAgreement:contract.id,followups:[
   {duration:homeRoute.travelTicks,minimum:{effort:homeRoute.travelEffort},delta:{effort:-homeRoute.travelEffort,atHome:1n},successBps:homeRoute.successBps}
  ]};
 }
 // Bound storage access is valued only by an actual held lot and a future
 // separately selected local deposit. Remote pantry or access state is not read.
 function cargoForecast({actor,destination,travelTicks}){
  const h=homes.get(actor);
  if(!daily?.cargoDestinations||!h||destination.kind!=="storage"||destination.source.kind!=="firsthand"||destination.region!==h.home||destination.site!=="storage."+h.home||typeof travelTicks!=="bigint"||travelTicks<=0n||travelTicks+1n>48n||world.time+travelTicks+1n>=l.duration)return null;
  const hh=households.household(h.home,h.index);if(!hh.members.some(m=>m.ordinal===actor&&m.age==="adult"))return null;
  const candidates=destinations(l,h).flatMap(m=>{
   const c=purchaseBindings.get(String(actor)+"-"+m.id);if(!c)return [];
   const route=ledger.purchaseRoute(m.id,actor,c.tenderAccount),end=route.stops.at(-1);
   if(!route.portableAsset||end.region!==destination.region||end.stock!==h.pantry)return [];
   const p=ledger.custodyState({kind:"purchase",id:route.portableAsset});
   const quantity=sum(p.lots.filter(x=>x.holder.kind==="person"&&x.holder.id===actor),x=>x.amount),cargo={merchant:m.id,asset:p.asset.id,quantity,sourceEvent:p.lastEvent};
   return portableCargoWitness(world,actor,cargo)?[{cargo,duration:c.stepTicks}]:[];
  }).sort((a,b)=>a.cargo.quantity>b.cargo.quantity?-1:a.cargo.quantity<b.cargo.quantity?1:a.cargo.merchant<b.cargo.merchant?-1:a.cargo.merchant>b.cargo.merchant?1:0);
  const best=candidates[0];if(!best)return null;
  const q=best.cargo.quantity;
  return {duration:best.duration,minimum:{heldCargo:q},delta:{heldCargo:-q,food:q},successBps:10000,cargo:best.cargo};
 }
 const agency=agencyModel?.install({scheduler,ledger,competition,commitments,households,layout:l,route:h=>routeCondition(l,h),seed,...(daily?.purchaseDestinations?{purchaseForecast}:{}),...(daily?.workDestinations?{workForecast}:{}),...(readinessProvider?{onWorkplaceArrival:readinessProvider.arrive}:{}),...(daily?.jobSearchDestinations?{onJobSearchArrival:({actor,search,arrival})=>laborMarket.arrivalInquiry({actor,search,arrival,expectedRevision:world.revision})}:{}),...(daily?.cargoDestinations?{cargoForecast}:{}),...(daily?.employmentExplanations?{employment:{ledger,obligations:employmentObligations,attendance:employmentAttendance,jobs:employmentJobs}}:{})});
 if(daily?.laborMarket){
  function registerReplacement(c,live){
   const job=jobFor(c);
   employmentProvider.register(job,{live});employmentObligations.register(job,{live});employmentAttendance.register(job,{live});agency.employmentRelationship.register(job,{live});agency.employmentStaffing.register(job,{live});collectionProvider?.register(job,{live});
   workBindings.set(String(c.actor)+"-"+c.employer,job);
  }
  // The journal is authoritative. Saved contract rows are checked against
  // the derived replacement agreements before restoring any pending work.
  laborMarket=installLaborMarket(scheduler,{ledger,commitments,openingContracts,workers:l.homes.map(h=>h.actor),employers:l.employers.map(e=>({id:e.id,actor:e.actor,region:e.region,rate:e.rate,lead:replacementLead(e)})),duration:l.duration,seed,onHire:c=>{contracts.push(c);registerReplacement(c,true)}});
  const derived=laborMarket.replacements();
  const saved=contracts.filter(c=>c.replaces!==undefined);
  if(JSON.stringify(derived,(_,v)=>typeof v==="bigint"?String(v):v)!==JSON.stringify(saved,(_,v)=>typeof v==="bigint"?String(v):v))throw Error("Replacement employment checkpoint does not match journal");
  for(const c of derived)registerReplacement(c,false);
 }else if(contracts.some(c=>c.replaces!==undefined))throw Error("Replacement employment requires labor market");
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 const citizenHistory=new CitizenHistory({world,ledger,households,branch,contextPolicy:{id:"synthetic-town-context-v1",source:"authored illustrative name and age pools; not empirical calibration",seed:"town-context-v1",adult:[18,85],minor:[0,17],givenNames:["Alex","Jordan","Morgan","Casey","Jamie","Taylor","Robin","Sam","Avery","Riley","Cameron","Drew"],familyNames:["Rivera","Lee","Martin","Patel","Brown","Garcia","Wilson","Chen","Reed","Santos","Clark","Nguyen"]}});
 return {...(laborMarket?{laborMarket}:{}),...(agency?{agency}:{}),...(employmentObligations?{employmentObligations}:{}),...(employmentAttendance?{employmentAttendance}:{}),...(agency?.employmentRelationship?{employmentRelationship:agency.employmentRelationship}:{}),...(agency?.employmentStaffing?{employmentStaffing:agency.employmentStaffing}:{}),world,ledger,scheduler,households,commitments,competition,experience,consumption,citizenHistory,layout:l,contracts,expenses,checkpoint:()=>({version:1,...(branch==="town"?{}:{branch}),...(consumptionExecution==="legacy"?{}:{consumptionExecution}),controls:l.controls,contracts:structuredClone(contracts),...(l.financial?{expenses:structuredClone(expenses)}:{}),world:world.checkpoint(),scheduler:scheduler.checkpoint()})};
}
function townSummary(p){
 const {world:w,ledger:l,layout:x,contracts}=p,events=w.events(),sales=events.filter(e=>e.interactionId==="economy.merchant-checkout.v1"&&e.evidence.outcome==="settled"),wholesale=events.filter(e=>e.interactionId==="economy.procurement.v1"&&e.evidence.outcome==="settled"),meals=events.filter(e=>e.interactionId==="household.consumption.v1");
 const households=x.residences.map(h=>({id:h.id,actor:h.actor,size:h.size,...(x.connected?{home:h.home,index:h.index,area:h.area,operator:!!h.operator}:{}),balance:l.account(acct(h.actor)).balance,pantry:w.resource(h.home,h.pantry).amount,consumed:sum(meals.filter(e=>e.evidence.binding.id===h.id),e=>e.resources[0].debit),jobs:contracts.filter(c=>c.actor===h.actor).map(c=>({employer:c.employer,shifts:l.serviceContract(c.id).credited}))}));
 const employers=x.employers.map(e=>({id:e.id,balance:l.account(acct(e.actor)).balance,raw:w.resource(e.region,raw(e)).amount,stock:w.resource(e.region,supplier(e)).amount,earned:sum(contracts.filter(c=>c.employer===e.id),c=>BigInt(l.serviceContract(c.id).credited)*e.rate)}));
 const merchants=x.merchants.map(m=>({id:m.id,balance:l.account(acct(m.actor)).balance,stock:w.resource(m.region,shelf(m)).amount,sold:sum(sales.filter(e=>e.evidence.request.merchant===m.id),e=>e.evidence.request.quantity)}));
 const consumed=sum(households,h=>h.consumed),produced=x.rawOpening-sum(employers,e=>e.raw),cargo=sum(x.residences,h=>sum(destinations(x,h),m=>(()=>{const v=l.deliveryState(m.id,h.actor);return sum(v.stocks.slice(0,-1),s=>s.amount)+(v.portable?.quantity??0n)})())),earned=sum(employers,e=>e.earned),allOutstanding=sum(l.stats().obligations.units,u=>u.payable),expenseRows=(p.expenses??[]).map(x=>{const a=l.recurringAgreement(x.agreement);return {...x,recognized:BigInt(a.recognized)*a.amount,outstanding:sum(Array.from({length:a.recognized},(_,i)=>l.obligation("recurring:"+a.id+":"+(i+1))),o=>o.remaining)}}),expenseOutstanding=sum(expenseRows,x=>x.outstanding),expenseRecognized=sum(expenseRows,x=>x.recognized),outstanding=allOutstanding-expenseOutstanding,paid=earned-outstanding;
 const freightCargo=x.freight?w.resource(crossing,freightStock).amount+w.resource(east,remoteStock).amount:0n;
 const cash=sum([...x.homes,...x.employers,...x.merchants],e=>l.account(acct(e.actor)).balance),goods=sum(households,h=>h.pantry)+sum(employers,e=>e.stock)+sum(merchants,m=>m.stock)+cargo+freightCargo+consumed;
 const repayments=events.filter(e=>e.interactionId==="economy.repayment.v1"&&e.evidence.outcome==="settled"),actualPaid=sum(repayments.filter(e=>!e.evidence.request.id.startsWith("recurring:")),e=>e.evidence.change.applied),expensePaid=sum(repayments.filter(e=>e.evidence.request.id.startsWith("recurring:")),e=>e.evidence.change.applied);
 const checks={cash:cash===x.totalCash&&l.account("boundary").balance===-cash,goods:goods===x.goodsOpening+produced,production:produced===2n*sum(contracts,c=>BigInt(l.serviceContract(c.id).credited)),wages:paid===actualPaid&&earned===paid+outstanding,...(x.financial?{obligations:expenseRecognized===expensePaid+expenseOutstanding&&allOutstanding===outstanding+expenseOutstanding&&outstanding>=0n}:{}),population:w.total===x.population,households:households.every(h=>BigInt(p.households.household(h.home??h.id,h.index??0n).members.length)===h.size)};
 if(Object.values(checks).some(v=>!v))throw Error("Town conservation failure: "+Object.keys(checks).filter(k=>!checks[k]).join(","));
 return {time:w.time,population:x.population,events:w.eventCount,households,employers,merchants,produced,consumed,earned,paid,outstanding,...(x.financial?{finance:{recognized:expenseRecognized,paid:expensePaid,outstanding:expenseOutstanding,allOutstanding,agreements:expenseRows}}:{}),wholesale:sum(wholesale,e=>e.evidence.request.quantity),...(x.freight?{freight:{cargo:freightCargo,movements:events.filter(e=>e.movementId===supplierFreightMechanism).length,sold:sum(wholesale.filter(e=>e.evidence.request.procurement===freightId),e=>e.evidence.request.quantity)}}:{}),checks};
}
function runTown({controls={},disruption=false,corridorDisruption=false}={}){const p=createTown({controls}),days=[];for(let d=1;d<=p.layout.controls.days;d++){if(disruption&&(d===2||d===4))p.world.setCondition({region:p.layout.employers[0].region,id:"work-grower",value:d===4,reason:d===2?"Authored local workplace interruption":"Workplace restored"});if(corridorDisruption&&p.layout.connected&&(d===2||d===4))p.world.setCondition({region:crossing,id:"open",value:d===4,reason:"Authored corridor availability change"});p.scheduler.advance(BigInt(d)*day);days.push(townSummary(p))}return {days,final:days.at(-1)}}
export {townLayout,createTown,townSummary,runTown};
