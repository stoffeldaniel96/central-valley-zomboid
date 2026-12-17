// Recurrent exact-actor internal decisions, not a second action ranker or
// a new COGR action. Trusted versioned operators own their effects.
import {rankIndividualChoices} from "./individual-decision.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const mechanism="shared.cognitive-choice.v1",cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,eid=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>encodeCheckpoint(canonical(x)),same=(a,b)=>fingerprint(a)===fingerprint(b);
const living=new Set(["susceptible","resistant","incubating","ill"]);
const exactPerson=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const owned=(e,a)=>e?.kind==="activity"&&exactPerson(e,a);
const links=ids=>[...new Set(ids)].sort(cmp);
function event(w,id){if(!eid(id)||id>w.eventCount)throw Error("Invalid cognitive event");const e=w.events(id-1,1)[0];if(e?.id!==id)throw Error("Missing cognitive event");return e}
function ownedEvent(w,actor,id,before,{context=false}={}){
 const e=event(w,id);
 // Completed exact transfers and directly participated observed encounters
 // are legitimate historical context. A participant's private interpretation
 // is not conveyed by this identity check; operation adapters own semantics.
 // Selected effects and previous cognitive choices remain activity-only.
 const encounter=e.kind==="interaction"&&e.observation===true&&e.batches===1n&&Array.isArray(e.participants)&&
  e.participants.every(p=>p.count===1n&&p.ranges?.length===1&&p.ranges[0].end===p.ranges[0].start+1n)&&
  e.participants.some(p=>exactPerson(p,actor));
 const portable=e.kind==="resource-flow"&&e.flowKind==="custody"&&e.flowId==="economy.portable-purchase.v1"&&exactPerson(e.participants,actor);
 if(id>=before||!(owned(e,actor)||context&&(e.kind==="transfer"&&exactPerson(e,actor)||encounter||portable)))throw Error("Cognitive context must be actor-owned and earlier");
 return e;
}
function operationRegistry(operations){
 if(!Array.isArray(operations)||!operations.length||operations.length>32)throw Error("Invalid cognitive operation registry");
 const map=new Map();
 for(const o of operations){
  if(!exact(o,["id","version","configuration","execute","verify"])||!token(o.id)||o.version!==1||map.has(o.id)||typeof o.execute!=="function"||typeof o.verify!=="function")throw Error("Invalid cognitive operation");
  const {execute,verify,...definition}=o;fingerprint(definition);map.set(o.id,{definition:clone(definition),execute,verify});
 }
 return map;
}
function definitions(map){
 const configurations=[],keys=new Map(),bindings=[];
 for(const {definition:d} of [...map.values()].sort((a,b)=>cmp(a.definition.id,b.definition.id))){
  const k=fingerprint(d.configuration);if(!keys.has(k)){keys.set(k,configurations.length);configurations.push(clone(d.configuration))}
  bindings.push({id:d.id,version:d.version,configuration:keys.get(k)});
 }
 return {bindings,configurations};
}
function previousChoice(w,actor,profile,previous,before){
 if(previous===null)return null;
 const e=ownedEvent(w,actor,previous,before),d=e.evidence?.cognitiveChoice;
 if(e.activityId!==mechanism||!e.assessment||d?.version!==1||d.profile!==profile||d.actor!==actor||d.at!==e.at)throw Error("Invalid previous cognitive choice");
 return {eventId:e.id,at:e.at,selected:d.decision.selected,operation:d.selectedOperation,result:clone(d.result)};
}
function normalizeOffers(w,actor,map,offers,before){
 if(!Array.isArray(offers)||offers.length>64||new Set(offers.map(x=>x?.id)).size!==offers.length)throw Error("Invalid cognitive alternatives");
 return offers.map(o=>{
  if(!exact(o,["id","operation","input","view","causes"])||!token(o.id)||!map.has(o.operation)||!Array.isArray(o.causes)||o.causes.length>128||new Set(o.causes).size!==o.causes.length||fingerprint([o.input,o.view]).length>32768)throw Error("Invalid cognitive alternative");
  for(const id of o.causes)ownedEvent(w,actor,id,before,{context:true});
  return {...clone(o),causes:links(o.causes)};
 }).sort((a,b)=>cmp(a.id,b.id));
}
function rankInputs(actor,person,at,revision,offers,a){
 if(!exact(a,["initial","metrics","resources","motivation","limits","candidates"])||!Array.isArray(a.candidates)||a.candidates.length>offers.length||new Set(a.candidates.map(c=>c?.id)).size!==a.candidates.length||a.candidates.some(c=>!offers.some(o=>o.id===c.id)||!exact(c,c.successBps===undefined?["id","costs","delta"]:["id","costs","delta","successBps"])))throw Error("Invalid cognitive appraisal");
 const ordered=[...a.candidates].sort((a,b)=>cmp(a.id,b.id)),choices=ordered.map(c=>({id:c.id,costs:clone(c.costs)})),opening={actor,at,revision,quantities:clone(a.initial)},subject={template:person.template,state:person.state,tags:["scope:individual-choice"]};
 const graph=choices.length?{initial:clone(a.initial),metrics:clone(a.metrics),roots:Object.fromEntries(choices.map(c=>[c.id,c.id])),actions:ordered.map(c=>({id:c.id,ticks:1,requires:[],minimum:clone(c.costs),delta:clone(c.delta),...(c.successBps===undefined?{}:{successBps:c.successBps})}))}:null;
 return {actor,subject,opening,resources:clone(a.resources),motivation:clone(a.motivation),limits:clone(a.limits),choices,graph};
}
function checkResult(w,actor,op,offer,result,before,at,openingEventCount){
 if(!exact(result,["status","effect"])||!token(result.status)||result.effect!==null&&!eid(result.effect))throw Error("Invalid cognitive operation result");
 if(result.effect!==null){
  const e=ownedEvent(w,actor,result.effect,before);
  if(e.at!==at||e.id!==openingEventCount+1)throw Error("Cognitive effect must be one new same-tick actor-owned event");
 }
 const revision=w.revision,time=w.time;
 if(op.verify({world:w,actor,at,id:offer.id,input:clone(offer.input),result:clone(result),before})!==true||w.revision!==revision||w.time!==time)throw Error("Invalid cognitive operation witness");
}
function chooseCognitiveOperation({world,actor,profile,operations,discover,appraise,previous=null,expectedRevision,departures=null}){
 const w=world,map=operationRegistry(operations),at=w.time,openingEventCount=w.eventCount,before=openingEventCount+1;
 if(w.revision!==expectedRevision||!nat(actor)||actor>=w.total||!token(profile)||typeof discover!=="function"||typeof appraise!=="function")throw Error("Invalid cognitive choice boundary");
 const person=w.locate(actor);
 if(person.template!=="human"||!living.has(person.state))throw Error("Ineligible cognitive actor");
 const fresh=()=>{if(w.revision!==expectedRevision||w.time!==at||w.eventCount!==openingEventCount)throw Error("Cognitive preview mutated world")};
 const prior=previousChoice(w,actor,profile,previous,before),cognitive=normalizeOffers(w,actor,map,discover({actor,at,revision:expectedRevision,previous:clone(prior)}),before);fresh();
 const offers=departures?normalizeOffers(w,actor,map,[...cognitive,...departures.offers],before):cognitive;
 // No work and no history event when there are no available proposals.
 if(!offers.length)return null;
 const causes=links([...(previous===null?[]:[previous]),...offers.flatMap(o=>o.causes)]);
 if(causes.length>256)throw Error("Cognitive choice context limit");
 // Only the actor-facing prospective view reaches the motive adapter. It
 // must not contain un-retrieved content or hidden engine provenance.
 const a=cognitive.length?appraise({actor,at,revision:expectedRevision,previous:clone(prior),alternatives:cognitive.map(({id,operation,view})=>({id,operation,view:clone(view)}))}):null;fresh();
 const appraisal=cognitive.length?rankInputs(actor,person,at,expectedRevision,cognitive,a):null;
 const input=departures?departures.compose(appraisal):appraisal;
 const decision=rankIndividualChoices(input);fresh();
 const selected=offers.find(o=>o.id===decision.selected),op=selected&&map.get(selected.operation);
 let result=null;
 if(selected){
  result=op.execute({world:w,actor,at,input:clone(selected.input),expectedRevision});
  if(w.time!==at||w.eventCount!==openingEventCount+(result?.effect===null?0:1)||result?.effect===null&&w.revision!==expectedRevision)throw Error("Cognitive operation changed unexpected authority");
  checkResult(w,actor,op,selected,result,w.eventCount+1,at,openingEventCount);
 }
 const selectedOperation=selected?.operation??null,record=w.recordAssessment({expectedRevision:w.revision,region:person.region,activityId:mechanism,template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:!cognitive.length?"Considering scheduled activities":departures?"Considering scheduled departures and a persistent concern":"Modeled internal cognitive choice",causes:links([...causes,...(result?.effect?[result.effect]:[])]),evidence:{cognitiveChoice:{version:1,profile,actor,at,previous,operations:definitions(map),openingEventCount,offers,input,decision,selectedOperation,result}}});
 return {record,decision,result};
}
function replayCognitiveChoice(world,eventId,operations,verifyInput=null){
 const map=operationRegistry(operations),e=event(world,eventId),d=e.evidence?.cognitiveChoice;
 if(!d||d.version!==1||!owned(e,d.actor)||!e.assessment||e.activityId!==mechanism||!living.has(e.state)||!token(d.profile)||d.at!==e.at||!same(d.operations,definitions(map))||!Number.isSafeInteger(d.openingEventCount)||d.openingEventCount<0||d.openingEventCount>=e.id||d.input?.actor!==d.actor||d.input.opening?.actor!==d.actor||d.input.opening.at!==e.at||d.input.subject?.template!==e.template||d.input.subject.state!==e.state)throw Error("Invalid cognitive choice history");
 previousChoice(world,d.actor,d.profile,d.previous,d.openingEventCount+1);
 const offers=normalizeOffers(world,d.actor,map,d.offers,d.openingEventCount+1);
 if(!offers.length||!same(offers,d.offers)||d.input.choices.some(c=>!offers.some(o=>o.id===c.id)))throw Error("Invalid cognitive choice alternatives");
 if(verifyInput!==null){
  const revision=world.revision,at=world.time;
  if(typeof verifyInput!=="function"||verifyInput(clone(d))!==true||world.revision!==revision||world.time!==at)throw Error("Invalid cognitive choice input projection");
 }
 const decision=rankIndividualChoices(d.input),selected=offers.find(o=>o.id===decision.selected);
 if(!same(decision,d.decision)||(selected?.operation??null)!==d.selectedOperation)throw Error("Cognitive ranking does not reproduce");
 if(selected)checkResult(world,d.actor,map.get(selected.operation),selected,d.result,eventId,e.at,d.openingEventCount);
 else if(d.result!==null)throw Error("Unexpected unselected cognitive effect");
 if(e.id!==d.openingEventCount+1+(d.result?.effect?1:0)||!same(e.causes,links([...(d.previous===null?[]:[d.previous]),...offers.flatMap(o=>o.causes),...(d.result?.effect?[d.result.effect]:[])])))throw Error("Invalid cognitive choice chronology");
 return {classification:"reproduced-cognitive-choice",eventId,actor:d.actor,decision,result:clone(d.result),limitations:["Verifies recorded ranking and selected witness, not completeness of proposal discovery or empirical motive"]};
}
function installCognitiveCycle(scheduler,{id,actor,firstAt,every=1n,priority=4,seed=true,operations,modelProfile,prepare,discover,appraise}){
 const w=scheduler.world,map=operationRegistry(operations);
 if(!token(id)||!nat(actor)||actor>=w.total||w.locate(actor).template!=="human"||!nat(firstAt)||!nat(every)||every===0n||seed&&firstAt<w.time||typeof seed!=="boolean"||!Number.isSafeInteger(priority)||!token(modelProfile?.id)||modelProfile.version!==1||typeof prepare!=="function"||typeof discover!=="function"||typeof appraise!=="function")throw Error("Invalid cognitive cycle");
 const config={version:1,id,actor,firstAt,every,priority,modelProfile:clone(modelProfile),operations:definitions(map)},pinned=fingerprint(config),rule="shared.cognitive-cycle."+id;
 let state={nextAt:firstAt,lastDecision:null,cycles:0};
 const task=()=>({key:id,at:state.nextAt,priority,payload:{id,actor}});
 function validate(s){
  if(!exact(s,["nextAt","lastDecision","cycles"])||!Number.isSafeInteger(s.cycles)||s.cycles<0||s.nextAt!==null&&(!nat(s.nextAt)||s.nextAt<w.time||s.nextAt!==firstAt+BigInt(s.cycles)*every)||s.cycles===0&&s.lastDecision!==null)throw Error("Invalid cognitive cycle checkpoint");
  if(s.lastDecision!==null){const d=previousChoice(w,actor,id,s.lastDecision,w.eventCount+1);if(d.at<firstAt||(d.at-firstAt)%every!==0n||(d.at-firstAt)/every>=BigInt(s.cycles))throw Error("Invalid cognitive cycle decision frontier");replayCognitiveChoice(w,s.lastDecision,operations)}
 }
 scheduler.register({id:rule,saveState:()=>({profile:pinned,state:clone(state)}),loadState:s=>{if(s?.profile!==pinned)throw Error("Incompatible cognitive cycle profile");validate(s.state);state=clone(s.state)},execute({world,time,activation,schedule}){
  if(world!==w||state.nextAt!==time||activation.key!==id||activation.payload?.id!==id||activation.payload.actor!==actor)throw Error("Invalid cognitive cycle activation");
  const person=w.locate(actor);
  if(person.template!=="human"||!living.has(person.state)){state.nextAt=null;return}
  const rev=w.revision,count=w.eventCount,ready=prepare({actor,at:time,revision:rev});
  if(typeof ready!=="boolean"||w.revision!==rev||w.time!==time||w.eventCount!==count)throw Error("Cognitive cycle preparation mutated world");
  if(!ready){schedule(rule,task());return}
  const choice=chooseCognitiveOperation({world:w,actor,profile:id,operations,discover,appraise,previous:state.lastDecision,expectedRevision:rev});
  if(choice)state.lastDecision=choice.record.id;
  state.cycles++;if(!Number.isSafeInteger(state.cycles))throw Error("Cognitive cycle counter exhausted");
  state.nextAt=time+every;schedule(rule,task());
 }});
 if(seed)scheduler.schedule(rule,task());
 return Object.freeze({configuration:()=>clone(config),state:()=>clone(state),replay:eventId=>replayCognitiveChoice(w,eventId,operations)});
}
export {chooseCognitiveOperation,replayCognitiveChoice,installCognitiveCycle};
