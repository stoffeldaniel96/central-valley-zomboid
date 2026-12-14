// Recurrent navigation cognition uses configured actor-known route topics,
// not a global oracle. Prospective recall never exposes candidate contents.
import {installCognitiveCycle} from "./cognitive-cycle.mjs";
import {navigationReportMemory,recalledNavigationBelief} from "./navigation-memory.mjs";
import {navigationBeliefPredicate} from "./navigation-beliefs.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0,clone=x=>structuredClone(x),token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
const event=(w,id)=>w.events(id-1,1)[0],links=ids=>[...new Set(ids)].sort(cmp);
const summary=r=>({status:r.status,value:r.value,scores:clone(r.scores)});
const recalled="he.cognition.recall-navigation",admit="he.cognition.admit-recalled-navigation",evaluate="he.cognition.evaluate-navigation",revise="he.cognition.revise-navigation";
function navigationCognitionOperations({world,memory,beliefs}){
 if(!memory?.boundTo(world)||!beliefs?.boundTo(world))throw Error("Foreign navigation cognition authority");
 const mp=memory.configuration(),bp=beliefs.configuration(),b=bp.sources.find(s=>s.id===recalledNavigationBelief);
 if(!mp.bindings.some(s=>s.id===navigationReportMemory)||b?.predicate!==navigationBeliefPredicate||!same(b.configuration.memoryProfile,mp))throw Error("Incompatible navigation cognition profiles");
 const configuration={memory:mp,beliefs:bp};
 return [
  {id:recalled,version:1,configuration,execute({actor,input,expectedRevision}){
   const e=memory.recall({actor,binding:navigationReportMemory,cue:input.cue,expectedRevision});
   return {effect:e.id,status:e.evidence.typedMemory.status};
  },verify({world,actor,input,result}){
   if(result.effect===null)return false;
   const e=event(world,result.effect),r=e?.evidence?.typedMemory;
   if(e?.activityId!=="shared.typed-memory.v1"||r?.profile!==mp.id||r.kind!=="retrieve"||r.actor!==actor||r.binding!==navigationReportMemory||!same(r.cue,input.cue)||r.status!==result.status||!!e.assessment!==(r.selected===null))return false;
   if(result.status==="selected"){memory.projectRecall(actor,e.id);return true}
   return ["no-match","below-threshold","ambiguous"].includes(result.status)&&r.selected===null;
  }},
  {id:admit,version:1,configuration,execute({actor,input,expectedRevision}){
   const r=beliefs.ingest({actor,binding:recalledNavigationBelief,sourceEvent:input.recall,expectedRevision});
   return {effect:r.event?.id??null,status:r.status};
  },verify({world,actor,input,result}){
   const r=memory.readRecall(actor,input.recall);
   if(r.binding!==navigationReportMemory||r.content.observer===null)return false;
   if(result.effect===null)return ["duplicate-origin","conflicting-origin","superseded-observation","lineage-limit"].includes(result.status);
   const e=event(world,result.effect),b=e?.evidence?.beliefEvidence;
   return result.status==="ingested"&&e?.activityId==="shared.belief-evidence.v1"&&e.assessment&&b?.profile===bp.id&&b.kind==="ingest"&&b.actor===actor&&b.binding===recalledNavigationBelief&&b.sourceEvent===input.recall;
  }},
  {id:evaluate,version:1,configuration,execute({actor,input,expectedRevision}){
   const e=beliefs.evaluate({actor,predicate:navigationBeliefPredicate,subject:input.subject,expectedRevision});
   return {effect:e.id,status:e.evidence.beliefEvaluation.result.status};
  },verify({world,actor,input,result}){
   if(result.effect===null)return false;
   const e=event(world,result.effect),b=e?.evidence?.beliefEvaluation,r=b?.result;
   return e?.activityId==="shared.belief-evaluation.v1"&&e.assessment&&b?.profile===bp.id&&r.actor===actor&&r.predicate===navigationBeliefPredicate&&same(r.subject,input.subject)&&r.status===result.status;
  }},
  {id:revise,version:1,configuration,execute({actor,input,expectedRevision}){
   const e=beliefs.revise({actor,...input,expectedRevision});if(!e)throw Error("Selected cognitive revision did not commit");
   return {effect:e.id,status:"revised"};
  },verify({world,actor,input,result}){
   if(result.effect===null)return false;
   const e=event(world,result.effect),r=e?.evidence?.beliefEvidence;
   return result.status==="revised"&&e?.activityId==="shared.belief-evidence.v1"&&e.assessment&&r?.profile===bp.id&&r.kind==="revise"&&r.actor===actor&&r.previous===input.evidence&&r.confidence===input.confidence&&r.retained===input.retained&&r.reason===input.reason&&same(r.contextEvents,input.contextEvents);
  }}
 ];
}
// Shared actor-facing discovery for periodic and sparse concern providers.
// The recall opportunity never reads the memory index prospectively.
function navigationTopicOffers({actor,subject,topic,revision,previous,allowRecallAdmission,memory,beliefs,maxRevisions=4}){
 const offers=[];
 const t={id:topic,subject};
   const r=beliefs.inspect({actor,predicate:navigationBeliefPredicate,subject,expectedRevision:revision}),causes=r.evidence.map(x=>x.eventId),view={topic:t.id,subject:clone(subject),belief:summary(r)};
   // Merely considering recall does not consult the memory index or expose
   // a prediction of what would be recalled. Cue is an authored known topic.
   offers.push({id:"recall."+t.id,operation:recalled,input:{cue:clone(subject)},view:clone(view),causes});
   if(r.evidence.length)offers.push({id:"evaluate."+t.id,operation:evaluate,input:{subject:clone(subject)},view:clone(view),causes});
   if(r.status==="contested"){
    const eligible=r.evidence.filter(e=>e.retained&&e.weight>0n).sort((a,b)=>cmp(b.weight,a.weight)||cmp(a.eventId,b.eventId)).slice(0,maxRevisions);
    for(const e of eligible){
     const contextEvents=r.evidence.filter(x=>x.eventId!==e.eventId&&x.retained&&x.weight>0n&&x.value!==e.value).map(x=>x.eventId).sort(cmp).slice(0,16);
     if(!contextEvents.length)continue;
     const input={evidence:e.eventId,confidence:0n,retained:false,reason:"modeled-reconsideration",contextEvents},p=beliefs.previewRevision({actor,...input,expectedRevision:revision});
     if(p.changed)offers.push({id:"revise."+t.id+"."+e.eventId,operation:revise,input,view:{...clone(view),considered:{value:e.value,confidence:e.confidence,weight:e.weight},after:summary(p.after)},causes:links([...causes,...contextEvents])});
    }
   }
   // The most recent selected successful recall can be considered once at
   // the next cadence. Declining admission is legitimate; new recall must
   // be selected to reopen the opportunity. Never expose hidden provenance.
   if(previous?.operation===recalled&&previous.result?.status==="selected"&&previous.result.effect!==null&&allowRecallAdmission&&previous.selected==="recall."+t.id){
    const r=memory.readRecall(actor,previous.result.effect),v=r.content;
    if(v.observer!==null&&Object.entries(subject).every(([k,x])=>v[k]===x))offers.push({id:"admit."+t.id,operation:admit,input:{recall:previous.result.effect},view:{...clone(view),recall:r},causes:links([...causes,previous.result.effect])});
   }
 return offers;
}
function installNavigationCognition(scheduler,{memory,beliefs,id,actor,topics,firstAt,every=1n,priority=4,seed=true,appraisalProfile,appraise,syncBudget=2048,maxRevisions=4}){
 const w=scheduler.world,operations=navigationCognitionOperations({world:w,memory,beliefs});
 if(!Array.isArray(topics)||!topics.length||topics.length>8||new Set(topics.map(t=>t?.id)).size!==topics.length||topics.some(t=>!exact(t,["id","subject"])||!token(t.id)||!exact(t.subject,["topologyVersion","edge","mode"])||Object.values(t.subject).some(v=>!token(v)))||new Set(topics.map(t=>encodeCheckpoint(canonical(t.subject)))).size!==topics.length||!token(appraisalProfile)||typeof appraise!=="function"||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||!Number.isSafeInteger(maxRevisions)||maxRevisions<0||maxRevisions>4)throw Error("Invalid navigation cognition profile");
 const ordered=clone(topics).sort((a,b)=>cmp(a.id,b.id)),modelProfile={id:appraisalProfile,version:1,kind:"navigation-cognition",topics:ordered,maxRevisions,syncBudget};
 function prepare(){const a=memory.sync({budget:syncBudget}),b=beliefs.sync({budget:syncBudget});return a.complete&&b.complete}
 function discover({at,revision,previous}){
  const offers=[];
  for(const t of ordered)offers.push(...navigationTopicOffers({actor,subject:t.subject,topic:t.id,revision,previous,allowRecallAdmission:previous!==null&&previous.at+every===at,memory,beliefs,maxRevisions}));
  return offers;
 }
 return installCognitiveCycle(scheduler,{id,actor,firstAt,every,priority,seed,operations,modelProfile,prepare,discover,appraise});
}
export {navigationCognitionOperations,navigationTopicOffers,installNavigationCognition};
