import { HistoricalRun } from "./scenario.mjs";
import { LiveSimulationDriver, WorkAdmission } from "./live-scheduling.mjs";
import { HostTemporalInquiry } from "./host-temporal-inquiry.mjs";
import { HostTimelinePreview } from "./host-timeline-preview.mjs";
import { RealizationSelection } from "./realization-selection.mjs";
import { physicalAdmission, physicalIngressContracts } from "./physical-ingress.mjs";
import { traversalProvider, traversalOwnership, traversalClaims } from "./traversal-handoff.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

function hostText(v,k){if(typeof v!=="string"||!v.trim())throw Error("Invalid "+k);return v}

function hostInt(v,k){if(typeof v==="number"&&!Number.isSafeInteger(v))throw Error("Unsafe "+k);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid "+k);const n=BigInt(v);if(n<0n)throw Error("Negative "+k);return n}

function hostClone(v){return decodeCheckpoint(encodeCheckpoint(v))}
const HOST_CONTRACT_VERSION=2;
const RESTORING=Symbol("restoring host service");
const MANAGED_PHASES=["reserved","creating","active","returning"];
const MAX_RESERVATION=256;
function nativeText(v,k){if(typeof v!=="string"||!v.trim()||v.length>256)throw Error("Invalid "+k);return v}
function nativeKey(host,session,handle){return JSON.stringify([host,session,handle])}
function anchorOf(e){return {region:e.region,template:e.template,state:e.state}}
function anchorMatches(a,e){return a.region===e.region&&a.template===e.template&&a.state===e.state}
function validateAnchor(a){
  if(!a||typeof a!=="object"||Array.isArray(a)||Object.keys(a).length!==3)throw Error("Invalid realization anchor");
  return {region:nativeText(a.region,"region"),template:nativeText(a.template,"template"),state:nativeText(a.state,"state")};
}
function hostCap(v,k){if(!Number.isSafeInteger(v)||v<1)throw Error("Invalid "+k);return v}
function canonical(v){
  if(Array.isArray(v))return v.map(canonical);
  if(v!==null&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
  return v;
}
function fingerprint(v){return encodeCheckpoint(canonical(v))}
function upperBound(ids,id){let lo=0,hi=ids.length;while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(ids[mid]<=id)lo=mid+1;else hi=mid}return lo}


class HostService{
  #run;#world;#scheduler; #driver;#inquiry;#timeline; #selection;#ingress;#native=new Map();#phases={legacy:0,reserved:0,creating:0,active:0,returning:0};#leases=new Map();#byHost=new Map();#hosts=new Map();#counter=0n;#projectionRevision=0n;#cap;#hostCap;#targetCap;
  constructor({run,maxLeases=10000,maxHosts=4096,maxPendingTargets=4096,maxPreviewSessions=2,maxSelectionSessions=16,[RESTORING]:restoring=false}){
    if(!run.status().playable||!run.status().complete)throw Error("Host service requires completed playable historical run");
    this.#cap=hostCap(maxLeases,"lease cap");this.#hostCap=hostCap(maxHosts,"host cap");this.#targetCap=hostCap(maxPendingTargets,"target cap");
    this.#run=run;this.#world=run.world;this.#scheduler=run.scheduler;this.#ingress=physicalIngressContracts(run.physicalIngress??[]);
    const ready=this.#scheduler.readiness();
    if(ready.acceptedTarget!==null)throw Error("Host service cannot adopt an unfinished accepted target");
    this.#driver=new LiveSimulationDriver({scheduler:this.#scheduler,maxPendingTargets});
    this.#inquiry=new HostTemporalInquiry({run,status:()=>this.status()});
    this.#timeline=new HostTimelinePreview({run,status:()=>this.status(),capacity:maxPreviewSessions});
    this.#selection=new RealizationSelection({world:this.#world,status:()=>this.status(),leased:id=>this.#leases.has(id),capacity:maxSelectionSessions});
    if(!restoring)this.#verifyTraversalClaims();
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
      leased:this.#leases.size,realizations:{...this.#phases},maxLeases:this.#cap,projectionRevision:this.#projectionRevision,hosts:this.#hosts.size,maxHosts:this.#hostCap};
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
  selectionStart(request){return this.#selection.start(request)}
  selectionSlice(request,options={}){return this.#selection.slice(request,options)}
  selectionDrop(request){return this.#selection.drop(request)}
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
  #view(l){
    const entity=this.#world.locate(l.ordinal),v={host:l.host,token:l.token,entity};
    if(l.phase!==undefined)Object.assign(v,{realization:{phase:l.phase,anchor:{...l.anchor},anchorFidelity:"region-only",
      anchorCurrent:anchorMatches(l.anchor,entity),nativeSession:l.nativeSession??null,nativeHandle:l.nativeHandle??null,
      authority:"representation-only",observationSequence:l.observationSequence??0n,lastObservationEvent:l.lastObservationEvent??null}});
    if(l.phase!==undefined){const traversal=traversalOwnership(this.#scheduler,l.ordinal);if(traversal.length)v.traversal=traversal}
    return v;
  }
  #insertLease(l){
    const ids=this.#byHost.get(l.host)??[];
    ids.splice(upperBound(ids,l.ordinal),0,l.ordinal);this.#byHost.set(l.host,ids);this.#leases.set(l.ordinal,l);
    this.#phases[l.phase??"legacy"]++;
    if(l.nativeHandle!==undefined)this.#native.set(nativeKey(l.host,l.nativeSession,l.nativeHandle),l.ordinal);
  }
  #removeLease(l){
    const ids=this.#byHost.get(l.host);ids.splice(upperBound(ids,l.ordinal)-1,1);
    if(!ids.length)this.#byHost.delete(l.host);this.#leases.delete(l.ordinal);
    this.#phases[l.phase??"legacy"]--;
    if(l.nativeHandle!==undefined)this.#native.delete(nativeKey(l.host,l.nativeSession,l.nativeHandle));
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
  #managed(host,q,phase){
    const l=this.#lease(host,q.ordinal,q.token);
    if(!l.phase||!phase.includes(l.phase))throw Error("Invalid realization phase");
    return l;
  }
  #setPhase(l,phase){
    this.#phases[l.phase]--;this.#phases[phase]++;l.phase=phase;this.#projectionRevision++;
  }
  #nativeSession(l,q){
    if(nativeText(q.nativeSession,"native session")!==l.nativeSession)throw Error("Stale native session");
  }
  #nativeHandle(l,q){
    this.#nativeSession(l,q);
    if(nativeText(q.nativeHandle,"native handle")!==l.nativeHandle)throw Error("Stale native handle");
  }
  #reserve(host,q){
    if(!Array.isArray(q.candidates)||q.candidates.length<1||q.candidates.length>MAX_RESERVATION)throw Error("Invalid reservation batch");
    if(q.candidates.length>this.#cap-this.#leases.size)throw Error("Realization capacity exceeded");
    const seen=new Set(),grants=[],leases=[];
    for(const c of q.candidates){
      if(!c||typeof c!=="object"||Array.isArray(c)||Object.keys(c).length!==4)throw Error("Invalid reservation candidate");
      const ordinal=hostInt(c.ordinal,"ordinal"),anchor=validateAnchor({region:c.region,template:c.template,state:c.state});
      if(seen.has(ordinal)||this.#leases.has(ordinal))throw Error("Identity already reserved");
      const entity=this.#world.locate(ordinal);
      if(!anchorMatches(anchor,entity))throw Error("Stale reservation eligibility");
      const l={host,ordinal,token:String(this.#counter+BigInt(grants.length)+1n),phase:"reserved",anchor};
      seen.add(ordinal);grants.push(l);leases.push(this.#view(l));
    }
    for(const l of grants)this.#insertLease(l);
    this.#counter+=BigInt(grants.length);this.#projectionRevision++;
    return {leases,capacityRemaining:this.#cap-this.#leases.size};
  }
  #realization(host,q){
    switch(q.kind){
      case "reserve":return this.#reserve(host,q);
      case "beginSpawn":{
        const l=this.#managed(host,q,["reserved"]),session=nativeText(q.nativeSession,"native session");
        if(!anchorMatches(l.anchor,this.#world.locate(l.ordinal)))throw Error("Stale spawn anchor");
        l.nativeSession=session;this.#setPhase(l,"creating");return {lease:this.#view(l)};
      }
      case "spawnAck":{
        const l=this.#managed(host,q,["creating"]);this.#nativeSession(l,q);
        const handle=nativeText(q.nativeHandle,"native handle"),key=nativeKey(host,l.nativeSession,handle);
        if(this.#native.has(key))throw Error("Native handle already bound");
        // A successful physical creation cannot be forgotten because the
        // macro anchor changed. Retain exclusive ownership through teardown.
        const current=anchorMatches(l.anchor,this.#world.locate(l.ordinal));
        l.nativeHandle=handle;this.#native.set(key,l.ordinal);this.#setPhase(l,current?"active":"returning");
        return {lease:this.#view(l),teardownRequired:!current};
      }
      case "cancelReservation":{
        const l=this.#managed(host,q,["reserved"]);this.#removeLease(l);this.#projectionRevision++;
        return {released:l.ordinal};
      }
      case "spawnFailed":{
        const l=this.#managed(host,q,["creating"]);this.#nativeSession(l,q);
        if(q.confirmedAbsent!==true)throw Error("Confirmed native absence required");
        nativeText(q.reason,"failure reason");this.#removeLease(l);this.#projectionRevision++;
        return {released:l.ordinal};
      }
      case "reanchor":{
        const l=this.#managed(host,q,["active"]);this.#nativeHandle(l,q);
        const current=this.#world.locate(l.ordinal),anchor=validateAnchor(q.observed);
        if(q.confirmedPlacement!==true)throw Error("Confirmed native placement required");
        if(!anchorMatches(anchor,current)||l.anchor.template!==current.template||l.anchor.state!==current.state)
          throw Error("Native reanchor requires current unchanged type and state");
        if(l.anchor.region===current.region)throw Error("Native anchor is already current");
        if(traversalOwnership(this.#scheduler,l.ordinal).some(x=>x.grant))throw Error("Release traversal handoff before reanchor");
        l.anchor=anchor;this.#projectionRevision++;return {lease:this.#view(l),classification:"projection-reconciliation"};
      }
      case "beginReturn":{
        const l=this.#managed(host,q,["active"]);this.#nativeHandle(l,q);
        if(traversalOwnership(this.#scheduler,l.ordinal).some(x=>x.grant))throw Error("Release traversal handoff before return");
        this.#setPhase(l,"returning");return {lease:this.#view(l)};
      }
      case "teardownAck":{
        const l=this.#managed(host,q,["returning"]);this.#nativeHandle(l,q);
        if(q.confirmedAbsent!==true)throw Error("Confirmed native absence required");
        this.#removeLease(l);this.#projectionRevision++;return {released:l.ordinal};
      }
      default:throw Error("Unknown realization command");
    }
  }
  // One-shot physical submission. The provider owns the admitted edge;
  // macro execution remains active and settlement orders competing effects.
  physicalContracts(){return hostClone(this.#ingress)}
  #physical(host,q,s,seq){
    nativeText(host,"host");
    if(q.expectedProjectionRevision===undefined)throw Error("Physical ingress requires projection revision");
    const allowed=["host","sequence","world","branch","at","expectedRevision","expectedProjectionRevision","kind",
      "ordinal","token","nativeSession","nativeHandle","observationSequence","observed","contract","contractVersion",
      "action","disposition","to","reason","causes","evidenceRef"];
    if(Object.keys(q).some(k=>!allowed.includes(k)))throw Error("Invalid physical observation field");
    const l=this.#managed(host,q,["active"]);this.#nativeHandle(l,q);
    const obs=hostInt(q.observationSequence,"observation sequence");
    if(obs!==(l.observationSequence??0n)+1n)throw Error("Out-of-order physical observation");
    const entity=this.#world.locate(l.ordinal),observed=validateAnchor(q.observed);
    if(!anchorMatches(l.anchor,entity)||!anchorMatches(observed,entity))throw Error("Stale physical anchor");
    const contract=nativeText(q.contract,"physical contract"),contractVersion=nativeText(q.contractVersion,"physical contract version"),
      action=nativeText(q.action,"physical action"),disposition=nativeText(q.disposition,"physical disposition"),
      to=nativeText(q.to,"physical target"),reason=nativeText(q.reason,"physical reason");
    const c=physicalAdmission(this.#ingress,{host,contract,contractVersion,entity,action,disposition,to});
    const ownership=disposition==="effect"?traversalOwnership(this.#scheduler,l.ordinal):[];
    if(action==="movement"&&ownership.length)throw Error("Physical movement requires owning traversal provider");
    if(action==="lifecycle"&&ownership.some(x=>x.grant))throw Error("Release traversal handoff before physical lifecycle effect");
    const causes=q.causes??[];
    if(!Array.isArray(causes)||causes.length>64||causes.some(x=>!Number.isSafeInteger(x)||x<1||x>s.eventCount)||new Set(causes).size!==causes.length)throw Error("Invalid physical causal links");
    const evidenceRef=q.evidenceRef===undefined?null:nativeText(q.evidenceRef,"physical evidence reference");
    const evidence={kind:"physical-ingress",version:1,classification:disposition==="effect"?"accepted-external-effect":
      disposition==="reported"?"host-reported-observation":"host-reported-attempt",
      contract:c.id,contractVersion:c.version,host,world:s.world,branch:s.branch,hostSequence:seq,
      ordinal:l.ordinal,leaseToken:l.token,nativeSession:l.nativeSession,nativeHandle:l.nativeHandle,
      observationSequence:obs,observedAt:s.time,observedRevision:s.revision,observedProjectionRevision:s.projectionRevision,
      observed,action,target:to,evidenceRef,source:"trusted-host-report",validation:"scenario-admission-not-independent-physical-proof"};
    const ranges=[{start:l.ordinal,end:l.ordinal+1n}],args={expectedRevision:s.revision,template:entity.template,ranges,reason,causes,evidence};
    let event;
    if(disposition!=="effect"){
      event=this.#world.recordAssessment({...args,region:entity.region,state:entity.state,activityId:"host.physical-report.v1"});
    }else if(action==="movement"){
      // Existing journey providers own transit occupancy/reservation.
      // Only ordinary leaf transfer is admitted by this reference path.
      const source=this.#world.summary(entity.region),destination=this.#world.summary(to);
      if(source.kind==="transit"||destination.kind==="transit")throw Error("Physical ingress cannot bypass transit provider");
      event=this.#world.transferRanges({...args,from:entity.region,to,state:entity.state,movementId:"host.physical-movement.v1"});
      l.anchor={...l.anchor,region:to};
    }else{
      event=this.#world.transitionRanges({...args,from:entity.state,to});
    }
    l.observationSequence=obs;l.lastObservationEvent=event.id;
    if(disposition==="effect"&&action==="lifecycle")this.#setPhase(l,"returning");
    else this.#projectionRevision++;
    return {classification:evidence.classification,event,observationSequence:obs,
      phase:l.phase,teardownRequired:l.phase==="returning",anchor:{...l.anchor},projectionRevision:this.#projectionRevision};
  }
  #verifyTraversalClaims(){
    const seen=new Set();
    for(const {grant} of traversalClaims(this.#scheduler)){
      const o=grant.owner,l=this.#leases.get(o.ordinal);
      if(!l||l.phase!=="active"||l.host!==o.host||l.token!==o.leaseToken||l.nativeSession!==o.nativeSession||
         l.nativeHandle!==o.nativeHandle||o.world!==this.#world.id||o.branch!==this.#run.branch||seen.has(o.ordinal))
        throw Error("Traversal handoff has no matching active native lease");
      seen.add(o.ordinal);
    }
  }
  #traversal(host,q,s,seq){
    nativeText(host,"host");
    if(q.expectedProjectionRevision===undefined)throw Error("Traversal handoff requires projection revision");
    const allowed=["host","sequence","world","branch","at","expectedRevision","expectedProjectionRevision","kind",
      "ordinal","token","nativeSession","nativeHandle","provider","job","grantEvent","observed","evidenceRef"];
    if(Object.keys(q).some(k=>!allowed.includes(k)))throw Error("Invalid traversal handoff field");
    const l=this.#managed(host,q,["active"]);this.#nativeHandle(l,q);
    const provider=nativeText(q.provider,"traversal provider"),job=nativeText(q.job,"traversal job"),binding=traversalProvider(this.#scheduler,provider),
      owned=traversalOwnership(this.#scheduler,l.ordinal);
    if(!binding||owned.length!==1||owned[0].provider!==provider||owned[0].job!==job)throw Error("Traversal ownership mismatch");
    const entity=this.#world.locate(l.ordinal);
    if(q.kind!=="traversalRelease"){
      if(!anchorMatches(l.anchor,entity)||!anchorMatches(validateAnchor(q.observed),entity))throw Error("Stale physical anchor");
    }else if(q.observed!==undefined)throw Error("Release does not accept observed anchor");
    const owner={host,world:s.world,branch:s.branch,ordinal:l.ordinal,leaseToken:l.token,nativeSession:l.nativeSession,nativeHandle:l.nativeHandle};
    const input={job,owner,hostSequence:seq,evidenceRef:q.evidenceRef===undefined?null:nativeText(q.evidenceRef,"physical evidence reference")};
    let result;
    if(q.kind==="traversalHandoff"){
      if(q.grantEvent!==undefined)throw Error("Unexpected traversal grant event");
      result=binding.grant(input);
    }else{
      if(!Number.isSafeInteger(q.grantEvent)||q.grantEvent<1||q.grantEvent>s.eventCount)throw Error("Invalid traversal grant event");
      result=q.kind==="traversalArrival"?binding.arrive({...input,grantEvent:q.grantEvent}):binding.release({...input,grantEvent:q.grantEvent});
      if(q.kind==="traversalArrival")l.anchor={...l.anchor,region:result.region};
    }
    this.#projectionRevision++;
    return {...result,projectionRevision:this.#projectionRevision,anchor:{...l.anchor}};
  }
  // Native inventory is a trusted observation, not proof of absence. Report
  // dispositions without changing projection or macro state. A host must
  // quarantine orphan/duplicate handles before acknowledging teardown.
  reconcileNative({host,entries,expectedRevision,expectedTime,expectedProjectionRevision}){
    host=nativeText(host,"host");const s=this.#settled();
    if(expectedRevision!==s.revision||hostInt(expectedTime,"expected time")!==s.time||
       hostInt(expectedProjectionRevision,"projection revision")!==s.projectionRevision)throw Error("Stale native reconciliation");
    if(!Array.isArray(entries)||entries.length>MAX_RESERVATION)throw Error("Invalid reconciliation page");
    const keys=new Map(),tokens=new Map();
    const rows=entries.map(e=>{
      const ordinal=hostInt(e.ordinal,"ordinal"),token=nativeText(e.token,"token"),
        nativeSession=nativeText(e.nativeSession,"native session"),nativeHandle=nativeText(e.nativeHandle,"native handle");
      const key=nativeKey(host,nativeSession,nativeHandle);
      keys.set(key,(keys.get(key)??0)+1);tokens.set(token,(tokens.get(token)??0)+1);
      return {ordinal,token,nativeSession,nativeHandle,key};
    });
    const dispositions=rows.map(({key,...e})=>{
      const l=this.#leases.get(e.ordinal),bound=this.#native.get(key);
      let action;
      if(keys.get(key)>1||tokens.get(e.token)>1||bound!==undefined&&bound!==e.ordinal)action="quarantine-conflict";
      else if(!l||l.host!==host||l.token!==e.token)action="quarantine-orphan";
      else if(!l.phase||l.phase==="reserved"||l.nativeSession!==e.nativeSession||
        l.nativeHandle!==undefined&&l.nativeHandle!==e.nativeHandle)action="quarantine-conflict";
      else if(l.phase==="creating")action="ack-spawn";
      else if(l.phase==="returning")action="teardown-required";
      else{
        const current=this.#world.locate(l.ordinal);
        if(anchorMatches(l.anchor,current))action="retain";
        else if(l.anchor.template===current.template&&l.anchor.state===current.state&&!traversalOwnership(this.#scheduler,l.ordinal).some(x=>x.grant))
          action="reanchor-required";
        else action="teardown-required";
      }
      return {...e,action};
    });
    return {time:s.time,revision:s.revision,projectionRevision:s.projectionRevision,dispositions,
      coverage:"supplied-native-entries-only",absenceInferred:false};
  }
  // Explicit missing-handle claims, never inferred from an incomplete
  // inventory page. Return a plan; only existing sequenced commands
  // may release claims or representation ownership.
  reconcileMissing({host,entries,expectedRevision,expectedTime,expectedProjectionRevision}){
    host=nativeText(host,"host");const s=this.#settled();
    if(expectedRevision!==s.revision||hostInt(expectedTime,"expected time")!==s.time||
       hostInt(expectedProjectionRevision,"projection revision")!==s.projectionRevision)throw Error("Stale native reconciliation");
    if(!Array.isArray(entries)||entries.length>MAX_RESERVATION)throw Error("Invalid missing reconciliation page");
    const seen=new Set(),dispositions=[];
    for(const e of entries){
      if(!e||typeof e!=="object"||Array.isArray(e)||Object.keys(e).some(k=>!["ordinal","token","nativeSession","nativeHandle","confirmedAbsent"].includes(k)))throw Error("Invalid missing native entry");
      const ordinal=hostInt(e.ordinal,"ordinal"),token=nativeText(e.token,"token");
      if(seen.has(ordinal))throw Error("Duplicate missing identity");seen.add(ordinal);
      const l=this.#leases.get(ordinal);
      let action;
      if(!l||l.host!==host||l.token!==token||!l.phase)action="quarantine-conflict";
      else if((l.nativeSession??null)!==(e.nativeSession??null)||(l.nativeHandle??null)!==(e.nativeHandle??null))action="quarantine-conflict";
      else if(e.confirmedAbsent!==true)action="verify-native-absence";
      else if(l.phase==="reserved")action="cancel-reservation";
      else if(l.phase==="creating")action="ack-spawn-failure";
      else if(l.phase==="returning")action="ack-teardown";
      else if(traversalOwnership(this.#scheduler,ordinal).some(x=>x.grant))action="release-traversal-before-return";
      else action="begin-return";
      dispositions.push({ordinal,token,action});
    }
    return {time:s.time,revision:s.revision,projectionRevision:s.projectionRevision,dispositions,
      coverage:"supplied-missing-claims-only",absenceIndependentlyVerified:false};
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
    if(["reserve","beginSpawn","spawnAck","cancelReservation","spawnFailed","reanchor","beginReturn","teardownAck"].includes(q.kind)){
      nativeText(host,"host");
      if(q.expectedProjectionRevision===undefined)throw Error("Managed realization requires projection revision");
      result=this.#realization(host,q);
    }else if(q.kind==="physicalIngress")result=this.#physical(host,q,s,seq);
    else if(["traversalHandoff","traversalArrival","traversalRelease"].includes(q.kind))result=this.#traversal(host,q,s,seq);
    else switch(q.kind){
      case "acquire":result=this.#acquire(host,q);break;
      case "release":{
        const l=this.#lease(host,q.ordinal,q.token);if(l.phase)throw Error("Managed realization requires teardown protocol");this.#removeLease(l);this.#projectionRevision++;result={released:l.ordinal};break;
      }
      case "transition":{
        const l=this.#lease(host,q.ordinal,q.token);if(l.phase)throw Error("Managed representation has no causal authority");
        result={event:this.#world.transitionEntity({ordinal:l.ordinal,expectedRevision:s.revision,to:q.to,reason:hostText(q.reason,"reason"),causes:q.causes??[]})};break;
      }
      case "transfer":{
        const l=this.#lease(host,q.ordinal,q.token);if(l.phase)throw Error("Managed representation has no causal authority");
        if(traversalOwnership(this.#scheduler,l.ordinal).length)throw Error("Physical movement requires owning traversal provider");
        result={event:this.#world.transferEntity({ordinal:l.ordinal,expectedRevision:s.revision,to:q.to,reason:hostText(q.reason,"reason"),causes:q.causes??[]})};break;
      }
      default:throw Error("Unknown host command");
    }
    const receipt={host,sequence:seq,world:s.world,branch:s.branch,time:s.time,revision:this.#world.revision,result};
    this.#hosts.set(host,{sequence:seq,fingerprint:key,receipt:hostClone(receipt)});return hostClone(receipt);
  }
  #checkpointState(run){
    return {format:"host-service",version:4,run,maxLeases:this.#cap,maxHosts:this.#hostCap,maxPendingTargets:this.#targetCap,
      counter:this.#counter,projectionRevision:this.#projectionRevision,leases:hostClone([...this.#leases.values()]),hosts:hostClone([...this.#hosts])};
  }
  checkpoint(){
    this.#settled();this.#verifyTraversalClaims();return this.#checkpointState(this.#run.checkpoint());
  }
  checkpointParts(){
    this.#settled();this.#verifyTraversalClaims();
    const parts=this.#run.checkpointParts();
    return {...parts,state:this.#checkpointState(parts.state)};
  }
  static #restoreState(c,run,{maxPreviewSessions=2,maxSelectionSessions=16}={}){
    if(!c||c.format!=="host-service"||![1,2,3,4].includes(c.version)||!Array.isArray(c.leases)||!Array.isArray(c.hosts))throw Error("Invalid host checkpoint");
    const service=new HostService({run,maxLeases:c.maxLeases,
      maxHosts:c.version===1?Math.max(4096,c.hosts.length):hostCap(c.maxHosts,"saved host cap"),
      maxPendingTargets:c.version===1?4096:hostCap(c.maxPendingTargets,"saved target cap"),maxPreviewSessions,maxSelectionSessions,[RESTORING]:true});
    if(c.hosts.length>service.#hostCap)throw Error("Invalid saved host count");
    service.#counter=hostInt(c.counter,"lease counter");
    service.#projectionRevision=c.version===1?0n:hostInt(c.projectionRevision,"projection revision");
    const tokens=new Set();
    for(const l of c.leases){
      hostText(l.host,"host");const id=hostInt(l.ordinal,"ordinal"),token=hostInt(l.token,"token");
      if(!token||l.token!==String(token)||token>service.#counter||tokens.has(l.token)||service.#leases.has(id)||service.#leases.size>=service.#cap)throw Error("Invalid saved lease");
      service.#world.locate(id);tokens.add(l.token);
      const lease={host:l.host,ordinal:id,token:l.token};
      if(l.phase!==undefined){
        if(c.version<3||!MANAGED_PHASES.includes(l.phase))throw Error("Invalid saved realization phase");
        nativeText(l.host,"saved host");
        lease.phase=l.phase;lease.anchor=validateAnchor(l.anchor);
        if(l.observationSequence!==undefined){
          if(c.version!==4||!["active","returning"].includes(l.phase)||typeof l.observationSequence!=="bigint"||l.observationSequence<1n)throw Error("Invalid saved physical observation sequence");
          const id=l.lastObservationEvent;
          if(!Number.isSafeInteger(id)||id<1||id>service.#world.eventCount)throw Error("Invalid saved physical observation event");
          const event=service.#world.events(id-1,1)[0],proof=event?.evidence;
          if(proof?.kind!=="physical-ingress"||proof.version!==1||proof.world!==service.#world.id||proof.branch!==run.branch||
             proof.ordinal!==lease.ordinal||proof.leaseToken!==lease.token||proof.host!==lease.host||
             proof.nativeSession!==l.nativeSession||proof.nativeHandle!==l.nativeHandle||proof.observationSequence!==l.observationSequence||
             proof.observedAt!==event.at)throw Error("Saved physical observation evidence mismatch");
          lease.observationSequence=l.observationSequence;lease.lastObservationEvent=id;
        }else if(l.lastObservationEvent!==undefined)throw Error("Unexpected saved physical observation event");
        if(l.phase!=="reserved")lease.nativeSession=nativeText(l.nativeSession,"saved native session");
        else if(l.nativeSession!==undefined)throw Error("Unexpected saved native session");
        if(l.phase==="active"||l.phase==="returning"){
          lease.nativeHandle=nativeText(l.nativeHandle,"saved native handle");
          if(service.#native.has(nativeKey(l.host,lease.nativeSession,lease.nativeHandle)))throw Error("Duplicate saved native handle");
        }else if(l.nativeHandle!==undefined)throw Error("Unexpected saved native handle");
      }else if(l.anchor!==undefined||l.nativeSession!==undefined||l.nativeHandle!==undefined||l.observationSequence!==undefined||l.lastObservationEvent!==undefined)throw Error("Invalid legacy realization data");
      service.#insertLease(lease);
    }
    for(const [host,h] of c.hosts){
      hostText(host,"host");if(service.#hosts.has(host)||typeof h.fingerprint!=="string"||hostInt(h.sequence,"sequence")<1n||h.receipt.host!==host||h.receipt.sequence!==h.sequence||h.receipt.world!==service.#world.id||h.receipt.branch!==run.branch||h.receipt.time>service.#world.time||h.receipt.revision>service.#world.revision)throw Error("Invalid saved host receipt");
      const request=decodeCheckpoint(h.fingerprint);
      if(request.host!==host||hostInt(request.sequence,"saved request sequence")!==h.sequence)throw Error("Invalid saved request");
      service.#hosts.set(host,{...h,fingerprint:fingerprint(request)});
    }
    service.#verifyTraversalClaims();return service;
  }
  static restore({registry,checkpoint,maxPreviewSessions=2,maxSelectionSessions=16}){
    const c=hostClone(checkpoint);
    if(c?.format!=="host-service"||!c.run)throw Error("Invalid host checkpoint");
    const run=HistoricalRun.restore({registry,checkpoint:c.run});
    return HostService.#restoreState(c,run,{maxPreviewSessions,maxSelectionSessions});
  }
  // Only the small metadata/state wrapper is cloned; journal page readers
  // and immutable references remain in the H7 parts provider.
  static restoreParts({registry,parts,historyOptions,maxPreviewSessions=2,maxSelectionSessions=16}){
    const c=hostClone(parts?.state);
    if(c?.format!=="host-service"||!c.run)throw Error("Invalid host checkpoint parts");
    const run=HistoricalRun.restoreParts({registry,parts:{...parts,state:c.run},historyOptions});
    return {service:HostService.#restoreState(c,run,{maxPreviewSessions,maxSelectionSessions}),world:run.world};
  }
}

export { HostService, HOST_CONTRACT_VERSION };
