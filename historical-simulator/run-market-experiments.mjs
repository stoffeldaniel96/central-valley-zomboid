// Native Node entry point. Reports diagnostics, not prices or calibrated targets.
import {runMarketExperiment,referenceExperimentSuite,compareExperiments,prospectiveExperimentSuite,compareProspectiveExperiments} from "./market-experiment.mjs";
const args=process.argv.slice(2);
if(args.includes("--help")){
 console.log("node historical-simulator/run-market-experiments.mjs [--suite=prospective|prospective-supply|prospective-context|prospective-commitment|prospective-recovery|prospective-contact-timed|prospective-terminal] [--horizon=36] [--scenario=renewable-valued-rest] [--budget=100] [--restore=12] [--service=prospective] [--diagnostics=decisions|recovery] [--pairing=rotated] [--knowledge=production] [--contingent=observed|prior] [--planning=6] [--purchase=physical|observed|prior] [--extraction=long|chain|remembered] [--contact=directed] [--preferences=contextual] [--importance=contextual] [--commitment=readiness] [--supply=staged] [--capacity=sufficient]");
 process.exit(0);
}
const options=new Map();
for(const arg of args){
 const match=/^--(suite|horizon|scenario|budget|restore|service|diagnostics|pairing|knowledge|contingent|planning|purchase|extraction|contact|preferences|supply|capacity|importance|commitment)=(.+)$/.exec(arg);
 if(!match||options.has(match[1]))throw Error("Invalid experiment CLI argument: "+arg);
 options.set(match[1],match[2]);
}
const count=(key,fallback)=>{
 const v=options.get(key);if(v===undefined)return fallback;
 if(!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))throw Error("Invalid "+key);
 return Number(v);
};
const horizon=BigInt(count("horizon",36));
if(horizon<4n||horizon>1000n)throw Error("Horizon must be 4..1000 ticks");
const checkpoints=[...new Set([horizon/4n,horizon/2n,3n*horizon/4n,horizon])];
const disruption={from:horizon/3n,until:2n*horizon/3n};
const budget=count("budget",Number.MAX_SAFE_INTEGER),restore=options.has("restore")?BigInt(count("restore",0)):null;
const suite=options.get("suite");
if(suite!==undefined&&!["prospective","prospective-supply","prospective-context","prospective-commitment","prospective-recovery","prospective-contact-timed","prospective-terminal"].includes(suite))throw Error("Unknown experiment suite");
if(suite&&["service","pairing","knowledge","contingent","planning","purchase","extraction","contact","preferences","supply","capacity","importance","commitment"].some(k=>options.has(k)))throw Error("Prospective suite pins policy controls; select a named scenario instead");
const matrix=suite?prospectiveExperimentSuite({checkpoints,disruption,supply:suite!=="prospective",importance:["prospective-context","prospective-commitment","prospective-recovery","prospective-contact-timed","prospective-terminal"].includes(suite),readiness:["prospective-commitment","prospective-recovery","prospective-contact-timed","prospective-terminal"].includes(suite),stagedExtraction:["prospective-recovery","prospective-contact-timed","prospective-terminal"].includes(suite),contactTimedExtraction:["prospective-contact-timed","prospective-terminal"].includes(suite),terminalServiceExtraction:suite==="prospective-terminal"}):null;
const scenario=options.get("scenario"),specs=(matrix?.specs??referenceExperimentSuite({checkpoints,disruption})).filter(s=>!scenario||s.id===scenario);
if(!specs.length)throw Error("Unknown experiment scenario: "+scenario);
const service=options.get("service");
if(service!==undefined&&service!=="prospective")throw Error("Unknown service accounting policy");
if(service)for(const spec of specs){spec.market.prospectiveService=true;spec.id+="-prospective-service"}
const diagnostics=options.get("diagnostics");
if(diagnostics!==undefined&&!["decisions","recovery"].includes(diagnostics))throw Error("Unknown diagnostics policy");
const pairing=options.get("pairing");
if(pairing!==undefined&&pairing!=="rotated")throw Error("Unknown encounter pairing policy");
if(pairing)for(const spec of specs){spec.market.rotatedEncounters=true;spec.id+="-rotated"}
const knowledge=options.get("knowledge");
if(knowledge!==undefined&&knowledge!=="production")throw Error("Unknown production knowledge policy");
if(knowledge)for(const spec of specs){spec.market.productionKnowledge=true;spec.id+="-know"}
const contingent=options.get("contingent");
if(contingent!==undefined&&!["observed","prior"].includes(contingent))throw Error("Unknown contingent supply policy");
if(contingent)for(const spec of specs){spec.market.productionKnowledge=true;spec.market.contingentSupply=true;spec.market.contingentPrior=contingent==="prior";spec.id+=contingent==="prior"?"-cp":"-co"}
const planning=options.get("planning");
if(planning!==undefined&&planning!=="6")throw Error("Unknown negotiation planning horizon");
if(planning)for(const spec of specs){spec.market.extendedNegotiationHorizon=true;spec.id+="-h6"}
const purchase=options.get("purchase");
if(purchase!==undefined&&!["physical","observed","prior"].includes(purchase))throw Error("Unknown purchase forecast policy");
if(purchase)for(const spec of specs){spec.market.physicalPurchaseForecast=true;if(purchase!=="physical"){spec.market.observedPurchaseForecast=true;spec.market.purchaseContactPrior=purchase==="prior"}spec.id+=purchase==="physical"?"-physical":purchase==="prior"?"-pp":"-po"}
const extraction=options.get("extraction");
if(extraction!==undefined&&!["long","chain","remembered"].includes(extraction))throw Error("Unknown extraction appraisal policy");
if(extraction)for(const spec of specs){spec.market.extendedExtractionHorizon=true;spec.market.contingentExtraction=extraction!=="long";if(extraction==="remembered"){spec.market.productionKnowledge=true;spec.market.rememberedProduction=true}spec.id+=extraction==="remembered"?"-xm":extraction==="chain"?"-xc":"-x8"}
const contact=options.get("contact");
if(contact!==undefined&&contact!=="directed")throw Error("Unknown market contact policy");
if(contact)for(const spec of specs){spec.market.activeContactSearch=true;spec.id+="-directed"}
const preferences=options.get("preferences");
if(preferences!==undefined&&preferences!=="contextual")throw Error("Unknown market preference policy");
if(preferences)for(const spec of specs){spec.market.contextualPreferences=true;spec.id+="-ctx"}
const supply=options.get("supply");
if(supply!==undefined&&supply!=="staged")throw Error("Unknown market supply policy");
if(supply)for(const spec of specs){spec.market.stagedSupply=true;spec.id+="-staged"}
const capacity=options.get("capacity");
if(capacity!==undefined&&capacity!=="sufficient")throw Error("Unknown capacity control");
if(capacity)for(const spec of specs){spec.market.capacitySufficient=true;spec.id+="-capacity"}
const importance=options.get("importance");
if(importance!==undefined&&importance!=="contextual")throw Error("Unknown contextual importance policy");
if(importance)for(const spec of specs){spec.market.contextualImportance=true;spec.id+="-importance"}
const commitment=options.get("commitment");
if(commitment!==undefined&&commitment!=="readiness")throw Error("Unknown commitment readiness policy");
if(commitment)for(const spec of specs){spec.market.commitmentReadiness=true;spec.id+="-readiness"}
const runs=[];
for(const spec of specs){
 console.error("Running "+spec.id+" through tick "+horizon);
 const result=runMarketExperiment(spec,{budget,restoreAt:restore,diagnostics:diagnostics==="recovery"?"recovery":diagnostics==="decisions"});
 // Full checkpoint is available through the library API, but excluded
 // from this compact diagnostic report (can be much larger than samples).
 const {final,...report}=result;runs.push(report);
 const m=report.samples.at(-1).measurement;
 console.error(spec.id+": fulfilled "+m.requirements.fulfilled+"/"+m.requirements.observed+", settled "+(m.settlements.settled??0)+", extraction "+m.extraction.completed+", production "+m.production.completed+", recovery "+m.recovery.completed);
}
const comparisons=matrix?compareProspectiveExperiments(matrix,runs):[];
if(!matrix)for(let i=1;i<runs.length;i++)comparisons.push(compareExperiments(runs[i-1],runs[i]));
console.log(JSON.stringify({version:1,encoding:"BigInt values use decimal strings; counts and rates use JSON numbers",horizon,checkpoints,runs,comparisons,...(matrix?{suite,comparisonMatrix:matrix.comparisons}: {})},(_,v)=>typeof v==="bigint"?v.toString():v,2));
