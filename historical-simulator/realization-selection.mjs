import { WorkAdmission } from "./live-scheduling.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint-codec.mjs";

const clone=v=>decodeCheckpoint(encodeCheckpoint(v));
const MAX_PAGE=256;
function label(v,k){if(typeof v!=="string"||!v.trim()||v.length>256)throw Error("Invalid "+k);return v}
function basis(s){return {world:s.world,branch:s.branch,time:s.time,revision:s.revision,projectionRevision:s.projectionRevision}}
function equal(a,b){return Object.keys(a).every(k=>a[k]===b[k])}
function page(v){if(!Number.isSafeInteger(v)||v<1||v>MAX_PAGE)throw Error("Invalid selection page limit");return v}

// Optional candidate discovery only. Never reserve an identity from an
// observation, advance a logical boundary or allocate native handles.
class RealizationSelection{
  #world;#status;#leased;#cap;#jobs=new Map();#running=false;
  constructor({world,status,leased,capacity=16}){
    if(!Number.isSafeInteger(capacity)||capacity<1||capacity>128)throw Error("Invalid selection capacity");
    this.#world=world;this.#status=status;this.#leased=leased;this.#cap=capacity;
  }
  #idle(){if(this.#running)throw Error("Reentrant selection")}
  #job(id){const j=this.#jobs.get(label(id,"selection id"));if(!j)throw Error("Unknown selection");return j}
  #view(j){return clone({id:j.id,host:j.host,basis:j.basis,scope:j.scope,phase:j.phase,scannedRanges:j.scannedRanges,checkedCandidates:j.checkedCandidates,error:j.error??null})}
  start({id,host,region,template,state}){
    this.#idle();id=label(id,"selection id");host=label(host,"host");
    const scope={region:label(region,"region"),template:label(template,"template"),state:label(state,"state")};
    const old=this.#jobs.get(id);
    if(old){if(old.host!==host||!equal(old.scope,scope))throw Error("Conflicting selection id");return this.#view(old)}
    const s=this.#status();
    if(!s.settled)return {id,status:"blocked",blockedReason:"mandatory-debt"};
    if(this.#jobs.size>=this.#cap)return {id,status:"blocked",blockedReason:"selection-capacity"};
    // Unfiltered traversal: account for irrelevant runs instead of hiding
    // their scans in a filtered generator. One underlying next() remains atomic.
    const j={id,host,scope,basis:basis(s),iter:this.#world.ranges(scope.region),range:null,next:null,
      phase:"scanning",scannedRanges:0,checkedCandidates:0n};
    this.#jobs.set(id,j);return this.#view(j);
  }
  slice({id},options={}){
    this.#idle();const j=this.#job(id),maxResults=page(options.maxResults??64),admission=new WorkAdmission(options),candidates=[];
    const out=reason=>({...this.#view(j),candidates:clone(candidates),complete:j.phase==="complete",blockedReason:reason,admission:admission.report()});
    if(j.phase!=="scanning")return out(j.phase==="stale"?"stale-basis":null);
    const s=this.#status();
    if(!s.settled)return out("mandatory-debt");
    if(!equal(j.basis,basis(s))){j.phase="stale";j.iter=null;j.range=null;return out("stale-basis")}
    this.#running=true;
    try{
      while(j.phase==="scanning"&&candidates.length<maxResults){
        if(j.range===null){
          if(!admission.run("selection-range",()=>{
            const row=j.iter.next();
            if(row.done){j.phase="complete";j.iter=null;return}
            j.scannedRanges++;
            const r=row.value;
            if(r.template===j.scope.template&&r.state===j.scope.state){j.range=r;j.next=r.start}
          }))break;
        }else if(!admission.run("selection-candidate",()=>{
          const r=j.range,id=j.next++;
          j.checkedCandidates++;
          if(!this.#leased(id))candidates.push({ordinal:id,region:r.region,template:r.template,state:r.state});
          if(j.next===r.end){j.range=null;j.next=null}
        }))break;
      }
      return out(j.phase==="complete"?null:admission.reason??"result-limit");
    }catch(e){j.phase="failed";j.error=String(e?.message??e);j.iter=null;j.range=null;return out("selection-failed")}
    finally{this.#running=false}
  }
  drop({id}){this.#idle();return {id:label(id,"selection id"),dropped:this.#jobs.delete(id)}}
}
export { RealizationSelection };
