// Scheduled sustained action lifecycle over the existing clock, action runtime,
// activity commitments and authoritative events. Stock claims are admission
// reservations within this service, not title transfers or universal stock locks.
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
const rule="shared.sustained-actions.v1",mechanism="shared.action-lifecycle.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0,clone=x=>structuredClone(x),nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x));
const living=new Set(["susceptible","resistant","incubating","ill"]);
const key=c=>JSON.stringify([c.region,c.id]);
function installSustainedActions(scheduler,{runtime,commitments,profiles,observe,prepare=null,observerProfile,priority=3,maxActive=4096}){
 const w=scheduler.world;
 if(!runtime?.boundTo(w)||!commitments?.boundTo(w)||typeof commitments.acquireChannels!=="function"||typeof observe!=="function"||prepare!==null&&typeof prepare!=="function"||!token(observerProfile)||!integer(priority,-1000000,1000000)||!integer(maxActive,1,100000)||!Array.isArray(profiles)||!profiles.length||profiles.length>256)throw Error("Invalid sustained action configuration");
 const definitions=new Map(runtime.definitions().map(c=>[c.action,c])),specs=new Map(),active=new Map(),held=new Map();
 for(const p of profiles){
  const def=definitions.get(p?.action);
  if(!exact(p,["action","duration","checkEvery","channels","claims"])||!def||!runtime.enabled().includes(p.action)||specs.has(p.action)||!integer(p.duration,1,1000000)||!integer(p.checkEvery,1,p.duration)||def.timing&&(p.duration<def.timing.projectionMinTicks||p.duration>def.timing.projectionMaxTicks)||!Array.isArray(p.channels)||!p.channels.length||p.channels.length>32||p.channels.some(c=>!token(c))||new Set(p.channels).size!==p.channels.length||!Array.isArray(p.claims)||p.claims.length>32)throw Error("Invalid sustained action profile");
  const seen=new Set(),claims=p.claims.map(c=>{
   if(!exact(c,["region","id","unit","quantity"])||![c.region,c.id,c.unit].every(token)||!nat(c.quantity)||c.quantity===0n||seen.has(key(c))||w.resource(c.region,c.id)?.unit!==c.unit)throw Error("Invalid sustained stock claim");
   seen.add(key(c));return clone(c);
  }).sort((a,b)=>cmp(key(a),key(b)));
  specs.set(p.action,{action:p.action,duration:p.duration,checkEvery:p.checkEvery,channels:[...p.channels].sort(cmp),claims});
 }
 const config={version:1,observerProfile,priority,maxActive,profiles:[...specs.values()].sort((a,b)=>cmp(a.action,b.action)),contracts:[...specs.keys()].sort(cmp).map(id=>definitions.get(id))};
 const pinned=fingerprint(config),owner=id=>rule+":"+id,task=r=>({key:String(r.startEvent),at:r.nextAt,priority,payload:{startEvent:r.startEvent}});
 const person=actor=>w.locate(actor);
 function stockOK(spec,alreadyHeld){
  return spec.claims.every(c=>{const s=w.resource(c.region,c.id);return s?.unit===c.unit&&s.amount>=(held.get(key(c))??0n)+(alreadyHeld?0n:c.quantity)});
 }
 function adjust(spec,sign){
  for(const c of spec.claims){const k=key(c),n=(held.get(k)??0n)+sign*c.quantity;if(n<0n)throw Error("Sustained stock claim underflow");if(n===0n)held.delete(k);else held.set(k,n)}
 }
 function record(actor,row,phase,reason,causes,admissionEvidence=null){
  const p=person(actor);
  return w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled sustained action "+phase,causes:[...new Set(causes)].sort((a,b)=>a-b),evidence:{actionLifecycle:{version:1,phase,actor,action:row.action,parameters:clone(row.inputs),fidelity:row.fidelity,startedAt:row.startedAt,due:row.due,startEvent:phase==="started"?null:row.startEvent,reason,channels:clone(specs.get(row.action).channels),claims:clone(specs.get(row.action).claims),...(admissionEvidence===null?{}:{admission:clone(admissionEvidence)})}}});
 }
 function terminal(row,phase,reason,extra=[]){
  const spec=specs.get(row.action);
  if(!commitments.channelCommitment(row.actor,owner(row.startEvent)))throw Error("Lost sustained channel commitment");
  const event=record(row.actor,row,phase,reason,[row.startEvent,...extra]);
  if(!commitments.releaseChannels(row.actor,owner(row.startEvent)))throw Error("Lost sustained channel commitment");
  adjust(spec,-1n);active.delete(row.startEvent);return event;
 }
 function admission(request){
  const spec=specs.get(request.action),def=definitions.get(request.action),actor=request.inputs[def.roles.actor],p=person(actor);
  if(p.template!=="human"||!living.has(p.state))return "actor-ineligible";
  if(active.size>=maxActive)return "active-limit";
  if(!stockOK(spec,false))return "stock-claim-unavailable";
  if(!commitments.canAcquireChannels(actor,owner(w.eventCount+1),BigInt(spec.duration)+1n,spec.channels))return "activity-channel-unavailable";
  return null;
 }
 function start(request,boundary,assessment){
  if(boundary.world!==w||w.time!==boundary.time||w.revision!==boundary.expectedRevision||!boundary.selected||!boundary.admitted)throw Error("Invalid sustained action start boundary");
  const spec=specs.get(request.action),def=definitions.get(request.action),actor=request.inputs[def.roles.actor],p=person(actor);
  if(p.template!=="human"||!living.has(p.state))return {status:"blocked",reason:"actor-ineligible"};
  if(active.size>=maxActive)return {status:"blocked",reason:"active-limit"};
  if(!stockOK(spec,false))return {status:"blocked",reason:"stock-claim-unavailable"};
  const startEvent=w.eventCount+1,duration=BigInt(spec.duration),startedAt=w.time,due=startedAt+duration;
  if(!commitments.acquireChannels(actor,owner(startEvent),duration+1n,spec.channels))return {status:"blocked",reason:"activity-channel-unavailable"};
  const row={startEvent,actor,action:request.action,inputs:clone(request.inputs),fidelity:request.fidelity,startedAt,due,nextAt:startedAt+BigInt(spec.checkEvery)};
  let event;
  const stockCauses=spec.claims.map(c=>w.resourceLastEvent(c.region,c.id)).filter(x=>x!==null),recognition=assessment?.recognitionEvidence??null;
  try{event=record(actor,row,"started","admitted",[...stockCauses,...(recognition??[]).map(r=>r.sourceEvent).filter(x=>x!==null)],{recognition,availabilitySource:assessment?.availabilitySource??null})}catch(e){commitments.releaseChannels(actor,owner(startEvent));throw e}
  if(event.id!==startEvent)throw Error("Unexpected sustained start event");
  adjust(spec,1n);active.set(startEvent,row);scheduler.schedule(rule,task(row));
  return {status:"started",startEvent,due};
 }
 function requestAt(row){
  const rev=w.revision,time=w.time,evidence=observe({world:w,actor:row.actor,time,revision:rev,phase:"continue",descriptor:{action:row.action,inputs:clone(row.inputs),fidelity:row.fidelity}});
  if(w.revision!==rev||w.time!==time)throw Error("Sustained observation mutated world");
  if(!evidence||typeof evidence!=="object"||Array.isArray(evidence)||Object.keys(evidence).some(k=>!["knowledge","capabilities","perceived","available","permission"].includes(k))||["perceived","available","permission"].some(k=>evidence[k]!==undefined&&typeof evidence[k]!=="boolean"))throw Error("Invalid sustained actor evidence");
  return {...evidence,actor:row.actor,action:row.action,inputs:clone(row.inputs),fidelity:row.fidelity,projectionTicks:specs.get(row.action).duration};
 }
 function validRow(row){
  const spec=specs.get(row?.action),def=definitions.get(row?.action);
  if(!spec||!exact(row,["startEvent","actor","action","inputs","fidelity","startedAt","due","nextAt"])||!integer(row.startEvent,1,w.eventCount)||!nat(row.actor)||row.actor>=w.total||!nat(row.startedAt)||!nat(row.due)||!nat(row.nextAt)||row.startedAt>w.time||row.due!==row.startedAt+BigInt(spec.duration)||row.nextAt<=row.startedAt||row.nextAt<w.time||row.nextAt>row.due||row.inputs?.[def.roles.actor]!==row.actor||runtime.preflight({action:row.action,inputs:row.inputs,fidelity:row.fidelity,actor:row.actor,projectionTicks:spec.duration}).status!=="actor-context-required")throw Error("Invalid sustained action checkpoint row");
  if(row.nextAt!==row.due&&(row.nextAt-row.startedAt)%BigInt(spec.checkEvery)!==0n)throw Error("Invalid sustained checkpoint timing");
  const e=w.events(row.startEvent-1,1)[0],r=e?.evidence?.actionLifecycle;
  if(e?.id!==row.startEvent||e.kind!=="activity"||e.activityId!==mechanism||!e.assessment||e.at!==row.startedAt||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==row.actor||e.ranges[0].end!==row.actor+1n||r?.phase!=="started"||r.startEvent!==null||r.actor!==row.actor||r.action!==row.action||r.startedAt!==row.startedAt||r.due!==row.due||r.fidelity!==row.fidelity||fingerprint(r.channels)!==fingerprint(spec.channels)||fingerprint(r.claims)!==fingerprint(spec.claims)||fingerprint(r.parameters)!==fingerprint(row.inputs))throw Error("Missing sustained start provenance");
 }
 let lifecycle;
 scheduler.register({id:rule,saveState:()=>({profile:pinned,active:[...active.values()].sort((a,b)=>a.startEvent-b.startEvent).map(clone)}),loadState:s=>{
  if(s?.profile!==pinned||!Array.isArray(s.active)||s.active.length>maxActive||active.size)throw Error("Incompatible sustained action checkpoint");
  const staged=new Map();
  for(const row of s.active){validRow(row);if(staged.has(row.startEvent))throw Error("Duplicate sustained action");staged.set(row.startEvent,clone(row))}
  for(const row of staged.values()){active.set(row.startEvent,row);adjust(specs.get(row.action),1n)}
 },execute({world,time,activation,schedule}){
  const row=active.get(activation.payload?.startEvent);
  if(world!==w||!row||activation.key!==String(row.startEvent)||row.nextAt!==time)throw Error("Invalid sustained activation");
  const spec=specs.get(row.action),claim=commitments.channelCommitment(row.actor,owner(row.startEvent));
  if(!claim||claim.startedAt!==row.startedAt||claim.expectedUntil!==row.due+1n||fingerprint(claim.channels)!==fingerprint(spec.channels))throw Error("Missing sustained channel claim");
  const p=person(row.actor);
  if(p.template!=="human"||!living.has(p.state)){terminal(row,"interrupted","actor-ineligible");return}
  if(!stockOK(spec,true)){terminal(row,"interrupted","stock-claim-lost",spec.claims.map(c=>w.resourceLastEvent(c.region,c.id)).filter(x=>x!==null));return}
  if(prepare){const rev=w.revision,ready=prepare({world:w,actor:row.actor,time});if(w.revision!==rev||w.time!==time||typeof ready!=="boolean")throw Error("Invalid sustained preparation");if(!ready){schedule(rule,task(row));return}}
  const request=requestAt(row),assessment=lifecycle.inspect(request);
  if(assessment.status!=="eligible"){terminal(row,"interrupted",assessment.status,(assessment.recognitionEvidence??[]).filter(r=>!r.known&&r.sourceEvent!==null).map(r=>r.sourceEvent));return}
  if(time<row.due){row.nextAt=time+BigInt(spec.checkEvery);if(row.nextAt>row.due)row.nextAt=row.due;schedule(rule,task(row));return}
  const before=w.eventCount;let result;
  try{
   result=lifecycle.complete(request,{world:w,time,expectedRevision:w.revision,selected:true,admitted:true,lifecycleStart:row.startEvent});
   const proof=result&&integer(result.id,before+1,w.eventCount)?projectSharedAction(w,result.id):null;
   if(!proof||proof.evidence.action!==row.action||proof.evidence.lifecycleStart!==row.startEvent)throw Error("Sustained action effect did not return its authoritative shared occurrence");
  }catch(error){
   // A trusted authority fault is not a normal interruption or a rollback.
   // Preserve any actual effects; release claims and surface the failure.
   terminal(row,"faulted","authority-error",result&&integer(result.id,before+1,w.eventCount)?[result.id]:[]);
   throw error;
  }
  terminal(row,"completed","effect-committed",[result.id]);
 }});
 lifecycle=runtime.bindLifecycle({profiles:[...specs.values()],start,admission});
 return Object.freeze({configuration:()=>clone(config),active:()=>[...active.values()].sort((a,b)=>a.startEvent-b.startEvent).map(clone),claimed:(region,id)=>held.get(JSON.stringify([region,id]))??0n,
  interrupt({startEvent,expectedRevision,reason}){
   if(w.revision!==expectedRevision||!token(reason))throw Error("Invalid sustained interruption");
   const row=active.get(startEvent);if(!row)return null;
   if(!scheduler.cancel(rule,String(startEvent)))throw Error("Missing sustained activation");
   return terminal(row,"interrupted",reason);
  }});
}
export {installSustainedActions};
