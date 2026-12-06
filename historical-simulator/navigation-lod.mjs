// Macro-first routing over authored aggregate edges. Fine chunk graphs are
// loaded only on explicit demand. A coarse route is a hypothesis, not proof
// of fine reachability, a capacity reservation, or committed traversal.
import {NavigationGraph} from "./navigation.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const budget=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000000;
const positive=x=>typeof x==="bigint"&&x>0n;
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const shape=(x,keys,label)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid "+label);return x};
class NavigationLOD{
 #graph;#definition;#edges;#summaries=new Map();#chunks=new Set();
 constructor({coarse,summaries}){
  this.#graph=new NavigationGraph(coarse);this.#definition=this.#graph.definition();
  this.#edges=new Map(this.#definition.edges.map(e=>[e.id,e]));
  if(!Array.isArray(summaries)||summaries.length>this.#edges.size)throw Error("Invalid navigation summaries");
  for(const s of summaries){
   shape(s,["edge","chunk","version","from","to"],"navigation summary");
   if(!this.#edges.has(s.edge)||this.#summaries.has(s.edge)||![s.chunk,s.version,s.from,s.to].every(token)||s.from===s.to)throw Error("Invalid navigation summary");
   this.#summaries.set(s.edge,{...s});this.#chunks.add(s.chunk);
  }
 }
 // Chunk versions identify immutable topology AND condition snapshots.
 // Providers are trusted to retain these versions for historical refinement.
 // No fine provider is consulted here, even for a very large background flow.
 plan({chunkVersions=[],...query}={}){
  if(!Array.isArray(chunkVersions)||chunkVersions.length>this.#chunks.size)throw Error("Invalid chunk versions");
  const overrides=new Map();
  for(const x of chunkVersions){
   shape(x,["chunk","version"],"chunk version");
   if(!this.#chunks.has(x.chunk)||!token(x.version)||overrides.has(x.chunk))throw Error("Invalid chunk version");
   overrides.set(x.chunk,x.version);
  }
  const access=[...(query.access??[])].sort(cmp),route=this.#graph.plan({...query,access});
  if(route.status!=="found")return {...route,classification:"hypothetical-coarse-route"};
  let at=0n;
  const segments=route.legs.map((leg,index)=>{
   const s=this.#summaries.get(leg.edge),start=at;at+=leg.ticks;
   return {...leg,index,start,end:at,detail:s?{chunk:s.chunk,version:overrides.get(s.chunk)??s.version,from:s.from,to:s.to}:null,classification:s?"aggregate-estimate":"explicit-coarse-link"};
  });
  return {...route,classification:"hypothetical-coarse-route",access,segments};
 }
 // This validates the shape and continuity of a trusted plan, not its
 // historical authenticity. Committed movement must pin its own provenance.
 #check(plan){
  if(plan?.graph!==this.#definition.id||plan.status!=="found"||plan.classification!=="hypothetical-coarse-route"||!token(plan.mode)||!positive(plan.requiredCapacity)||!Array.isArray(plan.access)||plan.access.length>64||plan.access.some(x=>!token(x))||!Array.isArray(plan.segments)||plan.segments.length>this.#edges.size||typeof plan.ticks!=="bigint"||plan.ticks<0n)throw Error("Invalid coarse plan");
  let from=plan.from,at=0n;
  for(const [i,s] of plan.segments.entries()){
   const e=this.#edges.get(s.edge),d=this.#summaries.get(s.edge);
   if(!e||s.index!==i||s.from!==from||s.from!==e.from||s.to!==e.to||s.kind!==e.kind||!positive(s.ticks)||s.start!==at||s.end!==at+s.ticks||typeof s.capacity!=="bigint"||s.capacity<plan.requiredCapacity||!e.modes.includes(plan.mode)||e.requires.some(x=>!plan.access.includes(x))||s.classification!==(d?"aggregate-estimate":"explicit-coarse-link")||(d?(!s.detail||s.detail.chunk!==d.chunk||s.detail.from!==d.from||s.detail.to!==d.to||!token(s.detail.version)):s.detail!==null))throw Error("Invalid coarse segment");
   from=s.to;at=s.end;
  }
  if(from!==plan.to||at!==plan.ticks)throw Error("Invalid coarse route continuity");
 }
 validatePlan(plan){this.#check(plan);return true}
 refine(plan,{focus=[],loadChunk,workBudget=100000,maxChunks=32}={}){
  this.#check(plan);
  if(!Array.isArray(focus)||focus.length>1024||new Set(focus).size!==focus.length||focus.some(x=>!this.#chunks.has(x))||!budget(workBudget)||!Number.isSafeInteger(maxChunks)||maxChunks<0||maxChunks>1024||typeof loadChunk!=="function")throw Error("Invalid refinement query");
  const selected=new Set(focus),loaded=new Map();let work=0,requests=0;
  const segments=plan.segments.map(s=>{
   const out={...structuredClone(s),resolution:"coarse",witness:null};
   if(!s.detail||!selected.has(s.detail.chunk))return out;
   if(work>=workBudget)return {...out,resolution:"work-budget"};
   const d=s.detail,key=canonical([d.chunk,d.version]);
   if(!loaded.has(key)){
    if(requests>=maxChunks)return {...out,resolution:"chunk-budget"};
    requests++;
    const chunk=loadChunk({chunk:d.chunk,version:d.version});
    if(chunk===null){loaded.set(key,null)}
    else{
     if(!chunk||chunk.chunk!==d.chunk||chunk.version!==d.version||!chunk.graph||!chunk.snapshot)throw Error("Chunk version mismatch");
     loaded.set(key,{graph:new NavigationGraph(chunk.graph),snapshot:structuredClone(chunk.snapshot)});
    }
   }
   const c=loaded.get(key);if(!c)return {...out,resolution:"detail-unavailable"};
   const route=c.graph.plan({from:d.from,to:d.to,mode:plan.mode,access:plan.access,requiredCapacity:plan.requiredCapacity,snapshot:c.snapshot,workBudget:workBudget-work});work+=route.work;
   if(route.status==="work-budget")return {...out,resolution:"work-budget"};
   if(route.status!=="found")return {...out,resolution:"incompatible-unreachable"};
   // Preserve coarse temporal boundaries. A faster detailed witness leaves
   // unallocated time, not invented waits or a claim of exact historical timing.
   if(route.ticks>s.ticks)return {...out,resolution:"incompatible-duration",minimumTicks:route.ticks};
   return {...out,resolution:"compatible-detail",witness:{...route,classification:"hypothetical-refinement-witness",unallocatedTicks:s.ticks-route.ticks}};
  });
  return {classification:"hypothetical-mixed-resolution-route",graph:plan.graph,revision:plan.revision,from:plan.from,to:plan.to,mode:plan.mode,ticks:plan.ticks,work,chunkRequests:requests,segments,complete:segments.every(s=>!s.detail||!selected.has(s.detail.chunk)||s.resolution==="compatible-detail")};
 }
}
export {NavigationLOD};
