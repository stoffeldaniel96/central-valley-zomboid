// Employer-local roster recognition. Two sampled boundaries, not continuous
// perception of the employee. No remote motives, excuses or duty outcomes.
import {serviceOccurrenceActive} from "./service-contracts.mjs";
import {scheduledDutyOccurrence} from "./scheduled-duty.mjs";
import {clauseTerms} from "./service-clauses.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const mechanism="employment.attendance-observation.v1",start="employment.local-shift-start.v1",commute="employment.commute.v1";
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
const exact=(x,a)=>x?.template==="human"&&x.ranges?.length===1&&x.ranges[0].start===a&&x.ranges[0].end===a+1n;
const eligible=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
function installEmploymentAttendance(scheduler,{ledger,obligations,jobs,seed=true,rule="employment.attendance",priority=8}){
 const w=scheduler.world,specs=new Map(),byContract=new Map(),history=new Map(),sources=new Map();let cursor=0;
 if(!obligations||!Array.isArray(jobs)||!jobs.length||jobs.length>4096||typeof seed!=="boolean"||!Number.isSafeInteger(priority)||priority<=7)throw Error("Invalid employment attendance adapter");
 function bind(job){
  const c=ledger.serviceContract(job.contract),duty=obligations.calendar({contract:c.id,party:c.debtor}),p=ledger.configuration.settlement.deferred.services.find(x=>x.id===c.policy),terms=p?.clauses?clauseTerms(p.clauses):p;
  if(!job.localWork||terms?.kind!=="resource-flow"||byContract.has(c.id)||specs.has(job.id))throw Error("Invalid employment attendance binding");
  const s={duty,region:c.region,flow:terms.mechanism};specs.set(job.id,s);byContract.set(c.id,s);return s;
 }
 for(const job of jobs)bind(job);
 const config={version:1,rule,priority,specs:[...specs.values()]},ids=[mechanism,start,commute,...new Set([...specs.values()].map(s=>s.flow))];
 const key=(s,due,phase)=>s.duty.id+":"+due+":"+phase;
 const phaseAt=(o,phase)=>phase==="start"?o.start:o.due;
 function observation(s,due,phase){
  if(!["start","completion"].includes(phase))throw Error("Invalid attendance phase");
  const o=scheduledDutyOccurrence(s.duty,due),rows=history.get(s.duty.agreement)??[],last=rows.at(-1)??null;
  if(last&&(last.occurrence.due>due||last.occurrence.due===due&&(last.phase===phase||phase==="start")))throw Error("Duplicate or out-of-order attendance observation");
  const witness=sources.get(key(s,due,phase))??null;
  return {version:1,occurrence:o,phase,observer:s.duty.obligee,workplace:s.region,status:phase==="start"?(witness===null?"no-local-start-record":"local-start-recorded"):(witness===null?"no-local-completion-record":"local-completion-recorded"),witness,previous:last?.event??null};
 }
 const causes=v=>links([v.occurrence.agreement,v.witness,v.previous]);
 function sync(){
  const page=w.mechanismEvents(cursor,ids);
  for(const e of page.events){
   if(e.activityId===mechanism){
    const v=e.evidence?.employmentAttendance,s=byContract.get(v?.occurrence?.agreement);
    if(!s||!e.assessment||!exact(e,s.duty.obligee)||e.count!==1n||e.region!==s.region||!eligible(e)||e.at!==phaseAt(v.occurrence,v.phase))throw Error("Invalid local employer observation");
    const expected=observation(s,v.occurrence.due,v.phase);
    if(!same(v,expected)||!same(e.causes,causes(expected)))throw Error("Invalid local roster evidence");
    const rows=history.get(s.duty.agreement)??[];rows.push({event:e.id,...structuredClone(v)});history.set(s.duty.agreement,rows);
    sources.delete(key(s,v.occurrence.due,v.phase));continue;
   }
   const v=e.evidence,s=byContract.get(v?.contract);
   if(!s||v.employment!==s.duty.id)continue;
   const due=v.workAt??v.workBoundary;
   if(typeof due!=="bigint"||due<s.duty.firstDue||due>=s.duty.until||(due-s.duty.firstDue)%s.duty.every!==0n)continue;
   const o=scheduledDutyOccurrence(s.duty,due);let phase=null;
   if(e.activityId===start&&e.assessment&&exact(e,o.obligor)&&e.region===s.region&&e.at===o.start)phase="start";
   else if(e.movementId===commute&&e.kind==="transfer"&&v.phase==="out"&&exact(e,o.obligor)&&e.to===s.region&&e.at===o.start)phase="start";
   else if(e.flowId===s.flow&&e.kind==="resource-flow"&&e.flowKind==="production"&&e.at===o.due&&e.participants?.region===s.region&&exact(e.participants,o.obligor)){
    const earned=ledger.obligation("service:"+s.duty.agreement+":"+e.id);
    if(earned.origin?.contract!==s.duty.agreement||earned.origin.event!==e.id||earned.creditor!==o.obligor)throw Error("Invalid local completion record");
    phase="completion";
   }
   if(!phase)continue;
   const k=key(s,due,phase);if(sources.has(k))throw Error("Duplicate local attendance record");sources.set(k,e.id);
  }
  cursor=page.next;
 }
 const task=(s,due,phase)=>({key:s.duty.id+":"+phase,at:phaseAt(scheduledDutyOccurrence(s.duty,due),phase),priority,payload:{contract:s.duty.agreement,due,phase}});
 scheduler.register({id:rule,saveState:()=>config,loadState:v=>{if(!same(v,config))throw Error("Incompatible employment attendance calendar")},execute:({time,activation,schedule})=>{
  const {contract,due,phase}=activation.payload,s=byContract.get(contract);
  if(!s||!["start","completion"].includes(phase))throw Error("Invalid attendance activation");
  const expected=task(s,due,phase);
  if(activation.key!==expected.key||time!==expected.at||activation.priority!==priority||!same(activation.payload,expected.payload))throw Error("Invalid attendance boundary");
  if(!serviceOccurrenceActive(ledger.serviceContract(contract),due))return;
  sync();const p=w.locate(s.duty.obligee);
  // Local roster visibility is an explicit reference assumption. Absence
  // from this sample is not proof the worker was physically absent.
  if(eligible(p)&&p.region===s.region){
   const v=observation(s,due,phase);
   w.recordAssessment({expectedRevision:w.revision,region:s.region,template:"human",state:p.state,ranges:[{start:s.duty.obligee,end:s.duty.obligee+1n}],activityId:mechanism,reason:"Employer inspects local scheduled work roster",causes:causes(v),evidence:{employmentAttendance:v}});
   sync();
  }
  const next=due+s.duty.every;if(next<s.duty.until)schedule(rule,task(s,next,phase));
 }});
 function enqueue(s){for(const phase of ["start","completion"])scheduler.schedule(rule,task(s,s.duty.firstDue,phase));}
 if(seed)for(const s of specs.values())enqueue(s);
 function register(job,{live=true}={}){const s=bind(job);if(!ids.includes(s.flow))ids.push(s.flow);if(live)enqueue(s);}
 function observations({contract,actor}){
  const s=byContract.get(contract);if(!s||actor!==s.duty.obligee)throw Error("Attendance observations require the observing employer");
  sync();return structuredClone(history.get(contract)??[]);
 }
 function assessment({contract,actor,due}){
  const rows=observations({contract,actor}),s=byContract.get(contract);
  const o=scheduledDutyOccurrence(s.duty,due),a=rows.find(x=>x.occurrence.due===due&&x.phase==="start"),b=rows.find(x=>x.occurrence.due===due&&x.phase==="completion");
  return {occurrence:o,start:a?.status??"unknown",completion:b?.status??"unknown",reason:"unknown",causes:links([a?.event,b?.event])};
 }
 return {register,observations,assessment,verifyHistory:()=>{sync();return [...history.values()].reduce((n,h)=>n+h.length,0)}};
}
export {installEmploymentAttendance,mechanism as employmentAttendanceObservation};
