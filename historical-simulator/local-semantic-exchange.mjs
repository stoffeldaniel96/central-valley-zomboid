// First R2 reference medium: explicit zero-propagation-delay local signals.
// The underlying expression is not delivery, delivery is not awareness, and
// perception is not comprehension. No acoustic/lexical simulation or implicit
// broadcast. Instruction is a configured labeled-demonstration assumption.
import {informationSchemas,informationSchema,reportMeaning,requestMeaning,informationContext} from "./information-payload.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const mechanism="shared.local-signal.v1",instructionMechanism="shared.semantic-instruction.v1";
const speech="cogr.common-person/concept/speak-action",perceptionCapability="he.communication.local-perception";
const phases=["transmission","exposure","perception","interpretation"],living=new Set(["susceptible","resistant","incubating","ill"]);
const nat=x=>typeof x==="bigint"&&x>=0n,eid=x=>Number.isSafeInteger(x)&&x>0,token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const cmp=(a,b)=>a<b?-1:a>b?1:0,clone=x=>structuredClone(x);
const lessonKey=(actor,teacher,concept)=>JSON.stringify([String(actor),String(teacher),concept]);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
class LocalSemanticExchange{
 #world;#corpus;#knowledge;#profile;#lessons=new Map();#chains=new Map();#cursor=0;
 constructor({world,corpus,actorKnowledge,id="reference.local-semantic-exchange",lessons=[],informationReports=false,situatedReports=false,employmentExplanations=false}){
  if(typeof employmentExplanations!=="boolean"||employmentExplanations&&!informationReports||typeof situatedReports!=="boolean"||situatedReports&&!informationReports)throw Error("Invalid situated report medium");
  if(!actorKnowledge?.boundTo(world)||!actorKnowledge.compatible(corpus)||typeof informationReports!=="boolean"||!token(id)||!actorKnowledge.configuration().capabilities.includes(perceptionCapability)||!Array.isArray(lessons)||lessons.length>4096)throw Error("Invalid local semantic exchange configuration");
  this.#world=world;this.#corpus=corpus;this.#knowledge=actorKnowledge;
  const rows=lessons.map(l=>{
   if(!exact(l,["learner","instructor","concept","minExamples"])||!nat(l.learner)||!nat(l.instructor)||l.learner===l.instructor||l.learner>=world.total||l.instructor>=world.total||!corpus.recognizes(l.concept)||!Number.isSafeInteger(l.minExamples)||l.minExamples<1||l.minExamples>64)throw Error("Invalid instructional profile");
   const k=lessonKey(l.learner,l.instructor,l.concept);if(this.#lessons.has(k))throw Error("Duplicate instructional profile");
   const row=clone(l);this.#lessons.set(k,row);return row;
  }).sort((a,b)=>cmp(lessonKey(a.learner,a.instructor,a.concept),lessonKey(b.learner,b.instructor,b.concept)));
  this.#profile={version:1,id,source:corpus.pin(),knowledgeProfile:actorKnowledge.configuration().id,medium:"local-labeled-signal-zero-delay",lessons:rows,...(informationReports?{informationSchemas:informationSchemas({situated:situatedReports,employment:employmentExplanations})}:{})};
  if(informationReports&&informationSchemas({situated:situatedReports,employment:employmentExplanations}).some(d=>[d.intent,...d.concepts].some(c=>!corpus.recognizes(c))))throw Error("Unknown information schema concept");
 }
 boundTo(world,knowledge){return world===this.#world&&knowledge===this.#knowledge}
 configuration(){return clone(this.#profile)}
 #event(id){if(!eid(id)||id>this.#world.eventCount)throw Error("Invalid local signal event");const e=this.#world.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing local signal event");return e}
 #expression(id){
  const e=this.#event(id),p=projectSharedAction(this.#world,id);
  if(p?.evidence.action!==speech||!this.#corpus.recognizes(p.evidence.parameters.meaning)||p.evidence.corpusRevision!==this.#profile.source.revision)throw Error("Not a compatible shared expression");
  const {actor:sender,recipient,meaning}=p.evidence.parameters;
  const payload=informationContext(this.#world,sender,p.evidence.contextEvents,p.evidence.corpusRevision,meaning);
  if(payload&&!this.#profile.informationSchemas?.some(d=>d.id===payload.schema&&d.version===payload.schemaVersion))throw Error("Information report medium not configured");
  return {expression:id,sender,recipient,meaning,at:e.at,region:e.region,events:[],payload};
 }
 #ready(expectedRevision){if(this.#cursor!==this.#world.eventCount)throw Error("Local semantic exchange requires synchronization");if(this.#world.revision!==expectedRevision)throw Error("Stale local semantic boundary")}
 #local(chain){
  const w=this.#world,a=w.locate(chain.sender),b=w.locate(chain.recipient);
  if(w.time!==chain.at||a.region!==chain.region||b.region!==chain.region||![a,b].every(p=>p.template==="human"&&living.has(p.state)))throw Error("Local signal is no longer available");
 }
 #record(chain,phase,previous,extra={},causes=[]){
  const w=this.#world,actor=phase==="transmission"?chain.sender:chain.recipient,p=w.locate(actor);
  const localSignal={version:1,profile:this.#profile.id,phase,expression:chain.expression,previous,sender:chain.sender,recipient:chain.recipient,...extra};
  const request={expectedRevision:w.revision,region:p.region,activityId:mechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled local signal "+phase,causes:[...new Set([previous,...causes])].sort((a,b)=>a-b),evidence:{localSignal}};
  const e=phase==="exposure"?w.recordAssessment(request):w.recordParticipation(request);
  this.sync({budget:1});return e;
 }
 #next(expression,phase,actor,expectedRevision){
  this.#ready(expectedRevision);const chain=this.#chains.get(expression);
  if(!chain||phases[chain.events.length]!==phase||actor!==chain.recipient)throw Error("Invalid local signal stage or recipient");
  this.#local(chain);return chain;
 }
 transmit({expression,expectedRevision}){
  this.#ready(expectedRevision);if(this.#chains.has(expression))throw Error("Expression already transmitted");
  const chain=this.#expression(expression);this.#local(chain);return this.#record(chain,"transmission",expression);
 }
 expose({expression,actor,expectedRevision}){
  const c=this.#next(expression,"exposure",actor,expectedRevision);return this.#record(c,"exposure",c.events[0]);
 }
 perceive({expression,actor,attentive,expectedRevision}){
  const c=this.#next(expression,"perception",actor,expectedRevision);
  if(typeof attentive!=="boolean")throw Error("Explicit modeled attention required");
  if(!attentive)return null;
  const cap=this.#knowledge.inspect(actor,"capability",perceptionCapability);
  if(!cap.known)return null;
  return this.#record(c,"perception",c.events[1],{capability:cap},cap.sourceEvent===null?[]:[cap.sourceEvent]);
 }
 interpret({expression,actor,expectedRevision}){
  const c=this.#next(expression,"interpretation",actor,expectedRevision);
  const recognition=this.#knowledge.inspect(actor,"concept",c.meaning),interpretation={status:recognition.known?"recognized":"unrecognized",meaning:recognition.known?c.meaning:null};
  const links=recognition.sourceEvent===null?[]:[recognition.sourceEvent];
  let extra={};
  if(c.payload){
   const concepts=informationSchema(c.payload.schema,c.payload.schemaVersion).concepts;
   const payloadRecognition=concepts.map(id=>({id,...this.#knowledge.inspect(actor,"concept",id)}));
   const understood=recognition.known&&payloadRecognition.every(r=>r.known);
   extra={information:{status:understood?"understood":"unrecognized-content",payload:understood?c.payload.eventId:null,recognition:payloadRecognition}};
   links.push(...payloadRecognition.map(r=>r.sourceEvent).filter(eid));
   if(understood)links.push(c.payload.eventId);
  }
  return this.#record(c,"interpretation",c.events[2],{interpretation,recognition,...extra},links);
 }
 // Explicit instruction from distinct actually perceived examples in a
 // configured labeled demonstration. Ordinary utterances never teach.
 learn({actor,instructor,concept,examples,expectedRevision}){
  this.#ready(expectedRevision);const w=this.#world,lesson=this.#lessons.get(lessonKey(actor,instructor,concept));
  if(!lesson||!Array.isArray(examples)||examples.length<lesson.minExamples||examples.length>64||new Set(examples).size!==examples.length)throw Error("Insufficient or unconfigured instructional examples");
  const prior=this.#knowledge.inspect(actor,"concept",concept);if(prior.known)return null;
  const chains=examples.map(id=>{const c=this.#chains.get(id);if(!c||c.sender!==instructor||c.recipient!==actor||c.meaning!==concept||c.events.length!==4||c.interpretation.status!=="unrecognized"||prior.sourceEvent!==null&&c.events[3]<=prior.sourceEvent)throw Error("Invalid instructional example");return c});
  if(!chains.some(c=>c.at===w.time))throw Error("Instruction requires a current perceived example");
  const recent=chains.find(c=>c.at===w.time);this.#local(recent);
  const p=w.locate(actor),links=chains.map(c=>c.events[3]).sort((a,b)=>a-b),semanticInstruction={version:1,profile:this.#profile.id,knowledgeProfile:this.#profile.knowledgeProfile,corpusRevision:this.#profile.source.revision,actor,instructor,concept,examples:[...examples].sort((a,b)=>a-b),interpretations:links,minExamples:lesson.minExamples};
  const instruction=w.recordAssessment({expectedRevision:w.revision,region:p.region,activityId:instructionMechanism,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled labeled instructional criterion met",causes:links,evidence:{semanticInstruction}});
  this.sync({budget:1});this.#knowledge.sync({budget:1});
  const grant=this.#knowledge.learnFromInstruction({actor,id:concept,instruction:instruction.id,expectedRevision:w.revision});
  this.sync({budget:1});return {instruction,grant};
 }
 sync({budget=2048}={}){
  if(!Number.isSafeInteger(budget)||budget<0||budget>100000)throw Error("Invalid local semantic exchange budget");
  const w=this.#world,rows=w.events(this.#cursor,budget);
  for(const e of rows){
   if(e.id!==this.#cursor+1)throw Error("Local semantic exchange event gap");
   const r=e.evidence?.localSignal;
   if(e.kind==="activity"&&e.activityId===mechanism&&r?.profile===this.#profile.id){
    const phase=r.phase,fields=["version","profile","phase","expression","previous","sender","recipient",...(phase==="perception"?["capability"]:phase==="interpretation"?["interpretation","recognition",...(r.information===undefined?[]:["information"])]:[])];
    if(!exact(r,fields)||r.version!==1||!phases.includes(phase)||!eid(r.expression)||r.expression>=e.id)throw Error("Invalid local signal history");
    const current=this.#chains.get(r.expression),c=current??this.#expression(r.expression),actor=phase==="transmission"?c.sender:c.recipient,previous=c.events.at(-1)??c.expression;
    if(phases[c.events.length]!==phase||r.previous!==previous||r.sender!==c.sender||r.recipient!==c.recipient||e.at!==c.at||e.region!==c.region||e.template!=="human"||!living.has(e.state)||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||(e.assessment===true)!==(phase==="exposure")||!e.causes.includes(previous))throw Error("Invalid local signal chronology");
    if(phase==="perception"||phase==="interpretation"){
     const evidence=phase==="perception"?r.capability:r.recognition,id=phase==="perception"?perceptionCapability:c.meaning,kind=phase==="perception"?"capability":"concept";
     if(!exact(evidence,["known","sourceEvent","cohort"])||typeof evidence.known!=="boolean"||phase==="perception"&&!evidence.known||!(evidence.sourceEvent===null||eid(evidence.sourceEvent))||!(evidence.cohort===null||token(evidence.cohort)))throw Error("Invalid local signal recognition evidence");
     if(evidence.sourceEvent!==null){const source=this.#event(evidence.sourceEvent),k=source.evidence?.semanticKnowledge;if(source.id>=e.id||!e.causes.includes(source.id)||!source.assessment||source.activityId!=="shared.semantic-knowledge.v1"||k?.actor!==actor||k.profile!==this.#profile.knowledgeProfile||k.kind!==kind||k.id!==id||k.known!==evidence.known)throw Error("Invalid local signal recognition source")}
     if(phase==="interpretation"){
      if(!exact(r.interpretation,["status","meaning"])||r.interpretation.status!==(evidence.known?"recognized":"unrecognized")||r.interpretation.meaning!==(evidence.known?c.meaning:null))throw Error("Invalid local interpretation");
      c.interpretation=clone(r.interpretation);
      if(c.payload){
       const info=r.information,concepts=informationSchema(c.payload.schema,c.payload.schemaVersion).concepts;
       if(!exact(info,["status","payload","recognition"])||!Array.isArray(info.recognition)||info.recognition.length!==concepts.length||new Set(info.recognition.map(x=>x?.id)).size!==concepts.length)throw Error("Invalid report interpretation evidence");
       for(const row of info.recognition){
        if(!exact(row,["id","known","sourceEvent","cohort"])||!concepts.includes(row.id)||typeof row.known!=="boolean"||!(row.sourceEvent===null||eid(row.sourceEvent))||!(row.cohort===null||token(row.cohort)))throw Error("Invalid report concept recognition");
        if(row.sourceEvent!==null){const source=this.#event(row.sourceEvent),k=source.evidence?.semanticKnowledge;if(source.id>=e.id||!e.causes.includes(source.id)||!source.assessment||source.activityId!=="shared.semantic-knowledge.v1"||k?.actor!==actor||k.profile!==this.#profile.knowledgeProfile||k.kind!=="concept"||k.id!==row.id||k.known!==row.known)throw Error("Invalid report concept recognition source")}
       }
       const understood=evidence.known&&info.recognition.every(row=>row.known);
       if(info.status!==(understood?"understood":"unrecognized-content")||info.payload!==(understood?c.payload.eventId:null)||understood&&!e.causes.includes(info.payload))throw Error("Invalid understood report payload");
       c.information=clone(info);
      }else if(r.information!==undefined)throw Error("Unexpected report interpretation");
     }
    }
    c.events.push(e.id);this.#chains.set(c.expression,c);
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===w.eventCount,work:rows.length};
 }
 // Receiver-facing view hides the meaning until a modeled interpretation.
 read(actor,expression){
  if(this.#cursor!==this.#world.eventCount)throw Error("Local semantic exchange requires synchronization");
  const c=this.#chains.get(expression);if(!c||c.recipient!==actor||c.events.length<2)return null;
  return {actor,expression,exposure:c.events[1],perception:c.events[2]??null,interpretation:c.events[3]??null,meaning:c.interpretation?.meaning??null,status:c.interpretation?.status??(c.events.length===3?"perceived-not-interpreted":"exposed-not-perceived"),...(c.information===undefined?{}:{information:{status:c.information.status,[c.meaning===requestMeaning?"question":"report"]:c.information.status==="understood"?{schema:c.payload.schema,schemaVersion:c.payload.schemaVersion,...(c.meaning===requestMeaning?{asker:c.sender}:{reporter:c.sender}),values:clone(c.payload.values),...(c.payload.version===2?{attributedObserver:c.payload.relay.attribution==="named"?c.payload.relay.observer:null}:{})}:null}})};
 }
 stats(){return {cursor:this.#cursor,signals:this.#chains.size}}
}
function installLocalSemanticExchange(scheduler,config){
 const exchange=new LocalSemanticExchange({...config,world:scheduler.world}),profile=encodeCheckpoint(canonical(exchange.configuration()));
 scheduler.register({id:"shared.local-semantic-exchange.profile.v1",execute(){throw Error("Local semantic profile has no activation")},saveState:()=>({profile}),loadState:s=>{if(s?.profile!==profile)throw Error("Incompatible local semantic exchange profile")}});
 return exchange;
}
export {LocalSemanticExchange,installLocalSemanticExchange,perceptionCapability};
