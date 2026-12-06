// Bounded exact-person adapter over existing relationship and decision engines.
import {installIndividualDecision} from "./individual-decision.mjs";
import {commitSemanticContact} from "./relationship-reference.mjs";
import {validateDisposition,referenceInterpersonalPolicy,interpersonalOpening,interpretExpression} from "./interpersonal-model.mjs";
const U=1000000n,eligible=new Set(["susceptible","resistant","incubating"]);
const range=actor=>[{start:actor,end:actor+1n}];
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const sources=(...ids)=>[...new Set(ids.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
function directedTrustObservation({world,state,actor,other,time,expectedRevision}){
 if(!state.boundTo(world)||world.time!==time||world.revision!==expectedRevision)throw Error("Invalid directed observation boundary");
 const row=state.measure(actor,other),anchor=row?.anchors.trust??{value:0n,at:0n,event:null},trust=row?.values.trust??0n;
 // Offset is explicit because generic instrumental quantities are unsigned.
 return {model:state.configuration().id,field:"trustOffset",unit:"offset-micro-ratio",actor,other,at:time,revision:expectedRevision,value:trust+U,signedValue:trust,anchor:{...anchor,value:anchor.value+U}};
}
function registerDirectedTrustReader(registry,{id,world,state}){
 if(!state.boundTo(world))throw Error("Invalid directed reader binding");
 registry.register({id,version:1,kind:"reader",authority:"DirectedRelationshipState",inputs:{actor:"quantity",other:"quantity"},outputs:{value:"integer",anchorAt:"tick",anchorEvent:"quantity"},run:({actor,other},context)=>{
  const p=directedTrustObservation({world,state,actor,other,...context});return {value:p.signedValue,anchorAt:p.anchor.at,anchorEvent:BigInt(p.anchor.event??0)};
 }});
}
function installInterpersonalDecision(scheduler,{state,actor,other,firstAt,every,recipientDisposition,aware=true,intensity=U,syncBudget=2048,captureReplay=true},{rule="reference.interpersonal-decision",priority=4,seed=true}={}){
 const world=scheduler.world,disposition=validateDisposition(recipientDisposition);
 if(!state.boundTo(world)||typeof actor!=="bigint"||typeof other!=="bigint"||actor===other||[actor,other].some(a=>a<0n||a>=world.total||world.locate(a).template!=="human")||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||typeof aware!=="boolean"||typeof intensity!=="bigint"||intensity<0n||intensity>U)throw Error("Invalid interpersonal decision binding");
 const policy=referenceInterpersonalPolicy(),checkpointProfile=canonical({version:1,policy,projection:state.configuration(),actor,other,firstAt,every,disposition,aware,intensity,syncBudget,captureReplay,priority});
 const local=()=>{const a=world.locate(actor),b=world.locate(other);return a.region===b.region&&[a,b].every(p=>p.template==="human"&&eligible.has(p.state))};
 const observe=(a,b,time,expectedRevision)=>directedTrustObservation({world,state,actor:a,other:b,time,expectedRevision});
 const execute=({time,choice,decision,expectedRevision,replay})=>{
  if(!local())throw Error("Interpersonal execution requires eligible co-location");
  const observation=observe(actor,other,time,expectedRevision),record={version:1,actor,at:time,policy:policy.id,selected:decision.selected,complete:decision.complete,observation,...(replay?{replay}:{}),candidates:decision.candidates.map(c=>({id:c.id,eligible:c.eligible,score:c.score,reason:c.reason??null,path:c.path,after:c.after??null}))};
  if(!choice){const p=world.locate(actor);return world.recordParticipation({expectedRevision,region:p.region,activityId:"reference.interpersonal-no-selection",template:p.template,state:p.state,ranges:range(actor),reason:"Completed interpersonal evaluation with no improving candidate",causes:sources(observation.anchor.event),evidence:{decision:record}})}
  const prior=aware?observe(other,actor,time,expectedRevision):null;
  const received=interpretExpression({intention:choice.id,trust:prior?.signedValue??0n,disposition,aware,intensity});
  return commitSemanticContact(world,{expectedRevision,sender:actor,recipient:other,intention:choice.id,received,causes:sources(observation.anchor.event,prior?.anchor.event),decisionEvidence:record,interpretationEvidence:{version:1,policy:policy.id,aware,prior,profile:state.configuration()}});
 };
 return installIndividualDecision(scheduler,{actor,firstAt,every,checkpointProfile,captureReplay,prepare:()=>state.sync({budget:syncBudget}).complete,preview:({time})=>{
  if(!local())return null;
  const p=observe(actor,other,time,world.revision),{quantities,...input}=interpersonalOpening(p.signedValue);
  return {...input,opening:{actor,at:time,revision:p.revision,quantities}};
 },execute,onNoSelection:execute},{rule,priority,seed});
}
export {directedTrustObservation,registerDirectedTrustReader,installInterpersonalDecision};
