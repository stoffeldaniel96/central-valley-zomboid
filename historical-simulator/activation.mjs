// H3A: deterministic activation scheduling over the authoritative macro world.
import { WorkAdmission } from "./live-scheduling.mjs";

function simTick(v){if(typeof v==="number"&&!Number.isSafeInteger(v))throw new Error("Unsafe tick");if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw new Error("Invalid tick");const n=BigInt(v);if(n<0n)throw new Error("Negative tick");return n}

function simId(v){if(typeof v!=="string"||!v.trim())throw new Error("Invalid activation identifier");return v}

function simCopy(v){if(Array.isArray(v))return v.map(simCopy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,simCopy(x)]));return v}

function compareActivation(a,b){return a.at<b.at?-1:a.at>b.at?1:a.priority-b.priority||(a.rule<b.rule?-1:a.rule>b.rule?1:a.key<b.key?-1:a.key>b.key?1:0)}

function activationEqual(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&activationEqual(a[k],b[k]));
}
class ActivationHeap {
  #items=[];#positions=new Map();
  get size(){return this.#items.length}
  peek(){return this.#items[0]?.task??null}
  #swap(i,j){const a=this.#items;[a[i],a[j]]=[a[j],a[i]];this.#positions.set(a[i].key,i);this.#positions.set(a[j].key,j)}
  #up(i){while(i){const p=Math.floor((i-1)/2);if(compareActivation(this.#items[p].task,this.#items[i].task)<=0)break;this.#swap(i,p);i=p}return i}
  #down(i){const a=this.#items;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&compareActivation(a[j+1].task,a[j].task)<0)j++;if(compareActivation(a[i].task,a[j].task)<=0)break;this.#swap(i,j);i=j}}
  set(key,task){
    const i=this.#positions.get(key),item={key,task};
    if(i!==undefined){
      if(activationEqual(this.#items[i].task,task))return false;
      this.#items[i]=item;this.#down(this.#up(i));
    }else{this.#positions.set(key,this.#items.length);this.#items.push(item);this.#up(this.#items.length-1)}
    return true;
  }
  remove(key){const i=this.#positions.get(key);if(i===undefined)return false;const a=this.#items,last=a.pop();this.#positions.delete(key);if(i<a.length){a[i]=last;this.#positions.set(last.key,i);this.#down(this.#up(i))}return true}
  pop(){const first=this.#items[0];if(!first)return null;this.remove(first.key);return first.task}
  keys(){return this.#positions.keys()}
}

// Synchronous, deterministic planner continuation. Yielded values are
// deliberately ignored; only the final returned delta can affect the heap.
function plannerIterator(factory,input){
  const iterator=factory(input);
  if(!iterator||typeof iterator.next!=="function"||typeof iterator.then==="function")throw Error("Invalid planner continuation");
  return iterator;
}
function plannerNext(iterator){
  const step=iterator.next();
  if(!step||typeof step.done!=="boolean"||typeof step.then==="function")throw Error("Planner continuation must be synchronous");
  return step;
}
function drainPlanner(factory,input){
  const iterator=plannerIterator(factory,{...input,batch:32});
  for(;;){const n=plannerNext(iterator);if(n.done)return n.value}
}
// Execution progress is recorded per scheduler tick as the exact set of
// activation identities actually executed and their greatest total-order
// cursor (at, priority, rule, key). A single order watermark would be
// insufficient: a planner or callback may dynamically insert a same-tick task
// ordered before the cursor after it advanced, and cancellation removes work
// without executing it. Pending tasks at or below the cursor are therefore
// legitimate if (and only if) they were (re-)inserted after the cursor passed;
// providers that never do that reject same-tick duplicates against the cursor.
class ActivationScheduler {
  #world; #rules=new Map(); #explicit=new Map(); #explicitByRule=new Map(); #queue=new ActivationHeap(); #queueStats={refreshes:0,upserts:0,removals:0,legacyTasks:0,deltaTasks:0,deltaRemovals:0,deltaCalls:0}; #blocked=new Map(); #revisit=new Map(); #cacheRevision=null; #effectRevision=null; #dirty=true; #running=false; #lastSettled=null; #refreshPhase=null; #plannerToken={}; #plannerReading=false; #cooperativeTarget=null; #optionalReading=false; #executionTick=null; #executed=new Map(); #executionCursor=null;
  constructor({world}){if(!world||typeof world.nextLifecycleDeadline!=="function")throw new Error("Macro world required");this.#world=world}
  get time(){return this.#world.time}
  get world(){return this.#world}
  #assertSchedulerBoundary(read=false){
    if(this.#optionalReading)throw Error("Optional work cannot access scheduler execution state");
    if(this.#world.lifecyclePending===true)throw Error("Unsettled lifecycle boundary");
    if((this.#refreshPhase!==null||this.#world.plannerReconciliationPending===true)&&!(read&&this.#plannerReading))throw Error("Unsettled planner reconciliation");
  }
  queueStats(){return {...this.#queueStats,pending:this.#queue.size}}
  withOptionalRead(read){
    this.#assertSchedulerBoundary();
    const r=this.readiness();
    if(!r.ready||r.acceptedTarget!==null||typeof read!=="function"||typeof this.#world.withOptionalRead!=="function")throw Error("Optional work requires a settled boundary without mandatory debt");
    this.#optionalReading=true;
    try{return this.#world.withOptionalRead(read)}finally{this.#optionalReading=false}
  }
  // Non-refreshing observation. Never copy a task payload or invoke a provider.
  readiness(){
    const time=this.time,lifecyclePending=this.#world.lifecyclePending===true,
      plannerPending=this.#refreshPhase!==null||this.#world.plannerReconciliationPending===true;
    const reconciled=!this.#running&&!lifecyclePending&&!plannerPending&&!this.#refreshNeeded();
    const next=reconciled?this.#peekNext():null;
    return {time,ready:reconciled&&(!next||next.at>time),reconciled,lifecyclePending,plannerPending,
      nextDue:lifecyclePending?time:next?.at??null,acceptedTarget:this.#cooperativeTarget};
  }
  // Bounded read-only explicit-task query for providers that need to
  // account for outstanding commitments. No checkpoint refresh or mutation.
  ruleState(rule){this.#assertSchedulerBoundary(true);const r=this.#rules.get(rule);return r?.saveState?simCopy(r.saveState()):null}
  pendingExplicit(rule){this.#assertSchedulerBoundary(true);if(!this.#rules.has(rule))return [];return [...(this.#explicitByRule.get(rule)?.values()??[])].map(simCopy)}
  // O(1) keyed copy of one pending explicit task (null when absent); avoids copying every pending task of a rule.
  getExplicit(rule,key){this.#assertSchedulerBoundary(true);const t=this.#rules.has(rule)?this.#explicitByRule.get(rule)?.get(key):undefined;return t?simCopy(t):null}
  hasRule(rule){return this.#rules.has(rule)}
  hasExplicit(rule,key){this.#assertSchedulerBoundary(true);return this.#rules.has(rule)&&!!this.#explicitByRule.get(rule)?.has(key)}
  // Read-only execution evidence for restoration validation. "Executed" is
  // exact membership in the completed-activation set for the current tick;
  // "passed" is whether the total-order cursor has reached the identity's
  // position. Providers use the former to distinguish an executed boundary
  // from a still-pending dynamic insertion, and the latter to reject a
  // same-tick duplicate that could not legitimately pre-exist below the cursor.
  hasExecuted(rule,key,at,priority){
    this.#assertSchedulerBoundary(true);
    const time=simTick(at),r=simId(rule),k=simId(key);
    if(!Number.isSafeInteger(priority))throw Error("Invalid activation priority");
    if(this.#executionTick!==this.time||time!==this.time)return false;
    return this.#executed.has(JSON.stringify([priority,r,k]));
  }
  hasExecutionPassed(rule,key,at,priority){
    this.#assertSchedulerBoundary(true);
    const time=simTick(at),r=simId(rule),k=simId(key);
    if(!Number.isSafeInteger(priority))throw Error("Invalid activation priority");
    if(this.#executionTick!==this.time||!this.#executionCursor)return false;
    return compareActivation({at:time,priority,rule:r,key:k},this.#executionCursor)<=0;
  }
  executionProgress(){this.#assertSchedulerBoundary(true);this.#syncExecution();return this.#progressSnapshot()}
  #syncExecution(){
    if(this.#executionTick!==this.time){this.#executionTick=this.time;this.#executed=new Map();this.#executionCursor=null}
  }
  #progressSnapshot(){
    const executed=[...this.#executed.values()].sort(compareActivation).map(simCopy);
    return {cursor:this.#executionCursor?simCopy(this.#executionCursor):null,executed};
  }
  #recordExecution(t){
    this.#syncExecution();
    const identity={at:t.at,priority:t.priority,rule:t.rule,key:t.key},k=JSON.stringify([t.priority,t.rule,t.key]);
    if(!this.#executed.has(k))this.#executed.set(k,identity);
    if(!this.#executionCursor||compareActivation(identity,this.#executionCursor)>0)this.#executionCursor=identity;
  }
  #addExplicit(k,t){this.#explicit.set(k,t);let m=this.#explicitByRule.get(t.rule);if(!m)this.#explicitByRule.set(t.rule,m=new Map());m.set(t.key,t)}
  #removeExplicit(k,t){this.#explicit.delete(k);const m=this.#explicitByRule.get(t.rule);if(m){m.delete(t.key);if(!m.size)this.#explicitByRule.delete(t.rule)}}

  register({id,plan,planDelta,planDeltaSteps,execute,saveState,loadState,loaded}){this.#assertSchedulerBoundary();
    if(this.#running)throw new Error("Cannot register during advance");
    simId(id);if(this.#rules.has(id)||typeof execute!=="function"||(plan!==undefined&&typeof plan!=="function")||(planDelta!==undefined&&typeof planDelta!=="function")||(planDeltaSteps!==undefined&&typeof planDeltaSteps!=="function")||
      [plan,planDelta,planDeltaSteps].filter(x=>x!==undefined).length>1)throw new Error("Invalid activation rule");
    if((saveState===undefined)!==(loadState===undefined)||saveState!==undefined&&(typeof saveState!=="function"||typeof loadState!=="function"))throw Error("Invalid checkpoint hooks");
    if(loaded!==undefined&&typeof loaded!=="function")throw Error("Invalid restore validation hook");
    if(planDeltaSteps)planDelta=input=>drainPlanner(planDeltaSteps,input);
    this.#rules.set(id,{id,plan,planDelta,planDeltaSteps,execute,saveState,loadState,loaded,planned:new Map()});this.#dirty=true;
  }
  // Capture at a settled synchronous boundary. Providers are rebound by the
  // caller; executable closures are never serialized or evaluated from disk.
  checkpoint(){this.#assertSchedulerBoundary();
    if(this.#running)throw Error("Cannot checkpoint during advance");
    this.#refresh();this.#syncExecution();
    const rules=[];
    for(const r of this.#rules.values()){
      if((r.plan||r.planDelta)&&!r.saveState)throw Error("Planner has no checkpoint hooks: "+r.id);
      rules.push({id:r.id,mode:r.planDelta?"delta":r.plan?"snapshot":"explicit",state:r.saveState?simCopy(r.saveState()):null,planned:[...r.planned.values()].map(simCopy)});
    }
    return {format:"activation-scheduler",version:2,world:this.#world.id,time:this.time,revision:this.#world.revision,effectRevision:this.#world.effectRevision,executionProgress:this.#progressSnapshot(),rules,explicit:[...this.#explicit.values()].map(simCopy),blocked:[...this.#blocked.values()].map(simCopy)};
  }
  restoreCheckpoint(snapshot){this.#assertSchedulerBoundary();
    if(this.#running||this.#cacheRevision!==null||this.#explicit.size||this.#queue.size)throw Error("Restore requires a newly configured empty scheduler");
    const s=simCopy(snapshot);
    if(!s||typeof s!=="object"||Array.isArray(s)||s.format!=="activation-scheduler")throw Error("Scheduler checkpoint does not match world");
    if(s.version!==2){if(s.version===1)throw Error("Scheduler checkpoint version 1 lacks execution progress; ambiguous restoration state is not accepted");throw Error("Unsupported scheduler checkpoint version: "+String(s.version))}
    if(s.world!==this.#world.id||s.time!==this.time||s.revision!==this.#world.revision||s.effectRevision!==this.#world.effectRevision||!Array.isArray(s.rules)||!Array.isArray(s.explicit)||!Array.isArray(s.blocked))throw Error("Scheduler checkpoint does not match world");
    if(!s.executionProgress||typeof s.executionProgress!=="object"||Array.isArray(s.executionProgress))throw Error("Invalid scheduler execution progress");
    const seen=new Set(),keys=new Set(),blocked=new Map(),staged=[];
    const validate=(raw,rule,source,allowPast=false)=>{
      if(raw.rule!==rule||raw.source!==source)throw Error("Invalid saved task ownership");
      if(allowPast&&raw.at<this.time){simId(raw.key);simTick(raw.at);if(!Number.isSafeInteger(raw.priority))throw Error("Invalid blocked task");return raw}
      return this.#task(rule,raw,source);
    };
    for(const raw of s.blocked){
      if(!this.#rules.has(raw.rule))throw Error("Unknown blocked rule");
      const t=validate(raw,raw.rule,"planned",true),k=this.#key(t);
      if(blocked.has(k))throw Error("Duplicate blocked key");blocked.set(k,t);
    }
    for(const r of s.rules){
      const rule=this.#rules.get(r.id),mode=rule?.planDelta?"delta":rule?.plan?"snapshot":"explicit";
      if(!rule||seen.has(r.id)||mode!==r.mode||!Array.isArray(r.planned)||(mode!=="explicit"&&!rule.loadState)||(!rule.loadState&&r.state!==null)||(mode==="explicit"&&r.planned.length))throw Error("Incompatible saved rule: "+r.id);
      seen.add(r.id);const planned=new Map();
      for(const raw of r.planned){
        const k=this.#key(raw),t=validate(raw,r.id,"planned",blocked.has(k));
        if(keys.has(k))throw Error("Duplicate saved task");keys.add(k);planned.set(t.key,t);
      }
      staged.push({rule,state:r.state,planned});
    }
    if(seen.size!==this.#rules.size)throw Error("Missing saved rule");
    const progress=s.executionProgress;
    if(Object.keys(progress).length!==2||!Object.hasOwn(progress,"cursor")||!Object.hasOwn(progress,"executed")||!Array.isArray(progress.executed))throw Error("Invalid scheduler execution progress");
    const parseIdentity=(raw,label)=>{
      if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error(label);
      const fields=Object.keys(raw);
      if(fields.length!==4||!["at","priority","rule","key"].every(k=>Object.hasOwn(raw,k)))throw Error(label);
      const at=simTick(raw.at),priority=raw.priority,rule=simId(raw.rule),key=simId(raw.key);
      if(!Number.isSafeInteger(priority)||at!==this.time||!seen.has(rule))throw Error(label);
      return {at,priority,rule,key};
    };
    const executed=new Map();let previous=null;
    for(const raw of progress.executed){
      const identity=parseIdentity(raw,"Invalid scheduler execution progress identity");
      if(previous&&compareActivation(previous,identity)>=0)throw Error("Invalid scheduler execution progress order");
      previous=identity;executed.set(JSON.stringify([identity.priority,identity.rule,identity.key]),identity);
    }
    let executionCursor=null;
    if(progress.cursor!==null){
      executionCursor=parseIdentity(progress.cursor,"Invalid scheduler execution cursor");
      if(!previous||compareActivation(previous,executionCursor)!==0)throw Error("Invalid scheduler execution cursor");
    }else if(previous!==null)throw Error("Invalid scheduler execution cursor");
    const explicit=new Map();
    for(const raw of s.explicit){
      if(!seen.has(raw.rule))throw Error("Unknown explicit rule");
      const t=validate(raw,raw.rule,"explicit"),k=this.#key(t);
      if(keys.has(k)||blocked.has(k))throw Error("Duplicate saved task");keys.add(k);explicit.set(k,t);
    }
    // A dormant key may outlive its last desired task, preserving prior wake semantics.
    for(const {rule,state,planned} of staged){if(rule.loadState)rule.loadState(state);rule.planned=planned;for(const t of planned.values())if(!blocked.has(this.#key(t)))this.#put(this.#key(t),t)}
    this.#explicit=explicit;this.#explicitByRule=new Map();for(const [k,t] of explicit){const m=this.#explicitByRule.get(t.rule)??new Map();if(!this.#explicitByRule.has(t.rule))this.#explicitByRule.set(t.rule,m);m.set(t.key,t);this.#put(k,t)}
    this.#blocked=blocked;this.#executionTick=this.time;this.#executed=executed;this.#executionCursor=executionCursor;
    this.#cacheRevision=this.#world.revision;this.#effectRevision=this.#world.effectRevision;this.#dirty=false;
    for(const r of this.#rules.values())r.loaded?.();
    return this;
  }
  #task(rule,raw,source){
    const key=simId(raw.key),at=simTick(raw.at),priority=raw.priority??0;
    if(at<this.time||!Number.isSafeInteger(priority))throw new Error("Invalid activation time or priority");
    return {rule,key,at,priority,payload:simCopy(raw.payload??null),source};
  }
  #key(t){return JSON.stringify([t.rule,t.key])}
  #put(k,t){if(this.#queue.set(k,t))this.#queueStats.upserts++}
  #drop(k){if(this.#queue.remove(k))this.#queueStats.removals++}
  #mark(t){
    if(!this.#rules.get(t.rule)?.planDelta)return;
    if(!this.#revisit.has(t.rule))this.#revisit.set(t.rule,new Map());
    this.#revisit.get(t.rule).set(t.key,t);
  }
  schedule(rule,raw){this.#assertSchedulerBoundary();
    const d=this.#rules.get(rule);if(!d)throw new Error("Unknown activation rule");
    const t=this.#task(rule,raw,"explicit"),k=this.#key(t);
    if(this.#explicit.has(k))throw new Error("Duplicate explicit activation");
    if(d.planned.has(t.key))throw new Error("Duplicate activation key");
    this.#addExplicit(k,t);this.#put(k,t);this.#dirty=true;return simCopy(t);
  }
  cancel(rule,key){this.#assertSchedulerBoundary();const k=JSON.stringify([rule,key]),t=this.#explicit.get(k),removed=!!t;if(removed){this.#removeExplicit(k,t);this.#drop(k);this.#dirty=true}return removed}
  wake(rule,key){this.#assertSchedulerBoundary();if(!this.#rules.has(rule))throw new Error("Unknown activation rule");const k=JSON.stringify([rule,key]),t=this.#blocked.get(k);if(t){this.#blocked.delete(k);this.#mark(t)}this.#dirty=true;return !!t}
  #refreshNeeded(){return this.#refreshPhase!==null||this.#world.lifecyclePending===true||this.#dirty||this.#cacheRevision!==this.#world.revision}
  #deltaResult(delta,revisit){
    delta??={};
    const rawTasks=delta.upsert??[],remove=delta.remove??[];
    if(!Array.isArray(rawTasks)||!Array.isArray(remove))throw Error("Invalid activation delta");
    this.#queueStats.deltaCalls++;this.#queueStats.deltaTasks+=rawTasks.length;this.#queueStats.deltaRemovals+=remove.length;
    return {rawTasks,remove,revisit};
  }
  #readPlan(rule){
    const revisit=this.#revisit.get(rule.id)??new Map();
    if(rule.planDelta)return this.#deltaResult(rule.planDelta({world:this.#world,time:this.time,revisit:[...revisit.values()].map(simCopy)}),revisit);
    const rawTasks=rule.plan({world:this.#world,time:this.time})??[];
    if(!Array.isArray(rawTasks))throw Error("Planner must return activation array");
    this.#queueStats.legacyTasks+=rawTasks.length;
    return {rawTasks,remove:null,revisit};
  }
  #readPlannerStep(c,batch){
    if(!c.iterator){
      c.revisit=this.#revisit.get(c.rule.id)??new Map();
      c.iterator=plannerIterator(c.rule.planDeltaSteps,{world:this.#world,time:this.time,revisit:[...c.revisit.values()].map(simCopy),batch});
    }
    const n=plannerNext(c.iterator);
    if(n.done)Object.assign(c,this.#deltaResult(n.value,c.revisit));
    return n.done;
  }
  #validatePlanned(rule,tasks,raw){
    const t=this.#task(rule.id,raw,"planned"),k=this.#key(t);
    if(tasks.has(t.key)||this.#explicit.has(k))throw Error("Duplicate activation key");
    tasks.set(t.key,t);
  }
  #validateRevisit(tasks,removals,key){
    if(!tasks.has(key)&&!removals.has(key))throw Error("Delta planner did not resolve revisited key: "+key);
  }
  #applyRemoval(rule,tasks,key){
    if(tasks.has(key))return;
    if(rule.planned.delete(key))this.#drop(JSON.stringify([rule.id,key]));
  }
  #applyUpsert(rule,key,t){
    rule.planned.set(key,t);const k=this.#key(t);
    if(this.#blocked.has(k))this.#drop(k);else this.#put(k,t);
  }
  #finishRefresh(rev,effectRev){
    if(this.#queue.peek()?.at<this.time)throw Error("Activation was bypassed by external clock advancement");
    this.#cacheRevision=rev;this.#effectRevision=effectRev;this.#dirty=false;
  }
  #refresh(){
    const rev=this.#world.revision;
    if(!this.#refreshNeeded())return;
    const effectRev=this.#world.effectRevision;
    if(this.#effectRevision!==effectRev){for(const t of this.#blocked.values())this.#mark(t);this.#blocked.clear()}
    // Stage all validated deltas before changing the queue.
    const staged=[];
    for(const rule of this.#rules.values()){
      if(!rule.plan&&!rule.planDelta)continue;
      const {rawTasks,remove,revisit}=this.#readPlan(rule),tasks=new Map();
      for(const raw of rawTasks)this.#validatePlanned(rule,tasks,raw);
      const removals=new Set(remove??[...rule.planned.keys()].filter(k=>!tasks.has(k)));
      for(const k of removals)simId(k);
      if(rule.planDelta)for(const k of revisit.keys())this.#validateRevisit(tasks,removals,k);
      staged.push({rule,tasks,removals});
    }
    if(this.#world.revision!==rev)throw new Error("Planner mutated world");
    this.#queueStats.refreshes++;
    for(const {rule,tasks,removals} of staged){
      for(const key of removals)this.#applyRemoval(rule,tasks,key);
      for(const [key,t] of tasks)this.#applyUpsert(rule,key,t);
      this.#revisit.delete(rule.id);
    }
    this.#finishRefresh(rev,effectRev);
  }
  #supportsPlannerPhases(){
    return typeof this.#world.beginPlannerReconciliation==="function"&&typeof this.#world.readPlannerReconciliation==="function"&&typeof this.#world.endPlannerReconciliation==="function";
  }
  #refreshSlice(batch,admission,planBatch){
    if(!this.#supportsPlannerPhases()){this.#refresh();return {items:null,callbacks:null,providerSteps:null}}
    if(this.#refreshPhase===null){
      const rev=this.#world.revision,effectRev=this.#world.effectRevision;
      this.#world.beginPlannerReconciliation(this.#plannerToken);
      this.#refreshPhase={rev,effectRev,stage:"wake",wake:this.#effectRevision!==effectRev?this.#blocked.entries():null,
        rules:this.#rules.values(),current:null,staged:[],applyIndex:0,applying:null,failed:false};
    }
    const p=this.#refreshPhase;
    if(p.failed)throw Error("Failed planner reconciliation; restore a settled checkpoint");
    let items=0,callbacks=0,providerSteps=0;
    try{
      while(items<batch){
        if(p.stage==="wake"){
          const n=p.wake?.next();
          if(!n||n.done){p.stage="plan";continue}
          const [key,t]=n.value;this.#mark(t);this.#blocked.delete(key);items++;continue;
        }
        if(p.stage==="plan"){
          if(p.current===null){
            const n=p.rules.next();
            if(n.done){
              this.#world.readPlannerReconciliation(this.#plannerToken,()=>{if(this.#world.revision!==p.rev)throw Error("Planner mutated world")});
              this.#queueStats.refreshes++;p.stage="apply";continue;
            }
            items++;
            if(n.value.plan||n.value.planDelta)p.current={rule:n.value,stage:"callback"};
            continue;
          }
          const c=p.current;
          if(c.stage==="callback"){
            if(providerSteps)break; // One invocation or continuation step per admission.
            const resumable=!!c.rule.planDeltaSteps,first=!c.iterator;
            let done=true;
            this.#plannerReading=true;
            try{
              this.#world.readPlannerReconciliation(this.#plannerToken,()=>admission.measure((resumable?"planner-step:":"planner:")+c.rule.id,()=>{
                if(resumable)done=this.#readPlannerStep(c,planBatch);
                else Object.assign(c,this.#readPlan(c.rule));
              }));
            }finally{this.#plannerReading=false}
            items++;providerSteps++;if(first)callbacks++;
            if(!done)break;
            c.iterator=null;c.tasks=new Map();c.removals=new Set();c.taskIndex=0;c.stage="tasks";continue;
          }
          if(c.stage==="tasks"){
            if(c.taskIndex<c.rawTasks.length){this.#validatePlanned(c.rule,c.tasks,c.rawTasks[c.taskIndex++]);items++;continue}
            c.removalIterator=(c.remove??c.rule.planned.keys())[Symbol.iterator]();c.stage="removals";continue;
          }
          if(c.stage==="removals"){
            const n=c.removalIterator.next();
            if(!n.done){
              if(c.remove!==null||!c.tasks.has(n.value)){simId(n.value);c.removals.add(n.value)}
              items++;continue;
            }
            c.revisitIterator=c.rule.planDelta?c.revisit.keys():null;c.stage="revisit";continue;
          }
          const n=c.revisitIterator?.next();
          if(n&&!n.done){this.#validateRevisit(c.tasks,c.removals,n.value);items++;continue}
          p.staged.push({rule:c.rule,tasks:c.tasks,removals:c.removals});p.current=null;continue;
        }
        if(p.applying===null){
          if(p.applyIndex>=p.staged.length){
            this.#finishRefresh(p.rev,p.effectRev);
            this.#world.endPlannerReconciliation(this.#plannerToken);
            this.#refreshPhase=null;break;
          }
          const s=p.staged[p.applyIndex++];
          p.applying={...s,removalIterator:s.removals.values(),taskIterator:s.tasks.entries(),stage:"removals"};items++;continue;
        }
        const a=p.applying;
        if(a.stage==="removals"){
          const n=a.removalIterator.next();
          if(!n.done){this.#applyRemoval(a.rule,a.tasks,n.value);items++;continue}
          a.stage="tasks";continue;
        }
        const n=a.taskIterator.next();
        if(!n.done){this.#applyUpsert(a.rule,...n.value);items++;continue}
        this.#revisit.delete(a.rule.id);p.applying=null;
      }
    }catch(e){p.failed=true;throw e}
    return {items,callbacks,providerSteps};
  }
  #peekNext(){
    const activation=this.#queue.peek(),deadline=this.#world.nextLifecycleDeadline();
    if(deadline!==null&&(!activation||deadline<=activation.at))return {kind:"lifecycle",at:deadline};
    return activation?{kind:"activation",task:activation,at:activation.at}:null;
  }
  next(){this.#assertSchedulerBoundary();
    this.#refresh();
    const next=this.#peekNext();
    return next?.kind==="activation"?{kind:"activation",...simCopy(next.task)}:next;
  }
  #step(next,target,work){
    if(!next||next.at>this.time){
      const stop=next&&next.at<target?next.at:target;
      const r=this.#world.advanceLifecycle(stop);work.clockJumps++;work.exhaustions+=r.events.length;work.commits+=r.events.length;work.units++;return;
    }
    if(next.kind==="lifecycle")throw new Error("Unresolved lifecycle deadline");
    const t=this.#queue.pop(),key=this.#key(t),rule=this.#rules.get(t.rule),rev=this.#world.revision;
    const before=this.#world.eventCount;
    if(t.source==="explicit")this.#removeExplicit(key,t);else this.#mark(t);
    try{rule.execute({world:this.#world,time:this.time,activation:simCopy(t),schedule:(id,raw)=>this.schedule(id,raw),wake:(id,key)=>this.wake(id,key)});}
    catch(e){this.#dirty=true;throw e}
    this.#recordExecution(t);
    if(this.#world.revision===rev&&t.source==="planned")this.#blocked.set(key,t);
    work.commits+=this.#world.eventCount-before;work.activations++;work.units++;this.#dirty=true;
  }
  #checkCooperativeTarget(target){if(this.#cooperativeTarget!==null&&this.#cooperativeTarget!==target)throw Error("Finish the accepted cooperative target before changing logical boundary")}
  advance(target,{budget=Number.MAX_SAFE_INTEGER}={}){this.#assertSchedulerBoundary();
    target=simTick(target);
    if(target<this.time||!Number.isSafeInteger(budget)||budget<0)throw new Error("Invalid advance");
    this.#checkCooperativeTarget(target);
    if(this.#running)throw new Error("Reentrant advance");
    this.#running=true;
    const work={units:0,activations:0,clockJumps:0,exhaustions:0,commits:0,complete:false};
    try{
      while(true){
        this.#refresh();const next=this.#peekNext();
        if(this.time===target&&(!next||next.at>target)){work.complete=true;break}
        if(work.units>=budget)break;
        this.#step(next,target,work);
      }
    }finally{this.#running=false}
    if(work.complete)this.#cooperativeTarget=null;
    return {time:this.time,target,...work};
  }
  #cooperativeStep(next,target,work){
    if(typeof this.#world.advanceLifecycleSlice==="function"&&(this.#world.lifecyclePending===true||!next||next.at>this.time)){
      const stop=this.#world.lifecyclePending===true?this.time:next&&next.at<target?next.at:target;
      const r=this.#world.advanceLifecycleSlice(stop);
      work.clockJumps+=r.clockJumps;work.exhaustions+=r.commits;work.commits+=r.commits;work.lifecycleLeaves+=r.leaves;work.units++;return;
    }
    this.#step(next,target,work);
  }
  // Reconciliation and due leaves resume before any activation admission.
  // Each individual provider callback and payload remains atomic.
  advanceCooperative(target,options={},sharedAdmission=null){
    if(this.#optionalReading)throw Error("Optional work cannot access scheduler execution state");
    target=simTick(target);
    if(target<this.time)throw Error("Invalid advance");
    this.#checkCooperativeTarget(target);
    if(this.#running)throw Error("Reentrant advance");
    this.#running=true;
    try{
      const batch=options.reconcileBatch??64,planBatch=options.planBatch??32;
      if(!Number.isSafeInteger(batch)||batch<1)throw Error("Invalid reconciliation batch");
      if(!Number.isSafeInteger(planBatch)||planBatch<1)throw Error("Invalid planner batch");
      if(sharedAdmission!==null&&!(sharedAdmission instanceof WorkAdmission))throw Error("Invalid shared admission");
      const admission=sharedAdmission??new WorkAdmission(options),work={units:0,activations:0,clockJumps:0,exhaustions:0,commits:0,lifecycleLeaves:0,reconciliationItems:0,plannerCallbacks:0,plannerSteps:0,complete:false};
      this.#cooperativeTarget=target;
      let next=null,ready=false;
      while(true){
        ready=false;next=null;
        if(this.#world.lifecyclePending===true){
          if(!admission.run("lifecycle-leaf",()=>this.#cooperativeStep(null,target,work)))break;
          continue;
        }
        if(this.#refreshNeeded()){
          if(!admission.run("reconcile",()=>{
            const r=this.#refreshSlice(batch,admission,planBatch);
            work.reconciliationItems=r.items===null?null:work.reconciliationItems+r.items;
            work.plannerCallbacks=r.callbacks===null?null:work.plannerCallbacks+r.callbacks;
            work.plannerSteps=r.providerSteps===null?null:work.plannerSteps+r.providerSteps;
          }))break;
          if(this.#refreshPhase!==null)continue;
        }
        // The heap/deadline peek is read-only; no payload cloning or planning.
        next=this.#peekNext();ready=!next||next.at>this.time;
        if(ready)this.#lastSettled=this.time;
        if(ready&&this.time===target){work.complete=true;break}
        if(!admission.run(next&&next.at<=this.time?"activation":"lifecycle",()=>next?.kind==="activation"&&next.at<=this.time?
          admission.measure("activation:"+next.task.rule,()=>this.#cooperativeStep(next,target,work)):this.#cooperativeStep(next,target,work)))break;
      }
      const lifecyclePending=this.#world.lifecyclePending===true,plannerPending=this.#refreshPhase!==null,reconciled=!this.#refreshNeeded();
      const settledTime=ready?this.time:this.#lastSettled!==null&&this.#lastSettled<this.time?this.#lastSettled:null;
      if(work.complete)this.#cooperativeTarget=null;
      return {time:this.time,target,...work,settledTime,ready,reconciled,lifecyclePending,plannerPending,reconciliationPhase:this.#refreshPhase?.stage??null,
        tickDebt:target-this.time,settledTickDebt:settledTime===null?null:target-settledTime,
        pendingAtCurrent:lifecyclePending?true:reconciled?!!next&&next.at<=this.time:null,
        queuedActivations:this.#queue.size,nextDue:lifecyclePending?this.time:reconciled?next?.at??null:null,
        blockedReason:work.complete?null:admission.reason,admission:admission.report()};
    }finally{this.#running=false}
  }
}

function createMaintenanceRule({id="maintenance",region,resolver,registry,context,priority=0,minimumPressure=0}){
  if(typeof context!=="function"||typeof minimumPressure!=="number"||!Number.isFinite(minimumPressure)||minimumPressure<0||minimumPressure>1)throw new Error("Invalid maintenance context");
  const specs=registry.definitions().filter(d=>d.effect.kind==="activity"&&d.effect.restore);
  let cursor=null,leaves=new Set();const cached=new Map();
  function planLeaf(world,time,leaf,templates){
      const tasks=new Map();
      for(const r of world.ranges(leaf)){
        const t=templates.get(r.template);
        for(const d of specs){
          const req=t.lifecycle?.requirements.find(q=>q.id===d.effect.restore.requirement&&q.states.includes(r.state));
          if(!req||!req.resource)continue;
          const amount=d.effect.restore.amount;if(amount>req.capacity)continue;
          const stock=world.resource(r.region,req.resource.id);
          if(!stock||stock.unit!==req.resource.unit||stock.amount<amount*req.resource.perReserve)continue;
          const reserve=r.reserves[req.id],headroom=reserve+amount>req.capacity?reserve+amount-req.capacity:0n;
          // Earliest tick with enough headroom and the configured minimum deficit.
          const threshold=BigInt(Math.ceil(minimumPressure*1000000));
          const wanted=(req.capacity*threshold+999999n)/1000000n;
          const deficit=req.capacity-reserve,pressureWait=wanted>deficit?wanted-deficit:0n;
          const wait=headroom>pressureWait?headroom:pressureWait,delta=(wait+req.drain-1n)/req.drain;
          if(delta>=(reserve+req.drain-1n)/req.drain)continue;
          // Other active requirements may expire earlier.
          if(t.lifecycle.requirements.some(q=>q.states.includes(r.state)&&delta>=(r.reserves[q.id]+q.drain-1n)/q.drain))continue;
          const dueReserves=Object.fromEntries(t.lifecycle.requirements.filter(q=>q.states.includes(r.state)).map(q=>[q.id,r.reserves[q.id]-q.drain*delta]));
          const key=JSON.stringify([r.region,r.template,r.state,d.id,String(r.start)]),at=time+delta;
          const prior=tasks.get(key);
          if(!prior||at<prior.at)tasks.set(key,{key,at,priority,payload:{region:r.region,template:r.template,state:r.state,opportunity:d.id,reserveSignature:dueReserves}});
        }
      }
      return [...tasks.values()];
  }
  return {
    id,
    saveState:()=>({cursor,leaves:[...leaves],cached:[...cached]}),
    loadState:s=>{cursor=s.cursor;leaves=new Set(s.leaves);cached.clear();for(const [k,v] of s.cached)cached.set(k,v)},
    planDelta({world,time,revisit}){
      const changes=world.changesSince(cursor??0),initial=cursor===null,dirty=new Set(),remove=new Set(),upsert=[];
      if(initial||changes.topology){
        const nextLeaves=new Set(world.leafIds(region));
        for(const leaf of cached.keys())if(!nextLeaves.has(leaf)){for(const t of cached.get(leaf))remove.add(t.key);cached.delete(leaf)}
        for(const leaf of nextLeaves)if(!leaves.has(leaf))dirty.add(leaf);
        leaves=nextLeaves;
      }
      if(changes.global)for(const leaf of leaves)dirty.add(leaf);
      else for(const leaf of changes.regions)if(leaves.has(leaf))dirty.add(leaf);
      for(const t of revisit){remove.add(t.key);if(leaves.has(t.payload.region))dirty.add(t.payload.region)}
      if(dirty.size){
        const templates=new Map(world.templates().map(t=>[t.id,t]));
        for(const leaf of dirty){
          for(const t of cached.get(leaf)??[])remove.add(t.key);
          const tasks=planLeaf(world,time,leaf,templates);
          if(tasks.length)cached.set(leaf,tasks);else cached.delete(leaf);
          for(const t of tasks){remove.delete(t.key);upsert.push(t)}
        }
      }
      cursor=changes.cursor;
      return {upsert,remove:[...remove]};
    },
    execute({world,time,activation}){
      const p=activation.payload,s=world.summary(p.region),max=s.byTemplate[p.template]?.counts[p.state]??0n;
      if(!max)return;
      return resolver.resolve({region:p.region,template:p.template,state:p.state,maxCount:max,reserveSignature:p.reserveSignature,offers:[{id:p.opportunity}],provider:input=>context({...input,time,world})});
    }
  };
}

export { ActivationScheduler, createMaintenanceRule };
