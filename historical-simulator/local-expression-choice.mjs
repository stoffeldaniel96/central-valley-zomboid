// Reusable exact-person local expression choice adapter. Candidate projections
// are model hypotheses, not grants, effects, or predicted recipient awareness.
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {validateActionContext,projectSharedAction} from "./shared-semantic-evidence.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
const speech="cogr.common-person/concept/speak-action";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const eid=x=>Number.isSafeInteger(x)&&x>0,clone=x=>structuredClone(x);
const living=new Set(["susceptible","resistant","incubating","ill"]);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function createLocalExpressionChoice({world,runtime,observe,measure=false}){
 if(!runtime?.boundTo(world)||typeof observe!=="function")throw Error("Invalid local expression choice binding");
 const registry=createOpportunityRegistry({semanticGate:createSemanticOpportunityGate({runtime,observe,measure})});
 registry.register({id:"local.expression",discover:({actor,context})=>{
  const choices=[],roots=Object.create(null),actions=[],semanticActions=Object.create(null);
  for(const c of context.candidates){
   choices.push({id:c.id,costs:clone(c.costs)});roots[c.id]=c.id;
   actions.push({id:c.id,ticks:c.ticks,requires:[],minimum:clone(c.costs),delta:clone(c.delta),...(c.successBps===undefined?{}:{successBps:c.successBps})});
   semanticActions[c.id]={action:speech,inputs:{actor,recipient:c.recipient,meaning:c.meaning},fidelity:"reference-exact-person"};
  }
  return {choices,roots,actions,semanticActions};
 },execute(){throw Error("Local expression requires shared semantic dispatch")}});
 function choose({actor,expectedRevision,topic,phase,initial,metrics,resources,motivation,limits,candidates,causes=[]}){
  if(world.revision!==expectedRevision||!token(topic)||!token(phase)||!Array.isArray(candidates)||!candidates.length||candidates.length>32||!Array.isArray(causes)||causes.length>64||causes.some(id=>!eid(id)||id>world.eventCount))throw Error("Invalid expression decision boundary");
  const person=world.locate(actor);
  if(person.template!=="human"||!living.has(person.state))throw Error("Ineligible expression decision actor");
  const ids=new Set();
  for(const c of candidates){
   if(!token(c?.id)||ids.has(c.id)||typeof c.recipient!=="bigint"||c.recipient===actor||c.recipient<0n||c.recipient>=world.total||typeof c.meaning!=="string"||!Number.isSafeInteger(c.ticks)||c.ticks<1||!c.costs||!c.delta)throw Error("Invalid local expression candidate");
   ids.add(c.id);
  }
  const time=world.time,opening={actor,at:time,revision:expectedRevision,quantities:clone(initial)},subject={template:person.template,state:person.state,tags:["scope:individual-choice"]};
  const contextEvents=validateActionContext(world,actor,causes),actionContextEvents=Object.create(null);
  for(const c of candidates)if(c.contextEvents!==undefined)actionContextEvents[c.id]=validateActionContext(world,actor,c.contextEvents);
  const alternativeCauses=[...new Set(Object.values(actionContextEvents).flat())];
  if(new Set([...contextEvents,...alternativeCauses]).size>64)throw Error("Expression decision context limit");
  const composed=registry.compose({world,actor,initial,metrics,context:{candidates},...(contextEvents.length?{contextEvents}:{}),...(alternativeCauses.length?{actionContextEvents}:{})});
  const decision=rankIndividualChoices({...composed,actor,subject,opening,resources,motivation,limits,explain:false});
  composed.reportSemanticDecision(decision);
  if(world.revision!==expectedRevision||world.time!==time)throw Error("Expression decision mutated world");
  const result=decision.selected===null?null:composed.dispatch({decision,expectedRevision});
  const effect=result?.status==="dispatched"?result.result?.id:null,start=result?.status==="started"?result.result?.startEvent:null;
  if(effect!==null&&effect!==undefined&&!eid(effect)||start!==null&&start!==undefined&&!eid(start))throw Error("Invalid expression result provenance");
  // Record actual selected assessment after dispatch, with causal links to
  // input observations and the returned start/effect. Not a second effect.
  const evidence={version:1,topic,phase,actor,at:time,contextEvents,proposals:clone(candidates),opening,subject,resources:clone(resources),motivation:clone(motivation),limits:clone(limits),graph:clone(composed.graph),choices:clone(composed.choices),semanticAssessments:clone(composed.semanticAssessments),decision:clone(decision),dispatchStatus:result?.status??"not-selected",expression:effect??null,startEvent:start??null};
  const p=world.locate(actor),record=world.recordAssessment({expectedRevision:world.revision,region:p.region,activityId:"shared.local-expression-decision.v1",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled local expression choice",causes:[...new Set([...causes,...alternativeCauses,...[effect,start].filter(eid)])].sort((a,b)=>a-b),evidence:{localExpressionDecision:evidence}});
  return {decision,record,result,expression:effect??null,startEvent:start??null};
 }
 return Object.freeze({choose,definitions:()=>registry.definitions(),semanticCoverage:()=>registry.semanticCoverage(),coverage:()=>registry.semanticCoverage()});
}
// Re-run the exact recorded bounded ranking input without performing an
// action or re-observing the world. This verifies the configured appraisal,
// not the empirical truth of a candidate's hypothetical outcomes.
function replayLocalExpressionDecision(world,eventId){
 if(!eid(eventId)||eventId>world.eventCount)throw Error("Invalid local expression decision query");
 const e=world.events(eventId-1,1)[0],d=e?.evidence?.localExpressionDecision;
 if(e?.id!==eventId||e.kind!=="activity"||e.activityId!=="shared.local-expression-decision.v1"||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||!d||d.version!==1||e.ranges[0].start!==d.actor||e.ranges[0].end!==d.actor+1n||d.at!==e.at||d.opening?.actor!==d.actor||d.opening.at!==e.at||!Array.isArray(d.proposals)||!Array.isArray(d.semanticAssessments))throw Error("Invalid committed local expression decision");
 const causes=validateActionContext(world,d.actor,d.contextEvents);
 const candidateContexts=new Map(d.proposals.map(p=>[p.id,p.contextEvents===undefined?[]:validateActionContext(world,d.actor,p.contextEvents)]));
 const allCauses=[...new Set([...causes,...[...candidateContexts.values()].flat()])];
 if(allCauses.some(id=>id>=eventId||!e.causes.includes(id)))throw Error("Invalid expression decision context chronology");
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
 const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
 const decision=rankIndividualChoices({actor:d.actor,subject:d.subject,opening:d.opening,resources:d.resources,motivation:d.motivation,limits:d.limits,choices:d.choices,graph:d.graph});
 if(!same(decision,d.decision))throw Error("Recorded local expression ranking does not reproduce");
 if(d.expression!==null){
  const proof=projectSharedAction(world,d.expression),p=d.proposals.find(p=>p.id===decision.selected);
  if(!p||!proof||proof.at!==e.at||d.expression>=eventId||!e.causes.includes(d.expression)||proof.evidence.action!==speech||proof.evidence.actor!==d.actor||proof.evidence.parameters.recipient!==p.recipient||proof.evidence.parameters.meaning!==p.meaning||!same(proof.evidence.contextEvents??[],[...new Set([...causes,...(candidateContexts.get(p.id)??[])])].sort((a,b)=>a-b))||d.dispatchStatus!=="dispatched"||d.startEvent!==null)throw Error("Recorded selected expression witness mismatch");
 }else if(d.startEvent!==null){
  const start=world.events(d.startEvent-1,1)[0],l=start?.evidence?.actionLifecycle,p=d.proposals.find(p=>p.id===decision.selected);
  if(!p||start?.id!==d.startEvent||d.startEvent>=eventId||!e.causes.includes(d.startEvent)||start.at!==e.at||l?.phase!=="started"||l.actor!==d.actor||l.action!==speech||l.parameters?.recipient!==p.recipient||l.parameters?.meaning!==p.meaning||d.dispatchStatus!=="started")throw Error("Recorded expression start witness mismatch");
 }else if(d.dispatchStatus!==(decision.selected===null?"not-selected":"blocked"))throw Error("Invalid local expression dispatch record");
 return {classification:"reproduced-recorded-appraisal",eventId,actor:d.actor,topic:d.topic,phase:d.phase,decision:clone(decision),expression:d.expression,startEvent:d.startEvent,limitations:["Hypothetical candidate effects are configured model estimates","Historical ranking replay does not re-observe or execute"]};
}
export {createLocalExpressionChoice,replayLocalExpressionDecision};
