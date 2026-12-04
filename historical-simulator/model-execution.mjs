// Model execution v1: trusted declarative regional condition derivation.
// No second state store, arbitrary code expressions, or independent clock.
// Existing MacroWorld and ActivationScheduler remain authoritative.
import {ForceRegistry} from "./forces.mjs";
import {compileTemporal} from "./model-temporal.mjs";
const token=(x,k)=>{if(typeof x!=="string"||!/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)||["__proto__","constructor","prototype"].includes(x))throw Error("Invalid "+k);return x};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const rec=(x,keys,k)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(p=>!keys.includes(p)))throw Error("Invalid "+k);return x};
const list=(x,min,max,k)=>{if(!Array.isArray(x)||x.length<min||x.length>max)throw Error("Invalid "+k);return x};
const ver=x=>{if(!Number.isSafeInteger(x)||x<1)throw Error("Invalid version");return x};
const numeric=(x,min,max,k)=>{if(typeof x!=="number"||!Number.isFinite(x)||x<min||x>max)throw Error("Invalid "+k);return x};
const distinct=(xs,key,k)=>{if(new Set(xs.map(key)).size!==xs.length)throw Error("Duplicate "+k);return xs};
const exactPositive=x=>{if(typeof x!=="string"||!(/^[1-9]\d{0,63}$/).test(x))throw Error("Invalid positive reference quantity");return x};
const canonical=x=>Array.isArray(x)?x.map(canonical):x!==null&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,canonical(x[k])])):x;
const clone=x=>JSON.parse(JSON.stringify(x));
const ruleId="models.execution.v1";
function capability(c,owner){
 rec(c,["id","version","kind","unit","binding","regions"],"capability");
 const id=token(c.id,"capability id"),version=ver(c.version),kind=c.kind,unit=token(c.unit,"capability unit"),binding=token(c.binding,"capability binding");
 if(!["condition","resource"].includes(kind)||kind==="condition"&&unit!=="boolean"||owner!==null&&kind!=="condition")throw Error("Unsupported capability type or output");
 const regions=distinct(list(c.regions,1,10000,"capability regions").map(x=>token(x,"region")),x=>x,"capability region").sort(cmp);
 return {id,version,kind,unit,binding,regions};
}
function requirement(x){rec(x,["id","version","kind","unit"],"capability requirement");return {id:token(x.id,"required capability"),version:ver(x.version),kind:token(x.kind,"required kind"),unit:token(x.unit,"required unit")}}
function temporalBranch(raw){
 rec(raw,["operator","initial"],"temporal branch");
 if(typeof raw.initial!=="string"||!(/^(0|-?[1-9][0-9]{0,63})$/).test(raw.initial))throw Error("Invalid temporal initial quantity");
 const operator=compileTemporal(raw.operator),definition=operator.definition();
 if(definition.timeUnit!=="tick")throw Error("Compiler temporal binding requires tick time units");
 operator.at({value:BigInt(raw.initial),at:0n},0n);
 return {operator:definition,initial:raw.initial};
}
function predicate(p,caps,required){
 if(p?.kind==="temporal"){
  rec(p,["kind","id","capability","onTrue","onFalse","threshold","relation"],"temporal predicate");
  const id=token(p.id,"temporal predicate id"),ref=token(p.capability,"temporal capability"),c=caps.get(ref);
  if(!c||!required.has(ref)||c.kind!=="condition")throw Error("Temporal predicate requires declared condition capability");
  const onTrue=temporalBranch(p.onTrue),onFalse=temporalBranch(p.onFalse);
  if(onTrue.operator.unit!==onFalse.operator.unit||onTrue.operator.min!==onFalse.operator.min||onTrue.operator.max!==onFalse.operator.max)throw Error("Incompatible temporal branch units or bounds");
  if(typeof p.threshold!=="string"||!(/^(0|-?[1-9][0-9]{0,63})$/).test(p.threshold)||!["gte","gt","lte","lt"].includes(p.relation))throw Error("Invalid temporal threshold");
  return {kind:"temporal",id,capability:ref,onTrue,onFalse,threshold:p.threshold,relation:p.relation};
 }
 rec(p,["id","capability","reference","channel","lower","upper","scale","above"],"force predicate");
 const id=token(p.id,"force id"),ref=token(p.capability,"force capability"),channel=token(p.channel,"force channel"),c=caps.get(ref);
 if(!c||!required.has(ref))throw Error("Undeclared force capability: "+ref);
 const above=numeric(p.above,0,1,"pressure threshold");
 const reference=c.kind==="resource"?exactPositive(p.reference):undefined;
 if(c.kind==="condition"&&p.reference!==undefined)throw Error("Boolean capability cannot have reference quantity");
 const f={id,metric:ref,channel,unit:"ratio",scale:numeric(p.scale,Number.MIN_VALUE,1,"force scale"),...(p.lower===undefined?{}:{lower:numeric(p.lower,0,1,"lower bound")}),...(p.upper===undefined?{}:{upper:numeric(p.upper,0,1,"upper bound")})};
 return {id,capability:ref,channel,scale:f.scale,above,...(reference===undefined?{}:{reference}),...(f.lower===undefined?{}:{lower:f.lower}),...(f.upper===undefined?{}:{upper:f.upper})};
}
function compileModels(raw){
 rec(raw,["version","external","models"],"model profile");if(raw.version!==1)throw Error("Unsupported model profile version");
 const caps=new Map(),owners=new Map(),bindings=new Set();
 const add=(c,owner)=>{const d=capability(c,owner);if(caps.has(d.id))throw Error("Duplicate capability: "+d.id);
  for(const r of d.regions){const k=JSON.stringify([d.kind,r,d.binding]);if(bindings.has(k))throw Error("Duplicate capability binding: "+k);if(bindings.size>=200000)throw Error("Model capability binding limit exceeded");bindings.add(k)}
  caps.set(d.id,d);owners.set(d.id,owner);return d};
 const external=list(raw.external,0,256,"external capabilities").map(c=>add(c,null)).sort((a,b)=>cmp(a.id,b.id));
 const models=distinct(list(raw.models,1,128,"models").map(m=>{rec(m,["id","version","requires","provides","rules"],"model");const id=token(m.id,"model id"),version=ver(m.version);return {id,version,requires:distinct(list(m.requires,1,128,"requirements").map(requirement),x=>x.id,"requirement").sort((a,b)=>cmp(a.id,b.id)),provides:list(m.provides,1,128,"provided capabilities").map(c=>add(c,id)).sort((a,b)=>cmp(a.id,b.id)),rawRules:list(m.rules,1,128,"rules")}}),m=>m.id,"model");
 const dependencies=new Map(),byModel=new Map(models.map(m=>[m.id,m])),slots=new Map(),regional=new Map();
 for(const m of models){
  const ds=new Set(),required=new Set();
  for(const r of m.requires){const c=caps.get(r.id);if(!c||r.version!==c.version||r.kind!==c.kind||r.unit!==c.unit)throw Error("Missing or incompatible capability: "+r.id);required.add(r.id);const owner=owners.get(r.id);if(owner!==null)ds.add(owner)}
  dependencies.set(m.id,ds);
  const outputs=new Set(),own=new Set(m.provides.map(c=>c.id));
  m.rules=distinct(m.rawRules.map(r=>{
   rec(r,["id","output","combine","when"],"rule");const id=token(r.id,"rule id"),output=token(r.output,"rule output");
   if(!own.has(output)||outputs.has(output))throw Error("Unbound or duplicate rule output: "+output);outputs.add(output);
   if(!["all","any"].includes(r.combine))throw Error("Invalid rule combination");
   const when=distinct(list(r.when,1,32,"rule predicates").map(p=>predicate(p,caps,required)),p=>p.id,"force predicate").sort((a,b)=>cmp(a.id,b.id));
   const scope=caps.get(output).regions;for(const p of when){const available=new Set(caps.get(p.capability).regions);if(scope.some(region=>!available.has(region)))throw Error("Capability scope mismatch: "+p.capability)}
   return {id,output,combine:r.combine,when};
  }),r=>r.id,"rule").sort((a,b)=>cmp(a.id,b.id));
  if(outputs.size!==own.size)throw Error("Provided capability without writer");
  delete m.rawRules;
 }
 // All v1 dependencies are same-tick. Delayed feedback is not yet supported.
 const order=[],remaining=new Set(byModel.keys());
 while(remaining.size){const ready=[...remaining].filter(id=>[...dependencies.get(id)].every(d=>!remaining.has(d))).sort(cmp);if(!ready.length)throw Error("Synchronous model dependency cycle");for(const id of ready){remaining.delete(id);order.push(id)}}
 let priority=0;
 for(const id of order){const model=byModel.get(id);
  for(const rule of model.rules){const output=caps.get(rule.output),registry=new ForceRegistry();
   // Different reference quantities for one resource would alias a metric.
   const refs=new Map(),temporal=[];for(const p of rule.when){
    if(p.kind==="temporal"){
     temporal.push({predicate:p,onTrue:compileTemporal(p.onTrue.operator),onFalse:compileTemporal(p.onFalse.operator),trueInitial:BigInt(p.onTrue.initial),falseInitial:BigInt(p.onFalse.initial),threshold:BigInt(p.threshold)});continue;
    }
    if(refs.has(p.capability)&&refs.get(p.capability)!==p.reference)throw Error("Inconsistent capability normalization");refs.set(p.capability,p.reference);registry.register({id:p.id,channel:p.channel,metric:p.capability,unit:"ratio",scale:p.scale,...(p.lower===undefined?{}:{lower:p.lower}),...(p.upper===undefined?{}:{upper:p.upper})})
   }
   const scope=new Set(output.regions);
   for(const region of scope){if(slots.size>=100000)throw Error("Model regional slot limit exceeded");
    const key=JSON.stringify([id,rule.id,region]),slot={key,region,model,rule,output,registry,refs,temporal,priority};
    slots.set(key,slot);const row=regional.get(region)??[];row.push(slot);regional.set(region,row);
   }priority++;
  }
 }
 const definition=canonical({version:1,external,models:models.sort((a,b)=>cmp(a.id,b.id))}),profile=JSON.stringify(definition);
 function read(world,c,region){
  if(c.kind==="condition"){const s=world.condition(region,c.binding);if(!s||typeof s.value!=="boolean")throw Error("Missing condition capability: "+c.id);return {value:s.value,lastEvent:s.lastEvent}}
  const s=world.resource(region,c.binding);if(!s||s.unit!==c.unit||typeof s.amount!=="bigint"||s.amount<0n)throw Error("Missing or incompatible resource capability: "+c.id);
  return {amount:String(s.amount),lastEvent:world.resourceLastEvent(region,c.binding)};
 }
 function conditionAnchor(world,slot,c,s){
  if(s.lastEvent===null)return 0n;
  const e=world.events(s.lastEvent-1,1)[0];
  if(!e||e.id!==s.lastEvent||e.kind!=="condition"||e.region!==slot.region||e.condition!==c.binding||e.after!==s.value||typeof e.at!=="bigint"||e.at>world.time)throw Error("Invalid temporal condition anchor");
  return e.at;
 }
 function evaluate(world,slot){
  const measurements={},inputs=[],temporal=[],flips=[];
  for(const [id,reference] of slot.refs){const c=caps.get(id),s=read(world,c,slot.region);
   // Deterministic saturated millionths of reference quantity; exact stock
   // remains BigInt in MacroWorld, never stored as a floating quantity.
   const value=c.kind==="condition"?Number(s.value):Number((BigInt(s.amount)>=BigInt(reference)?1000000n:BigInt(s.amount)*1000000n/BigInt(reference)))/1000000;
   measurements[id]={unit:"ratio",value};inputs.push({capability:id,version:c.version,kind:c.kind,unit:c.unit,binding:c.binding,...s,ratio:value,...(reference===undefined?{}:{reference})});
  }
  const assessment=slot.registry.evaluate({template:"region",state:"active"},measurements);
  if(assessment.unknown.length)throw Error("Unresolved model measurement");
  const pressures=assessment.forces.map(f=>({id:f.forceId,pressure:f.pressure,above:slot.rule.when.find(p=>p.id===f.forceId).above}));
  const matches=pressures.map(p=>p.pressure>p.above);
  for(const t of slot.temporal){
   const p=t.predicate,c=caps.get(p.capability),s=read(world,c,slot.region),at=conditionAnchor(world,slot,c,s),operator=s.value?t.onTrue:t.onFalse,anchor={value:s.value?t.trueInitial:t.falseInitial,at};
   const value=operator.at(anchor,world.time),threshold=t.threshold,relation=p.relation,met=relation==="gte"?value>=threshold:relation==="gt"?value>threshold:relation==="lte"?value<=threshold:value<threshold;
   const transition=operator.nextTransition(anchor,{threshold,relation,from:world.time}),index=matches.length;matches.push(met);
   if(transition!==null)flips.push({at:transition,index});
   inputs.push({capability:c.id,version:c.version,kind:c.kind,unit:c.unit,binding:c.binding,...s});
   temporal.push({id:p.id,capability:c.id,operator:operator.definition().id,operatorVersion:1,unit:operator.definition().unit,anchor:{value:String(anchor.value),at:String(at)},value:String(value),threshold:String(threshold),relation,met,nextTransition:transition===null?null:String(transition)});
  }
  const combine=xs=>slot.rule.combine==="all"?xs.every(Boolean):xs.some(Boolean);
  const desired=combine(matches),current=read(world,slot.output,slot.region);
  // Each anchored trajectory is monotonic. Examine simultaneous flips as a
  // batch; schedule only a change in the combined predicate, not irrelevant
  // individual crossings. A source change invalidates this forecast.
  let deadline=null;flips.sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:a.index-b.index);
  for(let i=0;i<flips.length;){const at=flips[i].at;while(i<flips.length&&flips[i].at===at){const j=flips[i++].index;matches[j]=!matches[j]}
   if(combine(matches)!==desired){deadline=at;break}
  }
  return {desired,current,inputs,pressures,...(slot.temporal.length?{temporal,deadline}:{})};
 }
 function install(scheduler){
  const world=scheduler.world;
  // Validate physical binding and units before registering any rule.
  for(const c of caps.values())for(const region of c.regions)read(world,c,region);
  let cursor=null;const stats={plannerCalls:0,regionalEvaluations:0,executionEvaluations:0,commits:0};
  scheduler.register({id:ruleId,
   saveState:()=>({profile,cursor}),
   loadState:s=>{if(!s||s.profile!==profile||s.cursor!==world.effectRevision)throw Error("Incompatible compiled model checkpoint");cursor=s.cursor},
   planDelta({world,time,revisit}){
    const changes=world.changesSince(cursor??0),dirty=new Set(cursor===null||changes.global?regional.keys():changes.regions.filter(r=>regional.has(r))),remove=new Set(),upsert=[];
    // Static capability regions are explicit; topology alone cannot add a binding.
    for(const task of revisit){const slot=slots.get(task.key);if(!slot)throw Error("Unknown model revisit");dirty.add(slot.region)}
    stats.plannerCalls++;
    for(const region of [...dirty].sort(cmp))for(const slot of regional.get(region)){
     stats.regionalEvaluations++;const p=evaluate(world,slot);
     if(p.current.value!==p.desired)upsert.push({key:slot.key,at:time,priority:slot.priority});
     else if(p.deadline!==undefined&&p.deadline!==null)upsert.push({key:slot.key,at:p.deadline,priority:slot.priority});else remove.add(slot.key);
    }
    cursor=changes.cursor;return {upsert,remove:[...remove]};
   },
   execute({world,activation}){
    const slot=slots.get(activation.key);if(!slot||activation.priority!==slot.priority||activation.payload!==null||activation.source!=="planned")throw Error("Invalid compiled model activation");
    stats.executionEvaluations++;const p=evaluate(world,slot);
    if(p.current.value===p.desired)return;
    const causes=[...new Set(p.inputs.map(x=>x.lastEvent).filter(x=>x!==null))].sort((a,b)=>a-b);
    world.setCondition({region:slot.region,id:slot.output.binding,value:p.desired,reason:"Compiled model "+slot.model.id+"/"+slot.rule.id,causes,evidence:{version:1,model:slot.model.id,modelVersion:slot.model.version,rule:slot.rule.id,output:slot.output.id,outputVersion:slot.output.version,inputs:p.inputs,pressures:p.pressures,combine:slot.rule.combine,desired:p.desired,...(p.temporal?{temporal:p.temporal}:{})}});
    stats.commits++;
   }
  });
  return {inspect({model,rule,region}){const slot=slots.get(JSON.stringify([model,rule,region]));if(!slot)throw Error("Unknown model slot");return evaluate(world,slot)},stats:()=>({...stats,slots:slots.size,regions:regional.size})};
 }
 return {definition:()=>clone(definition),order:()=>[...order],install};
}
export {compileModels,ruleId};
