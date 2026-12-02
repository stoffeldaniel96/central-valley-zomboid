import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { normalizeElaborations, planBatches, realizeBatch } from "./history-batches.mjs";

const clone=v=>decodeCheckpoint(encodeCheckpoint(v));
const nonempty=(v,label)=>{if(typeof v!=="string"||!v.trim())throw Error("Invalid "+label);return v};
const integer=(v,label)=>{if(typeof v!=="bigint"||v<0n)throw Error("Invalid "+label);return v};
const page=(after,limit)=>{if(!Number.isSafeInteger(after)||after<0||!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid history page")};
const kinds=new Set(["transition","transfer","activity","interaction","resource-flow","condition","detail"]);
const mechanisms=new Set(["opportunity","interaction","resource-flow","lifecycle","condition","detail","external"]);
const facets=new Set(["occurrence","participant","resource","effect","batch-plan"]);

// This is a projection of committed history, not another simulation or a
// source of world truth. Never infer facts from a caller's reason string.
function projectOccurrence(e){
  if(!kinds.has(e.kind))throw Error("Unsupported committed event kind: "+e.kind);
  const roles=[],effects=[],anchors=[];
  const anchor=(region,relation)=>{
    nonempty(region,"historical region");
    if(!anchors.some(a=>a.region===region&&a.relation===relation))anchors.push({region,relation});
  };
  const role=(key,region,ranges)=>{
    if(!Array.isArray(ranges)||!ranges.length)throw Error("Missing historical role ranges");
    for(const r of ranges)if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start)throw Error("Invalid historical range");
    roles.push({key,region,ranges:[...ranges].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)});
    anchor(region,"participant");
  };
  let mechanism={kind:"external",id:null};
  if(e.opportunity)mechanism={kind:"opportunity",id:e.opportunity.id};
  else if(e.lifecycle)mechanism={kind:"lifecycle",id:e.lifecycle.requirement};
  else if(e.kind==="interaction")mechanism={kind:"interaction",id:e.interactionId};
  else if(e.kind==="resource-flow")mechanism={kind:"resource-flow",id:e.flowId};
  else if(e.kind==="condition")mechanism={kind:"condition",id:e.condition};
  else if(e.kind==="detail")mechanism={kind:"detail",id:e.profile};
  if(e.region)anchor(e.region,"scope");
  switch(e.kind){
    case "transition":
      for(const [i,p] of e.effects.entries()){
        role("affected:"+i,p.region,p.ranges);
        effects.push({kind:"state",region:p.region,role:"affected:"+i,from:e.from,to:e.to,ranges:p.ranges});
        anchor(p.region,"effect");
      }
      break;
    case "transfer":
      role("moved",e.from,e.ranges);anchor(e.from,"source");anchor(e.to,"destination");
      effects.push({kind:"transfer",from:e.from,to:e.to,role:"moved",ranges:e.ranges});
      break;
    case "activity":
      role("actor",e.region,e.ranges);
      if(e.opportunity?.restoration)effects.push({kind:"reserve",region:e.region,role:"actor",...e.opportunity.restoration});
      break;
    case "interaction":
      for(const p of e.participants)role("participant:"+p.id,e.region,p.ranges);
      for(const p of e.effects)effects.push({kind:"state",region:e.region,role:"participant:"+p.role,from:p.from,to:p.to,ranges:p.ranges});
      if(e.created.length){
        role("created",e.region,e.created);
        effects.push({kind:"creation",region:e.region,role:"created",ranges:e.created});
      }
      break;
    case "resource-flow":
      if(e.participants)role("workers",e.participants.region,e.participants.ranges);
      break;
    case "condition":
      effects.push({kind:"condition",region:e.region,id:e.condition,before:e.before,after:e.after});
      break;
    case "detail":
      role("subject",e.region,e.ranges);
      effects.push({kind:"detail",region:e.region,role:"subject",profile:e.profile,before:e.before,after:e.after});
      break;
  }
  const resources=e.opportunity?.resources??e.resources??[];
  for(const s of resources){
    anchor(s.region,"stock");
    effects.push({kind:"resource",...s});
  }
  const causes=[...new Set([...(e.causes??[]),...(e.opportunity?.causes??[])])].sort((a,b)=>a-b);
  if(causes.some(c=>!Number.isSafeInteger(c)||c<1||c>=e.id))throw Error("Invalid occurrence cause");
  return clone({eventId:e.id,at:e.at,kind:e.kind,mechanism,reason:e.reason,causes,anchors,roles,effects,
    requirements:e.requirements??[],evidence:e.opportunity?.evidence??e.evidence??null,
    lifecycle:e.lifecycle??null,flowKind:e.flowKind??null,boundary:e.boundary??null,...(e.kind==="interaction"?{batches:e.batches}:{})});
}

