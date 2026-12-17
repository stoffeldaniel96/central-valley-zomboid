// Sparse persistent concerns. A journal source may identify a cue, never
// a new observation or recovered memory. Only retained actors receive tasks.
import {chooseCognitiveOperation,replayCognitiveChoice} from "./cognitive-cycle.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0,nat=x=>typeof x==="bigint"&&x>=0n,eid=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const clone=x=>structuredClone(x),canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const fp=x=>encodeCheckpoint(canonical(x)),same=(a,b)=>fp(a)===fp(b),links=x=>[...new Set(x)].sort(cmp);
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const living=new Set(["susceptible","resistant","incubating","ill"]),mechanism="shared.cognitive-choice.v1";
const owned=(e,a)=>e?.kind==="activity"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&nat(a)&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const eligible=p=>p.template==="human"&&living.has(p.state);
const counters=["opened","renewed","overflow","expired","exhausted","ineligible","blocked","choices","resolved"];
// Optional common balance with productive activity and completed rest.
// The appraisal may value effort but cannot mint units or alter the tariff.
function bindEffort(world,{ledger,defaultCost,costs={}},operations,commitments){
 const positive=n=>nat(n)&&n>0n;
 if(!commitments||!ledger?.boundTo(world)||!positive(defaultCost)||!costs||typeof costs!=="object"||Array.isArray(costs)||
    Object.entries(costs).some(([k,n])=>!positive(n)||!operations.some(o=>o.id===k)))throw Error("Invalid concern effort model");
 const {effort,source}=ledger.configuration;
 if(!effort?.length)throw Error("Missing concern effort profiles");
 const actors=new Set(effort.map(p=>p.actor)),prices=new Map(operations.map(o=>[o.id,Object.hasOwn(costs,o.id)?costs[o.id]:defaultCost]));
 return {
  profile:{version:1,source,effort,defaultCost,costs:clone(costs)},
  opening(actor){
   if(!actors.has(actor)||world.locate(actor).state==="ill")return null;
   const b=ledger.effortState(actor);
   return b.busy||b.available===0n?null:{available:b.available,capacity:b.capacity};
  },
  price(x,balance,appraise){
   const amounts=new Map(x.alternatives.map(o=>[o.id,prices.get(o.operation)]));
   const a=appraise({...x,effort:{...balance},alternatives:x.alternatives.map(o=>({...o,effortCost:amounts.get(o.id)}))});
   if(Object.hasOwn(a.initial,"effort")||a.resources.includes("effort"))throw Error("Effort opening belongs to ledger");
   return {...a,initial:{...a.initial,effort:balance.available},resources:[...a.resources,"effort"],candidates:a.candidates.map(c=>{
    if(!amounts.has(c.id)||Object.hasOwn(c.costs,"effort")||Object.hasOwn(c.delta,"effort"))throw Error("Invalid effort override");
    const n=amounts.get(c.id);
    return {...c,costs:{...c.costs,effort:n},delta:{...c.delta,effort:-n}};
   })};
  },
  charge(actor,decision){ledger.chargeChoiceEffort({actor,decision,expectedRevision:world.revision})}
 };
}
function installCognitiveConcerns(scheduler,{id,from,modelProfile,activities,operations,identify,discover,appraise,settle=()=>false,prepare=()=>true,effort=null,competition=null,initialDelay=0n,commitments=null,channels=["attention"],duration=1n,priority=6,releasePriority=0,pageSize=64,maxPerActor=8,maxActors=4096,choiceWidth=3,maxAttempts=6,retry=1n,maxRetry=8n,lifetime=32n}){
 const w=scheduler.world;
 if(!nat(initialDelay)||initialDelay>=lifetime||!token(id)||!Number.isSafeInteger(from)||from<0||from>w.eventCount||!token(modelProfile?.id)||modelProfile.version!==1||!Array.isArray(activities)||!activities.length||activities.length>64||new Set(activities).size!==activities.length||activities.some(x=>!token(x))||!Array.isArray(operations)||!operations.length||operations.length>32||[identify,discover,appraise,settle,prepare].some(f=>typeof f!=="function")||!Number.isSafeInteger(priority)||!Number.isSafeInteger(priority+1)||!Number.isSafeInteger(releasePriority)||releasePriority>=priority||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>2048||!Number.isSafeInteger(maxPerActor)||maxPerActor<1||maxPerActor>32||!Number.isSafeInteger(maxActors)||maxActors<1||maxActors>100000||!Number.isSafeInteger(choiceWidth)||choiceWidth<1||choiceWidth>3||!Number.isSafeInteger(maxAttempts)||maxAttempts<1||maxAttempts>64||![duration,retry,maxRetry,lifetime].every(x=>nat(x)&&x>0n)||maxRetry<retry||!Array.isArray(channels)||!channels.length||channels.length>32||new Set(channels).size!==channels.length||channels.some(x=>!token(x))||commitments!==null&&!commitments.boundTo(w))throw Error("Invalid cognitive concern profile");
 const budget=effort===null?null:bindEffort(w,effort,operations,commitments);
 const joint=competition?.bindConcerns({scheduler,commitments,id,priority:priority+1,duration,ledger:effort?.ledger,
  record:(actor,departures)=>chooseCognitiveOperation({world:w,actor,profile:id,operations,departures,discover:()=>[],appraise,expectedRevision:w.revision}),
  replay:n=>replayDecision(n)});
 function replayDecision(n){return replayCognitiveChoice(w,n,operations,joint?.verifyInput??null)}
 if(joint){
  if(operations.length+joint.operations.length>32||operations.some(o=>joint.operations.some(d=>d.id===o.id)))throw Error("Invalid joint operation registry");
  operations=[...operations,...joint.operations];
 }
 const rule="shared.cognitive-concerns."+id,owner=rule,watched=new Set(activities),channelSet=[...channels].sort(cmp),config={version:1,id,from,...(initialDelay?{initialDelay}:{}),...(budget?{effort:budget.profile}:{}),modelProfile:clone(modelProfile),activities:[...watched].sort(cmp),operations:operations.map(({id,version,configuration})=>({id,version,configuration:clone(configuration)})).sort((a,b)=>cmp(a.id,b.id)),priority,releasePriority,pageSize,maxPerActor,maxActors,choiceWidth,maxAttempts,retry,maxRetry,lifetime,commitment:commitments===null?null:{channels:channelSet,duration}},pin=fp(config);
 let state={cursor:from,continuing:false,lastDecision:null,...Object.fromEntries(counters.map(k=>[k,0]))};
 const actors=new Map(),active=new Map(),tracked=new Set();
 const task=(key,at,priority,payload)=>({key,at,priority,payload}),actorKey=a=>"actor."+a,releaseKey=a=>"release."+a;
 function event(n){if(!eid(n)||n>w.eventCount)throw Error("Invalid concern witness");const e=w.events(n-1,1)[0];if(e?.id!==n)throw Error("Missing concern witness");return e}
 function pure(fn){const r=w.revision,t=w.time,n=w.eventCount,x=fn();if(w.revision!==r||w.time!==t||w.eventCount!==n)throw Error("Concern adapter mutated world");return x}
 function cueFor(e,actor){const cue=pure(()=>identify({actor,event:clone(e)}));if(cue!==null&&(!cue||typeof cue!=="object"||Array.isArray(cue)||fp(cue).length>4096))throw Error("Invalid concern cue");return cue===null?null:clone(canonical(cue))}
 function ownEffect(e){if(e.id===w.eventCount)return false;const next=event(e.id+1),d=next.evidence?.cognitiveChoice;return next.activityId===mechanism&&d?.profile===id&&d.result?.effect===e.id}
 function source(e,actor){return owned(e,actor)&&watched.has(e.activityId)&&!ownEffect(e)?cueFor(e,actor):null}
 function arm(actor,s,time){
  const next=s.rows.size?[...s.rows.values()].reduce((a,r)=>a===null||r.nextAt<a?r.nextAt:a,null):null;
  if(s.due!==null&&s.due!==next){if(!scheduler.cancel(rule,actorKey(actor)))throw Error("Missing scheduled concern");s.due=null}
  if(next!==null&&s.due===null){if(next<time)throw Error("Concern due in past");scheduler.schedule(rule,task(actorKey(actor),next,priority+1,{phase:"actor",actor}));s.due=next}
  if(next===null){actors.delete(actor);if(!active.has(actor))tracked.delete(actor)}
 }
 function open(actor,e,cue,time){
  if(!eligible(w.locate(actor))){state.ineligible++;return}
  const key=fp(cue);let s=actors.get(actor),old=s?.rows.get(key);
  if(!old&&((s?.rows.size??0)>=maxPerActor||!tracked.has(actor)&&tracked.size>=maxActors)){state.overflow++;return}
  if(!s){s={due:null,rows:new Map()};actors.set(actor,s);tracked.add(actor)}
  // A new witnessed source renews an existing cue, not another actor task.
  s.rows.set(key,{cue,source:e.id,openedAt:old?.openedAt??time,renewedAt:time,expiresAt:time+lifetime,nextAt:time+initialDelay,attempts:0,lastChoice:null});
  state[old?"renewed":"opened"]++;arm(actor,s,time);
 }
 function scan(time,schedule){
  const page=w.events(state.cursor,Math.min(pageSize,w.eventCount-state.cursor));
  for(const e of page){
   if(e.id!==state.cursor+1)throw Error("Concern journal gap");
   const a=e.ranges?.[0]?.start;
   // Installing a new controller never backdates knowledge or opens old
   // historical cues without a new explicitly witnessed event.
   if(e.at===time&&owned(e,a)&&watched.has(e.activityId)){const cue=source(e,a);if(cue!==null)open(a,e,cue,time)}
   state.cursor=e.id;
  }
  if(state.cursor<w.eventCount){state.continuing=true;schedule(rule,task("continue",time,priority,{phase:"continue"}))}
 }
 function summary(actor,r){
  if(r.lastChoice===null)return null;
  const e=event(r.lastChoice),d=e.evidence?.cognitiveChoice;
  if(!owned(e,actor)||e.activityId!==mechanism||d?.profile!==id||d.actor!==actor||e.at<r.renewedAt||!d.decision?.selected?.startsWith("c"+r.source+".")||!d.offers?.some(o=>o.id===d.decision.selected&&o.causes.includes(r.source)))throw Error("Invalid concern decision witness");
  return {eventId:e.id,at:e.at,selected:d.decision.selected.split(".").slice(1).join("."),operation:d.selectedOperation,result:clone(d.result)};
 }
 function postpone(s,key,r,time){
  r.attempts++;
  if(r.attempts>=maxAttempts){s.rows.delete(key);state.exhausted++;return}
  const delay=retry*(1n<<BigInt(r.attempts-1)),next=time+(delay<maxRetry?delay:maxRetry);
  r.nextAt=next<r.expiresAt?next:r.expiresAt;
 }
 function runActor(actor,time,schedule){
  const s=actors.get(actor);if(!s||s.due!==time)throw Error("Invalid concern actor activation");s.due=null;
  if(!eligible(w.locate(actor))){state.ineligible+=s.rows.size;actors.delete(actor);if(!active.has(actor))tracked.delete(actor);return}
  for(const [key,r] of s.rows)if(r.expiresAt<=time){s.rows.delete(key);state.expired++}
  const due=[...s.rows].filter(([,r])=>r.nextAt<=time).sort((a,b)=>cmp(a[1].nextAt,b[1].nextAt)||cmp(a[1].source,b[1].source)).slice(0,choiceWidth);
  if(!due.length){arm(actor,s,time);return}
  // A bounded batch of due concerns competes in one actual ranking.
  // Busy actors do not run discovery or manufacture cognitive experience.
  const balance=budget?.opening(actor);
  if(balance===null||joint?.decided(actor)||commitments!==null&&!commitments.canAcquireChannels(actor,owner,duration,channelSet)){
   for(const [key,r] of due){state.blocked++;postpone(s,key,r,time)}arm(actor,s,time);return;
  }
  const revision=w.revision,ready=pure(()=>prepare({actor,at:time,revision}));if(typeof ready!=="boolean")throw Error("Invalid concern preparation");
  if(!ready){arm(actor,s,time);return}
  const offers=[],byOffer=new Map();
  for(const [key,r] of due){
   const previous=summary(actor,r),context={actor,at:time,revision,concern:clone(r),previous},raw=pure(()=>discover(context));
   if(!Array.isArray(raw)||raw.length>16||new Set(raw.map(o=>o?.id)).size!==raw.length)throw Error("Invalid concern alternatives");
   for(const o of raw){
    if(!exact(o,["id","operation","input","view","causes"])||!token(o.id)||joint?.operations.some(d=>d.id===o.operation)||!Array.isArray(o.causes))throw Error("Invalid concern offer");
    const offerId="c"+r.source+"."+o.id;
    const offer={...clone(o),id:offerId,view:{concern:{cue:clone(r.cue),age:time-r.renewedAt,attempts:r.attempts},alternative:clone(o.view)},causes:links([r.source,...(r.lastChoice===null?[]:[r.lastChoice]),...o.causes])};
    offers.push(offer);byOffer.set(offerId,{key,r});
   }
  }
  let choice=null;
  if(offers.length){
   const departures=joint?pure(()=>joint.open(actor)):null;
   if(commitments!==null&&!commitments.acquireChannels(actor,owner,duration,channelSet))throw Error("Concern admission changed");
   try{choice=chooseCognitiveOperation({world:w,actor,profile:id,operations,departures,discover:()=>offers,appraise:budget?x=>budget.price(departures?.sharedEffort?{...x,sharedReserve:true}:x,balance,appraise):appraise,expectedRevision:revision})}
   catch(e){commitments?.releaseChannels(actor,owner);throw e}
   departures?.remember(choice);
   const cognitive=byOffer.has(choice?.decision.selected);
   if(cognitive&&budget)budget.charge(actor,choice.record.id);
   if(choice){state.choices++;state.lastDecision=choice.record.id}
   if(commitments!==null){
    if(cognitive){const until=time+duration;active.set(actor,until);schedule(rule,task(releaseKey(actor),until,releasePriority,{phase:"release",actor}))}
    else commitments.releaseChannels(actor,owner);
   }
  }
  const selected=choice?.decision.selected??null,winner=byOffer.get(selected);
  for(const [key,r] of due){
   const chosen=winner?.key===key;
   if(chosen){
    r.lastChoice=choice.record.id;
    const resolved=pure(()=>settle({actor,at:time,decision:choice.record.id,concern:clone(r),selected:selected.split(".").slice(1).join("."),operation:offers.find(o=>o.id===selected).operation,result:clone(choice.result)}));
    if(typeof resolved!=="boolean")throw Error("Invalid concern settlement");
    if(resolved){s.rows.delete(key);state.resolved++;continue}
   }else r.lastChoice=null; // an unselected recollection is not indefinitely available
   postpone(s,key,r,time);
  }
  // Extra due concerns get a later turn, even without channel commitments.
  // A newly witnessed trigger can still reopen work at the current tick.
  for(const r of s.rows.values())if(r.nextAt<=time)r.nextAt=time+1n;
  arm(actor,s,time);
 }
 function snapshot(){return {pin,...(joint?{jointEvents:joint.frontier()}:{}),state:clone(state),actors:[...actors].sort((a,b)=>cmp(a[0],b[0])).map(([actor,s])=>({actor,due:s.due,rows:[...s.rows.values()].sort((a,b)=>cmp(a.source,b.source)).map(clone)})),active:[...active].sort((a,b)=>cmp(a[0],b[0])).map(([actor,due])=>({actor,due}))}}
 function restore(saved){
  if(saved?.pin!==pin||!exact(saved.state,Object.keys(state))||!Number.isSafeInteger(saved.state.cursor)||saved.state.cursor<from||saved.state.cursor>w.eventCount||typeof saved.state.continuing!=="boolean"||counters.some(k=>!Number.isSafeInteger(saved.state[k])||saved.state[k]<0)||!Array.isArray(saved.actors)||saved.actors.length>maxActors||!Array.isArray(saved.active)||commitments===null&&saved.active.length)throw Error("Incompatible concern checkpoint");
  if(joint&&!same(saved.jointEvents,joint.frontier()))throw Error("Invalid joint activity frontier");
  if((saved.state.lastDecision===null)!==(saved.state.choices===0))throw Error("Invalid concern choice frontier");
  if(saved.state.lastDecision!==null){const e=event(saved.state.lastDecision);if(e.evidence?.cognitiveChoice?.profile!==id)throw Error("Invalid concern choice frontier");replayDecision(e.id)}
  const staged=new Map(),reservations=new Map();
  for(const a of saved.actors){
   if(!exact(a,["actor","due","rows"])||!nat(a.actor)||a.actor>=w.total||staged.has(a.actor)||!nat(a.due)||a.due<w.time||!Array.isArray(a.rows)||!a.rows.length||a.rows.length>maxPerActor)throw Error("Invalid concern actor checkpoint");
   const rows=new Map();
   for(const r of a.rows){
    if(!exact(r,["cue","source","openedAt","renewedAt","expiresAt","nextAt","attempts","lastChoice"])||!eid(r.source)||r.source<=from||r.source>saved.state.cursor||![r.openedAt,r.renewedAt,r.expiresAt,r.nextAt].every(nat)||r.openedAt>r.renewedAt||r.renewedAt>w.time||r.expiresAt!==r.renewedAt+lifetime||r.nextAt<w.time||r.nextAt<r.renewedAt+initialDelay||r.nextAt>r.expiresAt||!Number.isSafeInteger(r.attempts)||r.attempts<0||r.attempts>=maxAttempts||r.lastChoice!==null&&!eid(r.lastChoice))throw Error("Invalid concern row checkpoint");
    const e=event(r.source),cue=source(e,a.actor),key=fp(r.cue);
    if(cue===null||!same(cue,r.cue)||e.at!==r.renewedAt||rows.has(key))throw Error("Invalid concern source checkpoint");
    if(r.lastChoice!==null){summary(a.actor,r);replayDecision(r.lastChoice)}
    rows.set(key,clone(r));
   }
   if(a.due!==[...rows.values()].reduce((m,r)=>m===null||r.nextAt<m?r.nextAt:m,null))throw Error("Invalid concern due frontier");
   staged.set(a.actor,{due:a.due,rows});
  }
  for(const r of saved.active){const c=commitments?.channelCommitment(r.actor,owner);if(!exact(r,["actor","due"])||!nat(r.actor)||!nat(r.due)||r.due<w.time||reservations.has(r.actor)||!c||c.expectedUntil!==r.due||!same(c.channels,channelSet))throw Error("Invalid concern reservation checkpoint");reservations.set(r.actor,r.due)}
  const union=new Set([...staged.keys(),...reservations.keys()]);if(union.size>maxActors)throw Error("Concern actor capacity exceeded in checkpoint");
  state=clone(saved.state);actors.clear();active.clear();tracked.clear();for(const [a,s] of staged)actors.set(a,s);for(const [a,d] of reservations)active.set(a,d);for(const a of union)tracked.add(a);
 }
 scheduler.register({id:rule,plan:({world,time})=>!state.continuing&&state.cursor<world.eventCount?[task("journal",time,priority,{phase:"journal"})]:[],saveState:snapshot,loadState:restore,
 execute({world,time,activation,schedule}){
  if(world!==w)throw Error("Foreign concern scheduler");const {phase,actor}=activation.payload??{};
  if(phase==="release"){if(activation.key!==releaseKey(actor)||active.get(actor)!==time||!commitments?.releaseChannels(actor,owner))throw Error("Invalid concern release");active.delete(actor);if(!actors.has(actor))tracked.delete(actor);return}
  if(phase==="actor"){if(activation.key!==actorKey(actor))throw Error("Invalid concern key");runActor(actor,time,schedule);return}
  if(phase==="journal"){if(activation.key!=="journal"||state.continuing||state.cursor>=w.eventCount)throw Error("Invalid concern journal wake")}
  else if(phase==="continue"){if(activation.key!=="continue"||!state.continuing)throw Error("Invalid concern continuation");state.continuing=false}
  else throw Error("Invalid concern phase");
  scan(time,schedule);
 }});
 return Object.freeze({configuration:()=>clone(config),state:()=>clone(snapshot()),concerns:actor=>[...(actors.get(actor)?.rows.values()??[])].sort((a,b)=>cmp(a.source,b.source)).map(clone),replay:replayDecision});
}
export {installCognitiveConcerns};
