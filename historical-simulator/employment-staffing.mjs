// Opt-in personal employer staffing reference. A review is not a warning;
// a warning is not termination. A local meeting is a bounded labeled
// communication model, not simulation of a full linguistic dialogue.
import {chooseCognitiveOperation,replayCognitiveChoice} from "./cognitive-cycle.mjs";
import {serviceOccurrenceActive} from "./service-contracts.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const profile="reference.employment-staffing",operation="he.cognition.staffing-response";
const activity="employment.staffing-intent.v1",meeting="employment.staffing-discussion.v1",termination="economy.service-termination.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0,eid=x=>Number.isSafeInteger(x)&&x>0,clone=structuredClone;
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b));
const links=x=>[...new Set(x.filter(eid))].sort(cmp);
const eligible=p=>p?.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const exact=(e,a)=>e?.template==="human"&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const U=1000000n,options=["retain","discuss","warn","terminate"];
function installEmploymentStaffing(scheduler,{ledger,obligations,jobs,relationship,commitments,seed=true,rule="employment.staffing",priority=15}){
 const w=scheduler.world,specs=new Map(),intents=[],meetings=[],effects=new Map();let cursor=0;
 if(!relationship||!obligations||!Array.isArray(jobs)||!jobs.length||!Number.isSafeInteger(priority)||priority<=14)throw Error("Invalid employment staffing profile");
 function bind(job){
  const c=ledger.serviceContract(job.contract),duty=obligations.calendar({contract:c.id,party:c.worker});
  if(typeof c.debtor!=="bigint"||specs.has(c.id))throw Error("Staffing requires personal employment");
  const s={duty,region:c.region,rate:c.rate};specs.set(c.id,s);return s;
 }
 for(const job of jobs)bind(job);
 const retryTicks=8n;
 const config={version:1,profile,rule,priority,retryTicks,specs:[...specs.values()],policy:"local-review-dialogue-before-dismissal"};
 function event(id){if(!eid(id)||id>w.eventCount)throw Error("Invalid staffing witness");return w.events(id-1,1)[0]}
 function spec(contract,actor){const s=specs.get(contract);if(!s||s.duty.obligee!==actor)throw Error("Staffing requires contracted employer");return s}
 function plan(actor,contract,review,disposition,before){
  const s=spec(contract,actor),e=event(review),r=e.evidence?.employmentRelationshipReview;
  if(!options.includes(disposition)||review>=before||e.activityId!=="employment.relationship-review.v1"||!e.assessment||!exact(e,actor)||r?.actor!==actor||r.occurrence.agreement!==contract)throw Error("Staffing requires earlier employer-owned relationship review");
  const prior=meetings.filter(x=>x.event<before&&x.contract===contract&&x.actor===actor).at(-1)??null;
  const priorWarning=meetings.filter(x=>x.event<before&&x.contract===contract&&x.actor===actor&&x.disposition==="warn").at(-1)??null;
  // Only a new unresolved locally observed outcome after a prior notice is
  // relevant to escalation. An understood explanation is not an excuse,
  // but consideration reduces the reference motivation to escalate.
  const considered=new Set(r.explanations.filter(x=>x.disposition==="consider").map(x=>x.due));
  const missing=r.attendance.filter(x=>x.phase==="completion"&&x.status==="no-local-completion-record"&&!considered.has(x.due));
  const latest=missing.at(-1)??null;
  const unresolved=latest?.due===r.occurrence.due;
  const afterDiscussion=!!(prior&&latest&&latest.event>prior.event);
  const afterWarning=!!(priorWarning&&latest&&latest.event>priorWarning.event);
  if(disposition==="discuss"&&!unresolved||disposition==="warn"&&(!unresolved||!afterDiscussion)||disposition==="terminate"&&(!unresolved||!afterWarning))return null;
  return {version:1,profile,actor,worker:s.duty.obligor,contract,review,due:r.occurrence.due,disposition,unresolved,afterDiscussion,afterWarning,prior:prior?.event??null,priorWarning:priorWarning?.event??null,causes:links([review,prior?.event,priorWarning?.event])};
 }
 // Model policy is illustrative, not a universal misconduct threshold.
 // Retention remains a candidate; escalation requires an actual earlier
 // local discussion/notice, and a new observed unresolved occurrence.
 function value(v){return v.disposition==="retain"?(v.unresolved?350000n:850000n):v.disposition==="discuss"?650000n:v.disposition==="warn"?750000n:800000n}
 function rank(alternatives){return {initial:{usefulness:0n},metrics:{usefulness:{quantity:"usefulness",unit:"ratio",scale:U}},resources:[],motivation:{version:1,id:"employment.staffing",forces:[{id:"useful",metric:"usefulness",unit:"ratio",channel:"relationship",lower:1,scale:1}],activation:[{force:"useful",above:0}],tradeoff:{channelWeights:{relationship:1}}},limits:{horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:16},candidates:alternatives.map(a=>({id:a.id,costs:{},delta:{usefulness:value(a.view)}}))}}
 function sync(){
  const page=w.mechanismEvents(cursor,[activity,meeting,termination]);
  for(const e of page.events){
   if(e.activityId===activity){
    const r=e.evidence?.staffingIntent,s=spec(r?.contract,r?.actor),p=plan(r.actor,r.contract,r.review,r.disposition,e.id);
    if(!p||!e.assessment||!exact(e,r.actor)||!same(r,p)||!same(e.causes,p.causes)||intents.some(x=>x.review===r.review))throw Error("Invalid staffing intent history");
    intents.push({event:e.id,...clone(r)});
   }else if(e.interactionId===meeting){
    const r=e.evidence?.staffingDiscussion,s=spec(r?.contract,r?.actor),i=intents.find(x=>x.event===r?.intent);
    if(!i||i.event>=e.id||i.actor!==r.actor||i.contract!==r.contract||i.disposition!==r.disposition||!["discuss","warn"].includes(r.disposition)||r.worker!==s.duty.obligor||e.region!==s.region||!e.observation||e.batches!==1n||e.participants.length!==2||!e.participants.some(p=>exact(p,r.actor))||!e.participants.some(p=>exact(p,r.worker))||!same(e.causes,[i.event])||effects.has(i.event)||!same(r,{version:1,profile,actor:i.actor,worker:i.worker,contract:i.contract,disposition:i.disposition,intent:i.event}))throw Error("Invalid local staffing discussion");
    meetings.push({event:e.id,...clone(r)});effects.set(i.event,e.id);
   }
   else if(e.interactionId===termination&&e.evidence?.termination?.authorization!==undefined){
    const a=e.evidence.termination.authorization,i=intents.find(x=>x.event===a);
    if(i){
     if(i.disposition!=="terminate"||i.contract!==e.evidence.request.contract||i.actor!==e.evidence.request.actor||e.at!==event(a).at||effects.has(a))throw Error("Invalid selected staffing termination");
     effects.set(a,e.id);
    }
   }
   // The ledger validates other termination notices independently.
  }
  cursor=page.next;
 }
 const operations=[{id:operation,version:1,configuration:config,execute({actor,input,expectedRevision}){
  if(w.revision!==expectedRevision||intents.some(i=>i.review===input.review))throw Error("Duplicate or stale staffing decision");
  const r=plan(actor,input.contract,input.review,input.disposition,w.eventCount+1),p=w.locate(actor);
  if(!r||!eligible(p))throw Error("Ineligible staffing decision");
  const e=w.recordAssessment({expectedRevision,region:p.region,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],activityId:activity,reason:"Employer selects prospective staffing response",causes:r.causes,evidence:{staffingIntent:r}});
  sync();return {status:r.disposition,effect:e.id};
 },verify({actor,input,result}){
  if(result.effect===null)return false;
  const e=event(result.effect),r=plan(actor,input.contract,input.review,input.disposition,e.id);
  return !!r&&e.activityId===activity&&e.assessment&&exact(e,actor)&&same(e.evidence.staffingIntent,r)&&same(e.causes,r.causes)&&result.status===r.disposition;
 }}];
 function local(s){
  const a=w.locate(s.duty.obligee),b=w.locate(s.duty.obligor);
  return eligible(a)&&eligible(b)&&a.region===s.region&&b.region===s.region&&!commitments?.owner(s.duty.obligor)&&!commitments?.owner(s.duty.obligee);
 }
 function consider({actor,contract,due=null,expectedRevision}){
  if(w.revision!==expectedRevision)throw Error("Stale staffing opportunity");
  const s=spec(contract,actor);sync();
  if(!serviceOccurrenceActive(ledger.serviceContract(contract),w.time)||!local(s))return null;
  const review=relationship.history({actor,contract}).reviews.at(-1);
  if(!review||due!==null&&review.occurrence.due!==due||intents.some(x=>x.review===review.event))return null;
  const offers=options.flatMap(disposition=>{
   const r=plan(actor,contract,review.event,disposition,w.eventCount+1);
   // The actual earlier meeting is participant-owned cognitive context.
   return r?[{id:disposition,operation,input:{contract,review:review.event,disposition},view:{disposition,unresolved:r.unresolved,afterDiscussion:r.afterDiscussion,afterWarning:r.afterWarning},causes:r.causes}]:[];
  });
  const choice=chooseCognitiveOperation({world:w,actor,profile,operations,discover:()=>offers,appraise:({alternatives})=>rank(alternatives),expectedRevision});
  const disposition=choice?.result?.status;
  if(!disposition||disposition==="retain")return {choice,action:null};
  if(!local(s))return {choice,action:null};
  if(disposition==="terminate"){
   const action=ledger.terminateService({contract,actor,authorization:choice.result.effect},{expectedRevision:w.revision});
   return {choice,action};
  }
  const intent=choice.result.effect,worker=s.duty.obligor;
  const people=[actor,worker].map(a=>({actor:a,...w.locate(a)}));
  const action=w.commitInteraction({expectedRevision:w.revision,region:s.region,interactionId:meeting,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:p.actor,end:p.actor+1n}]})),reason:disposition==="warn"?"Employer communicates local attendance concern and warning":"Employer and employee meet to discuss local attendance concern",causes:[intent],evidence:{staffingDiscussion:{version:1,profile,actor,worker,contract,disposition,intent}}});
  sync();return {choice,action};
 }
 const task=(s,due,offset=0n)=>({key:"staffing:"+s.duty.agreement,at:due+offset,priority,payload:{contract:s.duty.agreement,due,offset}});
 scheduler.register({id:rule,saveState:()=>config,loadState:v=>{if(!same(v,config))throw Error("Incompatible staffing profile")},execute:({time,activation,schedule})=>{
  const s=specs.get(activation.payload?.contract),{due,offset}=activation.payload??{};
  if(!s||typeof due!=="bigint"||due<s.duty.firstDue||due>=s.duty.until||(due-s.duty.firstDue)%s.duty.every!==0n||typeof offset!=="bigint"||offset<0n||offset>retryTicks||offset>=s.duty.every||activation.key!==task(s,due,offset).key||activation.priority!==priority||time!==due+offset||!same(activation.payload,task(s,due,offset).payload))throw Error("Invalid staffing boundary");
  if(!serviceOccurrenceActive(ledger.serviceContract(s.duty.agreement),time))return;
  const actor=s.duty.obligee,contract=s.duty.agreement;
  const result=consider({actor,contract,due,expectedRevision:w.revision});
  const review=relationship.history({actor,contract}).reviews.at(-1);
  if(!result&&review?.occurrence.due===due&&!intents.some(i=>i.review===review.event)&&offset<retryTicks&&offset+1n<s.duty.every&&time+1n<s.duty.until){schedule(rule,task(s,due,offset+1n));return}
  const next=due+s.duty.every;if(next<s.duty.until&&!ledger.serviceContract(contract).termination)schedule(rule,task(s,next));
 }});
 function enqueue(s){scheduler.schedule(rule,task(s,s.duty.firstDue));}
 if(seed)for(const s of specs.values())enqueue(s);
 function register(job,{live=true}={}){const s=bind(job);if(live)enqueue(s);}
 function history({actor,contract}){spec(contract,actor);sync();return {intents:clone(intents.filter(x=>x.actor===actor&&x.contract===contract)),meetings:clone(meetings.filter(x=>x.actor===actor&&x.contract===contract)),termination:ledger.serviceContract(contract).termination??null}}
 function verifyHistory(){
  sync();const selected=new Set();
  for(const e of w.mechanismEvents(0,["shared.cognitive-choice.v1"]).events)if(e.evidence?.cognitiveChoice?.profile===profile){
   const r=replayCognitiveChoice(w,e.id,operations);if(r.result?.effect)selected.add(r.result.effect);
  }
  if(intents.some(i=>!selected.has(i.event)||i.disposition!=="retain"&&!effects.has(i.event)))throw Error("Staffing intent lacks selected cognitive operation or actual local consequence");
  return intents.length+meetings.length;
 }
 return {register,consider,history,verifyHistory};
}
export {installEmploymentStaffing};