// Declarative historical hooks choose which committed facts can be discovered.
// Names describe record categories, never an assertion that an item exists.
// Hook definitions belong to the versioned scenario provider, not save data.
function historicalHooks(definitions=[]){
  if(!Array.isArray(definitions))throw Error("Invalid historical hooks");
  const seen=new Set();
  return definitions.map(h=>{
    if(!h||typeof h!=="object")throw Error("Invalid historical hook");
    const id=nonempty(h.id,"hook id"),kind=nonempty(h.kind,"residue kind");
    if(seen.has(id)||!facets.has(h.facet))throw Error("Invalid or duplicate historical hook");
    seen.add(id);
    const match=h.match??{};
    if(!match||typeof match!=="object"||Array.isArray(match)||Object.keys(match).some(k=>!["kind","mechanism","rule","role","effect","relation"].includes(k)))throw Error("Invalid historical hook selector");
    if(match.kind!==undefined&&!kinds.has(match.kind)||match.mechanism!==undefined&&!mechanisms.has(match.mechanism))throw Error("Unknown historical selector");
    for(const k of ["rule","role","effect","relation"])if(match[k]!==undefined)nonempty(match[k],k);
    if(match.role!==undefined&&h.facet!=="participant"||match.effect!==undefined&&h.facet!=="effect"||match.relation!==undefined&&h.facet!=="occurrence")throw Error("Selector does not apply to facet");
    return clone({id,kind,facet:h.facet,match,...(h.site===undefined?{}:{site:nonempty(h.site,"historical site")})});
  });
}

// Sites are authored recording features in the baseline, not generated
// objects. A hook can write an entry only where its committed fact occurred.
function historicalContract({hooks=[],sites=[],elaborations=[]}={}){
  if(!Array.isArray(sites))throw Error("Invalid historical sites");
  const known=new Set();
  const normalized=sites.map(s=>{
    const id=nonempty(s.id,"site id"),region=nonempty(s.region,"site region"),medium=nonempty(s.medium,"site medium");
    if(known.has(id))throw Error("Duplicate historical site");
    known.add(id);return {id,region,medium};
  });
  const checked=historicalHooks(hooks);
  for(const h of checked)if(h.site!==undefined&&!known.has(h.site))throw Error("Unknown historical hook site");
  return {hooks:checked,sites:normalized,elaborations:normalizeElaborations(elaborations)};
}

function hookFacts(o,h){
  const m=h.match;
  if(m.kind!==undefined&&m.kind!==o.kind||m.mechanism!==undefined&&m.mechanism!==o.mechanism.kind||m.rule!==undefined&&m.rule!==o.mechanism.id)return [];
  switch(h.facet){
    case "occurrence":return o.anchors.filter(a=>m.relation===undefined||a.relation===m.relation).map(a=>({region:a.region,fact:{relation:a.relation}}));
    case "participant":return o.roles.filter(r=>m.role===undefined||r.key===m.role).map(r=>({region:r.region,fact:{role:r.key,ranges:r.ranges}}));
    case "batch-plan":return o.elaboration?.status==="ready"?[{region:o.anchors.find(a=>a.relation==="scope").region,fact:o.elaboration}]:[];
    case "resource":return o.effects.filter(e=>e.kind==="resource").map(e=>({region:e.region,fact:e}));
    case "effect":return o.effects.filter(e=>m.effect===undefined||e.kind===m.effect).flatMap(e=>e.kind==="transfer"?[{region:e.from,fact:{...e,relation:"source"}},{region:e.to,fact:{...e,relation:"destination"}}]:[{region:e.region,fact:e}]);
  }
}


