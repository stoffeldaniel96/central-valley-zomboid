// Generic lifecycle schema and exact integer reserve arithmetic.

function lifeText(v,k){if(typeof v!=="string"||!v.trim())throw new TypeError("Invalid "+k);return v}

function lifeInt(v,k,min=0n){if(typeof v==="number"&&!Number.isSafeInteger(v))throw new RangeError("Unsafe "+k);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw new TypeError("Invalid "+k);const n=BigInt(v);if(n<min)throw new RangeError("Invalid "+k);return n}

function lifeMin(a,b){return a<b?a:b}

function lifeCeil(a,b){return (a+b-1n)/b}

function lifecycleSchema(def,states){
  if(def===undefined)return null;
  if(!def||!states||!Array.isArray(def.transitions)||!Array.isArray(def.requirements??[]))throw new Error("Lifecycle requires declared states and transition graph");
  const edges=[],seen=new Set();
  for(const e of def.transitions){
    const from=lifeText(e.from,"source state"),to=lifeText(e.to,"target state"),via=e.via??"external";
    if(from===to||!states.has(from)||!states.has(to)||!["external","opportunity","exhaustion","interaction"].includes(via))throw new Error("Invalid lifecycle edge");
    const key=JSON.stringify([from,to,via]);if(seen.has(key))throw new Error("Duplicate lifecycle edge");seen.add(key);edges.push({from,to,via});
  }
  const ids=new Set(),metrics=new Set(),requirements=[];
  for(const r of def.requirements??[]){
    const id=lifeText(r.id,"requirement id"),forceId=lifeText(r.forceId,"force id"),metric=lifeText(r.metric,"metric"),to=lifeText(r.onExhaustion,"exhaustion state");
    if(ids.has(id)||metrics.has(metric))throw new Error("Duplicate requirement or metric");ids.add(id);metrics.add(metric);
    if(!Array.isArray(r.states)||!r.states.length||r.states.some(s=>!states.has(s))||r.states.includes(to)||!states.has(to))throw new Error("Invalid requirement phases");
    const active=[...new Set(r.states)].sort();
    if(active.some(from=>!edges.some(e=>e.from===from&&e.to===to&&e.via==="exhaustion")))throw new Error("Missing exhaustion edge");
    const capacity=lifeInt(r.capacity,"capacity",1n),initial=lifeInt(r.initial??capacity,"initial reserve",1n),drain=lifeInt(r.drain,"drain",1n);
    if(initial>capacity)throw new Error("Initial reserve exceeds capacity");
    const priority=r.priority??0;if(!Number.isSafeInteger(priority))throw new Error("Invalid requirement priority");
    let resource=null;
    if(r.resource!==undefined)resource={id:lifeText(r.resource.id,"resource id"),unit:lifeText(r.resource.unit,"resource unit"),perReserve:lifeInt(r.resource.perReserve,"conversion",1n)};
    requirements.push({id,forceId,metric,states:active,capacity,initial,drain,onExhaustion:to,priority,resource});
  }
  requirements.sort((a,b)=>a.priority-b.priority||(a.id<b.id?-1:a.id>b.id?1:0));
  return {transitions:edges,requirements};
}

function lifecycleAllows(schema,from,to,via){return !schema||schema.transitions.some(e=>e.from===from&&e.to===to&&e.via===via)}

function lifecycleReserves(schema,state,previous={}){
  return Object.fromEntries((schema?.requirements??[]).filter(r=>r.states.includes(state)).map(r=>[r.id,Object.hasOwn(previous,r.id)?previous[r.id]:r.initial]));
}

function lifecycleEqual(a={},b={}){const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(id=>Object.hasOwn(b,id)&&a[id]===b[id])}

function lifecycleDrain(schema,state,reserves,elapsed){
  const result={...reserves};
  for(const r of schema?.requirements??[])if(r.states.includes(state))result[r.id]=reserves[r.id]-lifeMin(reserves[r.id],r.drain*elapsed);
  return result;
}

function lifecycleDeadline(schema,state,reserves){
  let next=null;
  for(const r of schema?.requirements??[])if(r.states.includes(state)){
    const n=lifeCeil(reserves[r.id],r.drain);if(next===null||n<next)next=n;
  }
  return next;
}

function lifecycleExhausted(schema,state,reserves){return (schema?.requirements??[]).find(r=>r.states.includes(state)&&reserves[r.id]===0n)??null}

function lifecycleMeasurements(schema,state,reserves){
  const result={};
  for(const r of schema?.requirements??[])if(r.states.includes(state)){
    const value=Number(reserves[r.id]*1000000n/r.capacity)/1000000;
    Object.defineProperty(result,r.metric,{value:{value,unit:"ratio",evidence:"committed reserve:"+r.id},enumerable:true});
  }
  return result;
}

export { lifecycleSchema, lifecycleAllows, lifecycleReserves, lifecycleEqual, lifecycleDrain, lifecycleDeadline, lifecycleExhausted, lifecycleMeasurements };
