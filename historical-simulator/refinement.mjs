// H3D: bounded individual refinement over a single authoritative macro world.

function refText(v,k){if(typeof v!=="string"||!v.trim())throw Error("Invalid "+k);return v}

function refOrdinal(v){if(typeof v==="number"&&!Number.isSafeInteger(v))throw Error("Unsafe ordinal");if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid ordinal");const n=BigInt(v);if(n<0n)throw Error("Negative ordinal");return n}

function refLimit(v,k){if(!Number.isSafeInteger(v)||v<1)throw Error("Invalid "+k);return v}

function refData(v,depth=0){
  if(depth>32)throw Error("Detail nesting limit");
  if(v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="bigint"||(typeof v==="number"&&Number.isFinite(v)))return v;
  if(Array.isArray(v))return v.map(x=>refData(x,depth+1));
  if(!v||typeof v!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error("Invalid detail data");
  return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,refData(x,depth+1)]));
}

function refObject(v){const data=refData(v);if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Expected detail object");return data}

function refHash(text){let h=14695981039346656037n;for(let i=0;i<text.length;i++){h=BigInt.asUintN(64,(h^BigInt(text.charCodeAt(i)))*1099511628211n)}return h}

function refRandom(key){
  let x=refHash(key);
  return ()=>{x=BigInt.asUintN(64,x+0x9e3779b97f4a7c15n);let z=x;z=BigInt.asUintN(64,(z^(z>>30n))*0xbf58476d1ce4e5b9n);z=BigInt.asUintN(64,(z^(z>>27n))*0x94d049bb133111ebn);z^=z>>31n;return Number(z>>11n)/9007199254740992};
}

class RefinementStore {
  #world;#seed;#limit;#profiles=new Map();#active=new Map();
  constructor({world,seed="0",maxActive=10000}){if(!world||typeof world.commitDetail!=="function")throw Error("Macro world required");this.#world=world;this.#seed=refText(seed,"seed");this.#limit=refLimit(maxActive,"active limit")}
  get activeCount(){return this.#active.size}
  get capacity(){return this.#limit}
  register({template,id,version,generate,mutable=[]}){
    refText(template,"template");refText(id,"profile id");refText(version,"profile version");
    if(this.#profiles.has(template)||!this.#world.templates().some(t=>t.id===template)||typeof generate!=="function"||!Array.isArray(mutable))throw Error("Invalid or duplicate profile");
    const fields=new Set(mutable.map(k=>refText(k,"mutable field")));
    const key=JSON.stringify([id,version,this.#seed,template]);
    this.#world.bindDetailProfile(template,key);
    this.#profiles.set(template,{key,id,version,generate,mutable:fields});
    return {template,id,version,key};
  }
  #profile(template){const p=this.#profiles.get(template);if(!p)throw Error("No refinement profile for "+template);return p}
  #prepare(entity){
    const p=this.#profile(entity.template),revision=this.#world.revision;
    const key=JSON.stringify([this.#world.id,String(entity.ordinal),entity.template,p.key]);
    // Immutable identity inputs only. Current region, time and lifecycle are not seed inputs.
    const baseline=refObject(p.generate({world:this.#world.id,ordinal:entity.ordinal,template:entity.template,random:refRandom(key)}));
    if([...p.mutable].some(k=>Object.hasOwn(baseline,k)))throw Error("Mutable fields overlap immutable baseline");
    if(this.#world.revision!==revision)throw Error("Profile provider mutated world");
    return {key:p.key,baseline};
  }
  #snapshot(entity,entry){
    const d=this.#world.detail(entity.ordinal,entry.key);
    return {entity,profile:entry.key,baseline:refData(entry.baseline),details:d.fields,version:d.version,lastEvent:d.lastEvent,revision:this.#world.revision,active:this.#active.has(entity.ordinal)};
  }
  inspect(ordinal){
    const e=this.#world.locate(refOrdinal(ordinal)),entry=this.#active.get(e.ordinal)??this.#prepare(e);
    return this.#snapshot(e,entry);
  }
  refine(ordinal){
    const e=this.#world.locate(refOrdinal(ordinal));
    if(!this.#active.has(e.ordinal)){
      if(this.#active.size>=this.#limit)throw Error("Refinement capacity exceeded");
      this.#active.set(e.ordinal,this.#prepare(e));
    }
    return this.#snapshot(e,this.#active.get(e.ordinal));
  }
  refineBatch({region,template,state,after=null,limit=100}={}){
    refLimit(limit,"batch limit");limit=Math.min(limit,this.#limit);const cursor=after===null?-1n:refOrdinal(after);
    const ranges=[...this.#world.ranges(region,state,template)].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
    const ids=[];let complete=true;
    for(const r of ranges){
      for(let id=r.start>cursor?r.start:cursor+1n;id<r.end;id++){
        if(ids.length===limit){complete=false;break}
        ids.push(id);
      }
      if(!complete)break;
    }
    const newCount=ids.reduce((n,id)=>n+(this.#active.has(id)?0:1),0);
    if(this.#active.size+newCount>this.#limit)throw Error("Refinement capacity exceeded");
    const entries=ids.map(id=>{const e=this.#world.locate(id);return {e,entry:this.#active.get(id)??this.#prepare(e)}});
    for(const {e,entry} of entries)this.#active.set(e.ordinal,entry);
    return {entities:entries.map(({e,entry})=>this.#snapshot(e,entry)),next:ids.at(-1)??after,complete};
  }
  release(ordinal){return this.#active.delete(refOrdinal(ordinal))}
  releaseAll(){const n=this.#active.size;this.#active.clear();return n}
  update({ordinal,expectedRevision,expectedVersion,fields,reason,causes=[]}){
    const id=refOrdinal(ordinal),e=this.#world.locate(id),entry=this.#active.get(id);
    if(!entry)throw Error("Entity must be refined before updating details");
    const p=this.#profile(e.template),data=refObject(fields);
    if(Object.keys(data).some(k=>!p.mutable.has(k)))throw Error("Undeclared mutable detail field");
    return this.#world.commitDetail({ordinal:id,profile:entry.key,expectedRevision,expectedVersion,fields:data,reason,causes});
  }
}

function createDensePopulationProfile({world,population,regions,dataset,template="human",fallback=()=>({source:"unmapped"})}){
  refText(dataset,"dataset");refText(template,"template");
  if(world.time!==0n||world.eventCount!==0||!Array.isArray(regions)||!regions.length||typeof fallback!=="function")throw Error("Dense mapping requires initial world");
  const spans=[],seen=new Set();let mapped=0n;
  for(const binding of regions){
    const region=refText(binding.region,"world region"),local=refText(binding.populationRegion,"population region");
    if(seen.has(local))throw Error("Duplicate local region");seen.add(local);
    const p=population.region(local),ranges=[...world.ranges(region,undefined,template)].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
    let offset=0n;
    for(const r of ranges){spans.push({start:r.start,end:r.end,first:BigInt(p.firstCitizen)+offset});offset+=r.end-r.start}
    if(offset!==BigInt(p.count))throw Error("Dense mapping population count mismatch");
    mapped+=offset;
  }
  if(mapped!==BigInt(population.size))throw Error("Dense mapping must cover local dataset");
  spans.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
  for(let i=1;i<spans.length;i++)if(spans[i-1].end>spans[i].start)throw Error("Overlapping world bindings");
  return identity=>{
    if(identity.template!==template)throw Error("Dense mapping template mismatch");
    const id=identity.ordinal;let lo=0,hi=spans.length-1;
    while(lo<=hi){
      const mid=Math.floor((lo+hi)/2),s=spans[mid];
      if(id<s.start)hi=mid-1;else if(id>=s.end)lo=mid+1;else{
        const local=Number(s.first+id-s.start),c=population.citizen(local);
        return {source:"dense-population",dataset,localId:local,initialAge:c.age,baselineHomeRegion:c.homeRegion,householdId:JSON.stringify([dataset,"household",c.householdId]),establishmentId:c.establishmentId===null?null:JSON.stringify([dataset,"establishment",c.establishmentId]),baselineRole:c.role,routine:population.routine(local).map(r=>({...r,...(r.householdId!==undefined?{householdId:JSON.stringify([dataset,"household",r.householdId])}:{}),...(r.establishmentId!==undefined?{establishmentId:JSON.stringify([dataset,"establishment",r.establishmentId])}:{})}))};
      }
    }
    return fallback(identity);
  };
}

export { RefinementStore, createDensePopulationProfile };
