// Opt-in individual action opportunities arising from compressed contact.
// The spatial sampler is not itself a decision or an awareness authority.
import {encounterPeer} from "./spatial-encounter.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {validateDisposition,interpersonalOpening,interpretExpression,referenceInterpersonalPolicy} from "./interpersonal-model.mjs";
import {commitSemanticContact} from "./relationship-reference.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const eligible=new Set(["susceptible","resistant","incubating"]);
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function installEncounterAgency(scheduler,{id="reference.encounter-agency",state,actors,recipientDefault,priority=1,syncBudget=2048,encounterContext=null}){
 const w=scheduler.world,policy=referenceInterpersonalPolicy(),configs=new Map();
 if(encounterContext!==null&&(!encounterContext.boundTo?.(w)||typeof encounterContext.observe!=="function"||typeof encounterContext.configuration!=="function"))throw Error("Invalid agency encounter context");
 if(!token(id)||!state?.boundTo(w)||!Array.isArray(actors)||actors.length>4096||!Number.isSafeInteger(priority)||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000)throw Error("Invalid encounter agency configuration");
 const fallback=validateDisposition(recipientDefault);
 for(const a of actors){
  if(!nat(a.actor)||a.actor>=w.total||w.locate(a.actor).template!=="human"||configs.has(a.actor)||(encounterContext===null?typeof a.aware!=="boolean":a.aware!==undefined&&typeof a.aware!=="boolean")||!nat(a.intensity)||a.intensity>U)throw Error("Invalid encounter actor");
  configs.set(a.actor,{actor:a.actor,disposition:validateDisposition(a.disposition),...(a.aware===undefined?{}:{aware:a.aware}),intensity:a.intensity});
 }
 const config={version:1,id,priority,syncBudget,policy,relationship:state.configuration(),actors:[...configs.values()].sort((a,b)=>cmp(a.actor,b.actor)),recipientDefault:fallback,...(encounterContext?{encounterContext:encounterContext.configuration()}: {})};
 const configuration=()=>structuredClone(config);
 const task=(eventId,actor,at)=>({key:eventId+"."+actor,at,priority,payload:{eventId,actor}});
 function trust(actor,other,revision){
  const r=state.measure(actor,other),anchor=r?.anchors.trust??{value:0n,at:0n,event:null},value=r?.values.trust??0n;
  return {model:state.configuration().id,field:"trustOffset",unit:"offset-micro-ratio",actor,other,at:w.time,revision,value:value+U,signedValue:value,anchor:{...anchor,value:anchor.value+U}};
 }
 scheduler.register({id,saveState:()=>({configuration:configuration()}),loadState(raw){if(canonical(raw?.configuration)!==canonical(config))throw Error("Incompatible encounter agency checkpoint")},execute({world,time,activation,schedule}){
  const {eventId,actor}=activation.payload??{},a=configs.get(actor);
  if(world!==w||!a||activation.key!==eventId+"."+actor||activation.priority!==priority||activation.source!=="explicit")throw Error("Invalid encounter agency activation");
  const contact=encounterPeer(w,{eventId,actor});
  if(!contact||contact.at!==time)throw Error("Encounter agency requires contemporaneous contact");
  const other=contact.other,p=w.locate(actor),q=w.locate(other);
  // No retroactive interaction if movement has superseded the opportunity.
  if(p.region!==contact.region||q.region!==contact.region||[p,q].some(x=>x.template!=="human"||!eligible.has(x.state)))return;
  if(!state.sync({budget:syncBudget}).complete||encounterContext?.prepare&&!encounterContext.prepare()){schedule(id,task(eventId,actor,time));return}
  const rev=w.revision,perception=encounterContext?.observe({eventId,actor,expectedRevision:rev})??null;
  if(perception&&!perception.result.aware){w.recordAssessment({expectedRevision:rev,region:p.region,activityId:"reference.encounter-context-blocked",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled contact not noticed by actor",causes:[eventId,...perception.causes],evidence:{encounterContext:perception,stage:"interpersonal",reason:"not-aware"}});return}
  const observation=trust(actor,other,rev),{quantities,...input}=interpersonalOpening(observation.signedValue);
  const rankInput={...input,actor,subject:{template:p.template,state:p.state,tags:["scope:individual-choice"]},opening:{actor,at:time,revision:rev,quantities},blocked:{}};
  const decision=rankIndividualChoices(rankInput);
  const replay=structuredClone({version:1,actor,subject:rankInput.subject,opening:rankInput.opening,resources:input.resources,motivation:input.motivation,graph:input.graph,limits:input.limits,choices:input.choices,blocked:{}});
  const record={version:1,actor,at:time,policy:policy.id,selected:decision.selected,complete:decision.complete,observation,replay,encounter:{eventId,other,region:contact.region},...(perception?{perception}:{}),candidates:decision.candidates.map(c=>({id:c.id,eligible:c.eligible,score:c.score,reason:c.reason??null,path:c.path,after:c.after??null}))};
  const causes=[eventId,observation.anchor.event,...(perception?.causes??[])].filter(Number.isSafeInteger);
  if(!decision.complete)throw Error("Incomplete reference encounter decision");
  if(decision.selected===null){
   w.recordParticipation({expectedRevision:rev,region:p.region,activityId:"reference.interpersonal-no-selection",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Encounter evaluation without improving action",causes,evidence:{decision:record}});return;
  }
  const receiver=configs.get(other),aware=perception?perception.result.outbound.received:a.aware,prior=aware?trust(other,actor,rev):null;
  const received=interpretExpression({intention:decision.selected,trust:prior?.signedValue??0n,disposition:receiver?.disposition??fallback,aware,intensity:a.intensity});
  if(prior?.anchor.event!==null&&prior?.anchor.event!==undefined)causes.push(prior.anchor.event);
  commitSemanticContact(w,{expectedRevision:rev,sender:actor,recipient:other,intention:decision.selected,received,causes:[...new Set(causes)].sort(cmp),decisionEvidence:record,interpretationEvidence:{version:1,policy:policy.id,aware,prior,profile:state.configuration()}});
 }});
 return {configuration,dispatch({world,time,eventId,schedule}){
  if(world!==w||time!==w.time)throw Error("Invalid encounter agency dispatch");
  // Iterate only the bounded configured focus set, not all modeled pairs.
  for(const actor of [...configs.keys()].sort(cmp))if(encounterPeer(w,{eventId,actor}))schedule(id,task(eventId,actor,time));
 }};
}
export {installEncounterAgency};
