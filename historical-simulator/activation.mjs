// H3A: deterministic activation scheduling over the authoritative macro world.

function simTick(v){if(typeof v==="number"&&!Number.isSafeInteger(v))throw new Error("Unsafe tick");if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw new Error("Invalid tick");const n=BigInt(v);if(n<0n)throw new Error("Negative tick");return n}

function simId(v){if(typeof v!=="string"||!v.trim())throw new Error("Invalid activation identifier");return v}

function simCopy(v){if(Array.isArray(v))return v.map(simCopy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,simCopy(x)]));return v}

function compareActivation(a,b){return a.at<b.at?-1:a.at>b.at?1:a.priority-b.priority||(a.rule<b.rule?-1:a.rule>b.rule?1:a.key<b.key?-1:a.key>b.key?1:0)}

class ActivationHeap {
  #items=[];
  get size(){return this.#items.length}
  peek(){return this.#items[0]??null}
  push(item){const a=this.#items;let i=a.length;a.push(item);while(i){const p=(i-1)>>1;if(compareActivation(a[p],item)<=0)break;a[i]=a[p];i=p}a[i]=item}
  pop(){const a=this.#items;if(!a.length)return null;const first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&compareActivation(a[j+1],a[j])<0)j++;if(compareActivation(last,a[j])<=0)break;a[i]=a[j];i=j}a[i]=last}return first}
}

class ActivationScheduler {
  #world; #rules=new Map(); #explicit=new Map(); #queue=new ActivationHeap(); #blocked=new Map(); #cacheRevision=null; #effectRevision=null; #dirty=true; #running=false;
  constructor({world}){if(!world||typeof world.nextLifecycleDeadline!=="function")throw new Error("Macro world required");this.#world=world}
  get time(){return this.#world.time}
  get world(){return this.#world}
  register({id,plan,execute}){
    if(this.#running)throw new Error("Cannot register during advance");
    simId(id);if(this.#rules.has(id)||typeof execute!=="function"||(plan!==undefined&&typeof plan!=="function"))throw new Error("Invalid activation rule");
    this.#rules.set(id,{id,plan,execute});this.#dirty=true;
  }
  #task(rule,raw,source){
    const key=simId(raw.key),at=simTick(raw.at),priority=raw.priority??0;
    if(at<this.time||!Number.isSafeInteger(priority))throw new Error("Invalid activation time or priority");
    return {rule,key,at,priority,payload:simCopy(raw.payload??null),source};
  }
  #key(t){return JSON.stringify([t.rule,t.key])}
  schedule(rule,raw){
    if(!this.#rules.has(rule))throw new Error("Unknown activation rule");
    const t=this.#task(rule,raw,"explicit"),k=this.#key(t);
    if(this.#explicit.has(k))throw new Error("Duplicate explicit activation");
    this.#explicit.set(k,t);this.#dirty=true;return simCopy(t);
  }
  cancel(rule,key){const removed=this.#explicit.delete(JSON.stringify([rule,key]));if(removed)this.#dirty=true;return removed}
  wake(rule,key){if(!this.#rules.has(rule))throw new Error("Unknown activation rule");const removed=this.#blocked.delete(JSON.stringify([rule,key]));this.#dirty=true;return removed}
  #refresh(){
    const rev=this.#world.revision;
    if(!this.#dirty&&this.#cacheRevision===rev)return;
    const effectRev=this.#world.effectRevision;
    if(this.#effectRevision!==effectRev)this.#blocked.clear();
    const q=new ActivationHeap(),seen=new Set();
    for(const [k,t] of this.#explicit){if(t.at<this.time)throw new Error("Explicit activation was bypassed by external clock advancement");q.push(t);seen.add(k)}
    for(const rule of this.#rules.values()){
      if(!rule.plan)continue;
      const tasks=rule.plan({world:this.#world,time:this.time})??[];
      if(!Array.isArray(tasks))throw new Error("Planner must return activation array");
      for(const raw of tasks){
        const t=this.#task(rule.id,raw,"planned"),k=this.#key(t);
        if(seen.has(k))throw new Error("Duplicate activation key");
        seen.add(k);
        if(this.#blocked.get(k)===effectRev)continue;
        q.push(t);
      }
    }
    if(this.#world.revision!==rev)throw new Error("Planner mutated world");
    this.#queue=q;this.#cacheRevision=rev;this.#effectRevision=effectRev;this.#dirty=false;
  }
  next(){
    this.#refresh();
    const activation=this.#queue.peek(),deadline=this.#world.nextLifecycleDeadline();
    if(deadline!==null&&(!activation||deadline<=activation.at))return {kind:"lifecycle",at:deadline};
    return activation?{kind:"activation",...simCopy(activation)}:null;
  }
  advance(target,{budget=Number.MAX_SAFE_INTEGER}={}){
    target=simTick(target);
    if(target<this.time||!Number.isSafeInteger(budget)||budget<0)throw new Error("Invalid advance");
    if(this.#running)throw new Error("Reentrant advance");
    this.#running=true;
    let units=0,activations=0,clockJumps=0,exhaustions=0,commits=0,complete=false;
    try{
      while(true){
        const next=this.next();
        if(this.time===target&&(!next||next.at>target)){complete=true;break}
        if(units>=budget)break;
        if(!next||next.at>this.time){
          const stop=next&&next.at<target?next.at:target;
          const r=this.#world.advanceLifecycle(stop);clockJumps++;exhaustions+=r.events.length;commits+=r.events.length;units++;continue;
        }
        if(next.kind==="lifecycle")throw new Error("Unresolved lifecycle deadline");
        const t=this.#queue.pop(),key=this.#key(t),rule=this.#rules.get(t.rule),rev=this.#world.revision;
        const before=this.#world.eventCount;
        if(t.source==="explicit")this.#explicit.delete(key);
        try{rule.execute({world:this.#world,time:this.time,activation:simCopy(t),schedule:(id,raw)=>this.schedule(id,raw),wake:(id,key)=>this.wake(id,key)});}
        catch(e){this.#dirty=true;throw e}
        if(this.#world.revision===rev&&t.source==="planned")this.#blocked.set(key,this.#world.effectRevision);
        commits+=this.#world.eventCount-before;activations++;units++;this.#dirty=true;
      }
    }finally{this.#running=false}
    return {time:this.time,target,complete,units,activations,clockJumps,exhaustions,commits};
  }
}

function createMaintenanceRule({id="maintenance",region,resolver,registry,context,priority=0,minimumPressure=0}){
  if(typeof context!=="function"||typeof minimumPressure!=="number"||!Number.isFinite(minimumPressure)||minimumPressure<0||minimumPressure>1)throw new Error("Invalid maintenance context");
  const specs=registry.definitions().filter(d=>d.effect.kind==="activity"&&d.effect.restore);
  let cursor=null,leaves=new Set();const cached=new Map();
  function planLeaf(world,time,leaf,templates){
      const tasks=new Map();
      for(const r of world.ranges(leaf)){
        const t=templates.get(r.template);
        for(const d of specs){
          const req=t.lifecycle?.requirements.find(q=>q.id===d.effect.restore.requirement&&q.states.includes(r.state));
          if(!req||!req.resource)continue;
          const amount=d.effect.restore.amount;if(amount>req.capacity)continue;
          const stock=world.resource(r.region,req.resource.id);
          if(!stock||stock.unit!==req.resource.unit||stock.amount<amount*req.resource.perReserve)continue;
          const reserve=r.reserves[req.id],headroom=reserve+amount>req.capacity?reserve+amount-req.capacity:0n;
          // Earliest tick with enough headroom and the configured minimum deficit.
          const threshold=BigInt(Math.ceil(minimumPressure*1000000));
          const wanted=(req.capacity*threshold+999999n)/1000000n;
          const deficit=req.capacity-reserve,pressureWait=wanted>deficit?wanted-deficit:0n;
          const wait=headroom>pressureWait?headroom:pressureWait,delta=(wait+req.drain-1n)/req.drain;
          if(delta>=(reserve+req.drain-1n)/req.drain)continue;
          // Other active requirements may expire earlier.
          if(t.lifecycle.requirements.some(q=>q.states.includes(r.state)&&delta>=(r.reserves[q.id]+q.drain-1n)/q.drain))continue;
          const dueReserves=Object.fromEntries(t.lifecycle.requirements.filter(q=>q.states.includes(r.state)).map(q=>[q.id,r.reserves[q.id]-q.drain*delta]));
          const key=JSON.stringify([r.region,r.template,r.state,d.id,String(r.start)]),at=time+delta;
          const prior=tasks.get(key);
          if(!prior||at<prior.at)tasks.set(key,{key,at,priority,payload:{region:r.region,template:r.template,state:r.state,opportunity:d.id,reserveSignature:dueReserves}});
        }
      }
      return [...tasks.values()];
  }
  return {
    id,
    plan({world,time}){
      const changes=world.changesSince(cursor??0),initial=cursor===null,dirty=new Set();
      if(initial||changes.topology){
        const nextLeaves=new Set(world.leafIds(region));
        for(const leaf of cached.keys())if(!nextLeaves.has(leaf))cached.delete(leaf);
        for(const leaf of nextLeaves)if(!leaves.has(leaf))dirty.add(leaf);
        leaves=nextLeaves;
      }
      if(changes.global)for(const leaf of leaves)dirty.add(leaf);
      else for(const leaf of changes.regions)if(leaves.has(leaf))dirty.add(leaf);
      // Cached future deadlines are absolute; constant reserve drain does not
      // change them. A due-but-blocked task needs a fresh signature after time moves.
      for(const [leaf,tasks] of cached)if(tasks.some(t=>t.at<time))dirty.add(leaf);
      if(dirty.size){
        const templates=new Map(world.templates().map(t=>[t.id,t]));
        for(const leaf of dirty){
          const tasks=planLeaf(world,time,leaf,templates);
          if(tasks.length)cached.set(leaf,tasks);else cached.delete(leaf);
        }
      }
      cursor=changes.cursor;
      return [...cached.values()].flat();
    },
    execute({world,time,activation}){
      const p=activation.payload,s=world.summary(p.region),max=s.byTemplate[p.template]?.counts[p.state]??0n;
      if(!max)return;
      return resolver.resolve({region:p.region,template:p.template,state:p.state,maxCount:max,reserveSignature:p.reserveSignature,offers:[{id:p.opportunity}],provider:input=>context({...input,time,world})});
    }
  };
}

export { ActivationScheduler, createMaintenanceRule };
