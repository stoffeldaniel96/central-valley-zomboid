// Arrival-scoped, independently ranked one-tick stationary readiness.
// Only actual presence is held briefly; the future shift is never reserved.
import {earningsContinuation} from "./earnings-use.mjs";
import {validateStorageContinuationRoute} from "./provisioning-continuation.mjs";
import {applyObservedFoodPressure} from "./observed-need.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>encodeCheckpoint(canonical(a))===encodeCheckpoint(canonical(b)),positive=x=>typeof x==="bigint"&&x>0n;
const eligible=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const own=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const links=xs=>[...new Set(xs)].sort((a,b)=>a-b);
const get=(w,id,before=w.eventCount+1)=>Number.isSafeInteger(id)&&id>0&&id<before?w.events(id-1,1)[0]:null;
function readinessArrival(w,{actor,arrival,contract,workAt,region,before=w.eventCount+1}){
 const e=get(w,arrival,before),v=e?.evidence?.destinationTravel,start=get(w,v?.start,arrival),d=start?.evidence?.destinationTravel,j=d?.context?.journey;
 if(!own(e,actor)||e.movementId!=="activity.destination-travel.v1"||e.to!==region||
    !own(start,actor)||start.activityId!=="activity.destination-travel-start.v1"||!start.assessment||d?.actor!==actor||d.due!==e.at||d.decision!==v.decision||!e.causes.includes(start.id)||
    j?.destination.kind!=="workplace"||j.destination.region!==region||j.leg.region!==region||
    j.activity?.workDuty?.agreement!==contract||j.activity.workDuty.due!==workAt||j.exploratory||j.backtracking)
  throw Error("Invalid workplace readiness arrival");
 return e;
}
function continuous(w,actor,arrival,before=w.eventCount+1){
 return !w.entityHistory(actor,arrival,{before,kinds:["transfer"]}).some(e=>e.kind==="transfer");
}
function installWorkReadiness(scheduler,{competition,commitments,forecast,jobForContract,ledger,id="employment.readiness",priority=10}){
 const w=scheduler.world,config={version:1,id,priority,duration:1n,scope:"recognized-workplace-arrival"};
 if(typeof forecast!=="function"||typeof jobForContract!=="function")throw Error("Invalid workplace readiness adapter");
 const key=a=>"ready:"+a,finishKey=a=>"finish:"+a,owner=a=>id+":"+a;
 function binding(p){
  const job=jobForContract(p.contract),contract=job&&ledger.serviceContract(p.contract);
  if(!job||!contract||!job.localWork||contract.worker!==p.actor||contract.region!==p.region||
    p.workAt<job.firstAt||(p.workAt-job.firstAt)%job.workEvery!==0n||p.workAt>=contract.until)throw Error("Invalid workplace readiness schedule");
  readinessArrival(w,p);
  return {job,contract,start:p.workAt-job.commute.shiftTicks};
 }
 function task(p,at){return {key:key(p.actor),at,priority,payload:p};}
 function available(p,at){
  const b=binding(p),person=w.locate(p.actor);
  return at<b.start&&eligible(person)&&person.region===p.region&&continuous(w,p.actor,p.arrival)&&!b.contract.termination?b:null;
 }
 function offer(t,a){
  const p=t.payload;if(t.key!==key(a)||p?.actor!==a)return null;
  const b=available(p,t.at);if(!b||commitments.owner(a)!==null)return null;
  const ready=forecast({...p,shiftStart:b.start,rate:b.contract.rate,payDelay:b.job.payDelay});
  if(!ready)return null;
  return {actor:a,owner:owner(a),duration:1n,weight:1,context:{kind:"workReadiness",region:p.region,readiness:ready}};
 }
 competition.registerSource(id,offer,priority);
 scheduler.register({id,saveState:()=>structuredClone(config),loadState:s=>{if(!same(s,config))throw Error("Incompatible workplace readiness profile")},execute({time,activation,schedule}){
  const p=activation.payload;
  if(activation.key===finishKey(p.actor)){
   const e=get(w,p.start),d=e?.evidence?.readiness;
   const choice=get(w,p.decision,p.start),record=choice?.evidence?.cognitiveChoice,selected=record?.offers.find(o=>o.id===record.decision.selected),r=selected?.input?.context?.readiness;
   if(!own(e,p.actor)||!e.assessment||e.activityId!=="employment.readiness-start.v1"||d?.version!==1||d.decision!==p.decision||d.due!==time||e.at+1n!==time||!r||r.actor!==p.actor||r.region!==e.region||r.arrival!==d.arrival||r.contract!==d.contract||r.workAt!==d.workAt||!same(e.causes,links([d.arrival,d.contract,d.decision]))||activation.priority!==2||commitments.owner(p.actor)!==owner(p.actor))throw Error("Invalid pending workplace readiness");
   try{
    competition.verifyIntent(p.actor,owner(p.actor),e.at,p.decision);
    const person=w.locate(p.actor);
    if(eligible(person)&&person.region===e.region&&continuous(w,p.actor,e.id))w.recordAssessment({expectedRevision:w.revision,region:e.region,template:"human",state:person.state,ranges:[{start:p.actor,end:p.actor+1n}],activityId:"employment.readiness-finish.v1",reason:"Voluntary stationary readiness interval completed",causes:[e.id],evidence:{readiness:{version:1,start:e.id}}});
   }finally{commitments.release(p.actor,owner(p.actor))}
   return;
  }
  if(activation.key!==key(p.actor)||activation.priority!==priority)throw Error("Invalid workplace readiness activation");
  const b=available(p,time);if(!b)return;
  if(time+1n<b.start)schedule(id,task(p,time+1n));
  const x=offer(activation,p.actor);if(!x||!competition.authorize(activation,p.actor,owner(p.actor)))return;
  const decision=competition.witness(p.actor,owner(p.actor));
  if(!decision||!commitments.acquire(p.actor,owner(p.actor),1n))throw Error("Invalid workplace readiness admission");
  try{
   const person=w.locate(p.actor),e=w.recordAssessment({expectedRevision:w.revision,region:p.region,template:"human",state:person.state,ranges:[{start:p.actor,end:p.actor+1n}],activityId:"employment.readiness-start.v1",reason:"Resident chooses one stationary interval before a future shift",causes:links([p.arrival,p.contract,decision]),evidence:{readiness:{version:1,arrival:p.arrival,contract:p.contract,workAt:p.workAt,decision,due:time+1n}}});
   schedule(id,{key:finishKey(p.actor),at:time+1n,priority:2,payload:{actor:p.actor,start:e.id,decision}});
  }catch(e){commitments.release(p.actor,owner(p.actor));throw e;}
 }});
 return {arrive({actor,arrival,journey}){
  const duty=journey.activity?.workDuty;if(!duty)return;
  const p={actor,arrival,contract:duty.agreement,workAt:duty.due,region:journey.destination.region};
  if(!available(p,w.time))return;
  scheduler.cancel(id,key(actor));scheduler.schedule(id,task(p,w.time));
 }};
}
function readinessFor(alternatives,x,at){
 const ready=x.context.kind==="workReadiness"?x.context.readiness:x.context.kind==="rest"?alternatives.find(o=>o.context.kind==="workReadiness"&&o.context.region===x.context.region)?.context.readiness:null;
 return ready&&at+x.duration<=ready.shiftStart?ready:null;
}
// The actual root occupies only one tick or the ordinary rest interval.
// Wait-to-shift, work/payment, and later spending/return remain forecasts.
function readinessActions(id,at,rootDuration,r){
 const add=(name,previous,duration,minimum,delta,successBps,exclusiveGroup)=>({id:id+name,ticks:Number(duration),requires:[id+previous],minimum:{...minimum,time:duration},delta:{...delta,time:-duration},successBps,...(exclusiveGroup?{exclusiveGroup}:{})});
 const work=add("-ready-work","",r.paidAt-at-rootDuration,{effort:r.shiftEffort},{effort:-r.shiftEffort,cash:r.rate},8000);
 const exclusive=r.homeRoute&&r.earningsUse?id+"-ready-post-work":null,actions=[work];
 if(r.homeRoute){const h=r.homeRoute;actions.push(add("-ready-home","-ready-work",h.travelTicks,{effort:h.travelEffort},{effort:-h.travelEffort,atHome:1n},h.successBps,exclusive));}
 if(r.earningsUse)for(const [i,a] of earningsContinuation(r.earningsUse).entries())actions.push(add("-ready-earnings-"+i,i?"-ready-earnings-"+(i-1):"-ready-work",a.duration,a.minimum,a.delta,a.successBps,i===0?exclusive:null));
 return actions;
}
function verifyReadinessGraph(w,{d,offer,ready,job,contract,home,shift,leg,duration,binding,quote,nextEncounter}){
 const g=d.input.graph,id=g.roots[offer.id],r=ready,root=g.actions.find(a=>a.id===id),actor=d.actor,decision={id:d.openingEventCount+1,causes:links(d.offers.flatMap(o=>o.causes)),evidence:{cognitiveChoice:d}};
 const source=d.offers.find(o=>o.input.context?.kind==="workReadiness"&&same(o.input.context.readiness,r));
 const fail=()=>{throw Error("Invalid ranked workplace readiness")};
 if(r.version!==1||!source||!job||!contract||contract.id!==r.contract||contract.worker!==actor||contract.region!==r.region||r.actor!==actor||r.shiftEffort!==shift||r.rate!==contract.rate||
    r.workAt<job.firstAt||(r.workAt-job.firstAt)%job.workEvery!==0n||r.workAt>=contract.until||
    r.shiftStart!==r.workAt-job.commute.shiftTicks||r.paidAt!==r.workAt+job.payDelay||d.at>=r.shiftStart||
    d.at+offer.input.duration>r.shiftStart||r.paidAt-d.at>48n||r.paidAt>=duration||
    !continuous(w,actor,r.arrival,decision.id)||w.entityHistory(actor,0,{before:decision.id,mechanisms:["economy.service-termination.v1"]}).some(e=>e.evidence?.request?.contract===r.contract))fail();
 readinessArrival(w,{...r,before:decision.id});
 const u=r.earningsUse,h=r.homeRoute;
 const causes=links([r.arrival,r.contract,...(u?.causes??[]),...(h?.causes??[])]);
 if(!same(r.causes,causes)||causes.some(n=>!source.causes.includes(n)))fail();
 if(h){
  validateStorageContinuationRoute(w,{route:h,actor,region:r.region,home,leg,choice:decision,offer:source,kind:"home"});
  if(r.paidAt+h.travelTicks>=duration||r.paidAt+h.travelTicks-d.at>48n)fail();
 }
 if(u){
  const e=get(w,u.merchantEvent,decision.id),v=e?.evidence?.situatedDiscovery;
  if(!binding||!quote||!quote.portableAsset||u.version!==1||u.paidAt!==r.paidAt||u.stepTicks!==binding.stepTicks||u.encounter!==nextEncounter(binding,r.paidAt)||
    u.price!==quote.quote.perLot||quote.stops[0].region!==r.region||quote.stops.at(-1).region!==home||!positive(u.quantity)||u.quantity>binding.maxQuantity||u.quantity>quote.carryLimit||
    u.quantity>g.metrics.food.scale||u.quantity*u.price<=g.initial.cash||u.quantity*u.price>g.initial.cash+r.rate||
    !own(e,actor)||!e.assessment||e.activityId!=="shared.situated-discovery.v1"||e.region!==r.region||v?.actor!==actor||v.kind!=="merchant"||v.site!=="merchant."+u.merchant||v.region!==r.region||
    !same(u.causes,links([r.contract,u.merchantEvent,...u.storageRoute.causes]))||u.encounter+3n*u.stepTicks+u.storageRoute.travelTicks>=duration||u.encounter+3n*u.stepTicks+u.storageRoute.travelTicks-d.at>48n)fail();
  validateStorageContinuationRoute(w,{route:u.storageRoute,actor,region:r.region,home,leg,choice:decision,offer:source});
 }
 const x=offer.input,expectedRoot={id,ticks:Number(x.duration),requires:[],minimum:{time:x.duration},delta:{time:-x.duration,...(x.context.kind==="rest"?{effort:x.context.recovery}:{})},successBps:10000};
 if(!same(root,expectedRoot)||x.context.kind==="workReadiness"&&x.duration!==1n||x.context.kind==="rest"&&x.context.region!==r.region||g.initial.atHome!==0n)fail();
 const actions=readinessActions(id,d.at,x.duration,r);
 for(const a of actions){const owned=(a.delta.food??0n)+(a.delta.cargo??0n)+(a.delta.heldCargo??0n);if(owned)a.delta.ownedSupplies=owned;}
 if(Object.hasOwn(g.initial,"foodNeedStreak")){
  const p=applyObservedFoodPressure({initial:{food:g.initial.food},metrics:{},actions},{shortfallStreak:g.initial.foodNeedStreak,event:g.initial.foodNeedSource},g.metrics.food.scale);
  if(g.initial.foodNeedSource>=BigInt(decision.id)||p.initial.foodPreparedness!==g.initial.foodPreparedness||!same(p.metrics.foodPreparedness,g.metrics.foodPreparedness))fail();
 }
 const ids=new Set([id,...actions.map(a=>a.id)]);
 if(actions.some(a=>!same(g.actions.find(x=>x.id===a.id),a))||g.actions.some(a=>!ids.has(a.id)&&a.requires.some(k=>ids.has(k))))fail();
 return true;
}
export {installWorkReadiness,readinessFor,readinessActions,verifyReadinessGraph};
