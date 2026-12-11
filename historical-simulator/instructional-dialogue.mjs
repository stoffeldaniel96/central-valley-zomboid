// Explicit reference instructional dialogue. Two independent actors select
// expressions using their own current appraisal. Topic is a configured public
// labeled demonstration, not an inferred lexical argument to "request".
// This adapter uses instant local speech; sustained delivery is not silently
// converted to an immediate occurrence. No automatic response/learning.
import {createLocalExpressionChoice} from "./local-expression-choice.mjs";
import {validateActionContext} from "./shared-semantic-evidence.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const speech="cogr.common-person/concept/speak-action",prefix="cogr.common-communication/concept/",request=prefix+"request",accept=prefix+"accept",refusal=prefix+"refusal";
const living=new Set(["susceptible","resistant","incubating","ill"]);
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n,eid=x=>Number.isSafeInteger(x)&&x>0,clone=x=>structuredClone(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0,canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x));
const phases=["request","response","readiness","demonstration","use","done"];
function installInstructionalDialogue(scheduler,{runtime,knowledge,exchange,topic,learner,instructor,instructors=null,concept,firstAt,every=1n,appraisalProfile,appraise,observe,attend,syncBudget=2048,priority=4,seed=true,measure=false}){
 const w=scheduler.world;
 const pool=instructors===null?[instructor]:instructors;
 if(!Array.isArray(pool)||!pool.length||pool.length>16||new Set(pool).size!==pool.length||pool.some(a=>!nat(a)||a===learner||a>=w.total)||instructors!==null&&instructor!==undefined)throw Error("Invalid instructional candidate pool");
 const candidates=[...pool].sort(cmp);
 if(!runtime?.boundTo(w)||!knowledge?.boundTo(w)||!exchange?.boundTo(w,knowledge)||!token(topic)||!nat(learner)||learner>=w.total||[learner,...candidates].some(a=>w.locate(a).template!=="human")||!nat(firstAt)||!nat(every)||every===0n||seed&&firstAt<w.time||!token(appraisalProfile)||typeof appraise!=="function"||typeof observe!=="function"||typeof attend!=="function"||!Number.isSafeInteger(syncBudget)||syncBudget<1||syncBudget>100000||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid instructional dialogue configuration");
 const contract=runtime.definitions().find(c=>c.action===speech),configured=exchange.configuration().lessons;
 const lessons=new Map(candidates.map(a=>[a,configured.find(l=>l.learner===learner&&l.instructor===a&&l.concept===concept)]));
 if(!contract||!runtime.enabled().includes(speech)||runtime.lifecycleDefinitions().some(c=>c.action===speech)||[...lessons.values()].some(l=>!l)||candidates.length>1&&contract.version!==2||![request,accept,refusal,concept].every(m=>contract.conceptValues.meaning.includes(m))||[request,accept,refusal].includes(concept)||contract.timing&&(contract.timing.projectionMinTicks>1||contract.timing.projectionMaxTicks<1))throw Error("Incompatible instructional dialogue contract");
 const config={version:1,topic,learner,instructors:candidates,concept,firstAt,every,appraisalProfile,syncBudget,priority,lessons:[...lessons.values()],contract,knowledge:knowledge.configuration(),exchange:exchange.configuration()},pinned=fingerprint(config),rule="shared.instruction."+topic;
 const choice=createLocalExpressionChoice({world:w,runtime,observe,measure});
 let state={phase:"request",nextAt:firstAt,instructor:null,request:null,response:null,readiness:null,demonstrations:[],examples:[],grant:null,lastDecision:null,reason:null};
 const task=()=>({key:topic,at:state.nextAt,priority,payload:{topic}});
 const synchronize=(budget=syncBudget)=>knowledge.sync({budget}).complete&&exchange.sync({budget}).complete;
 // After a fully synchronized admission, only this bounded atomic stage's
 // new events remain. Independent of the configurable backlog work budget.
 const settleStage=()=>{if(!synchronize(16))throw Error("Unexpected dialogue stage synchronization backlog")};
 const local=()=>{const a=w.locate(learner);if(a.template!=="human"||!living.has(a.state))return false;
  const other=state.instructor??(candidates.length===1?candidates[0]:null);if(other===null)return true;
  const b=w.locate(other);return a.region===b.region&&b.template==="human"&&living.has(b.state)};
 function finish(reason){state.phase="done";state.nextAt=null;state.reason=reason}
 function evidence(id){if(!eid(id)||id>w.eventCount)throw Error("Invalid instructional dialogue source");const e=w.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing instructional dialogue source");return e}
 function record(actor,kind,reason,causes,data={}){
  const p=w.locate(actor);
  return w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:"shared.instructional-dialogue.v1",template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled instructional dialogue "+kind,causes:[...new Set(causes.filter(eid))].sort((a,b)=>a-b),evidence:{instructionalDialogue:{version:1,topic,phase:state.phase,kind,reason,actor,...clone(data)}}});
 }
 function appraisal(actor,phase,allowed,causes){
  const rev=w.revision,time=w.time;
  causes=validateActionContext(w,actor,causes);
  const a=appraise({world:w,actor,phase,topic,concept,at:time,revision:rev,causes:[...causes],candidates:clone(allowed),known:knowledge.inspect(actor,"concept",concept).known});
  if(w.revision!==rev||w.time!==time)throw Error("Instructional appraisal mutated world");
  if(a===null)return null;
  if(!a||Object.keys(a).length!==6||!["initial","metrics","resources","motivation","limits","candidates"].every(k=>Object.hasOwn(a,k))||!Array.isArray(a.candidates)||a.candidates.length>allowed.length||new Set(a.candidates.map(c=>c.id)).size!==a.candidates.length||a.candidates.some(c=>!allowed.some(x=>x.id===c.id)||Object.keys(c).some(k=>!["id","costs","delta","successBps"].includes(k))))throw Error("Invalid instructional appraisal");
  return {...a,candidates:a.candidates.map(c=>({...c,...allowed.find(x=>x.id===c.id),ticks:1}))};
 }
 function expression(actor,allowed,causes){
  const a=appraisal(actor,state.phase,allowed,causes);
  if(a===null||!a.candidates.length){state.lastDecision=record(actor,"declined","appraisal-no-candidates",causes).id;return null}
  const result=choice.choose({actor,expectedRevision:w.revision,topic,phase:state.phase,causes,...a});state.lastDecision=result.record.id;
  if(result.startEvent!==null)throw Error("Instructional dialogue requires instant expressions");
  return result.expression;
 }
 function deliver(id,recipient){
  settleStage();
  exchange.transmit({expression:id,expectedRevision:w.revision});
  exchange.expose({expression:id,actor:recipient,expectedRevision:w.revision});
  settleStage();
  const rev=w.revision,time=w.time,attentive=attend({world:w,actor:recipient,topic,phase:state.phase,expression:id,time,revision:rev});
  if(w.revision!==rev||w.time!==time||typeof attentive!=="boolean")throw Error("Invalid instructional attention");
  const p=exchange.perceive({expression:id,actor:recipient,attentive,expectedRevision:rev});
  if(!p)return {status:"not-perceived",source:null,meaning:null};
  settleStage();
  const i=exchange.interpret({expression:id,actor:recipient,expectedRevision:w.revision});
  return {status:i.evidence.localSignal.interpretation.status,meaning:i.evidence.localSignal.interpretation.meaning,source:i.id};
 }
 function acquire(){
  const instructor=state.instructor;
  settleStage();
  const causes=state.examples.map(x=>x.interpretation),a=appraisal(learner,"acquisition",[{id:"acquire"}],causes);
  if(a===null||!a.candidates.length){state.lastDecision=record(learner,"declined","acquisition-declined",causes).id;finish("acquisition-declined");return}
  const p=w.locate(learner),opening={actor:learner,at:w.time,revision:w.revision,quantities:clone(a.initial)},subject={template:p.template,state:p.state,tags:["scope:individual-choice"]},c=a.candidates[0],choices=[{id:c.id,costs:clone(c.costs)}],graph={initial:clone(a.initial),metrics:clone(a.metrics),roots:{[c.id]:c.id},actions:[{id:c.id,ticks:1,requires:[],minimum:clone(c.costs),delta:clone(c.delta),...(c.successBps===undefined?{}:{successBps:c.successBps})}]};
  const decision=rankIndividualChoices({actor:learner,subject,opening,resources:a.resources,motivation:a.motivation,limits:a.limits,choices,graph});
  const result=decision.selected==="acquire"?exchange.learn({actor:learner,instructor,concept,examples:state.examples.map(x=>x.expression),expectedRevision:w.revision}):null;
  state.grant=result?.grant?.id??null;
  state.lastDecision=record(learner,"acquisition-choice",state.grant===null?"not-acquired":"acquired",[...causes,state.grant],{opening,subject,resources:a.resources,motivation:a.motivation,limits:a.limits,choices,graph,decision,grant:state.grant}).id;
  if(state.grant===null)finish("acquisition-declined");else state.phase="use";
 }
 function step(){
  const instructor=state.instructor,lesson=lessons.get(instructor);
  if(!local()){state.lastDecision=record(learner,"closed","participants-unavailable",[state.lastDecision]).id;finish("participants-unavailable");return}
  if(state.phase==="request"){
   if(knowledge.inspect(learner,"concept",concept).known){finish("already-known");return}
   const id=expression(learner,candidates.map(a=>({id:candidates.length===1?"request":"request."+String(a),recipient:a,meaning:request})),[]);
   if(id===null){finish("request-not-selected");return}
   const actual=evidence(id).evidence?.sharedAction?.parameters?.recipient;
   if(!lessons.has(actual))throw Error("Selected expression does not identify a configured instructor");
   state.instructor=actual;
   const r=deliver(id,actual);state.request={expression:id,interpretation:r.source};
   if(r.status!=="recognized"||r.meaning!==request){finish("request-not-understood");return}
   state.phase="response";
  }else if(state.phase==="response"){
   const id=expression(instructor,[{id:"accept",recipient:learner,meaning:accept},{id:"refuse",recipient:learner,meaning:refusal}],[state.request.interpretation]);
   if(id===null){finish("response-not-selected");return}
   const r=deliver(id,learner);state.response={expression:id,interpretation:r.source};
   if(r.status!=="recognized"){finish("response-not-understood");return}
   if(r.meaning===refusal){finish("refused");return}
   if(r.meaning!==accept)throw Error("Invalid instructional response");
   state.phase="readiness";
  }else if(state.phase==="readiness"){
   const id=expression(learner,[{id:"ready",recipient:instructor,meaning:accept}],[state.response.interpretation,state.request.expression]);
   if(id===null){finish("readiness-not-selected");return}
   const r=deliver(id,instructor);state.readiness={expression:id,interpretation:r.source};
   if(r.status!=="recognized"||r.meaning!==accept){finish("readiness-not-understood");return}
   state.phase="demonstration";
  }else if(state.phase==="demonstration"){
   const id=expression(instructor,[{id:"demonstrate",recipient:learner,meaning:concept}],[state.request.interpretation,state.response.expression,state.readiness.interpretation,...state.demonstrations.slice(-1)]);
   if(id===null){finish("demonstration-not-selected");return}
   const r=deliver(id,learner);state.demonstrations.push(id);
   // Instructor continuation depends on own demonstrations, not the private
   // recipient interpretation. Only the learner counts perceived examples.
   if(r.status==="unrecognized")state.examples.push({expression:id,interpretation:r.source});
   if(state.demonstrations.length===lesson.minExamples){
    settleStage();
    if(knowledge.inspect(learner,"concept",concept).known)finish("already-known");
    else if(state.examples.length===lesson.minExamples)acquire();
    else finish("insufficient-perceived-examples");
   }
  }else if(state.phase==="use"){
   const id=expression(learner,[{id:"use",recipient:instructor,meaning:concept}],[state.grant]);
   if(id===null){finish("learned-not-used");return}
   const r=deliver(id,instructor);finish(r.status==="recognized"&&r.meaning===concept?"learned-and-used":"learned-use-not-understood");
  }else throw Error("Invalid instructional dialogue phase");
 }
 function validateRestored(s){
  const instructor=s?.instructor,lesson=lessons.get(instructor),max=lesson?.minExamples??0;
  if(!s||!(instructor===null||lessons.has(instructor))||instructor===null&&s.request!==null||instructor!==null&&s.request===null||!phases.includes(s.phase)||!Array.isArray(s.examples)||!Array.isArray(s.demonstrations)||s.examples.length>max||s.demonstrations.length>max||(s.phase==="done"?(s.nextAt!==null||typeof s.reason!=="string"):(!nat(s.nextAt)||s.nextAt<w.time||s.nextAt<firstAt||(s.nextAt-firstAt)%every!==0n||s.reason!==null)))throw Error("Invalid instructional dialogue checkpoint");
  const validate=(x,sender,recipient,meaning,recognized)=>{
   if(!x||!eid(x.expression)||!(x.interpretation===null&&recognized===null)&&(!eid(x.interpretation)||x.interpretation<=x.expression))throw Error("Invalid instructional dialogue signal checkpoint");
   const e=evidence(x.expression),a=e.evidence?.sharedAction,i=x.interpretation===null?null:evidence(x.interpretation),l=i?.evidence?.localSignal;
   if(a?.action!==speech||a.actor!==sender||a.parameters?.recipient!==recipient||a.parameters?.meaning!==meaning)throw Error("Invalid instructional dialogue expression checkpoint");
   if((recognized!==null||x.interpretation!==null)&&(l?.phase!=="interpretation"||l.expression!==x.expression||l.recipient!==recipient||recognized!==null&&l.interpretation?.status!==recognized))throw Error("Invalid instructional dialogue interpretation checkpoint");
  };
  if(s.request!==null)validate(s.request,learner,instructor,request,s.phase==="done"?null:"recognized");
  if(s.response!==null){const a=evidence(s.response.expression).evidence?.sharedAction;validate(s.response,instructor,learner,a?.parameters?.meaning,s.phase==="done"?null:"recognized");if(![accept,refusal].includes(a?.parameters?.meaning))throw Error("Invalid response checkpoint")}
  if(s.readiness!==null)validate(s.readiness,learner,instructor,accept,s.phase==="done"?null:"recognized");
  for(const id of s.demonstrations){const a=evidence(id).evidence?.sharedAction;if(a?.action!==speech||a.actor!==instructor||a.parameters?.recipient!==learner||a.parameters?.meaning!==concept)throw Error("Invalid dialogue demonstration checkpoint")}
  if(new Set(s.demonstrations).size!==s.demonstrations.length||s.examples.some(x=>!s.demonstrations.includes(x.expression)))throw Error("Invalid dialogue example membership");
  for(const x of s.examples)validate(x,instructor,learner,concept,"unrecognized");
  if(new Set(s.examples.map(x=>x.expression)).size!==s.examples.length)throw Error("Duplicate dialogue examples");
  if(s.grant!==null){const g=evidence(s.grant).evidence?.semanticKnowledge;if(g?.version!==2||g.actor!==learner||g.id!==concept||!g.known)throw Error("Invalid dialogue grant checkpoint")}
  if(s.lastDecision!==null){const e=evidence(s.lastDecision),r=e.evidence?.localExpressionDecision??e.evidence?.instructionalDialogue;if(r?.topic!==topic)throw Error("Invalid dialogue decision checkpoint")}
  if(s.phase==="response"&&!s.request||["readiness","demonstration","use"].includes(s.phase)&&(!s.request||!s.response)||["demonstration","use"].includes(s.phase)&&!s.readiness||s.phase==="use"&&(!s.grant||s.examples.length!==max))throw Error("Incomplete dialogue checkpoint");
 }
 scheduler.register({id:rule,saveState:()=>({profile:pinned,state:clone(state)}),loadState:s=>{if(s?.profile!==pinned)throw Error("Incompatible instructional dialogue checkpoint");validateRestored(s.state);state=clone(s.state)},execute({world,time,activation,schedule}){
  if(world!==w||state.phase==="done"||activation.key!==topic||activation.payload?.topic!==topic||time!==state.nextAt)throw Error("Invalid instructional dialogue activation");
  if(!synchronize()){schedule(rule,task());return}
  step();if(state.phase!=="done"){state.nextAt=time+every;schedule(rule,task())}
 }});
 if(seed)scheduler.schedule(rule,task());
 return Object.freeze({configuration:()=>clone(config),state:()=>clone(state),definitions:()=>choice.definitions(),semanticCoverage:()=>choice.semanticCoverage(),coverage:()=>choice.coverage()});
}
export {installInstructionalDialogue};
