import {createScheduledNavigationTrust} from "./navigation-trust-choice.mjs";
// First autonomous information-seeking reference episode. The target is a
// perceived local connection; the response reads the responder's own
// discovery projection only after understanding the actual typed question.
// All quantities in appraisal callbacks are model hypotheses.
import {navigationBeliefPredicate,reportedNavigationBelief} from "./navigation-beliefs.mjs";
import {createLocalExpressionChoice} from "./local-expression-choice.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {prepareNavigationQuestion,prepareNavigationReport,projectInformationPayload,requestMeaning,reportMeaning,navigationQuestionSchema,navigationReportSchema} from "./information-payload.mjs";
import {validateActionContext,projectSharedAction} from "./shared-semantic-evidence.mjs";
const speech="cogr.common-person/concept/speak-action",refusal="cogr.common-communication/concept/refusal",nat=x=>typeof x==="bigint"&&x>=0n,eid=x=>Number.isSafeInteger(x)&&x>0,ratio=x=>nat(x)&&x<=1000000n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const clone=x=>structuredClone(x),cmp=(a,b)=>a<b?-1:a>b?1:0,canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x)),living=new Set(["susceptible","resistant","incubating","ill"]);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
function createNavigationInquiryEpisode(scheduler,{runtime,knowledge,exchange,discovery,reports,beliefs=null,rankedTrust=null,id,asker,respondent,node,edge,mode,firstAt,every=1n,appraisalProfile,appraise,observe,attend,perceiveSubject,syncBudget=2048,priority=4,seed=true,measure=false},prepared=null){
 const w=scheduler.world;
 if(!runtime?.boundTo(w)||!knowledge?.boundTo(w)||!exchange?.boundTo(w,knowledge)||!discovery?.boundTo(w)||!reports?.boundTo(w)||beliefs!==null&&!beliefs.boundTo(w)||!token(id)||![node,edge,mode,appraisalProfile].every(token)||!nat(asker)||!nat(respondent)||asker===respondent||[asker,respondent].some(a=>a>=w.total||w.locate(a).template!=="human")||!nat(firstAt)||!nat(every)||every===0n||seed&&firstAt<w.time||typeof appraise!=="function"||typeof observe!=="function"||typeof attend!=="function"||typeof perceiveSubject!=="function"||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid navigation inquiry configuration");
 const contract=runtime.definitions().find(c=>c.action===speech);
 if(!contract||!runtime.enabled().includes(speech)||contract.version!==2||contract.timing.projectionMinTicks>1||contract.timing.projectionMaxTicks<1||runtime.lifecycleDefinitions().some(c=>c.action===speech)||![requestMeaning,reportMeaning,refusal].every(m=>contract.conceptValues.meaning.includes(m))||!exchange.configuration().informationSchemas?.some(d=>d.id===navigationQuestionSchema)||reports.configuration().topologyVersion!==discovery.topologyVersion())throw Error("Incompatible navigation inquiry contract");
 if(beliefs!==null){const b=beliefs.configuration(),source=b.sources.find(x=>x.id===reportedNavigationBelief);if(source?.predicate!==navigationBeliefPredicate||fingerprint(source.configuration.reportProfile)!==fingerprint(reports.configuration()))throw Error("Incompatible inquiry belief profile")}
 const trust=createScheduledNavigationTrust({world:w,reports,exchange,rankedTrust,beliefs});
 const configuration={version:1,id,...(trust?{rankedTrust:trust.configuration}:{}),asker,respondent,node,edge,mode,firstAt,every,priority,syncBudget,appraisalProfile,contract,knowledge:knowledge.configuration(),exchange:exchange.configuration(),reports:reports.configuration(),discovery:prepared===null?discovery.configuration():{topologyVersion:discovery.topologyVersion()},...(beliefs===null?{}:{beliefs:beliefs.configuration()})},pinned=fingerprint(configuration),rule="shared.navigation-inquiry."+id;
 const chooser=createLocalExpressionChoice({world:w,runtime,observe,measure});
 let state={phase:"request",nextAt:firstAt,question:prepared,request:null,requestInterpretation:null,payload:null,response:null,responseInterpretation:null,appraisal:null,lastDecision:null,reason:null,...(beliefs===null?{}:{beliefAdmission:null,beliefEvaluation:null})};
 const task=()=>({key:id,at:state.nextAt,priority,payload:{id}}),ready=(budget=syncBudget)=>[knowledge,discovery,exchange,reports,...(beliefs===null?[]:[beliefs])].every(p=>p.sync({budget}).complete)&&(!trust||trust.ready(budget));
 const settle=()=>{if(!ready(32))throw Error("Unexpected inquiry stage synchronization backlog")};
 const local=()=>{const a=w.locate(asker),b=w.locate(respondent);return a.region===b.region&&[a,b].every(p=>p.template==="human"&&living.has(p.state))};
 const finish=reason=>{state.phase="done";state.nextAt=null;state.reason=reason};
 const event=e=>{if(!eid(e)||e>w.eventCount)throw Error("Invalid inquiry event");const row=w.events(e-1,1)[0];if(row?.id!==e)throw Error("Missing inquiry event");return row};
 function record(actor,kind,causes,data){
  const p=w.locate(actor);
  return w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:"shared.navigation-inquiry.v1",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled navigation inquiry "+kind,causes:[...new Set(causes.filter(eid))].sort(cmp),evidence:{navigationInquiry:{version:1,id,kind,actor,phase:state.phase,...clone(data)}}});
 }
 function evaluate(actor,phase,allowed,causes,context){
  const at=w.time,revision=w.revision,sourceEvents=validateActionContext(w,actor,causes);
  // A trusted configured model sees only the offered actor-local inputs.
  // No responder's discovery or global physical state is passed to asker.
  const a=appraise({actor,phase,at,revision,id,candidates:clone(allowed),causes:sourceEvents,context:clone(context)});
  if(w.time!==at||w.revision!==revision)throw Error("Inquiry appraisal mutated world");
  if(a===null)return null;
  if(!exact(a,["initial","metrics","resources","motivation","limits","candidates",...(phase==="appraisal"?["trust"]:[])])||phase==="appraisal"&&!ratio(a.trust)||!Array.isArray(a.candidates)||a.candidates.length>allowed.length||new Set(a.candidates.map(c=>c.id)).size!==a.candidates.length||a.candidates.some(c=>!allowed.some(x=>x.id===c.id)||Object.keys(c).some(k=>!["id","costs","delta","successBps"].includes(k))))throw Error("Invalid inquiry appraisal");
  return {...a,candidates:a.candidates.map(c=>({...c,...allowed.find(x=>x.id===c.id),ticks:1}))};
 }
 function express(actor,allowed,causes,context){
  const a=evaluate(actor,state.phase,allowed,causes,context);
  if(!a?.candidates.length){state.lastDecision=record(actor,"no-candidates",causes,{}).id;return null}
  const r=chooser.choose({actor,expectedRevision:w.revision,topic:id,phase:state.phase,causes,...a});state.lastDecision=r.record.id;
  if(r.startEvent!==null)throw Error("Inquiry requires instant expression");
  return r.expression;
 }
 function deliver(expression,actor){
  settle();exchange.transmit({expression,expectedRevision:w.revision});exchange.expose({expression,actor,expectedRevision:w.revision});settle();
  const time=w.time,revision=w.revision,attentive=attend({actor,phase:state.phase,expression,time,revision,id});
  if(w.time!==time||w.revision!==revision||typeof attentive!=="boolean")throw Error("Invalid inquiry attention");
  if(!exchange.perceive({expression,actor,attentive,expectedRevision:revision}))return null;
  settle();exchange.interpret({expression,actor,expectedRevision:w.revision});settle();return exchange.read(actor,expression);
 }
 function step(){
  if(state.phase!=="appraisal"&&!local()){finish("participants-unavailable");return}
  if(state.phase==="request"){
   const revision=w.revision,time=w.time,perceived=perceiveSubject({actor:asker,node,edge,mode,at:time,revision,id});
   if(w.revision!==revision||w.time!==time||typeof perceived!=="boolean")throw Error("Invalid inquiry subject perception");
   if(!perceived){finish("subject-not-perceived");return}
   if(!discovery.assessObservation({actor:asker,node,edge,mode,expectedRevision:revision}).available){finish("subject-unavailable");return}
   if(!knowledge.evidence(asker,{knowledge:[requestMeaning,...exchange.configuration().informationSchemas.find(d=>d.id===navigationQuestionSchema).concepts]}).rows.every(r=>r.known)){finish("subject-unrecognized");return}
   if(state.question===null){
    state.question=prepareNavigationQuestion({world:w,knowledge,discovery,actor:asker,node,edge,mode,perceived:true,expectedRevision:w.revision}).id;
    settle();
   }
   const e=express(asker,[{id:"request",recipient:respondent,meaning:requestMeaning}],[state.question],{subject:projectInformationPayload(w,state.question).values});
   if(e===null){finish("request-not-selected");return}
   state.request=e;const v=deliver(e,respondent);state.requestInterpretation=v?.interpretation??null;
   if(v?.information?.status!=="understood"||!v.information.question){finish("question-not-understood");return}
   state.phase="response";
  }else if(state.phase==="response"){
   const v=exchange.read(respondent,state.request),question=v?.information?.question?.values;
   if(!question||question.topologyVersion!==discovery.topologyVersion()){finish("question-not-understood");return}
   const own=discovery.knownObservation(respondent,{edge:question.edge,mode:question.mode}),schema=exchange.configuration().informationSchemas.find(d=>d.id===navigationReportSchema);
   const recognizes=knowledge.evidence(respondent,{knowledge:[reportMeaning,...schema.concepts]}).rows.every(r=>r.known);
   const allowed=[{id:"refuse",recipient:asker,meaning:refusal}],causes=[state.requestInterpretation];let values=null;
   if(own&&recognizes){
    const p=prepareNavigationReport({world:w,knowledge,discovery,actor:respondent,edge:question.edge,mode:question.mode,expectedRevision:w.revision});state.payload=p.id;causes.push(p.id);values=projectInformationPayload(w,p.id).values;allowed.push({id:"report",recipient:asker,meaning:reportMeaning});settle();
   }
   const e=express(respondent,allowed,causes,{question,ownObservation:values});
   if(e===null){finish("response-not-selected");return}
   state.response=e;const received=deliver(e,asker);state.responseInterpretation=received?.interpretation??null;
   if(received?.meaning===refusal){finish("refused");return}
   if(received?.information?.status!=="understood"||!received.information.report){finish("response-not-understood");return}
   const report=received.information.report.values;
   if(report.edge!==question.edge||report.mode!==question.mode||report.topologyVersion!==question.topologyVersion){finish("response-mismatch");return}
   state.phase="appraisal";
  }else if(state.phase==="appraisal"){
   const person=w.locate(asker);
   if(person.template!=="human"||!living.has(person.state)){finish("recipient-unavailable");return}
   if(trust){
    const chosen=trust.choose(asker,state.response);
    state.appraisal=chosen.appraisal;state.lastDecision=chosen.decision;
    finish(chosen.reason);return;
   }
   const received=exchange.read(asker,state.response),causes=[state.responseInterpretation],a=evaluate(asker,"appraisal",[{id:"accept-report"}],causes,{report:received.information.report});
   const opening=a?{actor:asker,at:w.time,revision:w.revision,quantities:clone(a.initial)}:null,subject={template:person.template,state:person.state,tags:["scope:individual-choice"]};
   let graph=null,choices=[],decision=null;
   if(a?.candidates.length){const c=a.candidates[0];choices=[{id:c.id,costs:clone(c.costs)}];graph={initial:clone(a.initial),metrics:clone(a.metrics),roots:{[c.id]:c.id},actions:[{id:c.id,ticks:1,requires:[],minimum:clone(c.costs),delta:clone(c.delta),...(c.successBps===undefined?{}:{successBps:c.successBps})}]};decision=rankIndividualChoices({actor:asker,subject,opening,resources:a.resources,motivation:a.motivation,limits:a.limits,choices,graph})}
   const chosen=decision?.selected==="accept-report",e=reports.appraise({actor:asker,expression:state.response,trust:a?.trust??0n,selected:chosen,expectedRevision:w.revision});
   state.appraisal=e.id;state.lastDecision=record(asker,"appraisal-choice",[...causes,e.id],{opening,subject,resources:a?.resources??null,motivation:a?.motivation??null,limits:a?.limits??null,choices,graph,decision,appraisal:e.id}).id;
   // Opt-in policy: a selected and actually accepted report is admitted
   // as evidence, not as a resolved belief. Existing contrary evidence
   // can still defeat or contest it. No automatic revision or travel.
   if(beliefs!==null&&e.evidence.navigationReport.status==="accepted"){
    settle();
    const admitted=beliefs.ingest({actor:asker,binding:reportedNavigationBelief,sourceEvent:e.id,expectedRevision:w.revision});
    state.beliefAdmission={status:admitted.status,event:admitted.event?.id??null,previous:admitted.previous};
    const subject={topologyVersion:discovery.topologyVersion(),edge,mode};
    state.beliefEvaluation=beliefs.evaluate({actor:asker,predicate:navigationBeliefPredicate,subject,expectedRevision:w.revision}).id;
   }
   finish(e.evidence.navigationReport.status);
  }else throw Error("Invalid inquiry phase");
 }
 function validate(s){
  if(!exact(s,Object.keys(state))||!["request","response","appraisal","done"].includes(s.phase)||(s.phase==="done"?s.nextAt!==null||typeof s.reason!=="string":!nat(s.nextAt)||s.nextAt<w.time||s.nextAt<firstAt||(s.nextAt-firstAt)%every!==0n||s.reason!==null))throw Error("Invalid inquiry checkpoint");
  for(const k of ["question","request","requestInterpretation","payload","response","responseInterpretation","appraisal","lastDecision"])if(s[k]!==null)event(s[k]);
  if(prepared!==null&&s.question!==prepared)throw Error("Changed prepared inquiry question");
  if(s.question!==null){const p=projectInformationPayload(w,s.question);if(p.actor!==asker||p.schema!==navigationQuestionSchema||p.values.node!==node||p.values.edge!==edge||p.values.mode!==mode||p.values.topologyVersion!==discovery.topologyVersion())throw Error("Invalid inquiry question checkpoint")}
  if(s.payload!==null){const p=projectInformationPayload(w,s.payload);if(p.actor!==respondent||p.schema!==navigationReportSchema||p.values.edge!==edge||p.values.mode!==mode||p.values.topologyVersion!==discovery.topologyVersion())throw Error("Invalid inquiry response payload checkpoint")}
  const checkExpression=(id,actor,recipient,meanings,payload)=>{const p=projectSharedAction(w,id);if(!p||p.evidence.action!==speech||p.evidence.actor!==actor||p.evidence.parameters.recipient!==recipient||!meanings.includes(p.evidence.parameters.meaning)||payload!==null&&p.evidence.parameters.meaning!==refusal&&!p.evidence.contextEvents?.includes(payload))throw Error("Invalid inquiry expression checkpoint")};
  if(s.request!==null)checkExpression(s.request,asker,respondent,[requestMeaning],s.question);
  if(s.response!==null)checkExpression(s.response,respondent,asker,[refusal,reportMeaning],s.payload);
  const checkInterpretation=(id,expression,recipient)=>{const e=event(id),r=e.evidence?.localSignal;if(r?.phase!=="interpretation"||r.expression!==expression||r.recipient!==recipient||r.profile!==exchange.configuration().id)throw Error("Invalid inquiry interpretation checkpoint")};
  if(s.requestInterpretation!==null)checkInterpretation(s.requestInterpretation,s.request,respondent);
  if(s.responseInterpretation!==null)checkInterpretation(s.responseInterpretation,s.response,asker);
  if(s.appraisal!==null){const r=event(s.appraisal).evidence?.navigationReport;if(r?.actor!==asker||r.expression!==s.response||r.interpretation!==s.responseInterpretation)throw Error("Invalid inquiry appraisal checkpoint")}
  if(beliefs!==null){
   if((s.beliefAdmission===null)!==(s.beliefEvaluation===null))throw Error("Incomplete inquiry belief evidence");
   if(s.beliefAdmission!==null){const a=s.beliefAdmission,b=event(s.beliefEvaluation).evidence?.beliefEvaluation;if(!["ingested","duplicate-origin","conflicting-origin","superseded-observation","lineage-limit"].includes(a.status)||!b||b.profile!==beliefs.configuration().id||b.result.actor!==asker||b.result.predicate!==navigationBeliefPredicate||b.result.subject.edge!==edge||b.result.subject.mode!==mode||b.result.subject.topologyVersion!==discovery.topologyVersion()||!s.appraisal||s.beliefEvaluation<=s.appraisal)throw Error("Invalid inquiry belief checkpoint");if(a.status==="ingested"){const r=event(a.event).evidence?.beliefEvidence;if(r?.actor!==asker||r.sourceEvent!==s.appraisal||r.profile!==beliefs.configuration().id||a.event>=s.beliefEvaluation||r.previous!==a.previous)throw Error("Invalid inquiry belief admission")}else if(a.event!==null)throw Error("Unexpected inquiry belief admission")}
  }
  if(trust&&(s.appraisal!==null||s.reason==="appraisal-not-selected"||s.responseInterpretation!==null&&event(s.lastDecision).evidence?.cognitiveChoice)){
   trust.validate({actor:asker,expression:s.response,interpretation:s.responseInterpretation,decision:s.lastDecision,appraisal:s.appraisal,reason:s.reason});
  }else if(s.lastDecision!==null){const e=event(s.lastDecision);if(e.evidence?.navigationInquiry?.id!==id&&e.evidence?.localExpressionDecision?.topic!==id)throw Error("Invalid inquiry decision checkpoint")}
  if(s.phase==="response"&&(!s.question||!s.request||!s.requestInterpretation)||s.phase==="appraisal"&&(!s.response||!s.responseInterpretation||!s.payload))throw Error("Incomplete inquiry checkpoint");
 }
 function advance(){
  if(state.phase==="done"||w.time!==state.nextAt)throw Error("Invalid inquiry activation time");
  step();if(state.phase!=="done")state.nextAt=w.time+every;
 }
 const api=Object.freeze({configuration:()=>clone(configuration),state:()=>clone(state),definitions:()=>chooser.definitions(),semanticCoverage:()=>chooser.semanticCoverage()});
 return {rule,id,task,seed,pinned,api,ready,advance,restore:s=>{validate(s);state=clone(s)}};
}
function installNavigationInquiry(scheduler,options){
 const {rule,id,task,seed,pinned,api,ready,advance,restore}=createNavigationInquiryEpisode(scheduler,options);
 scheduler.register({id:rule,saveState:()=>({profile:pinned,state:api.state()}),loadState:s=>{
  if(s?.profile!==pinned)throw Error("Incompatible navigation inquiry profile");restore(s.state);
 },execute({world,time,activation,schedule}){
  if(world!==scheduler.world||api.state().nextAt!==time||activation.key!==id||activation.payload?.id!==id)throw Error("Invalid navigation inquiry activation");
  if(ready())advance();
  if(api.state().phase!=="done")schedule(rule,task());
 }});
 if(seed)scheduler.schedule(rule,task());
 return api;
}
export {installNavigationInquiry,createNavigationInquiryEpisode};
