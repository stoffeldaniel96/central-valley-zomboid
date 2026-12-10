import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { planBatches, realizeBatch } from "./history-batches.mjs";
import { WorkAdmission } from "./live-scheduling.mjs";
import { projectOccurrence, historicalHooks, historicalContract, hookFacts } from "./history-model.mjs";

const clone=v=>decodeCheckpoint(encodeCheckpoint(v));
const nonempty=(v,label)=>{if(typeof v!=="string"||!v.trim())throw Error("Invalid "+label);return v};
const integer=(v,label)=>{if(typeof v!=="bigint"||v<0n)throw Error("Invalid "+label);return v};
const page=(after,limit)=>{if(!Number.isSafeInteger(after)||after<0||!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid history page")};
class HistoricalArchive{
  #world;#branch;#contract;#globalHooks=[];#regionalHooks=new Map();#hookCandidates=0;#contractVerified=false;#elaborations=new Map();#byHook=new Map();#sites=new Map();#settled;#ready;#optionalReady;#cursor=0;#queryPrefix=false;#maxResidue=Infinity;#capacityBlocked=false;
  #residue=[];#regions=new Map();#siteEntries=new Map();#byId=new Map();#presentSites=new Map();
  constructor({world,branch="root",hooks=[],sites=[],elaborations=[],isSettled=()=>true,isReady=null,isOptionalReady=null,maxResidue=Infinity}){
    if(!world||typeof world.events!=="function"||typeof isSettled!=="function"||isReady!==null&&typeof isReady!=="function"||isOptionalReady!==null&&typeof isOptionalReady!=="function")throw Error("Invalid historical world");
    this.#world=world;this.#branch=nonempty(branch,"branch");this.#settled=isSettled;this.#ready=isReady;this.#optionalReady=isOptionalReady??isReady;
    this.#maxResidue=this.#residueLimit(maxResidue);
    const contract=historicalContract({hooks,sites,elaborations});this.#contract=contract;
    for(const r of contract.elaborations)this.#elaborations.set(r.interaction,r);
    for(const s of contract.sites){
      world.summary(s.region); // Validate the declared baseline region.
      this.#sites.set(s.id,s);
    }
    for(const [order,h] of contract.hooks.entries()){
      this.#byHook.set(h.id,h);
      const entry={order,hook:h};
      if(h.site===undefined)this.#globalHooks.push(entry);
      else{
        const region=this.#sites.get(h.site).region;
        if(!this.#regionalHooks.has(region))this.#regionalHooks.set(region,[]);
        this.#regionalHooks.get(region).push(entry);
      }
    }
  }
  #candidates(o){
    const entries=[...this.#globalHooks];
    for(const region of new Set(o.anchors.map(a=>a.region)))entries.push(...(this.#regionalHooks.get(region)??[]));
    entries.sort((a,b)=>a.order-b.order);
    return entries.map(e=>e.hook);
  }
  stats(){return {events:this.#cursor,residue:this.#residue.length,sites:this.#sites.size,hooks:this.#byHook.size,hookCandidates:this.#hookCandidates}}
  get cursor(){return this.#cursor}
  #residueLimit(value){
    if(value!==Infinity&&(!Number.isSafeInteger(value)||value<0))throw Error("Invalid derived residue capacity");
    return value;
  }
  residency(){return {maxResidue:Number.isFinite(this.#maxResidue)?this.#maxResidue:null,residue:this.#residue.length,
    indexedThrough:this.cursor,capacityBlocked:this.#capacityBlocked}}
  configureResidency({maxResidue=this.#maxResidue,release=false}={}){
    maxResidue=this.#residueLimit(maxResidue);
    if(typeof release!=="boolean"||this.#queryPrefix)throw Error("Invalid archive residency change");
    this.#maxResidue=maxResidue;
    if(release||this.#residue.length>maxResidue){
      this.#residue=[];this.#regions=new Map();this.#siteEntries=new Map();this.#byId=new Map();this.#presentSites=new Map();
      this.#cursor=0;this.#hookCandidates=0;
    }
    this.#capacityBlocked=false;return this.residency();
  }
  sync(){
    if(!this.#queryPrefix){
      const r=this.syncPage({budget:Number.MAX_SAFE_INTEGER});
      if(!r.complete)throw Error("Historical index capacity exceeded; use bounded scan or increase capacity");
    }
    return {world:this.#world.id,branch:this.#branch,events:this.cursor,residue:this.#residue.length,sites:this.#sites.size};
  }
  // Explicit incremental catch-up; compatibility queries still use sync().
  // The budget is committed occurrences, not hooks or wall-clock time.
  syncPage({budget=1024}={}){
    if(!Number.isSafeInteger(budget)||budget<0)throw Error("Invalid historical index budget");
    if(!this.#settled())throw Error("Historical archive requires settled boundary");
    return this.#syncRange(budget,this.#world.eventCount);
  }
  // The live readiness predicate must be cheap and must never refresh a
  // planner. The legacy isSettled callback is not used by these methods.
  readiness(){
    if(this.#ready===null||!this.#ready())return {ready:false,indexedThrough:this.cursor,target:null,remaining:null,indexComplete:false};
    const count=this.#world.eventCount;
    if(count<this.cursor)throw Error("Historical ledger rewound");
    return {ready:true,indexedThrough:this.cursor,target:count,remaining:count-this.cursor,indexComplete:count===this.cursor,
      revision:this.#world.revision,time:this.#world.time};
  }
  syncReadyPage({budget=1,throughEvent}={}){
    if(!Number.isSafeInteger(budget)||budget<0||throughEvent!==undefined&&(!Number.isSafeInteger(throughEvent)||throughEvent<0))throw Error("Invalid historical index budget or target");
    const state=this.readiness();
    if(!state.ready)return {...state,processed:0,complete:false,blockedReason:"unsettled"};
    const goal=throughEvent??state.target;
    if(goal>state.target)throw Error("Historical index target exceeds settled ledger");
    const r=this.#syncRange(budget,Math.max(this.cursor,goal));
    return {...this.readiness(),processed:r.processed,throughEvent:goal,complete:this.cursor>=goal,blockedReason:r.blockedReason??null};
  }
  // Query a known indexed prefix without any implicit catch-up. Present-day
  // availability requires the complete current index, not a stale prefix.
  queryReady(method,input,{allowPrefix=false}={}){
    const prefixMethods=["occurrence","occurrences","elaborate","partitionRole","elaborateBatch","partitionBatches","causalTrace","sites","discover","trace"];
    if(!prefixMethods.includes(method)&&!["available","residueState"].includes(method))throw Error("Invalid live historical query");
    if(typeof allowPrefix!=="boolean"||this.#queryPrefix)throw Error("Invalid live historical query mode");
    const state=this.readiness();
    if(!state.ready)return {...state,status:"unsettled",value:null};
    if(!state.indexComplete&&(!allowPrefix||!prefixMethods.includes(method)))return {...state,status:"index-lag",value:null};
    // A query for an unindexed identity must not masquerade as nonexistent.
    if(!state.indexComplete&&(["occurrence","elaborate","partitionRole","elaborateBatch","partitionBatches","causalTrace"].includes(method))){
      const id=method==="occurrence"?input:input?.eventId;
      if(Number.isSafeInteger(id)&&id>this.cursor&&id<=state.target)return {...state,status:"index-lag",value:null};
    }
    // A residue identity may belong to an unindexed occurrence.
    if(!state.indexComplete&&method==="trace"&&!this.#byId.has(input?.id))return {...state,status:"index-lag",value:null};
    if(!state.indexComplete&&((method==="occurrences"&&input?.after>this.cursor)||(method==="discover"&&input?.after>this.#residue.length)))return {...state,status:"index-lag",value:null};
    this.#queryPrefix=true;
    try{return {...state,status:state.indexComplete?"ready":"prefix",value:this[method](input)}}
    finally{this.#queryPrefix=false}
  }
  #syncRange(budget,count){
    const start=this.cursor;
    if(count<start)throw Error("Historical ledger rewound");
    const target=start+Math.min(budget,count-start);
    if(target>start&&this.#capacityBlocked)return {world:this.#world.id,branch:this.#branch,cursor:start,processed:0,
      target:count,complete:false,residue:this.#residue.length,sites:this.#sites.size,blockedReason:"index-capacity"};
    while(this.cursor<target){
      const size=Math.min(1024,target-this.cursor),events=this.#world.events(this.cursor,size);
      if(events.length!==size)throw Error("Incomplete authoritative historical page");
      for(const event of events){
        if(event.id!==this.cursor+1)throw Error("Noncontiguous historical ledger");
        const {records,candidates}=this.#recordProjection(event);
        if(records.length>this.#maxResidue-this.#residue.length){
          this.#capacityBlocked=true;
          return {world:this.#world.id,branch:this.#branch,cursor:this.cursor,processed:this.cursor-start,
            target:count,complete:false,residue:this.#residue.length,sites:this.#sites.size,blockedReason:"index-capacity"};
        }
        // Only publish availability and counters once projection succeeds.
        if(event.kind==="residue-change")this.#applyAvailability(event);
        this.#hookCandidates+=candidates.length;
        // Index compact references, not duplicate event payloads. Rebuild the
        // fact from the immutable ledger on retrieval.
        for(const r of records){
          r.sequence=this.#residue.length+1;this.#residue.push(r);this.#byId.set(r.id,r);
          if(!this.#regions.has(r.region))this.#regions.set(r.region,[]);
          this.#regions.get(r.region).push(r);
          if(r.site!==undefined){
            if(!this.#siteEntries.has(r.site))this.#siteEntries.set(r.site,[]);
            this.#siteEntries.get(r.site).push(r);this.#present(r.site).set(r.id,r);
          }
        }
        this.#cursor++;this.#capacityBlocked=false;
      }
    }
    return {world:this.#world.id,branch:this.#branch,cursor:this.cursor,processed:this.cursor-start,
      target:count,complete:this.cursor===count,residue:this.#residue.length,sites:this.#sites.size};
  }
  #recordProjection(event){
    const o=this.#project(event),records=[];
    const candidates=this.#candidates(o);
    for(const h of candidates){
      const site=h.site===undefined?null:this.#sites.get(h.site);
      for(const [index,p] of hookFacts(o,h).entries()){
        if(site&&site.region!==p.region)continue;
        records.push({id:JSON.stringify([event.id,h.id,index]),eventId:event.id,at:event.at,hook:h.id,
          kind:h.kind,region:p.region,facet:h.facet,index,
          representation:site?"authored-record":"logical",...(site?{site:site.id}:{})});
      }
    }
    return {o,records,candidates};
  }
  // A host-owned cursor over an immutable event prefix. No index growth;
  // each step emits a bounded page. Availability is revision-pinned.
  beginScan({mode="discover",site,region,kind,after=0,through,throughEvent}={}){
    if(!["discover","available"].includes(mode)||site===undefined&&region===undefined)throw Error("Invalid historical scan");
    if(site!==undefined&&!this.#sites.has(site))throw Error("Unknown historical site");
    if(region!==undefined)nonempty(region,"scan region");
    if(kind!==undefined)nonempty(kind,"residue kind");
    page(after,1);
    if(through!==undefined){if(mode!=="discover")throw Error("Availability scan cannot use historical tick");integer(through,"discovery tick")}
    const initial=this.readiness();
    if(!initial.ready)throw Error("Historical scan requires settled boundary");
    const goal=throughEvent??initial.target;
    if(!Number.isSafeInteger(goal)||goal<0||goal>initial.target||mode==="available"&&goal!==initial.target)throw Error("Invalid historical scan prefix");
    let eventCursor=0,offset=0,sequence=0,complete=goal===0,invalidated=false,running=false;
    const basis=Object.freeze({mode,throughEvent:goal,...(mode==="available"?{revision:initial.revision,time:initial.time}:{})});
    const status=()=>({basis:{...basis},scannedThrough:eventCursor,sequence,complete,invalidated});
    const step=(options={},sharedAdmission=null)=>{
      if(running)throw Error("Reentrant historical scan");
      const maxResults=options.maxResults??64;
      page(0,maxResults);
      if(sharedAdmission!==null&&!(sharedAdmission instanceof WorkAdmission))throw Error("Invalid shared admission");
      const admission=sharedAdmission??new WorkAdmission(options),current=this.readiness(),residue=[];
      let processed=0,reason=null,error;
      running=true;
      try{
        if(invalidated)reason="invalidated";
        else if(!current.ready)reason="unsettled";
        else if(mode==="available"&&current.revision!==basis.revision){invalidated=true;reason="invalidated"}
        else if(current.target<goal){invalidated=true;reason="ledger-rewound"}
        else if(!this.#optionalReady?.())reason="mandatory-debt";
        else while(!complete&&residue.length<maxResults){
          if(!admission.run("history-scan",()=>{
            try{
              if(mode==="available")this.#bound();
              const event=this.#world.events(eventCursor,1)[0];
              if(!event||event.id!==eventCursor+1)throw Error("Incomplete historical scan event");
              if(through!==undefined&&event.at>through){complete=true;return}
              const {o,records}=this.#recordProjection(event);
              let nextOffset=offset,nextSequence=sequence;const emitted=[];
              for(;nextOffset<records.length;nextOffset++){
                const r=records[nextOffset];r.sequence=++nextSequence;
                if(r.sequence<=after||kind!==undefined&&kind!==r.kind)continue;
                if(mode==="discover"){
                  if(site!==undefined&&site!==r.site||region!==undefined&&region!==r.region)continue;
                  emitted.push(this.#view(r,o));
                }else{
                  if(r.site===undefined)continue;
                  const state=this.#world.residueState(r.id),currentSite=state.site===null?null:this.#sites.get(state.site);
                  if(state.status!=="available"||!currentSite||site!==undefined&&site!==state.site||region!==undefined&&region!==currentSite.region)continue;
                  emitted.push({...this.#view(r,o),availability:state,currentRegion:currentSite.region});
                }
                if(residue.length+emitted.length===maxResults){nextOffset++;break}
              }
              // Publish scan progress only after the entire admitted step succeeds.
              residue.push(...emitted);sequence=nextSequence;offset=nextOffset;processed++;
              if(offset===records.length){eventCursor++;offset=0;complete=eventCursor===goal}
            }catch(e){reason="scan-failed";error=String(e?.message??e)}
          }))break;
          if(reason)break;
        }
        if(!complete&&!reason)reason=residue.length===maxResults?"result-budget":admission.reason;
        return {...status(),processed,residue:this.#scope({residue}).residue,blockedReason:reason,
          ...(error===undefined?{}:{error}),admission:admission.report()};
      }finally{running=false}
    };
    return Object.freeze({status,step});
  }
  #present(site){if(!this.#presentSites.has(site))this.#presentSites.set(site,new Map());return this.#presentSites.get(site)}
  #applyAvailability(event){
    const r=this.#byId.get(event.recordId);
    // A read-only archive may use a subset of the world contract. Only its
    // own matching records participate in this derived current-site index.
    if(!r)return;
    if(event.before.site!==null)this.#present(event.before.site).delete(r.id);
    if(event.after.site!==null&&this.#sites.has(event.after.site))this.#present(event.after.site).set(r.id,r);
  }
  #bound(){
    if(this.#contractVerified)return;
    const bound=this.#world.historyContract();
    if(!bound||encodeCheckpoint(bound)!==encodeCheckpoint(this.#contract))throw Error("Archive does not match authoritative residue contract");
    this.#contractVerified=true;
  }
  #scope(value){return clone({world:this.#world.id,branch:this.#branch,...value})}
  #project(event){
    const o=projectOccurrence(event),rule=o.kind==="interaction"?this.#elaborations.get(o.mechanism.id):null;
    if(rule)o.elaboration=planBatches(o,rule);
    return o;
  }
  #get(eventId){
    if(!Number.isSafeInteger(eventId)||eventId<1||eventId>this.cursor)throw Error("Unknown historical occurrence");
    return this.#project(this.#world.events(eventId-1,1)[0]);
  }
  #view(r,o){
    const p=hookFacts(o,this.#byHook.get(r.hook))[r.index];
    if(!p||p.region!==r.region)throw Error("Historical residue reference mismatch");
    const {index,...meta}=r;
    return {...meta,fact:p.fact};
  }
  // Exact pinned ledger reads do not require building the residue index.
  // Keep the same projection and elaboration rules as the eager archive.
  queryCommitted(method,input,{throughEvent}={}){
    const state=this.readiness();
    if(!state.ready||!this.#optionalReady?.())throw Error("Committed query requires settled boundary without mandatory debt");
    if(!Number.isSafeInteger(throughEvent)||throughEvent<0||throughEvent>state.target)throw Error("Invalid committed query prefix");
    const id=method==="occurrence"?input:input?.eventId;
    if(!Number.isSafeInteger(id)||id<1||id>throughEvent)throw Error("Occurrence exceeds committed prefix");
    if(!["occurrence","elaborate","elaborateBatch"].includes(method))throw Error("Invalid committed query method");
    const event=this.#world.events(id-1,1)[0];
    if(!event||event.id!==id)throw Error("Missing committed occurrence");
    const o=this.#project(event);
    if(method==="occurrence")return this.#scope(o);
    if(method==="elaborateBatch")return this.#scope(realizeBatch(o,input.index));
    return this.#scope(this.#focusRequest(o,input));
  }
  occurrence(eventId){this.sync();return this.#scope(this.#get(eventId))}
  occurrences({after=0,limit=1000}={}){
    page(after,limit);this.sync();if(after>this.cursor)throw Error("Invalid occurrence cursor");
    const occurrences=this.#world.events(after,Math.min(limit,this.cursor-after)).map(e=>this.#project(e)),next=after+occurrences.length;
    return this.#scope({occurrences,next,complete:next===this.cursor});
  }
  #focus(o,p,r,start,end){
    const range={...r,start,end};
    // Only role-specific effects can be narrowed. Aggregate stock quantities
    // and other roles are not divided or assigned by inference.
    const effects=o.effects.filter(e=>e.role===p.key).map(e=>{
      if(e.ranges){
        if(!e.ranges.some(q=>q.start<=start&&end<=q.end))throw Error("Role effect mismatch");
        return {...e,ranges:[range]};
      }
      if(e.kind==="reserve")return {...e,totalRestored:e.perEntity*(end-start)};
      return e;
    });
    return {eventId:o.eventId,at:o.at,kind:o.kind,mechanism:o.mechanism,role:p.key,region:p.region,
      range,effects,classification:"participant-focus",causes:o.causes};
  }
  // Refine a known occurrence only inside one actual historical range. This
  // does not create an event, imply a pairwise encounter, allocate an identity,
  // divide aggregate stock consumption, or consult present location.
  #focusRequest(o,{role,ordinal,count=1n}){
    const start=integer(ordinal,"ordinal"),n=integer(count,"count");
    if(!n)throw Error("Empty historical elaboration");
    const p=o.roles.find(r=>r.key===role),r=p?.ranges.find(r=>r.start<=start&&start+n<=r.end);
    if(!r)throw Error("Elaboration exceeds historical role range");
    return this.#focus(o,p,r,start,start+n);
  }
  elaborate(input){
    this.sync();return this.#scope(this.#focusRequest(this.#get(input.eventId),input));
  }
  // Lazily partition even enormous cohorts into bounded, disjoint focuses.
  // The continuation cursor is the exclusive end of the last emitted range.
  partitionRole({eventId,role,maximum=1n,from=0n,limit=1000}){
    page(0,limit);integer(maximum,"maximum");integer(from,"from");
    if(!maximum)throw Error("Empty elaboration batch");
    this.sync();const o=this.#get(eventId),p=o.roles.find(r=>r.key===role);
    if(!p)throw Error("Unknown historical role");
    const focuses=[];let next=from,complete=true;
    outer:for(const r of p.ranges){
      let start=r.start>from?r.start:from;
      while(start<r.end){
        if(focuses.length===limit){complete=false;break outer}
        const end=start+maximum<r.end?start+maximum:r.end;
        focuses.push(this.#focus(o,p,r,start,end));next=end;start=end;
      }
    }
    return this.#scope({focuses,next,complete,total:p.ranges.reduce((s,r)=>s+r.end-r.start,0n)});
  }
  // A deterministic consistent assignment, not an independently committed event.
  elaborateBatch({eventId,index}){this.sync();return this.#scope(realizeBatch(this.#get(eventId),index))}
  partitionBatches({eventId,from=0n,limit=1000}){
    page(0,limit);integer(from,"batch cursor");this.sync();const o=this.#get(eventId),p=o.elaboration;
    if(!p||p.status!=="ready")throw Error("No consistent batch elaboration");
    if(from>p.batches)throw Error("Invalid batch cursor");
    const batches=[];let next=from;
    while(next<p.batches&&batches.length<limit)batches.push(realizeBatch(o,next++));
    return this.#scope({batches,next,complete:next===p.batches,total:p.batches});
  }
  // Only explicitly committed edges are traversed. A truncated graph exposes
  // the unexplored frontier rather than claiming causal completeness.
  causalTrace({eventId,limit=1000}){
    page(0,limit);this.sync();this.#get(eventId);
    const queue=[eventId],seen=new Set(queue),nodes=[];
    let i=0;
    while(i<queue.length&&nodes.length<limit){
      const o=this.#get(queue[i++]);nodes.push(o);
      for(const cause of o.causes)if(!seen.has(cause)){seen.add(cause);queue.push(cause)}
    }
    return this.#scope({eventId,nodes,frontier:queue.slice(i),complete:i===queue.length});
  }
  sites({region}={}){
    if(region!==undefined)nonempty(region,"site region");
    this.sync();return this.#scope({sites:[...this.#sites.values()].filter(s=>region===undefined||s.region===region)});
  }
  // Region is an exact historical anchor, not the entity's current region.
  // Site is an explicitly authored recording feature. Cursor is a global
  // residue sequence, valid across append-only refreshes.
  discover({region,site,kind,after=0,limit=1000,through}={}){
    if(region===undefined&&site===undefined)throw Error("Discovery requires region or site");
    if(region!==undefined)nonempty(region,"discovery region");
    if(site!==undefined&&!this.#sites.has(site))throw Error("Unknown historical site");
    page(after,limit);if(kind!==undefined)nonempty(kind,"residue kind");
    if(through!==undefined)integer(through,"discovery tick");
    this.sync();if(after>this.#residue.length)throw Error("Invalid residue cursor");
    const entries=(site===undefined?this.#regions.get(region):this.#siteEntries.get(site))??[];
    let lo=0,hi=entries.length;
    while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(entries[mid].sequence<=after)lo=mid+1;else hi=mid}
    const matches=[];let next=after,complete=true,lastId=null,o=null;
    for(let i=lo;i<entries.length;i++){
      const r=entries[i];if(through!==undefined&&r.at>through)break;
      if(region!==undefined&&r.region!==region||kind!==undefined&&r.kind!==kind)continue;
      if(matches.length===limit){complete=false;break}
      if(lastId!==r.eventId){o=this.#get(r.eventId);lastId=r.eventId}
      matches.push(this.#view(r,o));next=r.sequence;
    }
    return this.#scope({residue:matches,next,complete});
  }
  // Present-day discovery is distinct from immutable historical provenance.
  // Page against a pinned world revision so moves/loss cannot silently cause
  // omissions or duplication between successive pages.
  available({site,region,kind,after=0,limit=1000,expectedRevision}={}){
    if(site===undefined&&region===undefined)throw Error("Availability requires site or region");
    if(site!==undefined&&!this.#sites.has(site))throw Error("Unknown historical site");
    if(region!==undefined)nonempty(region,"availability region");
    if(kind!==undefined)nonempty(kind,"residue kind");
    page(after,limit);this.#bound();this.sync();
    const revision=this.#world.revision;
    if(after>0&&expectedRevision===undefined||expectedRevision!==undefined&&expectedRevision!==revision)throw Error("Stale availability page");
    const sites=site===undefined?[...this.#sites.values()].filter(s=>s.region===region):[this.#sites.get(site)].filter(s=>region===undefined||s.region===region);
    const entries=sites.flatMap(s=>[...this.#present(s.id).values()]).filter(r=>r.sequence>after&&(kind===undefined||r.kind===kind)).sort((a,b)=>a.sequence-b.sequence);
    const residue=entries.slice(0,limit).map(r=>{
      const state=this.#world.residueState(r.id);
      if(state.status!=="available"||state.site===null)throw Error("Residue availability index mismatch");
      return {...this.#view(r,this.#get(r.eventId)),availability:state,currentRegion:this.#sites.get(state.site).region};
    });
    return this.#scope({time:this.#world.time,revision,residue,next:residue.at(-1)?.sequence??after,complete:entries.length<=limit});
  }
  residueState(id){this.#bound();this.sync();return this.#scope({id,availability:this.#world.residueState(id)})}
  changeResidue(request){this.#bound();this.sync();const event=this.#world.commitResidueChange(request);return this.#scope({event})}
  trace({region,site,id}){
    if(region===undefined&&site===undefined)throw Error("Trace requires region or site");
    if(region!==undefined)nonempty(region,"discovery region");
    if(site!==undefined&&!this.#sites.has(site))throw Error("Unknown historical site");
    nonempty(id,"residue id");this.sync();
    const r=this.#byId.get(id);
    if(!r||region!==undefined&&r.region!==region||site!==undefined&&r.site!==site)throw Error("Unknown historical residue");
    const o=this.#get(r.eventId);
    return this.#scope({residue:this.#view(r,o),occurrence:o});
  }
}

export { HistoricalArchive, historicalHooks, historicalContract, projectOccurrence };
