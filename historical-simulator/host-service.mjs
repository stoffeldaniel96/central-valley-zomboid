import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

function hostText(v,k){if(typeof v!=="string"||!v.trim())throw Error("Invalid "+k);return v}

function hostInt(v,k){if(typeof v==="number"&&!Number.isSafeInteger(v))throw Error("Unsafe "+k);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid "+k);const n=BigInt(v);if(n<0n)throw Error("Negative "+k);return n}

function hostClone(v){return decodeCheckpoint(encodeCheckpoint(v))}

class HostService{
  #run;#world;#scheduler;#leases=new Map();#hosts=new Map();#counter=0n;#cap;
  constructor({run,maxLeases=10000}){
    if(!run.status().playable||!run.status().complete)throw Error("Host service requires completed playable historical run");
    if(!Number.isSafeInteger(maxLeases)||maxLeases<1)throw Error("Invalid lease cap");
    this.#run=run;this.#world=run.world;this.#scheduler=run.scheduler;this.#cap=maxLeases;
  }
  status(){const next=this.#scheduler.next();return {world:this.#world.id,branch:this.#run.branch,time:this.#world.time,revision:this.#world.revision,eventCount:this.#world.eventCount,settled:!next||next.at>this.#world.time,leased:this.#leases.size,maxLeases:this.#cap}}
  #settled(){const s=this.status();if(!s.settled)throw Error("Simulation boundary is not settled");return s}
  advance({target,budget=Number.MAX_SAFE_INTEGER}){return this.#scheduler.advance(hostInt(target,"target"),{budget})}
  events({after=0,limit=1000}={}){
    const s=this.#settled();
    if(!Number.isSafeInteger(after)||after<0||after>s.eventCount||!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid event page");
    const events=this.#world.events(after).slice(0,limit),next=after+events.length;
    return {time:s.time,revision:s.revision,events,next,complete:next===s.eventCount};
  }
  #lease(host,ordinal,token){
    const id=hostInt(ordinal,"ordinal"),l=this.#leases.get(id);
    if(!l||l.host!==host||l.token!==token)throw Error("Invalid realization lease");return l;
  }
  #view(l){return {host:l.host,token:l.token,entity:this.#world.locate(l.ordinal)}}
  poll({host,after=null,limit=1000}){
    hostText(host,"host");const s=this.#settled(),cursor=after===null?-1n:hostInt(after,"cursor");
    if(!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid lease page");
    const all=[...this.#leases.values()].filter(l=>l.host===host&&l.ordinal>cursor).sort((a,b)=>a.ordinal<b.ordinal?-1:a.ordinal>b.ordinal?1:0);
    const leases=all.slice(0,limit).map(l=>this.#view(l));
    return {time:s.time,revision:s.revision,leases,next:leases.at(-1)?.entity.ordinal??after,complete:all.length<=limit};
  }
  #acquire(host,{region,template,state,limit=100}){
    hostText(region,"region");if(template!==undefined)hostText(template,"template");if(state!==undefined)hostText(state,"state");
    if(!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid acquisition limit");
    const count=Math.min(limit,this.#cap-this.#leases.size),ids=[];
    if(count>0)outer:for(const r of this.#world.ranges(region,state,template)){
      for(let id=r.start;id<r.end;id++)if(!this.#leases.has(id)){ids.push(id);if(ids.length===count)break outer}
    }
    const leases=[];
    for(const ordinal of ids){const l={host,ordinal,token:String(++this.#counter)};this.#leases.set(ordinal,l);leases.push(this.#view(l))}
    return {leases,capacityRemaining:this.#cap-this.#leases.size};
  }
  // Each host is a single logical writer with monotonically increasing sequence.
  // Retrying its latest identical request returns the original receipt.
  command(request){
    const q=hostClone(request),host=hostText(q.host,"host"),seq=hostInt(q.sequence,"sequence");
    const previous=this.#hosts.get(host),fingerprint=encodeCheckpoint(q);
    if(previous&&seq===previous.sequence){if(fingerprint!==previous.fingerprint)throw Error("Conflicting repeated host sequence");return hostClone(previous.receipt)}
    if(seq!==(previous?.sequence??0n)+1n)throw Error("Out-of-order host sequence");
    const s=this.#settled();
    if(q.world!==s.world||q.branch!==s.branch||hostInt(q.at,"command tick")!==s.time||q.expectedRevision!==s.revision)throw Error("Stale host observation");
    let result;
    switch(q.kind){
      case "acquire":result=this.#acquire(host,q);break;
      case "release":{
        const l=this.#lease(host,q.ordinal,q.token);this.#leases.delete(l.ordinal);result={released:l.ordinal};break;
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
    this.#hosts.set(host,{sequence:seq,fingerprint,receipt:hostClone(receipt)});return hostClone(receipt);
  }
  checkpoint(){
    this.#settled();
    return {format:"host-service",version:1,run:this.#run.checkpoint(),maxLeases:this.#cap,counter:this.#counter,leases:hostClone([...this.#leases.values()]),hosts:hostClone([...this.#hosts])};
  }
  static restore({registry,checkpoint}){
    const c=hostClone(checkpoint);if(!c||c.format!=="host-service"||c.version!==1||!Array.isArray(c.leases)||!Array.isArray(c.hosts))throw Error("Invalid host checkpoint");
    const run=HistoricalRun.restore({registry,checkpoint:c.run}),service=new HostService({run,maxLeases:c.maxLeases});
    service.#counter=hostInt(c.counter,"lease counter");
    const tokens=new Set();
    for(const l of c.leases){
      hostText(l.host,"host");const id=hostInt(l.ordinal,"ordinal"),token=hostInt(l.token,"token");
      if(!token||token>service.#counter||tokens.has(l.token)||service.#leases.has(id)||service.#leases.size>=service.#cap)throw Error("Invalid saved lease");
      service.#world.locate(id);tokens.add(l.token);service.#leases.set(id,{host:l.host,ordinal:id,token:l.token});
    }
    for(const [host,h] of c.hosts){
      hostText(host,"host");if(service.#hosts.has(host)||typeof h.fingerprint!=="string"||hostInt(h.sequence,"sequence")<1n||h.receipt.host!==host||h.receipt.sequence!==h.sequence||h.receipt.world!==service.#world.id||h.receipt.branch!==run.branch||h.receipt.time>service.#world.time||h.receipt.revision>service.#world.revision)throw Error("Invalid saved host receipt");
      service.#hosts.set(host,h);
    }
    return service;
  }
}

export { HostService };
