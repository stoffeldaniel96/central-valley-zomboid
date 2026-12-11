// Narrow first mapping: COGR local speech -> HE's existing semantic-utterance authority.
// Does not simulate acoustic delivery, comprehension, a request lifecycle, or language.
import {createBindingRegistry} from "./model-bindings.mjs";
import {compileActionContracts} from "./action-contracts.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {commitSemanticUtterance} from "./subjective-history.mjs";
import {resolveCorpus,verifyCorpusPin} from "./shared-corpus.mjs";
import {observeAction,registerReferenceNavigationObservation,referenceNavigationObservationContract} from "./reference-navigation-action.mjs";
const speech="cogr.common-person/concept/speak-action";
const meanings=Object.freeze(Object.fromEntries(["request","refusal","accept","acknowledge"].map(x=>["cogr.common-communication/concept/"+x,x])));
const parameters={actor:"quantity",recipient:"quantity",meaning:"id"};
const binding={id:"he.semantic.local-expression",version:1};
function registerReferenceSpeech(registry,world){
 registry.register({...binding,kind:"effect",authority:"commitSemanticUtterance",inputs:parameters,configuration:{meanings,received:null},run:({actor,recipient,meaning},{expectedRevision,time,sharedAction=null})=>{
  if(!Object.hasOwn(meanings,meaning)||world.revision!==expectedRevision||world.time!==time)throw Error("Invalid local expression boundary");
  return commitSemanticUtterance(world,{expectedRevision,actor,recipient,frame:{meaning:meanings[meaning],other:recipient,stance:"intention"},received:null,sharedAction});
 }});
}
function referenceSpeechContract(){
 return {version:1,action:speech,binding:{...binding},parameters:{...parameters},roles:{actor:"actor",target:"recipient"},conceptParameters:["meaning"],conceptValues:{meaning:Object.keys(meanings)},capabilities:["communication.speak_local"],fidelities:["reference-exact-person"],limitations:["legacy-meaning-token-projection","no-modeled-reception","no-acoustic-or-lexical-realization","no-resource-or-turn-taking-model"]};
}
function createReferenceActionRuntime({world,corpus,discovery=null,actorKnowledge=null,semanticSha256=null,observationProjectionTicks=1,enabled=discovery===null?[speech]:[speech,observeAction]}){
 const registry=createBindingRegistry(),contracts=[referenceSpeechContract()];registerReferenceSpeech(registry,world);
 if(discovery!==null){registerReferenceNavigationObservation(registry,world,discovery);contracts.push(referenceNavigationObservationContract({projectionTicks:observationProjectionTicks}))}
 registry.seal();return {registry,runtime:compileActionContracts({world,corpus,registry,contracts,enabled,actorKnowledge,semanticSha256})};
}
// A dormant configuration rule pins semantics and bindings in the existing
// scheduler checkpoint. It creates no activation and has no authority of its own.
const pinRule="shared.semantic.profile.v1";
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
async function installPinnedReferenceActions({scheduler,source,lock,discovery=null,knowledgeProfile=null,observationProjectionTicks=1,enabled=discovery===null?[speech]:[speech,observeAction]}){
 const world=scheduler?.world;if(!world)throw Error("Shared semantic profile requires scheduler world");
 const corpus=await verifyCorpusPin(resolveCorpus(source),lock);
 const actorKnowledge=knowledgeProfile===null?null:new ActorSemanticKnowledge({...knowledgeProfile,world,corpus});
 const {registry,runtime}=createReferenceActionRuntime({world,corpus,discovery,enabled,actorKnowledge,semanticSha256:lock.semanticSha256,observationProjectionTicks});
 const profile=canonical({version:1,source:corpus.pin(),semanticSha256:lock.semanticSha256,tierA:lock.tierA,contracts:runtime.definitions(),enabled:runtime.enabled(),bindings:registry.definitions(),...(actorKnowledge?{actorKnowledge:encodeCheckpoint(canonical(actorKnowledge.configuration()))}:{})});
 const fingerprint=JSON.stringify(profile);
 scheduler.register({id:pinRule,execute(){throw Error("Semantic configuration rule is not executable")},
  saveState:()=>JSON.parse(fingerprint),
  loadState:s=>{if(JSON.stringify(canonical(s))!==fingerprint)throw Error("Incompatible shared semantic profile")}});
 return {corpus,registry,runtime,actorKnowledge,profile:()=>JSON.parse(fingerprint)};
}
export {registerReferenceSpeech,referenceSpeechContract,createReferenceActionRuntime,installPinnedReferenceActions};
