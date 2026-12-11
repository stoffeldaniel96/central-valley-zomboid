// R1E: coverage derived from actual resolved source and compiled registries.
// No per-actor scans; this is an explicit configuration-time/read-only query.
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const sortRows=rows=>rows.sort((a,b)=>cmp(a.id,b.id));
const evidence=()=>({reachable:null,witnessed:null,measured:null,empiricallyPlausible:null});
const lexical=k=>k==="lexeme"||k==="lexical-form"||k==="lexeme-class-link"||k==="utterance-template"||k.startsWith("language-");
function buildCoverageInventory({corpus,actionRuntime=null,bindingRegistry=null,modelProfiles=[],societalProfiles=[],opportunityRegistries=[],beliefProfiles=[]}){
 const contracts=new Map((actionRuntime?.definitions()??[]).map(c=>[c.action,c])),enabled=new Set(actionRuntime?.enabled()??[]);
 const lifecycles=(actionRuntime?.lifecycleDefinitions?.()??[]).map(p=>({...p,claims:(p.claims??[]).map(c=>({...c,quantity:String(c.quantity)}))}));
 const lifecycleActions=new Set(lifecycles.map(p=>p.action));
 const informationSchemas=sortRows(actionRuntime?.informationDefinitions?.()??[]).map(p=>({...p,execution:"configured",...evidence()}));
 const artifacts=corpus.artifacts(),actionIds=new Set(corpus.actions().map(a=>a.id));
 const actions=corpus.actions().map(a=>({...a,declared:true,contract:contracts.get(a.id)??null,executable:contracts.has(a.id),executionMode:contracts.has(a.id)?lifecycleActions.has(a.id)?"scheduled-sustained":"instant":null,enabled:enabled.has(a.id),status:!contracts.has(a.id)?"unbound":enabled.has(a.id)?"bound-enabled":"bound-disabled",...evidence()}));
 const concepts=artifacts.filter(a=>a.kind==="concept").map(a=>({id:a.id,specializes:a.specializes,dependencies:a.dependencies,action:actionIds.has(a.id),tier:"B",recognized:true,...evidence()}));
 const passiveArtifacts=artifacts.filter(a=>a.kind!=="concept").map(a=>({id:a.id,kind:a.kind,schemaVersion:a.schemaVersion,dependencies:a.dependencies,status:["action-capability-map","intended-action"].includes(a.kind)?"indexed-source-metadata":"retained-passive",lexicalOrLanguage:lexical(a.kind)}));
 const models=[],capabilities=[],domains=[],offers=[],operators=[],opportunities=[];
 for(let i=0;i<modelProfiles.length;i++){
  const profile=modelProfiles[i].definition();for(const c of profile.external)capabilities.push({...c,profile:i,owner:null});
  for(const m of profile.models){models.push({id:m.id,version:m.version,profile:i,requires:m.requires,provides:m.provides.map(c=>c.id),rules:m.rules,execution:"compiled",...evidence()});for(const c of m.provides)capabilities.push({...c,profile:i,owner:m.id})}
 }
 for(let i=0;i<societalProfiles.length;i++){
  const p=societalProfiles[i],names=new Set();for(const t of p.templates){offers.push({id:t.id,profile:i,operator:t.provider,domain:p.offerDomains?.[t.id]??null,...evidence()});if(p.offerDomains?.[t.id])names.add(p.offerDomains[t.id])}
  for(const id of p.domainIds??names)domains.push({id,profile:i,execution:"compiled",...evidence()});
  for(const op of p.providers)operators.push({id:op.id,profile:i,kind:"societal-provider",...evidence()});
 }
 for(let i=0;i<opportunityRegistries.length;i++)for(const p of opportunityRegistries[i].definitions())opportunities.push({...p,profile:i,...evidence()});
 const beliefs=beliefProfiles.map(p=>{const d=p.configuration();return {id:d.id,version:d.version,policy:{halfLife:String(d.halfLife),maximumAge:String(d.maximumAge),minimumSupport:String(d.minimumSupport),minimumMargin:String(d.minimumMargin),maxLineages:d.maxLineages,combination:d.combination},predicates:d.predicates.map(x=>({...x,...evidence()})),sources:d.sources.map(({configuration,...x})=>({...x,configurationFingerprint:encodeCheckpoint(configuration),...evidence()}))}}).sort((a,b)=>cmp(a.id,b.id));
 const bindings=bindingRegistry?.definitions()??[];
 const affordances=sortRows(actions.flatMap(a=>a.contract?.affordance?[{...a.contract.affordance,action:a.id,timing:a.contract.timing,enabled:a.enabled,...evidence()}]:[]));
 const opportunityMeasurements=opportunityRegistries.flatMap((p,profile)=>typeof p.semanticCoverage==="function"?[{profile,...p.semanticCoverage()}]:[]);
 return {kind:"he-coverage-inventory",version:1,corpus:corpus.pin(),scope:{modelProfiles:modelProfiles.length,societalProfiles:societalProfiles.length,opportunityRegistries:opportunityRegistries.length,beliefProfiles:beliefs.length,actionRuntime:actionRuntime!==null,bindingRegistry:bindingRegistry!==null,runEvidence:opportunityMeasurements.some(p=>p.rows.length)?"scoped-opportunity-assessments":opportunityMeasurements.some(p=>p.enabled)?"measurement-enabled-no-assessments":"not-examined",tierA:"not-resolved"},summary:{concepts:concepts.length,actions:actions.length,executableActions:actions.filter(a=>a.executable).length,enabledExecutableActions:actions.filter(a=>a.executable&&a.enabled).length,unboundActions:actions.filter(a=>!a.executable).length,passiveArtifacts:passiveArtifacts.length,bindings:bindings.length,models:models.length,domains:domains.length,affordances:affordances.length,sustainedActions:lifecycles.length,informationSchemas:informationSchemas.length,beliefPredicates:beliefs.reduce((n,b)=>n+b.predicates.length,0),beliefSources:beliefs.reduce((n,b)=>n+b.sources.length,0)},concepts,actions,passiveArtifacts,bindings,affordances,lifecycles,informationSchemas,beliefs,opportunityMeasurements,models:sortRows(models),capabilities:sortRows(capabilities),domains:sortRows(domains),offers:sortRows(offers),operators:sortRows(operators),opportunities:sortRows(opportunities)};
}
export {buildCoverageInventory};
