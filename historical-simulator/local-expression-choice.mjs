// Reusable exact-person local expression choice adapter. Candidate projections
// are model hypotheses, not grants, effects, or predicted recipient awareness.
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {validateActionContext} from "./shared-semantic-evidence.mjs";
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
  const contextEvents=validateActionContext(world,actor,causes);
  const composed=registry.compose({world,actor,initial,metrics,context:{candidates},...(contextEvents.length?{contextEvents}:{})});
  const decision=rankIndividualChoices({...composed,actor,subject,opening,resources,motivation,limits,explain:false});
  composed.reportSemanticDecision(decision);
  if(world.revision!==expectedRevision||world.time!==time)throw Error("Expression decision mutated world");
  const result=decision.selected===null?null:composed.dispatch({decision,expectedRevision});
  const effect=result?.status==="dispatched"?result.result?.id:null,start=result?.status==="started"?result.result?.startEvent:null;
  if(effect!==null&&effect!==undefined&&!eid(effect)||start!==null&&start!==undefined&&!eid(start))throw Error("Invalid expression result provenance");
  // Record actual selected assessment after dispatch, with causal links to
  // input observations and the returned start/effect. Not a second effect.
  const evidence={version:1,topic,phase,actor,at:time,contextEvents,opening,subject,resources:clone(resources),motivation:clone(motivation),limits:clone(limits),graph:clone(composed.graph),choices:clone(composed.choices),semanticAssessments:clone(composed.semanticAssessments),decision:clone(decision),dispatchStatus:result?.status??"not-selected",expression:effect??null,startEvent:start??null};
  const p=world.locate(actor),record=world.recordAssessment({expectedRevision:world.revision,region:p.region,activityId:"shared.local-expression-decision.v1",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled local expression choice",causes:[...new Set([...causes,...[effect,start].filter(eid)])].sort((a,b)=>a-b),evidence:{localExpressionDecision:evidence}});
  return {decision,record,result,expression:effect??null,startEvent:start??null};
 }
 return Object.freeze({choose,definitions:()=>registry.definitions(),semanticCoverage:()=>registry.semanticCoverage(),coverage:()=>registry.semanticCoverage()});
}
export {createLocalExpressionChoice};