class HistoricalArchive{
  #world;#branch;#hooks;#elaborations=new Map();#byHook=new Map();#sites=new Map();#settled;#cursor=0;
  #residue=[];#regions=new Map();#siteEntries=new Map();#byId=new Map();
  constructor({world,branch="root",hooks=[],sites=[],elaborations=[],isSettled=()=>true}){
    if(!world||typeof world.events!=="function"||typeof isSettled!=="function")throw Error("Invalid historical world");
    this.#world=world;this.#branch=nonempty(branch,"branch");this.#settled=isSettled;
    const contract=historicalContract({hooks,sites,elaborations});this.#hooks=contract.hooks;
    for(const r of contract.elaborations)this.#elaborations.set(r.interaction,r);
    for(const h of this.#hooks)this.#byHook.set(h.id,h);
    for(const s of contract.sites){
      world.summary(s.region); // Validate the declared baseline region.
      this.#sites.set(s.id,s);
    }
  }
  get cursor(){return this.#cursor}
  sync(){
    if(!this.#settled())throw Error("Historical archive requires settled boundary");
    const count=this.#world.eventCount;
    if(count<this.cursor)throw Error("Historical ledger rewound");
    while(this.cursor<count){
      for(const event of this.#world.events(this.cursor,Math.min(1024,count-this.cursor))){
        if(event.id!==this.cursor+1)throw Error("Noncontiguous historical ledger");
        const o=this.#project(event),records=[];
        for(const h of this.#hooks){
          const site=h.site===undefined?null:this.#sites.get(h.site);
          for(const [index,p] of hookFacts(o,h).entries()){
            if(site&&site.region!==p.region)continue;
            records.push({id:JSON.stringify([event.id,h.id,index]),eventId:event.id,at:event.at,hook:h.id,
              kind:h.kind,region:p.region,facet:h.facet,index,
              representation:site?"authored-record":"logical",...(site?{site:site.id}:{})});
          }
        }
        // Index compact references, not duplicate event payloads. Rebuild the
        // fact from the immutable ledger on retrieval.
        for(const r of records){
          r.sequence=this.#residue.length+1;this.#residue.push(r);this.#byId.set(r.id,r);
          if(!this.#regions.has(r.region))this.#regions.set(r.region,[]);
          this.#regions.get(r.region).push(r);
          if(r.site!==undefined){
            if(!this.#siteEntries.has(r.site))this.#siteEntries.set(r.site,[]);
            this.#siteEntries.get(r.site).push(r);
          }
        }
        this.#cursor++;
      }
    }
    return {world:this.#world.id,branch:this.#branch,events:this.cursor,residue:this.#residue.length,sites:this.#sites.size};
  }
  #scope(value){return clone({world:this.#world.id,branch:this.#branch,...value})}
  #project(event){
    const o=projectOccurrence(event),rule=o.kind==="interaction"?this.#elaborations.get(o.mechanism.id):null;
    if(rule)o.elaboration=planBatches(o,rule);
    return o;
  }
  #get(eventId){
    if(!Number.isSafeInteger(eventId)||eventId<1||eventId>this.cursor)throw Error("Unknown historical occurrence");
    return this.#project(this.#world.events(eventId-1,1)[0]);
  }
  #view(r,o){
    const p=hookFacts(o,this.#byHook.get(r.hook))[r.index];
    if(!p||p.region!==r.region)throw Error("Historical residue reference mismatch");
    const {index,...meta}=r;
    return {...meta,fact:p.fact};
  }
  occurrence(eventId){this.sync();return this.#scope(this.#get(eventId))}
  occurrences({after=0,limit=1000}={}){
    page(after,limit);this.sync();if(after>this.cursor)throw Error("Invalid occurrence cursor");
    const occurrences=this.#world.events(after,limit).map(e=>this.#project(e)),next=after+occurrences.length;
    return this.#scope({occurrences,next,complete:next===this.cursor});
  }
  #focus(o,p,r,start,end){
    const range={...r,start,end};
    // Only role-specific effects can be narrowed. Aggregate stock quantities
    // and other roles are not divided or assigned by inference.
    const effects=o.effects.filter(e=>e.role===p.key).map(e=>{
      if(e.ranges){
        if(!e.ranges.some(q=>q.start<=start&&end<=q.end))throw Error("Role effect mismatch");
        return {...e,ranges:[range]};
      }
      if(e.kind==="reserve")return {...e,totalRestored:e.perEntity*(end-start)};
      return e;
    });
    return {eventId:o.eventId,at:o.at,kind:o.kind,mechanism:o.mechanism,role:p.key,region:p.region,
      range,effects,classification:"participant-focus",causes:o.causes};
  }
  // Refine a known occurrence only inside one actual historical range. This
  // does not create an event, imply a pairwise encounter, allocate an identity,
  // divide aggregate stock consumption, or consult present location.
  elaborate({eventId,role,ordinal,count=1n}){
    this.sync();const o=this.#get(eventId),start=integer(ordinal,"ordinal"),n=integer(count,"count");
    if(!n)throw Error("Empty historical elaboration");
    const p=o.roles.find(r=>r.key===role),r=p?.ranges.find(r=>r.start<=start&&start+n<=r.end);
    if(!r)throw Error("Elaboration exceeds historical role range");
    return this.#scope(this.#focus(o,p,r,start,start+n));
  }
  // Lazily partition even enormous cohorts into bounded, disjoint focuses.
  // The continuation cursor is the exclusive end of the last emitted range.
  partitionRole({eventId,role,maximum=1n,from=0n,limit=1000}){
    page(0,limit);integer(maximum,"maximum");integer(from,"from");
    if(!maximum)throw Error("Empty elaboration batch");
    this.sync();const o=this.#get(eventId),p=o.roles.find(r=>r.key===role);
    if(!p)throw Error("Unknown historical role");
    const focuses=[];let next=from,complete=true;
    outer:for(const r of p.ranges){
      let start=r.start>from?r.start:from;
      while(start<r.end){
        if(focuses.length===limit){complete=false;break outer}
        const end=start+maximum<r.end?start+maximum:r.end;
        focuses.push(this.#focus(o,p,r,start,end));next=end;start=end;
      }
    }
    return this.#scope({focuses,next,complete,total:p.ranges.reduce((s,r)=>s+r.end-r.start,0n)});
  }
  // A deterministic consistent assignment, not an independently committed event.
  elaborateBatch({eventId,index}){this.sync();return this.#scope(realizeBatch(this.#get(eventId),index))}
  partitionBatches({eventId,from=0n,limit=1000}){
    page(0,limit);integer(from,"batch cursor");this.sync();const o=this.#get(eventId),p=o.elaboration;
    if(!p||p.status!=="ready")throw Error("No consistent batch elaboration");
    if(from>p.batches)throw Error("Invalid batch cursor");
    const batches=[];let next=from;
    while(next<p.batches&&batches.length<limit)batches.push(realizeBatch(o,next++));
    return this.#scope({batches,next,complete:next===p.batches,total:p.batches});
  }
  // Only explicitly committed edges are traversed. A truncated graph exposes
  // the unexplored frontier rather than claiming causal completeness.
  causalTrace({eventId,limit=1000}){
    page(0,limit);this.sync();this.#get(eventId);
    const queue=[eventId],seen=new Set(queue),nodes=[];
    let i=0;
    while(i<queue.length&&nodes.length<limit){
      const o=this.#get(queue[i++]);nodes.push(o);
      for(const cause of o.causes)if(!seen.has(cause)){seen.add(cause);queue.push(cause)}
    }
    return this.#scope({eventId,nodes,frontier:queue.slice(i),complete:i===queue.length});
  }
  sites({region}={}){
    if(region!==undefined)nonempty(region,"site region");
    this.sync();return this.#scope({sites:[...this.#sites.values()].filter(s=>region===undefined||s.region===region)});
  }
  // Region is an exact historical anchor, not the entity's current region.
  // Site is an explicitly authored recording feature. Cursor is a global
  // residue sequence, valid across append-only refreshes.
  discover({region,site,kind,after=0,limit=1000,through}={}){
    if(region===undefined&&site===undefined)throw Error("Discovery requires region or site");
    if(region!==undefined)nonempty(region,"discovery region");
    if(site!==undefined&&!this.#sites.has(site))throw Error("Unknown historical site");
    page(after,limit);if(kind!==undefined)nonempty(kind,"residue kind");
    if(through!==undefined)integer(through,"discovery tick");
    this.sync();if(after>this.#residue.length)throw Error("Invalid residue cursor");
    const entries=(site===undefined?this.#regions.get(region):this.#siteEntries.get(site))??[];
    let lo=0,hi=entries.length;
    while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(entries[mid].sequence<=after)lo=mid+1;else hi=mid}
    const matches=[];let next=after,complete=true,lastId=null,o=null;
    for(let i=lo;i<entries.length;i++){
      const r=entries[i];if(through!==undefined&&r.at>through)break;
      if(region!==undefined&&r.region!==region||kind!==undefined&&r.kind!==kind)continue;
      if(matches.length===limit){complete=false;break}
      if(lastId!==r.eventId){o=this.#get(r.eventId);lastId=r.eventId}
      matches.push(this.#view(r,o));next=r.sequence;
    }
    return this.#scope({residue:matches,next,complete});
  }
  trace({region,site,id}){
    if(region===undefined&&site===undefined)throw Error("Trace requires region or site");
    if(region!==undefined)nonempty(region,"discovery region");
    if(site!==undefined&&!this.#sites.has(site))throw Error("Unknown historical site");
    nonempty(id,"residue id");this.sync();
    const r=this.#byId.get(id);
    if(!r||region!==undefined&&r.region!==region||site!==undefined&&r.site!==site)throw Error("Unknown historical residue");
    const o=this.#get(r.eventId);
    return this.#scope({residue:this.#view(r,o),occurrence:o});
  }
}

export { HistoricalArchive, historicalHooks, historicalContract, projectOccurrence };
