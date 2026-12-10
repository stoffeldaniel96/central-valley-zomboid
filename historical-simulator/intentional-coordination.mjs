// Bounded exact-person coordination adapter over actual encounter dispatch.
// The provider supplies actor-local motivations, terms and domain execution;
// it cannot turn a proposal or forecast into an authoritative occurrence.
import {encounterPeer} from "./spatial-encounter.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const eligible=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
const range=actor=>[{start:actor,end:actor+1n}];
const anchors=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort(cmp);
function installIntentionalCoordination(scheduler,{id="agency.intentional-coordination",intentions,arrangements,encounterContext,commitments,actors,provider,priority=2}){
 const w=scheduler.world;
 if(!token(id)||!intentions||!arrangements||!encounterContext?.boundTo(w)||!commitments||!Array.isArray(actors)||!actors.length||actors.length>4096||new Set(actors).size!==actors.length||actors.some(a=>!nat(a)||a>=w.total)||!Number.isSafeInteger(priority)||!["configuration","propose","appraise","perform","recognize"].every(k=>typeof provider?.[k]==="function"))throw Error("Invalid intentional coordination binding");
 const people=new Set(actors);
 const config={version:1,id,priority,actors:[...actors].sort(cmp),intentions:intentions.configuration(),arrangements:arrangements.configuration(),perception:encounterContext.configuration(),provider:structuredClone(provider.configuration())};
 const configuration=()=>structuredClone(config);
 const task=(eventId,actor,at)=>({key:eventId+"."+actor,at,priority,payload:{eventId,actor}});
 function observe(actor,eventId){return encounterContext.observe({eventId,actor,expectedRevision:w.revision})}
 function preview(fn,input){const rev=w.revision,out=fn(structuredClone(input));if(w.revision!==rev)throw Error("Coordination preview mutated world");return out}
 function attempted(i,contact,perception,outcome,reason,source=null){
  const p=w.locate(i.actor),e=w.recordParticipation({expectedRevision:w.revision,region:p.region,activityId:"agency.contact-attempt.v1",template:p.template,state:p.state,ranges:range(i.actor),reason:"Intentional contact attempt",causes:anchors([i.lastEvent,contact.eventId,source,...perception.causes]),evidence:{coordinationAttempt:{version:1,actor:i.actor,intention:i.id,other:contact.other,perception,outcome,reason}}});
  return intentions.change({actor:i.actor,id:i.id,action:"attempt",reason,actionEvent:e.id,outcome,evidence:[e.id]});
 }
 function decision(actor,row,stage,contact){
  const d=preview(provider.appraise,{actor,arrangement:row,stage,at:w.time,contact});
  if(!d||typeof d.accept!=="boolean"||!token(d.reason)||!Array.isArray(d.evidence)||d.evidence.length>64||d.evidence.some(n=>!Number.isSafeInteger(n)||n<1||n>w.eventCount))throw Error("Invalid coordination appraisal");
  return d;
 }
 function respond(row,contact){
  const actor=row.recipient,perception=observe(actor,contact.eventId);
  if(!perception.result.outbound.received||commitments.owner(actor)!==null)return;
  const d=decision(actor,row,"response",contact);
  const e=arrangements.appraise({id:row.id,actor,decision:d.accept?"accept":"decline",reason:d.reason,evidence:d.evidence,basis:d.basis??null});
  arrangements.change({id:row.id,actor,other:row.proposer,action:d.accept?"accept":"decline",appraisalEvent:e.id,perception:observe(actor,contact.eventId),evidence:[e.id]});
 }
 function execute(row,contact){
  const {proposer,recipient,terms}=row;
  if(w.time<terms.from||w.time>=terms.until||contact.region!==terms.region||[proposer,recipient].some(actor=>commitments.owner(actor)!==null))return;
  const i=intentions.get(proposer,row.intentionId);
  // A previously delivered agreement does not override current private
  // motivation or the expiry of the initiating intention.
  if(!i||!["formed","pursuing","deferred"].includes(i.status)||w.time>=i.expiresAt)return;
  const perceptions=[proposer,recipient].map(actor=>observe(actor,contact.eventId));
  if(perceptions.some(p=>!p.result.outbound.received))return;
  const choices=[proposer,recipient].map(actor=>({actor,...decision(actor,row,"execution",contact)}));
  // Current appraisal is a distinct actor-attributed decision, even when
  // the joint activity does not occur. Preserve both sources for replay.
  for(const d of choices){
   const p=w.locate(d.actor),e=w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:"agency.arrangement-execution-appraisal.v1",template:p.template,state:p.state,ranges:range(d.actor),reason:"Current arrangement appraisal",causes:anchors([row.agreementEvent,contact.eventId,...d.evidence]),evidence:{arrangementExecutionAppraisal:{version:1,id:row.id,...d}}});
   d.event=e.id;
  }
  const declined=choices.find(d=>!d.accept);
  if(declined){
   arrangements.change({id:row.id,actor:declined.actor,other:declined.actor===proposer?recipient:proposer,action:"cancel",reason:declined.reason,perception:observe(declined.actor,contact.eventId),evidence:anchors([...declined.evidence,declined.event])});
   return;
  }
  const owner="arrangement:"+row.id;
  if([proposer,recipient].some(actor=>!commitments.canAcquire(actor,owner,1n)))return;
  if(!commitments.acquire(proposer,owner,1n))return;
  if(!commitments.acquire(recipient,owner,1n)){commitments.release(proposer,owner);return}
  try{
   const causes=anchors([row.agreementEvent,contact.eventId,...perceptions.flatMap(p=>p.causes),...choices.flatMap(d=>[d.event,...d.evidence])]);
   const before=w.eventCount,occurrence=provider.perform({world:w,arrangement:structuredClone(row),contact:structuredClone(contact),choices:structuredClone(choices),perceptions:structuredClone(perceptions),causes,expectedRevision:w.revision});
   if(!Number.isSafeInteger(occurrence)||occurrence<=before||occurrence>w.eventCount)throw Error("Coordination execution did not return actual occurrence");
   arrangements.change({id:row.id,actor:proposer,action:"complete",occurrence,evidence:[occurrence]});
   // Completing an agreed activity is not equivalent to attaining the
   // motivating goal. The actor independently recognizes its outcome.
   const recognition=preview(provider.recognize,{actor:proposer,intention:i,arrangement:row,occurrence,at:w.time});
   if(!recognition||typeof recognition.fulfilled!=="boolean"||!token(recognition.reason)||!Array.isArray(recognition.evidence)||recognition.evidence.length>64||recognition.evidence.some(n=>!Number.isSafeInteger(n)||n<1||n>w.eventCount))throw Error("Invalid intention outcome recognition");
   const p=w.locate(proposer),e=w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:"agency.intention-outcome.v1",template:p.template,state:p.state,ranges:range(proposer),reason:"Actor recognizes result of joint activity",causes:anchors([i.lastEvent,occurrence,...recognition.evidence]),evidence:{intentionOutcome:{version:1,actor:proposer,intention:i.id,arrangement:row.id,occurrence,...recognition}}});
   if(recognition.fulfilled)intentions.change({actor:proposer,id:i.id,action:"fulfill",reason:recognition.reason,actionEvent:occurrence,evidence:[occurrence,e.id]});
  }finally{commitments.release(recipient,owner);commitments.release(proposer,owner)}
 }
 scheduler.register({id,saveState:()=>({configuration:configuration()}),loadState:s=>{if(!same(s?.configuration,config))throw Error("Incompatible intentional coordination checkpoint")},execute({world,time,activation,schedule}){
  const {eventId,actor}=activation.payload??{};
  if(world!==w||!people.has(actor)||activation.key!==eventId+"."+actor||activation.priority!==priority||activation.source!=="explicit")throw Error("Invalid intentional coordination activation");
  const contact=encounterPeer(w,{eventId,actor});
  if(!contact||contact.at!==time||!people.has(contact.other)||[actor,contact.other].some(a=>!eligible(w.locate(a))||w.locate(a).region!==contact.region))return;
  if(encounterContext.prepare&&!encounterContext.prepare()){schedule(id,task(eventId,actor,time));return}
  if(commitments.owner(actor)!==null)return;
  // Each joint agreement has one execution dispatcher; each delivered
  // proposal has one recipient. No cross-product of all modeled people.
  const pair=arrangements.active(actor).filter(r=>[r.proposer,r.recipient].includes(contact.other));
  for(const r of pair){
   if(r.status==="agreed"&&r.proposer===actor){execute(r,contact);return}
   if(r.status==="proposed"&&r.recipient===actor&&time<r.terms.from){respond(r,contact);return}
  }
  if(pair.some(r=>r.proposer===actor))return;
  const i=intentions.due(actor).find(i=>i.status==="pursuing"&&time<i.expiresAt&&i.goal.counterpart===contact.other);
  if(!i)return;
  const perception=observe(actor,eventId);
  if(!perception.result.aware||!perception.result.outbound.received){attempted(i,contact,perception,"failed",!perception.result.aware?"not-aware":"communication-unavailable");return}
  const p=preview(provider.propose,{actor,intention:i,at:time,contact});
  if(p===null)return;
  const delivered=arrangements.change({id:p.id,actor,other:contact.other,action:"propose",intentionId:i.id,intentionEvent:i.lastEvent,terms:p.terms,perception,evidence:[i.lastEvent]});
  // Progress is not fulfillment; a later independent appraisal is needed.
  attempted(i,contact,perception,"progress","proposal-delivered",delivered.event);
  respond(delivered.arrangement,contact);
 }});
 return {configuration,dispatch({world,time,eventId,schedule}){
  if(world!==w||time!==w.time)throw Error("Invalid intentional coordination dispatch");
  for(const actor of config.actors)if(encounterPeer(w,{eventId,actor}))schedule(id,task(eventId,actor,time));
 }};
}
export {installIntentionalCoordination};
