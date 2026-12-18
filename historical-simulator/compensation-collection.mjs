// Independently ranked presence at a payment location for already earned,
// actor-recognized compensation. Selection neither settles the debt nor
// reserves a payment; the existing payroll provider remains the sole authority.
import {validateStorageContinuationRoute} from "./provisioning-continuation.mjs";
import {reconstructPayroll,workWitness} from "./payroll-reconstruction.mjs";
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a),(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(canonical(b),(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const positive=x=>typeof x==="bigint"&&x>0n;
const eligible=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const own=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const links=xs=>[...new Set(xs)].filter(Number.isSafeInteger).sort((a,b)=>a-b);
const get=(w,id,before=w.eventCount+1)=>Number.isSafeInteger(id)&&id>0&&id<before?w.events(id-1,1)[0]:null;
const sum=xs=>xs.reduce((n,x)=>n+x,0n),paymentSuccessBps=8000,defaultPaymentPriority=6;
const activityStart="employment.compensation-wait-start.v1",activityFinish="employment.compensation-wait-finish.v1",outcomeActivity="employment.compensation-outcome.v1";
function continuous(w,actor,start,before=w.eventCount+1){
 return !w.entityHistory(actor,start,{before,kinds:["transfer"]}).some(e=>e.kind==="transfer");
}
function validHomeRoute(h,origin){
 return !!h&&typeof h==="object"&&!Array.isArray(h)&&h.version===1&&token(h.profile)&&token(h.site)&&h.origin===origin&&token(h.region)&&h.region!==origin&&
  typeof h.travelTicks==="bigint"&&h.travelTicks>0n&&typeof h.travelEffort==="bigint"&&h.travelEffort>0n&&Number.isSafeInteger(h.successBps)&&h.successBps>=0&&h.successBps<=10000&&
  Number.isSafeInteger(h.siteEvent)&&h.siteEvent>0&&Array.isArray(h.nodes)&&h.nodes.length>=2&&h.nodes.every(token)&&
  Array.isArray(h.edges)&&h.edges.length===h.nodes.length-1&&h.edges.every(e=>e&&typeof e==="object"&&!Array.isArray(e)&&token(e.edge)&&typeof e.ticks==="bigint"&&e.ticks>0n&&Number.isSafeInteger(e.sourceEvent)&&e.sourceEvent>0)&&
  Array.isArray(h.causes)&&h.causes.length>0&&h.causes.every(n=>Number.isSafeInteger(n)&&n>0);
}
// One stationary interval spans the scheduled payment boundary. The final
// receipt is a separate conditional projection, never part of the root action.
function collectionActions(id,duration,collection){
 const root={id,ticks:Number(duration),requires:[],minimum:{time:duration},delta:{time:-duration},successBps:10000};
 const pay={id:id+"-collect-pay",ticks:1,requires:[id],minimum:{time:1n},delta:{time:-1n,cash:collection.amount},successBps:paymentSuccessBps};
 const actions=[root,pay];
 if(collection.homeRoute){
  const h=collection.homeRoute;
  actions.push({id:id+"-collect-home",ticks:Number(h.travelTicks),requires:[pay.id],minimum:{time:h.travelTicks,effort:h.travelEffort},
   delta:{time:-h.travelTicks,effort:-h.travelEffort,atHome:1n},successBps:h.successBps});
 }
 return actions;
}
function installCompensationCollection(scheduler,{competition,commitments,ledger,jobs,seed=true,id="employment.collection",priority=10,continuation=null,paymentPriority=defaultPaymentPriority,payrollRule="employment"}){
 const w=scheduler.world,finishPriority=paymentPriority+1;
 if(typeof seed!=="boolean"||!competition||!commitments||!ledger||typeof ledger.serviceContract!=="function"||typeof ledger.obligation!=="function"||!ledger.boundTo(w)||
    typeof ledger.openServiceObligations!=="function"||continuation!==null&&typeof continuation!=="function"||!Array.isArray(jobs)||!jobs.length||!Number.isSafeInteger(priority)||!Number.isSafeInteger(paymentPriority)||!token(id)||!token(payrollRule))throw Error("Invalid compensation collection provider");
 const config={version:1,id,priority,duration:1n,successBps:paymentSuccessBps,paymentPriority,finishPriority,payrollRule,scope:"credited-work-payment-boundary"};
 const jobsByContract=new Map(),credits=new Map(),creditCount=new Map();
 const key=(a,at)=>"collect:"+a+":"+at,finishKey=a=>"finish:"+a,owner=a=>id+":"+a;
 const bucket=(actor,contractId,create=false)=>{
  let byActor=credits.get(actor);if(!byActor){if(!create)return null;byActor=new Map();credits.set(actor,byActor)}
  let byContract=byActor.get(contractId);if(!byContract){if(!create)return null;byContract=new Map();byActor.set(contractId,byContract)}
  return byContract;
 };
 function addCredit(actor,credit){
  const b=bucket(actor,credit.contract,true);
  if(b.has(credit.workEvent))return false;
  b.set(credit.workEvent,credit);creditCount.set(credit.contract,(creditCount.get(credit.contract)??0)+1);return true;
 }
 function removeCredit(actor,contractId,workEvent){
  const byActor=credits.get(actor),b=byActor?.get(contractId);
  if(!b||!b.delete(workEvent))return false;
  const n=(creditCount.get(contractId)??1)-1;if(n>0)creditCount.set(contractId,n);else creditCount.delete(contractId);
  if(!b.size){byActor.delete(contractId);if(!byActor.size)credits.delete(actor)}
  return true;
 }
 function pruneJob(contractId,time){
  if((creditCount.get(contractId)??0)>0)return;
  const job=jobsByContract.get(contractId);if(!job)return;
  let contract=null;try{contract=ledger.serviceContract(contractId)}catch{}
  if(!contract||contract.until<=time||contract.termination){jobsByContract.delete(contractId);creditCount.delete(contractId)}
 }
 // Registration lifecycle: a job registration is needed only while credits
 // exist or work can still occur (before contract.until). A min-heap keyed by
 // contract.until lets expired, credit-free registrations be released with
 // amortized O(log n) work and no scan of every registered job.
 const expiry=[];
 function expiryPush(until,contractId){
  let i=expiry.push([until,contractId])-1;
  while(i>0){const p=(i-1)>>1;if(expiry[p][0]<=expiry[i][0])break;[expiry[p],expiry[i]]=[expiry[i],expiry[p]];i=p}
 }
 function expiryPop(){
  const top=expiry[0],last=expiry.pop();
  if(expiry.length){
   expiry[0]=last;let i=0;
   for(;;){const l=2*i+1,r=l+1;let m=i;if(l<expiry.length&&expiry[l][0]<expiry[m][0])m=l;if(r<expiry.length&&expiry[r][0]<expiry[m][0])m=r;if(m===i)break;[expiry[m],expiry[i]]=[expiry[i],expiry[m]];i=m}
  }
  return top;
 }
 // Only call after restored credits are loaded: an expired registration that
 // still backs an outstanding credit is retained until that credit retires.
 function sweepExpired(time){
  while(expiry.length&&expiry[0][0]<=time){const [,contractId]=expiryPop();pruneJob(contractId,time)}
 }
 function task(actor,at){return {key:key(actor,at),at,priority,payload:{actor}};}
 function scheduleTask(actor,at){
  const k=key(actor,at);
  if(!scheduler.hasExplicit(id,k))scheduler.schedule(id,task(actor,at));
 }
 function addJob(job,{live=true}={}){
  if(typeof live!=="boolean"||!job||!token(job.id)||!Number.isSafeInteger(job.contract)||job.contract<1||typeof job.firstAt!=="bigint"||job.firstAt<0n||
     !positive(job.workEvery)||!positive(job.payDelay)||!positive(job.retryEvery)||!Number.isSafeInteger(job.maxPayAttempts)||job.maxPayAttempts<1||job.maxPayAttempts>64)throw Error("Invalid compensation collection schedule");
  const contract=ledger.serviceContract(job.contract);
  if(contract.accrual!=="automatic"||contract.worker===undefined||contract.debtor===undefined||job.firstAt<contract.openedAt||job.firstAt>=contract.until||
     jobsByContract.has(job.contract)&&!same(jobsByContract.get(job.contract),job))throw Error("Compensation collection requires a unique automatic service schedule");
  if(jobsByContract.has(job.contract))return;
  jobsByContract.set(job.contract,job);if(!creditCount.has(job.contract))creditCount.set(job.contract,0);expiryPush(contract.until,job.contract);
  // Scheduling is rolled forward from actual credits; no full-horizon task
  // expansion and no per-job task cap are needed here.
  return live;
 }
 function obligationWitness(actor,credit,job,at){
  const contract=ledger.serviceContract(credit.contract);
  if(contract.worker!==actor||contract.accrual!=="automatic"||job.contract!==credit.contract||contract.debtor===undefined)return null;
  const workAt=credit.workAt,elapsed=at+1n-workAt-job.payDelay;
  if(elapsed<0n||elapsed%job.retryEvery!==0n)return null;
  const attempt=elapsed/job.retryEvery+1n;
  if(attempt<1n||attempt>BigInt(job.maxPayAttempts)||workAt<job.firstAt||(workAt-job.firstAt)%job.workEvery!==0n||workAt>=contract.until)return null;
  const e=workWitness(w,{actor,contract:credit.contract,jobId:job.id,workAt,workEvent:credit.workEvent,region:contract.region});
  if(!e)return null;
  const oid="service:"+credit.contract+":"+credit.workEvent;
  let o;try{o=ledger.obligation(oid)}catch{return null}
  if(!o||o.status!=="outstanding"||o.remaining<=0n||o.origin?.kind!=="service"||o.origin.contract!==credit.contract||o.origin.event!==credit.workEvent||
     o.origin.earnedAt!==workAt||o.creditor!==actor||o.debtor!==contract.debtor||o.unit!==contract.unit||o.amount!==contract.rate||o.issuedAt!==workAt)return null;
  return {obligation:oid,contract:credit.contract,job:job.id,workEvent:credit.workEvent,workAt,witness:credit.witness??null,attempt:Number(attempt),paymentAt:at+1n,amount:o.remaining,unit:contract.unit};
 }
 function offer(t,a){
  const p=t.payload;
  if(!p||p.actor!==a||t.key!==key(a,t.at)||t.at!==w.time)return null;
  const person=w.locate(a);if(!eligible(person))return null;
  const byActor=credits.get(a);if(!byActor||!byActor.size)return null;
  const rows=[];
  for(const contractId of [...byActor.keys()].sort((x,y)=>x-y)){
   const job=jobsByContract.get(contractId),contract=ledger.serviceContract(contractId),bucket=byActor.get(contractId);
   if(!job||contract.worker!==a||person.region!==contract.region)continue;
   for(const credit of bucket.values())if(credit.workAt<=t.at){
    const row=obligationWitness(a,credit,job,t.at);if(row)rows.push(row);
   }
  }
  if(!rows.length)return null;
  const seen=new Set(),obligations=[];
  for(const r of rows){if(seen.has(r.obligation))continue;seen.add(r.obligation);obligations.push(r);}
  obligations.sort((x,y)=>x.contract-y.contract||x.workEvent-y.workEvent);
  const amount=sum(obligations.map(o=>o.amount)),paymentAt=t.at+1n;
  let cont=null;try{cont=continuation?.({actor:a,region:person.region,paymentAt,obligations,amount})??null}catch{cont=null}
  let homeRoute=cont?.homeRoute??null;
  // A malformed optional continuation must not suppress an otherwise valid
  // collection opportunity; the projection is simply omitted.
  if(homeRoute&&!validHomeRoute(homeRoute,person.region))homeRoute=null;
  return {actor:a,owner:owner(a),duration:1n,weight:1,context:{kind:"compensationCollection",region:person.region,
   collection:{version:1,actor:a,region:person.region,paymentAt,amount,obligations,...(homeRoute?{homeRoute}:{}),
    causes:links([...obligations.flatMap(o=>[o.contract,...(o.witness?[o.witness]:[])]),...(homeRoute?.causes??[])])}}};
 }
 competition.registerSource(id,offer,priority);
 function validWitness(actor,witness,before=w.eventCount+1){
  if(witness===null||witness===undefined)return true;
  return Number.isSafeInteger(witness)&&witness>0&&witness<before;
 }
 function prepareCredit(payload){
  const {worker,contract,jobId,workAt,witness=null}=payload??{},job=jobsByContract.get(contract),c=job&&ledger.serviceContract(contract);
  if(!job||job.id!==jobId||!c||c.worker!==worker||c.accrual!=="automatic"||typeof workAt!=="bigint"||workAt<job.firstAt||(workAt-job.firstAt)%job.workEvery!==0n||workAt>=c.until||!validWitness(worker,witness))
   throw Error("Invalid credited work recognition");
  if(witness!==null&&witness!==undefined){
   const e=get(w,witness),person=w.locate(worker);
   if(!e||!own(e,worker)||(e.region??e.to)!==c.region||e.at>workAt||person.template!=="human"||!eligible(person))throw Error("Invalid credited work recognition witness");
  }
  return true;
 }
 function nextBoundary(credit,job,time){
  const base=credit.workAt+job.payDelay-1n;
  if(base>=time)return base;
  const k=(time-base+job.retryEvery-1n)/job.retryEvery,attempt=k+1n;
  return attempt<=BigInt(job.maxPayAttempts)?base+job.retryEvery*k:null;
 }
 function expectedPendingAt(actor,credit,job,time,executedAt){
  const base=credit.workAt+job.payDelay-1n,r=job.retryEvery,max=BigInt(job.maxPayAttempts);
  const lastBoundary=base+r*(max-1n),retirement=lastBoundary+1n;
  if(time>retirement)return null;
  if(time===retirement)return executedAt(actor,time)?null:time;
  if(time<base)return base;
  const delta=time-base;
  if(delta%r===0n){
   const attempt=delta/r+1n;
   if(attempt>max)return null;
   if(!executedAt(actor,time))return time;
   return time+(attempt<max?r:1n);
  }
  const boundary=base+((delta+r-1n)/r)*r;
  return boundary<=lastBoundary?boundary:null;
 }
 function credited(payload){
  const {worker,contract,jobId,event,workAt,witness=null}=payload??{};
  prepareCredit({worker,contract,jobId,workAt,witness});
  sweepExpired(w.time);
  const job=jobsByContract.get(contract),c=ledger.serviceContract(contract);
  if(!workWitness(w,{actor:worker,contract,jobId,workAt,workEvent:event,region:c.region}))throw Error("Invalid credited work recognition");
  if(witness!==null&&witness!==undefined&&!w.events(event-1,1)[0].causes.includes(witness))throw Error("Invalid credited work witness");
  if(!addCredit(worker,{contract,workAt,workEvent:event,witness:witness??null}))return;
  const at=nextBoundary({workAt,contract},job,w.time);
  if(at===null){removeCredit(worker,contract,event);pruneJob(contract,w.time);return;}
  scheduleTask(worker,at);
 }
 function retire(actor,time){
  const byActor=credits.get(actor);if(!byActor)return;
  for(const [contractId,bucket] of [...byActor]){
   const job=jobsByContract.get(contractId);let removed=false;
   for(const [workEvent,c] of [...bucket]){
    let contract=null;try{contract=ledger.serviceContract(contractId)}catch{}
    let o=null;if(job&&contract)try{o=ledger.obligation("service:"+contractId+":"+workEvent)}catch{}
    const lastPaymentAt=job?c.workAt+job.payDelay+job.retryEvery*BigInt(job.maxPayAttempts-1):null;
    // Retain exactly while an outstanding obligation still has a payment
    // attempt at or after time+1. Authoritative obligations themselves live
    // in the ledger and are never discarded with this derived recognition.
    if(!job||!contract||!o||o.status!=="outstanding"||o.remaining<=0n||lastPaymentAt<time+1n){removeCredit(actor,contractId,workEvent);removed=true}
   }
   if(removed)pruneJob(contractId,time);
  }
 }
 function rollForward(actor,time){
  const byActor=credits.get(actor);if(!byActor)return;
  for(const [contractId,bucket] of byActor){
   const job=jobsByContract.get(contractId);if(!job)continue;
   for(const c of bucket.values()){
    const elapsed=time+1n-c.workAt-job.payDelay;
    if(elapsed<0n||elapsed%job.retryEvery!==0n)continue;
    const attempt=elapsed/job.retryEvery+1n;
    if(attempt<1n||attempt>BigInt(job.maxPayAttempts))continue;
    if(attempt<BigInt(job.maxPayAttempts))scheduleTask(actor,time+job.retryEvery);
    else scheduleTask(actor,time+1n); // retirement boundary after final attempt
   }
  }
 }
 function recordOutcome({actor,time,stage,outcome,contract=null,paymentAt=null,obligationRows=null,wait=null,causes=[],statement=null,applied=null}){
  if(typeof actor!=="bigint"||!token(stage)||!token(outcome))throw Error("Invalid compensation collection outcome");
  const person=w.locate(actor);if(person.template!=="human")return null;
  return w.recordAssessment({expectedRevision:w.revision,region:person.region,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],
   activityId:outcomeActivity,reason:"Recorded outcome of a recognized compensation collection opportunity or payment attempt",
   causes:links(causes),evidence:{collectionOutcome:{version:1,at:time,stage,actor,outcome,...(contract!==null?{contract}:{}),...(paymentAt!==null?{paymentAt}:{}),...(wait!==null?{wait}:{}),
    ...(obligationRows?{obligations:structuredClone(obligationRows)}:{}),...(statement?{employerStatement:structuredClone(statement)}:{}),...(applied!==null?{applied}:{})}}});
 }
 // Actor-owned observable outcome. Objective simulation facts (the debtor's
 // balance, remote location/eligibility, ledger refusal issues) are never
 // copied into the worker's history: the worker can only observe its own
 // state/location, local co-presence, whether a payment actually arrived and
 // what a co-present employer says. A statement is recorded as an attributed
 // claim, never as established fact.
 function paymentAttempt(attempt){
  if(!attempt||typeof attempt!=="object")return null;
  const actor=attempt.actor,contractId=attempt.contract,workEvent=attempt.workEvent;if(typeof actor!=="bigint"||!Number.isSafeInteger(contractId)||!Number.isSafeInteger(workEvent))return null;
  sweepExpired(w.time);
  const b=bucket(actor,contractId);if(!b||!b.has(workEvent))return null;
  const wait=scheduler.getExplicit(id,finishKey(actor)),waitStart=wait?.payload?.start??null,active=wait!==null;
  const workerAt=attempt.workerAtLocation===true,debtorAt=attempt.debtorAtLocation===true,received=typeof attempt.applied==="bigint"&&attempt.applied>0n;
  let outcome,statement=null;
  if(received)outcome=attempt.outcome==="partial-settlement"?"partial-settlement":"settled";
  else if(attempt.workerEligible===false)outcome="worker-ineligible";
  else if(!workerAt)outcome=active?"external-displacement":"absent-from-payment-location";
  else if(!debtorAt)outcome="counterparty-absent";
  else if(attempt.debtorEligible===false)outcome="counterparty-ineligible";
  else{
   outcome="payment-not-received";
   if(typeof attempt.declaredReason==="string"&&attempt.declaredReason&&typeof attempt.debtor==="bigint")statement={by:attempt.debtor,reason:attempt.declaredReason,asserted:true};
  }
  // The repayment event is an interaction the worker took part in, so it may
  // appear as a causal link (provenance). Its identifier is not copied into the
  // record's evidence, and the ledger's remaining balance is not read for it.
  const ledgerEvent=received?attempt.ledgerEvent??null:null;
  return recordOutcome({actor,time:attempt.at,stage:"attempt",outcome,contract:contractId,paymentAt:attempt.at,
   obligationRows:[{obligation:attempt.obligation,contract:contractId,workEvent,attempt:attempt.attempt}],wait:waitStart,
   causes:[workEvent,ledgerEvent,waitStart],statement,applied:received?attempt.applied:null});
 }
 scheduler.register({id,saveState:()=>({
  version:1,id,priority,duration:config.duration,successBps:config.successBps,paymentPriority,finishPriority,payrollRule,scope:config.scope,
  credits:[...credits].flatMap(([actor,byActor])=>[...byActor].flatMap(([contract,bucket])=>[...bucket.values()].map(c=>({actor,contract:c.contract,workAt:c.workAt,workEvent:c.workEvent,witness:c.witness??null}))))
   .sort((a,b)=>a.actor<b.actor?-1:a.actor>b.actor?1:(a.contract-b.contract)||(a.workEvent-b.workEvent))
 }),
 loadState:s=>{
  if(!s||typeof s!=="object"||s.version!==1||s.id!==id||s.priority!==priority||s.duration!==config.duration||s.successBps!==config.successBps||s.paymentPriority!==paymentPriority||s.finishPriority!==finishPriority||s.payrollRule!==payrollRule||s.scope!==config.scope||!Array.isArray(s.credits))throw Error("Incompatible compensation collection profile");
  credits.clear();creditCount.clear();
  for(const c of s.credits){
   if(typeof c?.actor!=="bigint"||!Number.isSafeInteger(c.contract)||typeof c.workAt!=="bigint"||!Number.isSafeInteger(c.workEvent)||c.workEvent<1||c.workEvent>w.eventCount)throw Error("Invalid compensation recognition checkpoint");
   const job=jobsByContract.get(c.contract),contract=ledger.serviceContract(c.contract);
   if(!job||contract.worker!==c.actor||contract.accrual!=="automatic"||c.workAt<job.firstAt||(c.workAt-job.firstAt)%job.workEvery!==0n||c.workAt>=contract.until||!workWitness(w,{actor:c.actor,contract:c.contract,jobId:job.id,workAt:c.workAt,workEvent:c.workEvent,region:contract.region}))throw Error("Invalid compensation recognition witness");
   if(c.witness!==null&&c.witness!==undefined&&(!Number.isSafeInteger(c.witness)||c.witness<=0||c.witness>=c.workEvent||!w.events(c.workEvent-1,1)[0].causes.includes(c.witness)))throw Error("Invalid compensation recognition checkpoint witness");
   if(!addCredit(c.actor,{contract:c.contract,workAt:c.workAt,workEvent:c.workEvent,witness:c.witness??null}))throw Error("Duplicate compensation recognition");
  }
 },
 loaded:()=>{
  const expected=new Set();
  const executedAt=(actor,at)=>scheduler.hasExecuted(id,key(actor,at),at,priority);
  for(const [actor,byActor] of credits)for(const [contractId,b] of byActor){
   const job=jobsByContract.get(contractId);if(!job)throw Error("Invalid compensation recognition checkpoint tasks");
   for(const c of b.values()){
    const at=expectedPendingAt(actor,c,job,w.time,executedAt);
    if(at===null||!scheduler.hasExplicit(id,key(actor,at)))throw Error("Invalid compensation recognition checkpoint tasks");
    // The recognized work must correspond to a real earned obligation in the ledger.
    let o=null;try{o=ledger.obligation("service:"+contractId+":"+c.workEvent)}catch{}
    if(!o||o.creditor!==actor||o.origin?.kind!=="service"||o.origin.contract!==contractId||o.origin.event!==c.workEvent)throw Error("Invalid compensation recognition witness");
    expected.add(key(actor,at));
   }
  }
  for(const t of scheduler.pendingExplicit(id))if(t.key.startsWith("collect:")&&(typeof t.payload?.actor!=="bigint"||t.key!==key(t.payload.actor,t.at)||!expected.has(t.key)))throw Error("Invalid compensation recognition checkpoint tasks");
  // Completeness is established from authoritative economic evidence, not from
  // any saved or scheduled component: the ledger's open service obligations
  // for each registered job (cost proportional to the open obligations of
  // registered contracts, never to journal history). Every provider-authored
  // obligation that still has a payment attempt ahead requires its credit.
  // Outstanding obligations without a future attempt (exhausted, or earned by
  // other accrual) legitimately have no credit and are not an error. A payment
  // boundary exactly at the restoration tick is resolved from scheduler
  // execution progress of the payroll activation, never assumed.
  const execution=({job,workEvent,at})=>scheduler.hasExecuted(payrollRule,"pay:"+job.id+":"+workEvent,at,paymentPriority);
  for(const job of jobsByContract.values())for(const r of reconstructPayroll({ledger,world:w,job,time:w.time,execution}))
   if(r.creditRequired&&!bucket(r.worker,r.contract)?.has(r.workEvent))throw Error("Incomplete compensation recognition checkpoint");
  sweepExpired(w.time);
 },execute({time,activation,schedule}){
  const p=activation.payload;
  if(activation.key===finishKey(p?.actor)){
   try{
    const e=get(w,p.start),d=e?.evidence?.collection,choice=get(w,p.decision,p.start),record=choice?.evidence?.cognitiveChoice,selected=record?.offers.find(o=>o.id===record.decision.selected),r=selected?.input?.context?.collection;
    if(!own(e,p.actor)||!e.assessment||e.activityId!==activityStart||d?.version!==1||d.decision!==p.decision||d.due!==time||e.at+1n!==time||
       !r||r.actor!==p.actor||r.region!==e.region||r.paymentAt!==d.paymentAt||!same(r.obligations,d.obligations)||!same(e.causes,links([...d.causes,d.decision]))||
       activation.priority!==finishPriority||commitments.owner(p.actor)!==owner(p.actor))throw Error("Invalid pending compensation collection wait");
    competition.verifyIntent(p.actor,owner(p.actor),e.at,p.decision);
    const person=w.locate(p.actor);
    if(eligible(person)&&person.region===e.region&&continuous(w,p.actor,e.id))w.recordAssessment({expectedRevision:w.revision,region:e.region,template:"human",state:person.state,ranges:[{start:p.actor,end:p.actor+1n}],
      activityId:activityFinish,reason:"Voluntary payment-location presence interval completed",causes:[e.id],evidence:{collection:{version:1,start:e.id,outcome:"presence-completed"}}});
   }finally{if(p&&typeof p.actor==="bigint")commitments.release(p.actor,owner(p.actor))}
   return;
  }
  if(!p||typeof p.actor!=="bigint"||activation.key!==key(p.actor,time)||activation.priority!==priority||time!==activation.at)throw Error("Invalid compensation collection activation");
  sweepExpired(time);
  const x=offer(activation,p.actor);
  if(!x){retire(p.actor,time);rollForward(p.actor,time);return;}
  if(commitments.owner(p.actor)!==null){
   retire(p.actor,time);rollForward(p.actor,time);
   recordOutcome({actor:p.actor,time,stage:"opportunity",outcome:"incompatible-commitment",paymentAt:x.context.collection.paymentAt,
    obligationRows:x.context.collection.obligations.map(o=>({obligation:o.obligation,contract:o.contract,workEvent:o.workEvent})),causes:x.context.collection.causes});
   return;
  }
  if(scheduler.hasExplicit(id,finishKey(p.actor)))throw Error("Duplicate pending compensation collection finish");
  if(!competition.authorize(activation,p.actor,owner(p.actor))){retire(p.actor,time);rollForward(p.actor,time);return;}
  const decision=competition.witness(p.actor,owner(p.actor));
  if(!decision||!commitments.acquire(p.actor,owner(p.actor),1n))throw Error("Invalid compensation collection admission");
  try{
   retire(p.actor,time);rollForward(p.actor,time);
   const person=w.locate(p.actor),d={version:1,...x.context.collection,actor:p.actor,decision,due:time+1n};
   const e=w.recordAssessment({expectedRevision:w.revision,region:x.context.region,template:"human",state:person.state,ranges:[{start:p.actor,end:p.actor+1n}],
    activityId:activityStart,reason:"Resident chooses to remain at a payment location for recognized earned compensation",
    causes:links([...x.context.collection.causes,decision]),evidence:{collection:d}});
   schedule(id,{key:finishKey(p.actor),at:time+1n,priority:finishPriority,payload:{actor:p.actor,start:e.id,decision}});
  }catch(e){commitments.release(p.actor,owner(p.actor));throw e;}
 }});
 for(const job of jobs)addJob(job,{live:seed});
 return {rule:id,prepare:prepareCredit,credited,paymentAttempt,register(job,{live=true}={}){addJob(job,{live});},
  // Read-only retained-state sizes for lifecycle diagnostics.
  stats(){let n=0;for(const byActor of credits.values())for(const b of byActor.values())n+=b.size;return {jobs:jobsByContract.size,credits:n,expiryQueue:expiry.length}}};
}
function verifyCollectionGraph(world,{d,offer,collection,ledger,jobForContract,home,leg,expectedObligations=null}){
 const actor=d.actor,c=offer.input?.context,x=c?.collection,g=d.input?.graph,id=g?.roots?.[offer.id],decision={id:d.openingEventCount+1,causes:links(d.offers.flatMap(o=>o.causes)),evidence:{cognitiveChoice:d}};
 const fail=()=>{throw Error("Invalid ranked compensation collection")};
 if(!collection||collection.version!==1||!x||!c||c.kind!=="compensationCollection"||!g||!id||typeof jobForContract!=="function"||!same(collection,x))fail();
 if(collection.actor!==actor||x.region!==collection.region||offer.input.duration!==1n||collection.paymentAt!==d.at+offer.input.duration||
    !Array.isArray(collection.obligations)||!collection.obligations.length||
    typeof collection.amount!=="bigint"||collection.amount<=0n)fail();
 const choiceEvent=get(world,decision.id);
 if(!choiceEvent||!own(choiceEvent,actor)||choiceEvent.assessment!==true||choiceEvent.region!==collection.region||choiceEvent.activityId!=="shared.cognitive-choice.v1"||
    choiceEvent.evidence?.cognitiveChoice?.actor!==actor||choiceEvent.evidence.cognitiveChoice.at!==d.at||choiceEvent.evidence.cognitiveChoice.openingEventCount!==d.openingEventCount||
    choiceEvent.evidence.cognitiveChoice.decision?.selected!==d.decision?.selected)fail();
 // One repayment scan for the whole decision, starting at the earliest
 // recognized work event instead of rescanning global history per obligation.
 let earliest=null;for(const o of collection.obligations)if(Number.isSafeInteger(o?.workEvent)&&(earliest===null||o.workEvent<earliest))earliest=o.workEvent;
 const settled=new Map();
 if(earliest!==null){
  for(const q of world.entityHistory(actor,earliest,{before:decision.id,mechanisms:["economy.repayment.v1"]})){
   const rid=q.evidence?.request?.id;
   if(q.evidence?.outcome==="settled"&&typeof rid==="string"&&q.evidence?.change?.applied>0n)settled.set(rid,(settled.get(rid)??0n)+q.evidence.change.applied);
  }
 }
 let total=0n,previous=null;const offered=new Set();
 for(const o of collection.obligations){
  if(!o||!token(o.obligation)||!Number.isSafeInteger(o.contract)||!token(o.job)||!Number.isSafeInteger(o.workEvent)||typeof o.workAt!=="bigint"||
     !Number.isSafeInteger(o.attempt)||typeof o.paymentAt!=="bigint"||typeof o.amount!=="bigint"||o.amount<=0n||!token(o.unit)||
     o.witness!==null&&o.witness!==undefined&&(!Number.isSafeInteger(o.witness)||o.witness<=0||o.witness>=o.workEvent))fail();
  if(previous&&(o.contract<previous.contract||o.contract===previous.contract&&o.workEvent<=previous.workEvent))fail();
  previous=o;offered.add(o.obligation);
  const contract=ledger.serviceContract(o.contract),job=jobForContract(o.contract);
  if(!contract||!job||job.contract!==o.contract||job.id!==o.job||contract.worker!==actor||contract.region!==x.region||contract.unit!==o.unit||
     o.workAt<job.firstAt||(o.workAt-job.firstAt)%job.workEvery!==0n||o.workAt>=contract.until||
     o.attempt<1||o.attempt>job.maxPayAttempts||o.paymentAt!==o.workAt+job.payDelay+job.retryEvery*BigInt(o.attempt-1)||o.paymentAt!==collection.paymentAt||o.paymentAt<=d.at)fail();
  const expectedOid="service:"+o.contract+":"+o.workEvent;
  if(o.obligation!==expectedOid)fail();
  let obligation;try{obligation=ledger.obligation(o.obligation)}catch{fail()}
  const settledBefore=settled.get(o.obligation)??0n;
  if(!obligation||obligation.origin?.kind!=="service"||obligation.origin.contract!==o.contract||
     obligation.origin.event!==o.workEvent||obligation.origin.earnedAt!==o.workAt||obligation.creditor!==actor||obligation.debtor!==contract.debtor||
     obligation.unit!==o.unit||obligation.amount!==contract.rate||obligation.issuedAt!==o.workAt||o.amount!==contract.rate-settledBefore||o.amount<=0n)fail();
  const e=workWitness(world,{actor,contract:o.contract,jobId:o.job,workAt:o.workAt,workEvent:o.workEvent,region:x.region,before:decision.id});
  if(!e||o.witness!==null&&o.witness!==undefined&&!e.causes.includes(o.witness))fail();
  total+=o.amount;
 }
 if(expectedObligations!==null){
  if(!Array.isArray(expectedObligations)||expectedObligations.length!==offered.size||expectedObligations.some(id=>!offered.has(id)))fail();
 }
 const h=collection.homeRoute;
 const causes=links([...collection.obligations.flatMap(o=>[o.contract,...(o.witness?[o.witness]:[])]),...(h?.causes??[])]);
 if(total!==collection.amount||!same(collection.causes,causes)||!collection.causes.every(n=>offer.causes.includes(n)&&n<decision.id))fail();
 if(h){
  if(!validHomeRoute(h,collection.region)||!token(home)||h.region!==home)fail();
  validateStorageContinuationRoute(world,{route:h,actor,region:collection.region,home,leg,choice:decision,offer,kind:"home"});
  if(collection.paymentAt+h.travelTicks-d.at>48n||g.initial.atHome!==0n)fail();
 }
 const expectedActions=collectionActions(id,offer.input.duration,collection);
 for(const a of expectedActions){const actual=g.actions.find(q=>q.id===a.id);if(!same(actual,a))fail();}
 const ids=new Set(expectedActions.map(a=>a.id));
 if(g.actions.some(a=>!ids.has(a.id)&&a.requires.some(k=>ids.has(k))))fail();
 return true;
}
export {installCompensationCollection,collectionActions,verifyCollectionGraph,workWitness,paymentSuccessBps,activityStart as collectionWaitStart,activityFinish as collectionWaitFinish,outcomeActivity as collectionOutcome};
