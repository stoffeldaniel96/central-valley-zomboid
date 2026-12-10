import {createReferenceMarket} from "./reference-market.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {measureReferenceMarket,intervalMeasurement} from "./market-measurement.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const tick=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-z][a-z0-9-]{0,127}$/.test(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid experiment specification")};
const flags=["learning","variedQuantities","discoverQuotes","temporal","productive","productionChoice","productionLearning","upstream","sourcing","extractionChoice","renewable","effort","effortChoice","prospectiveService","rotatedEncounters","productionKnowledge","contingentSupply","contingentPrior","extendedNegotiationHorizon","physicalPurchaseForecast","observedPurchaseForecast","purchaseContactPrior","extendedExtractionHorizon","contingentExtraction","rememberedProduction","activeContactSearch","contextualPreferences","stagedSupply","capacitySufficient","contextualImportance","commitmentReadiness","stagedExtraction","contactTimedExtraction","terminalServiceExtraction"];
function normalizeExperiment(raw){
 plain(raw,["id","market","checkpoints","outages"]);
 if(!token(raw.id)||!Array.isArray(raw.checkpoints)||!raw.checkpoints.length||raw.checkpoints.length>64||raw.checkpoints.some((t,i)=>!tick(t)||t===0n||t>1000n||i&&t<=raw.checkpoints[i-1]))throw Error("Invalid experiment checkpoints");
 const market=raw.market??{};plain(market,[...flags,"renewalBudget","generalization"]);
 for(const k of flags)if(market[k]!==undefined&&typeof market[k]!=="boolean")throw Error("Invalid market flag");
 if(market.generalization!==undefined&&market.generalization!==null&&(typeof market.generalization!=="object"||Array.isArray(market.generalization)))throw Error("Invalid market generalization");
 if(market.renewalBudget!==undefined&&market.renewalBudget!==null&&!tick(market.renewalBudget))throw Error("Invalid renewal budget");
 const horizon=raw.checkpoints.at(-1),outages=raw.outages??[];
 if(!Array.isArray(outages)||outages.length>32)throw Error("Invalid experiment outages");
 const normalized=outages.map(o=>{
  plain(o,["condition","from","until"]);
  if(!["speech","production-access","extraction-access","recharge-access","renewal-access"].includes(o.condition)||!tick(o.from)||!tick(o.until)||o.from>=o.until||o.until>horizon)throw Error("Invalid experiment outage");
  return {...o};
 }).sort((a,b)=>cmp(a.condition,b.condition)||cmp(a.from,b.from));
 for(let i=1;i<normalized.length;i++)if(normalized[i].condition===normalized[i-1].condition&&normalized[i].from<=normalized[i-1].until)throw Error("Overlapping or adjacent experiment outages");
 return {version:1,id:raw.id,market:structuredClone(market),checkpoints:[...raw.checkpoints],outages:normalized};
}
function advance(m,target,budget){
 let units=0,activations=0,clockJumps=0,commits=0;
 while(true){
  const x=m.scheduler.advance(target,{budget});units+=x.units;activations+=x.activations;clockJumps+=x.clockJumps;commits+=x.commits;
  if(x.complete)return {units,activations,clockJumps,commits};
  if(!x.units)throw Error("Experiment scheduler made no progress");
 }
}
function restoreMarket(m,market,trace){
 const copy=createReferenceMarket({...market,world:MacroWorld.fromCheckpoint(m.world.checkpoint()),config:m.config,seed:false,trace});
 copy.scheduler.restoreCheckpoint(m.scheduler.checkpoint());return copy;
}
// Compact recovery traces retain the causal forecast and outcome, not the
// full combinatorial offer menus and production valuation snapshots.
function recoveryTrace(row){
 if(row.kind==="extraction"||row.kind==="supply-advance"||row.kind==="commitment-readiness")return row;
 if(row.kind!=="production")return null;
 if(row.stage!=="choice"||typeof row.choice==="boolean")return row;
 const {choice,...event}=row,v=choice.valuation;
 const plan=id=>v?.snapshot?.plans?.find(p=>p.id===id)?.uses??[];
 return {...event,choice:{assent:choice.assent,gain:v?.gain??null,eligible:v?.eligible??null,retain:v?.retain??null,work:v?.work??null,retainUses:plan(v?.retain?.id),workUses:plan(v?.work?.id),opportunities:v?.snapshot?.uses?.map(u=>u.id)??[]}};
}
function runMarketExperiment(raw,{budget=Number.MAX_SAFE_INTEGER,restoreAt=null,diagnostics=false}={}){
 const spec=normalizeExperiment(raw);
 if(!Number.isSafeInteger(budget)||budget<1||restoreAt!==null&&(!tick(restoreAt)||restoreAt>spec.checkpoints.at(-1)))throw Error("Invalid experiment execution policy");
 if(typeof diagnostics!=="boolean"&&diagnostics!=="recovery")throw Error("Invalid experiment diagnostics policy");
 const traces=[],trace=diagnostics?row=>{const item=diagnostics==="recovery"?recoveryTrace(row):row;if(item!==null)traces.push(item)}:null;
 let m=createReferenceMarket({...spec.market,trace});
 const openingSources={};
 if(m.sourcing)for(const unit of ["bean-input","water-input"])openingSources[unit]=m.world.resource("market","reserve-"+unit).amount+m.world.resource("market","accessible-"+unit).amount;
 for(const o of spec.outages)if(m.world.condition("market",o.condition)?.value!==true)throw Error("Unavailable experiment outage condition: "+o.condition);
 const changes=spec.outages.flatMap(o=>[{at:o.from,condition:o.condition,value:false},{at:o.until,condition:o.condition,value:true}]).sort((a,b)=>cmp(a.at,b.at)||cmp(a.condition,b.condition));
 const points=[...new Set([0n,...spec.checkpoints,...changes.map(c=>c.at),...(restoreAt===null?[]:[restoreAt])])].sort(cmp);
 const samples=[],interventions=[],execution={units:0,activations:0,clockJumps:0,commits:0};
 let previous=null;
 for(const at of points){
  const x=advance(m,at,budget);for(const k of Object.keys(execution))execution[k]+=x[k];
  // Interventions occur AFTER all activations at this tick. They affect
  // subsequent ticks only; no retroactive missed-cycle compensation.
  for(const c of changes.filter(c=>c.at===at)){
   const e=m.world.setCondition({region:"market",id:c.condition,value:c.value,reason:"Experiment "+spec.id+" "+(c.value?"restore ":"interrupt ")+c.condition});
   interventions.push({...c,event:e.id});
  }
  if(at===restoreAt)m=restoreMarket(m,spec.market,trace);
  if(at!==0n&&!spec.checkpoints.includes(at))continue;
  const summary=m.summary(),measurement=measureReferenceMarket({events:m.world.events(),summary,config:m.config,openingSources});
  if(!measurement.reconciled)throw Error("Experiment conservation mismatch at "+at+": "+spec.id);
  samples.push({at,summary,measurement,interval:previous===null?null:intervalMeasurement(previous,measurement)});
  previous=measurement;
 }
 return {version:1,spec,openingSources,interventions,samples,execution,learning:m.learningSummary(),...(diagnostics?{diagnostics:{version:1,...(diagnostics==="recovery"?{mode:"recovery"}:{}),traces}}:{}),final:{world:m.world.checkpoint(),scheduler:m.scheduler.checkpoint()}};
}
function compareExperiments(a,b){
 if(a.samples.length!==b.samples.length||a.samples.some((s,i)=>s.at!==b.samples[i].at))throw Error("Incompatible experiment sample times");
 return {control:a.spec.id,variant:b.spec.id,rows:a.samples.map((s,i)=>{
  const x=s.measurement,y=b.samples[i].measurement;
  return {at:s.at,fulfilled:y.requirements.fulfilled-x.requirements.fulfilled,unmet:y.requirements.unmet-x.requirements.unmet,settled:(y.settlements.settled??0)-(x.settlements.settled??0),notesTransferred:y.monetary.transferred-x.monetary.transferred,productionCompleted:y.production.completed-x.production.completed,extractionCompleted:y.extraction.completed-x.extraction.completed,restCompleted:y.recovery.completed-x.recovery.completed,...(x.arrangedSupply||y.arrangedSupply?{arrangedSupply:Object.fromEntries(["advanced","returned","unreturned","defaulted"].map(k=>[k,(y.arrangedSupply?.[k]??0)-(x.arrangedSupply?.[k]??0)]))}:{})};
 })};
}
function referenceExperimentSuite({checkpoints=[4n,12n,24n,36n],disruption={from:12n,until:24n}}={}){
 const base={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true};
 return [
  {id:"finite-standing",market:base,checkpoints},
  {id:"renewable-standing",market:{...base,renewable:true},checkpoints},
  {id:"renewable-motivated",market:{...base,renewable:true,extractionChoice:true},checkpoints},
  {id:"renewable-learning",market:{...base,renewable:true,extractionChoice:true,productionLearning:true,learning:true},checkpoints},
  {id:"renewable-threshold-rest",market:{...base,renewable:true,extractionChoice:true,productionLearning:true,learning:true,effort:true},checkpoints},
  {id:"renewable-valued-rest",market:{...base,renewable:true,extractionChoice:true,productionLearning:true,learning:true,effort:true,effortChoice:true},checkpoints},
  ...(disruption===null?[]:[{id:"renewable-valued-rest-outage",market:{...base,renewable:true,extractionChoice:true,productionLearning:true,learning:true,effort:true,effortChoice:true},checkpoints,outages:[{condition:"speech",...disruption}]}])
 ];
}
// B6 candidate matrix: independent policy changes and explicit positive
// controls. The suite does not prescribe any economic output target.
function prospectiveExperimentSuite({checkpoints=[4n,8n,12n,18n],disruption={from:6n,until:12n},supply=false,importance=false,readiness=false,stagedExtraction=false,contactTimedExtraction=false,terminalServiceExtraction=false}={}){
 if(typeof terminalServiceExtraction!=="boolean"||terminalServiceExtraction&&!contactTimedExtraction)throw Error("Invalid terminal service matrix option");
 if(typeof contactTimedExtraction!=="boolean"||contactTimedExtraction&&!stagedExtraction)throw Error("Invalid contact-timed extraction matrix option");
 if(typeof stagedExtraction!=="boolean"||stagedExtraction&&!readiness)throw Error("Invalid staged extraction matrix option");
 if(typeof readiness!=="boolean"||readiness&&!importance||typeof importance!=="boolean"||importance&&!supply||typeof supply!=="boolean")throw Error("Invalid supply matrix option");
 const base={productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,renewable:true,prospectiveService:true,rotatedEncounters:true,productionKnowledge:true};
 const standing={...base,contingentSupply:true,contingentPrior:true,extendedNegotiationHorizon:true};
 const motivated={...base,extractionChoice:true};
 const specs=[],comparisons=[];
 function add(id,market,outages=[]){specs.push(normalizeExperiment({id,market,checkpoints,outages}));return market}
 function pair(control,variant,policy){comparisons.push({control,variant,policy})}
 add("standing-rotated-prior",standing);
 add("motivated-rotated-prior",{...standing,extractionChoice:true});
 pair("standing-rotated-prior","motivated-rotated-prior","motivated-extraction");
 add("standing-rotated-observed",{...standing,contingentPrior:false});
 add("motivated-rotated-observed",{...standing,contingentPrior:false,extractionChoice:true});
 pair("standing-rotated-observed","standing-rotated-prior","contingent-contact-prior");
 pair("motivated-rotated-observed","motivated-rotated-prior","contingent-contact-prior");
 pair("standing-rotated-observed","motivated-rotated-observed","motivated-extraction");
 add("motivated-legacy",motivated);
 const physical=add("motivated-physical",{...motivated,physicalPurchaseForecast:true});
 pair("motivated-legacy","motivated-physical","physical-receipt");
 const observed=add("motivated-observed",{...physical,observedPurchaseForecast:true});
 pair("motivated-physical","motivated-observed","observed-contact-and-exchange");
 const prior=add("motivated-prior",{...observed,purchaseContactPrior:true});
 pair("motivated-observed","motivated-prior","ordinary-contact-prior");
 const long=add("motivated-long",{...prior,extendedExtractionHorizon:true});
 pair("motivated-prior","motivated-long","extraction-horizon");
 const chain=add("motivated-chain",{...long,contingentExtraction:true});
 pair("motivated-long","motivated-chain","contingent-extraction");
 const remembered=add("motivated-remembered",{...chain,rememberedProduction:true});
 pair("motivated-chain","motivated-remembered","remembered-capability");
 const directed=add("motivated-directed",{...remembered,activeContactSearch:true});
 pair("motivated-remembered","motivated-directed","directed-acquisition");
 const contextual=add("motivated-contextual",{...directed,contextualPreferences:true});
 pair("motivated-directed","motivated-contextual","contextual-downside");
 if(disruption!==null){
  add("motivated-contextual-outage",contextual,[{condition:"speech",...disruption}]);
  pair("motivated-contextual","motivated-contextual-outage","speech-disruption");
 }
 if(supply){
  const funded=add("motivated-staged",{...directed,stagedSupply:true});
  pair("motivated-directed","motivated-staged","staged-supply");
  const fundedContextual=add("motivated-contextual-staged",{...contextual,stagedSupply:true});
  pair("motivated-contextual","motivated-contextual-staged","staged-supply");
  pair("motivated-staged","motivated-contextual-staged","contextual-downside");
  add("motivated-capacity",{...contextual,capacitySufficient:true});
  pair("motivated-contextual","motivated-capacity","capacity-control");
  add("motivated-capacity-staged",{...fundedContextual,capacitySufficient:true});
  pair("motivated-contextual-staged","motivated-capacity-staged","capacity-control");
  pair("motivated-capacity","motivated-capacity-staged","staged-supply");
 }
 if(importance){
  const funded={...directed,stagedSupply:true};
  const priority=add("motivated-staged-importance",{...funded,contextualImportance:true});
  pair("motivated-staged","motivated-staged-importance","contextual-importance");
  add("motivated-contextual-staged-importance",{...priority,contextualPreferences:true});
  pair("motivated-contextual-staged","motivated-contextual-staged-importance","contextual-importance");
  pair("motivated-staged-importance","motivated-contextual-staged-importance","contextual-downside");
  add("motivated-capacity-staged-importance",{...priority,contextualPreferences:true,capacitySufficient:true});
  pair("motivated-capacity-staged","motivated-capacity-staged-importance","contextual-importance");
  pair("motivated-contextual-staged-importance","motivated-capacity-staged-importance","capacity-control");
 }
 if(readiness){
  const controls=["motivated-staged-importance","motivated-contextual-staged-importance","motivated-capacity-staged-importance"];
  for(const control of controls){
   const market=specs.find(s=>s.id===control).market,variant=control+"-readiness";
   add(variant,{...market,commitmentReadiness:true});pair(control,variant,"commitment-readiness");
  }
  // A separate reference stress control interrupts communication after
  // the tick-six funding opportunity and through its return window.
  // Keep this intervention fixed across longer horizons.
  if(disruption!==null&&checkpoints.at(-1)>=12n){
   const control="motivated-staged-importance-readiness",market=specs.find(s=>s.id===control).market,variant=control+"-outage";
   add(variant,market,[{condition:"speech",from:8n,until:12n}]);
   pair(control,variant,"funded-return-disruption");
  }
 }
 if(stagedExtraction){
  const controls=["motivated-staged-importance","motivated-staged-importance-readiness","motivated-contextual-staged-importance-readiness","motivated-capacity-staged-importance-readiness","motivated-staged-importance-readiness-outage"];
  for(const control of controls){
   const spec=specs.find(s=>s.id===control);if(!spec)continue;
   add(control+"-recovery",{...spec.market,stagedExtraction:true},spec.outages);pair(control,control+"-recovery","staged-extraction-forecast");
  }
  if(specs.some(s=>s.id==="motivated-staged-importance-readiness-outage-recovery"))pair("motivated-staged-importance-readiness-recovery","motivated-staged-importance-readiness-outage-recovery","funded-return-disruption");
 }
 if(contactTimedExtraction){
  const controls=specs.filter(s=>s.market.stagedExtraction);
  for(const spec of controls){const id=spec.id+"-contact-timed";add(id,{...spec.market,contactTimedExtraction:true},spec.outages);pair(spec.id,id,"contact-timed-extraction");}
  if(specs.some(s=>s.id==="motivated-staged-importance-readiness-outage-recovery-contact-timed"))pair("motivated-staged-importance-readiness-recovery-contact-timed","motivated-staged-importance-readiness-outage-recovery-contact-timed","funded-return-disruption");
 }
 if(terminalServiceExtraction){
  const controls=specs.filter(s=>s.market.contactTimedExtraction);
  for(const spec of controls){const id=spec.id+"-terminal";add(id,{...spec.market,terminalServiceExtraction:true},spec.outages);pair(spec.id,id,"terminal-service-extraction");}
  if(specs.some(s=>s.id==="motivated-staged-importance-readiness-outage-recovery-contact-timed-terminal"))pair("motivated-staged-importance-readiness-recovery-contact-timed-terminal","motivated-staged-importance-readiness-outage-recovery-contact-timed-terminal","funded-return-disruption");
 }
 // Return the public raw experiment schema, not the normalized version
 // field, because runMarketExperiment normalizes at its own boundary.
 return {specs:specs.map(({version,...spec})=>spec),comparisons};
}
function compareProspectiveExperiments(matrix,runs){
 if(!Array.isArray(matrix?.comparisons)||!Array.isArray(runs))throw Error("Invalid prospective comparison matrix");
 const byId=new Map(runs.map(r=>[r.spec.id,r]));
 if(byId.size!==runs.length)throw Error("Duplicate prospective experiment result");
 return matrix.comparisons.filter(p=>byId.has(p.control)&&byId.has(p.variant)).map(p=>({...compareExperiments(byId.get(p.control),byId.get(p.variant)),policy:p.policy}));
}
export {normalizeExperiment,runMarketExperiment,compareExperiments,referenceExperimentSuite,prospectiveExperimentSuite,compareProspectiveExperiments};
