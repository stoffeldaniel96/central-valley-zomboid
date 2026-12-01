// H2.2: data-driven pressures. Evaluation is read-only; no event is invented or committed.

function label(v,k){if(typeof v!=="string"||!v.trim())throw new TypeError("Invalid "+k);return v}

function finite(v,k){if(typeof v!=="number"||!Number.isFinite(v))throw new TypeError("Invalid "+k);return v}

function strings(v,k){if(v===undefined)return [];if(!Array.isArray(v))throw new TypeError("Invalid "+k);return [...new Set(v.map(x=>label(x,k)))].sort()}

function selector(s={}){
  if(!s||typeof s!=="object"||Array.isArray(s))throw new TypeError("Invalid selector");
  if(Object.keys(s).some(k=>!["all","any","none","templates","states"].includes(k)))throw new Error("Unknown selector property");
  return Object.fromEntries(["all","any","none","templates","states"].map(k=>[k,strings(s[k],k)]))
}

function matches(s,subject){
  const tags=new Set(subject.tags??[]);
  return s.all.every(t=>tags.has(t))&&(!s.any.length||s.any.some(t=>tags.has(t)))&&!s.none.some(t=>tags.has(t))&&(!s.templates.length||s.templates.includes(subject.template))&&(!s.states.length||s.states.includes(subject.state));
}

function copy(v){if(Array.isArray(v))return v.map(copy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)]));return v}

function own(v,k){return v!=null&&Object.hasOwn(v,k)}

function clamp(n){return Math.min(1,Math.max(0,n))}

class ForceRegistry {
  #forces=new Map();
  register(def){
    const id=label(def.id,"force id"),channel=label(def.channel,"channel"),metric=label(def.metric,"metric"),unit=label(def.unit,"unit");
    if(this.#forces.has(id))throw new Error("Duplicate force");
    const select=selector(def.selector),tags=strings(def.tags,"force tags"),weight=finite(def.weight??1,"weight");
    if(weight<0)throw new RangeError("Negative weight");
    const lower=def.lower===undefined?null:finite(def.lower,"lower bound"),upper=def.upper===undefined?null:finite(def.upper,"upper bound"),scale=finite(def.scale,"scale");
    if(scale<=0||(lower===null&&upper===null)||(lower!==null&&upper!==null&&lower>upper))throw new RangeError("Invalid force band");
    const f={id,channel,metric,unit,selector:select,tags,weight,lower,upper,scale};
    this.#forces.set(id,f);return copy(f);
  }
  definitions({tags=[]}={}){const want=strings(tags,"query tags");return [...this.#forces.values()].filter(f=>want.every(t=>f.tags.includes(t))).map(copy)}
  applicable(subject){label(subject.template,"subject template");label(subject.state,"subject state");strings(subject.tags,"subject tags");return [...this.#forces.values()].filter(f=>matches(f.selector,subject)).map(copy)}
  #measure(f,measurements){
    if(!own(measurements,f.metric)||measurements[f.metric]===null||measurements[f.metric]===undefined)return {status:"unknown",reason:"missing measurement"};
    const m=measurements[f.metric];
    if(!m||typeof m!=="object"||m.unit!==f.unit||typeof m.value!=="number"||!Number.isFinite(m.value))return {status:"unknown",reason:"invalid measurement or incompatible unit"};
    const deficit=f.lower===null?0:Math.max(0,f.lower-m.value),excess=f.upper===null?0:Math.max(0,m.value-f.upper);
    const magnitude=clamp(Math.max(deficit,excess)/f.scale);
    return {status:"known",value:m.value,unit:m.unit,direction:deficit>0?"increase":excess>0?"decrease":"maintain",pressure:magnitude,weightedPressure:magnitude*f.weight,evidence:typeof m.evidence==="string"?m.evidence:null};
  }
  evaluate(subject,measurements={}){
    const forces=this.applicable(subject).map(f=>({forceId:f.id,channel:f.channel,metric:f.metric,weight:f.weight,...this.#measure(f,measurements)}));
    return {template:subject.template,state:subject.state,forces,unknown:forces.filter(f=>f.status==="unknown").map(f=>f.forceId)};
  }
  compare(subject,current,candidate){
    const forces=this.applicable(subject).map(f=>{
      const before=this.#measure(f,current),after=this.#measure(f,candidate);
      const delta=before.status==="known"&&after.status==="known"?before.weightedPressure-after.weightedPressure:null;
      return {forceId:f.id,channel:f.channel,before,after,delta};
    });
    const totals=new Map();
    for(const f of forces)if(f.delta!==null)totals.set(f.channel,(totals.get(f.channel)??0)+f.delta);
    return {forces,channelScores:Object.fromEntries(totals),complete:forces.every(f=>f.delta!==null)};
  }
  evaluateWorld(world,region,measure){
    if(typeof measure!=="function")throw new TypeError("Measurement provider required");
    const templates=new Map(world.templates().map(t=>[t.id,t])),cohorts=new Map();
    for(const r of world.ranges(region)){
      const key=JSON.stringify([r.region,r.template,r.state,Object.entries(r.reserves??{}).sort().map(([k,v])=>[k,String(v)])]);
      if(!cohorts.has(key))cohorts.set(key,{region:r.region,template:r.template,state:r.state,reserves:{...r.reserves},count:0n});
      cohorts.get(key).count+=r.end-r.start;
    }
    return [...cohorts.values()].map(c=>{
      const t=templates.get(c.template),context=measure({...c,tags:[...t.tags]})??{};
      const subject={template:c.template,state:c.state,tags:[...new Set([...t.tags,...strings(context.tags,"context tags")])]};
      return {...c,...this.evaluate(subject,{...(context.measurements??{}),...world.reserveMeasurements(c.template,c.state,c.reserves)})};
    });
  }
}

function registerReferenceForces(registry=new ForceRegistry()){
  const defs=[
    {id:"viability.water",channel:"viability",metric:"waterBalance",unit:"ratio",lower:1,scale:1,selector:{all:["requires:water","phase:metabolic"]},tags:["persistent","biological","requirement"]},
    {id:"viability.energy",channel:"viability",metric:"energyBalance",unit:"ratio",lower:1,scale:1,selector:{all:["requires:energy","phase:metabolic"]},tags:["persistent","biological","requirement"]},
    {id:"viability.temperature",channel:"viability",metric:"thermalSuitability",unit:"ratio",lower:1,scale:1,selector:{all:["requires:thermal-range","phase:metabolic"]},tags:["persistent","biological","requirement"]},
    {id:"safety.hazard",channel:"safety",metric:"hazardExposure",unit:"ratio",upper:0,scale:1,selector:{all:["can:avoid-hazard"]},tags:["environmental","repulsion"]},
    {id:"social.affiliation",channel:"affiliation",metric:"affiliationSatisfaction",unit:"ratio",lower:1,scale:1,selector:{all:["can:affiliate","phase:active"]},tags:["social","motivation"]}
  ];
  for(const d of defs)registry.register(d);return registry;
}

export { ForceRegistry, registerReferenceForces, selector, matches };
