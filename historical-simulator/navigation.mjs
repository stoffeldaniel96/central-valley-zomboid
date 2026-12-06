// Hierarchical navigation reference. Nested networks connect only through
// explicit adjacent-level portals. Exact bounded search, no movement authority,
// capacity reservation, implicit Euclidean shortcuts or live world mutation.
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const positive=x=>nat(x)&&x>0n;
const safe=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
function shape(x,keys,label){
 if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid "+label);
 return x;
}
function ids(xs,label,{empty=true}={}){
 if(!Array.isArray(xs)||xs.length>64||!empty&&!xs.length||xs.some(x=>!token(x))||new Set(xs).size!==xs.length)throw Error("Invalid "+label);
 return [...xs].sort(cmp);
}
const order=(a,b)=>cmp(a.cost,b.cost)||cmp(a.node,b.node);
class MinHeap{
 #rows=[];
 get size(){return this.#rows.length}
 push(x){const a=this.#rows;let i=a.length;a.push(x);while(i){const p=(i-1)>>1;if(order(a[p],x)<=0)break;a[i]=a[p];i=p}a[i]=x}
 pop(){const a=this.#rows,first=a[0],last=a.pop();if(a.length){let i=0;while(2*i+1<a.length){let c=2*i+1;if(c+1<a.length&&order(a[c+1],a[c])<0)c++;if(order(a[c],last)>=0)break;a[i]=a[c];i=c}a[i]=last}return first}
}
class NavigationGraph{
 #definition;#scopes=new Map();#nodes=new Map();#edges=new Map();#out=new Map();
 constructor(raw){
  shape(raw,["version","id","scopes","nodes","edges"],"navigation graph");
  if(raw.version!==1||!token(raw.id)||!Array.isArray(raw.scopes)||!raw.scopes.length||raw.scopes.length>100000||!Array.isArray(raw.nodes)||!raw.nodes.length||raw.nodes.length>200000||!Array.isArray(raw.edges)||raw.edges.length>1000000)throw Error("Invalid navigation graph");
  for(const s of raw.scopes){
   shape(s,["id","parent","kind"],"navigation scope");
   if(!token(s.id)||s.parent!==null&&!token(s.parent)||!token(s.kind)||this.#scopes.has(s.id))throw Error("Invalid navigation scope");
   this.#scopes.set(s.id,{id:s.id,parent:s.parent,kind:s.kind});
  }
  if([...this.#scopes.values()].filter(s=>s.parent===null).length!==1)throw Error("Navigation requires a single root scope");
  for(const s of this.#scopes.values()){
   let p=s,seen=new Set();
   while(p){if(seen.has(p.id)||seen.size>=32)throw Error("Invalid navigation scope hierarchy");seen.add(p.id);if(p.parent===null)break;p=this.#scopes.get(p.parent);if(!p)throw Error("Unknown parent scope")}
  }
  for(const n of raw.nodes){
   shape(n,["id","scope","kind"],"navigation node");
   if(!token(n.id)||!this.#scopes.has(n.scope)||!token(n.kind)||this.#nodes.has(n.id))throw Error("Invalid navigation node");
   this.#nodes.set(n.id,{id:n.id,scope:n.scope,kind:n.kind});
  }
  for(const e of raw.edges){
   shape(e,["id","from","to","kind","ticks","capacity","modes","requires"],"navigation edge");
   const a=this.#nodes.get(e.from),b=this.#nodes.get(e.to);
   if(!token(e.id)||this.#edges.has(e.id)||!a||!b||a===b||!positive(e.ticks)||!nat(e.capacity)||!["link","portal"].includes(e.kind))throw Error("Invalid navigation edge");
   const same=a.scope===b.scope,adjacent=this.#scopes.get(a.scope).parent===b.scope||this.#scopes.get(b.scope).parent===a.scope;
   if(e.kind==="link"?!same:!adjacent)throw Error("Navigation edge violates scope hierarchy");
   const edge={id:e.id,from:e.from,to:e.to,kind:e.kind,ticks:e.ticks,capacity:e.capacity,modes:ids(e.modes,"navigation modes",{empty:false}),requires:ids(e.requires??[],"navigation requirements")};
   this.#edges.set(e.id,edge);const list=this.#out.get(e.from)??[];list.push(edge);this.#out.set(e.from,list);
  }
  for(const list of this.#out.values())list.sort((a,b)=>cmp(a.id,b.id));
  const ordered=m=>[...m.values()].sort((a,b)=>cmp(a.id,b.id));
  this.#definition={version:1,id:raw.id,scopes:ordered(this.#scopes),nodes:ordered(this.#nodes),edges:ordered(this.#edges)};
 }
 definition(){return structuredClone(this.#definition)}
 scopePath(node){
  const n=this.#nodes.get(node);if(!n)throw Error("Unknown navigation node");const path=[];let s=this.#scopes.get(n.scope);
  while(s){path.push(s.id);s=s.parent===null?null:this.#scopes.get(s.parent)}return path.reverse();
 }
 // Explicit caller-provided availability boundary. This is a plan-time
 // snapshot, not authority over the actual condition or capacity.
 #snapshot(raw){
  shape(raw,["revision","changes"],"navigation snapshot");
  if(!safe(raw.revision,0,Number.MAX_SAFE_INTEGER)||!Array.isArray(raw.changes)||raw.changes.length>this.#edges.size)throw Error("Invalid navigation snapshot");
  const changes=new Map();
  for(const x of raw.changes){
   shape(x,["edge","open","ticks","capacity","sourceEvent"],"navigation change");
   if(!this.#edges.has(x.edge)||changes.has(x.edge)||typeof x.open!=="boolean"||x.ticks!==undefined&&!positive(x.ticks)||x.capacity!==undefined&&!nat(x.capacity)||x.sourceEvent!==undefined&&!safe(x.sourceEvent,1,Number.MAX_SAFE_INTEGER))throw Error("Invalid navigation change");
   changes.set(x.edge,{...x});
  }
  return {revision:raw.revision,changes};
 }
 plan({from,to,mode,access=[],requiredCapacity=1n,snapshot={revision:0,changes:[]},workBudget=100000}={}){
  if(!this.#nodes.has(from)||!this.#nodes.has(to)||!token(mode)||!positive(requiredCapacity)||!safe(workBudget,0,10000000))throw Error("Invalid navigation query");
  const tags=new Set(ids(access,"navigation access")),s=this.#snapshot(snapshot),heap=new MinHeap(),distance=new Map([[from,0n]]),previous=new Map(),settled=new Set();
  const opening={graph:this.#definition.id,revision:s.revision,from,to,mode,requiredCapacity},result=(status,work)=>({...opening,status,work,classification:"hypothetical-route-plan"});
  let work=0;
  heap.push({node:from,cost:0n});
  while(heap.size){
   if(work>=workBudget)return result("work-budget",work);work++;
   const q=heap.pop();
   if(settled.has(q.node)||distance.get(q.node)!==q.cost)continue;
   settled.add(q.node);
   if(q.node===to){
    const legs=[];let current=to;
    while(current!==from){const leg=previous.get(current);if(!leg)throw Error("Navigation predecessor gap");legs.push(leg);current=leg.from}
    legs.reverse();
    const capacity=legs.length?legs.reduce((n,e)=>n<e.capacity?n:e.capacity,legs[0].capacity):null;
    return {...result("found",work),ticks:q.cost,bottleneckCapacity:capacity,nodes:[from,...legs.map(e=>e.to)],legs,scopeCrossings:legs.filter(e=>e.kind==="portal").length,sourceEvents:[...new Set(legs.map(e=>e.sourceEvent).filter(Number.isSafeInteger))].sort(cmp)};
   }
   for(const edge of this.#out.get(q.node)??[]){
    if(work>=workBudget)return result("work-budget",work);work++;
    const change=s.changes.get(edge.id),capacity=change?.capacity??edge.capacity,ticks=change?.ticks??edge.ticks;
    if(change?.open===false||capacity<requiredCapacity||!edge.modes.includes(mode)||edge.requires.some(t=>!tags.has(t))||settled.has(edge.to))continue;
    const cost=q.cost+ticks,old=distance.get(edge.to);
    // Stable tie policy: first shortest path reached by sorted edge IDs and
    // cost/node queue order. Positive costs guarantee settled predecessors.
    if(old!==undefined&&old<=cost)continue;
    distance.set(edge.to,cost);previous.set(edge.to,{edge:edge.id,from:edge.from,to:edge.to,kind:edge.kind,ticks,capacity,sourceEvent:change?.sourceEvent??null});heap.push({node:edge.to,cost});
   }
  }
  return result("unreachable",work);
 }
}
export {NavigationGraph};
