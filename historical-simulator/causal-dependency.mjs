// Actor-attributed causal structure, not an executable world model.
// Directed edges run from prerequisite/cause to dependent/consequence.
// A positive lag is a temporal dependency; zero-lag SCCs need an explicit
// solver before numerical inference. No edge grants resources or assent.
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid causal dependency contract");return x};
const bounded=(x,n)=>{if(!Array.isArray(x)||x.length>n)throw Error("Causal dependency budget exceeded");return x};
const unique=(xs,key)=>{if(new Set(xs.map(key)).size!==xs.length)throw Error("Duplicate causal dependency identity");return xs};
const anchors=x=>unique(bounded(x,64).map(n=>{if(!Number.isSafeInteger(n)||n<1)throw Error("Invalid causal evidence");return n}),n=>n).sort(cmp);
const kinds=["motivation","resource","capability","activity","condition","relationship","obligation","observation","belief","context"];
const relations=["requires","enables","consumes","produces","impairs","maintains","exposes","influences"];
function scope(rows){return unique(bounded(rows,64).map(r=>{
 plain(r,["key","revision"]);
 if(!token(r.key)||!token(r.revision))throw Error("Invalid causal context revision");
 return {key:r.key,revision:r.revision};
}),r=>r.key).sort((a,b)=>cmp(a.key,b.key))}
function normalizeDependencyGraph(raw){
 plain(raw,["version","id","actor","asOf","validUntil","context","evidence","nodes","edges"]);
 if(raw.version!==1||!token(raw.id)||!nat(raw.actor)||!nat(raw.asOf)||!nat(raw.validUntil)||raw.validUntil<=raw.asOf)throw Error("Invalid causal graph identity or validity");
 const context=scope(raw.context),evidence=anchors(raw.evidence),known=new Set(evidence);
 const provenance=x=>{const a=anchors(x);if(a.some(n=>!known.has(n)))throw Error("Missing causal graph evidence");return a};
 const nodes=unique(bounded(raw.nodes,128).map(n=>{
  plain(n,["id","kind","evidence"]);
  if(!token(n.id)||!kinds.includes(n.kind))throw Error("Invalid causal node");
  return {id:n.id,kind:n.kind,evidence:provenance(n.evidence)};
 }),n=>n.id).sort((a,b)=>cmp(a.id,b.id));
 if(!nodes.length)throw Error("Empty causal dependency graph");
 const ids=new Set(nodes.map(n=>n.id));
 const edges=unique(bounded(raw.edges,512).map(e=>{
  plain(e,["id","from","to","relation","lag","mechanism","evidence"]);
  if(!token(e.id)||!ids.has(e.from)||!ids.has(e.to)||!relations.includes(e.relation)||!nat(e.lag)||!token(e.mechanism))throw Error("Invalid causal edge");
  return {id:e.id,from:e.from,to:e.to,relation:e.relation,lag:e.lag,mechanism:e.mechanism,evidence:provenance(e.evidence)};
 }),e=>e.id).sort((a,b)=>cmp(a.id,b.id));
 return {version:1,id:raw.id,actor:raw.actor,asOf:raw.asOf,validUntil:raw.validUntil,context,evidence,nodes,edges};
}
// Only declared dependencies participate in cache validity. Extra unrelated
// actor-context revisions do not invalidate this product. Expiry is exclusive.
function dependencyGraphValid(raw,{actor,at,context}){
 const g=normalizeDependencyGraph(raw),current=new Map(scope(context).map(r=>[r.key,r.revision]));
 return actor===g.actor&&nat(at)&&at>=g.asOf&&at<g.validUntil&&g.context.every(r=>current.get(r.key)===r.revision);
}
// Tarjan on the bounded node set. Parallel edges are retained for provenance.
function components(nodes,edges){
 const adj=new Map(nodes.map(n=>[n.id,[]]));
 for(const e of edges)adj.get(e.from).push(e.to);
 const index=new Map(),low=new Map(),stack=[],active=new Set(),out=[];let cursor=0;
 function visit(v){
  index.set(v,cursor);low.set(v,cursor++);stack.push(v);active.add(v);
  for(const u of adj.get(v)){
   if(!index.has(u)){visit(u);low.set(v,Math.min(low.get(v),low.get(u)))}
   else if(active.has(u))low.set(v,Math.min(low.get(v),index.get(u)));
  }
  if(low.get(v)===index.get(v)){const group=[];let u;do{u=stack.pop();active.delete(u);group.push(u)}while(u!==v);out.push(group.sort(cmp))}
 }
 for(const n of nodes)if(!index.has(n.id))visit(n.id);
 return out.sort((a,b)=>cmp(a[0],b[0]));
}
function cycleGroups(nodes,edges){
 return components(nodes,edges).flatMap(ids=>{
  const set=new Set(ids),internal=edges.filter(e=>set.has(e.from)&&set.has(e.to));
  return ids.length>1||internal.some(e=>e.from===e.to)?[{nodes:ids,edges:internal.map(e=>e.id)}]:[];
 });
}
function classifyDependencyCycles(raw){
 const g=normalizeDependencyGraph(raw),instantaneous=cycleGroups(g.nodes,g.edges.filter(e=>e.lag===0n));
 const byId=new Map(g.edges.map(e=>[e.id,e]));
 const feedback=cycleGroups(g.nodes,g.edges).filter(c=>c.edges.some(id=>byId.get(id).lag>0n)).map(c=>({...c,classification:"time-delayed-feedback",containsInstantaneous:instantaneous.some(i=>i.nodes.every(n=>c.nodes.includes(n)))}));
 return {instantaneous:instantaneous.map(c=>({...c,classification:"unresolved-instantaneous"})),feedback};
}
// Bounded time-expanded structural search. Forward lag is elapsed time;
// backward lag is lookback distance, not an absolute forecast timestamp.
// A node at one offset is shared by convergent paths. Keep every encountered
// edge so shared dependencies are not silently converted to duplicate needs.
// Expansion neither assumes AND/OR feasibility nor performs valuation.
function traceDependencies(raw,{roots,direction="forward",horizon,maxDepth=16,maxStates=256,maxEdges=1024}){
 const g=normalizeDependencyGraph(raw),ids=new Set(g.nodes.map(n=>n.id));
 if(!["forward","backward"].includes(direction)||!nat(horizon)||!Number.isSafeInteger(maxDepth)||maxDepth<0||maxDepth>128||!Number.isSafeInteger(maxStates)||maxStates<1||maxStates>4096||!Number.isSafeInteger(maxEdges)||maxEdges<1||maxEdges>16384)throw Error("Invalid causal trace budget");
 roots=unique(bounded(roots,128),x=>x).sort(cmp);
 if(!roots.length||roots.length>maxStates||roots.some(x=>!ids.has(x)))throw Error("Invalid causal trace roots");
 const from=direction==="forward"?"from":"to",to=direction==="forward"?"to":"from",adj=new Map(g.nodes.map(n=>[n.id,[]]));
 for(const e of g.edges)adj.get(e[from]).push(e);
 const key=(node,offset)=>node+"@"+offset;
 const states=roots.map(node=>({node,offset:0n,depth:0})),seen=new Set(states.map(s=>key(s.node,s.offset))),links=[],cuts=[];
 let examined=0,exhausted=false;
 for(let i=0;i<states.length&&!exhausted;i++){
  const s=states[i];
  for(const e of adj.get(s.node)){
   if(examined>=maxEdges){cuts.push({node:s.node,offset:s.offset,edge:e.id,reason:"edge-budget"});exhausted=true;break}
   examined++;
   const offset=s.offset+e.lag,node=e[to],k=key(node,offset),known=seen.has(k);
   if(offset>horizon){cuts.push({node:s.node,offset:s.offset,edge:e.id,reason:"horizon"});continue}
   if(!known&&s.depth>=maxDepth){cuts.push({node:s.node,offset:s.offset,edge:e.id,reason:"depth-budget"});continue}
   if(!known&&states.length>=maxStates){cuts.push({node:s.node,offset:s.offset,edge:e.id,reason:"state-budget"});continue}
   if(!known){seen.add(k);states.push({node,offset,depth:s.depth+1})}
   links.push({edge:e.id,from:{node:s.node,offset:s.offset},to:{node,offset}});
  }
 }
 const cycles=classifyDependencyCycles(g);
 // A structural cycle is not evidence of feasibility or convergence.
 const unresolved=cycles.instantaneous.filter(c=>c.nodes.some(n=>states.some(s=>s.node===n)));
 return {version:1,graph:g.id,actor:g.actor,asOf:g.asOf,direction,horizon,roots,states,links,cuts,examined,complete:!cuts.some(c=>c.reason!=="horizon"),unresolved};
}
export {normalizeDependencyGraph,dependencyGraphValid,classifyDependencyCycles,traceDependencies};
