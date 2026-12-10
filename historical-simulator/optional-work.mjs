import { WorkAdmission } from "./live-scheduling.mjs";

function keyOf(key){if(typeof key!=="string"||!key.trim())throw Error("Invalid optional key");return key}
function priorityOf(priority){if(!Number.isSafeInteger(priority))throw Error("Invalid optional priority");return priority}
function cursorOf(value){if(!Number.isSafeInteger(value)||value<0)throw Error("Invalid optional cursor");return value}
function copyBasis(basis){return {...basis}}

// Derived jobs are host-owned and deliberately absent from checkpoints.
// A step is an indivisible synchronous callback. No authoritative results
// may depend on whether an optional job ran, failed or was discarded.
class OptionalWorkQueue{
  #scheduler;#jobs=new Map();#capacity;#running=false;
  #totals={submitted:0,steps:0,completed:0,invalidated:0,canceled:0,failed:0,rejected:0};
  constructor({scheduler,capacity=256}){
    if(!scheduler||typeof scheduler.readiness!=="function"||typeof scheduler.withOptionalRead!=="function")throw Error("Optional scheduler required");
    if(!Number.isSafeInteger(capacity)||capacity<1||capacity>100000)throw Error("Invalid optional capacity");
    this.#scheduler=scheduler;this.#capacity=capacity;
  }
  status(){return {pending:this.#jobs.size,capacity:this.#capacity,...this.#totals}}
  #assertIdle(){if(this.#running)throw Error("Reentrant optional queue mutation")}
  submit({key,priority=0,basis,step}){
    this.#assertIdle();keyOf(key);priorityOf(priority);
    if(typeof step!=="function"||this.#jobs.has(key))throw Error("Invalid or duplicate optional job");
    const r=this.#scheduler.readiness(),world=this.#scheduler.world;
    if(basis===undefined){
      if(!r.ready)throw Error("Explicit optional basis required while unsettled");
      basis={kind:"revision",revision:world.revision};
    }
    if(basis?.kind==="revision"){
      cursorOf(basis.revision);basis={kind:"revision",revision:basis.revision};
      if(r.ready&&basis.revision>world.revision)throw Error("Optional basis exceeds settled revision");
    }else if(basis?.kind==="prefix"){
      cursorOf(basis.throughEvent);basis={kind:"prefix",throughEvent:basis.throughEvent};
      if(r.ready&&basis.throughEvent>world.eventCount)throw Error("Optional basis exceeds settled ledger");
    }else throw Error("Invalid optional basis");
    if(this.#jobs.size>=this.#capacity){this.#totals.rejected++;return false}
    this.#jobs.set(key,{key,priority,basis,step});this.#totals.submitted++;return true;
  }
  cancel(key){this.#assertIdle();keyOf(key);const removed=this.#jobs.delete(key);if(removed)this.#totals.canceled++;return removed}
  reprioritize(key,priority){this.#assertIdle();keyOf(key);priorityOf(priority);const job=this.#jobs.get(key);if(!job)return false;job.priority=priority;return true}
  #pick(){
    let best=null;
    for(const job of this.#jobs.values())if(best===null||job.priority>best.priority)best=job;
    return best;
  }
  service(options={},sharedAdmission=null){
    this.#assertIdle();
    const budget=options.optionalBudget??64;
    if(!Number.isSafeInteger(budget)||budget<0)throw Error("Invalid optional budget");
    if(sharedAdmission!==null&&!(sharedAdmission instanceof WorkAdmission))throw Error("Invalid shared admission");
    const admission=sharedAdmission??new WorkAdmission(options);
    const results=[],r=this.#scheduler.readiness(),world=this.#scheduler.world;
    let processed=0,reason=null;
    this.#running=true;
    try{
      if(!r.ready)reason="unsettled";
      else if(r.acceptedTarget!==null)reason="mandatory-debt";
      else while(processed<budget&&this.#jobs.size){
        // Selection/invalidation are admitted too; a zero-budget service
        // does not scan the queue or call a job.
        if(!admission.run("optional",()=>{
          const job=this.#pick(),basis=job.basis;
          processed++;
          if(basis.kind==="revision"?basis.revision!==world.revision:basis.throughEvent>world.eventCount){
            this.#jobs.delete(job.key);this.#totals.invalidated++;
            results.push({key:job.key,status:"invalidated",basis:copyBasis(basis)});return;
          }
          this.#totals.steps++;
          try{
            const result=this.#scheduler.withOptionalRead(()=>{
              let active=true;
              const end=basis.kind==="prefix"?basis.throughEvent:world.eventCount;
              const readEvents=(after,limit)=>{
                if(!active)throw Error("Optional event reader is no longer admitted");
                cursorOf(after);cursorOf(limit);
                if(limit>10000)throw Error("Optional event page too large");
                if(after>end)throw Error("Optional event cursor exceeds basis");
                return world.events(after,Math.min(limit,end-after));
              };
              try{
                const out=job.step({basis:copyBasis(basis),readEvents,...(basis.kind==="revision"?{world}:{})});
                if(!out||typeof out.done!=="boolean"||typeof out.then==="function")throw Error("Optional step must return a synchronous done flag");
                return out;
              }finally{active=false}
            });
            if(result.done){
              this.#jobs.delete(job.key);this.#totals.completed++;
              results.push({key:job.key,status:"completed",basis:copyBasis(basis),value:result.value});
            }else{
              // Rotate equal-priority jobs; higher relevance may still
              // deliberately starve lower relevance until reprioritized.
              this.#jobs.delete(job.key);this.#jobs.set(job.key,job);
            }
          }catch(e){
            this.#jobs.delete(job.key);this.#totals.failed++;
            results.push({key:job.key,status:"failed",basis:copyBasis(basis),error:String(e?.message??e)});
          }
        }))break;
      }
      if(reason===null&&this.#jobs.size)reason=admission.reason??"optional-budget";
      return {...this.status(),processed,results,blockedReason:reason,admission:admission.report()};
    }finally{this.#running=false}
  }
}
export { OptionalWorkQueue };
