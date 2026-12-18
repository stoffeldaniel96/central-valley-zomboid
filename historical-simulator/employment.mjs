// Bounded recurring productive work and separately attempted wage settlement.
// Contracts, production and tender remain owned by the existing domain ledgers.
import {serviceOccurrenceActive} from "./service-contracts.mjs";
import {clauseTerms} from "./service-clauses.mjs";
import {reconstructPayroll} from "./payroll-reconstruction.mjs";
const eligible=new Set(["susceptible","resistant","incubating"]);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const positive=x=>typeof x==="bigint"&&x>0n;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid employment activation contract")};
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
function normalizeEmployment(raw){
 plain(raw,["id","contract","firstAt","workEvery","group","inputs","outputs","requires","payDelay","retryEvery","maxPayAttempts","commute","competitive","localWork"]);
 if(!token(raw.id)||!Number.isSafeInteger(raw.contract)||raw.contract<1||typeof raw.firstAt!=="bigint"||raw.firstAt<0n||!positive(raw.workEvery)||!positive(raw.payDelay)||!positive(raw.retryEvery)||!Number.isSafeInteger(raw.maxPayAttempts)||raw.maxPayAttempts<1||raw.maxPayAttempts>64||raw.group!==undefined&&!token(raw.group))throw Error("Invalid employment schedule");
 const lines=(xs)=>{
  if(!Array.isArray(xs)||!xs.length||xs.length>32)throw Error("Employment production requires finite inputs and outputs");
  const seen=new Set();return xs.map(x=>{plain(x,["region","id","unit","amount"]);const k=JSON.stringify([x.region,x.id]);if(!token(x.region)||!token(x.id)||!token(x.unit)||!positive(x.amount)||seen.has(k))throw Error("Invalid employment stock binding");seen.add(k);return {...x}});
 };
 if(!Array.isArray(raw.requires)||raw.requires.length>32)throw Error("Invalid employment requirements");
 const requires=raw.requires.map(q=>{plain(q,["region","id","value"]);if(!token(q.region)||!token(q.id)||typeof q.value!=="boolean")throw Error("Invalid employment condition");return {...q}});
 const inputs=lines(raw.inputs),outputs=lines(raw.outputs);
 if(outputs.some(o=>inputs.some(i=>i.region===o.region&&i.id===o.id)))throw Error("Employment requires distinct input and output stocks");
 if(raw.competitive!==undefined&&typeof raw.competitive!=="boolean"||raw.competitive&&!raw.commute)throw Error("Invalid competitive employment");
 if(raw.localWork!==undefined&&(typeof raw.localWork!=="boolean"||raw.localWork&&(!raw.competitive||!raw.commute)))throw Error("Invalid local employment policy");
 let commute;
 if(raw.commute!==undefined){
  const c=raw.commute;plain(c,["route","edgeTicks","shiftTicks"]);
  if(!positive(c.edgeTicks)||!positive(c.shiftTicks)||!Array.isArray(c.route)||c.route.length<2||c.route.length>32)throw Error("Invalid employment commute");
  const regions=new Set(),route=c.route.map((s,i)=>{
   plain(s,["region","requires"]);if(!token(s.region)||regions.has(s.region)||!Array.isArray(s.requires)||s.requires.length>32||i===0&&s.requires.length)throw Error("Invalid commute stop");
   regions.add(s.region);const requires=s.requires.map(q=>{plain(q,["region","id","value"]);if(!token(q.region)||!token(q.id)||typeof q.value!=="boolean")throw Error("Invalid commute condition");return {...q}});return {region:s.region,requires};
  });
  commute={route,edgeTicks:c.edgeTicks,shiftTicks:c.shiftTicks};
 }
 return structuredClone({...raw,inputs,outputs,requires,...(commute?{commute}:{})});
}
function installEmployment(scheduler,{ledger,jobs,payment,onReturn=null,onInterrupted=null,onCredited=null,beforeCredited=null,onPaymentAttempt=null,commitments=null,competition=null,immediateInterruptions=false,strandedReturns=false,dynamicJobs=false,earningsForecast=null},{rule="employment",workPriority=5,payPriority=6,seed=true}={}) {
 if(earningsForecast!==null&&typeof earningsForecast!=="function")throw Error("Invalid prospective earnings adapter");
 if(onCredited!==null&&typeof onCredited!=="function")throw Error("Invalid employment credit observer");
 if(beforeCredited!==null&&typeof beforeCredited!=="function")throw Error("Invalid employment credit preflight");
 if(onPaymentAttempt!==null&&typeof onPaymentAttempt!=="function")throw Error("Invalid employment payment attempt observer");
 if(competition&&!commitments)throw Error("Activity competition requires commitments");
 if(onInterrupted!==null&&typeof onInterrupted!=="function")throw Error("Invalid employment interruption observer");
 if(typeof strandedReturns!=="boolean"||strandedReturns&&(!competition||!commitments))throw Error("Invalid stranded return policy");
 if(typeof immediateInterruptions!=="boolean"||immediateInterruptions&&!commitments)throw Error("Invalid immediate employment interruption policy");
 if(!token(rule)||!Array.isArray(jobs)||!jobs.length||jobs.length>4096||typeof payment!=="function"||!Number.isSafeInteger(workPriority)||!Number.isSafeInteger(payPriority)||typeof seed!=="boolean")throw Error("Invalid bounded employment provider");
 const world=scheduler.world,specs=new Map(),workers=new Map(),contracts=new Set(),policies=ledger.configuration.settlement?.deferred?.services??[];
 const scheduledEffort=new Set((ledger.configuration.effort??[]).filter(p=>p.scheduled).map(p=>p.actor));
 function bind(raw,live){
  const c=normalizeEmployment(raw),contract=ledger.serviceContract(c.contract),policy=policies.find(p=>p.id===contract.policy),terms=policy?.clauses?clauseTerms(policy.clauses):policy;
  if(!terms||contract.accrual!=="automatic"||terms.kind!=="resource-flow"||c.firstAt<contract.openedAt||c.firstAt>=contract.until||live&&c.firstAt<world.time||specs.has(c.id)||contracts.has(c.contract))throw Error("Employment requires a unique active automatic production contract");
  const prior=workers.get(contract.worker)??[];
  if(prior.length>=64||prior.length&&(!c.competitive||prior.some(x=>!x.competitive)))throw Error("Multiple employment bindings require exclusively competitive contracts");
  for(const x of [...c.inputs,...c.outputs])if(x.region!==contract.region||world.resource(x.region,x.id)?.unit!==x.unit)throw Error("Employment requires bound workplace stocks");
  for(const q of c.requires)if(!world.condition(q.region,q.id))throw Error("Unknown employment condition");
  if(c.group!==undefined)world.groupMembers(c.group);
  const s={c,worker:contract.worker,region:contract.region,mechanism:terms.mechanism,until:contract.until,owner:rule+":"+c.id};
  if(c.localWork&&!scheduledEffort.has(s.worker))throw Error("Local employment requires scheduled effort");
  if(c.commute){
   const q=c.commute,travel=BigInt(q.route.length-1)*q.edgeTicks,first=c.firstAt-travel-q.shiftTicks,duration=2n*travel+q.shiftTicks+c.payDelay+1n;
   if(!commitments||q.route.at(-1).region!==contract.region||first<contract.openedAt||live&&first<world.time||duration>c.workEvery)throw Error("Invalid commute work window");
   for(const stop of q.route){world.summary(stop.region);for(const req of stop.requires)if(!world.condition(req.region,req.id))throw Error("Unknown commute condition")}
   s.firstDeparture=first;s.duration=duration;s.travel=travel;
   // Last work occurrence can complete before expiry; return can finish later.
   const last=c.firstAt+((contract.until-1n-c.firstAt)/c.workEvery)*c.workEvery;
   if(c.competitive){if(!competition)throw Error("Competitive employment requires activity competition");}
   else commitments.protect({actor:s.worker,owner:s.owner,first,every:c.workEvery,duration,until:last-travel-q.shiftTicks+duration});
  }
  workers.set(contract.worker,[...prior,c]);contracts.add(c.contract);specs.set(c.id,s);return s;
 }
 for(const raw of jobs)bind(raw,seed);
 const localStartActivity="employment.local-shift-start.v1";
 // Detailed scheduled shifts require an actual continuous workplace interval.
 // The arrival is an existing authoritative movement, not a new work timer.
 function shiftArrival(s,p,time){
  const q=s.c.commute;
  if(p.localStart!==undefined){
   const n=p.localStart,e=Number.isSafeInteger(n)&&n>0&&n<=world.eventCount?world.events(n-1,1)[0]:null,d=e?.evidence;
   if(!s.c.localWork||p.commuteEvent!==undefined||e?.activityId!==localStartActivity||!e.assessment||e.template!=="human"||e.count!==1n||
      e.ranges.length!==1||e.ranges[0].start!==s.worker||e.ranges[0].end!==s.worker+1n||e.region!==s.region||e.at!==time-q.shiftTicks||
      d?.version!==1||d.employment!==s.c.id||d.contract!==s.c.contract||d.workAt!==time||!Number.isSafeInteger(d.decision)||d.decision>=n||
      !e.causes.includes(s.c.contract)||!e.causes.includes(d.decision)||!same(d.checks,s.c.requires.map(r=>({...r,actual:world.conditionBefore(r.region,r.id,n)})))||
      d.checks.some(r=>r.actual?.value!==r.value))throw Error("Invalid local shift start witness");
   competition.verifyIntent(s.worker,s.owner,e.at,d.decision);
   const choice=world.events(d.decision-1,1)[0],offer=choice.evidence?.cognitiveChoice?.offers.find(o=>o.id===s.owner);
   if(choice.region!==e.region||offer?.input?.context?.localWork!==true||offer.input.context.workAt!==time||offer.input.context.contract!==s.c.contract||
      offer.input.context.travelTicks!==0n||offer.input.duration!==q.shiftTicks)throw Error("Invalid selected local shift");
   return e;
  }
  const n=p.commuteEvent;
  if(!Number.isSafeInteger(n)||n<1||n>world.eventCount)throw Error("Missing shift arrival witness");
  const e=world.events(n-1,1)[0],d=e?.evidence;
  if(e?.id!==n||e.kind!=="transfer"||e.movementId!=="employment.commute.v1"||e.template!=="human"||e.count!==1n||
     e.ranges.length!==1||e.ranges[0].start!==s.worker||e.ranges[0].end!==s.worker+1n||e.from!==q.route.at(-2).region||e.to!==s.region||
     e.at!==time-q.shiftTicks||d?.employment!==s.c.id||d.contract!==s.c.contract||d.phase!=="out"||d.workAt!==time)throw Error("Invalid shift arrival witness");
  return e;
 }
 function shiftInterruptions(s,arrival){
  const moved=world.entityHistory(s.worker,arrival.id,{kinds:["transfer","transition"]}).find(e=>e.kind==="transfer"||e.kind==="transition"&&!eligible.has(e.to));
  // A binary requirement that changed after arrival was unsatisfied at
  // some point, even if it is restored at the completion boundary.
  const changed=s.c.requires.flatMap(q=>{
   const before=world.conditionBefore(q.region,q.id,arrival.id+1),now=world.condition(q.region,q.id);
   return [before.value!==q.value?before.lastEvent:null,now.lastEvent!==null&&now.lastEvent>arrival.id?now.lastEvent:null];
  });
  return links([moved?.id,...changed]);
 }
 function recordInterruptedShift(s,arrival,interruptions,workBoundary,person){
  return world.recordAssessment({expectedRevision:world.revision,region:person.region,template:person.template,state:person.state,ranges:[{start:s.worker,end:s.worker+1n}],
   activityId:"employment.shift-interrupted.v1",reason:"Contracted shift interrupted before completion",causes:links([s.c.contract,arrival.id,...interruptions]),
   evidence:{version:1,employment:s.c.id,contract:s.c.contract,workBoundary,arrival:arrival.id,interruptions}});
 }
 const workKey=id=>"work:"+id,payKey=(id,event)=>"pay:"+id+":"+event;
 const blockedActivity="employment.return-blocked.v1",recoveryEvery=4n;
 const workTask=(s,at)=>({key:workKey(s.c.id),at,priority:workPriority,payload:{kind:"work",config:s.c}});
 const localTask=(s,workAt)=>({key:"local:"+s.c.id,at:workAt-s.c.commute.shiftTicks,priority:workPriority,payload:{kind:"local-start",config:s.c,workAt}});
 function localOffer(s,p,at,prospective){
  const c=s.c,q=c.commute,person=world.locate(s.worker);
  if(!c.localWork||p.kind!=="local-start"||!same(p.config,c)||typeof p.workAt!=="bigint"||p.workAt<c.firstAt||
     (p.workAt-c.firstAt)%c.workEvery!==0n||p.workAt>=s.until||at!==p.workAt-q.shiftTicks||
     person.template!=="human"||!eligible.has(person.state)||person.region!==s.region||
     !prospective&&!c.requires.every(r=>world.condition(r.region,r.id)?.value===r.value)||
     c.group!==undefined&&!world.groupMembershipBefore(c.group,s.worker).member)return null;
  const contract=ledger.serviceContract(c.contract);
  if(!serviceOccurrenceActive(contract,p.workAt))return null;
  const earningsUse=earningsForecast?.({actor:s.worker,workplace:s.region,contract:c.contract,workAt:p.workAt,rate:contract.rate,payDelay:c.payDelay});
  return {actor:s.worker,owner:s.owner,duration:q.shiftTicks,weight:1,context:{kind:"employment",localWork:true,contract:c.contract,workplace:s.region,workAt:p.workAt,rate:contract.rate,unit:contract.unit,shiftTicks:q.shiftTicks,travelTicks:0n,...(earningsUse?{earningsUse}:{})}};
 }
 const commuteTask=(s,at,phase,workAt,last=null)=>({key:"commute:"+s.c.id,at,priority:phase==="return"?payPriority+1:workPriority,payload:{kind:"commute",config:s.c,phase,workAt,last}});
 const edgeTask=(s,at,phase,workAt,last)=>({...commuteTask(s,at,phase,workAt,last),key:"edge:"+s.c.id});
 const recoveryTask=(s,at,blocked)=>({key:"recover:"+s.c.id,at,priority:payPriority+1,payload:{kind:"recover",config:s.c,blocked}});
 const recoverable=s=>strandedReturns&&scheduledEffort.has(s.worker)&&s.c.competitive&&s.c.commute?.route.length===2;
 function obstruction(s,checks,previous){
  const p=world.locate(s.worker),q=s.c.commute;
  if(p.region!==s.region||!checks.some(x=>x.actual?.value!==x.value))throw Error("Invalid blocked local return");
  return world.recordAssessment({expectedRevision:world.revision,region:p.region,template:p.template,state:p.state,ranges:[{start:s.worker,end:s.worker+1n}],activityId:blockedActivity,reason:"Resident encounters obstructed return approach",causes:links([s.c.contract,previous,...checks.map(x=>x.actual?.lastEvent)]),evidence:{version:1,employment:s.c.id,contract:s.c.contract,actor:s.worker,from:s.region,to:q.route[0].region,checks,previous}});
 }
 function recoveryWitness(s,n){
  const e=Number.isSafeInteger(n)&&n>0&&n<=world.eventCount?world.events(n-1,1)[0]:null,d=e?.evidence;
  if(!recoverable(s)||e?.activityId!==blockedActivity||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges[0].start!==s.worker||e.region!==s.region||d?.version!==1||d.employment!==s.c.id||d.contract!==s.c.contract||d.actor!==s.worker||d.from!==s.region||d.to!==s.c.commute.route[0].region||!e.causes.includes(s.c.contract)||!same(d.checks.map(({actual,...r})=>r),s.c.commute.route[1].requires)||!d.checks.some(r=>r.actual?.value!==r.value)||d.checks.some(r=>!same(r.actual,world.conditionBefore(r.region,r.id,n))||r.actual.lastEvent!==null&&!e.causes.includes(r.actual.lastEvent)))throw Error("Invalid stranded return witness");
  return e;
 }
 const payTask=(s,event,at,attempt)=>({key:payKey(s.c.id,event),at,priority:payPriority,payload:{kind:"pay",config:s.c,event,attempt}});
 if(competition)competition.registerSource(rule,(task,actor,prospective)=>{
  const p=task.payload,s=specs.get(p?.config?.id);
  if(s&&s.worker===actor&&p.kind==="recover"&&recoverable(s)){
   const e=recoveryWitness(s,p.blocked),person=world.locate(actor);
   if(task.key!=="recover:"+s.c.id||!same(p.config,s.c)||task.at<e.at+recoveryEvery||(task.at-e.at)%recoveryEvery!==0n)throw Error("Invalid recovery opportunity");
   if(person.template!=="human"||!eligible.has(person.state)||person.region!==s.region)return null;
   return {actor,owner:s.owner+":recover",duration:s.c.commute.edgeTicks,weight:1,context:{kind:"return",home:s.c.commute.route[0].region,blocked:e.id,travelTicks:s.c.commute.edgeTicks}};
  }
  if(s&&s.worker===actor&&p.kind==="local-start"&&task.key==="local:"+s.c.id)return localOffer(s,p,task.at,prospective);
  if(!s||s.worker!==actor||!s.c.competitive||p.kind!=="commute"||p.phase!=="depart"||!same(p.config,s.c))return null;
  const c=s.c,person=world.locate(actor),q=c.commute;
  if(!serviceOccurrenceActive(ledger.serviceContract(c.contract),p.workAt))return null;
  if(person.template!=="human"||!eligible.has(person.state)||person.region!==q.route[0].region||world.time!==p.workAt-s.travel-q.shiftTicks||!prospective&&(!c.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)||!q.route[1].requires.every(q=>world.condition(q.region,q.id)?.value===q.value))||c.group!==undefined&&!world.groupMembershipBefore(c.group,actor).member)return null;
  return {actor,owner:s.owner,duration:s.duration,weight:1,context:{kind:"employment",contract:c.contract,workplace:s.region,workAt:p.workAt,rate:ledger.serviceContract(c.contract).rate,unit:ledger.serviceContract(c.contract).unit,shiftTicks:q.shiftTicks,travelTicks:s.travel*2n}};
 },workPriority);
 // Restoration validation of payroll state against authoritative evidence.
 // Forward: every provider-authored obligation the ledger still shows as
 // outstanding and that has a payment attempt ahead must hold exactly the
 // pending attempt its schedule implies (no assumption that every outstanding
 // obligation has one: exhausted and other-accrual obligations legitimately do
 // not). Reverse: every pending payroll task must bind to a real obligation
 // with an exact attempt boundary, and an outstanding obligation's task must
 // have been validated above. Cost: registered jobs + their open obligations +
 // pending payroll tasks; no journal or cleared-obligation scan.
 function validatePayroll(){
  const time=world.time,valid=new Set();
  const execution=({job,workEvent,at})=>scheduler.hasExecuted(rule,payKey(job.id,workEvent),at,payPriority);
  for(const s of specs.values())for(const r of reconstructPayroll({ledger,world,job:s.c,time,execution})){
   if(r.authorship!=="provider")continue;
   const key=payKey(s.c.id,r.workEvent),t=scheduler.getExplicit(rule,key);
   if(t===null){if(r.required)throw Error("Incomplete payroll checkpoint");continue}
   const p=t.payload;
   if(t.priority!==payPriority||p?.kind!=="pay"||p.event!==r.workEvent||!same(p.config,s.c)||!r.pending.some(x=>x.attempt===p.attempt&&x.at===t.at)||scheduler.hasExecutionPassed(rule,t.key,t.at,t.priority))throw Error("Invalid payroll checkpoint");
   valid.add(key);
  }
  for(const t of scheduler.pendingExplicit(rule)){
   const p=t.payload;if(p?.kind!=="pay")continue;
   const s=specs.get(p.config?.id);
   if(!s||!same(p.config,s.c)||!Number.isSafeInteger(p.event)||!Number.isSafeInteger(p.attempt)||p.attempt<1||p.attempt>s.c.maxPayAttempts||t.key!==payKey(s.c.id,p.event)||t.priority!==payPriority||scheduler.hasExecutionPassed(rule,t.key,t.at,t.priority))throw Error("Invalid payroll checkpoint");
   let o;try{o=ledger.obligation("service:"+s.c.contract+":"+p.event)}catch{throw Error("Invalid payroll checkpoint")}
   if(o.origin?.kind!=="service"||o.origin.contract!==s.c.contract||o.origin.event!==p.event||o.creditor!==s.worker||t.at!==o.issuedAt+s.c.payDelay+BigInt(p.attempt-1)*s.c.retryEvery)throw Error("Invalid payroll checkpoint");
   if(o.status==="outstanding"&&!valid.has(t.key))throw Error("Invalid payroll checkpoint");
  }
 }
 scheduler.register({id:rule,loaded:validatePayroll,execute:({world,time,activation,schedule})=>{
  const p=activation.payload,s=specs.get(p?.config?.id);
  if(!s||!same(p.config,s.c))throw Error("Invalid employment activation binding");
  const c=s.c,contract=ledger.serviceContract(c.contract);
  if(p.kind==="recover"){
   const e=recoveryWitness(s,p.blocked),q=c.commute,person=world.locate(s.worker),owner=s.owner+":recover";
   if(activation.key!=="recover:"+c.id||time<e.at+recoveryEvery||(time-e.at)%recoveryEvery!==0n)throw Error("Invalid stranded return activation");
   if(person.template!=="human"||!eligible.has(person.state)||person.region!==s.region)return;
   // Do not keep the old commitment while waiting. Each opportunity is
   // independently ranked against the current actor-owned alternatives.
   const retry=(n=e.id)=>schedule(rule,recoveryTask(s,time+recoveryEvery,n));
   if(!competition.authorize(activation,s.worker,owner)||ledger.canFundActivity?.(s.worker,1n,0n)===false){retry();return}
   const checks=q.route[1].requires.map(r=>({...r,actual:world.condition(r.region,r.id)}));
   if(checks.some(r=>r.actual?.value!==r.value)){retry(obstruction(s,checks,e.id).id);return}
   const witness=competition.witness(s.worker,owner);
   if(!witness||!commitments.acquire(s.worker,owner,q.edgeTicks))throw Error("Invalid stranded return admission");
   let moved;
   try{moved=world.transferRanges({expectedRevision:world.revision,from:person.region,to:q.route[0].region,template:"human",state:person.state,ranges:[{start:s.worker,end:s.worker+1n}],movementId:"employment.commute.v1",reason:"Independently selected return after obstruction",causes:links([contract.id,e.id,witness,...checks.map(r=>r.actual.lastEvent)]),evidence:{version:1,employment:c.id,contract:c.contract,phase:"return",recovery:e.id,decision:witness,checks}})}finally{commitments.release(s.worker,owner)}
   onReturn?.(s.worker,moved.id);return;
  }
  if(p.kind==="local-start"){
   if(!c.localWork||typeof p.workAt!=="bigint"||p.workAt<c.firstAt||(p.workAt-c.firstAt)%c.workEvery!==0n||p.workAt>=s.until||
      !same(activation.payload,localTask(s,p.workAt).payload)||activation.key!=="local:"+c.id||time!==p.workAt-c.commute.shiftTicks)throw Error("Invalid local shift activation");
   if(!serviceOccurrenceActive(contract,p.workAt))return;
   const next=p.workAt+c.workEvery;if(serviceOccurrenceActive(contract,next))schedule(rule,localTask(s,next));
   const x=localOffer(s,p,time,false);
   if(!x||commitments.owner(s.worker)!==null||!competition.authorize(activation,s.worker,s.owner)||
      ledger.canFundActivity(s.worker,0n,1n)===false)return;
   const decision=competition.witness(s.worker,s.owner);
   if(!decision||!commitments.acquire(s.worker,s.owner,x.duration))throw Error("Invalid local shift admission");
   try{
    const person=world.locate(s.worker),checks=c.requires.map(r=>({...r,actual:world.condition(r.region,r.id)}));
    const e=world.recordAssessment({expectedRevision:world.revision,region:s.region,template:"human",state:person.state,ranges:[{start:s.worker,end:s.worker+1n}],
     activityId:localStartActivity,reason:"Resident begins selected shift at current workplace",causes:links([c.contract,decision,...checks.map(r=>r.actual.lastEvent)]),
     evidence:{version:1,employment:c.id,contract:c.contract,workAt:p.workAt,decision,checks}});
    schedule(rule,{...workTask(s,p.workAt),payload:{kind:"work",config:c,localStart:e.id}});
   }catch(e){commitments.release(s.worker,s.owner);throw e;}
   return;
  }
  if(p.kind==="commute"){
   const q=c.commute;
   if(!q||activation.key!==(p.phase==="depart"?"commute:":"edge:")+c.id||!["depart","out","return"].includes(p.phase)||typeof p.workAt!=="bigint"||p.workAt<c.firstAt||(p.workAt-c.firstAt)%c.workEvery!==0n||p.workAt>=s.until||!(p.last===null||Number.isSafeInteger(p.last)&&p.last>0&&p.last<=world.eventCount))throw Error("Invalid commute activation");
   const person=world.locate(s.worker),index=q.route.findIndex(x=>x.region===person.region),end=q.route.length-1;
   const finish=()=>commitments.release(s.worker,s.owner);
   const valid=person.template==="human"&&eligible.has(person.state)&&index>=0;
   if(p.phase==="depart"){
    if(time!==p.workAt-s.travel-q.shiftTicks)throw Error("Invalid commute departure boundary");
    if(!serviceOccurrenceActive(contract,p.workAt))return;
    const next=p.workAt+c.workEvery;
    if(serviceOccurrenceActive(contract,next))schedule(rule,commuteTask(s,next-s.travel-q.shiftTicks,"depart",next));
    // The next departure is a distinct key while a current commute is active.
    if(commitments.owner(s.worker)!==null||!valid||index!==0||c.competitive&&!competition.authorize(activation,s.worker,s.owner)||!c.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)||ledger.canFundActivity?.(s.worker,2n*BigInt(end),1n)===false||!commitments.acquire(s.worker,s.owner,s.duration))return;
    schedule(rule,edgeTask(s,time+q.edgeTicks,"out",p.workAt,c.competitive?competition.witness?.(s.worker,s.owner)??null:null));return;
   }
   if(commitments.owner(s.worker)!==s.owner)return;
   if(!valid){finish();return}
   if(p.phase==="return"&&index===0){finish();return}
   if(p.phase==="out"&&!serviceOccurrenceActive(contract,p.workAt)){if(index===0)finish();else schedule(rule,edgeTask(s,time+q.edgeTicks,"return",p.workAt,p.last));return}
   if(p.phase==="out"&&time>p.workAt-q.shiftTicks){schedule(rule,edgeTask(s,time+q.edgeTicks,"return",p.workAt,p.last));return}
   if(c.competitive&&p.phase==="out"&&index===0&&p.last!==null)
    competition.verifyIntent?.(s.worker,s.owner,p.workAt-s.travel-q.shiftTicks,p.last);
   const to=p.phase==="out"?index+1:index-1;
   if(to<0||to>end){finish();return}
   const checks=q.route[Math.max(index,to)].requires.map(r=>({...r,actual:world.condition(r.region,r.id)}));
   if(checks.some(r=>r.actual?.value!==r.value)){
    if(p.phase==="return"&&recoverable(s)){
     const e=obstruction(s,checks,p.last);finish();schedule(rule,recoveryTask(s,time+recoveryEvery,e.id));return;
    }
    if(p.phase==="out"&&index===0){finish();return}
    schedule(rule,edgeTask(s,time+q.edgeTicks,"return",p.workAt,p.last));return;
   }
   if(ledger.canFundActivity?.(s.worker,1n,0n)===false){finish();return}
   const event=world.transferRanges({expectedRevision:world.revision,from:person.region,to:q.route[to].region,template:"human",state:person.state,ranges:[{start:s.worker,end:s.worker+1n}],movementId:"employment.commute.v1",reason:p.phase==="out"?"Travel to contracted workplace":"Return from contracted workplace",causes:links([contract.id,p.last,...checks.map(x=>x.actual?.lastEvent)]),evidence:{version:1,employment:c.id,contract:c.contract,phase:p.phase,workAt:p.workAt,checks}}).id;
   if(p.phase==="out"&&to===end){
    schedule(rule,{...workTask(s,p.workAt),payload:{kind:"work",config:c,commuteEvent:event}});
   }else if(p.phase==="return"&&to===0){finish();onReturn?.(s.worker,event)}
   else schedule(rule,edgeTask(s,time+q.edgeTicks,p.phase,p.workAt,event));
   return;
  }
  if(p.kind==="work"){
   if(activation.key!==workKey(c.id)||time<c.firstAt||(time-c.firstAt)%c.workEvery!==0n||time>=s.until)throw Error("Invalid employment work boundary");
   const person=world.locate(s.worker),member=c.group===undefined?true:world.groupMembershipBefore(c.group,s.worker).member;
   if(!serviceOccurrenceActive(contract,time)){
    if(c.commute&&p.localStart===undefined&&commitments.owner(s.worker)===s.owner)schedule(rule,edgeTask(s,time+c.commute.edgeTicks,"return",time,p.commuteEvent??null));
    else commitments?.release(s.worker,s.owner);
    return;
   }
   const local=p.localStart!==undefined,continuous=c.commute&&scheduledEffort.has(s.worker);
   const arrival=continuous?shiftArrival(s,p,time):null,interruptions=arrival?shiftInterruptions(s,arrival):[];
   const interruptedEvent=interruptions.length&&person.template==="human"&&eligible.has(person.state)?recordInterruptedShift(s,arrival,interruptions,time,person):null;
   const ready=interruptions.length===0&&(!commitments||c.commute?(!c.commute||commitments.owner(s.worker)===s.owner):commitments.owner(s.worker)===null)&&person.template==="human"&&eligible.has(person.state)&&person.region===s.region&&member&&c.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)&&c.inputs.every(x=>world.resource(x.region,x.id)?.amount>=x.amount);
   if(ready&&ledger.canFundActivity?.(s.worker,BigInt(c.commute&&!local?c.commute.route.length-1:0),1n)!==false){
    const creditPayload={worker:s.worker,contract:c.contract,jobId:c.id,workAt:time,witness:p.localStart??p.commuteEvent??null};
    let committed=null,observerPayload=null,creditFailure=null;
    try{
     // Preflight recognition before the authoritative production/obligation
     // mutation so a rejected observation cannot leave a committed work event.
     beforeCredited?.(creditPayload);
     const e=world.commitResourceFlow({expectedRevision:world.revision,flowId:s.mechanism,kind:"production",inputs:c.inputs,outputs:c.outputs,requirements:c.requires,workers:{region:s.region,template:"human",state:person.state,count:1n,ranges:[{start:s.worker,end:s.worker+1n}],...(c.group===undefined?{}:{group:c.group})},reason:"Contracted individual performs finite productive work",causes:links([contract.id,contract.lastEvent,p.commuteEvent,p.localStart]),evidence:{version:1,employment:c.id,contract:c.contract,workBoundary:time,...(local?{localStart:p.localStart}:{})}});
     committed=e;
     const after=ledger.serviceContract(c.contract);
     if(after.credited===contract.credited+1){schedule(rule,payTask(s,e.id,time+c.payDelay,1));observerPayload={...creditPayload,event:e.id};}
     else if(after.credited!==contract.credited)throw Error("Unexpected employment accrual count");
    }catch(e){creditFailure=e}
    // Authoritative continuation (release/return or next work occurrence)
    // must not be skipped because an optional recognition observer failed.
    if(local){if(commitments.owner(s.worker)===s.owner)commitments.release(s.worker,s.owner);}
    else if(c.commute){if(commitments.owner(s.worker)===s.owner)schedule(rule,edgeTask(s,time+c.payDelay+c.commute.edgeTicks,"return",time,p.commuteEvent??null));}
    else if(time+c.workEvery<s.until)schedule(rule,workTask(s,time+c.workEvery));
    if(creditFailure){
     if(!committed&&!(c.commute&&!local)&&commitments?.owner(s.worker)===s.owner)commitments.release(s.worker,s.owner);
     throw creditFailure;
    }
    if(observerPayload)onCredited?.(observerPayload);
    if(interruptedEvent)onInterrupted?.(s.worker,interruptedEvent.id);
    return;
   }
   if(local){if(commitments.owner(s.worker)===s.owner)commitments.release(s.worker,s.owner);}
   else if(c.commute){if(commitments.owner(s.worker)===s.owner)schedule(rule,edgeTask(s,time+c.payDelay+c.commute.edgeTicks,"return",time,p.commuteEvent??null));}
   else if(time+c.workEvery<s.until)schedule(rule,workTask(s,time+c.workEvery));
   if(interruptedEvent)onInterrupted?.(s.worker,interruptedEvent.id);
   return;
  }
  if(p.kind!=="pay"||!Number.isSafeInteger(p.event)||p.event<1||p.event>world.eventCount||activation.key!==payKey(c.id,p.event)||!Number.isSafeInteger(p.attempt)||p.attempt<1||p.attempt>c.maxPayAttempts)throw Error("Invalid payroll activation");
  const id="service:"+c.contract+":"+p.event,o=ledger.obligation(id);
  if(o.origin?.kind!=="service"||o.origin.contract!==c.contract||o.origin.event!==p.event||o.creditor!==s.worker||time!==o.issuedAt+c.payDelay+BigInt(p.attempt-1)*c.retryEvery)throw Error("Invalid payroll obligation boundary");
  if(o.status!=="outstanding")return;
  const revision=world.revision,request=payment({world,job:structuredClone(c),contract,obligation:o,attempt:p.attempt});
  if(world.revision!==revision)throw Error("Payroll offer provider mutated world");
  let outcome=null,applied=0n,issues=null,ledgerEvent=null,declaredReason=null;
  const worker=world.locate(s.worker);
  let debtor=typeof o.debtor==="bigint"?world.locate(o.debtor):null;
  const workerEligible=worker.template==="human"&&eligible.has(worker.state);
  let debtorEligible=debtor!==null&&debtor.template==="human"&&eligible.has(debtor.state);
  if(request!==null&&request!==undefined&&request.debtorAssent===true){
   if(request.id!==id||request.offer?.seller!==s.worker||typeof request.reduction!=="bigint"||request.reduction<=0n||request.reduction>o.remaining||typeof request.offer?.buyer!=="bigint")throw Error("Payroll offer does not match earned obligation");
   if(typeof o.debtor==="bigint"&&request.offer.buyer!==o.debtor)throw Error("Payroll offer does not match debtor");
   debtor=world.locate(request.offer.buyer);debtorEligible=debtor.template==="human"&&eligible.has(debtor.state);
   if(debtor.ordinal!==worker.ordinal&&workerEligible&&debtorEligible&&debtor.region===worker.region){
    // Authority, acceptance, actual balance, method and custody are
    // independently checked by the economic ledger. No automatic payment.
    const result=ledger.repay(request,{expectedRevision:revision});
    ledgerEvent=result.eventId;applied=result.change?.applied??0n;issues=result.issues??null;
    outcome=result.outcome==="settled"?"settled":"failed-economic-settlement";
   }
  }else if(request!==null&&request!==undefined&&request.debtorAssent!==true){
   outcome="tender-declined";declaredReason=typeof request.reason==="string"&&request.reason.length>0&&request.reason.length<=200?request.reason:null;
  }
  const after=ledger.obligation(id);
  if(outcome==="settled"&&after.status==="outstanding")outcome="partial-settlement";
  onPaymentAttempt?.({version:1,actor:s.worker,contract:c.contract,jobId:c.id,obligation:id,workEvent:p.event,attempt:p.attempt,at:time,
   contractRegion:c.region,debtor:typeof o.debtor==="bigint"?o.debtor:null,workerRegion:worker.region,debtorRegion:debtor?.region??null,workerAtLocation:worker.region===c.region,debtorAtLocation:debtor?.region===c.region,
   workerEligible,debtorEligible,coLocated:debtor!==null&&debtor.ordinal!==worker.ordinal&&workerEligible&&debtorEligible&&debtor.region===worker.region,
   outcome,ledgerOutcome:ledgerEvent===null?null:(outcome==="settled"||outcome==="partial-settlement"?"settled":"failed"),applied,status:after.status,remaining:after.remaining,
   ...(declaredReason!==null?{declaredReason}:{}),...(ledgerEvent!==null?{ledgerEvent}:{}),...(issues?.length?{issues:structuredClone(issues)}:{})});
  if(after.status==="outstanding"&&p.attempt<c.maxPayAttempts)schedule(rule,payTask(s,p.event,time+c.retryEvery,p.attempt+1));
 }});
 if(immediateInterruptions){
  const guard=rule+".interruption",guardPriority=1;
  function interrupted(task,time){
   const p=task.payload,s=specs.get(p?.config?.id);
   if(!s?.c.commute||!scheduledEffort.has(s.worker)||p.kind!=="work"||task.at<=time||commitments.owner(s.worker)!==s.owner)return null;
   if(task.key!==workKey(s.c.id)||!same(p.config,s.c)||task.at<s.c.firstAt||(task.at-s.c.firstAt)%s.c.workEvery!==0n||task.at>=s.until)throw Error("Invalid pending shift interruption");
   const person=world.locate(s.worker);
   if(person.template!=="human"||!eligible.has(person.state))return null;
   const arrival=shiftArrival(s,p,task.at),contract=ledger.serviceContract(s.c.contract);
   // An ended agreement is not worker misconduct or an ordinary interruption.
   const termination=contract.termination?.event??null;
   if(termination!==null)return {s,person,arrival,interruptions:[],termination};
   const interruptions=shiftInterruptions(s,arrival);
   return interruptions.length?{s,person,arrival,interruptions}:null;
  }
  const payload=(task,row)=>({job:row.s.c.id,workAt:task.at,arrival:row.arrival.id,interruptions:row.interruptions,...(row.termination?{termination:row.termination}:{})});
  scheduler.register({id:guard,saveState:()=>({version:1,owner:rule,priority:guardPriority}),loadState:s=>{
   if(!same(s,{version:1,owner:rule,priority:guardPriority}))throw Error("Incompatible employment interruption profile");
  },plan({time}){
   // Only a worker currently holding this job's commitment can be interrupted, and
   // each job has exactly one keyed pending work task: look those up directly
   // instead of copying every pending task (including all payroll attempts).
   const out=[];
   for(const s of specs.values()){
    if(!s.c.commute||commitments.owner(s.worker)!==s.owner)continue;
    const task=scheduler.getExplicit(rule,workKey(s.c.id));
    const row=task&&interrupted(task,time);
    if(row)out.push({key:task.key,at:time,priority:guardPriority,payload:payload(task,row)});
   }
   return out;
  },execute({time,activation,schedule}){
   const task=scheduler.getExplicit(rule,activation.key);
   const row=task&&interrupted(task,time);
   if(!row||activation.priority!==guardPriority||!same(activation.payload,payload(task,row)))throw Error("Invalid pending shift interruption");
   const {s,person,arrival,interruptions,termination}=row,q=s.c.commute;
   const e=termination?world.events(termination-1,1)[0]:recordInterruptedShift(s,arrival,interruptions,task.at,person);
   if(!scheduler.cancel(rule,task.key))throw Error("Missing interrupted shift completion");
   const index=q.route.findIndex(x=>x.region===person.region);
   // No payroll wait when nothing was credited. An already displaced
   // resident is not teleported back onto the commute route.
   if(index>0&&task.payload.localStart===undefined)schedule(rule,edgeTask(s,time+q.edgeTicks,"return",task.at,e.id));
   else if(!commitments.release(s.worker,s.owner))throw Error("Missing interrupted shift commitment");
   // Only after the existing authority resolves the actual commitment.
   if(!termination)onInterrupted?.(s.worker,e.id);
  }});
 }
 function enqueue(s){
  scheduler.schedule(rule,s.c.commute?commuteTask(s,s.firstDeparture,"depart",s.c.firstAt):workTask(s,s.c.firstAt));
  if(s.c.localWork)scheduler.schedule(rule,localTask(s,s.c.firstAt));
 }
 if(seed)for(const s of specs.values())enqueue(s);
 return dynamicJobs?{rule,register(job,{live=true}={}){
  if(!job.competitive||!job.localWork||specs.size>=4096)throw Error("Invalid dynamic employment binding");
  const s=bind(job,live);if(live)enqueue(s);
 }}:rule;
}
export {normalizeEmployment,installEmployment};
