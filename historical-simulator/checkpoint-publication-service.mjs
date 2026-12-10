import { WorkAdmission } from "./live-scheduling.mjs";

const validKey=key=>typeof key==="string"&&key.trim().length>0;
const validGeneration=n=>Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER;

// Host-side publication admission. No persistence dependency in the
// simulation kernel; request, capture and publication are distinct.
// Exactly one pinned capture is retained, including on publication failure.
class CheckpointPublicationService{
  #scheduler;#capture;#publish;#capacity;#pending=new Map();#active=null;#capturing=false;
  #totals={requested:0,rejected:0,captured:0,captureFailures:0,published:0,publicationFailures:0,canceled:0,discarded:0};
  constructor({scheduler,captureParts,publishParts,capacity=4}){
    if(!scheduler||typeof scheduler.readiness!=="function"||typeof captureParts!=="function"||typeof publishParts!=="function")throw Error("Invalid checkpoint publication service");
    if(!Number.isSafeInteger(capacity)||capacity<1||capacity>100000)throw Error("Invalid checkpoint request capacity");
    this.#scheduler=scheduler;this.#capture=captureParts;this.#publish=publishParts;this.#capacity=capacity;
  }
  status(){
    const a=this.#active;
    return {capacity:this.#capacity,pending:this.#pending.size,retainedCapture:a!==null,
      active:a===null?null:{key:a.key,expectedGeneration:a.expectedGeneration,time:a.time,revision:a.revision,
        counts:{...a.counts},state:a.state,attempts:a.attempts},...this.#totals};
  }
  #idle(){if(this.#capturing)throw Error("Reentrant checkpoint capture")}
  request({key,expectedGeneration}){
    this.#idle();
    if(!validKey(key)||!validGeneration(expectedGeneration)||this.#active?.key===key||this.#pending.has(key))throw Error("Invalid or duplicate checkpoint request");
    if(this.#pending.size+(this.#active?1:0)>=this.#capacity){this.#totals.rejected++;return false}
    this.#pending.set(key,{key,expectedGeneration});this.#totals.requested++;return true;
  }
  cancel(key){
    this.#idle();if(!validKey(key))throw Error("Invalid checkpoint key");
    const removed=this.#pending.delete(key);if(removed)this.#totals.canceled++;return removed;
  }
  capture(options={},sharedAdmission=null){
    this.#idle();
    if(sharedAdmission!==null&&!(sharedAdmission instanceof WorkAdmission))throw Error("Invalid shared admission");
    const admission=sharedAdmission??new WorkAdmission(options),r=this.#scheduler.readiness();
    let captured=false,blockedReason=null,error;
    if(this.#active!==null)blockedReason="capture-retained";
    else if(!this.#pending.size)blockedReason="no-request";
    else if(!r.ready)blockedReason="unsettled";
    else if(r.acceptedTarget!==null)blockedReason="mandatory-debt";
    else{
      this.#capturing=true;
      try{
        if(!admission.run("checkpoint-capture",()=>{
          const request=this.#pending.values().next().value;
          const world=this.#scheduler.world,time=world.time,revision=world.revision;
          try{
            const parts=this.#capture();
            if(!parts||!parts.state||!parts.counts||typeof parts.readJournal!=="function"||
               !Number.isSafeInteger(parts.counts.events)||parts.counts.events<0||
               !Number.isSafeInteger(parts.counts.changes)||parts.counts.changes<0||
               typeof parts.then==="function")throw Error("Invalid synchronous checkpoint parts");
            const after=this.#scheduler.readiness();
            if(!after.ready||after.acceptedTarget!==null||world.time!==time||world.revision!==revision)throw Error("Checkpoint source changed during capture");
            this.#active={...request,time,revision,counts:{...parts.counts},parts,state:"captured",attempts:0};
            this.#pending.delete(request.key);this.#totals.captured++;captured=true;
          }catch(e){this.#totals.captureFailures++;blockedReason="capture-failed";error=String(e?.message??e)}
        }))blockedReason=admission.reason;
      }finally{this.#capturing=false}
    }
    return {...this.status(),capturedThisSlice:captured,blockedReason,...(error===undefined?{}:{error}),admission:admission.report()};
  }
  // Explicit host call, outside mandatory slices. The host controls when
  // this promise starts and supplies the actual I/O adapter.
  async publish({retry=false}={}){
    this.#idle();if(typeof retry!=="boolean")throw Error("Invalid checkpoint retry option");
    const a=this.#active;
    if(a===null)return {status:"no-capture"};
    if(a.state==="publishing")return {status:"publishing",key:a.key};
    if(a.state==="failed"&&!retry)return {status:"retry-required",key:a.key};
    a.state="publishing";a.attempts++;
    try{
      const result=await this.#publish(a.parts,{expectedGeneration:a.expectedGeneration,key:a.key});
      this.#active=null;this.#totals.published++;
      return {status:"published",key:a.key,expectedGeneration:a.expectedGeneration,result};
    }catch(e){
      a.state="failed";this.#totals.publicationFailures++;
      return {status:"failed",key:a.key,expectedGeneration:a.expectedGeneration,error:String(e?.message??e)};
    }
  }
  // No implicit recapture, retry or generation rebasing.
  discardCapture(){
    this.#idle();
    if(this.#active===null)return false;
    if(this.#active.state==="publishing")throw Error("Cannot discard an in-flight checkpoint publication");
    this.#active=null;this.#totals.discarded++;return true;
  }
}
export { CheckpointPublicationService };
