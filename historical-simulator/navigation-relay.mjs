import {createScheduledNavigationTrust} from "./navigation-trust-choice.mjs";
// Scheduled exact-person forwarding episode. The source is a received report,
// not a global observation. The sender may select a recipient and a claim
// variant or remain silent. Acceptance is a separate recipient decision.
import {createLocalExpressionChoice} from "./local-expression-choice.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {prepareNavigationRelay,projectInformationPayload,reportMeaning,navigationReportSchema} from "./information-payload.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
import {navigationBeliefPredicate,reportedNavigationBelief} from "./navigation-beliefs.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const U=1000000n,nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U,eid=x=>Number.isSafeInteger(x)&&x>0,cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x,fingerprint=x=>encodeCheckpoint(canonical(x));
const living=new Set(["susceptible","resistant","incubating","ill"]),speech="cogr.common-person/concept/speak-action";
function installNavigationRelay(scheduler,{runtime,knowledge,exchange,reports,beliefs=null,rankedTrust=null,id,sender,sourceExpression,recipients,variants,firstAt,every=1n,appraisalProfile,appraise,observe,attend,syncBudget=2048,priority=4,seed=true,measure=false}){
 const w=scheduler.world;
 if(!runtime?.boundTo(w)||!knowledge?.boundTo(w)||!exchange?.boundTo(w,knowledge)||!reports?.boundTo(w)||beliefs!==null&&!beliefs.boundTo(w)||!token(id)||!nat(sender)||sender>=w.total||!eid(sourceExpression)||!Array.isArray(recipients)||!recipients.length||recipients.length>8||new Set(recipients).size!==recipients.length||recipients.some(a=>!nat(a)||a===sender||a>=w.total)||!Array.isArray(variants)||!variants.length||variants.length>4||new Set(variants.map(v=>v?.id)).size!==variants.length||!nat(firstAt)||!nat(every)||every===0n||seed&&firstAt<w.time||!token(appraisalProfile)||typeof appraise!=="function"||typeof observe!=="function"||typeof attend!=="function"||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid navigation relay episode");
 for(const v of variants)if(!v||!token(v.id)||v.id.length>64||Object.keys(v).some(k=>!["id","attribution","confidence","available","expectedTicks"].includes(k))||v.attribution!==undefined&&!["named","withheld"].includes(v.attribution)||v.confidence!==undefined&&!ratio(v.confidence)||v.available!==undefined&&typeof v.available!=="boolean"||v.expectedTicks!==undefined&&(!nat(v.expectedTicks)||v.expectedTicks===0n))throw Error("Invalid relay variant");
 const contract=runtime.definitions().find(c=>c.action===speech),schema=exchange.configuration().informationSchemas?.find(d=>d.id===navigationReportSchema);
 if(!contract||!runtime.enabled().includes(speech)||contract.version!==2||contract.timing.projectionMinTicks>1||contract.timing.projectionMaxTicks<1||runtime.lifecycleDefinitions().some(c=>c.action===speech)||!contract.conceptValues.meaning.includes(reportMeaning)||!schema?.relayPolicy)throw Error("Incompatible relay episode contract");
 if(beliefs!==null){const s=beliefs.configuration().sources.find(x=>x.id===reportedNavigationBelief);if(s?.predicate!==navigationBeliefPredicate||fingerprint(s.configuration.reportProfile)!==fingerprint(reports.configuration()))throw Error("Incompatible relay belief profile")}
 const orderedRecipients=[...recipients].sort(cmp),orderedVariants=clone(variants).sort((a,b)=>cmp(a.id,b.id));
 const trust=createScheduledNavigationTrust({world:w,reports,exchange,rankedTrust,beliefs});
 const configuration={version:1,id,...(trust?{rankedTrust:trust.configuration}:{}),sender,sourceExpression,recipients:orderedRecipients,variants:orderedVariants,firstAt,every,appraisalProfile,syncBudget,priority,contract,knowledge:knowledge.configuration(),exchange:exchange.configuration(),reports:reports.configuration(),beliefs:beliefs?.configuration()??null},pinned=fingerprint(configuration),rule="shared.navigation-relay."+id;
 const chooser=createLocalExpressionChoice({world:w,runtime,observe,measure});
 let state={phase:"forward",nextAt:firstAt,expression:null,recipient:null,interpretation:null,payload:null,decision:null,appraisal:null,appraisalDecision:null,beliefAdmission:null,beliefEvaluation:null,reason:null};
 const task=()=>({key:id,at:state.nextAt,priority,payload:{id}}),ready=(budget=syncBudget)=>[knowledge,exchange,reports,...(beliefs?[beliefs]:[])].every(p=>p.sync({budget}).complete)&&(!trust||trust.ready(budget));
 const settle=()=>{if(!ready(32))throw Error("Unexpected relay stage synchronization backlog")};
 const finish=reason=>{state.phase="done";state.nextAt=null;state.reason=reason};
 const event=id=>{if(!eid(id)||id>w.eventCount)throw Error("Invalid relay episode event");const e=w.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing relay episode event");return e};
 const eligible=a=>{const p=w.locate(a);return p.template==="human"&&living.has(p.state)};
 function evaluate(actor,phase,candidates,context){
  const at=w.time,revision=w.revision,a=appraise({actor,phase,id,at,revision,candidates:clone(candidates),context:clone(context)});
  if(w.revision!==revision||w.time!==at)throw Error("Relay appraisal mutated world");
  if(a===null)return null;
  if(!exact(a,["initial","metrics","resources","motivation","limits","candidates",...(phase==="receive"?["trust"]:[])])||phase==="receive"&&!ratio(a.trust)||!Array.isArray(a.candidates)||a.candidates.length>candidates.length||new Set(a.candidates.map(x=>x.id)).size!==a.candidates.length||a.candidates.some(c=>!candidates.some(x=>x.id===c.id)||Object.keys(c).some(k=>!["id","costs","delta","successBps"].includes(k))))throw Error("Invalid relay episode appraisal");
  return a;
 }
 function forward(){
  if(!eligible(sender)){finish("sender-unavailable");return}
  const view=exchange.read(sender,sourceExpression),accepted=reports.inspect(sender,sourceExpression);
  if(view?.information?.status!=="understood"||!view.information.report||accepted?.status!=="accepted"){finish("source-not-accepted");return}
  if(w.time-view.information.report.values.observedAt>reports.configuration().maximumAge){finish("source-expired");return}
  if(!knowledge.evidence(sender,{knowledge:[reportMeaning,...schema.concepts]}).rows.every(r=>r.known)){finish("source-unrecognized");return}
  // The model sees only the sender-facing report and its own acceptance.
  // Administrative origin/hop identity and recipient private state are not
  // offered to the appraisal. Depth and source validation remain authority.
  const prior=view.information.report,knownAttribution=prior.attributedObserver===null?"withheld":"named",allowed=[],modelCandidates=[];
  for(const v of orderedVariants){
   if(v.confidence!==undefined&&v.confidence>accepted.confidence||v.attribution==="named"&&knownAttribution==="withheld")continue;
   const attribution=v.attribution??knownAttribution,values={...prior.values,confidence:v.confidence??accepted.confidence,available:v.available??prior.values.available,expectedTicks:v.expectedTicks??prior.values.expectedTicks};
   for(const recipient of orderedRecipients){
    const candidateId=v.id+"."+String(recipient);
    modelCandidates.push({id:candidateId,recipient,variant:v.id,attribution,values});
    allowed.push({id:candidateId,recipient,variant:v,meaning:reportMeaning,ticks:1});
   }
  }
  const a=evaluate(sender,"forward",modelCandidates,{report:prior,acceptedConfidence:accepted.confidence});
  if(!a?.candidates.length){finish("forward-not-selected");return}
  const payloads=new Map(),candidates=[];
  for(const c of a.candidates){
   const row=allowed.find(x=>x.id===c.id),v=row.variant;
   if(!payloads.has(v.id)){
    const {id,...options}=v;
    let p;try{p=prepareNavigationRelay({world:w,knowledge,reports,actor:sender,expression:sourceExpression,...options,expectedRevision:w.revision})}catch(e){if(/depth limit|Invalid relay lineage or appraisal/.test(String(e))){finish("relay-authority-blocked");return}throw e}
    payloads.set(v.id,p.id);settle();
   }
   candidates.push({...c,recipient:row.recipient,meaning:row.meaning,ticks:row.ticks,contextEvents:[payloads.get(v.id)]});
  }
  const r=chooser.choose({actor:sender,expectedRevision:w.revision,topic:id,phase:"forward",initial:a.initial,metrics:a.metrics,resources:a.resources,motivation:a.motivation,limits:a.limits,candidates,causes:[accepted.interpretation]});
  state.decision=r.record.id;
  if(r.startEvent!==null)throw Error("Relay episode requires instant expression");
  if(r.expression===null){finish("forward-not-selected");return}
  const proof=projectSharedAction(w,r.expression),selected=candidates.find(c=>c.id===r.decision.selected);
  state.expression=r.expression;state.recipient=proof.evidence.parameters.recipient;state.payload=selected.contextEvents[0];
  settle();exchange.transmit({expression:state.expression,expectedRevision:w.revision});exchange.expose({expression:state.expression,actor:state.recipient,expectedRevision:w.revision});settle();
  const time=w.time,revision=w.revision,attention=attend({actor:state.recipient,id,expression:state.expression,time,revision});
  if(w.time!==time||w.revision!==revision||typeof attention!=="boolean")throw Error("Invalid relay attention");
  if(!exchange.perceive({expression:state.expression,actor:state.recipient,attentive:attention,expectedRevision:revision})){finish("not-perceived");return}
  settle();const i=exchange.interpret({expression:state.expression,actor:state.recipient,expectedRevision:w.revision});state.interpretation=i.id;settle();
  if(exchange.read(state.recipient,state.expression)?.information?.status!=="understood"){finish("not-understood");return}
  state.phase="receive";
 }
 function receive(){
  const actor=state.recipient;if(!eligible(actor)){finish("recipient-unavailable");return}
  if(trust){
   const chosen=trust.choose(actor,state.expression);
   state.appraisal=chosen.appraisal;state.appraisalDecision=chosen.decision;
   finish(chosen.reason);return;
  }
  const view=exchange.read(actor,state.expression),a=evaluate(actor,"receive",[{id:"accept"}],{report:view.information.report}),p=w.locate(actor);
  const opening=a?{actor,at:w.time,revision:w.revision,quantities:clone(a.initial)}:null,subject={template:p.template,state:p.state,tags:["scope:individual-choice"]};let graph=null,choices=[],decision=null;
  if(a?.candidates.length){const c=a.candidates[0];choices=[{id:c.id,costs:clone(c.costs)}];graph={initial:clone(a.initial),metrics:clone(a.metrics),roots:{[c.id]:c.id},actions:[{id:c.id,ticks:1,requires:[],minimum:clone(c.costs),delta:clone(c.delta),...(c.successBps===undefined?{}:{successBps:c.successBps})}]};decision=rankIndividualChoices({actor,subject,opening,resources:a.resources,motivation:a.motivation,limits:a.limits,choices,graph})}
  const e=reports.appraise({actor,expression:state.expression,trust:a?.trust??0n,selected:decision?.selected==="accept",expectedRevision:w.revision});state.appraisal=e.id;
  state.appraisalDecision=w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:"shared.navigation-relay-appraisal.v1",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled relay recipient choice",causes:[state.interpretation,e.id],evidence:{navigationRelayAppraisal:{version:1,id,actor,opening,subject,resources:a?.resources??null,motivation:a?.motivation??null,limits:a?.limits??null,graph,choices,decision,appraisal:e.id}}}).id;
  if(beliefs&&e.evidence.navigationReport.status==="accepted"){
   if(view.information.report.attributedObserver===null)state.beliefAdmission={status:"unattributed",event:null,previous:null};
   else{
    settle();const admitted=beliefs.ingest({actor,binding:reportedNavigationBelief,sourceEvent:e.id,expectedRevision:w.revision});state.beliefAdmission={status:admitted.status,event:admitted.event?.id??null,previous:admitted.previous};
    const v=view.information.report.values;state.beliefEvaluation=beliefs.evaluate({actor,predicate:navigationBeliefPredicate,subject:{topologyVersion:v.topologyVersion,edge:v.edge,mode:v.mode},expectedRevision:w.revision}).id;
   }
  }
  finish(e.evidence.navigationReport.status);
 }
 function validate(s){
  if(!exact(s,Object.keys(state))||!["forward","receive","done"].includes(s.phase)||(s.phase==="done"?s.nextAt!==null||typeof s.reason!=="string":!nat(s.nextAt)||s.nextAt<w.time||s.nextAt<firstAt||(s.nextAt-firstAt)%every!==0n||s.reason!==null))throw Error("Invalid relay episode checkpoint");
  for(const k of ["expression","interpretation","payload","decision","appraisal","appraisalDecision","beliefEvaluation"])if(s[k]!==null)event(s[k]);
  if(s.expression!==null){const x=projectSharedAction(w,s.expression),p=projectInformationPayload(w,s.payload);if(x?.evidence.actor!==sender||x.evidence.parameters.recipient!==s.recipient||!orderedRecipients.includes(s.recipient)||x.evidence.parameters.meaning!==reportMeaning||!x.evidence.contextEvents?.includes(s.payload)||p.version!==2||p.actor!==sender||event(p.sourceEvent).evidence?.navigationReport?.expression!==sourceExpression)throw Error("Invalid relay episode expression")}
  else if(s.recipient!==null||s.payload!==null)throw Error("Incomplete relay episode expression");
  if(s.decision!==null){const d=event(s.decision).evidence?.localExpressionDecision;if(d?.topic!==id||d.actor!==sender||d.expression!==s.expression)throw Error("Invalid relay episode choice")}
  if(s.interpretation!==null){const l=event(s.interpretation).evidence?.localSignal;if(l?.phase!=="interpretation"||l.expression!==s.expression||l.recipient!==s.recipient)throw Error("Invalid relay episode interpretation")}
  if(trust&&(s.appraisalDecision!==null||s.appraisal!==null||s.reason==="appraisal-not-selected")){
   trust.validate({actor:s.recipient,expression:s.expression,interpretation:s.interpretation,decision:s.appraisalDecision,appraisal:s.appraisal,reason:s.reason});
  }else if(s.appraisal!==null){const a=event(s.appraisal).evidence?.navigationReport,d=event(s.appraisalDecision).evidence?.navigationRelayAppraisal;if(a?.actor!==s.recipient||a.expression!==s.expression||a.interpretation!==s.interpretation||d?.id!==id||d.actor!==s.recipient||d.appraisal!==s.appraisal)throw Error("Invalid relay episode appraisal")}
  if(s.beliefAdmission!==null){
   const a=s.beliefAdmission;if(!beliefs||!s.appraisal||!["unattributed","ingested","duplicate-origin","conflicting-origin","superseded-observation","lineage-limit"].includes(a.status))throw Error("Invalid relay episode belief admission");
   if(a.status==="unattributed"){if(a.event!==null||s.beliefEvaluation!==null||projectInformationPayload(w,s.payload).relay.attribution!=="withheld")throw Error("Invalid unattributed relay admission")}
   else{const b=event(s.beliefEvaluation).evidence?.beliefEvaluation;if(b?.profile!==beliefs.configuration().id||b.result.actor!==s.recipient||b.result.predicate!==navigationBeliefPredicate||s.beliefEvaluation<=s.appraisal)throw Error("Invalid relay belief evaluation");if(a.status==="ingested"){const r=event(a.event).evidence?.beliefEvidence;if(r?.actor!==s.recipient||r.sourceEvent!==s.appraisal||r.profile!==beliefs.configuration().id||a.event>=s.beliefEvaluation)throw Error("Invalid relay belief source")}else if(a.event!==null)throw Error("Unexpected relay belief admission")}
  }else if(s.beliefEvaluation!==null)throw Error("Unexpected relay belief evaluation");
  if(s.phase==="receive"&&(!s.expression||!s.interpretation||!s.payload||!s.decision))throw Error("Incomplete relay episode checkpoint");
 }
 scheduler.register({id:rule,saveState:()=>({profile:pinned,state:clone(state)}),loadState:s=>{if(s?.profile!==pinned)throw Error("Incompatible relay episode profile");validate(s.state);state=clone(s.state)},execute({world,time,activation,schedule}){
  if(world!==w||state.phase==="done"||time!==state.nextAt||activation.key!==id||activation.payload?.id!==id)throw Error("Invalid relay episode activation");
  if(!ready()){schedule(rule,task());return}
  if(state.phase==="forward")forward();else receive();
  if(state.phase!=="done"){state.nextAt=time+every;schedule(rule,task())}
 }});
 if(seed)scheduler.schedule(rule,task());
 return Object.freeze({configuration:()=>clone(configuration),state:()=>clone(state),definitions:()=>chooser.definitions(),semanticCoverage:()=>chooser.semanticCoverage()});
}
export {installNavigationRelay};
