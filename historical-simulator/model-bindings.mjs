// Trusted typed operator/effect bindings and compiled explicit schedules.
// The registry is a host configuration boundary, NOT a JavaScript sandbox.
// Operators receive only typed values. Trusted readers additionally receive a
// pinned observation boundary. One trusted effect owns admission.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const id=(x,k)=>{if(typeof x!=="string"||!x.trim()||x.trim()!==x||x.length>200||["constructor","prototype","__proto__"].includes(x))throw Error("Invalid "+k);return x};
const record=(x,k)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.getPrototypeOf(x)!==Object.prototype&&Object.getPrototypeOf(x)!==null)throw Error("Invalid "+k);return x};
const keys=(x,allowed,k)=>{record(x,k);if(Object.keys(x).some(p=>!allowed.includes(p)))throw Error("Invalid "+k);return x};
const version=x=>{if(!Number.isSafeInteger(x)||x<1)throw Error("Invalid binding version");return x};
const time=(x,k)=>{if(typeof x!=="bigint"||x<0n)throw Error("Invalid "+k);return x};
const types=new Set(["id","text","boolean","integer","quantity","tick"]);
function schema(raw){record(raw,"binding schema");const entries=Object.entries(raw);if(entries.length>32)throw Error("Binding schema limit");return Object.fromEntries(entries.sort(([a],[b])=>cmp(a,b)).map(([k,v])=>{id(k,"field");if(!types.has(v))throw Error("Unknown binding type");return [k,v]}))}
function value(v,t){
 if(t==="id")return id(v,"typed id");
 if(t==="text"&&typeof v==="string"&&v.length<=4096||t==="boolean"&&typeof v==="boolean"||t==="integer"&&typeof v==="bigint"||["quantity","tick"].includes(t)&&typeof v==="bigint"&&v>=0n)return v;
 throw Error("Invalid typed value: "+t);
}
function values(raw,shape){record(raw,"binding values");if(Object.keys(raw).length!==Object.keys(shape).length||Object.keys(shape).some(k=>!Object.hasOwn(raw,k)))throw Error("Binding value fields mismatch");return Object.fromEntries(Object.entries(shape).map(([k,t])=>[k,value(raw[k],t)]))}
 // Lossless typed canonical encoding; strings cannot alias BigInt.
