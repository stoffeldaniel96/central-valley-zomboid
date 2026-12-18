// Read-only reconstruction of earned and outstanding payroll state from
// authoritative evidence. The economic ledger owns which service obligations
// are earned and unsettled; the immutable journal owns which work event earned
// each one. This module derives what a payroll provider and a recognition
// provider MUST hold for those obligations at a restoration time. It holds no
// state, mutates nothing, and is never visible to actors: obligation and
// event identifiers here are engine provenance, not actor knowledge.
//
// Distinctions preserved (and deliberately not collapsed):
//  - ledger state: `outstanding` versus `partially-settled` (remaining < amount).
//    Cleared obligations leave the ledger's open index entirely. The ledger has
//    no disputed or otherwise unresolved status; if one is added it must be
//    classified here explicitly rather than inferred.
//  - authorship: obligations earned by this provider's own work event versus an
//    obligation accrued by some other qualifying flow of the same contract.
//    Only provider-authored work has a payroll schedule.
//  - schedule phase: `scheduled` (a future attempt must be pending),
//    `boundary` (an attempt falls exactly on the restoration tick; the
//    scheduler may or may not have executed it), `exhausted` (every bounded
//    attempt has passed; the obligation legitimately stays outstanding with no
//    pending attempt) and `unscheduled` (other-accrual obligations).
const eligible=new Set(["susceptible","resistant","incubating"]);
const get=(w,id,before=w.eventCount+1)=>Number.isSafeInteger(id)&&id>0&&id<before?w.events(id-1,1)[0]:null;
const own=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;

// The journal event that a provider recorded when its own contracted worker
// performed credited work. Foreign or manually assigned production does not match.
function workWitness(w,{actor,contract:contractId,jobId,workAt,workEvent,region,before=w.eventCount+1}){
 const e=get(w,workEvent,before),d=e?.evidence;
 if(e?.id!==workEvent||e.kind!=="resource-flow"||e.flowKind!=="production"||e.at!==workAt||d?.employment!==jobId||d?.contract!==contractId||d?.workBoundary!==workAt||
    e.participants?.region!==region||!own(e.participants,actor)||!eligible.has(e.participants?.state))return null;
 return e;
}

// Attempt `n` (1-based) executes at issuedAt+payDelay+retryEvery*(n-1).
const attemptAt=(job,issuedAt,n)=>issuedAt+job.payDelay+job.retryEvery*BigInt(n-1);

// What payroll tasks must be pending at `time`. Tasks strictly before `time`
// have certainly executed; an attempt exactly at `time` is resolved only from
// authoritative scheduler execution progress. Without that evidence a boundary
// classification is ambiguous and is rejected rather than guessed.
function payrollPhase(job,issuedAt,time,boundaryExecuted=null){
 const max=job.maxPayAttempts,first=attemptAt(job,issuedAt,1),last=attemptAt(job,issuedAt,max);
 if(last<time)return {phase:"exhausted",pending:[],required:false,creditRequired:false};
 const n=time<=first?1:Number((time-first+job.retryEvery-1n)/job.retryEvery)+1,at=attemptAt(job,issuedAt,n);
 if(at>time)return {phase:"scheduled",pending:[{attempt:n,at}],required:true,creditRequired:true};
 if(typeof boundaryExecuted!=="function")throw Error("Payroll reconstruction requires execution progress at a payment boundary");
 const ran=boundaryExecuted(n,at);
 if(typeof ran!=="boolean")throw Error("Invalid payroll execution progress");
 if(!ran)return {phase:"boundary",pending:[{attempt:n,at}],required:true,creditRequired:true};
 const next=n<max?{attempt:n+1,at:time+job.retryEvery}:null;
 return {phase:next?"scheduled":"exhausted",pending:next?[next]:[],required:next!==null,creditRequired:next!==null};
}

// Enumerate the authoritative open obligations of one job's contract (cost is
// proportional to those open obligations, plus one journal read each) and
// classify each. `job` supplies id, contract, payDelay, retryEvery and
// maxPayAttempts; it never supplies obligation state. `execution` is required
// whenever an attempt boundary equals `time`: it receives the obligation
// context and returns whether the scheduler actually executed that attempt.
function reconstructPayroll({ledger,world,job,time=world.time,execution=null}){
 if(typeof ledger?.openServiceObligations!=="function")throw Error("Payroll reconstruction requires authoritative open-obligation evidence");
 if(execution!==null&&typeof execution!=="function")throw Error("Invalid payroll execution progress resolver");
 const contract=ledger.serviceContract(job.contract),rows=[];
 if(contract.accrual!=="automatic"||contract.worker===undefined)return rows;
 for(const o of ledger.openServiceObligations(job.contract)){
  if(o.origin?.kind!=="service"||o.origin.contract!==job.contract||o.creditor!==contract.worker||o.status!=="outstanding"||!(o.remaining>0n)||!Number.isSafeInteger(o.origin.event))
   throw Error("Invalid authoritative service obligation");
  const workEvent=o.origin.event,workAt=o.origin.earnedAt;
  const authored=typeof workAt==="bigint"&&o.issuedAt===workAt&&workAt>=job.firstAt&&(workAt-job.firstAt)%job.workEvery===0n&&
   workWitness(world,{actor:contract.worker,contract:job.contract,jobId:job.id,workAt,workEvent,region:contract.region})!==null;
  const boundaryExecuted=execution===null?null:(attempt,at)=>execution({job,worker:contract.worker,contract:job.contract,workEvent,issuedAt:o.issuedAt,attempt,at});
  rows.push({obligation:o.id,contract:job.contract,job:job.id,worker:contract.worker,workEvent,workAt,issuedAt:o.issuedAt,
   ledger:o.remaining<o.amount?"partially-settled":"outstanding",remaining:o.remaining,authorship:authored?"provider":"other-accrual",
   ...(authored?payrollPhase(job,o.issuedAt,time,boundaryExecuted):{phase:"unscheduled",pending:[],required:false,creditRequired:false})});
 }
 return rows;
}
export {attemptAt,payrollPhase,reconstructPayroll,workWitness};
