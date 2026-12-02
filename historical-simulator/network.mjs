// H3B: directed dependencies and bounded, authoritative resource flows.

function netText(v,k){if(typeof v!=="string"||!v.trim())throw new Error("Invalid "+k);return v}

function netInt(v,k,min=0n){if(typeof v==="number"&&!Number.isSafeInteger(v))throw new Error("Unsafe "+k);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw new Error("Invalid "+k);const n=BigInt(v);if(n<min)throw new Error("Invalid "+k);return n}

function netCopy(v){if(Array.isArray(v))return v.map(netCopy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,netCopy(x)]));return v}

function netMin(a,b){return a<b?a:b}

function netKey(region,id){return JSON.stringify([region,id])}

class DependencyGraph {
  #nodes=new Set();#edges=new Map();#out=new Map();#in=new Map();
  add({id,from,to,kind="dependency"}){
    netText(id,"edge id");netText(from,"source");netText(to,"destination");netText(kind,"edge kind");
    if(this.#edges.has(id)||from===to)throw new Error("Invalid or duplicate edge");
    const edge={id,from,to,kind};this.#edges.set(id,edge);
    for(const n of [from,to])this.#nodes.add(n);
    if(!this.#out.has(from))this.#out.set(from,[]);this.#out.get(from).push(edge);
    if(!this.#in.has(to))this.#in.set(to,[]);this.#in.get(to).push(edge);
    return {...edge};
  }
  incoming(node){return (this.#in.get(node)??[]).map(e=>({...e}))}
  outgoing(node){return (this.#out.get(node)??[]).map(e=>({...e}))}
  downstream(node,{kind}={}){
    const seen=new Set([node]),queue=[node];
    for(let i=0;i<queue.length;i++)for(const e of this.#out.get(queue[i])??[]){
      if((kind===undefined||kind===e.kind)&&!seen.has(e.to)){seen.add(e.to);queue.push(e.to)}
    }
    return queue.slice(1);
  }
}

class ResourceNetwork {
  #world;#graph=new DependencyGraph();#flows=new Map();#derived=new Map();#conditionGraph=new DependencyGraph();#installed=false;
  constructor({world}){this.#world=world}
  #open(){if(this.#installed)throw new Error("Network configuration is frozen")}
  #leaf(region){netText(region,"region");if(this.#world.summary(region).children.length)throw new Error("Stock flows require leaf containers");return region}
  #stock(r){const region=this.#leaf(r.region),id=netText(r.id,"stock id"),unit=netText(r.unit,"unit"),s=this.#world.resource(region,id);if(!s||s.unit!==unit)throw new Error("Unknown or incompatible stock");return {region,id,unit}}
  #conditions(values=[]){if(!Array.isArray(values))throw new Error("Invalid condition requirements");return values.map(r=>{if(typeof r.value!=="boolean"||!this.#world.condition(r.region,r.id))throw new Error("Unknown condition or invalid expected value");return {region:r.region,id:r.id,value:r.value}})}
  #schedule(def){const period=netInt(def.period,"period",1n),first=netInt(def.first??this.#world.time+period,"first tick");const priority=def.priority??0;if(!Number.isSafeInteger(priority))throw new Error("Invalid priority");return {period,first,priority}}
  #recipe(values){if(!Array.isArray(values))throw new Error("Invalid recipe");const seen=new Set();return values.map(v=>{const s=this.#stock(v),k=netKey(s.region,s.id);if(seen.has(k))throw new Error("Duplicate recipe stock");seen.add(k);return {...s,perBatch:netInt(v.perBatch,"batch quantity",1n),...(v.target!==undefined?{target:netInt(v.target,"target stock")}:{})}})}
  addProduction(def){
    this.#open();const id=netText(def.id,"flow id");if(this.#flows.has(id))throw new Error("Duplicate flow");
    const inputs=this.#recipe(def.inputs??[]),outputs=this.#recipe(def.outputs);
    if(inputs.some(i=>i.target!==undefined||outputs.some(o=>netKey(i.region,i.id)===netKey(o.region,o.id)))||!outputs.length||(!inputs.length&&!def.boundary)||(inputs.length&&def.boundary!==undefined))throw new Error("Invalid production recipe");
    const boundary=def.boundary===undefined?undefined:netText(def.boundary,"boundary");
    let workers=null;if(def.workers){const w=def.workers;this.#leaf(w.region);const t=this.#world.templates().find(t=>t.id===w.template);if(!t||(t.states&&!t.states.includes(w.state)))throw new Error("Unknown worker template/state");workers={region:w.region,template:w.template,state:netText(w.state,"worker state"),batchesPerWorker:netInt(w.batchesPerWorker??1,"worker capacity",1n)}}
    const flow={id,kind:"production",inputs,outputs,boundary,workers,requirements:this.#conditions(def.requirements),maxBatches:netInt(def.maxBatches,"batch capacity",1n),...this.#schedule(def)};
    this.#flows.set(id,flow);
    return netCopy(flow);
  }
  addRoute(def){
    this.#open();const id=netText(def.id,"route id");if(this.#flows.has(id))throw new Error("Duplicate flow");
    const from=this.#stock({region:def.from,id:def.resource,unit:def.unit}),to=this.#stock({region:def.to,id:def.resource,unit:def.unit});if(from.region===to.region)throw new Error("Route requires different containers");
    const flow={id,kind:"transport",inputs:[{...from,perBatch:1n}],outputs:[{...to,perBatch:1n,target:netInt(def.target,"target stock")}],requirements:this.#conditions(def.requirements),maxBatches:netInt(def.capacity,"route capacity",1n),sourceFloor:netInt(def.sourceFloor??0,"source floor"),workers:null,...this.#schedule(def)};
    this.#graph.add({id,from:from.region,to:to.region,kind:"transport"});this.#flows.set(id,flow);
    return netCopy(flow);
  }
  addDependency({id,from,to,kind="dependency"}){
    this.#open();this.#world.summary(from);this.#world.summary(to);return this.#graph.add({id,from,to,kind});
  }
  addDerivedCondition({id,target,sources,mode="all"}){
    this.#open();netText(id,"derived id");if(this.#derived.has(id)||!["all","any"].includes(mode)||!Array.isArray(sources)||!sources.length)throw new Error("Invalid derived condition");
    if(!this.#world.condition(target.region,target.id))throw new Error("Unknown target condition");
    const key=netKey(target.region,target.id),requirements=this.#conditions(sources);
    if([...this.#derived.values()].some(d=>netKey(d.target.region,d.target.id)===key))throw new Error("Duplicate derived target");
    const keys=requirements.map(r=>netKey(r.region,r.id));
    if(new Set(keys).size!==keys.length||keys.some(k=>k===key||this.#conditionGraph.downstream(key).includes(k)))throw new Error("Cyclic or duplicate condition dependency");
    keys.forEach((k,i)=>this.#conditionGraph.add({id:JSON.stringify([id,i]),from:k,to:key,kind:"condition"}));
    const d={id,target:{region:target.region,id:target.id},sources:requirements,mode};this.#derived.set(id,d);return netCopy(d);
  }
  downstream(region,options){return this.#graph.downstream(region,options)}
  conditionDownstream(region,id){return this.#conditionGraph.downstream(netKey(region,id)).map(k=>{const [region,id]=JSON.parse(k);return {region,id}})}
  outgoing(region){return this.#graph.outgoing(region)}
  incoming(region){return this.#graph.incoming(region)}
  preview(id){
    const f=this.#flows.get(id),w=this.#world;if(!f)throw new Error("Unknown flow");
    const reasons=[],checks=f.requirements.map(r=>({...r,actual:w.condition(r.region,r.id)}));
    for(const c of checks)if(c.actual?.value!==c.value)reasons.push("blocked dependency: "+c.region+"/"+c.id);
    let batches=f.maxBatches,workers=null;
    for(const i of f.inputs){
      const s=w.resource(i.region,i.id),floor=f.kind==="transport"?f.sourceFloor:0n,available=s.amount>floor?s.amount-floor:0n;
      batches=netMin(batches,available/i.perBatch);
    }
    for(const o of f.outputs)if(o.target!==undefined){const s=w.resource(o.region,o.id),room=o.target>s.amount?o.target-s.amount:0n;batches=netMin(batches,room/o.perBatch)}
    if(f.workers){
      const p=f.workers,n=w.summary(p.region).byTemplate[p.template]?.counts[p.state]??0n;batches=netMin(batches,n*p.batchesPerWorker);
      if(batches)workers={region:p.region,template:p.template,state:p.state,count:(batches+p.batchesPerWorker-1n)/p.batchesPerWorker};
    }
    if(!batches)reasons.push("no feasible batch");
    const quantities=list=>list.map(s=>({region:s.region,id:s.id,unit:s.unit,amount:s.perBatch*batches}));
    return {id,kind:f.kind,revision:w.revision,batches,eligible:!reasons.length,reasons,checks,workers,inputs:quantities(f.inputs),outputs:quantities(f.outputs)};
  }
  execute(id){
    const p=this.preview(id),f=this.#flows.get(id);if(!p.eligible)return {preview:p,event:null};
    const event=this.#world.commitResourceFlow({expectedRevision:p.revision,flowId:id,kind:f.kind,inputs:p.inputs,outputs:p.outputs,boundary:f.boundary,requirements:f.requirements,workers:p.workers,reason:"Resolved resource flow: "+id,evidence:{batches:p.batches,policy:"bounded recipe/route"}});
    return {preview:p,event};
  }
  install(scheduler,{id="resource-network",conditionPriority=-1000,resume=false}={}){
    this.#open();netText(id,"rule id");if(!Number.isSafeInteger(conditionPriority))throw new Error("Invalid condition priority");
    if(scheduler.world!==this.#world)throw new Error("Scheduler world mismatch");
    if(!resume&&[...this.#flows.values()].some(f=>f.first<this.#world.time))throw Error("Flow starts in past");
    if([...this.#flows.values()].some(f=>f.priority<=conditionPriority+this.#derived.size))throw new Error("Flow priority must follow derived condition propagation");
    const depths=new Map();
    const depth=d=>{if(depths.has(d.id))return depths.get(d.id);const parents=[...this.#derived.values()].filter(p=>d.sources.some(s=>netKey(s.region,s.id)===netKey(p.target.region,p.target.id)));const n=parents.length?1+Math.max(...parents.map(depth)):0;depths.set(d.id,n);return n;};
    for(const d of this.#derived.values())depth(d);
    const conditionRule=id+".conditions";
    const evaluate=d=>{
      const checks=d.sources.map(s=>({expected:s.value,condition:this.#world.condition(s.region,s.id)}));
      const value=d.mode==="all"?checks.every(c=>c.condition?.value===c.expected):checks.some(c=>c.condition?.value===c.expected);
      return {value,causes:checks.map(c=>c.condition?.lastEvent).filter(v=>v!=null)};
    };
    const byRegion=new Map();let conditionCursor=null;
    for(const d of this.#derived.values())for(const region of new Set([d.target.region,...d.sources.map(s=>s.region)])){
      if(!byRegion.has(region))byRegion.set(region,new Set());byRegion.get(region).add(d.id);
    }
    scheduler.register({id:conditionRule,saveState:()=>({cursor:conditionCursor}),loadState:s=>{conditionCursor=s.cursor},planDelta:({time,revisit})=>{
      const changes=this.#world.changesSince(conditionCursor??0),dirty=new Set(revisit.map(t=>t.key)),upsert=[],remove=[];
      if(conditionCursor===null||changes.global)for(const id of this.#derived.keys())dirty.add(id);
      else for(const region of changes.regions)for(const id of byRegion.get(region)??[])dirty.add(id);
      for(const id of dirty){
        const d=this.#derived.get(id);
        if(this.#world.condition(d.target.region,d.target.id).value!==evaluate(d).value)upsert.push({key:id,at:time,priority:conditionPriority+depths.get(id),payload:id});
        else remove.push(id);
      }
      conditionCursor=changes.cursor;return {upsert,remove};
    },execute:({activation})=>{const d=this.#derived.get(activation.payload),e=evaluate(d);if(this.#world.condition(d.target.region,d.target.id).value!==e.value)this.#world.setCondition({...d.target,value:e.value,causes:e.causes,reason:"Derived dependency: "+d.id})}});
    scheduler.register({id,execute:({activation,time,schedule})=>{const f=this.#flows.get(activation.payload);this.execute(f.id);schedule(id,{key:f.id,at:time+f.period,priority:f.priority,payload:f.id})}});
    if(!resume)for(const f of this.#flows.values())scheduler.schedule(id,{key:f.id,at:f.first,priority:f.priority,payload:f.id});
    this.#installed=true;
  }
}

export { DependencyGraph, ResourceNetwork };
