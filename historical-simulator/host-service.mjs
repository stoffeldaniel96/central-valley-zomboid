import { HistoricalRun } from "./scenario.mjs";
import { LiveSimulationDriver, WorkAdmission } from "./live-scheduling.mjs";
import { HostTemporalInquiry } from "./host-temporal-inquiry.mjs";
import { HostTimelinePreview } from "./host-timeline-preview.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

function hostText(v,k){if(typeof v!=="string"||!v.trim())throw Error("Invalid "+k);return v}

function hostInt(v,k){if(typeof v==="number"&&!Number.isSafeInteger(v))throw Error("Unsafe "+k);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid "+k);const n=BigInt(v);if(n<0n)throw Error("Negative "+k);return n}

function hostClone(v){return decodeCheckpoint(encodeCheckpoint(v))}
const HOST_CONTRACT_VERSION=2;
function hostCap(v,k){if(!Number.isSafeInteger(v)||v<1)throw Error("Invalid "+k);return v}
function canonical(v){
  if(Array.isArray(v))return v.map(canonical);
  if(v!==null&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
  return v;
}
function fingerprint(v){return encodeCheckpoint(canonical(v))}
function upperBound(ids,id){let lo=0,hi=ids.length;while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(ids[mid]<=id)lo=mid+1;else hi=mid}return lo}


class HostService{
  #run;#world;#scheduler;#driver;#inquiry;#timeline;#leases=new Map();#byHost=new Map();#hosts=new Map();#counter=0n;#projectionRevision=0n;#cap;#hostCap;#targetCap;
  constructor({run,maxLeases=10000,maxHosts=4096,maxPendingTargets=4096,maxPreviewSessions=2}){
    if(!run.status().playable||!run.status().complete)throw Error("Host service requires completed playable historical run");
    this.#cap=hostCap(maxLeases,"lease cap");this.#hostCap=hostCap(maxHosts,"host cap");this.#targetCap=hostCap(maxPendingTargets,"target cap");
    this.#run=run;this.#world=run.world;this.#scheduler=run.scheduler;
    const ready=this.#scheduler.readiness();
    if(ready.acceptedTarget!==null)throw Error("Host service cannot adopt an unfinished accepted target");
    this.#driver=new LiveSimulationDriver({scheduler:this.#scheduler,maxPendingTargets});
    this.#inquiry=new HostTemporalInquiry({run,status:()=>this.status()});
    this.#timeline=new HostTimelinePreview({run,status:()=>this.status(),capacity:maxPreviewSessions});
  }
  // Only fully drained, reconciled boundaries authorize host reads and ingress.
  // processingTime is diagnostic, never a revision or event cursor.
  status(){
    const r=this.#scheduler.readiness(),d=this.#driver.demand();
    const settled=r.ready&&r.acceptedTarget===null&&d.pending.length===0;
    return {contractVersion:HOST_CONTRACT_VERSION,world:this.#world.id,branch:this.#run.branch,
      time:settled?r.time:null,revision:settled?this.#world.revision:null,eventCount:settled?this.#world.eventCount:null,
      settled,processingTime:r.time,ready:r.ready,reconciled:r.reconciled,lifecyclePending:r.lifecyclePending,plannerPending:r.plannerPending,
      acceptedTarget:r.acceptedTarget,target:d.target,pendingTargets:d.pending.length,targetCapacity:d.capacity,tickDebt:d.target-r.time,
      leased:this.#leases.size,maxLeases:this.#cap,projectionRevision:this.#projectionRevision,hosts:this.#hosts.size,maxHosts:this.#hostCap};
  }
  #settled(){const s=this.status();if(!s.settled)throw Error("Simulation boundary is not settled");return s}
  inquiryBasis(){return this.#inquiry.basis()}
  inquiry(request,options={}){return this.#inquiry.query(request,options)}
  timelineBasis(){return this.#timeline.basis()}
  previewStart(request,options={}){return this.#timeline.start(request,options)}
  previewStatus(request){return this.#timeline.status(request)}
  previewSlice(request,options={}){return this.#timeline.slice(request,options)}
  previewFrames(request){return this.#timeline.frames(request)}
  previewDrop(request){return this.#timeline.drop(request)}
  demand(){return this.#driver.demand()}
  requestThrough(target){
    const at=hostInt(target,"target"),r=this.#scheduler.readiness(),d=this.#driver.demand();
    // An implicit same-tick reconciliation slice has no queued driver
    // target. Finish it before accepting a new boundary.
    if(r.acceptedTarget!==null&&!d.pending.length&&at>d.target)throw Error("Finish current settlement before accepting new demand");
    this.#driver.requestThrough(at);return this.demand();
  }
  slice(options={}){return this.#driver.slice(options)}
  // Legacy convenience: same ordered driver, not eager scheduler execution.
  // The unbounded default is for offline callers, not a game frame.
  advance({target,budget=Number.MAX_SAFE_INTEGER,...options}){
    const policy={...options,workBudget:options.workBudget??budget};
    // Validate policy before accepting demand. Do not sample a user clock twice.
    new WorkAdmission({...policy,clock:typeof policy.clock==="function"?()=>0:policy.clock});
    for(const k of ["reconcileBatch","planBatch"])if(policy[k]!==undefined)hostCap(policy[k],k);
    this.requestThrough(target);return this.slice(policy);
  }
  events({after=0,limit=1000,through}={}){
    const s=this.#settled();through??=s.eventCount;
    if(!Number.isSafeInteger(through)||through<0||through>s.eventCount||!Number.isSafeInteger(after)||after<0||after>through||!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid event page");
    const events=after===through?[]:this.#world.events(after,Math.min(limit,through-after)),next=after+events.length;
    return {time:s.time,revision:s.revision,events,next,through,complete:next===through};
  }
  #lease(host,ordinal,token){
    const id=hostInt(ordinal,"ordinal"),l=this.#leases.get(id);
    if(!l||l.host!==host||l.token!==token)throw Error("Invalid realization lease");return l;
  }
  #view(l){return {host:l.host,token:l.token,entity:this.#world.locate(l.ordinal)}}
  #insertLease(l){
    const ids=this.#byHost.get(l.host)??[];
    ids.splice(upperBound(ids,l.ordinal),0,l.ordinal);this.#byHost.set(l.host,ids);this.#leases.set(l.ordinal,l);
  }
  #removeLease(l){
    const ids=this.#byHost.get(l.host);ids.splice(upperBound(ids,l.ordinal)-1,1);
    if(!ids.length)this.#byHost.delete(l.host);this.#leases.delete(l.ordinal);
  }
  poll({host,after=null,limit=1000,expectedRevision,expectedTime,expectedProjectionRevision}){
    hostText(host,"host");const s=this.#settled(),cursor=after===null?-1n:hostInt(after,"cursor");
    if(!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid lease page");
    if(expectedRevision!==undefined&&expectedRevision!==s.revision||
       expectedTime!==undefined&&hostInt(expectedTime,"expected time")!==s.time||
       expectedProjectionRevision!==undefined&&hostInt(expectedProjectionRevision,"projection revision")!==s.projectionRevision)throw Error("Stale lease page");
    const ids=this.#byHost.get(host)??[],start=upperBound(ids,cursor);
    const leases=ids.slice(start,start+limit).map(id=>this.#view(this.#leases.get(id)));
    return {time:s.time,revision:s.revision,projectionRevision:s.projectionRevision,leases,next:leases.at(-1)?.entity.ordinal??after,complete:start+leases.length===ids.length};
  }
  receipt({host,sequence}){
    hostText(host,"host");const latest=this.#hosts.get(host);
    if(!latest)return {status:"unknown-host",latestSequence:0n,receipt:null};
    const seq=sequence===undefined?latest.sequence:hostInt(sequence,"sequence");
    return {status:seq===latest.sequence?"retained":seq<latest.sequence?"retired":"not-accepted",
      latestSequence:latest.sequence,receipt:seq===latest.sequence?hostClone(latest.receipt):null};
  }
  #acquire(host,{region,template,state,limit=100}){
    hostText(region,"region");if(template!==undefined)hostText(template,"template");if(state!==undefined)hostText(state,"state");
    if(!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid acquisition limit");
    const count=Math.min(limit,this.#cap-this.#leases.size),ids=[];
    if(count>0)outer:for(const r of this.#world.ranges(region,state,template)){
      for(let id=r.start;id<r.end;id++)if(!this.#leases.has(id)){ids.push(id);if(ids.length===count)break outer}
    }
    const grants=ids.map((ordinal,i)=>({host,ordinal,token:String(this.#counter+BigInt(i)+1n)}));
    const leases=grants.map(l=>this.#view(l));
    for(const l of grants)this.#insertLease(l);
    this.#counter+=BigInt(grants.length);if(grants.length)this.#projectionRevision++;
    return {leases,capacityRemaining:this.#cap-this.#leases.size};
  }
  // Each host is a single logical writer with monotonically increasing sequence.
  // Retrying its latest identical request returns the original receipt.
  command(request){
    const q=hostClone(request),host=hostText(q.host,"host"),seq=hostInt(q.sequence,"sequence");
    const previous=this.#hosts.get(host),key=fingerprint(q);
    if(previous&&seq===previous.sequence){if(key!==previous.fingerprint)throw Error("Conflicting repeated host sequence");return hostClone(previous.receipt)}
    if(seq!==(previous?.sequence??0n)+1n)throw Error("Out-of-order host sequence");
    if(!previous&&this.#hosts.size>=this.#hostCap)throw Error("Host receipt capacity exceeded");
    const s=this.#settled();
    if(q.world!==s.world||q.branch!==s.branch||hostInt(q.at,"command tick")!==s.time||q.expectedRevision!==s.revision||
       q.expectedProjectionRevision!==undefined&&hostInt(q.expectedProjectionRevision,"projection revision")!==s.projectionRevision)throw Error("Stale host observation");
    let result;
    switch(q.kind){
      case "acquire":result=this.#acquire(host,q);break;
      case "release":{
        const l=this.#lease(host,q.ordinal,q.token);this.#removeLease(l);this.#projectionRevision++;result={released:l.ordinal};break;
      }
      case "transition":{
        const l=this.#lease(host,q.ordinal,q.token);
        result={event:this.#world.transitionEntity({ordinal:l.ordinal,expectedRevision:s.revision,to:q.to,reason:hostText(q.reason,"reason"),causes:q.causes??[]})};break;
      }
      case "transfer":{
        const l=this.#lease(host,q.ordinal,q.token);
        result={event:this.#world.transferEntity({ordinal:l.ordinal,expectedRevision:s.revision,to:q.to,reason:hostText(q.reason,"reason"),causes:q.causes??[]})};break;
      }
      default:throw Error("Unknown host command");
    }
    const receipt={host,sequence:seq,world:s.world,branch:s.branch,time:s.time,revision:this.#world.revision,result};
    this.#hosts.set(host,{sequence:seq,fingerprint:key,receipt:hostClone(receipt)});return hostClone(receipt);
  }
  checkpoint(){
    this.#settled();
    return {format:"host-service",version:2,run:this.#run.checkpoint(),maxLeases:this.#cap,maxHosts:this.#hostCap,maxPendingTargets:this.#targetCap,
      counter:this.#counter,projectionRevision:this.#projectionRevision,leases:hostClone([...this.#leases.values()]),hosts:hostClone([...this.#hosts])};
  }
  static restore({registry,checkpoint,maxPreviewSessions=2}){
    const c=hostClone(checkpoint);if(!c||c.format!=="host-service"||![1,2].includes(c.version)||!Array.isArray(c.leases)||!Array.isArray(c.hosts))throw Error("Invalid host checkpoint");
    const run=HistoricalRun.restore({registry,checkpoint:c.run}),service=new HostService({run,maxLeases:c.maxLeases,
      maxHosts:c.version===1?Math.max(4096,c.hosts.length):hostCap(c.maxHosts,"saved host cap"),
      maxPendingTargets:c.version===1?4096:hostCap(c.maxPendingTargets,"saved target cap"),maxPreviewSessions});
    if(c.hosts.length>service.#hostCap)throw Error("Invalid saved host count");
    service.#counter=hostInt(c.counter,"lease counter");
    service.#projectionRevision=c.version===1?0n:hostInt(c.projectionRevision,"projection revision");
    const tokens=new Set();
    for(const l of c.leases){
      hostText(l.host,"host");const id=hostInt(l.ordinal,"ordinal"),token=hostInt(l.token,"token");
      if(!token||l.token!==String(token)||token>service.#counter||tokens.has(l.token)||service.#leases.has(id)||service.#leases.size>=service.#cap)throw Error("Invalid saved lease");
      service.#world.locate(id);tokens.add(l.token);service.#insertLease({host:l.host,ordinal:id,token:l.token});
    }
    for(const [host,h] of c.hosts){
      hostText(host,"host");if(service.#hosts.has(host)||typeof h.fingerprint!=="string"||hostInt(h.sequence,"sequence")<1n||h.receipt.host!==host||h.receipt.sequence!==h.sequence||h.receipt.world!==service.#world.id||h.receipt.branch!==run.branch||h.receipt.time>service.#world.time||h.receipt.revision>service.#world.revision)throw Error("Invalid saved host receipt");
      const request=decodeCheckpoint(h.fingerprint);
      if(request.host!==host||hostInt(request.sequence,"saved request sequence")!==h.sequence)throw Error("Invalid saved request");
      service.#hosts.set(host,{...h,fingerprint:fingerprint(request)});
    }
    return service;
  }
}

export { HostService, HOST_CONTRACT_VERSION };
