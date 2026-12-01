// H1 reference kernel. No host/game dependencies.

class MinHeap {
  constructor(){this.items=[]}
  peek(){return this.items[0]}
  push(v){const a=this.items;let i=a.length;a.push(v);while(i){const p=(i-1)>>1;if(MinHeap.compare(a[p],v)<=0)break;a[i]=a[p];i=p}a[i]=v}
  pop(){const a=this.items;if(!a.length)return;const first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&MinHeap.compare(a[j+1],a[j])<0)j++;if(MinHeap.compare(last,a[j])<=0)break;a[i]=a[j];i=j}a[i]=last}return first}
  static compare(a,b){return a.at-b.at||a.seq-b.seq}
}

const STATES=["living","infected","reanimated","deceased","destroyed"];

const TRANSITIONS={"living":["infected","deceased"],"infected":["reanimated","deceased"],"reanimated":["destroyed"],"deceased":["reanimated","destroyed"],"destroyed":[]};

function requireText(value,label){if(typeof value!=="string"||!value.trim())throw new Error("Invalid "+label);return value}

function requireInt(value,label,min=0){if(!Number.isSafeInteger(value)||value<min)throw new Error("Invalid "+label);return value}

class Simulator {
  #people=new Map(); #regions=new Map(); #queue=new MinHeap(); #pending=new Set(); #leases=new Map(); #ledger=[]; #sequence=0; #time=0;
  get time(){return this.#time}
  addCitizen({id,region,state="living"}){
    requireText(id,"id");requireText(region,"region");
    if(!STATES.includes(state)||this.#people.has(id))throw new Error("Invalid or duplicate citizen");
    if(this.#time!==0||this.#sequence!==0||this.#leases.size)throw new Error("Population bootstrap is closed");
    const p={id,region,state,version:0};this.#people.set(id,p);this.#index(p);return {...p};
  }
  #index(p){if(!this.#regions.has(p.region))this.#regions.set(p.region,new Set());this.#regions.get(p.region).add(p.id)}
  citizen(id){const p=this.#people.get(id);if(!p)throw new Error("Unknown citizen");return {...p}}
  population(region){const counts=Object.fromEntries(STATES.map(s=>[s,0]));for(const id of this.#regions.get(region)??[]){counts[this.#people.get(id).state]++}return {region,total:Object.values(counts).reduce((a,b)=>a+b,0),counts}}
  #validate(p,change){if(!change||typeof change!=="object"||Array.isArray(change))throw new Error("Invalid change");if(Object.keys(change).some(k=>k!=="state"&&k!=="region"))throw new Error("Unknown change field");if(change.region!==undefined)requireText(change.region,"region");if(change.state!==undefined&&change.state!==p.state&&!TRANSITIONS[p.state].includes(change.state))throw new Error("Invalid state transition");if((change.state??p.state)===p.state&&(change.region??p.region)===p.region)throw new Error("Empty change");if(p.state==="destroyed")throw new Error("Destroyed citizen cannot change")}
  #reason(reason,causes){requireText(reason,"reason");if(!Array.isArray(causes)||causes.some(id=>!Number.isSafeInteger(id)||id<1||id>this.#ledger.length))throw new Error("Unknown causal event");return [...new Set(causes)]}
  schedule({id,at,change,reason,causes=[]}){const p=this.citizen(id);requireInt(at,"time",this.#time);if(this.#pending.has(id)||this.#leases.has(id))throw new Error("Citizen already reserved");this.#validate(p,change);const links=this.#reason(reason,causes);const seq=++this.#sequence;this.#queue.push({id,at,change:{...change},reason,causes:links,seq});this.#pending.add(id);return seq}
  #apply(id,change,reason,causes,source){const p=this.#people.get(id),before={...p};this.#validate(p,change);if(change.region!==undefined&&change.region!==p.region){this.#regions.get(p.region).delete(id);p.region=change.region;this.#index(p)}if(change.state!==undefined)p.state=change.state;p.version++;const e={id:this.#ledger.length+1,at:this.#time,citizenId:id,reason,causes:[...causes],source,before,after:{...p}};this.#ledger.push(e);return e.id}
  advance(target,budget=Number.MAX_SAFE_INTEGER){requireInt(target,"target",this.#time);requireInt(budget,"budget");let processed=0;while(this.#queue.peek()?.at<=target&&processed<budget){const e=this.#queue.pop();this.#time=e.at;this.#pending.delete(e.id);this.#apply(e.id,e.change,e.reason,e.causes,"simulation");processed++}const complete=!(this.#queue.peek()?.at<=target);if(complete)this.#time=target;return {time:this.#time,processed,complete}}
  acquire({region,state,limit,host}){requireText(region,"region");requireText(host,"host");requireInt(limit,"limit",1);if(!STATES.includes(state)||state==="destroyed")throw new Error("Invalid realization state");const result=[];for(const id of this.#regions.get(region)??[]){const p=this.#people.get(id);if(p.state!==state||this.#leases.has(id)||this.#pending.has(id))continue;const token=++this.#sequence;this.#leases.set(id,{host,token,version:p.version});result.push({...p,token});if(result.length===limit)break}return result}
  release({id,host,token,version,change,reason,causes=[]}){const p=this.citizen(id),lease=this.#leases.get(id);if(!lease||lease.host!==host||lease.token!==token||lease.version!==version||p.version!==version)throw new Error("Invalid or stale lease");let eventId=null;if(change!==undefined){this.#validate(p,change);const links=this.#reason(reason,causes);eventId=this.#apply(id,change,reason,links,"host")}this.#leases.delete(id);return {citizen:this.citizen(id),eventId}}
  events(after=0,limit=1000){requireInt(after,"event cursor");requireInt(limit,"limit",1);return this.#ledger.slice(after,after+limit).map(e=>({...e,causes:[...e.causes],before:{...e.before},after:{...e.after}}))}
}

export { Simulator };
