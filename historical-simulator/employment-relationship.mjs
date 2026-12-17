// Actor-owned employment explanations and bounded staffing review.
// A statement is neither an authoritative reason, a finding of misconduct,
// an excuse, nor a legal alteration of an existing service agreement.
import {serviceOccurrenceActive} from "./service-contracts.mjs";
import {scheduledDutyOccurrence} from "./scheduled-duty.mjs";
import {employmentExplanationSchema,prepareEmploymentExplanation,projectInformationPayload,reportMeaning,reportContext} from "./information-payload.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
import {createLocalExpressionChoice,replayLocalExpressionDecision} from "./local-expression-choice.mjs";
import {chooseCognitiveOperation,replayCognitiveChoice} from "./cognitive-cycle.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const appraisalActivity="employment.explanation-appraisal.v1",reviewActivity="employment.relationship-review.v1";
const appraiseOp="he.cognition.appraise-employment-explanation",reviewOp="he.cognition.review-employment-relationship";
const choiceProfile="reference.employment-relationship",speech="cogr.common-person/concept/speak-action";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0,eid=x=>Number.isSafeInteger(x)&&x>0;
const links=xs=>[...new Set(xs.filter(eid))].sort(cmp);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
const clone=structuredClone,eligible=p=>p?.template==="human"&&["susceptible","resistant","incubating","ill"].includes(p.state);
const owned=(e,actor)=>e?.kind==="activity"&&e.template==="human"&&e.assessment&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===actor&&e.ranges[0].end===actor+1n;
const syncProjection=p=>{while(!p.sync({budget:2048}).complete){}};
const appraisalOptions=["consider","withhold"],reviewOptions=["retain","seek-discussion","defer"];
// Explicit reference valuation, not a calibrated psychological model. The
// score is the utility of a particular response, not probability of truth.
function ranking(alternatives,utility){
 return {initial:{usefulness:0n},metrics:{usefulness:{quantity:"usefulness",unit:"ratio",scale:U}},resources:[],
  motivation:{version:1,id:"employment.relationship",forces:[{id:"useful",metric:"usefulness",unit:"ratio",channel:"relationship",lower:1,scale:1}],activation:[{force:"useful",above:0}],tradeoff:{channelWeights:{relationship:1}}},
  limits:{horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:16},
  candidates:alternatives.map(a=>({id:a.id,costs:{},delta:{usefulness:utility(a)}}))};
}
function explanationValue({view}){
 return view.disposition==="consider"?(view.conflict?150000n:600000n):(view.conflict?800000n:400000n);
}
function reviewValue({view}){
 const missing=view.attendance.filter(x=>x.phase==="completion"&&x.status==="no-local-completion-record");
 const completed=view.attendance.filter(x=>x.phase==="completion"&&x.status==="local-completion-recorded");
 const considered=new Set(view.explanations.filter(x=>x.disposition==="consider").map(x=>x.due));
 const unresolved=missing.filter(x=>!considered.has(x.due)).length;
 if(view.disposition==="retain")return completed.length&&!unresolved?750000n:250000n;
 if(view.disposition==="seek-discussion")return unresolved>0?700000n:missing.length>1?550000n:250000n;
 return unresolved>0?350000n:missing.length||!completed.length?650000n:400000n;
}
function installEmploymentRelationship(scheduler,{ledger,obligations,attendance,jobs,runtime,knowledge,exchange,commitments,seed=true,rule="employment.relationship",priority=14}){
 const w=scheduler.world,specs=new Map(),appraisals=[],reviews=[];let cursor=0;
 if(!obligations||!attendance||!runtime?.boundTo(w)||!knowledge?.boundTo(w)||!exchange?.boundTo(w,knowledge)||!exchange.configuration().informationSchemas?.some(x=>x.id===employmentExplanationSchema)||!Array.isArray(jobs)||!jobs.length||!Number.isSafeInteger(priority)||priority<=8)throw Error("Invalid employment relationship configuration");
 function bind(job){
  const c=ledger.serviceContract(job.contract),duty=obligations.calendar({contract:c.id,party:c.worker});
  if(specs.has(c.id))throw Error("Duplicate employment relationship");
  const s={duty,region:c.region};specs.set(c.id,s);return s;
 }
 for(const job of jobs)bind(job);
 const config={version:2,rule,priority,policy:choiceProfile,historyLimit:8,interruptionOpportunity:"after-commitment-release-and-due-retry",specs:[...specs.values()],exchange:exchange.configuration(),information:runtime.informationDefinitions()};
 const expressionChoice=createLocalExpressionChoice({world:w,runtime,observe:()=>({perceived:true,permission:true})});
 const event=id=>{if(!eid(id)||id>w.eventCount)throw Error("Invalid employment relationship event");return w.events(id-1,1)[0]};
 function spec(contract,actor,role){
  const s=specs.get(contract);
  if(!s||s.duty[role]!==actor)throw Error("Employment relationship requires the relevant contract party");
  return s;
 }
 function roster(s,actor,due,before){
  return attendance.observations({contract:s.duty.agreement,actor}).filter(x=>x.event<before&&x.occurrence.due<=due).slice(-16).map(x=>({event:x.event,due:x.occurrence.due,phase:x.phase,status:x.status}));
 }
 function claim(expression,actor,before){
  const view=exchange.read(actor,expression),report=view?.information?.report;
  if(view?.information?.status!=="understood"||report?.schema!==employmentExplanationSchema||!eid(view.interpretation)||view.interpretation>=before)throw Error("Explanation requires the employer's understood local interpretation");
  const {agreement,due,reason}=report.values,s=spec(agreement,actor,"obligee");
  if(report.reporter!==s.duty.obligor)throw Error("Explanation is not from the contracted employee");
  const occurrence=scheduledDutyOccurrence(s.duty,due);
  return {s,occurrence,reason,reporter:report.reporter,interpretation:view.interpretation};
 }
 function appraisalPlan(actor,expression,disposition,before){
  if(!appraisalOptions.includes(disposition))throw Error("Invalid explanation appraisal disposition");
  const {s,occurrence,reason,reporter,interpretation}=claim(expression,actor,before);
  const local=roster(s,actor,occurrence.due,before).filter(x=>x.due===occurrence.due);
  const conflict=reason==="unable-to-attend"&&local.some(x=>x.status==="local-start-recorded")||
   reason==="unable-to-complete"&&local.some(x=>x.status==="local-completion-recorded");
  // Only the received claim and the employer's actual samples enter this
  // view. No private basis, neutral outcome, or objective cause is read.
  return {version:1,profile:choiceProfile,actor,occurrence,expression,interpretation,reporter,reason,disposition,conflict,attendance:local,causes:links([interpretation,...local.map(x=>x.event)])};
 }
 function reviewPlan(actor,contract,due,disposition,before){
  if(!reviewOptions.includes(disposition))throw Error("Invalid relationship review disposition");
  const s=spec(contract,actor,"obligee"),occurrence=scheduledDutyOccurrence(s.duty,due);
  const local=roster(s,actor,due,before),explanations=appraisals.filter(x=>x.event<before&&x.actor===actor&&x.occurrence.agreement===contract&&x.occurrence.due<=due).slice(-8).map(x=>({event:x.event,due:x.occurrence.due,reason:x.reason,disposition:x.disposition}));
  const previous=reviews.findLast(x=>x.event<before&&x.actor===actor&&x.occurrence.agreement===contract&&x.occurrence.due===due)??null;
  if(!local.some(x=>x.due===due)&&!explanations.some(x=>x.due===due))return null;
  if(previous&&same(previous.attendance,local)&&same(previous.explanations,explanations))return null;
  return {version:1,profile:choiceProfile,actor,occurrence,disposition,attendance:local,explanations,previous:previous?.event??null,causes:links([...local.map(x=>x.event),...explanations.map(x=>x.event),previous?.event])};
 }
 function sync(){
  syncProjection(knowledge);syncProjection(exchange);
  const page=w.mechanismEvents(cursor,[appraisalActivity,reviewActivity]);
  for(const e of page.events){
   const isAppraisal=e.activityId===appraisalActivity,r=isAppraisal?e.evidence?.employmentExplanationAppraisal:e.evidence?.employmentRelationshipReview;
   if(!r||!owned(e,r.actor)||!eligible(e))throw Error("Invalid actor-owned employment assessment");
   const p=isAppraisal?appraisalPlan(r.actor,r.expression,r.disposition,e.id):reviewPlan(r.actor,r.occurrence?.agreement,r.occurrence?.due,r.disposition,e.id);
   if(!p||!same(r,p)||!same(e.causes,p.causes)||isAppraisal&&appraisals.some(x=>x.actor===r.actor&&x.expression===r.expression))throw Error("Invalid employment relationship history");
   (isAppraisal?appraisals:reviews).push({event:e.id,...clone(r)});
  }
  cursor=page.next;
 }
 function append(actor,activity,r,key){
  const p=w.locate(actor);
  const e=w.recordAssessment({expectedRevision:w.revision,region:p.region,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],activityId:activity,reason:activity===appraisalActivity?"Employer appraises communicated claim":"Employer reviews continuing relationship",causes:r.causes,evidence:{[key]:r}});
  sync();return {effect:e.id,status:r.disposition};
 }
 function verify(actor,input,result,activity,key,plan){
  if(result.effect===null)return false;
  const e=event(result.effect),r=e.evidence?.[key],expected=plan(e.id);
  return !!expected&&owned(e,actor)&&e.activityId===activity&&same(r,expected)&&same(e.causes,expected.causes)&&result.status===expected.disposition;
 }
 const operations=[
  {id:appraiseOp,version:1,configuration:config,execute({actor,input,expectedRevision}){
   if(w.revision!==expectedRevision||appraisals.some(x=>x.actor===actor&&x.expression===input.expression))throw Error("Invalid or duplicate explanation appraisal");
   return append(actor,appraisalActivity,appraisalPlan(actor,input.expression,input.disposition,w.eventCount+1),"employmentExplanationAppraisal");
  },verify({actor,input,result}){return verify(actor,input,result,appraisalActivity,"employmentExplanationAppraisal",before=>appraisalPlan(actor,input.expression,input.disposition,before))}},
  {id:reviewOp,version:1,configuration:config,execute({actor,input,expectedRevision}){
   if(w.revision!==expectedRevision)throw Error("Stale relationship review");
   const r=reviewPlan(actor,input.contract,input.due,input.disposition,w.eventCount+1);
   if(!r)throw Error("Relationship review requires new actor-owned context");
   return append(actor,reviewActivity,r,"employmentRelationshipReview");
  },verify({actor,input,result}){return verify(actor,input,result,reviewActivity,"employmentRelationshipReview",before=>reviewPlan(actor,input.contract,input.due,input.disposition,before))}}
 ];
 const current=()=>({expectedRevision:w.revision});
 function prepare({actor,contract,due,reason,basis=null,expectedRevision}){
  spec(contract,actor,"obligor");syncProjection(knowledge);
  return prepareEmploymentExplanation({world:w,knowledge,obligations,actor,agreement:contract,due,reason,basis,expectedRevision});
 }
 function express({actor,payload,expectedRevision}){
  if(w.revision!==expectedRevision)throw Error("Stale employment expression");
  syncProjection(knowledge);
  const p=projectInformationPayload(w,payload),s=spec(p.values.agreement,actor,"obligor");
  if(p.schema!==employmentExplanationSchema||p.actor!==actor)throw Error("Foreign employee explanation payload");
  scheduledDutyOccurrence(s.duty,p.values.due);
  const a=ranking([{id:"explain"}],()=>650000n);
  return expressionChoice.choose({actor,expectedRevision,topic:"employment."+s.duty.agreement,phase:"explanation",...a,candidates:a.candidates.map(c=>({...c,recipient:s.duty.obligee,meaning:reportMeaning,ticks:1})),causes:[payload]});
 }
 function receive({actor,expression,attentive,expectedRevision}){
  if(w.revision!==expectedRevision||typeof attentive!=="boolean")throw Error("Invalid employment explanation reception");
  const a=projectSharedAction(w,expression)?.evidence;
  if(a?.action!==speech||a.parameters.recipient!==actor||a.parameters.meaning!==reportMeaning)throw Error("Foreign employee expression");
  const p=reportContext(w,a.actor,a.contextEvents,a.corpusRevision),s=spec(p.values.agreement,actor,"obligee");
  if(p.schema!==employmentExplanationSchema||a.actor!==s.duty.obligor)throw Error("Foreign employee explanation");
  scheduledDutyOccurrence(s.duty,p.values.due);
  syncProjection(knowledge);syncProjection(exchange);
  exchange.transmit({expression,...current()});syncProjection(knowledge);
  exchange.expose({expression,actor,...current()});syncProjection(knowledge);
  if(!exchange.perceive({expression,actor,attentive,...current()}))return null;
  syncProjection(knowledge);return exchange.interpret({expression,actor,...current()});
 }
 function appraise({actor,expression,expectedRevision}){
  if(w.revision!==expectedRevision)throw Error("Stale explanation appraisal");
  sync();if(appraisals.some(x=>x.actor===actor&&x.expression===expression))throw Error("Explanation already appraised");
  const offers=appraisalOptions.map(disposition=>{
   const p=appraisalPlan(actor,expression,disposition,w.eventCount+1);
   return {id:disposition,operation:appraiseOp,input:{expression,disposition},view:{reason:p.reason,due:p.occurrence.due,reporter:p.reporter,disposition,conflict:p.conflict,attendance:p.attendance},causes:p.causes};
  });
  return chooseCognitiveOperation({world:w,actor,profile:choiceProfile,operations,discover:()=>offers,appraise:({alternatives})=>ranking(alternatives,explanationValue),expectedRevision});
 }
 function review({actor,contract,due,expectedRevision}){
  if(w.revision!==expectedRevision||due>w.time)throw Error("Invalid relationship review boundary");
  sync();
  if(ledger.serviceContract(contract).termination)return null;
  const offers=reviewOptions.flatMap(disposition=>{
   const p=reviewPlan(actor,contract,due,disposition,w.eventCount+1);
   return p?[{id:disposition,operation:reviewOp,input:{contract,due,disposition},view:{disposition,attendance:p.attendance,explanations:p.explanations},causes:p.causes}]:[];
  });
  return chooseCognitiveOperation({world:w,actor,profile:choiceProfile,operations,discover:()=>offers,appraise:({alternatives})=>ranking(alternatives,reviewValue),expectedRevision});
 }
 // Consider an explanation when actual interruption releases the worker,
 // with a second opportunity at the due boundary if the first was missed.
 // An occupied worker is not assumed to remain available until the due tick.
 function attemptExplanation(s,due,basis=null){
  const actor=s.duty.obligor,employer=s.duty.obligee,p=w.locate(actor),q=w.locate(employer);
  if(!eligible(p)||!eligible(q)||p.region!==q.region||commitments?.owner(actor)||commitments?.owner(employer))return;
  basis??=w.entityHistory(actor,0,{mechanisms:["employment.shift-interrupted.v1"]}).findLast(e=>e.activityId==="employment.shift-interrupted.v1"&&owned(e,actor)&&e.evidence?.contract===s.duty.agreement&&e.evidence.workBoundary===due);
  if(!basis)return;
  sync();
  // An understood and appraised explanation is not repeated at the due
  // boundary. The journal, not an ephemeral callback flag, owns this check.
  if(appraisals.some(x=>x.actor===employer&&x.reporter===actor&&x.occurrence.agreement===s.duty.agreement&&x.occurrence.due===due&&x.reason==="unable-to-complete"))return;
  const payload=prepare({actor,contract:s.duty.agreement,due,reason:"unable-to-complete",basis:basis.id,...current()});
  const chosen=express({actor,payload:payload.id,...current()});
  if(chosen.expression===null)return;
  // Attentive local reception here is an explicit reference assumption.
  const interpreted=receive({actor:employer,expression:chosen.expression,attentive:true,...current()});
  if(interpreted?.evidence.localSignal.information?.status==="understood")appraise({actor:employer,expression:chosen.expression,...current()});
 }
 function onInterrupted(actor,id){
  const basis=event(id),v=basis.evidence,s=spec(v?.contract,actor,"obligor");
  if(!owned(basis,actor)||basis.activityId!=="employment.shift-interrupted.v1"||basis.at!==w.time||v.version!==1)throw Error("Invalid current employment interruption opportunity");
  scheduledDutyOccurrence(s.duty,v.workBoundary);
  attemptExplanation(s,v.workBoundary,basis);
 }
 const task=(s,due)=>({key:"relationship:"+s.duty.agreement,at:due,priority,payload:{contract:s.duty.agreement,due}});
 scheduler.register({id:rule,saveState:()=>config,loadState:v=>{if(!same(v,config))throw Error("Incompatible employment relationship profile")},execute:({time,activation,schedule})=>{
  const s=specs.get(activation.payload?.contract),due=activation.payload?.due;
  if(!s||activation.key!==task(s,due).key||activation.priority!==priority||time!==due||!same(activation.payload,task(s,due).payload))throw Error("Invalid employment relationship activation");
  scheduledDutyOccurrence(s.duty,due);
  if(!serviceOccurrenceActive(ledger.serviceContract(s.duty.agreement),due))return;
  attemptExplanation(s,due);
  if(eligible(w.locate(s.duty.obligee)))review({actor:s.duty.obligee,contract:s.duty.agreement,due,...current()});
  const next=due+s.duty.every;if(next<s.duty.until)schedule(rule,task(s,next));
 }});
 function enqueue(s){scheduler.schedule(rule,task(s,s.duty.firstDue));}
 if(seed)for(const s of specs.values())enqueue(s);
 function register(job,{live=true}={}){const s=bind(job);if(live)enqueue(s);}
 function history({actor,contract}){
  spec(contract,actor,"obligee");sync();
  return {explanations:clone(appraisals.filter(x=>x.actor===actor&&x.occurrence.agreement===contract)),reviews:clone(reviews.filter(x=>x.actor===actor&&x.occurrence.agreement===contract))};
 }
 function verifyHistory(){
  sync();const effects=new Set();
  for(const e of w.mechanismEvents(0,["shared.cognitive-choice.v1","shared.local-expression-decision.v1"]).events){
   if(e.evidence?.cognitiveChoice?.profile===choiceProfile){
    const r=replayCognitiveChoice(w,e.id,operations);
    if(r.result?.effect!==null&&r.result?.effect!==undefined)effects.add(r.result.effect);
   }else if(e.evidence?.localExpressionDecision?.phase==="explanation"&&e.evidence.localExpressionDecision.topic.startsWith("employment."))replayLocalExpressionDecision(w,e.id);
  }
  if([...appraisals,...reviews].some(x=>!effects.has(x.event)))throw Error("Employment assessment lacks selected cognitive operation");
  return appraisals.length+reviews.length;
 }
 return {register,prepare,express,receive,appraise,review,history,verifyHistory,onInterrupted,replay:eventId=>{sync();return replayCognitiveChoice(w,eventId,operations)}};
}
export {installEmploymentRelationship,appraisalActivity,reviewActivity};
