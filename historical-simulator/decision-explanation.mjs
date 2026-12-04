// Read-only retrospective explanation of committed evaluations and actions.
// Exact replay verifies recorded ranking, not subjective consciousness.
// Unrecorded reasoning remains a hypothesis; never retrofit world history.
import {rankIndividualChoices} from "./individual-decision.mjs";
import {projectPsychologicalAppraisal} from "./psychological-evidence.mjs";
import {projectOccurrence} from "./history-model.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const integer=x=>Number.isSafeInteger(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const equal=(a,b)=>{
 if(a===b)return true;if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
};
const short=(x,max=200)=>typeof x==="string"&&x.trim()&&x.length<=max;
function eventAt(world,id){
 if(!integer(id)||id<1||id>world.eventCount)throw Error("Invalid explanation event");
 const e=world.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing explanation event");return e;
}
function involves(e,actor){return projectOccurrence(e).roles.some(r=>r.ranges.some(x=>x.start<=actor&&actor<x.end))}
function describe(e){const o=projectOccurrence(e);return {eventId:e.id,at:e.at,kind:o.kind,mechanism:o.mechanism.id,reason:o.reason??e.reason,causes:o.causes}}
function context(world,e,actor,budget){
 const queue=[...e.causes].sort(cmp),seen=new Set(),sources=[];
 while(queue.length&&sources.length<budget){
  const id=queue.shift();if(seen.has(id))continue;seen.add(id);
  if(id>=e.id)throw Error("Invalid retrospective causal order");
  const source=eventAt(world,id),appraisal=projectPsychologicalAppraisal(world,source,actor,{verify:true});sources.push({...describe(source),actorParticipation:involves(source,actor),...(appraisal?{appraisal}:{})});
  for(const parent of source.causes)if(!seen.has(parent))queue.push(parent);
 }
 return {sources:sources.sort((a,b)=>cmp(a.eventId,b.eventId)),complete:!queue.some(id=>!seen.has(id)),classification:"recorded-causal-predecessors-not-necessarily-known-to-actor"};
}
function validateInput(input,actor,e){
 if(input?.version!==1||input.actor!==actor||input.opening?.actor!==actor||input.opening.at!==e.at||!integer(input.opening.revision)||input.opening.revision<0||!Array.isArray(input.choices)||input.choices.length>64||input.choices.length>0&&(!input.limits||!integer(input.limits.maxNodes)||input.limits.maxNodes<1||input.limits.maxNodes>8192))throw Error("Invalid retrospective ranking boundary");
 return input.choices.length?input.choices.length*input.limits.maxNodes:1;
}
function replay(input){
 const {version,...args}=input;return rankIndividualChoices({...args,explain:true});
}
function compact(c){return {id:c.id,eligible:c.eligible,score:c.score,reason:c.reason??null,path:c.path.map(({reasoning,...step})=>step),after:c.after??null}}
function reasons(candidates,selected){
 const winner=candidates.find(c=>c.id===selected);
 return candidates.map(c=>{
  const detail=c.path.map(s=>({action:s.id,elapsed:s.elapsed,discount:s.discount,reachProbability:s.reachProbability,stepScore:s.score,...(s.reasoning?{forces:s.reasoning.forces,channels:Object.entries(s.reasoning.channelScores).sort(([a],[b])=>cmp(a,b)).map(([channel,delta])=>({channel,delta,weight:s.reasoning.policyWeights===null?1:s.reasoning.policyWeights[channel]??0,contribution:delta*(s.reasoning.policyWeights===null?1:s.reasoning.policyWeights[channel]??0)*s.discount*s.reachProbability})),discountedScore:s.reasoning.weightedScore}:{})}));
  return {id:c.id,eligible:c.eligible,score:c.score,reason:c.reason??null,comparison:c.id===selected?"selected":!c.eligible?"ineligible":winner?(winner.score===c.score?"equal-score-deterministic-order":"lower-ranked-score"):"no-selection",margin:winner&&c.eligible?winner.score-c.score:null,path:detail};
 });
}
function explainDecision(world,{eventId,actor,causalBudget=32,workBudget=65536,hypotheses=[],observedChoice}={}){
 if(!nat(actor)||!integer(causalBudget)||causalBudget<0||causalBudget>256||!integer(workBudget)||workBudget<0||workBudget>524288||!Array.isArray(hypotheses)||hypotheses.length>8||observedChoice!==undefined&&observedChoice!==null&&!short(observedChoice))throw Error("Invalid explanation query");
 const event=eventAt(world,eventId);if(!involves(event,actor))throw Error("Actor did not participate in explanation event");
 const appraisal=projectPsychologicalAppraisal(world,event,actor,{verify:true});
 const base={actor,event:describe(event),...(appraisal?{appraisal}:{}),boundary:{at:event.at,through:event.id-1},context:context(world,event,actor,causalBudget)};
 const d=event.evidence?.decision;
 if(d?.version===1&&d.actor===actor){
  if(d.at!==event.at||d.complete!==true||!short(d.policy)||!Array.isArray(d.candidates)||d.candidates.length>64||new Set(d.candidates.map(c=>c.id)).size!==d.candidates.length||d.candidates.some(c=>!short(c.id)||typeof c.eligible!=="boolean"||!Number.isFinite(c.score)||!Array.isArray(c.path))||d.observation?.actor!==actor||d.observation.at!==event.at||d.observation.anchor?.event!==null&&!event.causes.includes(d.observation.anchor?.event))throw Error("Invalid recorded decision evidence");
  const ranked=d.candidates.filter(c=>c.eligible).sort((a,b)=>b.score-a.score||cmp(a.id,b.id));
  if((ranked[0]?.id??null)!==d.selected)throw Error("Recorded decision ranking mismatch");
  if(hypotheses.length||observedChoice!==undefined)throw Error("Hypotheses cannot replace recorded evaluation");
  let status="recorded-ranking",detail=d.candidates,replayStatus="not-recorded";
  if(d.replay){
   const work=validateInput(d.replay,actor,event);
   if(d.replay.opening.revision!==d.observation.revision||Object.hasOwn(d.replay.opening.quantities,d.observation.field)&&d.replay.opening.quantities[d.observation.field]!==d.observation.value)throw Error("Recorded replay observation mismatch");
   if(work<=workBudget){
    const r=replay(d.replay);if(!r.complete||r.selected!==d.selected||!equal(r.candidates.map(compact),d.candidates.map(compact)))throw Error("Recorded decision replay mismatch");
    detail=r.candidates;status="verified-model-replay";replayStatus="verified";
   }else replayStatus="work-budget";
  }
  return {...base,classification:status,policy:d.policy,selected:d.selected,observation:structuredClone(d.observation),alternatives:reasons(detail,d.selected),replayStatus,limitations:["Model evaluation, not a verbatim thought or proof of conscious intent","Projected alternatives were not executed"]};
 }
 // No explicit recorded evaluation: do not infer agency from participation.
 // Caller-supplied hypotheses must name their assumptions and prior evidence.
 // A matching outcome does not establish the hypothesis as historical truth.
 let remaining=workBudget;const alternatives=[],ids=new Set();
 for(const h of hypotheses){
  if(!short(h?.id)||ids.has(h.id)||!Array.isArray(h.assumptions)||!h.assumptions.length||h.assumptions.length>32||h.assumptions.some(x=>!short(x,1000))||!Array.isArray(h.sourceEvents)||h.sourceEvents.length>64||h.sourceEvents.some(id=>!integer(id)||id<1||id>=event.id))throw Error("Invalid retrospective hypothesis");
  ids.add(h.id);const work=validateInput(h.input,actor,event),sources=[...new Set(h.sourceEvents)].sort(cmp).map(id=>({...describe(eventAt(world,id)),actorParticipation:involves(eventAt(world,id),actor)}));
  const row={id:h.id,classification:"hypothetical-reconstruction",assumptions:[...h.assumptions],sources};
  if(work>remaining){alternatives.push({...row,status:"work-budget"});continue}
  remaining-=work;const r=replay(h.input);
  alternatives.push({...row,status:r.complete?"evaluated":"incomplete",selected:r.selected,matchesInterpretedChoice:r.complete&&observedChoice!==undefined?r.selected===observedChoice:null,alternatives:reasons(r.candidates,r.selected)});
 }
 return {...base,classification:hypotheses.length?"retrospective-hypotheses":"recorded-occurrence-context-only",selected:null,interpretedChoice:observedChoice??null,interpretationSupplied:observedChoice!==undefined,hypotheses:alternatives,limitations:["No committed decision evaluation for this actor/event; participation does not establish intent","Hypotheses are conditional on supplied assumptions, not inferred memories or probabilities","Only pre-event evidence is eligible; causal sources do not imply awareness"]};
}
export {explainDecision};
