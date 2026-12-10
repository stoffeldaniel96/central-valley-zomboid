// Delivered proposals and independent assent are distinct from private
// intentions, future activity reservations and actual joint occurrences.
import {encounterPeer} from "./spatial-encounter.mjs";
import {replayEncounterContext} from "./encounter-context.mjs";
const message="agency.arrangement-message.v1",resolution="agency.arrangement-resolution.v1",appraisal="agency.arrangement-appraisal.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const event=x=>Number.isSafeInteger(x)&&x>0;
const links=xs=>[...new Set(xs)].sort(cmp);
const copy=x=>structuredClone(x);
const canonical=x=>typeof x==="bigint"?["bigint",String(x)]:Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const fields={propose:["other","terms","intentionId","intentionEvent","perception"],accept:["other","appraisalEvent","perception"],decline:["other","appraisalEvent","perception"],cancel:["other","reason","perception"],expire:[],miss:[],advance:["occurrence"],complete:["occurrence"]};
const active=s=>s==="proposed"||s==="agreed";
const range=actor=>[{start:actor,end:actor+1n}];
const exact=(r,actor)=>r?.count===1n&&r.ranges?.length===1&&r.ranges[0].start===actor&&r.ranges[0].end===actor+1n;
const atEvent=(w,id)=>event(id)?w.events(id-1,1)[0]:null;
function validateTerms(t,at){
 if(!t||Object.keys(t).some(k=>!["kind","target","mechanism","region","from","until","exchange"].includes(k))||![t.kind,t.target,t.mechanism,t.region].every(token)||[message,resolution,appraisal,"agency.intention.v1"].includes(t.mechanism)||!nat(t.from)||!nat(t.until)||t.from<=at||t.until<=t.from)throw Error("Invalid arrangement terms");
 if(t.exchange!==undefined){
  const x=t.exchange,lot=l=>l&&Object.keys(l).length===2&&token(l.unit)&&typeof l.quantity==="bigint"&&l.quantity>0n;
  if(t.kind!=="acquisition"||t.mechanism!=="economy.arranged-transfer.v1"||!x||Object.keys(x).length!==3||x.version!==1||!lot(x.advance)||!lot(x.return)||x.advance.unit===x.return.unit||t.target!==x.return.unit)throw Error("Invalid staged exchange terms");
 }else if(t.mechanism==="economy.arranged-transfer.v1")throw Error("Missing staged exchange terms");
 return copy(t);
}
function assess(w,{id,actor,decision,reason,evidence=[],basis=null},{expectedRevision=w.revision}={}){
 if(!token(id)||!nat(actor)||!["accept","decline"].includes(decision)||!token(reason)||!Array.isArray(evidence)||evidence.length>64)throw Error("Invalid arrangement appraisal");
 const p=w.locate(actor);
 return w.recordAssessment({expectedRevision,region:p.region,activityId:appraisal,template:p.template,state:p.state,ranges:range(actor),reason:"Independent arrangement appraisal",causes:links(evidence),evidence:{arrangementAppraisal:{version:1,id,actor,decision,reason,...(basis===null?{}:{basis:copy(basis)})}}});
}
function validatePerception(w,p,actor,other,at,region,before){
 if(p?.version!==1||p.actor!==actor||p.other!==other||p.at!==at||!event(p.eventId)||p.eventId>=before||!Array.isArray(p.causes)||p.causes.length>64||p.causes.some(n=>!event(n)||n>=before)||!same(p.result,replayEncounterContext(p.input))||!p.result.outbound.received)throw Error("Arrangement message not received");
 const contact=encounterPeer(w,{eventId:p.eventId,actor});
 if(contact?.other!==other||contact.at!==at||contact.region!==region)throw Error("Invalid arrangement contact");
}
function validateIntention(w,p,at,before){
 const e=atEvent(w,p.intentionEvent),i=e?.evidence?.intention;
 if(!e||e.id>=before||e.at>at||e.activityId!=="agency.intention.v1"||i?.actor!==p.actor||i.id!==p.intentionId||i.action!=="review"||i.disposition!=="pursuing"||i.reviewAt>at)throw Error("Arrangement requires pursuing intention evidence");
 // Follow the explicit intention chain back to formation. No future
 // events are consulted; this is attribution, not rationality proof.
 let row=e,steps=0;
 while(row.evidence.intention.action!=="form"){
  if(++steps>4096)throw Error("Intention provenance budget exceeded");
  const prev=row.evidence.intention.previous,prior=atEvent(w,prev);
  if(!prior||prior.id>=row.id||prior.activityId!=="agency.intention.v1"||prior.evidence?.intention?.actor!==p.actor||prior.evidence.intention.id!==p.intentionId||!row.causes.includes(prev))throw Error("Invalid arrangement intention chain");
  row=prior;
 }
 const f=row.evidence.intention;
 if(f.expiresAt<=at||f.goal.counterpart!==p.other||f.goal.kind!==p.terms.kind||f.goal.target!==p.terms.target||f.goal.region!==undefined&&f.goal.region!==p.terms.region)throw Error("Arrangement does not match intention");
}
function transition(w,prior,p,at,id,region){
 if(p?.version!==1||!Object.hasOwn(fields,p.action)||Object.keys(p).some(k=>!["version","id","actor","action","previous","evidence",...fields[p.action]].includes(k))||!token(p.id)||!nat(p.actor)||!token(p.action)||!Array.isArray(p.evidence)||p.evidence.length>64||p.evidence.some(n=>!event(n)||n>=id))throw Error("Invalid arrangement transition");
 if(p.action==="propose"){
  if(prior||p.previous!==undefined||!nat(p.other)||p.other===p.actor||!token(p.intentionId)||!event(p.intentionEvent)||!p.evidence.includes(p.intentionEvent))throw Error("Invalid arrangement proposal");
  const terms=validateTerms(p.terms,at);
  validateIntention(w,p,at,id);
  validatePerception(w,p.perception,p.actor,p.other,at,region,id);
  return {id:p.id,proposer:p.actor,recipient:p.other,intentionId:p.intentionId,intentionEvent:p.intentionEvent,terms,status:"proposed",proposedAt:at,updatedAt:at,lastEvent:id,proposalEvent:id};
 }
 if(!prior||!active(prior.status)||p.previous!==prior.lastEvent||at<prior.updatedAt||![prior.proposer,prior.recipient].includes(p.actor))throw Error("Invalid arrangement predecessor");
 const other=p.actor===prior.proposer?prior.recipient:prior.proposer;
 const row={...prior,updatedAt:at,lastEvent:id};
 if(["accept","decline","cancel"].includes(p.action)){
  if(p.other!==other)throw Error("Invalid arrangement counterpart");
  validatePerception(w,p.perception,p.actor,other,at,region,id);
 }
 if(p.action==="accept"||p.action==="decline"){
  const e=atEvent(w,p.appraisalEvent),a=e?.evidence?.arrangementAppraisal;
  if(prior.status!=="proposed"||p.actor!==prior.recipient||at>=prior.terms.from||!e||e.id<=prior.proposalEvent||e.id>=id||e.at!==at||e.activityId!==appraisal||!e.assessment||!exact(e,p.actor)||a?.version!==1||a.actor!==p.actor||a.id!==p.id||a.decision!==p.action||!e.causes.includes(prior.proposalEvent)||!p.evidence.includes(e.id))throw Error("Arrangement requires independent recipient appraisal");
  return {...row,status:p.action==="accept"?"agreed":"declined",responseEvent:id,...(p.action==="accept"?{agreementEvent:id}:{})};
 }
 if(p.action==="cancel"){
  if(at>=prior.terms.until||!token(p.reason))throw Error("Invalid arrangement cancellation");
  return {...row,status:"cancelled",cancelledBy:p.actor};
 }
 if(p.action==="expire"){
  if(prior.status!=="proposed"||at<prior.terms.from)throw Error("Premature arrangement expiration");
  return {...row,status:"expired"};
 }
 if(p.action==="miss"){
  if(prior.status!=="agreed"||at<prior.terms.until)throw Error("Premature arrangement miss");
  return {...row,status:"missed"};
 }
 if(p.action==="advance"){
  const e=atEvent(w,p.occurrence);
  if(prior.status!=="agreed"||!prior.terms.exchange||prior.advanceEvent!==undefined||p.actor!==prior.proposer||!e||e.id<=prior.agreementEvent||e.id>=id||e.at>=prior.terms.from||e.at>at||e.region!==prior.terms.region||e.interactionId!==prior.terms.mechanism||e.evidence?.arrangement!==p.id||e.evidence?.stage!=="advance"||e.evidence?.agreement!==prior.agreementEvent||!e.causes.includes(prior.agreementEvent)||!p.evidence.includes(e.id)||![prior.proposer,prior.recipient].every(a=>e.participants?.some(r=>exact(r,a))))throw Error("Invalid arrangement advance occurrence");
  return {...row,advanceEvent:e.id};
 }
 if(p.action==="complete"){
  const e=atEvent(w,p.occurrence);
  if(prior.status!=="agreed"||!e||e.id<=prior.agreementEvent||e.id>=id||e.at<prior.terms.from||e.at>=prior.terms.until||e.at>at||e.region!==prior.terms.region||e.interactionId!==prior.terms.mechanism||e.evidence?.arrangement!==p.id||!e.causes.includes(prior.agreementEvent)||!p.evidence.includes(e.id)||![prior.proposer,prior.recipient].every(a=>e.participants?.some(r=>exact(r,a))))throw Error("Invalid arrangement occurrence");
  if(prior.terms.exchange&&(!prior.advanceEvent||e.evidence?.stage!=="return"||e.evidence?.advance!==prior.advanceEvent||!e.causes.includes(prior.advanceEvent)))throw Error("Invalid funded arrangement return");
  return {...row,status:"completed",occurrence:e.id};
 }
 throw Error("Unknown arrangement transition");
}
const transferAppraisal="agency.arranged-transfer-appraisal.v1";
function transferScope(row,stage,at,region){
 if(!row||row.status!=="agreed"||!row.terms.exchange||region!==row.terms.region||stage==="advance"&&(row.advanceEvent!==undefined||at>=row.terms.from)||stage==="return"&&(!row.advanceEvent||at<row.terms.from||at>=row.terms.until)||!["advance","return"].includes(stage))throw Error("Invalid arranged transfer stage");
}
function verifyTransferAppraisals(w,row,stage,ids,{at,region,before}){
 transferScope(row,stage,at,region);
 if(!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2)throw Error("Two independent arranged transfer appraisals required");
 const actors=new Set(),causes=[row.agreementEvent,row.lastEvent,...(row.advanceEvent?[row.advanceEvent]:[])];let contact=null;
 for(const id of ids){
  const e=atEvent(w,id),p=e?.evidence?.arrangedTransferAppraisal;
  if(!e||id>=before||id<=row.lastEvent||e.at!==at||e.region!==region||e.activityId!==transferAppraisal||!e.assessment||p?.version!==1||p.arrangement!==row.id||p.stage!==stage||p.frontier!==row.lastEvent||p.assent!==true||![row.proposer,row.recipient].includes(p.actor)||actors.has(p.actor)||!exact(e,p.actor)||!token(p.reason)||!e.causes.includes(row.lastEvent))throw Error("Invalid independent arranged transfer appraisal");
  const other=p.actor===row.proposer?row.recipient:row.proposer;
  validatePerception(w,p.perception,p.actor,other,at,region,id);
  if(contact!==null&&contact!==p.perception.eventId||!e.causes.includes(p.perception.eventId)||p.perception.causes.some(c=>!e.causes.includes(c)))throw Error("Arranged transfer appraisal contact mismatch");
  contact=p.perception.eventId;actors.add(p.actor);causes.push(id,contact,...p.perception.causes);
 }
 return links(causes);
}
class ArrangementState{
 #world;#intentions;#cursor=0;#rows=new Map();#active=new Map();#latestByIntention=new Map();#history=new Map();#recentPairs=new Map();#limit;
 constructor(world,{intentions,maxActivePerActor=16}={}){
  if(!intentions||!Number.isSafeInteger(maxActivePerActor)||maxActivePerActor<1||maxActivePerActor>128)throw Error("Invalid arrangement configuration");
  this.#world=world;this.#intentions=intentions;this.#limit=maxActivePerActor;
 }
 configuration(){return {version:1,maxActivePerActor:this.#limit,intentions:this.#intentions.configuration()}}
 #ids(actor){return this.#active.get(actor)??new Set()}
 #apply(e){
  const p=e.evidence?.arrangementTransition,prior=this.#rows.get(p?.id),isMessage=e.interactionId===message;
  if(!p||isMessage!==["propose","accept","decline","cancel"].includes(p.action)||isMessage&&(!e.observation||e.participants?.length!==2||!exact(e.participants.find(r=>r.id==="sender"),p.actor)||!exact(e.participants.find(r=>r.id==="recipient"),p.other))||!isMessage&&(!e.assessment||!exact(e,p.actor))||p.evidence?.some(n=>!e.causes.includes(n))||prior&&!e.causes.includes(prior.lastEvent)||isMessage&&(!e.causes.includes(p.perception?.eventId)||p.perception?.causes.some(n=>!e.causes.includes(n))))throw Error("Invalid historical arrangement attribution");
  if(p.action==="propose"&&this.#intentions.lastEventBefore(p.actor,p.intentionId,e.id)!==p.intentionEvent)throw Error("Stale historical arrangement intention");
  const row=transition(this.#world,prior,p,e.at,e.id,e.region);
  if(!prior){
   for(const actor of [row.proposer,row.recipient])if(this.#ids(actor).size>=this.#limit)throw Error("Arrangement budget exceeded");
   for(const actor of [row.proposer,row.recipient]){const ids=this.#ids(actor);ids.add(row.id);this.#active.set(actor,ids)}
   this.#latestByIntention.set(row.proposer+":"+row.intentionId,row.id);
   const key=row.proposer+":"+row.recipient,ids=this.#recentPairs.get(key)??[];this.#recentPairs.set(key,[...ids,row.id].slice(-64));
  }else if(!active(row.status))for(const actor of [row.proposer,row.recipient])this.#ids(actor).delete(row.id);
  const history=this.#history.get(p.id)??[];history.push(row);this.#history.set(p.id,history);
  this.#rows.set(p.id,row);
 }
 sync(){const page=this.#world.mechanismEvents(this.#cursor,[message,resolution]);for(const e of page.events){this.#apply(e);this.#cursor=e.id}this.#cursor=page.next}
 get(id){this.sync();return copy(this.#rows.get(id)??null)}
 before(id,eventId){this.sync();if(!event(eventId)||eventId>this.#world.eventCount+1)throw Error("Invalid arrangement historical boundary");const rows=this.#history.get(id)??[];let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].lastEvent<eventId)lo=mid+1;else hi=mid}return copy(lo?rows[lo-1]:null)}
 recentProposals(actor,counterpart){this.sync();return (this.#recentPairs.get(actor+":"+counterpart)??[]).map(id=>copy(this.#rows.get(id)))}
 latestForIntention(actor,id){this.sync();return copy(this.#rows.get(this.#latestByIntention.get(actor+":"+id))??null)}
 active(actor){this.sync();return [...this.#ids(actor)].sort(cmp).map(id=>copy(this.#rows.get(id)))}
 appraise({id,actor,decision,reason,evidence=[],basis=null},options={}){
  const row=this.get(id);if(!row||row.status!=="proposed"||actor!==row.recipient||this.#world.time>=row.terms.from)throw Error("Invalid arrangement appraisal scope");
  return assess(this.#world,{id,actor,decision,reason,evidence:[...evidence,row.proposalEvent],basis},options);
 }
 appraiseTransfer({id,actor,stage,assent,reason,perception,evidence=[],basis=null},{expectedRevision=this.#world.revision}={}){
  const w=this.#world,row=this.get(id),person=w.locate(actor);
  if(expectedRevision!==w.revision||perception?.revision!==expectedRevision||typeof assent!=="boolean"||!token(reason)||!Array.isArray(evidence)||evidence.length>64||evidence.some(n=>!event(n)||n>w.eventCount)||!row||![row.proposer,row.recipient].includes(actor))throw Error("Invalid arranged transfer appraisal request");
  transferScope(row,stage,w.time,person.region);
  validatePerception(w,perception,actor,actor===row.proposer?row.recipient:row.proposer,w.time,person.region,w.eventCount+1);
  return w.recordAssessment({expectedRevision,region:person.region,activityId:transferAppraisal,template:person.template,state:person.state,ranges:range(actor),reason:"Independent staged transfer appraisal",causes:links([row.lastEvent,perception.eventId,...perception.causes,...evidence]),evidence:{arrangedTransferAppraisal:{version:1,arrangement:id,actor,stage,frontier:row.lastEvent,assent,reason,perception:copy(perception),...(basis===null?{}:{basis:copy(basis)})}}});
 }
 change(request,{expectedRevision=this.#world.revision}={}){
  const w=this.#world;this.sync();if(expectedRevision!==w.revision)throw Error("Stale arrangement decision");
  if(!request||Object.hasOwn(request,"version")||Object.hasOwn(request,"previous")||request.evidence!==undefined&&!Array.isArray(request.evidence))throw Error("Invalid arrangement request");
  const {id,actor,action}=request,prior=this.#rows.get(id),p={...copy(request),version:1,evidence:links(request.evidence??[]),...(prior?{previous:prior.lastEvent}:{})};
  if(action==="propose"){
   const i=this.#intentions.get(actor,p.intentionId);
   if(i?.status!=="pursuing"||i.lastEvent!==p.intentionEvent||w.time<i.reviewAt)throw Error("Arrangement requires current pursuing intention");
   if([actor,p.other].some(a=>this.#ids(a).size>=this.#limit))throw Error("Arrangement budget exceeded");
  }
  const person=w.locate(actor),isMessage=["propose","accept","decline","cancel"].includes(action);
  if(isMessage&&p.perception?.revision!==expectedRevision)throw Error("Stale arrangement perception");
  transition(w,prior,p,w.time,w.eventCount+1,person.region);
  const causes=links([...p.evidence,...(prior?[prior.lastEvent]:[]),...(isMessage?[p.perception.eventId,...p.perception.causes]:[])]);
  let e;
  if(isMessage){
   const other=w.locate(p.other);
   if(person.region!==other.region)throw Error("Arrangement communication requires current co-location");
   e=w.commitInteraction({expectedRevision,region:person.region,interactionId:message,batches:1n,roles:[{id:"sender",template:person.template,state:person.state,count:1n,ranges:range(actor)},{id:"recipient",template:other.template,state:other.state,count:1n,ranges:range(p.other)}],observation:true,reason:"Delivered arrangement "+action,causes,evidence:{arrangementTransition:p}});
  }else e=w.recordAssessment({expectedRevision,region:person.region,activityId:resolution,template:person.template,state:person.state,ranges:range(actor),reason:"Arrangement "+action,causes,evidence:{arrangementTransition:p}});
  this.sync();return {event:e.id,arrangement:this.get(id)};
 }
}
export {ArrangementState,verifyTransferAppraisals};
