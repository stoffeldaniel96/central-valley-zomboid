// Explicit graph-to-use bindings. Structure alone never authorizes an
// activity, assigns a probability, or generates a receipt.
import {normalizeDependencyGraph,dependencyGraphValid} from "./causal-dependency.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid executable dependency binding");return x};
function bindDependencyUses({graph,context,base,bindings,uses}){
 const g=normalizeDependencyGraph(graph);
 if(!dependencyGraphValid(g,{actor:base.actor,at:base.at,context}))throw Error("Stale or foreign dependency graph");
 if(!Array.isArray(uses)||uses.length>6||!Array.isArray(bindings)||bindings.length>6||bindings.length!==uses.length)throw Error("Dependency activity budget exceeded");
 const nodes=new Map(g.nodes.map(n=>[n.id,n])),edges=new Map(g.edges.map(e=>[e.id,e])),byUse=new Map(uses.map(u=>[u.id,u])),byBinding=new Map();
 if(byUse.size!==uses.length)throw Error("Duplicate dependency activity use");
 for(const b of bindings){
  plain(b,["use","node","requires"]);
  if(!byUse.has(b.use)||byBinding.has(b.use)||nodes.get(b.node)?.kind!=="activity"||!Array.isArray(b.requires)||b.requires.length>8)throw Error("Invalid executable dependency binding");
  byBinding.set(b.use,b);
 }
 const bound=[...uses].sort((a,b)=>cmp(a.id,b.id)).map(u=>{
  const b=byBinding.get(u.id);
  if(u.requires!==undefined||typeof u.delay!=="bigint"||u.delay<0n||typeof (u.completionDelay??u.delay)!=="bigint"||(u.completionDelay??u.delay)<u.delay)throw Error("Invalid bound activity timing or existing prerequisite");
  const evidence=new Set([...(u.evidence??[]),...nodes.get(b.node).evidence]);
  const requires=b.requires.map(group=>{
   if(!Array.isArray(group)||!group.length||group.length>8)throw Error("Invalid dependency prerequisite clause");
   const seen=new Set();
   return group.map(a=>{
    plain(a,["edge","use","outcomes"]);
    const edge=edges.get(a.edge),prior=byUse.get(a.use),source=byBinding.get(a.use);
    if(!edge||!prior||!source||a.use===u.id||seen.has(a.use)||edge.from!==source.node||edge.to!==b.node||!["requires","enables"].includes(edge.relation))throw Error("Invalid prerequisite edge binding");
    seen.add(a.use);
    const end=prior.completionDelay??prior.delay;
    if(typeof end!=="bigint"||end+edge.lag>u.delay||end===prior.delay&&end===u.delay)throw Error("Invalid prerequisite edge timing");
    if(!Array.isArray(a.outcomes)||!a.outcomes.length||a.outcomes.length>8||new Set(a.outcomes).size!==a.outcomes.length||a.outcomes.some(i=>!Number.isSafeInteger(i)||i<0||i>=prior.outcomes.length))throw Error("Invalid prerequisite edge outcomes");
    for(const id of [...edge.evidence,...nodes.get(source.node).evidence])evidence.add(id);
    return {use:a.use,outcomes:[...a.outcomes].sort(cmp),edge:a.edge};
   }).sort((a,b)=>cmp(a.use,b.use));
  });
  if(evidence.size>64)throw Error("Dependency activity evidence budget exceeded");
  return {...structuredClone(u),evidence:[...evidence].sort(cmp),...(requires.length?{requires}:{})};
 });
 const evidence=[...new Set([...(base.evidence??[]),...g.evidence,...bound.flatMap(u=>u.evidence)])].sort(cmp);
 if(evidence.length>64||evidence.some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Dependency context evidence budget exceeded");
 const plans=[];
 for(let mask=1;mask<2**bound.length;mask++){
  const selected=bound.filter((_,i)=>mask&(1<<i)),ids=new Set(selected.map(u=>u.id));
  // Omit only portfolios that cannot satisfy an explicit clause even if
  // every selected activity succeeded. Resource/branch feasibility is left
  // to the evaluator. No global graph edges are assumed to be AND gates.
  if(selected.some(u=>(u.requires??[]).some(group=>!group.some(a=>ids.has(a.use)))))continue;
  plans.push({id:"dependency-plan."+String(mask).padStart(2,"0"),uses:selected.map(u=>u.id)});
 }
 return {context:{...structuredClone(base),evidence,uses:bound,plans},binding:{version:1,graph:g,bindings:structuredClone(bindings)}};
}
export {bindDependencyUses};