function canonical(x,depth=0){
 if(depth>32)throw Error("Binding configuration depth limit");
 if(x===null)return ["null"];if(typeof x==="bigint")return ["bigint",String(x)];
 if(typeof x==="string"||typeof x==="boolean"||typeof x==="number"&&Number.isFinite(x))return [typeof x,x];
 if(Array.isArray(x)){if(x.length>100000)throw Error("Binding configuration size limit");return ["array",x.map(v=>canonical(v,depth+1))]}
 record(x,"binding configuration");return ["record",Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k],depth+1)])];
}
const fingerprint=x=>JSON.stringify(canonical(x));
function createBindingRegistry(){
 const rows=new Map();let sealed=false;
 function register({id:name,version:v,kind,authority,inputs,outputs,configuration,run}){
  id(name,"binding id");version(v);id(authority,"binding authority");
  if(sealed||rows.size>=256||rows.has(name)||!["operator","reader","effect"].includes(kind)||typeof run!=="function"||kind==="effect"&&outputs!==undefined)throw Error("Invalid binding registration");
  const d={id:name,version:v,kind,authority,inputs:schema(inputs),...(kind!=="effect"?{outputs:schema(outputs)}:{}),...(configuration===undefined?{}:{configurationFingerprint:fingerprint(configuration)})};rows.set(name,{definition:d,run});
 }
 function resolve(ref,kind){
  keys(ref,["id","version"],"binding reference");id(ref.id,"binding reference");version(ref.version);
  const row=rows.get(ref.id);if(!row||row.definition.version!==ref.version||row.definition.kind!==kind)throw Error("Missing or incompatible "+kind+" binding");
  return row;
 }
 return {register,seal(){sealed=true},definitions(){if(!sealed)throw Error("Seal binding registry before inspection");return [...rows.values()].map(r=>structuredClone(r.definition)).sort((a,b)=>cmp(a.id,b.id))},resolve(ref,kind){if(!sealed)throw Error("Seal binding registry before compilation");const row=resolve(ref,kind);return {definition:structuredClone(row.definition),run:row.run}}};
}
function compileBoundSchedule(raw,registry){
 keys(raw,["version","id","inputs","operators","guard","effect","tasks","configuration"],"bound schedule");
 if(raw.version!==1)throw Error("Unsupported bound schedule version");
 const rule=id(raw.id,"schedule id"),inputs=schema(raw.inputs);
 if(!Array.isArray(raw.operators)||raw.operators.length>32||!Array.isArray(raw.tasks)||!raw.tasks.length||raw.tasks.length>10000)throw Error("Invalid bound schedule size");
 const symbols=new Map(Object.entries(inputs)),steps=[],definitions=[];
 function args(mapping,shape){
  record(mapping,"argument mapping");if(Object.keys(mapping).length!==Object.keys(shape).length||Object.keys(shape).some(k=>!Object.hasOwn(mapping,k)))throw Error("Argument mapping fields mismatch");
  return Object.entries(shape).map(([k,t])=>{const ref=mapping[k];id(ref,"argument reference");if(symbols.get(ref)!==t)throw Error("Unknown or incompatible argument: "+ref);return [k,ref]});
 }
 const bound=new Set();
 for(const s of raw.operators){
  keys(s,["id","kind","binding","args"],"operator step");const name=id(s.id,"operator step id"),kind=s.kind??"operator";if(!["operator","reader"].includes(kind))throw Error("Invalid computation binding kind");if(bound.has(name))throw Error("Duplicate operator step");bound.add(name);
  const b=registry.resolve(s.binding,kind),mapping=args(s.args,b.definition.inputs);
  for(const [k,t] of Object.entries(b.definition.outputs)){const ref=name+"."+k;if(symbols.has(ref))throw Error("Duplicate output symbol");symbols.set(ref,t)}
  steps.push({name,kind,b,mapping});definitions.push(b.definition);
 }
 const guard=raw.guard??null;if(guard!==null&&symbols.get(guard)!=="boolean")throw Error("Invalid guard binding");
 keys(raw.effect,["binding","args"],"effect step");const effect=registry.resolve(raw.effect.binding,"effect"),effectArgs=args(raw.effect.args,effect.definition.inputs);definitions.push(effect.definition);
 const tasks=new Map();
 for(const t of raw.tasks){
  keys(t,["key","firstAt","every","priority","inputs"],"schedule task");const key=id(t.key,"task key"),firstAt=time(t.firstAt,"first tick"),every=t.every===null?null:time(t.every,"interval");
  if(tasks.has(key)||every===0n||!Number.isSafeInteger(t.priority))throw Error("Invalid schedule task");
  tasks.set(key,{key,firstAt,every,priority:t.priority,inputs:values(t.inputs,inputs)});
 }
 const profile=fingerprint({version:1,rule,inputs,operators:steps.map(s=>({id:s.name,binding:s.b.definition,args:s.mapping})),guard,effect:{binding:effect.definition,args:effectArgs},tasks:[...tasks.values()].sort((a,b)=>cmp(a.key,b.key)),configuration:raw.configuration??null});
 function install(scheduler,{seed=true}={}){
  if(typeof seed!=="boolean"||seed&&[...tasks.values()].some(t=>t.firstAt<scheduler.time))throw Error("Invalid schedule seed");
  const world=scheduler.world;
  const taskAt=(t,at)=>({key:t.key,at,priority:t.priority,payload:null});
  const stats={activations:0,operators:0,effects:0,skipped:0};
  scheduler.register({id:rule,saveState:()=>({profile}),loadState:s=>{if(!s||s.profile!==profile)throw Error("Incompatible bound schedule checkpoint")},
   execute({world:w,time:at,activation,schedule}){
    const t=tasks.get(activation.key);
    if(w!==world||!t||activation.source!=="explicit"||activation.payload!==null||activation.at!==at||activation.priority!==t.priority||at<t.firstAt||(t.every===null?at!==t.firstAt:(at-t.firstAt)%t.every!==0n))throw Error("Invalid bound schedule activation");
    stats.activations++;
    const opening=w.revision,env=new Map(Object.entries(t.inputs)),project=m=>Object.fromEntries(m.map(([k,r])=>[k,env.get(r)]));
    for(const s of steps){
     const input=Object.freeze(project(s.mapping));
     const out=s.kind==="reader"?s.b.run(input,Object.freeze({expectedRevision:opening,time:at})):s.b.run(input);
     if(w.revision!==opening)throw Error("Computation mutated authoritative world");
     for(const [k,v] of Object.entries(values(out,s.b.definition.outputs)))env.set(s.name+"."+k,v);
     stats.operators++;
    }
    if(guard===null||env.get(guard)===true){
     // The bound trusted adapter must preserve its own domain admission,
     // including revision, ownership, conservation and causal validation.
     const result=effect.run(Object.freeze(project(effectArgs)),Object.freeze({expectedRevision:opening,time:at}));
     if(result&&typeof result.then==="function")throw Error("Effect must be synchronous");
     stats.effects++;
    }else stats.skipped++;
    if(t.every!==null)schedule(rule,taskAt(t,at+t.every));
   }
  });
  if(seed)for(const t of tasks.values())scheduler.schedule(rule,taskAt(t,t.firstAt));
  return {rule,stats:()=>({...stats,tasks:tasks.size})};
 }
 return {install,profile:()=>profile};
}
export {createBindingRegistry,compileBoundSchedule};
