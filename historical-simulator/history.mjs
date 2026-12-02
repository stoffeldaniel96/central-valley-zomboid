import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

const clone=v=>decodeCheckpoint(encodeCheckpoint(v));
const nonempty=(v,label)=>{if(typeof v!=="string"||!v.trim())throw Error("Invalid "+label);return v};
const integer=(v,label)=>{if(typeof v!=="bigint"||v<0n)throw Error("Invalid "+label);return v};
const page=(after,limit)=>{if(!Number.isSafeInteger(after)||after<0||!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error("Invalid history page")};
const kinds=new Set(["transition","transfer","activity","interaction","resource-flow","condition","detail"]);
const mechanisms=new Set(["opportunity","interaction","resource-flow","lifecycle","condition","detail","external"]);
const facets=new Set(["occurrence","participant","resource","effect"]);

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
    roles.push({key,region,ranges});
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
    lifecycle:e.lifecycle??null,flowKind:e.flowKind??null,boundary:e.boundary??null});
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
    return clone({id,kind,facet:h.facet,match});
  });
}

function hookFacts(o,h){
  const m=h.match;
  if(m.kind!==undefined&&m.kind!==o.kind||m.mechanism!==undefined&&m.mechanism!==o.mechanism.kind||m.rule!==undefined&&m.rule!==o.mechanism.id)return [];
  switch(h.facet){
    case "occurrence":return o.anchors.filter(a=>m.relation===undefined||a.relation===m.relation).map(a=>({region:a.region,fact:{relation:a.relation}}));
    case "participant":return o.roles.filter(r=>m.role===undefined||r.key===m.role).map(r=>({region:r.region,fact:{role:r.key,ranges:r.ranges}}));
    case "resource":return o.effects.filter(e=>e.kind==="resource").map(e=>({region:e.region,fact:e}));
    case "effect":return o.effects.filter(e=>m.effect===undefined||e.kind===m.effect).flatMap(e=>e.kind==="transfer"?[{region:e.from,fact:{...e,relation:"source"}},{region:e.to,fact:{...e,relation:"destination"}}]:[{region:e.region,fact:e}]);
  }
}

class HistoricalArchive{
  #world;#branch;#hooks;#settled;#occurrences=[];#residue=[];#regions=new Map();
  constructor({world,branch="root",hooks=[],isSettled=()=>true}){
    if(!world||typeof world.events!=="function"||typeof isSettled!=="function")throw Error("Invalid historical world");
    this.#world=world;this.#branch=nonempty(branch,"branch");this.#hooks=historicalHooks(hooks);this.#settled=isSettled;
  }
  get cursor(){return this.#occurrences.length}
  sync(){
    if(!this.#settled())throw Error("Historical archive requires settled boundary");
    const count=this.#world.eventCount;
    if(count<this.cursor)throw Error("Historical ledger rewound");
    while(this.cursor<count){
      for(const event of this.#world.events(this.cursor,Math.min(1024,count-this.cursor))){
        if(event.id!==this.cursor+1)throw Error("Noncontiguous historical ledger");
        const o=projectOccurrence(event),records=[];
        for(const h of this.#hooks){
          for(const [index,p] of hookFacts(o,h).entries()){
            records.push({id:JSON.stringify([event.id,h.id,index]),eventId:event.id,at:event.at,hook:h.id,
              kind:h.kind,region:p.region,facet:h.facet,representation:"logical",fact:p.fact});
          }
        }
        // Prepare the complete projection before exposing this event.
        this.#occurrences.push(o);
        for(const r of records){
          r.sequence=this.#residue.length+1;this.#residue.push(r);
          if(!this.#regions.has(r.region))this.#regions.set(r.region,[]);
          this.#regions.get(r.region).push(r);
        }
      }
    }
    return {world:this.#world.id,branch:this.#branch,events:this.cursor,residue:this.#residue.length};
  }
  #scope(value){return clone({world:this.#world.id,branch:this.#branch,...value})}
  occurrence(eventId){
    this.sync();
    if(!Number.isSafeInteger(eventId)||eventId<1||eventId>this.cursor)throw Error("Unknown historical occurrence");
    return this.#scope(this.#occurrences[eventId-1]);
  }
  occurrences({after=0,limit=1000}={}){
    page(after,limit);this.sync();if(after>this.cursor)throw Error("Invalid occurrence cursor");
    const occurrences=this.#occurrences.slice(after,after+limit),next=after+occurrences.length;
    return this.#scope({occurrences,next,complete:next===this.cursor});
  }
  // Refine a known occurrence only inside one actual historical range. This
  // does not create an event, imply a pairwise encounter, allocate an identity,
  // divide stock consumption, or consult a participant's present location.
  elaborate({eventId,role,ordinal,count=1n}){
    const o=this.occurrence(eventId),start=integer(ordinal,"ordinal"),n=integer(count,"count");
    if(!n)throw Error("Empty historical elaboration");
    const p=o.roles.find(r=>r.key===role),r=p?.ranges.find(r=>r.start<=start&&start+n<=r.end);
    if(!r)throw Error("Elaboration exceeds historical role range");
    return this.#scope({eventId,at:o.at,kind:o.kind,mechanism:o.mechanism,role,region:p.region,
      range:{...r,start,end:start+n},classification:"participant-focus",causes:o.causes});
  }
  // Region is an exact historical anchor, not the entity's current region.
  // Cursor is a global residue sequence, valid across append-only refreshes.
  discover({region,kind,after=0,limit=1000,through}={}){
    nonempty(region,"discovery region");page(after,limit);
    if(kind!==undefined)nonempty(kind,"residue kind");
    if(through!==undefined)integer(through,"discovery tick");
    this.sync();if(after>this.#residue.length)throw Error("Invalid residue cursor");
    const entries=this.#regions.get(region)??[];
    let lo=0,hi=entries.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(entries[mid].sequence<=after)lo=mid+1;else hi=mid}
    const matches=[];let next=after,complete=true;
    for(let i=lo;i<entries.length;i++){
      const r=entries[i];if(through!==undefined&&r.at>through)break;
      if(kind!==undefined&&r.kind!==kind)continue;
      if(matches.length===limit){complete=false;break}
      matches.push(r);next=r.sequence;
    }
    return this.#scope({residue:matches,next,complete});
  }
  trace({region,id}){
    nonempty(region,"discovery region");nonempty(id,"residue id");this.sync();
    const r=(this.#regions.get(region)??[]).find(r=>r.id===id);
    if(!r)throw Error("Unknown historical residue");
    return this.#scope({residue:r,occurrence:this.#occurrences[r.eventId-1]});
  }
}

export { HistoricalArchive, historicalHooks, projectOccurrence };
