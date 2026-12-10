import { WorkAdmission } from "./live-scheduling.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint-codec.mjs";

const clone=v=>decodeCheckpoint(encodeCheckpoint(v));
const own=(v,k)=>Object.hasOwn(v,k);
function record(v,keys,label){
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error("Invalid "+label);
  return v;
}
function text(v,label){if(typeof v!=="string"||!v.trim()||v.length>512)throw Error("Invalid "+label);return v}
function nat(v,label,max=Number.MAX_SAFE_INTEGER){if(!Number.isSafeInteger(v)||v<0||v>max)throw Error("Invalid "+label);return v}
function tick(v,label){
  if(typeof v==="number"&&!Number.isSafeInteger(v)||typeof v!=="number"&&typeof v!=="bigint"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid "+label);
  const n=BigInt(v);if(n<0n)throw Error("Invalid "+label);return n;
}
function eventId(v,max){nat(v,"event id",max);if(v===0)throw Error("Invalid event id");return v}
function basisFor(run,status){
  const r=run.status();
  return {version:1,world:status.world,branch:status.branch,scenario:r.scenario,providerVersion:r.providerVersion,throughEvent:status.eventCount};
}
function basisCheck(b,current){
  record(b,["version","world","branch","scenario","providerVersion","throughEvent"],"inquiry basis");
  for(const k of ["version","world","branch","scenario","providerVersion"])if(b[k]!==current[k])throw Error("Inquiry basis mismatch");
  nat(b.throughEvent,"event frontier",current.throughEvent);return clone(b);
}
function scopeOf(raw={}){
  const s=record(raw,["region","ordinal","kind","mechanism","role"],"inquiry scope"),out={};
  for(const k of ["region","kind","mechanism","role"])if(s[k]!==undefined)out[k]=text(s[k],k);
  if(s.ordinal!==undefined)out.ordinal=tick(s.ordinal,"ordinal");
  return out;
}
function match(o,s){
  if(s.region!==undefined&&!o.anchors.some(a=>a.region===s.region)||s.kind!==undefined&&o.kind!==s.kind||
     s.mechanism!==undefined&&o.mechanism.id!==s.mechanism)return false;
  if(s.ordinal!==undefined||s.role!==undefined)return o.roles.some(r=>(s.role===undefined||r.key===s.role)&&
     (s.ordinal===undefined||r.ranges.some(x=>x.start<=s.ordinal&&s.ordinal<x.end)));
  return true;
}

// Stateless, caller-owned continuation. A basis is an immutable event prefix,
// NOT a certificate of arbitrary as-of state, present knowledge or completeness.
class HostTemporalInquiry{
  #run;#status;#running=false;
  constructor({run,status}){this.#run=run;this.#status=status}
  basis(){const s=this.#status();if(!s.settled)throw Error("Simulation boundary is not settled");return basisFor(this.#run,s)}
  query(request,options={}){
    if(this.#running)throw Error("Reentrant temporal inquiry");
    const q=record(clone(request),["version","id","basis","mode","from","to","scope","after","eventId","role","ordinal","count","index"],"inquiry");
    if(q.version!==1)throw Error("Unsupported inquiry version");
    const id=text(q.id,"inquiry id"),mode=text(q.mode,"inquiry mode");
    const status=this.#status();
    if(!status.settled)return {version:1,id,mode,status:"blocked",blockedReason:"mandatory-debt"};
    const current=basisFor(this.#run,status),basis=basisCheck(q.basis,current);
    const maxResults=options.maxResults??64;
    nat(maxResults,"result limit",1000);if(!maxResults)throw Error("Empty result limit");
    const admission=new WorkAdmission(options);
    const base={version:1,id,mode,basis,authority:"read-only",coverage:"committed-occurrence-projection-only"};
    const report=(out)=>({...base,...out,admission:admission.report()});
    const read=(method,input)=>this.#run.queryHistoryCommitted(method,input,{throughEvent:basis.throughEvent});
    this.#running=true;
    try{
      if(mode==="committed-history"){
        if(["eventId","role","ordinal","count","index"].some(k=>own(q,k)))throw Error("Unexpected history selector");
        const from=q.from===undefined?0n:tick(q.from,"from"),to=q.to===undefined?null:tick(q.to,"to");
        if(to!==null&&to<from)throw Error("Invalid inquiry interval");
        const scope=scopeOf(q.scope),results=[];let next=nat(q.after??0,"event cursor",basis.throughEvent),complete=next===basis.throughEvent;
        while(!complete&&results.length<maxResults){
          if(!admission.run("inquiry-event",()=>{
            const o=read("occurrence",next+1);next++;
            if(to!==null&&o.at>to){complete=true;return}
            if(o.at>=from&&match(o,scope))results.push(o);
            complete=next===basis.throughEvent;
          }))break;
        }
        return report({status:complete?"complete":"partial",classification:"committed-facts",results,next,complete,
          blockedReason:complete?null:admission.reason??"result-limit",interval:{from,to},scope,
          temporalCoverage:"event-prefix-only; no as-of or future completeness claim"});
      }
      if(mode==="explain"||mode==="elaborate"){
        if(["from","to","scope","after"].some(k=>own(q,k)))throw Error("Unexpected occurrence selector");
        const root=eventId(q.eventId,basis.throughEvent);
        if(mode==="elaborate"){
          const batch=q.index!==undefined;
          if(batch&&["role","ordinal","count"].some(k=>own(q,k)))throw Error("Ambiguous elaboration selector");
          const input=batch?{eventId:root,index:tick(q.index,"batch index")}:
            {eventId:root,role:text(q.role,"role"),ordinal:tick(q.ordinal,"ordinal"),count:tick(q.count??1n,"count")};
          let value=null;
          if(admission.run("inquiry-elaboration",()=>{value=read(batch?"elaborateBatch":"elaborate",input)}))
            return report({status:"complete",classification:batch?"conditional-consistent-elaboration":"exact-participant-focus",value,complete:true});
          return report({status:"partial",value:null,complete:false,blockedReason:admission.reason});
        }
        if(["role","ordinal","count","index"].some(k=>own(q,k)))throw Error("Unexpected explanation selector");
        // Traverse only explicit earlier causal edges. The bounded frontier
        // names unresolved roots; clients can expand each as a new inquiry.
        // Never assert the recorded graph exhausts actual causal mechanisms.
        const nodes=[],queue=[root],seen=new Set(queue);let next=0;
        while(next<queue.length&&nodes.length<maxResults){
          if(!admission.run("inquiry-cause",()=>{
            const o=read("occurrence",queue[next++]);nodes.push(o);
            for(const c of o.causes)if(!seen.has(c)){seen.add(c);queue.push(c)}
          }))break;
        }
        const complete=next===queue.length;
        return report({status:complete?"complete":"partial",classification:"recorded-causal-links",eventId:root,
          nodes,frontier:queue.slice(next),complete,blockedReason:complete?null:admission.reason??"result-limit"});
      }
      if(["reconstruct","forecast","simulate-branch","advance-authority"].includes(mode))
        return report({status:"unsupported",complete:false,reason:"Use explicit authoritative demand for advance; reconstruction and forecast require dedicated providers"});
      throw Error("Unknown inquiry mode");
    }finally{this.#running=false}
  }
}
export { HostTemporalInquiry };
