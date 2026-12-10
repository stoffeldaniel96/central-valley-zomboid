import { WorkAdmission } from "./live-scheduling.mjs";

function quota(n,label){if(n!==Infinity&&(!Number.isSafeInteger(n)||n<0))throw Error("Invalid "+label);return n}
function journalName(name){if(!["events","changes"].includes(name))throw Error("Invalid history journal name");return name}

// Exactly one in-flight or retained transfer; host explicitly starts I/O.
// The old resident page remains authoritative until a separate admission
// installs the verified result. No promise callback mutates the world.
class AsyncHistoryPageService{
  #scheduler;#store;#active=null;#running=false;#maxCodeUnits;#maxReadBytes;
  #totals={prepared:0,transferred:0,committed:0,failed:0,stale:0,discarded:0};
  constructor({scheduler,store=null,maxCodeUnits=16*1024*1024,maxReadBytes=16*1024*1024}){
    if(!scheduler||typeof scheduler.readiness!=="function"||typeof scheduler.world?.prepareHistoryArchive!=="function")throw Error("History scheduler required");
    if(store!==null&&(typeof store.putAsync!=="function"||typeof store.getAsync!=="function"||typeof store.get!=="function"))throw Error("Async history store required");
    this.#scheduler=scheduler;this.#store=store;this.#maxCodeUnits=quota(maxCodeUnits,"transfer code units");this.#maxReadBytes=quota(maxReadBytes,"transfer read bytes");
  }
  status(){
    const a=this.#active;
    return {active:a?{kind:a.kind,journal:a.journal,index:a.capture.index,state:a.state,attempts:a.attempts,
      codeUnits:a.capture.encoded?.length??a.encoded?.length??null,externalBytes:a.capture.externalBytes??null}:null,...this.#totals};
  }
  #idle(){if(this.#running)throw Error("Reentrant history transfer")}
  #blocked(){
    const r=this.#scheduler.readiness();
    return !r.ready?"unsettled":r.acceptedTarget!==null?"mandatory-debt":null;
  }
  prepare({kind="archive",journal="events",index, ...options}={},sharedAdmission=null){
    this.#idle();journalName(journal);
    if(!["archive","prefetch"].includes(kind)||kind==="prefetch"&&(!Number.isSafeInteger(index)||index<0))throw Error("Invalid history transfer");
    if(kind==="archive"&&!this.#store)throw Error("Async archive store required");
    if(sharedAdmission!==null&&!(sharedAdmission instanceof WorkAdmission))throw Error("Invalid shared admission");
    const admission=sharedAdmission??new WorkAdmission(options),world=this.#scheduler.world;
    let reason=this.#active?"transfer-retained":this.#blocked(),prepared=false;
    if(!reason){
      this.#running=true;
      try{
        if(!admission.run("history-transfer-prepare",()=>{
          let capture;
          try{
            if(kind==="archive"){
              capture=world.prepareHistoryArchive(journal);
              if(!capture){reason="no-page";return}
              if(capture.encoded.length>this.#maxCodeUnits){world.discardHistoryTransfer(journal,capture.token);reason="capture-size-budget";return}
            }else{
              const info=world.historyPageInfo(journal,index);
              if(!info||info.kind!=="external"||info.cached||!info.cacheEnabled){reason="no-page";return}
              if(this.#maxReadBytes!==Infinity&&(info.externalBytes===null||info.externalBytes>this.#maxReadBytes)){reason="read-byte-budget";return}
              capture=world.prepareHistoryPrefetch(journal,index);
              if(!capture){reason="no-page";return}
              if(typeof capture.store.getAsync!=="function"){world.discardHistoryTransfer(journal,capture.token);reason="async-read-unavailable";return}
            }
            this.#active={kind,journal,capture,state:"prepared",attempts:0};
            this.#totals.prepared++;prepared=true;
          }catch(e){this.#totals.failed++;reason="prepare-failed";if(capture)world.discardHistoryTransfer(journal,capture.token)}
        }))reason=admission.reason;
      }finally{this.#running=false}
    }
    return {...this.status(),preparedThisSlice:prepared,blockedReason:reason,admission:admission.report()};
  }
  async transfer({retry=false}={}){
    this.#idle();if(typeof retry!=="boolean")throw Error("Invalid transfer retry");
    const a=this.#active;
    if(!a)return {status:"no-transfer"};
    if(a.state==="transferring"||a.state==="verified")return {status:a.state};
    if(a.state==="failed"&&!retry)return {status:"retry-required"};
    a.state="transferring";a.attempts++;
    try{
      if(a.kind==="archive"){
        const reference=await this.#store.putAsync(a.capture.encoded);
        const verified=await this.#store.getAsync(reference);
        if(verified!==a.capture.encoded)throw Error("Archive transfer verification mismatch");
        a.reference=reference;
      }else{
        const encoded=await a.capture.store.getAsync(a.capture.reference);
        if(typeof encoded!=="string"||encoded.length>this.#maxCodeUnits)throw Error("Prefetch transfer size budget exceeded");
        a.encoded=encoded;
      }
      a.state="verified";this.#totals.transferred++;return {status:"verified"};
    }catch(e){a.state="failed";this.#totals.failed++;return {status:"failed",error:String(e?.message??e)}}
  }
  finish(options={},sharedAdmission=null){
    this.#idle();
    if(sharedAdmission!==null&&!(sharedAdmission instanceof WorkAdmission))throw Error("Invalid shared admission");
    const admission=sharedAdmission??new WorkAdmission(options),a=this.#active,world=this.#scheduler.world;
    let reason=!a?"no-transfer":a.state!=="verified"?"transfer-"+a.state:this.#blocked(),result=null;
    if(!reason){
      this.#running=true;
      try{
        if(!admission.run("history-transfer-install",()=>{
          try{
            result=a.kind==="archive"?world.finishHistoryArchive(a.journal,a.capture.token,{store:this.#store,reference:a.reference,verifiedEncoded:a.capture.encoded}):
              world.finishHistoryPrefetch(a.journal,a.capture.token,a.encoded);
            if(result.status==="stale")this.#totals.stale++;else this.#totals.committed++;
            this.#active=null;
          }catch(e){this.#totals.failed++;a.state="failed";reason="install-failed";result={status:"failed",error:String(e?.message??e)}}
        }))reason=admission.reason;
      }finally{this.#running=false}
    }
    return {...this.status(),result,blockedReason:reason,admission:admission.report()};
  }
  discard(){
    this.#idle();const a=this.#active;
    if(!a)return false;
    if(a.state==="transferring")throw Error("Cannot discard in-flight transfer");
    // Releasing the host capture also releases its weakly keyed journal
    // metadata; no need to enter a protected world phase for cancellation.
    this.#active=null;this.#totals.discarded++;return true;
  }
}
export { AsyncHistoryPageService };
