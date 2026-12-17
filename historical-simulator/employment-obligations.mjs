// Opt-in neutral journal of due work occurrences. This adapter does not
// infer culpability, confer actor knowledge, terminate a contract or pay wages.
import {serviceOccurrenceActive} from "./service-contracts.mjs";
import {normalizeScheduledDuty,scheduledDutyOccurrence,nextScheduledDuty,scheduledDutyOutcome} from "./scheduled-duty.mjs";
import {clauseTerms} from "./service-clauses.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const mechanism="employment.duty-outcome.v1",localStart="employment.local-shift-start.v1",commute="employment.commute.v1",interrupted="employment.shift-interrupted.v1";
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
const exact=(r,actor)=>r?.length===1&&r[0].start===actor&&r[0].end===actor+1n;
const owned=(e,actor)=>e?.template==="human"&&e.count===1n&&exact(e.ranges,actor);
function installEmploymentObligations(scheduler,{ledger,jobs,seed=true,rule="employment.obligations",priority=7}){
 const w=scheduler.world,specs=new Map(),byContract=new Map(),byWorker=new Map();
 if(!Array.isArray(jobs)||!jobs.length||jobs.length>4096||typeof seed!=="boolean"||!Number.isSafeInteger(priority))throw Error("Invalid employment duty adapter");
 function bind(job){
  const c=ledger.serviceContract(job.contract),p=ledger.configuration.settlement.deferred.services.find(x=>x.id===c.policy),terms=p?.clauses?clauseTerms(p.clauses):p;
  if(!job.localWork||!job.commute||typeof c.debtor!=="bigint"||c.accrual!=="automatic"||terms?.kind!=="resource-flow"||specs.has(job.id)||byContract.has(c.id))throw Error("Employment duty requires a local personal production contract");
  const duty=normalizeScheduledDuty({id:job.id,agreement:c.id,obligor:c.worker,obligee:c.debtor,firstDue:job.firstAt,every:job.workEvery,duration:job.commute.shiftTicks,until:c.until});
  if(duty.firstDue-duty.duration<c.openedAt)throw Error("Employment duty precedes agreement");
  const s={duty,region:c.region,flow:terms.mechanism};specs.set(job.id,s);byContract.set(c.id,s);const own=byWorker.get(c.worker)??[];own.push(s);byWorker.set(c.worker,own);return s;
 }
 for(const job of jobs)bind(job);
 const config={version:1,rule,priority,specs:[...specs.values()]},ids=[mechanism,localStart,commute,interrupted,...new Set([...specs.values()].map(x=>x.flow))];
 const boundaries=new Map(),histories=new Map();let cursor=0;
 function witnesses(s,due){
  const key=s.duty.id+":"+due;let x=boundaries.get(key);
  if(!x){x={started:null,fulfilled:null,interrupted:null};boundaries.set(key,x);}
  return x;
 }
 function expected(s,due){
  const history=histories.get(s.duty.id)??[],previous=history.at(-1)??null;
  if(due!==(previous?previous.outcome.occurrence.due+s.duty.every:s.duty.firstDue))throw Error("Missing or duplicate employment duty outcome");
  const occurrence=scheduledDutyOccurrence(s.duty,due),outcome=scheduledDutyOutcome(occurrence,witnesses(s,due));
  return {version:1,outcome,previous:previous?.event??null};
 }
 function causes(v){const o=v.outcome;return links([o.occurrence.agreement,v.previous,o.started,o.fulfilled,o.interrupted]);}
 function sync(){
  const page=w.mechanismEvents(cursor,ids);
  for(const e of page.events){
   if(e.activityId===mechanism){
    const v=e.evidence?.employmentDuty,o=v?.outcome?.occurrence,s=specs.get(o?.duty);
    if(!s||!e.assessment||!owned(e,s.duty.obligor)||e.at!==o.due)throw Error("Invalid employment duty outcome subject");
    const x=expected(s,o.due);
    if(!same(v,x)||!same(e.causes,causes(x)))throw Error("Invalid employment duty outcome witness");
    const history=histories.get(s.duty.id)??[];
    history.push({event:e.id,...structuredClone(v)});histories.set(s.duty.id,history);
    boundaries.delete(s.duty.id+":"+o.due);continue;
   }
   const v=e.evidence,s=byContract.get(v?.contract);
   if(!s||v.employment!==s.duty.id)continue;
   const due=v.workAt??v.workBoundary;
   if(typeof due!=="bigint"||due<s.duty.firstDue||due>=s.duty.until||(due-s.duty.firstDue)%s.duty.every!==0n)continue;
   const o=scheduledDutyOccurrence(s.duty,due);let field=null;
   if(e.activityId===localStart&&e.assessment&&owned(e,o.obligor)&&e.region===s.region&&e.at===o.start)field="started";
   else if(e.movementId===commute&&e.kind==="transfer"&&v.phase==="out"&&owned(e,o.obligor)&&e.to===s.region&&e.at===o.start)field="started";
   else if(e.activityId===interrupted&&e.assessment&&owned(e,o.obligor)&&e.at>=o.start&&e.at<=o.due)field="interrupted";
   else if(e.flowId===s.flow&&e.kind==="resource-flow"&&e.flowKind==="production"&&e.at===o.due&&e.participants?.region===s.region&&
      e.participants.template==="human"&&exact(e.participants.ranges,o.obligor)){
    const earned=ledger.obligation("service:"+s.duty.agreement+":"+e.id);
    if(earned.origin?.contract!==s.duty.agreement||earned.origin.event!==e.id||earned.creditor!==o.obligor)throw Error("Invalid fulfilled employment duty compensation witness");
    field="fulfilled";
   }
   if(!field)continue;
   const x=witnesses(s,due);
   if(x[field]!==null)throw Error("Duplicate employment duty evidence");
   if(field==="interrupted"&&v.arrival!==x.started||field==="fulfilled"&&v.localStart!==undefined&&v.localStart!==x.started)throw Error("Displaced employment duty evidence");
   x[field]=e.id;
  }
  cursor=page.next;
 }
 const task=(s,due)=>({key:s.duty.id,at:due,priority,payload:{contract:s.duty.agreement,due}});
 scheduler.register({id:rule,saveState:()=>config,loadState:value=>{
  if(!same(value,config))throw Error("Incompatible employment duty calendar");
 },execute:({time,activation,schedule})=>{
  const s=specs.get(activation.key);
  if(!s||activation.priority!==priority||!same(activation.payload,task(s,time).payload))throw Error("Invalid employment duty activation");
  if(!serviceOccurrenceActive(ledger.serviceContract(s.duty.agreement),time))return;
  sync();const v=expected(s,time),p=w.locate(s.duty.obligor);
  // A neutral subject assessment of the scheduled occurrence; not a
  // firsthand observation by either party of the other's private motives.
  w.recordAssessment({expectedRevision:w.revision,region:p.region,template:p.template,state:p.state,ranges:[{start:s.duty.obligor,end:s.duty.obligor+1n}],
   activityId:mechanism,reason:"Scheduled employment duty outcome",causes:causes(v),evidence:{employmentDuty:v}});
  sync();
  const next=time+s.duty.every;if(next<s.duty.until)schedule(rule,task(s,next));
 }});
 function enqueue(s){scheduler.schedule(rule,task(s,s.duty.firstDue));}
 if(seed)for(const s of specs.values())enqueue(s);
 function register(job,{live=true}={}){const s=bind(job);if(!ids.includes(s.flow))ids.push(s.flow);if(live)enqueue(s);}
 function history({contract,party}){
  const s=byContract.get(contract);
  if(!s||party!==s.duty.obligor&&party!==s.duty.obligee)throw Error("Employment duty history requires a contract party");
  sync();return structuredClone(histories.get(s.duty.id)??[]);
 }
 function calendar({contract,party}){
  const s=byContract.get(contract);
  if(!s||party!==s.duty.obligor&&party!==s.duty.obligee)throw Error("Employment duty calendar requires a contract party");
  return structuredClone(s.duty);
 }
 // Actor-owned schedule projection at a journal frontier. A later local
 // termination or later hiring must not rewrite an earlier anticipation.
 function upcoming({actor,at=w.time,before=w.eventCount+1,through}){
  if(typeof actor!=="bigint"||actor<0n||actor>=w.total||typeof at!=="bigint"||at<0n||at>w.time||
     typeof through!=="bigint"||through<at||through-at>1000000n||!Number.isSafeInteger(before)||before<1||before>w.eventCount+1||
     before>1&&w.events(before-2,1)[0].at>at)throw Error("Invalid employment anticipation frontier");
  const rows=[];
  for(const {duty} of byWorker.get(actor)??[]){
   if(duty.agreement>=before)continue;
   const c=ledger.serviceContract(duty.agreement);
   // Personal agreements and actual local notices involve this worker.
   const until=c.termination&&c.termination.event<before?c.termination.at:duty.until;
   const next=nextScheduledDuty(duty,{at,through,until});
   if(next)rows.push(next);
  }
  return rows.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:a.agreement-b.agreement);
 }
 return {register,history,calendar,upcoming,verifyHistory:()=>{sync();return [...histories.values()].reduce((n,h)=>n+h.length,0)}};
}
export {installEmploymentObligations,mechanism as employmentDutyOutcome};
