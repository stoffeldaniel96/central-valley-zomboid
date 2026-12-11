// Reappraisal is an internal HE model decision, not a new COGR action or
// automatic consequence of contradicting evidence. Candidate effects are
// computed by the existing belief model before motivational ranking.
import {rankIndividualChoices} from "./individual-decision.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const eid=x=>Number.isSafeInteger(x)&&x>0,clone=x=>structuredClone(x),cmp=(a,b)=>a<b?-1:a>b?1:0;
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
const mechanism="shared.belief-revision-choice.v1";
const summarize=r=>({status:r.status,value:r.value,scores:clone(r.scores),witness:r.witness});
function chooseBeliefRevision({world,beliefs,actor,expectedRevision,profile,candidates,appraise}){
 if(!beliefs?.boundTo(world)||world.revision!==expectedRevision||!token(profile)||!Array.isArray(candidates)||!candidates.length||candidates.length>16||typeof appraise!=="function")throw Error("Invalid belief revision choice");
 const ids=new Set(),time=world.time,person=world.locate(actor),previews=[];
 for(const c of candidates){
  if(!exact(c,["id","evidence","confidence","retained","reason","contextEvents"])||!token(c.id)||ids.has(c.id))throw Error("Invalid belief revision alternative");ids.add(c.id);
  const {id,...revision}=c,preview=beliefs.previewRevision({actor,...revision,expectedRevision});
  if(preview.changed)previews.push({id,...preview});
 }
 if(previews.some(p=>p.before.predicate!==previews[0].before.predicate||!same(p.before.subject,previews[0].before.subject)))throw Error("Belief revision choice must concern one subject");
 const inputCauses=[...new Set(previews.flatMap(p=>[...p.before.evidence.map(x=>x.eventId),...p.contextEvents]))].sort(cmp);
 if(inputCauses.length>128)throw Error("Belief revision choice evidence limit");
 // A trusted configured appraisal translates hypothetical belief states
 // into motivational quantities. It is intentionally not a truth-maximizer.
 const a=appraise({actor,at:time,revision:expectedRevision,profile,alternatives:clone(previews)});
 if(world.revision!==expectedRevision||world.time!==time)throw Error("Belief appraisal mutated world");
 if(!exact(a,["initial","metrics","resources","motivation","limits","candidates"])||!Array.isArray(a.candidates)||a.candidates.length>previews.length||new Set(a.candidates.map(c=>c.id)).size!==a.candidates.length||a.candidates.some(c=>!previews.some(x=>x.id===c.id)||Object.keys(c).some(k=>!["id","costs","delta","successBps"].includes(k))))throw Error("Invalid belief revision appraisal");
 const opening={actor,at:time,revision:expectedRevision,quantities:clone(a.initial)},subject={template:person.template,state:person.state,tags:["scope:individual-choice"]},choices=a.candidates.map(c=>({id:c.id,costs:clone(c.costs)}));
 const graph=choices.length?{initial:clone(a.initial),metrics:clone(a.metrics),roots:Object.fromEntries(choices.map(c=>[c.id,c.id])),actions:a.candidates.map(c=>({id:c.id,ticks:1,requires:[],minimum:clone(c.costs),delta:clone(c.delta),...(c.successBps===undefined?{}:{successBps:c.successBps})}))}:null;
 const decision=rankIndividualChoices({actor,subject,opening,resources:a.resources,motivation:a.motivation,limits:a.limits,choices,graph});
 const selected=previews.find(x=>x.id===decision.selected);
 const revision=selected?beliefs.revise({actor,evidence:selected.evidence,confidence:selected.confidence,retained:selected.retained,reason:selected.reason,contextEvents:selected.contextEvents,expectedRevision}):null;
 if(selected&&!revision)throw Error("Selected belief revision did not commit");
 // The complete alternatives, including considered-but-unselected evidence,
 // remain in the administrative explanation. Only the selected revision
 // changed the ledger.
 const causes=[...inputCauses,...(revision?[revision.id]:[])];
 const openingBelief=previews.length?{predicate:previews[0].before.predicate,subject:clone(previews[0].before.subject),...summarize(previews[0].before),evidence:previews[0].before.evidence.map(x=>x.eventId)}:null;
 const recordedPreviews=previews.map(({before,after,...proposal})=>({...proposal,after:summarize(after)}));
 const record=world.recordAssessment({expectedRevision:world.revision,region:person.region,activityId:mechanism,template:person.template,state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled belief revision choice",causes,evidence:{beliefRevisionChoice:{version:1,profile,beliefProfile:beliefs.configuration().id,actor,at:time,openingBelief,previews:recordedPreviews,opening,subject,resources:clone(a.resources),motivation:clone(a.motivation),limits:clone(a.limits),choices,graph,decision,revision:revision?.id??null}}});
 return {record,decision,revision};
}
function replayBeliefRevisionChoice(world,eventId){
 if(!eid(eventId)||eventId>world.eventCount)throw Error("Invalid belief revision choice event");
 const e=world.events(eventId-1,1)[0],d=e?.evidence?.beliefRevisionChoice;
 if(e?.id!==eventId||e.kind!=="activity"||e.activityId!==mechanism||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||!d||d.version!==1||d.actor!==e.ranges[0].start||e.ranges[0].end!==d.actor+1n||d.at!==e.at||d.opening?.actor!==d.actor||d.opening.at!==e.at||!Array.isArray(d.previews))throw Error("Invalid belief revision choice history");
 const causes=[...new Set([...(d.openingBelief?.evidence??[]),...d.previews.flatMap(p=>p.contextEvents),...(d.revision===null?[]:[d.revision])])].sort(cmp);
 if(causes.some(id=>!eid(id)||id>=eventId)||!same(causes,e.causes))throw Error("Invalid belief revision choice chronology");
 for(const id of causes){const x=world.events(id-1,1)[0],r=x?.evidence?.beliefEvidence;if(x?.id!==id||x.activityId!=="shared.belief-evidence.v1"||!x.assessment||x.ranges?.length!==1||x.ranges[0].start!==d.actor||x.ranges[0].end!==d.actor+1n||r?.actor!==d.actor||r.profile!==d.beliefProfile)throw Error("Foreign belief revision choice evidence")}
 const decision=rankIndividualChoices({actor:d.actor,subject:d.subject,opening:d.opening,resources:d.resources,motivation:d.motivation,limits:d.limits,choices:d.choices,graph:d.graph});
 if(!same(decision,d.decision))throw Error("Recorded belief revision ranking does not reproduce");
 if(d.revision!==null){
  const p=d.previews.find(x=>x.id===decision.selected),r=world.events(d.revision-1,1)[0].evidence.beliefEvidence;
  if(!p||r.kind!=="revise"||r.previous!==p.evidence||r.confidence!==p.confidence||r.retained!==p.retained||r.reason!==p.reason||!same(r.contextEvents,p.contextEvents))throw Error("Selected belief revision witness mismatch");
 }else if(decision.selected!==null)throw Error("Missing belief revision witness");
 return {classification:"reproduced-belief-revision-appraisal",eventId,actor:d.actor,decision,revision:d.revision,limitations:["Replay verifies recorded ranking and selected effect, not correctness of modeled beliefs or motives"]};
}
export {chooseBeliefRevision,replayBeliefRevisionChoice};
