import {withCommitmentReadiness,bindCommitmentReadiness,dischargeReadiness,assessCommitmentConsumption} from "./commitment-readiness.mjs";
import {ArrangementState} from "./arrangement-state.mjs";
import {installSupplyAdvanceAgency} from "./supply-advance-agency.mjs";
import {assessSupplyAdvance,assessSupplyReturn} from "./supply-advance-valuation.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {readPersistentRiskContext} from "./persistent-risk-context.mjs";
import {createProductionMemory} from "./production-memory.mjs";
import {normalizeProductionAdvertisements,nextAdvertisedCycle,observeProductionAdvertisement} from "./production-knowledge.mjs";
import {estimateStagedSupply,projectStagedExtraction} from "./staged-extraction.mjs";
import {projectContactTimedExchange} from "./contact-timed-exchange.mjs";
import {projectExtractionChain} from "./extraction-chain.mjs";
import {estimateRecordedContact} from "./contact-forecast.mjs";
import {IntentionState} from "./intention-state.mjs";
import {installDirectedContactSearch} from "./directed-contact.mjs";
import {createMarketSearchExperience,installMarketContactAgency} from "./market-contact-agency.mjs";
import {projectMarketContactChoice} from "./market-contact-choice.mjs";
import {observedExchangeProbability} from "./contingent-experience.mjs";
import {projectOrdinaryPurchase} from "./ordinary-purchase.mjs";
import {augmentContingentSupply} from "./supply-opportunity.mjs";
import {estimateObservedActivity} from "./contingent-experience.mjs";
import {installEffortRecovery} from "./effort-activation.mjs";
import {installResourceRenewal} from "./resource-renewal.mjs";
import {ResourceNetwork} from "./network.mjs";
import {assessProduction,projectKnownProductionUse,productionUse,recoveryUse,assessRest} from "./production-valuation.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installPhysicalProduction} from "./production-activation.mjs";
// A deliberately small closed stock market: finite opening assets, recurrent
// individual demand and real physical consumption. No price target or currency decay.
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {EconomicExperience} from "./economic-experience.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {installNegotiation} from "./negotiation.mjs";
import {buildProspectiveContext,buildTemporalProspectiveContext} from "./exchange-search.mjs";
const U=1000000n,units=["note","beans","water"],goods=["beans","water"],ids=[0n,1n,2n,3n],cmp=(a,b)=>a<b?-1:a>b?1:0;
const account=(unit,actor)=>unit+"."+actor;
const model={version:1,id:"market-needs",minimumGain:0.1,motivation:{version:1,id:"market-demand",forces:goods.map(unit=>({id:unit,metric:unit,unit:"lot",channel:"need",lower:2,scale:2})),activation:goods.map(force=>({force,above:0})),tradeoff:{channelWeights:{need:1}}}};
const initial={note:[6n,6n,0n,0n],beans:[3n,0n,0n,8n],water:[0n,3n,8n,0n]};
const effortModel={...model,id:"market-effort-needs",minimumGain:0,temporal:{version:2},motivation:{...model.motivation,id:"market-effort-demand",forces:[...model.motivation.forces,{id:"effort",metric:"effort",unit:"effort",channel:"effort",lower:3,scale:3}],activation:[...model.motivation.activation,{force:"effort",above:0}],tradeoff:{channelWeights:{need:1,effort:0.25}}}};
function openingConfig(temporal=false,productive=false,productionChoice=false,productionLearning=false,upstream=false,sourcing=false,extractionChoice=false,effort=false,effortChoice=false){
 const valuation={...(productionChoice?{valuation:effortChoice?effortModel:{...model,temporal:{version:2}}}:{}),...(productionLearning?{experience:{version:1,samples:8,maxAgeTicks:24n,priorSuccess:2,priorFailure:1}}:{})};
 const opening=productive?{...initial,"bean-input":sourcing?[0n,0n,0n,0n]:upstream?[6n,6n,0n,0n]:[0n,0n,0n,12n],"water-input":sourcing?[0n,0n,0n,0n]:upstream?[6n,6n,0n,0n]:[0n,0n,12n,0n]}:initial;
 const allUnits=Object.keys(opening);
 const extraction=sourcing?["bean-input","water-input"].map((unit,i)=>({id:"extract-"+unit,actor:BigInt(i),region:"market",duration:1n,...(effort?{effort:2n}:{}),...(extractionChoice?{valuation:effortChoice?effortModel:{...model,minimumGain:0,temporal:{version:2}},exclusive:true}:{}),group:"customers",requires:[{region:"market",id:"extraction-access",value:true}],inputs:[],sources:[{region:"market",id:"accessible-"+unit,unit,amount:1n}],outputs:[{account:account(unit,BigInt(i)),boundary:unit+".boundary",quantity:1n}],...(productionLearning?{experience:valuation.experience}:{})})):[];
 const accounts=allUnits.flatMap(unit=>[...ids.map(actor=>({id:account(unit,actor),owner:{kind:"individual",id:String(actor)},unit,opening:opening[unit][Number(actor)],signers:[actor]})),{id:unit+".boundary",owner:{kind:"boundary",id:"opening-and-consumption"},unit,opening:-opening[unit].reduce((a,b)=>a+b,0n),signers:[]}]);
 return {version:1,source:"synthetic closed reference stock market",accounts,...(effort?{effort:ids.map(actor=>({actor,capacity:3n,initial:3n,restDuration:1n,restRecovery:2n,...(effortChoice?{valuation:effortModel,metric:"effort"}:{})}))}:{}),consumables:goods.map(unit=>({unit,boundary:unit+".boundary"})),...(productive?{production:[{id:"beans",actor:3n,region:"market",duration:1n,...(effort?{effort:2n}:{}),...valuation,group:"bean-suppliers",requires:[{region:"market",id:"production-access",value:true}],inputs:[{account:"bean-input.3",boundary:"bean-input.boundary",quantity:1n}],outputs:[{account:"beans.3",boundary:"beans.boundary",quantity:2n}]},{id:"water",actor:2n,region:"market",duration:1n,...(effort?{effort:2n}:{}),...valuation,group:"water-suppliers",requires:[{region:"market",id:"production-access",value:true}],inputs:[{account:"water-input.2",boundary:"water-input.boundary",quantity:1n}],outputs:[{account:"water.2",boundary:"water.boundary",quantity:2n}]},...extraction]}:{}),settlement:{version:1,units:allUnits.map(unit=>({unit,form:"physical",denomination:unit==="note"?"reference-note":unit,issuer:"reference"})),terminals:[],credentials:[],acceptance:ids.map(actor=>({actor,valuation:temporal?{...model,temporal:{version:upstream?2:1}}:model,negotiationRequired:true})),custody:{version:1,sites:[],initial:[]}}};
}
const settings={version:1,actors:ids,topics:goods.map(unit=>({id:"buy-"+unit,region:"market",kind:"reciprocal",give:"note",receive:unit,quantity:1n})),samples:8,maxAgeTicks:12n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}};
const demandActivity="reference.market-demand.v1",consumeActivity="economy.physical-consumption.v1";
function createReferenceMarket({world=null,config=null,seed=true,learning=false,generalization=null,variedQuantities=false,discoverQuotes=false,temporal=false,productive=false,productionChoice=false,productionLearning=false,upstream=false,sourcing=false,extractionChoice=false,renewable=false,renewalBudget=null,effort=false,effortChoice=false,prospectiveService=false,rotatedEncounters=false,productionKnowledge=false,contingentSupply=false,contingentPrior=false,extendedNegotiationHorizon=false,physicalPurchaseForecast=false,observedPurchaseForecast=false,purchaseContactPrior=false,extendedExtractionHorizon=false,contingentExtraction=false,rememberedProduction=false,activeContactSearch=false,contextualPreferences=false,contextualImportance=false,commitmentReadiness=false,stagedSupply=false,stagedExtraction=false,contactTimedExtraction=false,terminalServiceExtraction=false,capacitySufficient=false,trace=null}={}){
 if(typeof extendedNegotiationHorizon!=="boolean"||extendedNegotiationHorizon&&(!upstream||!temporal||!prospectiveService))throw Error("Invalid extended negotiation horizon policy");
 if(typeof physicalPurchaseForecast!=="boolean"||physicalPurchaseForecast&&(!upstream||!temporal||!prospectiveService))throw Error("Invalid physical purchase forecast policy");
 if(typeof observedPurchaseForecast!=="boolean"||typeof purchaseContactPrior!=="boolean"||observedPurchaseForecast&&!physicalPurchaseForecast||purchaseContactPrior&&!observedPurchaseForecast)throw Error("Invalid observed purchase forecast policy");
 if(typeof extendedExtractionHorizon!=="boolean"||typeof contingentExtraction!=="boolean"||extendedExtractionHorizon&&(!extractionChoice||!prospectiveService||effortChoice)||contingentExtraction&&!extendedExtractionHorizon)throw Error("Invalid extraction chain policy");
 if(typeof rememberedProduction!=="boolean"||rememberedProduction&&(!contingentExtraction||!productionKnowledge))throw Error("Invalid remembered production policy");
 if(typeof activeContactSearch!=="boolean"||activeContactSearch&&(!rememberedProduction||!observedPurchaseForecast||!purchaseContactPrior||effort))throw Error("Invalid active market contact policy");
 if(typeof contextualPreferences!=="boolean"||typeof contextualImportance!=="boolean"||(contextualPreferences||contextualImportance)&&(!upstream||!prospectiveService||effort))throw Error("Invalid contextual market preference policy");
 if(typeof stagedSupply!=="boolean"||stagedSupply&&(!rememberedProduction||!observedPurchaseForecast||!purchaseContactPrior||effort))throw Error("Invalid staged supply policy");
 if(typeof terminalServiceExtraction!=="boolean"||terminalServiceExtraction&&!contactTimedExtraction)throw Error("Invalid terminal service extraction policy");
 if(typeof contactTimedExtraction!=="boolean"||contactTimedExtraction&&!stagedExtraction)throw Error("Invalid contact-timed extraction policy");
 if(typeof stagedExtraction!=="boolean"||stagedExtraction&&!stagedSupply)throw Error("Invalid staged extraction policy");
 if(typeof commitmentReadiness!=="boolean"||commitmentReadiness&&!stagedSupply)throw Error("Invalid commitment readiness policy");
 if(typeof capacitySufficient!=="boolean"||capacitySufficient&&!upstream)throw Error("Invalid capacity control");
 const outputQuantity=capacitySufficient?4n:2n;
 const extractionHorizon=extendedExtractionHorizon?8n:4n;
 const negotiationHorizon=extendedNegotiationHorizon?6n:4n;
 if(typeof contingentSupply!=="boolean"||typeof contingentPrior!=="boolean"||contingentPrior&&!contingentSupply||contingentSupply&&(!productionKnowledge||!upstream))throw Error("Invalid reference contingent supply policy");
 if(typeof productionKnowledge!=="boolean"||productionKnowledge&&!upstream)throw Error("Invalid reference production knowledge policy");
 if(typeof rotatedEncounters!=="boolean")throw Error("Invalid reference encounter pairing policy");
 if(trace!==null&&typeof trace!=="function")throw Error("Invalid reference trace");
 if(typeof prospectiveService!=="boolean"||prospectiveService&&!upstream)throw Error("Invalid reference prospective service policy");
 if(typeof effortChoice!=="boolean"||effortChoice&&(!effort||sourcing&&!extractionChoice))throw Error("Invalid reference effort choice policy");
 if(typeof effort!=="boolean"||effort&&(!productive||!productionChoice))throw Error("Invalid reference market effort policy");
 if(typeof renewable!=="boolean"||renewable&&!sourcing||renewalBudget!==null&&(!renewable||typeof renewalBudget!=="bigint"||renewalBudget<0n))throw Error("Invalid reference market renewal policy");
 if(typeof extractionChoice!=="boolean"||extractionChoice&&!sourcing||typeof sourcing!=="boolean"||sourcing&&!upstream||typeof upstream!=="boolean"||upstream&&(!productive||!productionChoice||!temporal)||typeof productionLearning!=="boolean"||productionLearning&&!productive||typeof productionChoice!=="boolean"||productionChoice&&!productive||typeof productive!=="boolean"||typeof temporal!=="boolean"||typeof learning!=="boolean"||typeof variedQuantities!=="boolean"||typeof discoverQuotes!=="boolean"||generalization!==null&&!learning||discoverQuotes&&(!learning||!variedQuantities))throw Error("Invalid reference market learning policy");
 if(!world){
  world=new MacroWorld({id:"reference-stock-market",count:4n,initialState:"susceptible"});
  world.partition("world",[{id:"market",count:4n},{id:"isolated",count:0n}]);
  world.defineGroup({id:"customers",members:[{start:0n,end:2n}]});world.defineGroup({id:"suppliers",members:[{start:2n,end:4n}]});
  world.defineGroup({id:"water-suppliers",members:[{start:2n,end:3n}]});world.defineGroup({id:"bean-suppliers",members:[{start:3n,end:4n}]});
  world.defineCondition({region:"market",id:"speech",value:true});
  if(productive)world.defineCondition({region:"market",id:"production-access",value:true});
  if(sourcing){
   world.defineCondition({region:"market",id:"extraction-access",value:true});
   world.defineCondition({region:"market",id:"recharge-access",value:true});
   if(renewable)world.defineCondition({region:"market",id:"renewal-access",value:true});
   for(const unit of ["bean-input","water-input"]){
    world.defineResource({region:"market",id:"reserve-"+unit,unit,amount:12n});
    world.defineResource({region:"market",id:"accessible-"+unit,unit,amount:0n});
   }
  }
 }
 // Illustrative actor-local memory of service shortfalls. Each missed
 // requirement adds salience; elapsed time relaxes it independently.
 // This is not a calibrated stress model or an additional need debit.
 const preferenceProfile={version:1,id:"reference.market-shortfall-salience",template:"human",scope:[{start:0n,end:4n}],fields:goods.map(unit=>({id:unit,initial:"0",operator:{version:1,id:"reference.salience."+unit,unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"8"},feedback:[{id:"shortfall."+unit,kind:"activity",mechanism:demandActivity,rolePrefix:"actor",operation:"impulse",amountField:unit}]}))};
 // Importance and downside sensitivity are separate state fields and
 // operators. Both may respond to the same personally experienced shortfall.
 if(contextualImportance)preferenceProfile.fields.push(...goods.map(unit=>({id:"priority."+unit,initial:"0",operator:{version:1,id:"reference.priority."+unit,unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"4"},feedback:[{id:"priority-shortfall."+unit,kind:"activity",mechanism:demandActivity,rolePrefix:"actor",operation:"impulse",amountField:unit}]})));
 const preferenceState=contextualPreferences||contextualImportance?new PersistentModelState(world,preferenceProfile):null;
 const contextualRisk=contextualPreferences?{version:1,id:"reference.market-contextual-risk",inputs:goods.map(unit=>({id:unit,model:preferenceProfile.id,field:unit,sourceVersion:preferenceState.configurationKey()})),bindings:goods.map(unit=>({force:unit,terms:[{input:unit,coefficientBps:10000}]}))}:null;
 const risk={version:1,tailBps:2000,forceWeightsBps:{beans:0,water:0}};
 const importancePolicy=contextualImportance?{version:1,id:"reference.market-contextual-importance",inputs:goods.map(unit=>({id:unit,model:preferenceProfile.id,field:"priority."+unit,sourceVersion:preferenceState.configurationKey()})),bindings:goods.map(unit=>({force:unit,terms:[{input:unit,coefficientBps:10000}]}))}:null;
 const preferenceValuation=v=>({...commitmentReadiness?withCommitmentReadiness(v):v,...(contextualRisk?{risk,contextualRisk}:{}),...(importancePolicy?{contextualImportance:importancePolicy}:{})});
 if(!config){
  config=openingConfig(temporal,productive,productionChoice,productionLearning,upstream,sourcing,extractionChoice,effort,effortChoice);
  if(stagedSupply)config.settlement.arrangedExchange=true;
  if(capacitySufficient)config.production=config.production.map(r=>r.sources?r:{...r,outputs:r.outputs.map(o=>({...o,quantity:outputQuantity}))});
  if(contextualRisk||importancePolicy||commitmentReadiness){
   config.settlement.acceptance=config.settlement.acceptance.map(p=>({...p,valuation:preferenceValuation(p.valuation)}));
   config.production=config.production.map(p=>p.valuation?{...p,valuation:preferenceValuation(p.valuation)}:p);
  }
 }
 if(productive&&config.production.some(r=>!r.sources&&r.outputs.some(o=>o.quantity!==outputQuantity)))throw Error("Incompatible production capacity control");
 if(!!config.settlement.arrangedExchange!==stagedSupply)throw Error("Incompatible staged supply policy");
 for(const p of [...config.settlement.acceptance,...(config.production??[]).filter(p=>p.valuation)])if(!!p.valuation?.contextualRisk!==contextualPreferences||contextualPreferences&&(JSON.stringify(p.valuation.contextualRisk)!==JSON.stringify(contextualRisk)||JSON.stringify(p.valuation.risk)!==JSON.stringify(risk))||!!p.valuation?.contextualImportance!==contextualImportance||contextualImportance&&JSON.stringify(p.valuation.contextualImportance)!==JSON.stringify(importancePolicy))throw Error("Incompatible reference contextual preference policy");
 for(const p of [...config.settlement.acceptance,...(config.production??[]).filter(p=>p.valuation)])if(!!p.valuation?.motivation.forces.some(f=>f.id==="promise-readiness")!==commitmentReadiness)throw Error("Incompatible commitment readiness policy");
 if(!!config.effort!==effort||config.effort?.some(p=>!!p.valuation!==effortChoice))throw Error("Incompatible reference market effort policy");
 if(!!config.production!==productive||config.production?.some(r=>!!r.valuation!==(r.sources?extractionChoice:productionChoice)||!!r.exclusive!==(!!r.sources&&extractionChoice)||!!r.experience!==productionLearning)||!!config.production?.some(r=>r.sources)!==sourcing)throw Error("Incompatible reference market production policy");
 if(config.settlement.acceptance.some(p=>(p.valuation?.temporal?.version??0)!==(temporal?(upstream?2:1):0)))throw Error("Incompatible reference market temporal valuation policy");
 const w=world,ledger=new EconomicLedger(w,config),experience=new EconomicExperience(w,ledger,{...settings,...(generalization===null?{}:{generalization})}),scheduler=new ActivationScheduler({world:w});
 if(renewable!==!!w.condition("market","renewal-access"))throw Error("Incompatible reference market renewal policy");
 const productionMemory=rememberedProduction?createProductionMemory():null;
 if(productionMemory)scheduler.register({id:"reference.production-memory",execute(){throw Error("Production memory has no scheduled activations")},saveState:()=>productionMemory.checkpoint(),loadState:state=>productionMemory.restore(state,{at:w.time,before:w.eventCount+1})});
 const commitments=productionChoice?installActivityCommitments(scheduler):null;
 if(effort)installEffortRecovery(scheduler,{ledger,commitments,seed,priority:-4,decision:effortChoice?{configuration:()=>({version:1,kind:"reference prospective effort/rest choice",horizon:4n}),decide:restDecision}:{configuration:()=>({version:1,kind:"reference low-effort recovery",threshold:1n}),decide:({state})=>state.available<=1n}});
 const renewal=renewable?installResourceRenewal(scheduler,{id:"reference.environment-renewal",seed,policies:["bean-input","water-input"].map(unit=>({id:"reference.renew-"+unit,stock:{region:"market",id:"reserve-"+unit,unit},boundary:"reference.external-renewal:"+unit,capacity:12n,growthNumerator:2n,growthDenominator:1n,maxPerStep:1n,budget:renewalBudget,first:1n,period:2n,priority:-3,requirements:[{region:"market",id:"renewal-access",value:true}]}))}):null;
 if(productive)installPhysicalProduction(scheduler,{ledger,cycles:[{recipe:"beans",firstAt:1n,every:2n},{recipe:"water",firstAt:1n,every:2n}],decision:productionChoice?{configuration:()=>({version:1,kind:"reference temporal productive appraisal",horizon:4n,...(prospectiveService?{serviceAccounting:"future-requirements-v1"}:{}),...(productionLearning?{completion:"actor-local-history"}:{completionBps:10000})}),decide:productiveDecision}:{configuration:()=>({version:1,kind:"reference standing productive intent"}),decide:()=>true},priority:-1,seed,commitments,trace});
 if(sourcing){
  const network=new ResourceNetwork({world:w});
  for(const unit of ["bean-input","water-input"])network.addProduction({id:"reference.recharge-"+unit,inputs:[{region:"market",id:"reserve-"+unit,unit,perBatch:1n}],outputs:[{region:"market",id:"accessible-"+unit,unit,perBatch:1n,target:2n}],requirements:[{region:"market",id:"recharge-access",value:true}],maxBatches:1n,period:2n,first:1n,priority:-2});
  network.install(scheduler,{id:"reference.raw-recharge",resume:!seed});
  installPhysicalProduction(scheduler,{id:"reference.extraction",ledger,cycles:["bean-input","water-input"].map(unit=>({recipe:"extract-"+unit,firstAt:1n,every:2n})),decision:extractionChoice?{configuration:()=>({version:1,kind:"reference extraction appraisal",horizon:extractionHorizon,...(contingentExtraction?{chain:{version:1,contactPrior:{success:1,failure:1},productionPrior:{success:1,failure:1},route:rememberedProduction?"remembered communicated capability":"public reference specialty and cadence"}}:{}),...(stagedExtraction?{stagedExtraction:{version:1,prior:{success:1,failure:1},maxAge:12n,maxSamples:8,returnTiming:"advertised-completion-plus-one-reference-encounter"}}:{}),...(contactTimedExtraction?{contactTimedExtraction:{version:1,anchor:"own retained messages and remembered capability",timing:"completion-tick contact for either tender",prior:{success:1,failure:1}}}:{}),...(terminalServiceExtraction?{terminalServiceExtraction:{version:1,episode:"one next due service after horizon",weight:1,contact:"horizon boundary",policy:"branch-local one exchange or retain"}}:{}),exchange:"own exact assent and settlement history",workExclusion:true,serviceAccounting:"future-requirements-v1"}),decide:extractionDecision}:{configuration:()=>({version:1,kind:"reference standing extraction intent"}),decide:()=>true},priority:-1,seed,commitments,trace});
 }
 const demand=new Map();let cursor=0;
 function syncDemand(){
  const result=w.mechanismEvents(cursor,[demandActivity]);
  for(const e of result.events){const p=e.evidence;demand.set(p.actor,{event:e.id,at:e.at,served:p.served})}cursor=result.next;
 }
 function held(actor,unit){
  const s=ledger.custodyState({kind:"account",id:account(unit,actor)});
  return {quantity:s.lots.filter(l=>l.holder.kind==="person"&&l.holder.id===actor).reduce((n,l)=>n+l.amount,0n),event:s.lastEvent};
 }
 function bindRisk(base){
  if(!preferenceState)return base;
  for(const [key,policy] of [["riskContext",contextualRisk],["importanceContext",importancePolicy]])if(policy){
   const read=readPersistentRiskContext({world:w,policy,actor:base.actor,states:[preferenceState],budget:100000});
   if(read.status!=="ready")throw Error("Reference contextual preference projection budget exceeded");
   base[key]=read.context;base.evidence=[...new Set([...base.evidence,...read.evidence])].sort(cmp);
  }
  return base;
 }
 function fundedCommitment(actor,at){
  if(!commitmentReadiness)return null;
  return marketArrangements.active(actor).find(r=>r.recipient===actor&&r.status==="agreed"&&r.advanceEvent&&r.terms.exchange&&r.terms.until>at)??null;
 }
 function bindEffort(context,actor,metric){
  if(commitmentReadiness)context=bindCommitmentReadiness(context,fundedCommitment(actor,context.at));
  if(!effort)return context;
  const e=ledger.effortState(actor);
  return {...context,evidence:[...new Set([...context.evidence,...(e.lastEvent===null?[]:[e.lastEvent])])].sort(cmp),timeline:{...context.timeline,effort:{capacity:e.capacity,available:e.available,...(metric?{metric}:{})}}};
 }
 // Shared bounded menu for the optional effort-choice control. No claim of
 // full future scheduling or authenticating every actor-attributed forecast.
 function effortMenu({actor,at,recipe:r,profile,choice,preview}){
  syncDemand();const p=w.locate(actor),last=demand.get(actor),state=ledger.effortState(actor),next=2n-at%2n;
  const primary=r?.sources?(r.id==="extract-bean-input"?"beans":"water"):r?.id??"beans",alternate=primary==="beans"?"water":"beans";
  const stock=[...units,...(upstream||productive?["bean-input","water-input"]:[])].map(unit=>({unit,...held(actor,unit)}));
  const anchors=[...new Set([state.lastEvent,...stock.map(x=>x.event),last?.event,...(preview?.experience?.causes??[]),...(preview?.conditions??[]).map(x=>x.lastEvent),preview?.membership?.lastEvent].filter(Number.isSafeInteger))].sort(cmp);
  const base={actor,subject:{template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]},at,horizon:4n,holdings:stock.map(({unit,quantity})=>({unit,quantity})),measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value:2}])),evidence:anchors};
  const uses=[[primary,next],[primary,next+2n],[alternate,next+2n]].map(([unit,delay],i)=>({id:"meal-"+i,delay,costs:[{unit,quantity:1n}],outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:1}}}],evidence:[]}));
  const terms=rows=>rows.map(x=>({unit:config.accounts.find(a=>a.id===x.account).unit,quantity:x.quantity}));
  if(r&&w.condition("market","speech")?.value){
   const give=r.sources?r.id.slice(8):primary,receive=r.sources?primary:alternate,other=receive==="beans"?3n:2n;
   const estimate=experience.estimateNegotiation(actor,{counterpart:other,region:"market",give:[{unit:give,quantity:1n}],receive:[{unit:receive,quantity:1n}]});
   const probabilityBps=Math.floor(estimate.assent.probabilityBps*estimate.settlement.probabilityBps/10000),evidence=[...new Set([...estimate.assent.causes,...estimate.settlement.causes])].sort(cmp);
   uses.push({id:"later-trade",delay:2n,exclusive:true,costs:[{unit:give,quantity:1n}],outcomes:[...(probabilityBps?[{probabilityBps,effects:{},receive:[{unit:receive,quantity:1n}]}]:[]),...(probabilityBps<10000?[{probabilityBps:10000,effects:{},costs:[]}]:[])].map(o=>o.costs?{...o,probabilityBps:10000-probabilityBps}:o),evidence});
  }
  if(choice==="work")uses.push(recoveryUse({duration:profile.restDuration,recovery:profile.restRecovery,evidence:state.lastEvent===null?[]:[state.lastEvent]}));
  else if(r&&p.region===r.region&&r.requires.every(q=>w.condition(q.region,q.id)?.value===q.value)&&(!r.group||w.groupMembershipBefore(r.group,actor,w.eventCount+1).member)&&(!r.sources||r.sources.every(q=>w.resource(q.region,q.id)?.amount>=q.amount))){
   const delay=at%2n===1n?0n:1n,forecast=productionLearning?ledger.productionEstimate(actor,r.id):null;
   uses.push(productionUse({id:"alternative-work",delay,duration:r.duration,costs:terms(r.inputs),receive:terms(r.outputs),probabilityBps:forecast?.probabilityBps??10000,evidence:forecast?.causes??[],exclusive:true,effortCost:r.effort}));
  }
  const {context}=buildTemporalProspectiveContext({base,cashflow:true,directUses:uses,requirements:goods.map(unit=>({id:"need-"+unit,metric:unit,unit:"lot",nextAt:at+next,every:2n,delta:-1,evidence:last?[last.event]:[]}))});
  const {plans,...menu}=bindEffort(context,actor,profile.metric);
  if(choice==="rest")return assessRest({definition:profile.valuation,context:menu,duration:profile.restDuration,recovery:profile.restRecovery,evidence:state.lastEvent===null?[]:[state.lastEvent]});
  return assessProduction({definition:r.valuation,context:menu,costs:terms(r.inputs),receive:terms(r.outputs),duration:r.duration,probabilityBps:preview.experience?.probabilityBps??10000,evidence:anchors,exclusive:true,effortCost:r.effort});
 }
 function restDecision({actor,at,profile}){
  const valuation=effortMenu({actor,at,profile,recipe:config.production.find(r=>r.actor===actor),choice:"rest"});
  if(trace)trace(structuredClone({kind:"rest",at,actor,stage:"choice",choice:{assent:valuation.eligible,valuation}}));
  return {assent:valuation.eligible,valuation};
 }
 function productiveDecision({actor,recipe,at,preview}){
  if(effortChoice){const valuation=effortMenu({actor,at,recipe:config.production.find(r=>r.id===recipe),profile:config.effort.find(p=>p.actor===actor),choice:"work",preview});return {assent:valuation.eligible,valuation}}
  syncDemand();
  const r=config.production.find(x=>x.id===recipe),p=w.locate(actor),last=demand.get(actor),other=actor===2n?3n:2n,alternate=recipe==="beans"?"water":"beans",raw=recipe==="beans"?"bean-input":"water-input";
  const stock=[...units,raw].map(unit=>({unit,...held(actor,unit)})),next=2n-at%2n;
  const estimate=experience.estimateNegotiation(actor,{counterpart:other,region:"market",give:[{unit:recipe,quantity:1n}],receive:[{unit:alternate,quantity:1n}]});
  const probabilityBps=Math.floor(estimate.assent.probabilityBps*estimate.settlement.probabilityBps/10000);
  const anchors=[...new Set([...estimate.assent.causes,...estimate.settlement.causes])].sort(cmp);
  const base={actor,subject:{template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]},at,horizon:4n,holdings:stock.map(({unit,quantity})=>({unit,quantity})),measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value:prospectiveService?2:last&&!last.served[unit]?0:1}])),evidence:[...new Set([...stock.map(x=>x.event),last?.event,...anchors].filter(Number.isSafeInteger))].sort(cmp)};
  bindRisk(base);
  const directUses=goods.flatMap(unit=>[next,next+2n].map((delay,i)=>({id:"consume-"+unit+"-"+i,costs:[{unit,quantity:1n}],delay,outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:1}}}],evidence:[]})));
  // The prospective barter is available after production, not at the
  // earlier demand boundary. Failed exchange does not spend the goods.
  directUses.push({id:"future-barter",delay:2n,costs:[{unit:recipe,quantity:1n}],outcomes:[...(probabilityBps?[{probabilityBps,effects:{[alternate]:{unit:"lot",delta:1}}}]:[]),...(probabilityBps<10000?[{probabilityBps:10000-probabilityBps,effects:{},costs:[]}]:[])],evidence:anchors});
  const {context}=buildTemporalProspectiveContext({base,cashflow:true,directUses,requirements:goods.map(unit=>({id:"need-"+unit,metric:unit,unit:"lot",nextAt:at+next,every:2n,delta:-1,evidence:last?[last.event]:[]}))});
  const {plans,...menu}=bindEffort(context,actor);
  const terms=rows=>rows.map(x=>({unit:config.accounts.find(a=>a.id===x.account).unit,quantity:x.quantity}));
  const valuation=assessProduction({definition:r.valuation,context:menu,costs:terms(r.inputs),receive:terms(r.outputs),duration:r.duration,probabilityBps:preview.experience?.probabilityBps??10000,...(effort?{exclusive:true,effortCost:r.effort}:{}),evidence:[...new Set([...(preview.experience?.causes??[]),...preview.conditions.map(q=>q.lastEvent),preview.membership?.lastEvent,...preview.custody.map(x=>x.prior)].filter(Number.isSafeInteger))].sort(cmp)});
  return {assent:valuation.eligible,valuation};
 }
 // Input trades may enable a later work cycle. Only the actor's own
 // declared recipe, locally available conditions and own history are used.
 // No inspection of the counterparty's stock or private willingness.
 function upstreamContext(base,last,contact,region,purchaseDiagnostics,knownRoutes=[],maxUses=extendedNegotiationHorizon?8:6){
  const actor=base.actor,at=base.at,next=2n-at%2n;
  const mealDelays=[];for(let delay=next;delay<=base.horizon;delay+=2n)mealDelays.push(delay);
  const uses=goods.flatMap(unit=>mealDelays.map((delay,i)=>({id:"consume-"+unit+"-"+i,costs:[{unit,quantity:1n}],delay,outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:1}}}],evidence:[]})));
  const recipe=config.production.find(r=>r.actor===actor&&!r.sources);
  if(recipe){
   const membership=recipe.group===undefined?null:w.groupMembershipBefore(recipe.group,actor,w.eventCount+1);
   const conditions=recipe.requires.map(q=>({expected:q.value,actual:w.condition(q.region,q.id)}));
   if((!membership||membership.member)&&conditions.every(q=>q.actual?.value===q.expected)){
    const forecast=productionLearning?ledger.productionEstimate(actor,recipe.id):null;
    const terms=rows=>rows.map(x=>({unit:config.accounts.find(a=>a.id===x.account).unit,quantity:x.quantity}));
    const future=projectKnownProductionUse({actor,at,horizon:base.horizon,recipe:{id:recipe.id,actor,duration:recipe.duration,...(effort?{effort:recipe.effort}:{}),costs:terms(recipe.inputs),receive:terms(recipe.outputs)},startAt:at+(at%2n===0n?1n:2n),probabilityBps:forecast?.probabilityBps??10000,evidence:[...new Set([...(forecast?.causes??[]),membership?.lastEvent,...conditions.map(q=>q.actual.lastEvent)].filter(Number.isSafeInteger))].sort(cmp)});
    if(future)uses.push(future);
   }
  }
  const prospectiveGoods=recipe?goods.filter(unit=>unit!==recipe.id):goods;
  if(observedPurchaseForecast)for(const unit of prospectiveGoods){
   const projected=projectOrdinaryPurchase({actor,at,horizon:base.horizon,region,unit,mealDelays,contact,experience,maxAge:12n,prior:purchaseContactPrior?{success:1,failure:1}:null,knownRoutes});
   uses.push(projected.use);purchaseDiagnostics.push(projected.diagnostic);
  }
  return bindEffort(buildTemporalProspectiveContext({experience,base,cashflow:true,directUses:uses,maxUses,
   requirements:goods.map(unit=>({id:"need-"+unit,metric:unit,unit:"lot",nextAt:at+next,every:2n,delta:-1,evidence:last?[last.event]:[]})),
   opportunities:(observedPurchaseForecast?[]:prospectiveGoods).map(unit=>({id:"exchange-"+unit,topic:"buy-"+unit,amount:1n,firstDelay:next===1n?2n:1n,every:2n,count:1,arrivalBps:10000,...(physicalPurchaseForecast?{effects:{},receive:[{unit,quantity:1n}]}:{effects:{[unit]:{unit:"lot",delta:1}}}),evidence:[]}))
  }).context,actor);
 }
 // Raw stock is useful here only through prospective trade. The
 // immediate note purchase and the work start compete for one activity
 // slot; later barter cannot use raw material before work completes.
 function extractionDecision({actor,recipe,at,preview}){
  if(effortChoice){const valuation=effortMenu({actor,at,recipe:config.production.find(r=>r.id===recipe),profile:config.effort.find(p=>p.actor===actor),choice:"work",preview});return {assent:valuation.eligible,valuation}}
  syncDemand();
  const r=config.production.find(x=>x.id===recipe),p=w.locate(actor),last=demand.get(actor),raw=recipe.slice("extract-".length),product=raw==="bean-input"?"beans":"water",other=product==="beans"?3n:2n,alternate=product==="beans"?"water":"beans";
  const stock=[...units,raw].map(unit=>({unit,...held(actor,unit)})),next=2n-at%2n;
  const forecast=(id,give,delay)=>{
   const estimate=experience.estimateNegotiation(actor,{counterpart:other,region:"market",give:[{unit:give,quantity:1n}],receive:[{unit:product,quantity:1n}]});
   const probabilityBps=Math.floor(estimate.assent.probabilityBps*estimate.settlement.probabilityBps/10000),evidence=[...new Set([...estimate.assent.causes,...estimate.settlement.causes])].sort(cmp);
   return {id,delay,exclusive:true,costs:[{unit:give,quantity:1n}],outcomes:[...(probabilityBps?[{probabilityBps,effects:{},receive:[{unit:product,quantity:1n}]}]:[]),...(probabilityBps<10000?[{probabilityBps:10000-probabilityBps,effects:{},costs:[]}]:[])],evidence};
  };
  const speech=w.condition("market","speech"),anchors=[...new Set([speech?.lastEvent,...preview.conditions.map(q=>q.lastEvent),preview.membership?.lastEvent,...(preview.experience?.causes??[]),...(r.sources??[]).map(q=>w.resourceLastEvent(q.region,q.id))].filter(Number.isSafeInteger))].sort(cmp);
  // This reference metric measures upcoming service fulfillment, not
  // accumulated physiological debt. Begin at the target (2); each future
  // due requirement debits one and each actual projected meal restores one.
  // Past missed meals remain historical evidence, not an additional debit
  // that clips all marginal future relief at maximum pressure.
  const base={actor,subject:{template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]},at,horizon:extractionHorizon,holdings:stock.map(({unit,quantity})=>({unit,quantity})),measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value:2}])),evidence:[...new Set([...stock.map(x=>x.event),last?.event,...anchors].filter(Number.isSafeInteger))].sort(cmp)};
  bindRisk(base);
  const directUses=[[product,next],[product,next+2n],[alternate,next+2n],...(extendedExtractionHorizon?[[product,next+6n]]:[])].map(([unit,delay],i)=>({id:"consume-"+i,costs:[{unit,quantity:1n}],delay,outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:1}}}],evidence:[]}));
  if(speech?.value&&!contactTimedExtraction){
   directUses.push(forecast("trade-immediate","note",0n));
   // Encounters follow demand on the completion tick. The credited lot
   // can only satisfy the subsequent due consumption, not that tick's.
   directUses.push(forecast("trade-raw",raw,r.duration));
  }
  let chain=null,staged=null,terminalOptions=[];
  const remembered=productionMemory?.recall({observer:actor,counterpart:other,region:"market",mechanism:product,at,prior:{success:1,failure:1}})??null;
  if(contingentExtraction&&speech?.value&&(!rememberedProduction||remembered)){
   // Public reference specialization and advertised two-tick cycle are
   // scenario knowledge. No read of the manufacturer's private stock.
   const saleDelay=r.duration,productionDelay=remembered?nextAdvertisedCycle(remembered.advertisement,at+saleDelay).due-at:saleDelay+2n,purchaseDelay=productionDelay+2n;
   const rows=experience.negotiationObservations(actor).filter(o=>o.counterpart===other&&o.region==="market"&&o.sourceAt<=at&&at-o.sourceAt<=12n);
   const anchor=[...rows,...(contactTimedExtraction&&remembered?[{sourceAt:remembered.capability.observedAt,sourceEvent:remembered.capability.event}]:[])].sort((a,b)=>cmp(b.sourceAt,a.sourceAt)||cmp(b.sourceEvent,a.sourceEvent))[0];
   const prior={success:1,failure:1};
   const arrival=delay=>anchor?estimateRecordedContact({actor,counterpart:other,region:"market",at:anchor.sourceAt,encounter:anchor.sourceEvent,observations:rows.filter(o=>o.sourceAt<anchor.sourceAt),delay:at-anchor.sourceAt+delay,maxAge:12n,prior}):{probabilityBps:5000,causes:[]};
   const saleContact=arrival(saleDelay),buyContact=arrival(purchaseDelay);
   const sale=experience.estimateNegotiation(actor,{counterpart:other,region:"market",give:[{unit:raw,quantity:1n}],receive:[{unit:"note",quantity:1n}]});
   const buy=experience.estimateNegotiation(actor,{counterpart:other,region:"market",give:[{unit:"note",quantity:1n}],receive:[{unit:product,quantity:1n}]});
   const probability=(e,c)=>Math.floor(Math.floor(e.assent.probabilityBps*e.settlement.probabilityBps/10000)*c.probabilityBps/10000);
   const evidence=[...new Set([...saleContact.causes,...buyContact.causes,...sale.assent.causes,...sale.settlement.causes,...buy.assent.causes,...buy.settlement.causes,...(remembered?.evidence??[])])].sort(cmp);
   chain=projectExtractionChain({actor,counterpart:other,raw,product,horizon:base.horizon,saleDelay,productionDelay,purchaseDelay,saleBps:probability(sale,saleContact),productionBps:remembered?.estimate.probabilityBps??5000,productionQuantity:remembered?.advertisement.output.find(o=>o.unit===product)?.quantity??outputQuantity,purchaseBps:probability(buy,buyContact),evidence});
   directUses.push(...chain.uses);
   base.evidence=[...new Set([...base.evidence,...chain.evidence])].sort(cmp);
   if(trace)trace(structuredClone({kind:"extraction",stage:"chain",actor,at,recipe,forecast:chain,saleContact,buyContact,sale,buy,productionPrior:prior,...(rememberedProduction?{remembered}: {})}));
   if(contactTimedExtraction&&remembered){
    const exchanges=[["trade-note","note"],["trade-raw",raw]].map(([id,give])=>{
     const exchange=observedExchangeProbability(experience,{actor,counterpart:other,region:"market",at,give:[{unit:give,quantity:1n}],receive:[{unit:product,quantity:1n}]});
     return {exchange,use:projectContactTimedExchange({actor,counterpart:other,region:"market",at,horizon:base.horizon,delay:saleDelay,id,give,receive:product,contact:saleContact,exchange,knownEvidence:remembered.evidence})};
    });
    const anchors=[...new Set([...base.evidence,...exchanges.flatMap(x=>x.use.evidence)])].sort(cmp);
    if(anchors.length<=64){base.evidence=anchors;directUses.push(...exchanges.map(x=>x.use));if(trace)trace(structuredClone({kind:"extraction",stage:"contact-timed",actor,at,recipe,contact:saleContact,exchanges}));}
    else if(trace)trace(structuredClone({kind:"extraction",stage:"contact-timed",actor,at,recipe,reason:"appraisal-evidence-budget"}));
    if(terminalServiceExtraction){
     const contact=arrival(base.horizon);
     const options=exchanges.map(({exchange,use})=>({id:"tail-"+use.id,costs:use.costs,receive:[{unit:product,quantity:1n}],probabilityBps:Math.floor(contact.probabilityBps*exchange.probabilityBps/10000),evidence:[...new Set([...contact.causes,...exchange.causes,...remembered.evidence])].sort(cmp)}));
     const all=[...new Set([...base.evidence,...options.flatMap(o=>o.evidence)])].sort(cmp);
     if(all.length<=64){base.evidence=all;terminalOptions=options;}
    }
   }
   if(stagedExtraction&&remembered){
    const ad=remembered.advertisement,cycle=nextAdvertisedCycle(ad,at+saleDelay),returnDelay=cycle.due-at+2n;
    // The actual reference supply contract needs one input and promises
    // one output lot. Do not value unknown terms or inspect peer holdings.
    // This is a forecast of the later encounter inside its return window.
    if(ad.input.length===1&&ad.input[0].unit===raw&&ad.input[0].quantity===1n&&ad.output.length===1&&ad.output[0].unit===product&&ad.output[0].quantity>=2n&&returnDelay<base.horizon&&!marketArrangements.active(actor).length&&!marketIntentions.active(actor).length){
     const estimates=estimateStagedSupply({rows:marketArrangements.recentProposals(actor,other),actor,counterpart:other,region:"market",product,raw,at});
     const stagedEvidence=[...new Set([...saleContact.causes,...remembered.evidence,...estimates.formation.evidence,...estimates.delivery.evidence])].sort(cmp);
     if(new Set([...base.evidence,...stagedEvidence]).size<=64){
      staged=projectStagedExtraction({raw,product,horizon:base.horizon,fundDelay:saleDelay,returnDelay,contactBps:saleContact.probabilityBps,formationBps:estimates.formation.probabilityBps,returnBps:estimates.delivery.probabilityBps,evidence:stagedEvidence});
      base.evidence=[...new Set([...base.evidence,...staged.evidence])].sort(cmp);
      if(trace)trace(structuredClone({kind:"extraction",stage:"staged",actor,at,recipe,forecast:staged,estimates,contact:saleContact}));
     }else if(trace)trace(structuredClone({kind:"extraction",stage:"staged",actor,at,recipe,forecast:{status:"unknown",reason:"appraisal-evidence-budget"}}));
    }else if(trace)trace(structuredClone({kind:"extraction",stage:"staged",actor,at,recipe,forecast:{status:"unknown",reason:"terms-timing-or-own-commitment"}}));
   }
  }
  if(rememberedProduction&&!remembered&&trace)trace(structuredClone({kind:"extraction",stage:"chain",actor,at,recipe,forecast:{status:"unknown",reason:"no fresh communicated capability"}}));
  const {context}=buildTemporalProspectiveContext({base,cashflow:true,directUses,maxUses:contingentExtraction?8:6,requirements:goods.map(unit=>({id:"need-"+unit,metric:unit,unit:"lot",nextAt:at+next,every:2n,delta:-1,evidence:last?[last.event]:[]}))});
  if(chain?.externalActivities.length)context.timeline.externalActivities=chain.externalActivities;
  // Production appraisal constructs the bounded route portfolios itself.
  if(staged?.uses.length)context.uses.push(...staged.uses);
  if(terminalServiceExtraction){
   // The reference metric counts service, not accumulated physiological
   // debt. One new episode at the next due requirement; do not reset
   // preceding checkpoint pressure or value an unspent raw lot directly.
   context.timeline.terminalService={version:1,contactDelay:base.horizon,serviceDelay:base.horizon+next,weight:1,requirements:goods.map(unit=>({metric:unit,holding:unit,quantity:1n,baseline:1,deltaPerLot:1,evidence:last?[last.event]:[]})),options:terminalOptions};
   if(trace)trace(structuredClone({kind:"extraction",stage:"terminal-service",actor,at,recipe,forecast:context.timeline.terminalService}));
  }
  const {plans,...menu}=bindEffort(context,actor),terms=rows=>rows.map(x=>({unit:config.accounts.find(a=>a.id===x.account).unit,quantity:x.quantity}));
  const valuation=assessProduction({definition:r.valuation,context:menu,costs:terms(r.inputs),receive:terms(r.outputs),duration:r.duration,probabilityBps:preview.experience?.probabilityBps??10000,evidence:anchors,exclusive:true,...(trace&&stagedExtraction?{observeAlternatives:diagnostic=>trace(structuredClone({kind:"extraction",stage:"alternatives",actor,at,recipe,diagnostic}))}:{}),...(effort?{effortCost:r.effort}:{})});
  return {assent:valuation.eligible,valuation};
 }
 const demandRule="reference.market-consumption";
 scheduler.register({id:demandRule,saveState:()=>({version:1,every:2n,...(commitmentReadiness?{commitmentReadiness:true}:{})}),loadState:s=>{if(s?.version!==1||s.every!==2n||!!s.commitmentReadiness!==commitmentReadiness)throw Error("Incompatible market demand checkpoint")},execute({time,activation,schedule}){
  const {actor}=activation.payload,p=w.locate(actor),served={},causes=[],appraisals=[];
  if(p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state)){
   for(const unit of goods){
    const stock=held(actor,unit);served[unit]=stock.quantity>0n;
    const row=fundedCommitment(actor,time);
    if(served[unit]&&row?.terms.exchange.return.unit===unit){
     const assets=goods.map(unit=>({unit,...held(actor,unit)}));
     const base={actor,subject:{template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]},at:time,horizon:1n,holdings:assets.map(({unit,quantity})=>({unit,quantity})),measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value:2}])),evidence:[...new Set(assets.map(x=>x.event).filter(Number.isSafeInteger))].sort(cmp),uses:[],plans:[],timeline:{checkpoints:[{delay:0n,weight:1,changes:{[unit]:{unit:"lot",delta:-1}}},{delay:1n,weight:1,changes:{}}]}};
     bindRisk(base);
     const basis=assessCommitmentConsumption({definition:config.settlement.acceptance.find(q=>q.actor===actor).valuation,context:bindCommitmentReadiness(base,row),unit});
     served[unit]=basis.eligible;
     causes.push(...basis.snapshot.evidence);appraisals.push({arrangement:row.id,unit,basis});
     if(trace)trace({kind:"commitment-readiness",stage:"consumption",actor,at:time,arrangement:row.id,unit,gain:basis.gain,consumed:basis.eligible});
    }
    if(served[unit])causes.push(ledger.consumePhysical({actor,account:account(unit,actor),quantity:1n,assent:true},{expectedRevision:w.revision}).eventId);
    else if(stock.event!==null)causes.push(stock.event);
   }
   w.recordParticipation({expectedRevision:w.revision,region:p.region,activityId:demandActivity,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Reference periodic material requirement fulfillment or shortfall",causes:[...new Set(causes)].sort(cmp),evidence:{version:1,actor,served,...(appraisals.length?{consumptionAppraisals:appraisals}:{}),...(preferenceState?{temporalFeedback:{version:1,model:preferenceProfile.id,actor,values:Object.fromEntries(goods.map(unit=>[unit,served[unit]?0n:250000n]))}}:{})}});
  }
  schedule(demandRule,{key:String(actor),at:time+2n,priority:0,payload:{actor}});
 }});
 if(seed)for(const actor of ids)scheduler.schedule(demandRule,{key:String(actor),at:2n,priority:0,payload:{actor}});
 const perception=createEncounterContext(w,{actors:ids.map(actor=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:"market",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U,condition:{region:"market",id:"speech"}}]}]});
 // Advertised types are public, quantities are private. Customers may offer
 // money or their declared alternate commodity, suppliers their specialty.
 const specialty=actor=>actor===2n?"water":"beans";
 const route=(id,side,unit,from,to,optional=false)=>({id,side,unit,from:account(unit,from),to:account(unit,to),min:1n,max:1n,step:1n,optional});
 const quantityMenu=(actor,routes)=>!variedQuantities?routes:routes.map(r=>r.unit!=="note"?r:{...r,max:actor>=2n?2n:1n,...(discoverQuotes?{discovery:{min:1n,max:2n,step:1n}}:{})});
 // Explicitly advertised reference capability terms, not a query of a
 // counterpart's actual recipe, balances or private decisions.
 const advertisements=productionKnowledge?normalizeProductionAdvertisements([
  {actor:2n,mechanism:"water",region:"market",first:1n,every:2n,duration:1n,input:[{unit:"water-input",quantity:1n}],output:[{unit:"water",quantity:outputQuantity}]},
  {actor:3n,mechanism:"beans",region:"market",first:1n,every:2n,duration:1n,input:[{unit:"bean-input",quantity:1n}],output:[{unit:"beans",quantity:outputQuantity}]}
 ]):[];
 const maxKnowledgeAge=12n;
 // Speaker-side truthful cycle-result report. Cache only the completion
 // index; the listener receives only requested results under the declared
 // reporting policy, never underlying private postings or decisions.
 let reportCursor=0;const completedCycles=new Map();
 function reportCycles({actor,mechanism,region,at,encounter,cycles}){
  if(!cycles.length)return [];
  const page=w.mechanismEvents(reportCursor,["economy.production-finish.v1"]);
  for(const e of page.events){const q=e.evidence?.request;if(q?.phase==="finish"&&q.actor>=2n)completedCycles.set([q.actor,q.recipe,e.region,e.at].join("@"),{event:e.id,at:e.at});}
  reportCursor=page.next;
  for(const [key,row] of completedCycles)if(at-row.at>maxKnowledgeAge)completedCycles.delete(key);
  return cycles.flatMap(c=>{
   const row=completedCycles.get([actor,mechanism,region,c.due].join("@"));
   if(row&&row.event<encounter)return [{actor,mechanism,...c,outcome:"completed",event:row.event}];
   // A due-tick report without a preceding completion is censored.
   return c.due<at?[{actor,mechanism,...c,outcome:"failed",event:null}]:[];
  });
 }
 const provider={configuration:()=>({version:1,kind:"reference stock market",...(physicalPurchaseForecast?{purchaseForecast:observedPurchaseForecast?{version:2,kind:"actor-local-counterpart",contactPrior:purchaseContactPrior?{success:1,failure:1}:null,maxAge:12n}:"physical-receipt-v1"}:{}),...(contingentSupply?{contingentSupply:{version:1,contactPolicy:"closed-retained-negotiating-contact-windows",prior:contingentPrior?{success:1,failure:1}:null,horizon:negotiationHorizon}}:{}),...(productionKnowledge?{productionKnowledge:{version:1,advertisements,maxAge:maxKnowledgeAge,reportPolicy:"truthful-first-cycle-after-bilateral-input-delivery",prior:null}}:{}),...(prospectiveService?{serviceAccounting:"future-requirements-v1"}:{}),settings:experience.configuration(),goods,period:2n,...(productionChoice?{productionChoice:true}:{}),...(upstream?{upstream:{version:1,allocation:renewable?"renewing environmental reserves":sourcing?"finite environmental reserves":"finite customer-held inputs",productionCadence:2n}}:{}),...(temporal?{temporal:{version:upstream?2:1,horizon:negotiationHorizon,arrivalBps:10000}}:{}),...(variedQuantities?{variedQuantities,discoverQuotes}:{})}),observe({actor,other,at,region,perception:contactPerception}){
  if(commitments&&(commitments.owner(actor)!==null||commitments.owner(other)!==null))return null;
  syncDemand();const p=w.locate(actor),last=demand.get(actor),stock=(upstream?[...units,"bean-input","water-input"]:units).map(unit=>({unit,...held(actor,unit)}));
  const base={actor,subject:{template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]},at,horizon:temporal?negotiationHorizon:2n,holdings:stock.map(({unit,quantity})=>({unit,quantity})),measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value:prospectiveService?2:last&&!last.served[unit]?0:1}])),evidence:[...new Set([...stock.map(x=>x.event),last?.event].filter(Number.isSafeInteger))].sort(cmp)};
  bindRisk(base);
  const directUses=goods.flatMap(unit=>[1n,2n].map(quantity=>({id:"use-"+unit+"-"+quantity,costs:[{unit,quantity}],delay:0n,outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:Number(quantity)}}}],evidence:[]})));
  const exchangeUses=goods.map(unit=>({id:"exchange-"+unit,topic:"buy-"+unit,amount:1n,delay:1n,effects:{[unit]:{unit:"lot",delta:1}}}));
  // Demand runs before encounters at even ticks. The next due date is
  // computed from the actor's known recurring requirement cadence.
  // If the next contact is on a demand tick, its proceeds cannot serve
  // that earlier demand; credit possible service no earlier than next tick.
  const next=2n-at%2n;
  const purchaseDiagnostics=[];
  const contact={counterpart:other,event:contactPerception.eventId,received:contactPerception.result.inbound.received,unit:other>=2n?specialty(other):null};
  const {context}=upstream?{context:upstreamContext(base,last,contact,region,purchaseDiagnostics)}:temporal?buildTemporalProspectiveContext({experience,base,
   requirements:goods.map(unit=>({id:"need-"+unit,metric:unit,unit:"lot",nextAt:at+next,every:2n,delta:-1,evidence:last?[last.event]:[]})),
   directUses:goods.flatMap(unit=>[next,next+2n].map((delay,i)=>({id:"consume-"+unit+"-"+i,costs:[{unit,quantity:1n}],delay,outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:1}}}],evidence:[]}))),
   opportunities:goods.map(unit=>({id:"exchange-"+unit,topic:"buy-"+unit,amount:1n,firstDelay:next===1n?2n:1n,every:2n,count:1,arrivalBps:10000,effects:{[unit]:{unit:"lot",delta:1}},evidence:[]}))
  }):buildProspectiveContext({experience,base,directUses,exchangeUses});
  if(actor>=2n&&other>=2n){
   const routes=[route("a-own-product","give",specialty(actor),actor,other,true),route("b-other-product","receive",specialty(other),other,actor,true),route("c-pay","give","note",actor,other,true),route("d-receive-pay","receive","note",other,actor,true)];
   return {context,routes:quantityMenu(actor,routes),purpose:"supplier-exchange",...(observedPurchaseForecast?{purchaseForecasts:purchaseDiagnostics}:{})};
  }
  const customer=actor<2n?actor:other,supplier=actor<2n?other:actor,product=specialty(supplier),alternate=product==="beans"?"water":"beans";
  if(customer>=2n||supplier<2n)return null;
  const routes=[route("a-note","give","note",customer,supplier,true),route("b-barter","give",alternate,customer,supplier,true),route("c-product","receive",product,supplier,customer,upstream)];
  if(upstream){
   const raw=product==="beans"?"bean-input":"water-input";
   routes.push(route("d-raw","give",raw,customer,supplier,true),route("e-pay-raw","receive","note",supplier,customer,true));
  }
  const knowledge=productionKnowledge&&actor===customer?observeProductionAdvertisement({advertisements,perception:contactPerception,actor,counterpart:other,region,at,experience,reportCycles,maxAge:maxKnowledgeAge}).map(row=>({...row,estimate:estimateObservedActivity({actor,counterpart:other,mechanism:row.capability.mechanism,at,maxAge:maxKnowledgeAge,observations:row.observations})})):undefined;
  if(productionMemory)for(const row of knowledge??[])productionMemory.remember(row);
  const extension=contingentSupply&&actor===customer?augmentContingentSupply({context,knowledge,experience,region,encounter:contactPerception.eventId,maxAge:maxKnowledgeAge,prior:contingentPrior?{success:1,failure:1}:null}):null;
  return {context:extension?.context??context,routes:quantityMenu(actor,actor===customer?routes:routes.map(r=>({...r,side:r.side==="give"?"receive":"give"}))),purpose:"market-exchange",...(observedPurchaseForecast?{purchaseForecasts:purchaseDiagnostics}:{}),...(upstream?{maxCandidates:128}:{}),...(knowledge===undefined?{}:{knowledge}),...(extension?{opportunityForecast:extension.forecast}:{})};
 }};
 const agency=installNegotiation(scheduler,{ledger,encounterContext:perception,provider,actors:ids.map(actor=>({actor,initiate:actor<3n})),maxRounds:4,roundCost:0.01,discoverQuotes,deduplicatePairs:activeContactSearch,trace,...(learning?{experience}:{})});
 const marketIntentions=activeContactSearch||stagedSupply?new IntentionState(w,{maxActivePerActor:1}):null;
 const marketArrangements=stagedSupply?new ArrangementState(w,{intentions:marketIntentions,maxActivePerActor:1}):null;
 let supplyAgency=null;
 if(stagedSupply){
  const prior={success:1,failure:1},commitmentWeight=1,lot=(unit,quantity=1n)=>({unit,quantity});
  const unique=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort(cmp);
  const definition=actor=>config.settlement.acceptance.find(q=>q.actor===actor).valuation;
  function returnEstimate(actor,counterpart,unit,at){
   // Only this actor's funded arrangements and personally known
   // resolution events. A joint prior covers production, attendance
   // and delivery, rather than inventing independent stage probabilities.
   const rows=marketArrangements.recentProposals(actor,counterpart).filter(r=>r.terms.region==="market"&&r.terms.target===unit&&r.advanceEvent&&["completed","cancelled","missed"].includes(r.status)&&at-r.updatedAt<=12n).slice(-8);
   const success=rows.filter(r=>r.status==="completed").length;
   return {probabilityBps:Math.floor(10000*(success+prior.success)/(rows.length+prior.success+prior.failure)),evidence:unique(rows.flatMap(r=>[r.advanceEvent,r.lastEvent])),samples:rows.length};
  }
  function supplyContext(actor,contact,horizon){
   syncDemand();const p=w.locate(actor),last=demand.get(actor),stock=[...units,"bean-input","water-input"].map(unit=>({unit,...held(actor,unit)}));
   const base={actor,subject:{template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]},at:w.time,horizon,holdings:stock.map(({unit,quantity})=>({unit,quantity})),measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value:2}])),evidence:unique([...stock.map(x=>x.event),last?.event])};
   bindRisk(base);
   const knownRoutes=actor<2n?[2n,3n].flatMap(counterpart=>{const product=specialty(counterpart),known=productionMemory.recall({observer:actor,counterpart,region:"market",mechanism:product,at:w.time});return known?[{observer:actor,counterpart,region:"market",unit:product,observedAt:known.capability.observedAt,event:known.capability.event}]:[]}):[];
   const other=actor===contact.actor?contact.other:contact.actor;
   const perceived=perception.observe({actor,eventId:contact.eventId,expectedRevision:w.revision});
   const current={counterpart:other,event:contact.eventId,received:perceived.result.inbound.received,unit:other>=2n?specialty(other):null};
   return upstreamContext(base,last,current,"market",[],knownRoutes,8);
  }
  function appraise(actor,terms,counterpart,contact,at){
   const context=supplyContext(actor,contact,6n),role=actor<2n?"advancer":"producer",unit=terms.target;
   let recipe=null,forecast;
   if(role==="advancer"){
    const known=productionMemory.recall({observer:actor,counterpart,region:"market",mechanism:unit,at});
    if(!known)return {accept:false,reason:"capability-unknown",evidence:[]};
    const delivery=returnEstimate(actor,counterpart,unit,at);
    forecast={probabilityBps:delivery.probabilityBps,evidence:unique([...known.evidence,...delivery.evidence])};
   }else{
    const r=config.production.find(r=>r.actor===actor&&r.id===unit&&!r.sources);
    if(!r||r.inputs.length!==1||r.outputs.length!==1)return {accept:false,reason:"recipe-unavailable",evidence:[]};
    const cycle=nextAdvertisedCycle({first:1n,every:2n,duration:r.duration},at),membership=r.group?w.groupMembershipBefore(r.group,actor,w.eventCount+1):null,conditions=r.requires.map(q=>({required:q.value,actual:w.condition(q.region,q.id)}));
    if(membership&&!membership.member||conditions.some(c=>c.actual?.value!==c.required)||cycle.due>terms.from)return {accept:false,reason:"production-unavailable",evidence:unique([membership?.lastEvent,...conditions.map(c=>c.actual?.lastEvent)])};
    const estimated=productionLearning?ledger.productionEstimate(actor,r.id):null;
    forecast={probabilityBps:estimated?.probabilityBps??10000,evidence:unique([...(estimated?.causes??[]),membership?.lastEvent,...conditions.map(c=>c.actual?.lastEvent)])};
    recipe={id:r.id,actor,input:lot(config.accounts.find(a=>a.id===r.inputs[0].account).unit,r.inputs[0].quantity),output:lot(config.accounts.find(a=>a.id===r.outputs[0].account).unit,r.outputs[0].quantity),delay:cycle.start-at,duration:r.duration,probabilityBps:forecast.probabilityBps};
   }
   const evidence=unique([...context.evidence,...context.uses.flatMap(u=>u.evidence??[]),...forecast.evidence]);
   if(evidence.length>58)return {accept:false,reason:"appraisal-evidence-budget",evidence:[]};
   const basis=assessSupplyAdvance({definition:definition(actor),context,terms,role,returnDelay:terms.from-at,returnBps:forecast.probabilityBps,recipe,evidence:forecast.evidence});
   return {accept:basis.eligible,reason:basis.eligible?"future-supply-valued":"future-supply-not-preferred",evidence,basis};
  }
  const supplyProvider={
   configuration:()=>({version:1,policy:"reference-physical-advance",horizon:6n,returnWindow:3n,prior,commitmentWeight}),
   account:({actor,unit})=>account(unit,actor),
   propose({actor,contact,at}){
    const counterpart=contact.other,product=specialty(counterpart),known=productionMemory.recall({observer:actor,counterpart,region:"market",mechanism:product,at});
    if(!known||known.advertisement.input.length!==1||known.advertisement.output.length!==1)return null;
    const input=known.advertisement.input[0],output=known.advertisement.output[0];
    if(output.quantity<2n||held(actor,input.unit).quantity<input.quantity)return null;
    const cycle=nextAdvertisedCycle(known.advertisement,at);
    const terms={kind:"acquisition",target:product,mechanism:"economy.arranged-transfer.v1",region:"market",from:cycle.due,until:cycle.due+3n,exchange:{version:1,advance:input,return:lot(product)}};
    return {terms,decision:appraise(actor,terms,counterpart,contact,at)};
   },
   appraise({actor,arrangement,contact,at}){return appraise(actor,arrangement.terms,actor===arrangement.proposer?arrangement.recipient:arrangement.proposer,contact,at)},
   returnDecision({actor,arrangement,contact,at}){
    if(actor===arrangement.proposer)return {accept:true,reason:"receive-agreed-compensation",evidence:[arrangement.advanceEvent,arrangement.agreementEvent]};
    const lot=arrangement.terms.exchange.return;
    if(held(actor,lot.unit).quantity<lot.quantity)return {accept:false,reason:"return-stock-unavailable",evidence:unique([held(actor,lot.unit).event])};
    const context=supplyContext(actor,contact,4n),evidence=unique([...context.evidence,...context.uses.flatMap(u=>u.evidence??[]),arrangement.advanceEvent,arrangement.agreementEvent]);
    if(evidence.length>58)return {accept:false,reason:"appraisal-evidence-budget",evidence:[]};
    context.evidence=evidence;
    const basis=assessSupplyReturn({definition:definition(actor),context:dischargeReadiness(context),terms:arrangement.terms,commitmentWeight});
    return {accept:basis.eligible,reason:basis.eligible?"honor-agreement-valued":"competing-use-preferred",evidence,basis};
   }
  };
  supplyAgency=installSupplyAdvanceAgency(scheduler,{ledger,intentions:marketIntentions,arrangements:marketArrangements,encounterContext:perception,commitments,customers:[0n,1n],provider:supplyProvider,seed,trace});
 }
 const combinedAgency=stagedSupply?{configuration:()=>({version:1,negotiation:agency.configuration(),supply:supplyAgency.configuration()}),dispatch(x){supplyAgency.dispatch(x);agency.dispatch(x)}}:agency;
 if(activeContactSearch){
  const searchExperience=createMarketSearchExperience(w),duration=1n;
  const search=installDirectedContactSearch(scheduler,{intentions:marketIntentions,commitments,sites:[{region:"market",duration,coverageBps:10000}],agency:combinedAgency,priority:-3});
  const contactDefinition=preferenceValuation({...model,temporal:{version:2}});
  const contactProvider={configuration:()=>({version:1,policy:"directed-acquisition-versus-passive-receipt",definition:contactDefinition,horizon:4n,duration,routeKnowledge:"remembered communicated production"}),opportunities({actor,at}){
   if(w.locate(actor).region!=="market")return [];
   syncDemand();const p=w.locate(actor),last=demand.get(actor),stock=[...units,"bean-input","water-input"].map(unit=>({unit,...held(actor,unit)}));
   const base={actor,subject:{template:p.template,state:p.state,tags:w.templates().find(t=>t.id===p.template).tags??[]},at,horizon:4n,holdings:stock.map(({unit,quantity})=>({unit,quantity})),measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value:2}])),evidence:[...new Set([...stock.map(x=>x.event),last?.event].filter(Number.isSafeInteger))].sort(cmp)};
  bindRisk(base);
   const remembered=[2n,3n].map(counterpart=>({counterpart,product:specialty(counterpart),known:productionMemory.recall({observer:actor,counterpart,region:"market",mechanism:specialty(counterpart),at})})).filter(r=>r.known);
   const routes=remembered.map(({counterpart,product,known})=>({observer:actor,counterpart,region:"market",unit:product,observedAt:known.capability.observedAt,event:known.capability.event}));
   const context=upstreamContext(base,last,null,"market",[],routes),messages=experience.negotiationObservations(actor),candidates=[];
   for(const {counterpart,product,known} of remembered){
    const arrival=searchExperience.estimate({actor,counterpart,region:"market",at,messages});
    const raw=product==="beans"?"bean-input":"water-input",alternate=product==="beans"?"water":"beans";
    for(const tender of ["note",raw,alternate]){
     if(!stock.some(x=>x.unit===tender&&x.quantity>0n))continue;
     const route={counterpart,product,tender,region:"market"};
     const exchange=observedExchangeProbability(experience,{actor,counterpart,region:"market",at,give:[{unit:tender,quantity:1n}],receive:[{unit:product,quantity:1n}]});
     const local=messages.filter(m=>m.counterpart===counterpart&&m.region==="market"&&m.sourceAt<=at&&at-m.sourceAt<=12n);
     const anchor=[...local,{sourceAt:known.capability.observedAt,sourceEvent:known.capability.event}].sort((a,b)=>cmp(b.sourceAt,a.sourceAt)||cmp(b.sourceEvent,a.sourceEvent))[0];
     const passiveAlternatives=[],passiveContacts=[];
     // Same exact terms and same remembered route, with waiting instead
     // of active search. All earlier usable delays compete by utility.
     for(let delay=1n;delay<base.horizon;delay++){
      const contact=estimateRecordedContact({actor,counterpart,region:"market",at:anchor.sourceAt,encounter:anchor.sourceEvent,observations:local.filter(o=>o.sourceAt<anchor.sourceAt),delay:at-anchor.sourceAt+delay,maxAge:12n,prior:{success:1,failure:1}});
      const q=Math.floor(contact.probabilityBps*exchange.probabilityBps/10000);
      const evidence=[...new Set([...known.evidence,...contact.causes,...exchange.causes])].sort(cmp);
      passiveContacts.push({delay,contact,probabilityBps:q});
      if(evidence.length>64)continue;
      passiveAlternatives.push({id:"exchange-"+product+".0",delay,costs:[{unit:tender,quantity:1n}],outcomes:[...(q?[{probabilityBps:q,effects:{},receive:[{unit:product,quantity:1n}]}]:[]),...(q<10000?[{probabilityBps:10000-q,effects:{},costs:[]}]:[])],evidence,forecast:{version:1,arrivalBps:contact.probabilityBps,conditionalBps:exchange.probabilityBps,topic:"exchange-"+product+"-"+tender}});
     }
     const evidence=[...new Set([...known.evidence,...arrival.causes,...exchange.causes,...passiveAlternatives.flatMap(u=>u.evidence)])].sort(cmp);
     if(new Set([...context.evidence,...evidence]).size>64)continue;
     const proof=projectMarketContactChoice({definition:contactDefinition,context,route,duration,searchBps:arrival.probabilityBps,exchangeBps:exchange.probabilityBps,evidence,passiveAlternatives});
     candidates.push({route,eligible:proof.eligible,gain:proof.gain,proof,forecast:{arrival,exchange,passiveContacts,capability:known.capability},evidence:[...new Set([...evidence,...context.evidence,...context.uses.flatMap(u=>u.evidence??[])])].sort(cmp)});
    }
   }
   return candidates;
  }};
  installMarketContactAgency(scheduler,{intentions:marketIntentions,commitments,search,searchExperience,experience,provider:contactProvider,actors:[0n,1n],seed,trace});
 }
 installSpatialEncounters(scheduler,{sites:[{id:"market",region:"market",every:1n,ratePerTick:U,maxPairs:2n,...(rotatedEncounters?{pairing:"triangular-role-rank-v1"}:{}),roles:[{id:"customer",template:"human",state:"susceptible",group:"customers",activity:"shopping",mode:"walking"},{id:"supplier",template:"human",state:"susceptible",group:"suppliers",activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U},{id:"supplier-market",region:"market",every:1n,ratePerTick:U,maxPairs:1n,roles:[{id:"water-supplier",template:"human",state:"susceptible",group:"water-suppliers",activity:"supply",mode:"stationary"},{id:"bean-supplier",template:"human",state:"susceptible",group:"bean-suppliers",activity:"supply",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}],agency:combinedAgency,seed});
 function summary(){
  const events=w.events(),trades=events.filter(e=>e.interactionId==="economy.settlement.v1"&&e.evidence.outcome==="settled"),consumed=events.filter(e=>e.activityId===consumeActivity),needs=events.filter(e=>e.activityId===demandActivity);
  const advances=stagedSupply?events.filter(e=>e.interactionId==="economy.arranged-transfer.v1"&&e.evidence.stage==="advance"):[],returns=stagedSupply?events.filter(e=>e.interactionId==="economy.arranged-transfer.v1"&&e.evidence.stage==="return"):[];
  const arrangedSupply=stagedSupply?{advanced:advances.length,returned:returns.length,unreturned:advances.length-returns.length,defaulted:advances.filter(e=>["missed","cancelled"].includes(marketArrangements.get(e.evidence.arrangement)?.status)).length}:null;
  const holdings=ids.map(actor=>({actor,assets:Object.fromEntries(units.map(unit=>[unit,ledger.account(account(unit,actor)).balance]))}));
  const inputUnits=["bean-input","water-input"];
  const inputSummary=upstream?{
   trades:trades.filter(e=>e.evidence.offer.legs.some(l=>inputUnits.some(u=>l.from.startsWith(u+".")))).length+advances.filter(e=>inputUnits.some(u=>e.evidence.leg.from.startsWith(u+"."))).length,
   holdings:ids.map(actor=>({actor,assets:Object.fromEntries(inputUnits.map(unit=>[unit,ledger.account(account(unit,actor)).balance]))})),
   consumed:Object.fromEntries(inputUnits.map(unit=>[unit,events.filter(e=>e.activityId==="economy.production-start.v1").flatMap(e=>e.evidence.postings).filter(p=>p.unit===unit&&p.delta<0n).reduce((n,p)=>n-p.delta,0n)]))
  }:null;
  const sourceSummary=sourcing?Object.fromEntries(inputUnits.map(unit=>{
   const starts=events.filter(e=>e.interactionId==="economy.production-start.v1"&&e.evidence.request.recipe==="extract-"+unit);
   const ends=events.filter(e=>e.activityId==="economy.production-finish.v1"&&e.evidence.request.recipe==="extract-"+unit);
   const committed=starts.reduce((n,e)=>n+e.resources.reduce((a,x)=>a+x.debit,0n),0n),extracted=ends.flatMap(e=>e.evidence.postings).filter(p=>p.unit===unit&&p.delta>0n).reduce((n,p)=>n+p.delta,0n);
   return [unit,{reserve:w.resource("market","reserve-"+unit).amount,accessible:w.resource("market","accessible-"+unit).amount,committed,extracted,pendingOrLost:committed-extracted,...(renewal?{renewed:renewal.state("reference.renew-"+unit).issued}: {})}];
  })):null;
  return {...(arrangedSupply?{arrangedSupply}:{}),...(effort?{effort:ids.map(actor=>ledger.effortState(actor)),restCompleted:events.filter(e=>e.activityId==="activity.effort-rest.v1"&&e.evidence.request.phase==="finish").length}:{}),...(sourceSummary?{sources:sourceSummary}:{}),...(inputSummary?{upstream:inputSummary}:{}),at:w.time,settled:trades.length,monetary:trades.filter(e=>e.evidence.offer.legs.some(l=>l.from.startsWith("note."))).length,supplierTrades:trades.filter(e=>e.evidence.actors.every(a=>a>=2n)).length,barter:trades.filter(e=>!e.evidence.offer.legs.some(l=>l.from.startsWith("note."))).length,consumed:Object.fromEntries(goods.map(unit=>[unit,consumed.filter(e=>e.evidence.request.account.startsWith(unit+".")).reduce((n,e)=>n+e.evidence.request.quantity,0n)])),unmet:needs.reduce((n,e)=>n+goods.filter(unit=>!e.evidence.served[unit]).length,0),holdings,conservation:ledger.stats().units,...(productive?{production:{started:events.filter(e=>e.activityId==="economy.production-start.v1").length,completed:events.filter(e=>e.activityId==="economy.production-finish.v1"&&!e.evidence.request.recipe.startsWith("extract-")).length,produced:Object.fromEntries(goods.map(unit=>[unit,events.filter(e=>e.activityId==="economy.production-finish.v1").flatMap(e=>e.evidence.postings).filter(p=>p.unit===unit&&p.delta>0n).reduce((n,p)=>n+p.delta,0n)]))}}:{})};
 }
 function learningSummary(){
  const turns=w.mechanismEvents(0,["economy.negotiation-turn.v1"]).events,choices=turns.filter(e=>["propose","counter"].includes(e.evidence.negotiation.action));
  const learned=choices.filter(e=>e.evidence.negotiation.learning?.version===2);
  return {enabled:learning,choices:choices.length,learned:learned.length,experienceDriven:learned.filter(e=>e.evidence.negotiation.learning.causes.length>0).length,changedRanking:learned.filter(e=>{const p=e.evidence.negotiation.learning,independent=[...p.alternatives].sort((a,b)=>b.gain-a.gain||a.legCount-b.legCount||cmp(a.id,b.id))[0];return independent.id!==p.alternatives[0].id}).length,audit:experience.verifyNegotiationLearning(),...(discoverQuotes?{discoveredAlternatives:learned.reduce((n,e)=>n+(e.evidence.negotiation.learning.discovery?.length??0),0),discoveredSelections:learned.filter(e=>{const p=e.evidence.negotiation;return p.learning.discovery?.some(d=>d.id===p.proposal.id)}).length}:{})};
 }
 return {world:w,config,learning,variedQuantities,discoverQuotes,temporal,productive,productionChoice,productionLearning,upstream,sourcing,extractionChoice,renewable,renewalBudget,effort,effortChoice,prospectiveService,...(productionKnowledge?{productionKnowledge:true}:{}),...(contingentSupply?{contingentSupply:true,contingentPrior}:{}),...(extendedNegotiationHorizon?{extendedNegotiationHorizon:true}:{}),...(physicalPurchaseForecast?{physicalPurchaseForecast:true}:{}),...(observedPurchaseForecast?{observedPurchaseForecast:true,purchaseContactPrior}:{}),...(extendedExtractionHorizon?{extendedExtractionHorizon:true,contingentExtraction}:{}),...(rememberedProduction?{rememberedProduction:true}:{}),...(activeContactSearch?{activeContactSearch:true,marketIntentions}:{}),...(contextualPreferences?{contextualPreferences:true}:{}),...(contextualImportance?{contextualImportance:true}:{}),...(preferenceState?{preferenceState}:{}),...(stagedSupply?{stagedSupply:true,marketArrangements}:{}),...(commitmentReadiness?{commitmentReadiness:true}:{}),...(stagedExtraction?{stagedExtraction:true}:{}),...(contactTimedExtraction?{contactTimedExtraction:true}:{}),...(terminalServiceExtraction?{terminalServiceExtraction:true}:{}),...(capacitySufficient?{capacitySufficient:true}:{}),generalization:experience.configuration().generalization??null,ledger,experience,scheduler,summary,learningSummary};
}
export {createReferenceMarket};
