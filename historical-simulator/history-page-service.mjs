import { WorkAdmission } from "./live-scheduling.mjs";
function nonnegative(v,label,allowInfinity=false){
  if(allowInfinity&&v===Infinity)return v;
  if(!Number.isSafeInteger(v)||v<0)throw Error("Invalid "+label);return v;
}
function requestKey(journal,index){
  if(journal!=="events"&&journal!=="changes")throw Error("Invalid history journal name");
  nonnegative(index,"history page index");return journal+":"+index;
}

// Optional resource maintenance, not an authoritative I/O scheduler.
// Required synchronous ledger reads remain available independently.
class HistoryPageService{
  #scheduler;#store;#capacity;#pending=new Map();#running=false;
  #totals={requested:0,rejected:0,loaded:0,skipped:0,failed:0,archived:0};
  constructor({scheduler,store=null,capacity=256}){
    if(!scheduler||typeof scheduler.readiness!=="function"||typeof scheduler.world?.historyPageInfo!=="function")throw Error("History page scheduler required");
    if(store!==null&&(typeof store.put!=="function"||typeof store.get!=="function"))throw Error("Invalid history page store");
    nonnegative(capacity,"prefetch capacity");if(capacity===0||capacity>100000)throw Error("Invalid prefetch capacity");
    this.#scheduler=scheduler;this.#store=store;this.#capacity=capacity;
  }
  status(){return {pending:this.#pending.size,capacity:this.#capacity,...this.#totals}}
  #idle(){if(this.#running)throw Error("Reentrant history maintenance")}
  requestPrefetch(journal,index){
    this.#idle();const key=requestKey(journal,index);
    if(this.#pending.has(key))return true;
    if(this.#pending.size>=this.#capacity){this.#totals.rejected++;return false}
    this.#pending.set(key,{key,journal,index});this.#totals.requested++;return true;
  }
  cancelPrefetch(journal,index){this.#idle();return this.#pending.delete(requestKey(journal,index))}
  service(options={},sharedAdmission=null){
    this.#idle();
    const maxPrefetch=nonnegative(options.prefetchPages??0,"prefetch page quota"),
      maxArchive=nonnegative(options.archivePages??0,"archive page quota"),
      maxReadBytes=nonnegative(options.maxReadBytes??Infinity,"external read byte quota",true),
      maxDecodedPages=nonnegative(options.maxDecodedPages??Infinity,"decoded page residency",true);
    if(maxArchive&&!this.#store)throw Error("Archive store required");
    if(sharedAdmission!==null&&!(sharedAdmission instanceof WorkAdmission))throw Error("Invalid shared admission");
    const admission=sharedAdmission??new WorkAdmission(options),world=this.#scheduler.world,r=this.#scheduler.readiness();
    let inspected=0,archived=0,readBytes=0,unknownReads=0,reason=null;
    const results=[];
    this.#running=true;
    try{
      if(!r.ready)reason="unsettled";
      else if(r.acceptedTarget!==null)reason="mandatory-debt";
      else{
        // One page publication includes encoding, immutable put and
        // verified read-back. The exact write size is not known upfront.
        while(archived<maxArchive){
          const stats=world.historyStorageStats();
          if(!stats.events.archivablePages&&!stats.changes.archivablePages)break;
          let failed=false;
          if(!admission.run("history-archive",()=>{
            try{
              const x=world.archiveHistory({store:this.#store,budget:1});
              archived+=x.pages;this.#totals.archived+=x.pages;
            }catch(e){failed=true;this.#totals.failed++;results.push({status:"archive-failed",error:String(e?.message??e)})}
          }))break;
          if(failed){reason="archive-failed";break}
        }
        // Finite read-byte and decoded-page limits apply to prefetch
        // only. Never claim that opaque stores or archive writes obey
        // a byte limit that the synchronous API cannot guarantee.
        while(reason===null&&inspected<maxPrefetch&&this.#pending.size){
          let blocked=false;
          if(!admission.run("history-prefetch",()=>{
            const q=this.#pending.values().next().value;
            const info=world.historyPageInfo(q.journal,q.index);
            inspected++;
            if(info&&info.kind!=="expanded"&&!info.cached&&info.cacheEnabled){
              if(info.kind==="external"&&maxReadBytes!==Infinity&&(info.externalBytes===null||info.externalBytes>maxReadBytes-readBytes)){
                reason="read-byte-budget";blocked=true;return;
              }
              const stats=world.historyStorageStats(),resident=stats.events.cachePages+stats.changes.cachePages;
              // A full target cache replaces one page, not two.
              const grows=stats[q.journal].cachePages<info.cacheLimit;
              if(resident+(grows?1:0)>maxDecodedPages){reason="decoded-page-budget";blocked=true;return}
            }
            this.#pending.delete(q.key);
            try{
              if(info?.kind==="external"&&!info.cached&&info.cacheEnabled){
                if(info.externalBytes===null)unknownReads++;else readBytes+=info.externalBytes;
              }
              const result=world.prefetchHistoryPage(q.journal,q.index);
              if(result.loaded)this.#totals.loaded++;else this.#totals.skipped++;
              results.push({...q,...result});
            }catch(e){this.#totals.failed++;results.push({...q,status:"prefetch-failed",error:String(e?.message??e)})}
          }))break;
          if(blocked)break; // retain FIFO request for explicit retry or cancellation
        }
      }
      if(reason===null&&(this.#pending.size||archived<maxArchive&&r.ready)){
        const stats=r.ready?world.historyStorageStats():null;
        if(this.#pending.size||stats&&stats.events.archivablePages+stats.changes.archivablePages>0)reason=admission.reason??"page-budget";
      }
      return {...this.status(),inspected,archivedThisSlice:archived,externalReadBytes:readBytes,unknownExternalReads:unknownReads,
        results,blockedReason:reason,admission:admission.report()};
    }finally{this.#running=false}
  }
}
export { HistoryPageService };
