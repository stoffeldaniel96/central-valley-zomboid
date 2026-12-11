// Opt-in strict thought ingress. Uses the established subjective history
// authority; ordinary records remain compatible with legacy meaning tokens.
import {commitSubjectiveRecord} from "./subjective-history.mjs";
function createSharedThoughtWriter({world,corpus,actorKnowledge,semanticSha256=null}){
 if(!actorKnowledge?.boundTo(world)||!actorKnowledge.compatible(corpus)||!(semanticSha256===null||typeof semanticSha256==="string"&&/^[a-f0-9]{64}$/.test(semanticSha256)))throw Error("Invalid shared thought authority");
 const corpusRevision=corpus.pin().revision;
 return ({expectedRevision,actor,frame,confidence,source=null})=>{
  if(world.revision!==expectedRevision)throw Error("Stale shared thought");
  if(!corpus.recognizes(frame?.meaning))throw Error("Unrecognized thought concept");
  const evidence=actorKnowledge.evidence(actor,{knowledge:[frame.meaning]});
  if(!evidence.knowledge.has(frame.meaning))throw Error("Thought concept unknown to actor");
  return commitSubjectiveRecord(world,{expectedRevision,actor,kind:"thought",frame,confidence,source,sharedThought:{version:1,actor,meaning:frame.meaning,corpusRevision,semanticSha256,recognition:evidence.rows}});
 };
}
export {createSharedThoughtWriter};
