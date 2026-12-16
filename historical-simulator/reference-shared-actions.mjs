// Narrow first mapping: COGR local speech -> HE's existing semantic-utterance authority.
// Does not simulate acoustic delivery, comprehension, a request lifecycle, or language.
import {informationSchemas,reportMeaning} from "./information-payload.mjs";
import {createBindingRegistry} from "./model-bindings.mjs";
import {compileActionContracts} from "./action-contracts.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {commitSemanticUtterance} from "./subjective-history.mjs";
import {resolveCorpus,verifyCorpusPin} from "./shared-corpus.mjs";
import {observeAction,registerReferenceNavigationObservation,referenceNavigationObservationContract} from "./reference-navigation-action.mjs";
const speech="cogr.common-person/concept/speak-action";
const baseMeanings=Object.freeze(Object.fromEntries(["request","refusal","accept","acknowledge"].map(x=>["cogr.common-communication/concept/"+x,x])));
const parameters={actor:"quantity",recipient:"quantity",meaning:"id"};
const binding={id:"he.semantic.local-expression",version:1},speechReader={id:"he.semantic.local-expression-available",version:1};
const living=new Set(["susceptible","resistant","incubating","ill"]);
const meaningsFor=reports=>reports?{...baseMeanings,[reportMeaning]:"report"}:baseMeanings;
function registerReferenceSpeech(registry,world,{objectiveAvailability=false,informationReports=false,situatedReports=false,employmentExplanations=false}={}){
 const meanings=meaningsFor(informationReports);
 if(objectiveAvailability)registry.register({...speechReader,kind:"reader",authority:"reference.local-expression-availability",inputs:parameters,outputs:{available:"boolean"},run:({actor,recipient},{expectedRevision,time})=>{
  if(world.revision!==expectedRevision||world.time!==time)throw Error("Stale local expression reader");
  if(actor===recipient||actor>=world.total||recipient>=world.total)return {available:false};
  const a=world.locate(actor),b=world.locate(recipient);
  return {available:a.region===b.region&&[a,b].every(p=>p.template==="human"&&living.has(p.state))};
 }});
 registry.register({...binding,kind:"effect",authority:"commitSemanticUtterance",inputs:parameters,configuration:{meanings,received:null,...(informationReports?{informationSchemas:informationSchemas({situated:situatedReports,employment:employmentExplanations})}:{})},run:({actor,recipient,meaning},{expectedRevision,time,sharedAction=null})=>{
  if(!Object.hasOwn(meanings,meaning)||world.revision!==expectedRevision||world.time!==time)throw Error("Invalid local expression boundary");
  return commitSemanticUtterance(world,{expectedRevision,actor,recipient,frame:{meaning:meanings[meaning],other:recipient,stance:"intention"},received:null,sharedAction});
 }});
}
function referenceSpeechContract({projectionTicks=null,informationReports=false}={}){
 const meanings=meaningsFor(informationReports);
 return {version:projectionTicks===null?1:2,action:speech,binding:{...binding},parameters:{...parameters},roles:{actor:"actor",target:"recipient"},conceptParameters:["meaning"],conceptValues:{meaning:Object.keys(meanings)},capabilities:["communication.speak_local"],fidelities:["reference-exact-person"],limitations:["legacy-meaning-token-projection","no-modeled-reception","no-acoustic-or-lexical-realization","no-resource-or-turn-taking-model"],...(projectionTicks===null?{}:{affordance:{id:"he.semantic.local-expression",version:1,reader:{...speechReader}},timing:{effect:"instant",projectionMinTicks:projectionTicks,projectionMaxTicks:projectionTicks}})};
}
function createReferenceActionRuntime({world,corpus,discovery=null,actorKnowledge=null,semanticSha256=null,observationProjectionTicks=1,speechProjectionTicks=null,informationReports=false,situatedReports=false,employmentExplanations=false,enabled=discovery===null?[speech]:[speech,observeAction]}){
 if(typeof employmentExplanations!=="boolean"||employmentExplanations&&!informationReports||typeof situatedReports!=="boolean"||situatedReports&&!informationReports)throw Error("Invalid situated report configuration");
 if(typeof informationReports!=="boolean"||informationReports&&(!actorKnowledge||speechProjectionTicks===null))throw Error("Information reports require persistent actor knowledge and objective speech affordance");
 const registry=createBindingRegistry(),contracts=[referenceSpeechContract({projectionTicks:speechProjectionTicks,informationReports})];registerReferenceSpeech(registry,world,{objectiveAvailability:speechProjectionTicks!==null,informationReports,situatedReports,employmentExplanations});
 if(discovery!==null){registerReferenceNavigationObservation(registry,world,discovery);contracts.push(referenceNavigationObservationContract({projectionTicks:observationProjectionTicks}))}
 registry.seal();
 const runtime=compileActionContracts({world,corpus,registry,contracts,enabled,actorKnowledge,semanticSha256,situatedReports,employmentExplanations});
 return {registry,runtime:Object.freeze({...runtime,usesNavigationAuthorities:(knowledge,projection)=>knowledge===actorKnowledge&&projection===discovery})};
}
// A dormant configuration rule pins semantics and bindings in the existing
// scheduler checkpoint. It creates no activation and has no authority of its own.
const pinRule="shared.semantic.profile.v1";
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
async function installPinnedReferenceActions({scheduler,source,lock,discovery=null,knowledgeProfile=null,observationProjectionTicks=1,speechProjectionTicks=null,informationReports=false,enabled=discovery===null?[speech]:[speech,observeAction]}){
 const world=scheduler?.world;if(!world)throw Error("Shared semantic profile requires scheduler world");
 const corpus=await verifyCorpusPin(resolveCorpus(source),lock);
 const actorKnowledge=knowledgeProfile===null?null:new ActorSemanticKnowledge({...knowledgeProfile,world,corpus});
 const {registry,runtime}=createReferenceActionRuntime({world,corpus,discovery,enabled,actorKnowledge,semanticSha256:lock.semanticSha256,observationProjectionTicks,speechProjectionTicks,informationReports});
 const profile=canonical({version:1,source:corpus.pin(),semanticSha256:lock.semanticSha256,tierA:lock.tierA,contracts:runtime.definitions(),enabled:runtime.enabled(),bindings:registry.definitions(),...(actorKnowledge?{actorKnowledge:encodeCheckpoint(canonical(actorKnowledge.configuration()))}:{})});
 const fingerprint=JSON.stringify(profile);
 scheduler.register({id:pinRule,execute(){throw Error("Semantic configuration rule is not executable")},
  saveState:()=>JSON.parse(fingerprint),
  loadState:s=>{if(JSON.stringify(canonical(s))!==fingerprint)throw Error("Incompatible shared semantic profile")}});
 return {corpus,registry,runtime,actorKnowledge,profile:()=>JSON.parse(fingerprint)};
}
export {registerReferenceSpeech,referenceSpeechContract,createReferenceActionRuntime,installPinnedReferenceActions};
