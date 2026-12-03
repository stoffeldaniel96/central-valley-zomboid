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
import {ExperienceLedger} from "./experience-ledger.mjs";
import {installRecurringExpenses} from "./recurring-expenses.mjs";
import {recurringBudget} from "./financial-position.mjs";
import {liquidityBudget,effectiveDue} from "./temporal-liquidity.mjs";
import {installCapitalAllocation} from "./capital-allocation.mjs";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {previewExtensionChoice,executeExtensionChoice} from "./extension-opportunities.mjs";
import {previewCreditChoice,executeCreditChoice} from "./credit-opportunities.mjs";
import {installCreditProcurement} from "./credit-procurement.mjs";
import {evaluateBilateral,evaluateAgreementParty} from "./financial-agreements.mjs";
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
function configuration(financial=false,recovery=false,temporal=false){
 return {version:1,source:"synthetic 28-day circular economy",accounts:[account("worker",worker,4n),account("retailer",retailer,financial?2n:0n),account("producer",producer,financial?5n:2n),account("boundary",null,financial?-11n:-cashOpening)],settlement:{
  version:1,units:[{unit:money,form:"physical",denomination:"USD",issuer:"reference.us"}],terminals:[],credentials:[],acceptance:[worker,retailer,producer].map(actor=>({actor,minimum:5000})),
  era:{version:1,calendar:{startDate:"2000-04-01",minutesPerTick:60},source:"synthetic cash-only calendar fixture",methods:[{id:"cash",form:"physical",units:[money],introduced:"1900-01-01",deployment:"portable",senderAccess:"open",recipientAccess:"open",workflow:"immediate"}],deployments:[],enrollments:[]},
  custody:{version:1,sites:[],initial:[]},deferred:{version:1,rules:[],...(financial?{recurring:true}:{}),...(temporal?{extensions:{maxExtraTicks:3n*day,maxAmendments:2}}:{}),services:[{id:"production",kind:"resource-flow",mechanism:"reference.daily-production",unit:money,rate:financial?5n:2n,maxTicks:28n*day,accrual:"automatic"}]},
  merchants:[{id:"retail",region,stock:"shelf",unit,owner:{kind:"individual",id:String(retailer)},prices:[{unit:money,perLot:financial?2n:1n}],collection:[{buyer:worker,stock:"collection",delivery:{carryLimit:2n,stops:[{region:road,stock:"cargo",requires:[condition(road,"passable")]},{region:home,stock:"pantry",requires:[condition(road,"passable")]}]}}]}],
  procurement:[{id:"wholesale",merchant:"retail",supplier:{stock:"supplier",owner:{kind:"individual",id:String(producer)}},prices:[{unit:money,perLot:1n}],requires:[condition(region,"supplier-open")],...(recovery?{credit:{unit:money,limit:4n,maxDelay:day}}:{})}]
 }};
}
// Reference-only shared local inventory report: exact fixture observations
// at decision time are assumed known, not universal remote omniscience.
// Forecasts deliberately describe one next work/stock/payment/purchase cycle.
function referenceInstrumentalPlan(world,ledger,alternatives){
 const initial={cash:ledger.account("worker").balance,goods:ledger.deliveryState("retail",worker).stocks.reduce((n,s)=>n+s.amount,0n),raw:world.resource(region,"raw").amount,shelf:world.resource(region,"shelf").amount,supplier:world.resource(region,"supplier").amount,retailCash:ledger.account("retailer").balance,producerCash:ledger.account("producer").balance,owed:0n};
 const actions=[],roots={};
 const add=(id,ticks,minimum,delta,requires=[])=>actions.push({id,ticks,minimum,delta,requires});
 const work=alternatives.find(x=>x.context.kind==="employment"),shop=alternatives.find(x=>x.context.kind==="provisioning");
 if(work){roots[work.owner]="work";add("work",Number(work.duration),{raw:2n},{raw:-2n,supplier:2n,owed:2n});add("pay",1,{owed:2n,producerCash:2n},{owed:-2n,producerCash:-2n,cash:2n},["work"])}
 if(shop){roots[shop.owner]="shop";add("shop",Number(shop.duration),{cash:2n,shelf:2n},{cash:-2n,shelf:-2n,goods:2n,retailCash:2n})}
 if(world.condition(region,"supplier-open").value)add("restock",8,{supplier:2n,retailCash:2n},{supplier:-2n,shelf:2n,retailCash:-2n,producerCash:2n});
 if(work)add("future-shop",8,{cash:2n,shelf:2n},{cash:-2n,shelf:-2n,goods:2n,retailCash:2n},["work"]);
 if(shop&&!work){/* no unoffered work departure is manufactured */}
 return {initial,metrics:{income:{quantity:"cash",unit:"ratio",scale:6n},goods:{quantity:"goods",unit:"ratio",scale:2n}},actions,roots};
}
// No current remote stock or other person's bank balance is read here.
// Unobserved quantities are explicitly synthetic one-cycle planning priors.
// The direct local observation changes only the probability of shopping.
function referenceExperiencedPlan(ledger,experience,alternatives){
 const initial={cash:ledger.account("worker").balance,goods:ledger.deliveryState("retail",worker).stocks.reduce((n,s)=>n+s.amount,0n),raw:2n,shelf:2n,supplier:0n,retailCash:2n,producerCash:2n,owed:0n};
 const chance=experience.expectation(worker,"retail-two-lots").probabilityBps,actions=[],roots={};
 const add=(id,ticks,minimum,delta,requires=[],successBps=10000)=>actions.push({id,ticks,minimum,delta,requires,successBps});
 const work=alternatives.find(x=>x.context.kind==="employment"),shop=alternatives.find(x=>x.context.kind==="provisioning");
 if(shop){roots[shop.owner]="shop";add("shop",Number(shop.duration),{cash:2n,shelf:2n},{cash:-2n,shelf:-2n,goods:2n,retailCash:2n},[],chance)}
 if(work){
  roots[work.owner]="work";add("work",Number(work.duration),{raw:2n},{raw:-2n,supplier:2n,owed:2n});
  add("pay",1,{owed:2n,producerCash:2n},{owed:-2n,producerCash:-2n,cash:2n},["work"]);
  add("restock",8,{supplier:2n,retailCash:2n},{supplier:-2n,shelf:2n,retailCash:-2n,producerCash:2n},["work"],9000);
  add("future-shop",8,{cash:2n,shelf:2n},{cash:-2n,shelf:-2n,goods:2n,retailCash:2n},["work","restock"],9000);
 }
 return {initial,metrics:{income:{quantity:"cash",unit:"ratio",scale:6n},goods:{quantity:"goods",unit:"ratio",scale:2n}},actions,roots};
}
// Authored 48-hour decision horizon. Time is a common resource, not a
// new clock or reservation; execution still uses actual route commitments.
function referenceIndividualPlan(ledger,experience,alternatives){
 const graph=referenceExperiencedPlan(ledger,experience,alternatives);
 graph.initial.time=48n;
 graph.actions=graph.actions.map(a=>({...a,minimum:{...a.minimum,time:BigInt(a.ticks)},delta:{...a.delta,time:-BigInt(a.ticks)}}));
 return graph;
}
// Financial individual mode: use the household's own cash, cargo, known
// claims, offered wage and quoted price. Remote stock and employer funds
// are not observed. Future settlement/availability are uncertain.
function referenceFinancialIndividualPlan({ledger,experience,alternatives,position}){
 const route=ledger.purchaseRoute("retail",worker,"worker"),delivery=ledger.deliveryState("retail",worker);
 const goods=delivery.stocks.at(-1).amount,cargo=delivery.stocks.slice(0,-1).reduce((n,s)=>n+s.amount,0n);
 const price=route.quote.perLot,target=2n,min=(a,b)=>a<b?a:b,shortfall=goods<target?target-goods:0n;
 const initial={cash:position.balance,goods,cargo,time:48n},actions=[],roots={};
 const chance=experience.expectation(worker,"retail-two-lots").probabilityBps;
 const add=(id,ticks,minimum,delta,requires=[],successBps=10000)=>actions.push({id,ticks,minimum:{...minimum,time:BigInt(ticks)},delta:{...delta,time:-BigInt(ticks)},requires,successBps});
 const work=alternatives.find(x=>x.context.kind==="employment"),shop=alternatives.find(x=>x.context.kind==="provisioning");
 function shopping(id,ticks,balance,requires){
  if(cargo>0n){
   const quantity=min(cargo,route.carryLimit);
   add(id,ticks,{cargo:quantity},{cargo:-quantity,goods:quantity},requires,10000);return;
  }
  // A reserve is a motivation target, not a second cash balance or a
  // hard prohibition on spending. Forecast the largest affordable lot
  // bundle; the actual checkout independently ranks quantities.
  const quantity=min(min(shortfall||1n,route.carryLimit),balance/price)||1n,cost=quantity*price;
  add(id,ticks,{cash:cost},{cash:-cost,goods:quantity},requires,chance);
 }
 if(shop){roots[shop.owner]="shop";shopping("shop",Number(shop.duration),position.balance,[])}
 if(work){
  roots[work.owner]="work";add("work",Number(work.duration),{},{});
  add("pay",1,{},{cash:work.context.rate},["work"],8000);
  // A possible later grocery trip, not another present departure.
  if(shortfall>0n||cargo>0n)shopping("future-shop",Number(BigInt(2*(route.stops.length-1)+1)),position.balance+work.context.rate,["pay"]);
 }
 const cashGoal=position.reserve+target*price;
 return {initial,metrics:{income:{quantity:"cash",unit:"ratio",scale:cashGoal},goods:{quantity:"goods",unit:"ratio",scale:target}},actions,roots};
}
// Synthetic independently scoped forecasts: retailer knows its own shelf
// and offered terms; supplier knows own cash, stock and existing exposure.
// Future demand and repayment likelihood are authored estimates, not facts.
function referenceCreditAssessment({ledger,world,quantity,credit,state}){
 const subject={template:"human",state:"susceptible",tags:[]};
 const policy=(id,metric,weight)=>({version:1,id,forces:[{id:"benefit",metric,unit:"ratio",channel:"benefit",lower:1,scale:1},{id:"risk",metric:"risk",unit:"ratio",channel:"risk",upper:0,scale:1}],activation:[{force:"benefit",above:0}],tradeoff:{channelWeights:{benefit:2,risk:weight},maxPressure:{risk:1}}});
 const ratio=(n,d)=>Number(n>=d?d:n)/Number(d);
 const values=(name,value,risk)=>({[name]:{unit:"ratio",value},risk:{unit:"ratio",value:risk}});
 const amount=quantity*state.quote.perLot;
 const debtor={actor:retailer,subject,motivation:policy("reference-inventory","inventory",0.25),current:values("inventory",ratio(state.stock.amount,2n),ratio(credit.outstanding,credit.limit)),after:values("inventory",ratio(state.stock.amount+quantity,2n),ratio(credit.outstanding+amount,credit.limit))};
 const cash=ledger.account("producer").balance,benefit=ratio(amount,2n)*0.8,risk=ratio(credit.outstanding+amount,credit.limit),currentRisk=ratio(credit.outstanding,credit.limit);
 const creditor={actor:producer,subject,motivation:policy("reference-future-receipts","receipts",cash<5n?4:0.5),current:values("receipts",0,currentRisk),after:values("receipts",benefit,risk)};
 return evaluateBilateral({debtor,creditor});
}
// Explicit synthetic retailer forecast: only own cash, stock, known
// obligations and a current offered supplier quote. Future retail demand
// is a conditional authored hypothesis, never a read of customer funds.
// Authored creditor estimate: delaying an illiquid claim may raise expected
// collection, but forgoing an early receipt costs the creditor liquidity.
// The creditor does not inspect the debtor's balance or stock.
function referenceExtensionPreference(ledger,terms){
 const cash=ledger.account("producer").balance,ratio=(n,d)=>Number(n>d?d:n)/Number(d);
 const pressure=1-ratio(cash,5n),delay=ratio(terms.dueAt-terms.priorDueAt,3n*day);
 const values=(receipt,waiting)=>({receipt:{unit:"ratio",value:receipt},waiting:{unit:"ratio",value:waiting}});
 return {actor:producer,subject:{template:"human",state:"susceptible",tags:[]},
 motivation:{version:1,id:"reference-extension-creditor",forces:[{id:"receipt",metric:"receipt",unit:"ratio",channel:"receipt",lower:1,scale:1},{id:"waiting",metric:"waiting",unit:"ratio",channel:"waiting",upper:0,scale:1}],activation:[{force:"receipt",above:0}],tradeoff:{channelWeights:{receipt:1,waiting:0.25+pressure*2}}},
 current:values(0.25,0),after:values(0.75,delay)};
}
// Creditor-only policy for a proposed inventory credit. No debtor
// balance or private future demand is consulted.
function referenceCapitalCreditPreference(ledger,terms,credit){
 const cash=ledger.account("producer").balance,ratio=(n,d)=>Number(n>d?d:n)/Number(d);
 const before=ratio(credit.outstanding,credit.limit),after=ratio(credit.outstanding+terms.principal,credit.limit);
 const values=(receipt,risk)=>({receipt:{unit:"ratio",value:receipt},risk:{unit:"ratio",value:risk}});
 return {actor:producer,subject:{template:"human",state:"susceptible",tags:[]},motivation:{version:1,id:"reference-capital-creditor",forces:[{id:"receipt",metric:"receipt",unit:"ratio",channel:"receipt",lower:1,scale:1},{id:"risk",metric:"risk",unit:"ratio",channel:"risk",upper:0,scale:1}],activation:[{force:"receipt",above:0}],tradeoff:{channelWeights:{receipt:2,risk:cash<5n?4:0.5}}},current:values(0,before),after:values(ratio(terms.principal,2n)*0.8,after)};
}
// Reference-only provider helpers. Shared quantities and metrics are
// supplied by the actor's decision boundary; each provider owns its offer.
function referenceFragment(){
 const roots={},actions=[],choices=[];
 const add=(id,spend,minimum,delta,request,kind)=>{
  roots[id]=id;choices.push({id,spend,request,kind});actions.push({id,ticks:1,requires:[],minimum:{cash:spend,...minimum},delta:{cash:-spend,...delta}});
 };
 return {roots,actions,choices,add};
}
const capitalMin=(a,b)=>a<b?a:b;
function createReferenceCapitalRegistry(ledger){
 const registry=createOpportunityRegistry(),min=capitalMin;
 registry.register({id:"repayment",discover:({context})=>{
  const {liabilities,position}=context,balance=position.balance,{roots,actions,choices,add}=referenceFragment();
 // Detailed bounded encounter: at most eight currently payable claims.
 for(const [i,o] of liabilities.slice(0,8).entries()){
  const reduction=min(balance,o.remaining);
  if(reduction>0n)add("repay-"+i,reduction,{due:reduction},{due:-reduction},{id:o.id,reduction,debtorAssent:true,offer:offer(retailer,producer,"retailer","producer",reduction,"capital allocation repayment")},"repay");
 }

  return {roots,actions,choices};
 },execute:({choice,expectedRevision})=>ledger.repay(choice.request,{expectedRevision})});
 registry.register({id:"extension",discover:({world,context})=>{
  const {liabilities,position,negotiation}=context,{roots,actions,choices}=referenceFragment();
  for(const [i,o] of liabilities.slice(0,8).entries()){
  // Offer only when the exact liability cannot be fully covered by the
  // currently available near-term budget. The two amendment cap and
  // original-date limit are the explicit reference contract policy.
  const dueAt=position.through+day;
  if(negotiation&&position.shortfall>0n&&dueAt<=o.origin.dueAt+3n*day&&(o.amendments??0)<2){
   const extension=previewExtensionChoice({world,ledger,position,id:"extend-"+i,proposal:{id:o.id,debtor:retailer,creditor:producer,dueAt},creditorPreference:t=>referenceExtensionPreference(ledger,t)});
   if(extension){roots[extension.choice.id]=extension.action.id;choices.push(extension.choice);actions.push(extension.action)}
  }
  }
  return {roots,actions,choices};
 },execute:({world,choice,expectedRevision})=>{
  const preference=evaluateAgreementParty(referenceExtensionPreference(ledger,choice.terms));
  return executeExtensionChoice({world,ledger,choice,expectedRevision,debtorAssent:true,creditorAssent:preference.eligible});
 }});
 registry.register({id:"procurement",discover:({world,context})=>{
  const {state,position}=context,balance=position.balance,{roots,actions,choices,add}=referenceFragment();
 const quantity=min(state.stock.amount<2n?2n-state.stock.amount:0n,min(state.supplier.amount,balance/state.quote.perLot));
 if(quantity>0n&&state.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)){
  const amount=quantity*state.quote.perLot,request={procurement:"wholesale",quantity,buyerAssent:true,offer:offer(retailer,producer,"retailer","producer",amount,"capital allocation replenishment")};
  if(ledger.previewProcurement(request,{expectedRevision:world.revision}).outcome==="settled"){
   add("restock",amount,{}, {stock:quantity},request,"procure");
   actions.push({id:"future-sale",ticks:12,requires:["restock"],minimum:{stock:quantity},delta:{stock:-quantity,cash:quantity*2n},successBps:7500});
   const reduction=min(position.recognizedThrough,quantity*2n);
   if(reduction>0n)actions.push({id:"future-debt-reduction",ticks:4,requires:["future-sale"],minimum:{cash:reduction,due:reduction},delta:{cash:-reduction,due:-reduction},successBps:10000});
  }
 }

  return {roots,actions,choices};
 },execute:({choice,expectedRevision})=>ledger.procure(choice.request,{expectedRevision})});
 registry.register({id:"credit",discover:({world,context})=>{
  const {state,credit,position,unified}=context,{roots,actions,choices}=referenceFragment();
 if(unified&&state.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)){
  const quantity=min(state.stock.amount<2n?2n-state.stock.amount:0n,min(state.supplier.amount,credit.available/state.quote.perLot));
  if(quantity>0n&&credit.records.length<4096){
   const proposal={procurement:"wholesale",quantity,buyer:retailer,seller:producer,unit:credit.unit,delay:day};
   const candidate=previewCreditChoice({world,ledger,position,proposal,id:"credit-restock",creditorPreference:(terms,exposure)=>referenceCapitalCreditPreference(ledger,terms,exposure)});
   if(candidate){
    const {choice,action}=candidate;roots[choice.id]=action.id;choices.push(choice);actions.push(action);
    actions.push({id:"credit-future-sale",ticks:12,requires:[action.id],minimum:{stock:quantity},delta:{stock:-quantity,cash:quantity*2n},successBps:7500});
    // The quoted principal is in the one-day planning horizon.
    // This is hypothetical future repayment, not a present settlement.
    actions.push({id:"credit-future-payment",ticks:11,requires:["credit-future-sale"],minimum:{cash:choice.terms.principal,due:choice.terms.principal},delta:{cash:-choice.terms.principal,due:-choice.terms.principal}});
   }
  }
 }

  return {roots,actions,choices};
 },execute:({world,choice,expectedRevision})=>{
  const preference=evaluateAgreementParty(referenceCapitalCreditPreference(ledger,choice.terms,ledger.creditPosition(choice.proposal.procurement)));
  return executeCreditChoice({world,ledger,choice,expectedRevision,buyerAssent:true,creditorAssent:preference.eligible});
 }});
 return registry;
}
function referenceCapitalPreview({world,ledger,registry,expenses,position,negotiation=false,unified=false}){
 const state=ledger.procurementState("wholesale","retailer"),credit=ledger.creditPosition("wholesale"),balance=position.balance;
 const initial={cash:balance,stock:state.stock.amount,due:position.recognizedThrough,...(negotiation?{deferred:position.deferredOutstanding}: {})};
 const seller=world.locate(producer),buyer=world.locate(retailer),local=x=>x.template==="human"&&["susceptible","resistant","incubating"].includes(x.state)&&x.region===region;
 if(!local(seller)||!local(buyer))return null;
 const agreement=ledger.recurringAgreement(expenses[1]),liabilities=[...Array.from({length:agreement.recognized},(_,i)=>ledger.obligation("recurring:"+agreement.id+":"+(i+1))),...credit.records].filter(o=>o.status==="outstanding"&&o.remaining>0n&&effectiveDue(o)<=(unified?world.time:position.through)).sort((a,b)=>effectiveDue(a)<effectiveDue(b)?-1:effectiveDue(a)>effectiveDue(b)?1:a.id<b.id?-1:a.id>b.id?1:0);
 const debtScale=unified&&position.recognizedOutstanding+credit.limit>4n?position.recognizedOutstanding+credit.limit:4n;
 const motivation={version:1,id:"reference-capital",forces:[{id:"liquidity",metric:"cash",unit:"ratio",channel:"liquidity",lower:1,scale:1},{id:"inventory",metric:"stock",unit:"ratio",channel:"inventory",lower:1,scale:1},{id:"debt",metric:"due",unit:"ratio",channel:"debt",upper:0,scale:1},...(negotiation?[{id:"deferred",metric:"deferred",unit:"ratio",channel:"deferred",upper:0,scale:1}]:[])],activation:[{force:"liquidity",above:0},{force:"inventory",above:0},{force:"debt",above:0}],tradeoff:{channelWeights:{liquidity:1,inventory:1,debt:2*Number(debtScale)/4,...(negotiation?{deferred:0.75*Number(debtScale)/4}:{})}}};
 const metrics={cash:{quantity:"cash",unit:"ratio",scale:4n},stock:{quantity:"stock",unit:"ratio",scale:2n},due:{quantity:"due",unit:"ratio",scale:debtScale,cap:false},...(negotiation?{deferred:{quantity:"deferred",unit:"ratio",scale:debtScale,cap:false}}:{})};
 const composed=registry.compose({world,actor:retailer,initial,metrics,context:{state,credit,position,liabilities,negotiation,unified}});
 return {position,motivation,limits:{horizonTicks:24,discountTicks:24,maxDepth:3,maxNodes:64},...composed};
}
function createReferenceEconomy({checkpoint=null,independent=false,competitive=null,financial=false,recovery=false,adaptive=false,temporal=false,allocation=false,negotiation=false,unified=false}={}){
 if(checkpoint){independent=checkpoint.independent??false;competitive=checkpoint.competitive??null;financial=checkpoint.financial??false;recovery=checkpoint.recovery??false;adaptive=checkpoint.adaptive??false;temporal=checkpoint.temporal??false;allocation=checkpoint.allocation??false;negotiation=checkpoint.negotiation??false;unified=checkpoint.unified??false;}
 if(typeof unified!=="boolean"||unified&&!negotiation)throw Error("Unified finance requires negotiation mode");
 if(typeof negotiation!=="boolean"||negotiation&&!allocation)throw Error("Negotiation requires capital allocation");
 if(typeof allocation!=="boolean"||allocation&&!temporal)throw Error("Capital allocation requires temporal financing");
 if(typeof temporal!=="boolean"||temporal&&!recovery)throw Error("Temporal financing requires recovery mode");
 if(typeof adaptive!=="boolean"||adaptive&&!recovery)throw Error("Adaptive financing requires recovery mode");
 if(typeof recovery!=="boolean"||recovery&&!financial)throw Error("Recovery requires financial reference");
 if(typeof financial!=="boolean"||financial&&competitive!==null&&competitive!=="individual")throw Error("Financial reference supports independent or individual scheduled activities");if(financial)independent=true;
 if(competitive!==null){if(!["income","goods","instrumental","experienced","individual"].includes(competitive))throw Error("Unknown reference competition");independent=true;}
 const config=configuration(financial,recovery,temporal),world=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"reference-circular-economy",count:4n,initialState:"susceptible"});
 let contract,expenses=[];
 if(!checkpoint){
  world.partition("world",[{id:region,count:4n},{id:road,count:0n},{id:home,count:0n}]);
  world.defineGroup({id:"local.reference.home.home",members:[{start:worker,end:worker+1n},{start:minor,end:minor+1n}]});
  world.defineGroup({id:"geography.adults",members:[{start:0n,end:3n}]});world.defineGroup({id:"geography.minors",members:[{start:3n,end:4n}]});
  for(const [r,id,amount] of [[region,"raw",rawOpening],[region,"supplier",0n],[region,"shelf",retailOpening],[region,"collection",0n],[road,"cargo",0n],[home,"pantry",0n]])world.defineResource(line(r,id,amount));
  for(const [r,id] of [[region,"work-open"],[region,"supplier-open"],[road,"passable"]])world.defineCondition(condition(r,id));
  const ledger=new EconomicLedger(world,config);
  contract=ledger.agreeService({policy:"production",debtor:producer,worker,duration:28n*day,debtorAssent:true,workerAssent:true},{expectedRevision:world.revision}).eventId;
  if(financial){for(const [debtor,amount,firstDelay,purpose] of [[worker,1n,6n,"reference household fixed expense"],[retailer,2n,17n,"reference retail fixed expense"]])expenses.push(ledger.agreeRecurring({debtor,creditor:producer,unit:money,amount,firstDelay,every:day,installments:28,purpose,debtorAssent:true,creditorAssent:true},{expectedRevision:world.revision}).eventId);}
  world.transferRanges({expectedRevision:world.revision,from:region,to:home,template:"human",state:"susceptible",ranges:[{start:worker,end:worker+1n},{start:minor,end:minor+1n}],reason:"Initial reference household placement"});
 }else {contract=checkpoint.contract;expenses=checkpoint.expenses??[];}
 const ledger=new EconomicLedger(world,config),households=new HouseholdIndex(world,data),scheduler=new ActivationScheduler({world}),seed=!checkpoint;
 const commitments=independent?installActivityCommitments(scheduler):null;
 const experience=["experienced","individual"].includes(competitive)?new ExperienceLedger(world,{version:1,actors:[worker],topics:[{id:"retail-two-lots",region,stock:"shelf",unit,quantity:2n,source:"reference public shelf availability"}],samples:8,maxAgeTicks:7n*day,priorSuccess:3,priorFailure:1}):null;
 const competition=competitive===null?null:installActivityCompetition(scheduler,{commitments,...(["instrumental","experienced","individual"].includes(competitive)?{instrumental:{horizonTicks:48,discountTicks:24,maxDepth:5,maxNodes:256},plan:({alternatives})=>competitive==="individual"?financial?referenceFinancialIndividualPlan({ledger,experience,alternatives,position:budget(worker,"worker",expenses[0],world.time+day,1n)}):referenceIndividualPlan(ledger,experience,alternatives):experience?referenceExperiencedPlan(ledger,experience,alternatives):referenceInstrumentalPlan(world,ledger,alternatives),...(competitive==="individual"?{individualResources:["cash","time"]}:{})}:{}),motivation:{version:1,id:"reference-time-choice",forces:[{id:"income",metric:"income",unit:"ratio",channel:"income",lower:1,scale:1},{id:"goods",metric:"goods",unit:"ratio",channel:"goods",lower:1,scale:1}],activation:[{force:"income",above:0},{force:"goods",above:0}],tradeoff:{channelWeights:{income:competitive==="income"?2:1,goods:competitive==="income"?1:2}}},measure:({opportunity})=>{
  const measurement=(income,goods)=>({income:{unit:"ratio",value:income,evidence:"reference projected tender reserve"},goods:{unit:"ratio",value:goods,evidence:"reference projected household stock reserve"}});
  const ratio=(n,d)=>d>0n?Number((n>=d?d:n)*1000000n/d)/1000000:0;
  const cash=ledger.account("worker").balance,goods=ledger.deliveryState("retail",worker).stocks.reduce((n,s)=>n+s.amount,0n),current=measurement(ratio(cash,6n),ratio(goods,2n));
  const after=opportunity.context.kind==="employment"?measurement(ratio(cash+opportunity.context.rate,6n),ratio(goods,2n)):measurement(ratio(cash>2n?cash-2n:0n,6n),ratio(goods+2n,2n));
  return {current,after};
 }});
 const consumption=new HouseholdConsumption({world,households,bindings:[{id:"household-food",household:binding.household,delivery:binding.delivery,requirements,firstAt:day}]});
 installHouseholdConsumption(scheduler,consumption,{seed});
 installEmployment(scheduler,{ledger,commitments,competition,jobs:[{id:"work",contract,firstAt:independent?6n:3n,...(competitive?{competitive:true}:{}),workEvery:day,...(independent?{commute:{route:[{region:home,requires:[]},{region:road,requires:[condition(road,"passable")]},{region,requires:[condition(road,"passable")]}],edgeTicks:1n,shiftTicks:3n}}:{}),inputs:[line(region,"raw",2n)],outputs:[line(region,"supplier",2n)],requires:[condition(region,"work-open")],payDelay:1n,retryEvery:day,maxPayAttempts:2}],payment:({obligation})=>({id:obligation.id,reduction:obligation.remaining,debtorAssent:true,offer:offer(producer,worker,"producer","worker",obligation.remaining,"pay earned compensation")})},{seed});
 if(financial)installRecurringExpenses(scheduler,{ledger,agreements:expenses.map((agreement,i)=>({agreement,retryEvery:day,payDelay:1n,maxPayAttempts:2,...(temporal?{dueAware:true}:{}),...(unified&&i===1?{recognitionOnly:true}:{})})),payment:({agreement,obligation})=>({id:obligation.id,reduction:obligation.remaining,debtorAssent:true,offer:offer(agreement.debtor,producer,agreement.debtor===worker?"worker":"retailer","producer",obligation.remaining,"pay reference fixed installment")})},{seed});
 const budget=(actor,account,agreement,through,buffer=0n)=>temporal?liquidityBudget({world,ledger},{actor,account,agreements:[agreement],creditObligations:actor===retailer?ledger.creditPosition("wholesale").records.map(o=>o.id):[],through,buffer,expectedRevision:world.revision}):recurringBudget({world,ledger},{actor,account,agreements:[agreement],through,buffer,expectedRevision:world.revision});
 const capitalRegistry=allocation?createReferenceCapitalRegistry(ledger):null;
 if(allocation){
  // Multiple authored encounters, not multiple simultaneous transactions.
  // Recompute the position at each boundary and choose at most one action.
  for(const firstAt of unified?[17n,18n,19n]:[17n])installCapitalAllocation(scheduler,{actor:retailer,firstAt,every:day,preview:()=>referenceCapitalPreview({world,ledger,registry:capitalRegistry,expenses,position:budget(retailer,"retailer",expenses[1],world.time+day),negotiation,unified})},{seed,...(unified?{rule:"finance.capital-allocation."+firstAt}: {})});
 }
 else installProcurement(scheduler,{ledger,policies:[{id:"restock",procurement:"wholesale",buyer:retailer,seller:producer,account:"retailer",target:2n,maxQuantity:2n,firstAt:independent?17n:4n,every:day}],offer:({quantity})=>financial&&budget(retailer,"retailer",expenses[1],world.time).free<quantity?null:({procurement:"wholesale",quantity,buyerAssent:true,offer:offer(retailer,producer,"retailer","producer",quantity,"wholesale replenishment")})},{seed});
 if(recovery&&!unified)installCreditProcurement(scheduler,{ledger,policies:[{id:"credit-restock",procurement:"wholesale",buyer:retailer,seller:producer,account:"retailer",target:2n,maxQuantity:2n,firstAt:17n,every:day,delay:day,payDelay:day-1n,retryEvery:day,maxPayAttempts:14,...(temporal?{dueAware:true}:{})}],offer:({quantity,credit,state})=>{
  const assessment=adaptive?referenceCreditAssessment({ledger,world,quantity,credit,state}):null;
  if(assessment&&!assessment.debtor.eligible)return null;
  return {procurement:"wholesale",quantity,buyer:retailer,seller:producer,unit:money,delay:day,buyerAssent:true,creditorAssent:assessment?assessment.creditor.eligible:true};
 },payment:({obligation})=>{const balance=ledger.account("retailer").balance,reduction=balance<obligation.remaining?balance:obligation.remaining;return reduction>0n?{id:obligation.id,reduction,debtorAssent:true,offer:offer(retailer,producer,"retailer","producer",reduction,"repay wholesale credit")}:null}},{seed});
 installProvisioningJourneys(scheduler,{ledger,households,commitments,competition,reserveFor:financial?()=>budget(worker,"worker",expenses[0],world.time+day,1n).reserve:null,observeArrival:experience?({world,buyer})=>experience.observe(buyer,"retail-two-lots",{expectedRevision:world.revision}):null,journeys:[{id:"shop",binding,requirements,policy,tenderAccount:"worker",firstAt:competitive?1n:independent?11n:1n,idleTicks:20n,stepTicks:1n,maxQuantity:2n,...(financial&&competitive==="individual"?{departureEvery:day,departureOffsets:[0n,10n,16n]}:{})}],offers:({maximum})=>Array.from({length:Number(maximum)},(_,i)=>{const quantity=BigInt(i+1);return {id:String(quantity),request:{merchant:"retail",quantity,buyerAssent:true,offer:offer(worker,retailer,"worker","retailer",quantity*(financial?2n:1n),"household supplies")}}})},{seed});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {world,ledger,households,scheduler,consumption,contract,commitments,competition,experience,financial,recovery,adaptive,temporal,allocation,negotiation,unified,expenses,checkpoint:()=>({world:world.checkpoint(),scheduler:scheduler.checkpoint(),contract,independent,competitive,financial,recovery,adaptive,...(temporal?{temporal:true}:{}),...(allocation?{allocation:true}:{}),...(negotiation?{negotiation:true}:{}),...(unified?{unified:true}:{}),expenses:structuredClone(expenses)})};
}
function referenceSummary(pilot){
 const {world:w,ledger:l,consumption,contract,financial,recovery,expenses}=pilot,events=w.events(),sum=(xs,fn)=>xs.reduce((n,e)=>n+fn(e),0n);
 const production=events.filter(e=>e.flowId==="reference.daily-production"),sales=events.filter(e=>e.interactionId==="economy.merchant-checkout.v1"&&e.evidence.outcome==="settled"),wholesale=events.filter(e=>e.interactionId==="economy.procurement.v1"&&e.evidence.outcome==="settled"),wages=events.filter(e=>e.interactionId==="economy.repayment.v1"&&e.evidence.change.applied>0n&&(!financial||String(e.evidence.change.id).startsWith("service:"))),meals=events.filter(e=>e.interactionId==="household.consumption.v1"),shortages=events.filter(e=>e.activityId==="household.provisioning-shortfall.v1"&&e.evidence.sequence===0||e.activityId==="household.provisioning-shortfall.v1"&&e.evidence.sequence===1&&e.evidence.plan.consumed>0n);
 const stock=Object.fromEntries([[region,"raw"],[region,"supplier"],[region,"shelf"],[region,"collection"],[road,"cargo"],[home,"pantry"]].map(([r,id])=>[id,w.resource(r,id).amount]));
 const balances=Object.fromEntries(["worker","retailer","producer","boundary"].map(id=>[id,l.account(id).balance]));
 const produced=sum(production,e=>e.resources.find(r=>r.id==="supplier").credit),sold=sum(sales,e=>e.evidence.request.quantity),procured=sum(wholesale,e=>e.evidence.request.quantity),paid=sum(wages,e=>e.evidence.change.applied),consumed=sum(meals,e=>e.resources[0].debit),unfulfilled=sum(shortages,e=>e.evidence.plan.shortfall);
 const earned=BigInt(l.serviceContract(contract).credited)*(financial?5n:2n),allOutstanding=l.stats().obligations.units.reduce((n,u)=>n+u.payable,0n);
 const expenseRows=financial?expenses.map(id=>{const c=l.recurringAgreement(id),x=l.recurringExposure(id,w.time);return {id,debtor:c.debtor,accrued:x.accrued,paid:x.accrued-x.outstanding,outstanding:x.outstanding,unrecognizedDue:x.unrecognizedDue}}):[];
 const credit=recovery?l.creditPosition("wholesale"):null,creditGoods=sum(events.filter(e=>e.interactionId==="economy.credit-procurement.v1"&&e.evidence.outcome==="issued"),e=>e.evidence.request.quantity),creditIssued=credit?sum(credit.records,o=>o.amount):0n,creditPaid=creditIssued-(credit?.outstanding??0n);
 const outstanding=allOutstanding-sum(expenseRows,x=>x.outstanding)-(credit?.outstanding??0n),cash=financial?11n:cashOpening;
 const checks={money:balances.worker+balances.retailer+balances.producer===cash&&balances.boundary===-cash,raw:stock.raw+produced===rawOpening,goods:stock.supplier+stock.shelf+stock.collection+stock.cargo+stock.pantry+consumed===retailOpening+produced,wages:earned===paid+outstanding,population:w.total===4n};
 if(financial){const household=expenseRows[0],business=expenseRows[1];checks.expenses=expenseRows.every(x=>x.accrued===x.paid+x.outstanding);checks.cashFlow=balances.worker===4n+paid-sold*2n-household.paid&&balances.retailer===2n+sold*2n-procured-business.paid-creditPaid&&balances.producer===5n+procured+household.paid+business.paid+creditPaid-paid;}
 if(Object.values(checks).some(x=>!x))throw Error("Reference economy conservation failure");
 return {time:w.time,events:w.eventCount,stock,balances,produced,sold,procured,earned,paid,outstanding,consumed,unfulfilled,checks,...(recovery?{tradeCredit:{goods:creditGoods,issued:creditIssued,paid:creditPaid,outstanding:credit.outstanding,limit:credit.limit}}:{}),...(financial?{expenses:expenseRows,allOutstanding,householdBudget:recurringBudget({world:w,ledger:l},{actor:worker,account:"worker",agreements:[expenses[0]],through:w.time+day,buffer:1n,expectedRevision:w.revision}),retailBudget:recurringBudget({world:w,ledger:l},{actor:retailer,account:"retailer",agreements:[expenses[1]],through:w.time+day,expectedRevision:w.revision})}:{}),consumption:consumption.verify()};
}
function runReferenceEconomy({disruption=false,independent=false,competitive=null,financial=false,recovery=false,adaptive=false,temporal=false,allocation=false,negotiation=false,unified=false}={}){
 const pilot=createReferenceEconomy({independent,competitive,financial,recovery,adaptive,temporal,allocation,negotiation,unified}),weeks=[];
 for(let d=1;d<=28;d++){
  if(disruption&&(d===8||d===11))pilot.world.setCondition({region,id:"work-open",value:d===11,reason:d===8?"Reference workplace interruption":"Reference workplace reopens"});
  pilot.scheduler.advance(BigInt(d)*day);
  if(d%7===0)weeks.push(referenceSummary(pilot));
 }
 return {weeks,final:weeks.at(-1)};
}
export {createReferenceEconomy,referenceSummary,runReferenceEconomy};
