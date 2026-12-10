import { selectExact } from "./selection.mjs";
import { selector, matches } from "./forces.mjs";

// H3C: generic co-location interactions; no per-identity pair expansion.

function ixText(v,k){if(typeof v!=="string"||!v.trim())throw Error("Invalid "+k);return v}

function ixInt(v,k,min=0n){if(typeof v==="number"&&!Number.isSafeInteger(v))throw Error("Unsafe "+k);if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid "+k);const n=BigInt(v);if(n<min)throw Error("Invalid "+k);return n}

function ixCopy(v){if(Array.isArray(v))return v.map(ixCopy);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,ixCopy(x)]));return v}

function ixMin(a,b){return a<b?a:b}

function ixKey(template,state){return JSON.stringify([template,state])}

class InteractionRegistry {
  #defs=new Map();
  register(def){
    const id=ixText(def.id,"interaction id");
    if(this.#defs.has(id)||!Array.isArray(def.roles)||!def.roles.length)throw Error("Duplicate or empty interaction");
    const seen=new Set();
    const roles=def.roles.map(r=>{
      const role=ixText(r.id,"role id");if(seen.has(role))throw Error("Duplicate role");seen.add(role);
      return {id:role,selector:selector(r.selector),perBatch:ixInt(r.perBatch??1,"participants per batch",1n),...(r.to===undefined?{}:{to:ixText(r.to,"destination state")})};
    });
    if(!Array.isArray(def.creation??[])||!Array.isArray(def.costs??[])||!Array.isArray(def.requirements??[])||!Array.isArray(def.containerKinds??[]))throw Error("Invalid interaction effects");
    const creation=(def.creation??[]).map(c=>({template:ixText(c.template,"creation template"),state:ixText(c.state,"creation state"),perBatch:ixInt(c.perBatch,"creations per batch",1n)}));
    const costs=(def.costs??[]).map(c=>({id:ixText(c.id,"stock id"),unit:ixText(c.unit,"stock unit"),perBatch:ixInt(c.perBatch,"cost per batch",1n)}));
    const requirements=(def.requirements??[]).map(r=>{if(typeof r.value!=="boolean")throw Error("Invalid condition requirement");return {region:r.region===undefined?null:ixText(r.region,"condition region"),id:ixText(r.id,"condition id"),value:r.value}});
    if(!roles.some(r=>r.to!==undefined)&&!creation.length&&!costs.length)throw Error("Interaction needs a committed effect");
    const period=ixInt(def.period,"period",1n),first=def.first===undefined?null:ixInt(def.first,"first tick");
    const priority=def.priority??0;if(!Number.isSafeInteger(priority))throw Error("Invalid priority");
    const d={id,roles,creation,costs,requirements,period,first,priority,maxBatches:ixInt(def.maxBatches,"batch cap",1n),containerKinds:[...new Set((def.containerKinds??[]).map(k=>ixText(k,"container kind")))]};
    this.#defs.set(id,d);return ixCopy(d);
  }
  definitions(){return [...this.#defs.values()].map(ixCopy)}
  get(id){const d=this.#defs.get(id);if(!d)throw Error("Unknown interaction");return ixCopy(d)}
}

class InteractionEngine {
  #world;#registry;#limit;#selection;#installed=false;
  constructor({world,registry,maxCombinations=4096,selectRanges=null}){
    if(selectRanges!==null&&typeof selectRanges!=="function")throw Error("Invalid interaction selection provider");
    this.#selection=selectRanges;
    if(!Number.isSafeInteger(maxCombinations)||maxCombinations<1)throw Error("Invalid combination bound");
    this.#world=world;this.#registry=registry;this.#limit=maxCombinations;
  }
  preview(id,region){
    const d=this.#registry.get(id),w=this.#world,s=w.summary(region),revision=w.revision;
    const blocked=reason=>({id,region,revision,eligible:false,batches:0n,reason});
    if(s.children.length||d.containerKinds.length&&!d.containerKinds.includes(s.kind))return blocked("ineligible contact container");
    const requirements=d.requirements.map(r=>({...r,region:r.region??region}));
    if(requirements.some(r=>w.condition(r.region,r.id)?.value!==r.value))return blocked("unsatisfied contact condition");
    const templates=new Map(w.templates().map(t=>[t.id,t]));
    for(const c of d.creation){const t=templates.get(c.template);if(!t||!t.creationStates.includes(c.state))return blocked("creation state not allowed")}
    let cap=d.maxBatches;
    const costMap=new Map();
    for(const c of d.costs){
      const stock=w.resource(region,c.id);
      if(!stock||stock.unit!==c.unit)return blocked("unknown or incompatible stock");
      if(!costMap.has(c.id))costMap.set(c.id,{...c,perBatch:0n,stock:stock.amount});
      costMap.get(c.id).perBatch+=c.perBatch;
    }
    for(const c of costMap.values())cap=ixMin(cap,c.stock/c.perBatch);
    if(!cap)return blocked("insufficient stock");
    const cohorts=[];
    for(const [template,t] of Object.entries(s.byTemplate))for(const [state,count] of Object.entries(t.counts)){
      if(count)cohorts.push({template,state,count,tags:templates.get(template).tags,key:ixKey(template,state)});
    }
    cohorts.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
    const choices=d.roles.map(r=>cohorts.filter(c=>matches(r.selector,c)&&(r.to===undefined||w.canTransition(c.template,c.state,r.to,"interaction"))));
    if(choices.some(c=>!c.length))return blocked("no eligible co-located roles");
    let explored=0,best=null;const selected=[],used=new Map();
    const search=(i,bound)=>{
      if(i===d.roles.length){
        if(!best||bound>best.batches)best={batches:bound,roles:selected.map((c,j)=>({id:d.roles[j].id,template:c.template,state:c.state,count:d.roles[j].perBatch*bound,...(d.roles[j].to===undefined?{}:{to:d.roles[j].to})}))};
        return;
      }
      for(const c of choices[i]){
        if(++explored>this.#limit)throw Error("Interaction combination budget exceeded; refine selectors");
        const previous=used.get(c.key)??0n,required=previous+d.roles[i].perBatch;
        const next=ixMin(bound,c.count/required);
        if(!next||best&&next<=best.batches)continue;
        used.set(c.key,required);selected.push(c);search(i+1,next);selected.pop();
        if(previous)used.set(c.key,previous);else used.delete(c.key);
        if(best?.batches===cap)return;
      }
    };
    search(0,cap);
    if(!best)return blocked("insufficient distinct participants");
    return {id,region,revision,eligible:true,batches:best.batches,roles:best.roles,requirements,creation:d.creation.map(c=>({template:c.template,state:c.state,count:c.perBatch*best.batches})),costs:[...costMap.values()].map(c=>({region,id:c.id,unit:c.unit,amount:c.perBatch*best.batches})),evidence:{contact:"shared-leaf",selection:"bounded deterministic cohort matching",combinations:explored}};
  }
  execute(id,region,{causes=[]}={}){
    const p=this.preview(id,region);
    if(!p.eligible)return {preview:p,event:null};
    let roles=p.roles,evidence=p.evidence;
    if(this.#selection){
      let remaining=[...this.#world.ranges(region)];
      roles=roles.map(role=>{
        const eligible=remaining.filter(r=>r.template===role.template&&r.state===role.state);
        const ranges=this.#selection(eligible,role.count,JSON.stringify([String(this.#world.time),this.#world.eventCount,id,region,role.id]));
        const selected=selectExact(remaining,ranges);
        if(selected.count!==role.count||selected.selected.some(r=>r.template!==role.template||r.state!==role.state))throw Error("Invalid interaction selection");
        remaining=selected.rest;return {...role,ranges};
      });
      evidence={...evidence,identitySelection:"provider exact ranges"};
    }
    const event=this.#world.commitInteraction({expectedRevision:p.revision,region,interactionId:id,batches:p.batches,roles,creation:p.creation,costs:p.costs,requirements:p.requirements,evidence,reason:"Resolved interaction: "+id,causes});
    return {preview:p,event};
  }
  install(scheduler,{id="interactions",region,resume=false}={}){
    if(this.#installed||scheduler.world!==this.#world)throw Error("Invalid interaction installation");
    const world=this.#world,defs=this.#registry.definitions().map(d=>({...d,first:d.first??world.time+d.period}));
    if(!resume&&defs.some(d=>d.first<world.time))throw Error("Interaction starts in past");
    const byId=new Map(defs.map(d=>[d.id,d])),attempted=new Map();
    const remote=new Map(),engine=this;let leaves=new Set(),cursor=null;
    for(const d of defs)for(const req of d.requirements)if(req.region!==null){
      if(!remote.has(req.region))remote.set(req.region,new Set());remote.get(req.region).add(d.id);
    }
    scheduler.register({id,saveState:()=>({cursor,leaves:[...leaves],attempted:[...attempted],first:defs.map(d=>[d.id,d.first])}),loadState:s=>{cursor=s.cursor;leaves=new Set(s.leaves);attempted.clear();for(const [k,v] of s.attempted)attempted.set(k,v);for(const [id,first] of s.first){const d=byId.get(id);if(!d)throw Error("Unknown restored interaction");d.first=first}},planDeltaSteps:function*({time,revisit,batch}){
      let items=0;
      const boundary=()=>{if(++items<batch)return false;items=0;return true};
      const changes=world.changesSince(cursor??0),initial=cursor===null,dirty=new Map(),remove=new Set(),upsert=[];
      const mark=(leaf,d)=>{const key=JSON.stringify([d.id,leaf]);dirty.set(key,{leaf,d})};
      if(initial||changes.topology){
        const nextLeaves=new Set();
        for(const leaf of world.leafIds(region)){nextLeaves.add(leaf);if(boundary())yield}
        for(const leaf of leaves){
          if(!nextLeaves.has(leaf))for(const d of defs){remove.add(JSON.stringify([d.id,leaf]));if(boundary())yield}
          if(boundary())yield;
        }
        for(const leaf of nextLeaves){
          if(!leaves.has(leaf))for(const d of defs){mark(leaf,d);if(boundary())yield}
          if(boundary())yield;
        }
        leaves=nextLeaves;
      }
      if(!initial){
        if(changes.global){
          for(const leaf of leaves){for(const d of defs){mark(leaf,d);if(boundary())yield}if(boundary())yield}
        }else for(const changed of changes.regions){
          if(leaves.has(changed))for(const d of defs){mark(changed,d);if(boundary())yield}
          for(const id of remote.get(changed)??[])for(const leaf of leaves){mark(leaf,byId.get(id));if(boundary())yield}
          if(boundary())yield;
        }
      }
      for(const t of revisit){remove.add(t.key);if(leaves.has(t.payload.region))mark(t.payload.region,byId.get(t.payload.id));if(boundary())yield}
      for(const [key,{leaf,d}] of dirty){
        if(boundary())yield;
        if(!engine.preview(d.id,leaf).eligible){remove.add(key);continue}
        const last=attempted.get(key);
        let due=time<=d.first?d.first:d.first+((time-d.first+d.period-1n)/d.period)*d.period;
        if(last!==undefined&&due<=last)due=last+d.period;
        remove.delete(key);upsert.push({key,at:due,priority:d.priority,payload:{id:d.id,region:leaf}});
      }
      cursor=changes.cursor;return {upsert,remove:[...remove]};
    },execute:({activation,time})=>{
      const p=activation.payload,d=byId.get(p.id);
      if(!d)throw Error("Unknown planned interaction");
      attempted.set(activation.key,time);
      return this.execute(p.id,p.region);
    }});
    this.#installed=true;
  }
}

export { InteractionRegistry, InteractionEngine };
