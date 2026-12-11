import {validateSharedAction} from "./shared-semantic-evidence.mjs";
// Reference directed relationship projection. Only explicit recipient
// interpretation of a committed contact supplies an update. No implicit
// reciprocity, inferred friendship, or all-pairs population allocation.
import {compileTemporal,reinforce} from "./model-temporal.mjs";
import {projectOccurrence} from "./history-model.mjs";
import {replayInterpersonalInterpretation,verifyInterpretationSource} from "./interpersonal-evidence.mjs";
import {normalizeUtterance,normalizeSubjectiveRecord,validateUtteranceSource} from "./subjective-model.mjs";
const U=1000000n, H=U/2n, mul=(a,b)=>a*b/U;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const dims=["familiarity","affection","trust","respect","resentment","fear","obligation"];
const signed=new Set(["affection","trust","respect"]);
const axes=["warmth","reliability","competence","harm","threat","benefit"];
const traits=["openness","conscientiousness","extraversion","agreeableness","neuroticism"];
const key=(actor,other)=>String(actor)+":"+String(other);
const shape=(x,ks,label)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).length!==ks.length||ks.some(k=>!Object.hasOwn(x,k)))throw Error("Invalid "+label);return x};
const ratio=(x,lo=0n)=>{if(typeof x!=="bigint"||x<lo||x>U)throw Error("Invalid relationship ratio");return x};
const clamp=(x,lo=0n)=>x<lo?lo:x>U?U:x;
const textId=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const human=(w,a)=>{if(typeof a!=="bigint"||a<0n||a>=w.total||w.locate(a).template!=="human")throw Error("Invalid relationship actor");return a};
const range=a=>[{start:a,end:a+1n}];
const eventAt=(w,id)=>w.events(id-1,1)[0];
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function referenceRelationshipProfile(){
 return {version:1,id:"reference.relationship",halfLives:{familiarity:"720",affection:"1440",trust:"1440",respect:"1440",resentment:"360",fear:"120",obligation:"720"},strength:"300000"};
}
function compileRelationship(raw){
 shape(raw,["version","id","halfLives","strength"],"relationship profile");if(raw.version!==1||!textId(raw.id))throw Error("Invalid relationship model");
 shape(raw.halfLives,dims,"relationship half-lives");
 if(typeof raw.strength!=="string"||!/^(0|[1-9][0-9]{0,6})$/.test(raw.strength))throw Error("Invalid relationship strength");
 const strength=ratio(BigInt(raw.strength)),ops=new Map();
 for(const d of dims)ops.set(d,compileTemporal({version:1,id:"relationship."+d,unit:"micro-ratio",timeUnit:"tick",min:signed.has(d)?"-1000000":"0",max:"1000000",kind:"relax",baseline:"0",halfLife:raw.halfLives[d]}));
 const definition={version:1,id:raw.id,halfLives:Object.fromEntries(dims.map(d=>[d,raw.halfLives[d]])),strength:String(strength)};
 function evaluate(before,input){
  shape(before,dims,"prior relationship");for(const d of dims)ratio(before[d],signed.has(d)?-U:0n);
  shape(input,["intensity","disposition","interpretation"],"recipient appraisal");const intensity=ratio(input.intensity);
  shape(input.disposition,traits,"recipient disposition");for(const d of traits)ratio(input.disposition[d]);
  shape(input.interpretation,axes,"recipient interpretation");for(const d of axes)ratio(input.interpretation[d],["warmth","reliability","competence"].includes(d)?-U:0n);
  const p=input.disposition,i=input.interpretation;
  // Repetition increases familiarity via bounded headroom. Familiarity
  // modulates other changes; repeated harm is not equivalent to friendship.
  const base=mul(intensity,strength),familiarityGain=mul(base,(U+p.extraversion)/2n);
  const familiarity=reinforce(before.familiarity,familiarityGain,0n,U);
  const impact=mul(base,(U+familiarity)/2n);
  const signals={
   familiarity:familiarityGain,
   affection:mul(impact,clamp(i.warmth-i.harm,-U)),
   trust:mul(impact,clamp(i.reliability-i.harm,-U)),
   respect:mul(impact,i.competence),
   resentment:mul(impact,clamp(mul(i.harm,(U+p.neuroticism)/2n)-mul(i.warmth>0n?i.warmth:0n,p.agreeableness),-U)),
   fear:mul(impact,clamp(mul(i.threat,(U+p.neuroticism)/2n)-mul(i.reliability>0n?i.reliability:0n,H),-U)),
   obligation:mul(impact,i.benefit)
  };
  const after=Object.fromEntries(dims.map(d=>[d,reinforce(before[d],signals[d],signed.has(d)?-U:0n,U)]));
  return {signals,after};
 }
 return {definition:()=>structuredClone(definition),evaluate,at(d,anchor,time){return ops.get(d).at(anchor,time)}};
}
// Single semantic event contract. A sender's intended content does not
// establish understanding; only explicit recipient awareness/interpretation
// is used. No natural-language wording is asserted.
function semanticContact(world,event){
 if(event.kind!=="interaction"||event.interactionId!=="reference.semantic-contact")return null;
 const e=event.evidence?.semanticContact;
 shape(e,["version","sender","recipient","intention","received"],"semantic contact");
 if(e.version!==1||!textId(e.intention))throw Error("Invalid semantic contact version or intention");
 const sender=human(world,e.sender),recipient=human(world,e.recipient);
 if(sender===recipient)throw Error("Invalid self-contact");
 const roles=projectOccurrence(event).roles;
 if(roles.length!==2||![[sender,"participant:sender"],[recipient,"participant:recipient"]].every(([a,k])=>roles.some(r=>r.key===k&&r.ranges.length===1&&r.ranges[0].start===a&&r.ranges[0].end===a+1n)))throw Error("Invalid semantic contact roles");
 if(e.received!==null){shape(e.received,["meaning","appraisal"],"recipient awareness");if(!textId(e.received.meaning))throw Error("Invalid received meaning")}
 return e;
}
class DirectedRelationshipState{
 #world;#model;#cursor=0;#pairs=new Map();#byActor=new Map();#history=new Map();#digest=14695981039346656037n;
 constructor(world,profile=referenceRelationshipProfile()){this.#world=world;this.#model=compileRelationship(profile)}
 boundTo(world){return world===this.#world}
 configuration(){return this.#model.definition()}
 #ready(){if(this.#cursor!==this.#world.eventCount)throw Error("Relationship projection requires synchronized boundary")}
 #values(row,at){return Object.fromEntries(dims.map(d=>[d,row?this.#model.at(d,{value:row.anchors[d].value,at:row.anchors[d].at},at):0n]))}
 sync({budget=2048,through=this.#world.eventCount}={}){
  if(!Number.isSafeInteger(through)||through<this.#cursor||through>this.#world.eventCount)throw Error("Invalid relationship frontier");
  if(!Number.isSafeInteger(budget)||budget<0||budget>100000)throw Error("Invalid relationship sync budget");
  const events=this.#world.events(this.#cursor,Math.min(budget,through-this.#cursor));let changes=0;
  for(const event of events){
   if(event.id!==this.#cursor+1)throw Error("Relationship history gap");
   const e=semanticContact(this.#world,event);
   if(e&&e.received!==null){
    const actor=e.recipient,other=e.sender,k=key(actor,other),old=this.#pairs.get(k),before=this.#values(old,event.at);
    const update=this.#model.evaluate(before,e.received.appraisal);
    // Each dimension keeps its own original anchor on a no-op.
    const anchors=Object.fromEntries(dims.map(d=>[d,old&&before[d]===update.after[d]?old.anchors[d]:{value:update.after[d],at:event.at,event:before[d]===update.after[d]?null:event.id}]));
    const row={actor,other,anchors,contacts:(old?.contacts??0)+1,firstEvent:old?.firstEvent??event.id,lastEvent:event.id};
    const trace={event:event.id,at:event.at,actor,other,priorEvent:old?.lastEvent??null,contacts:row.contacts,model:this.#model.definition().id,interpretation:structuredClone(e.received),before,...update};
    for(const c of canonical(trace))this.#digest=BigInt.asUintN(64,(this.#digest^BigInt(c.charCodeAt(0)))*1099511628211n);
    this.#pairs.set(k,row);const peers=this.#byActor.get(actor)??new Set();peers.add(other);this.#byActor.set(actor,peers);
    const h=this.#history.get(actor)??[];h.push(trace);this.#history.set(actor,h);changes++;
   }
   this.#cursor=event.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===through,scanned:events.length,changes};
 }
 measure(actor,other){
  this.#ready();return this.#measure(actor,other,this.#world.time);
 }
 measureBefore(actor,other,eventId){
  if(!Number.isSafeInteger(eventId)||eventId<1||eventId>this.#world.eventCount||this.#cursor!==eventId-1)throw Error("Relationship reconstruction requires exact pre-event frontier");
  const event=eventAt(this.#world,eventId);if(event?.id!==eventId)throw Error("Missing relationship boundary");
  const row=this.#measure(actor,other,event.at);return {actor,other,asOf:event.at,through:this.#cursor,classification:"reconstructed-from-prior-contacts",relationship:row};
 }
 #measure(actor,other,at){
  human(this.#world,actor);human(this.#world,other);if(actor===other)throw Error("Invalid self-relationship");
  const row=this.#pairs.get(key(actor,other));if(!row)return null;
  return {...structuredClone(row),asOf:at,values:this.#values(row,at),classification:"modeled-directed-relationship"};
 }
 person(actor,{after=null,limit=50}={}){
  this.#ready();human(this.#world,actor);if(after!==null)human(this.#world,after);
  if(!Number.isSafeInteger(limit)||limit<1||limit>200)throw Error("Invalid relationship page limit");
  const peers=[...(this.#byActor.get(actor)??[])].filter(x=>after===null||x>after).sort(cmp),page=peers.slice(0,limit);
  return {actor,rows:page.map(other=>this.measure(actor,other)),next:peers.length>limit?page.at(-1):null};
 }
 history(actor,{after=0,limit=50}={}){
  this.#ready();human(this.#world,actor);if(!Number.isSafeInteger(after)||after<0||after>this.#cursor||!Number.isSafeInteger(limit)||limit<1||limit>200)throw Error("Invalid relationship history page");
  const h=this.#history.get(actor)??[];let a=0,b=h.length;while(a<b){const m=(a+b)>>1;if(h[m].event<=after)a=m+1;else b=m}
  const rows=h.slice(a,a+limit);return {actor,boundary:this.#cursor,rows:structuredClone(rows),next:a+rows.length<h.length?rows.at(-1).event:null};
 }
 checkpoint(){this.#ready();return {version:1,world:this.#world.id,time:this.#world.time,through:this.#cursor,profile:this.#model.definition(),digest:this.#digest.toString(16)}}
 verifyCheckpoint(s){if(canonical(s)!==canonical(this.checkpoint()))throw Error("Incompatible relationship checkpoint");return this}
 stats(){return {cursor:this.#cursor,pairs:this.#pairs.size,actors:this.#byActor.size,interpretations:[...this.#history.values()].reduce((n,h)=>n+h.length,0)}}
}
// Only direct contact is admitted here. A null received field explicitly
// means no modeled reception; silence does not imply agreement or dislike.
function commitSemanticContact(world,{sender,recipient,intention,received,causes=[],expectedRevision=world.revision,decisionEvidence=null,interpretationEvidence=null,utteranceEvidence=null,sharedAction=null}){
 if(world.revision!==expectedRevision)throw Error("Stale semantic contact");
 const utterance=utteranceEvidence===null?null:normalizeUtterance(utteranceEvidence);
 if(utterance){
  if(utterance.actor!==sender||utterance.frame.meaning!==intention||utterance.source!==null&&!causes.includes(utterance.source))throw Error("Invalid semantic utterance evidence");
  if(utterance.frame.other!==null)human(world,utterance.frame.other);
  let prior=null;
  if(utterance.source!==null){
   if(utterance.source>world.eventCount)throw Error("Invalid utterance source");
   const e=eventAt(world,utterance.source);
   if(e?.id!==utterance.source||e.kind!=="activity"||e.activityId!=="reference.subjective-record.v1"||e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==sender||e.ranges[0].end!==sender+1n)throw Error("Invalid utterance source");
   const r=normalizeSubjectiveRecord(e.evidence?.subjectiveRecord);
   prior={eventId:e.id,actor:r.actor,kind:r.kind,frame:r.frame};
  }
  validateUtteranceSource(utterance,prior);
 }
 const validObservation=(p,actor,other)=>p?.actor===actor&&p.other===other&&p.at===world.time&&p.revision===expectedRevision&&typeof p.signedValue==="bigint"&&p.signedValue>=-U&&p.signedValue<=U&&p.value===p.signedValue+U&&p.anchor&&(p.anchor.event===null||causes.includes(p.anchor.event));
 if((decisionEvidence===null)!==(interpretationEvidence===null))throw Error("Incomplete interpersonal evidence");
 if(decisionEvidence!==null){
  const d=decisionEvidence,i=interpretationEvidence;
  if(d.version!==1||d.actor!==sender||d.at!==world.time||d.selected!==intention||d.complete!==true||!validObservation(d.observation,sender,recipient)||i.version!==1||i.policy!==d.policy||i.aware!==(received!==null)||(i.aware?!validObservation(i.prior,recipient,sender):i.prior!==null))throw Error("Invalid interpersonal evidence");
  if(i.profile!==undefined){
   const model=compileRelationship(i.profile).definition();
   if(d.observation.model!==model.id||i.aware&&i.prior.model!==model.id)throw Error("Interpersonal relationship profile mismatch");
  }
  replayInterpersonalInterpretation({version:1,sender,recipient,intention,received},i);
 }
 const shared=validateSharedAction(world,sharedAction,{action:"cogr.common-person/concept/speak-action",binding:{id:"he.semantic.local-expression",version:1},actor:sender,parameters:{actor:sender,recipient,meaning:intention==="report"?"cogr.common-person/concept/report":"cogr.common-communication/concept/"+intention}});
 if(shared.evidence!==null&&(!utterance||received!==null||utterance.frame.other!==recipient||utterance.frame.stance!=="intention"||!["request","refusal","accept","acknowledge","report"].includes(intention)))throw Error("Invalid shared expression projection");
 if(shared.evidence!==null)causes=[...new Set([...causes,...shared.causes])].sort((a,b)=>a-b);
 human(world,sender);human(world,recipient);if(sender===recipient||!textId(intention))throw Error("Invalid contact");
 const a=world.locate(sender),b=world.locate(recipient);if(a.region!==b.region)throw Error("Contact requires common region");
 if(received!==null){shape(received,["meaning","appraisal"],"recipient awareness");if(!textId(received.meaning))throw Error("Invalid received meaning");compileRelationship(referenceRelationshipProfile()).evaluate(Object.fromEntries(dims.map(d=>[d,0n])),received.appraisal)}
 return world.commitInteraction({expectedRevision,region:a.region,interactionId:"reference.semantic-contact",batches:1n,observation:true,roles:[{id:"sender",template:"human",state:a.state,count:1n,ranges:range(sender)},{id:"recipient",template:"human",state:b.state,count:1n,ranges:range(recipient)}],reason:"Explicit semantic interpersonal contact",causes,evidence:{semanticContact:{version:1,sender,recipient,intention,received:structuredClone(received)},...(decisionEvidence===null?{}:{decision:structuredClone(decisionEvidence),interpersonalAppraisal:structuredClone(interpretationEvidence)}),...(utterance===null?{}:{semanticUtterance:utterance}),...(shared.evidence===null?{}:{sharedAction:shared.evidence})}});
}
// Explicit inspection only: replay recorded interpretation, then optionally
// reconstruct the recipient's directed trust at the exact earlier frontier.
// The configured profile is a model assumption, not evidence of consciousness.
function explainSemanticReception(world,{actor,eventId,workBudget=10000}={}){
 if(!Number.isSafeInteger(eventId)||eventId<1||eventId>world.eventCount||!Number.isSafeInteger(workBudget)||workBudget<0||workBudget>100000)throw Error("Invalid semantic reception query");
 const e=eventAt(world,eventId),contact=e?.id===eventId?semanticContact(world,e):null;
 if(!contact||contact.recipient!==actor)throw Error("Actor is not the semantic recipient");
 const base={actor,eventId,at:e.at,sender:contact.sender,classification:"recorded-interpretation-only",sourceVerification:"not-recorded",result:structuredClone(contact.received)};
 const attribution=e.evidence.interpersonalAppraisal;
 if(!attribution)return contact.received===null?{...base,classification:"recorded-no-modeled-reception",sourceVerification:"not-applicable"}:base;
 const replay=replayInterpersonalInterpretation(contact,attribution);
 if(!attribution.aware)return {...base,...replay};
 const p=attribution.prior;
 if(p.at!==e.at||p.anchor?.event!==null&&(!Number.isSafeInteger(p.anchor?.event)||!e.causes.includes(p.anchor.event)))throw Error("Invalid recipient appraisal chronology");
 if(attribution.profile===undefined)return {...base,...replay,sourceVerification:"profile-not-recorded"};
 const state=new DirectedRelationshipState(world,attribution.profile);
 const sync=state.sync({through:eventId-1,budget:workBudget});
 if(!sync.complete)return {...base,...replay,sourceVerification:"work-budget"};
 const historical=state.measureBefore(actor,contact.sender,eventId);
 const sourceVerification=verifyInterpretationSource(p,{actor,other:contact.sender,at:historical.asOf,model:state.configuration().id,relationship:historical.relationship,causes:e.causes});
 return {...base,...replay,sourceVerification};
}
export {referenceRelationshipProfile,compileRelationship,DirectedRelationshipState,commitSemanticContact,semanticContact,explainSemanticReception};
