// Host policy only: no clock value enters a provider or world checkpoint.
function schedulingTick(value){
  if(typeof value==="number"&&!Number.isSafeInteger(value))throw Error("Unsafe scheduling tick");
  if(typeof value!=="bigint"&&typeof value!=="number"&&!(typeof value==="string"&&/^\d+$/.test(value)))throw Error("Invalid scheduling tick");
  const n=BigInt(value);if(n<0n)throw Error("Negative scheduling tick");return n;
}

class WorkAdmission {
  #clock; #start=null; #last=null; #limit; #quota; #used=0; #kind={};
  #maxAtomicMs=null; #overruns=0; #maxOverrunMs=0; #profile=false; #operators=new Map();
  constructor({workBudget=64,timeBudgetMs=Infinity,clock,profileOperators=false}={}){
    if(!Number.isSafeInteger(workBudget)||workBudget<0)throw Error("Invalid cooperative work budget");
    if(typeof timeBudgetMs!=="number"||Number.isNaN(timeBudgetMs)||timeBudgetMs<0)throw Error("Invalid host time budget");
    if(clock!==undefined&&typeof clock!=="function"||Number.isFinite(timeBudgetMs)&&clock===undefined)throw Error("Monotonic host clock required");
    if(typeof profileOperators!=="boolean")throw Error("Invalid operator profiling option");
    this.#profile=profileOperators;
    this.#quota=workBudget;this.#limit=timeBudgetMs;this.#clock=clock;
    if(clock!==undefined)this.#start=this.#sample();
  }
  #sample(){
    const n=this.#clock();
    if(typeof n!=="number"||!Number.isFinite(n)||this.#last!==null&&n<this.#last)throw Error("Invalid monotonic host clock");
    this.#last=n;return n;
  }
  get reason(){
    if(this.#used>=this.#quota)return "work-budget";
    if(this.#limit===0||this.#start!==null&&this.#last-this.#start>=this.#limit)return "time-budget";
    return null;
  }
  run(kind,work){
    if(this.reason)return false;
    const before=this.#clock===undefined?null:this.#sample();
    if(this.reason)return false;
    this.#used++;
    work();
    const after=this.#clock===undefined?null:this.#sample(),ms=before===null?null:after-before;
    const row=this.#kind[kind]??={count:0,elapsedMs:ms===null?null:0,maxAtomicMs:ms===null?null:0};
    row.count++;
    if(ms!==null){
      row.elapsedMs+=ms;row.maxAtomicMs=Math.max(row.maxAtomicMs,ms);
      this.#maxAtomicMs=Math.max(this.#maxAtomicMs??0,ms);
      const over=after-this.#start-this.#limit;
      if(over>0){this.#overruns++;this.#maxOverrunMs=Math.max(this.#maxOverrunMs,over)}
    }
    return true;
  }
  // Nested operator attribution; does not charge a second admission.
  measure(label,work){
    if(!this.#profile)return work();
    const start=this.#clock===undefined?null:this.#sample();
    try{return work()}finally{
      const end=this.#clock===undefined?null:this.#sample(),ms=start===null?null:end-start;
      const row=this.#operators.get(label)??{count:0,elapsedMs:ms===null?null:0,maxAtomicMs:ms===null?null:0};
      row.count++;
      if(ms!==null){row.elapsedMs+=ms;row.maxAtomicMs=Math.max(row.maxAtomicMs,ms)}
      this.#operators.set(label,row);
    }
  }
  report(){
    return {workBudget:this.#quota,admitted:this.#used,timeBudgetMs:Number.isFinite(this.#limit)?this.#limit:null,
      elapsedMs:this.#start===null?null:this.#last-this.#start,atomicOverruns:this.#overruns,maxAtomicMs:this.#maxAtomicMs,
      maxOverrunMs:this.#maxOverrunMs,byKind:Object.fromEntries(Object.entries(this.#kind).map(([k,v])=>[k,{...v}])),
      ...(this.#profile?{operators:Object.fromEntries([...this.#operators].map(([k,v])=>[k,{...v}]))}:{})};
  }
}

// One single-writer scheduler per driver; the host supplies logical demand.
// This is deliberately independent of HistoricalRun's eager archive API.
class LiveSimulationDriver {
  #scheduler; #target; #pending=new Set(); #capacity; #running=false;
  constructor({scheduler,maxPendingTargets=4096}){
    if(!scheduler||typeof scheduler.advanceCooperative!=="function")throw Error("Cooperative scheduler required");
    if(!Number.isSafeInteger(maxPendingTargets)||maxPendingTargets<1)throw Error("Invalid pending target capacity");
    this.#scheduler=scheduler;this.#target=schedulingTick(scheduler.time);this.#capacity=maxPendingTargets;
  }
  get target(){return this.#target}
  demand(){return {target:this.#target,pending:[...this.#pending],capacity:this.#capacity}}
  requestThrough(target){
    if(this.#running)throw Error("Cannot change target during live slice");
    target=schedulingTick(target);
    if(target<this.#target||target<this.#scheduler.time)throw Error("Cannot reverse requested time");
    if(target===this.#target)return target;
    if(this.#pending.size>=this.#capacity)throw Error("Pending target capacity exceeded; retain demand and retry");
    // Do not coalesce logical boundaries based on host speed. Clock jumps
    // and provider reconciliation at these boundaries are part of input.
    this.#pending.add(target);this.#target=target;return target;
  }
  slice(options={}){
    if(this.#running)throw Error("Reentrant live slice");
    this.#running=true;
    try{
      const sliceTarget=this.#pending.values().next().value??this.#target;
      const r=this.#scheduler.advanceCooperative(sliceTarget,options);
      if(r.complete)this.#pending.delete(sliceTarget);
      const complete=r.complete&&this.#pending.size===0;
      return {...r,target:this.#target,sliceTarget,sliceComplete:r.complete,complete,
        pendingTargets:this.#pending.size,targetCapacity:this.#capacity,
        tickDebt:this.#target-r.time,settledTickDebt:r.settledTime===null?null:this.#target-r.settledTime,
        blockedReason:r.complete&&!complete?"target-boundary":r.blockedReason};
    }finally{this.#running=false}
  }
}

export { WorkAdmission, LiveSimulationDriver };
