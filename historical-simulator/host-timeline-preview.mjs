import { WorkAdmission } from "./live-scheduling.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint-codec.mjs";

const clone=v=>decodeCheckpoint(encodeCheckpoint(v));
const VERSION=1,MAX_FRAMES=64,MAX_REGIONS=8,MAX_ORDINALS=16,MAX_SIGNALS=64,MAX_REQUEST_UNITS=65536;
function fields(v,keys,label){
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error("Invalid "+label);
  return v;
}
function text(v,k){if(typeof v!=="string"||!v.trim()||v.length>256)throw Error("Invalid "+k);return v}
function nat(v,k,max=Number.MAX_SAFE_INTEGER){if(!Number.isSafeInteger(v)||v<0||v>max)throw Error("Invalid "+k);return v}
function tick(v,k){
  if(typeof v==="number"&&!Number.isSafeInteger(v)||typeof v!=="number"&&typeof v!=="bigint"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid "+k);
  const n=BigInt(v);if(n<0n)throw Error("Invalid "+k);return n;
}
function list(v,max,k){if(!Array.isArray(v)||v.length>max)throw Error("Invalid "+k);return v}
function unique(v,k){if(new Set(v).size!==v.length)throw Error("Duplicate "+k);return v}
function head(run,status){
  const r=run.status();
  return {version:VERSION,world:status.world,branch:status.branch,scenario:r.scenario,providerVersion:r.providerVersion,
    time:status.time,revision:status.revision,eventCount:status.eventCount};
}
function normalizeBasis(v){
  fields(v,["version","world","branch","scenario","providerVersion","time","revision","eventCount"],"timeline basis");
  if(v.version!==VERSION)throw Error("Unsupported timeline basis version");
  return {version:VERSION,world:text(v.world,"world"),branch:text(v.branch,"branch"),scenario:text(v.scenario,"scenario"),
    providerVersion:text(v.providerVersion,"provider version"),time:tick(v.time,"basis time"),
    revision:nat(v.revision,"basis revision"),eventCount:nat(v.eventCount,"basis event count")};
}
function sameBasis(a,b){return Object.keys(a).every(k=>a[k]===b[k])}
function requestOf(raw){
  const encoded=encodeCheckpoint(raw);
  if(encoded.length>MAX_REQUEST_UNITS)throw Error("Preview request too large");
  const q=fields(decodeCheckpoint(encoded),["version","id","basis","boundaries","signals","scope"],"preview request");
  if(q.version!==VERSION)throw Error("Unsupported preview version");
  const id=text(q.id,"preview id"),basis=normalizeBasis(q.basis);
  const boundaries=list(q.boundaries,MAX_FRAMES,"preview boundaries").map(v=>tick(v,"preview boundary"));
  if(!boundaries.length||boundaries[0]<basis.time||boundaries.some((at,i)=>i>0&&at<=boundaries[i-1]))throw Error("Preview boundaries must be strictly ordered from basis");
  const end=boundaries.at(-1);
  const signals=list(q.signals??[],MAX_SIGNALS,"preview signals").map(v=>{
    fields(v,["rule","key","at","priority","payload"],"preview signal");
    const at=tick(v.at,"signal time"),priority=v.priority??0;
    if(at<basis.time||at>end||!Number.isSafeInteger(priority))throw Error("Invalid preview signal boundary or priority");
    return {rule:text(v.rule,"signal rule"),key:text(v.key,"signal key"),at,priority,payload:v.payload??null};
  });
  const scope=fields(q.scope??{},["regions","ordinals"],"preview scope");
  const regions=unique(list(scope.regions??[],MAX_REGIONS,"preview regions").map(v=>text(v,"region")),"region");
  const ordinals=unique(list(scope.ordinals??[],MAX_ORDINALS,"preview ordinals").map(v=>tick(v,"ordinal")),"ordinal");
  return {version:VERSION,id,basis,boundaries,signals,scope:{regions,ordinals}};
}
function validateSlice(options){
  // Validate before touching the branch. Do not sample the real host clock twice.
  new WorkAdmission({...options,clock:typeof options.clock==="function"?()=>0:options.clock});
  for(const k of ["planBatch","reconcileBatch"])if(options[k]!==undefined&&(!Number.isSafeInteger(options[k])||options[k]<1))throw Error("Invalid "+k);
}

// Optional, isolated render windows. The caller declares logical boundaries;
// sampling/scrubbing published frames never inserts scheduler boundaries.
// Frames contain selected projections, not a second authoritative world.
class HostTimelinePreview{
  #run;#status;#capacity;#sessions=new Map();#running=false;
  constructor({run,status,capacity=2}){
    if(!Number.isSafeInteger(capacity)||capacity<1||capacity>16)throw Error("Invalid preview capacity");
    this.#run=run;this.#status=status;this.#capacity=capacity;
  }
  #idle(){if(this.#running)throw Error("Reentrant timeline preview")}
  #get(id){const p=this.#sessions.get(text(id,"preview id"));if(!p)throw Error("Unknown preview");return p}
  basis(){
    const s=this.#status();if(!s.settled)throw Error("Simulation boundary is not settled");
    return head(this.#run,s);
  }
  #view(p){
    const s=this.#status(),liveRelation=!s.settled?"unsettled":sameBasis(p.request.basis,head(this.#run,s))?"current":"stale";
    return clone({version:VERSION,id:p.request.id,authority:"conditional-branch",basis:p.request.basis,branch:p.child.branch,
      interval:{from:p.request.boundaries[0],to:p.request.boundaries.at(-1)},boundaries:p.request.boundaries,scope:p.request.scope,
      phase:p.phase,liveRelation,renderedFrames:p.frames.length,totalFrames:p.request.boundaries.length,
      renderedThrough:p.frames.at(-1)?.time??null,diagnosticProcessingTime:p.child.world.time,
      complete:p.phase==="complete",error:p.error??null});
  }
  start(raw,options={}){
    this.#idle();
    const request=requestOf(raw),fingerprint=encodeCheckpoint(request),previous=this.#sessions.get(request.id);
    if(previous){
      if(previous.fingerprint!==fingerprint)throw Error("Conflicting preview id");
      return this.#view(previous);
    }
    const status=this.#status();
    if(!status.settled)return {version:VERSION,id:request.id,status:"blocked",blockedReason:"mandatory-debt"};
    if(!sameBasis(request.basis,head(this.#run,status)))throw Error("Stale preview basis");
    if(this.#sessions.size>=this.#capacity)return {version:VERSION,id:request.id,status:"blocked",blockedReason:"preview-capacity"};
    const admission=new WorkAdmission(options);
    this.#running=true;
    try{
      let p=null;
      if(admission.run("preview-fork",()=>{
        // The branch label is local to this optional session and carries the
        // pinned parent coordinates. Do not reuse logical request ids.
        const b=request.basis,branch=JSON.stringify(["host-preview-v1",b.branch,String(b.time),b.revision,b.eventCount,request.id]);
        const stages=request.boundaries.map((at,i)=>({id:"preview-frame-"+i,at}));
        const child=this.#run.fork({branch,stages,signals:request.signals,paged:true});
        p={request,fingerprint,child,frames:[],phase:"simulate",capture:null};
        this.#sessions.set(request.id,p);
      }))return {...this.#view(p),admission:admission.report()};
      return {version:VERSION,id:request.id,status:"blocked",blockedReason:admission.reason,admission:admission.report()};
    }finally{this.#running=false}
  }
  status({id}){return this.#view(this.#get(id))}
  slice({id},options={}){
    this.#idle();const p=this.#get(id);
    if(p.phase==="complete"||p.phase==="failed")return this.#view(p);
    if(!this.#status().settled)return {...this.#view(p),blockedReason:"mandatory-debt"};
    validateSlice(options);
    this.#running=true;
    try{
      if(p.phase==="simulate"){
        const result=p.child.advanceCooperative(options);
        if(result.work.complete){
          p.phase="capture";p.capture={regions:[],entities:[],cursor:0};
        }
        // Do not expose the scheduler's partial state as a rendered frame.
        return {...this.#view(p),blockedReason:result.work.blockedReason,admission:result.work.admission};
      }
      const admission=new WorkAdmission(options),scope=p.request.scope,c=p.capture,w=p.child.world;
      const ready=p.child.scheduler.readiness(),index=p.frames.length,at=p.request.boundaries[index];
      if(!ready.ready||ready.acceptedTarget!==null||w.time!==at)throw Error("Preview capture lost settled frame boundary");
      while(p.phase==="capture"){
        if(!admission.run("preview-frame",()=>{
          if(c.cursor<scope.regions.length){
            const region=scope.regions[c.cursor++];
            c.regions.push({region,summary:w.summary(region)});return;
          }
          const i=c.cursor-scope.regions.length;
          if(i<scope.ordinals.length){
            const ordinal=scope.ordinals[i];c.cursor++;
            c.entities.push(ordinal<w.total?{ordinal,status:"allocated",entity:w.locate(ordinal)}:
              {ordinal,status:"not-allocated-at-frame",entity:null});return;
          }
          // Commit the entire projection only after all selectors succeed.
          p.frames.push(clone({index,time:at,revision:w.revision,eventCount:w.eventCount,
            population:w.total,regions:c.regions,entities:c.entities}));
          p.capture=null;p.phase=p.frames.length===p.request.boundaries.length?"complete":"simulate";
        }))break;
      }
      return {...this.#view(p),blockedReason:p.phase==="capture"?admission.reason:null,admission:admission.report()};
    }catch(e){
      // A failed optional branch cannot affect the live world. Retain
      // previously published frames; discard the failed partial capture.
      p.capture=null;p.phase="failed";p.error=String(e?.message??e);
      return this.#view(p);
    }finally{this.#running=false}
  }
  frames({id,after=0,limit=64}){
    const p=this.#get(id);
    nat(after,"frame cursor",p.frames.length);nat(limit,"frame page limit",MAX_FRAMES);if(!limit)throw Error("Empty frame page");
    const frames=p.frames.slice(after,after+limit),next=after+frames.length;
    const view=this.#view(p);
    return {...view,frames:clone(frames),next,complete:view.complete&&next===p.frames.length,
      bufferedComplete:next===p.frames.length};
  }
  drop({id}){this.#idle();return {id:text(id,"preview id"),dropped:this.#sessions.delete(id)}}
}
export { HostTimelinePreview };
