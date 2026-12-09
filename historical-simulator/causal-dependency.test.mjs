import test from "node:test";
import assert from "node:assert/strict";
import {normalizeDependencyGraph,dependencyGraphValid,classifyDependencyCycles,traceDependencies} from "./causal-dependency.mjs";
const node=(id,kind="motivation")=>({id,kind,evidence:[1]});
const edge=(id,from,to,relation="influences",lag=0n)=>({id,from,to,relation,lag,mechanism:"mechanism."+id,evidence:[2]});
const graph=(nodes,edges)=>({version:1,id:"reference",actor:7n,asOf:10n,validUntil:14n,context:[{key:"affect",revision:"r2"},{key:"memory",revision:"r1"}],evidence:[2,1],nodes,edges});
test("shared prerequisites and adverse consequences retain identity and provenance",()=>{
 const raw=graph([node("food"),node("income","resource"),node("security"),node("storage","activity")],[edge("a","income","food","enables"),edge("b","income","security","enables"),edge("c","storage","income","consumes"),edge("d","income","storage","requires")]);
 const g=normalizeDependencyGraph(raw),t=traceDependencies(g,{roots:["food","security"],direction:"backward",horizon:0n});
 assert.equal(t.states.filter(s=>s.node==="income").length,1);
 assert.equal(t.links.filter(l=>l.to.node==="income").length,3);
 assert.equal(t.links.filter(l=>l.to.node==="income"&&["food","security"].includes(l.from.node)).length,2);
 assert.equal(t.unresolved.length,1);
 assert.deepEqual(t.unresolved[0].nodes,["income","storage"]);
 assert.deepEqual(g.edges.find(e=>e.id==="c").evidence,[2]);
 assert.deepEqual(normalizeDependencyGraph(g),g);
 assert.deepEqual(traceDependencies({...raw,nodes:[...raw.nodes].reverse(),edges:[...raw.edges].reverse()},{roots:["security","food"],direction:"backward",horizon:0n}),t);
});
test("delayed feedback can unfold repeatedly without resolving zero-lag recursion",()=>{
 const g=graph([node("fear"),node("saving","activity"),node("deprivation","condition")],[edge("a","fear","saving"),edge("b","saving","deprivation","impairs",1n),edge("c","deprivation","fear","influences",2n)]);
 const cycles=classifyDependencyCycles(g);
 assert.equal(cycles.instantaneous.length,0);assert.equal(cycles.feedback.length,1);assert.equal(cycles.feedback[0].containsInstantaneous,false);
 const t=traceDependencies(g,{roots:["fear"],horizon:6n});
 assert.deepEqual(t.states.filter(s=>s.node==="fear").map(s=>s.offset),[0n,3n,6n]);
 assert.equal(t.complete,true);assert.ok(t.cuts.some(c=>c.reason==="horizon"));assert.deepEqual(t.unresolved,[]);
});
test("mixed instantaneous and delayed cycles, including self loops, are classified separately",()=>{
 const g=graph([node("a"),node("b"),node("c")],[edge("aa","a","a"),edge("ab","a","b"),edge("ba","b","a"),edge("bc","b","c","influences",1n),edge("cb","c","b")]);
 const r=classifyDependencyCycles(g);
 assert.deepEqual(r.instantaneous[0].nodes,["a","b"]);assert.deepEqual(r.instantaneous[0].edges,["aa","ab","ba"]);
 assert.deepEqual(r.feedback[0].nodes,["a","b","c"]);assert.equal(r.feedback[0].containsInstantaneous,true);
 const t=traceDependencies(g,{roots:["a"],horizon:2n});
 assert.equal(t.unresolved.length,1);assert.ok(t.links.some(l=>l.edge==="aa"));assert.equal(t.states.length,8);
});
test("context cache uses actor attribution, scoped revisions and elapsed validity",()=>{
 const g=graph([node("a")],[]),context=[{key:"memory",revision:"r1"},{key:"affect",revision:"r2"},{key:"unrelated",revision:"r9"}];
 assert.equal(dependencyGraphValid(g,{actor:7n,at:13n,context}),true);
 assert.equal(dependencyGraphValid(g,{actor:7n,at:14n,context}),false);
 assert.equal(dependencyGraphValid(g,{actor:7n,at:9n,context}),false);
 assert.equal(dependencyGraphValid(g,{actor:8n,at:13n,context}),false);
 assert.equal(dependencyGraphValid(g,{actor:7n,at:13n,context:context.slice(1)}),false);
 assert.equal(dependencyGraphValid(g,{actor:7n,at:13n,context:context.map(r=>r.key==="affect"?{...r,revision:"r3"}:r)}),false);
});
test("trace budgets report incomplete exploration and evidence is validated",()=>{
 const g=graph([node("a")],[edge("again","a","a","influences",1n)]);
 for(const [options,reason] of [[{maxDepth:1},"depth-budget"],[{maxStates:2},"state-budget"],[{maxEdges:1},"edge-budget"]]){
  const t=traceDependencies(g,{roots:["a"],horizon:1000000000000n,...options});
  assert.equal(t.complete,false);assert.ok(t.cuts.some(c=>c.reason===reason));
 }
 assert.throws(()=>normalizeDependencyGraph({...g,edges:[{...g.edges[0],evidence:[3]}]}),/Missing causal graph evidence/);
 assert.throws(()=>normalizeDependencyGraph({...g,edges:[{...g.edges[0],lag:-1n}]}),/Invalid causal edge/);
 assert.throws(()=>normalizeDependencyGraph({...g,nodes:[...g.nodes,...g.nodes]}),/Duplicate causal dependency identity/);
});
