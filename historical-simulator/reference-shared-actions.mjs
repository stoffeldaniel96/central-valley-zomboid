// Narrow first mapping: COGR local speech -> HE's existing semantic-utterance authority.
// Does not simulate acoustic delivery, comprehension, a request lifecycle, or language.
import {createBindingRegistry} from "./model-bindings.mjs";
import {compileActionContracts} from "./action-contracts.mjs";
import {commitSemanticUtterance} from "./subjective-history.mjs";
const speech="cogr.common-person/concept/speak-action";
const meanings=Object.freeze(Object.fromEntries(["request","refusal","accept","acknowledge"].map(x=>["cogr.common-communication/concept/"+x,x])));
const parameters={actor:"quantity",recipient:"quantity",meaning:"id"};
const binding={id:"he.semantic.local-expression",version:1};
function registerReferenceSpeech(registry,world){
 registry.register({...binding,kind:"effect",authority:"commitSemanticUtterance",inputs:parameters,configuration:{meanings,received:null},run:({actor,recipient,meaning},{expectedRevision,time})=>{
  if(!Object.hasOwn(meanings,meaning)||world.revision!==expectedRevision||world.time!==time)throw Error("Invalid local expression boundary");
  return commitSemanticUtterance(world,{expectedRevision,actor,recipient,frame:{meaning:meanings[meaning],other:recipient,stance:"intention"},received:null});
 }});
}
function referenceSpeechContract(){
 return {version:1,action:speech,binding:{...binding},parameters:{...parameters},roles:{actor:"actor",target:"recipient"},conceptParameters:["meaning"],conceptValues:{meaning:Object.keys(meanings)},capabilities:["communication.speak_local"],fidelities:["reference-exact-person"],limitations:["legacy-meaning-token-projection","no-modeled-reception","no-acoustic-or-lexical-realization","no-resource-or-turn-taking-model"]};
}
function createReferenceActionRuntime({world,corpus,enabled=[speech]}){
 const registry=createBindingRegistry();registerReferenceSpeech(registry,world);registry.seal();
 return {registry,runtime:compileActionContracts({world,corpus,registry,contracts:[referenceSpeechContract()],enabled})};
}
export {registerReferenceSpeech,referenceSpeechContract,createReferenceActionRuntime};
