// Registered opportunity composition over one actor-owned opening state.
// Providers contribute bounded hypothetical actions, not independent decisions.
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
function createOpportunityRegistry(){
 const providers=new Map();let sealed=false;
 function register({id,discover,execute}){
  if(sealed||!token(id)||providers.has(id)||providers.size>=32||typeof discover!=="function"||typeof execute!=="function")throw Error("Invalid opportunity provider registration");
  providers.set(id,{discover,execute});
 }
 function compose({world,actor,initial,metrics,context}){
  if(!world||!nat(actor)||!nat(world.time)||!initial||!metrics||!Object.keys(initial).length)throw Error("Invalid opportunity opening state");
  sealed=true;
  const revision=world.revision,time=world.time,opening=structuredClone(initial),bindings=structuredClone(metrics),shared=structuredClone(context),choices=[],actions=[],roots=Object.create(null),owners=new Map(),actionOwners=new Map();
  const fresh=()=>{if(world.revision!==revision||world.time!==time)throw Error("Stale opportunity boundary")};
  for(const [provider,p] of [...providers].sort(([a],[b])=>cmp(a,b))){
   const result=p.discover({world,actor,time,revision,initial:structuredClone(opening),metrics:structuredClone(bindings),context:structuredClone(shared)});
   fresh();if(result===null)continue;
   if(!result||!Array.isArray(result.choices)||!Array.isArray(result.actions)||!result.roots||typeof result.roots!=="object"||Array.isArray(result.roots)||choices.length+result.choices.length>64||actions.length+result.actions.length>128)throw Error("Invalid opportunity fragment");
   const local=new Set();
   for(const a of result.actions){
    if(!token(a?.id)||actionOwners.has(a.id))throw Error("Duplicate or invalid opportunity action");
    actionOwners.set(a.id,provider);local.add(a.id);actions.push(structuredClone(a));
   }
   const entries=Object.entries(result.roots),used=new Set();
   if(entries.length!==result.choices.length)throw Error("Unbound provider choice");
   for(const c of result.choices){
    if(!token(c?.id)||owners.has(c.id)||!Object.hasOwn(result.roots,c.id)||!local.has(result.roots[c.id])||used.has(result.roots[c.id]))throw Error("Invalid provider root ownership");
    const root=result.roots[c.id],a=actions.find(x=>x.id===root);
    if(!Array.isArray(a.requires)||a.requires.length)throw Error("Present opportunity cannot require a future action");
    used.add(root);roots[c.id]=root;owners.set(c.id,{provider,choice:structuredClone(c)});choices.push(structuredClone(c));
   }
  }
  // Explicit cross-provider follow-up dependencies are permitted. Every
  // future action must ultimately follow exactly one present root, so a
  // forecast cannot borrow an alternative that was never selected.
  const byId=new Map(actions.map(a=>[a.id,a])),rootIds=new Set(Object.values(roots)),memo=new Map(),visiting=new Set();
  function ancestors(id){
   if(memo.has(id))return memo.get(id);
   const a=byId.get(id);
   if(!a||!Array.isArray(a.requires)||visiting.has(id))throw Error("Invalid opportunity dependency graph");
   visiting.add(id);const found=new Set(rootIds.has(id)?[id]:[]);
   for(const r of a.requires)for(const x of ancestors(r))found.add(x);
   visiting.delete(id);if(found.size!==1)throw Error("Follow-up must depend on one present opportunity");
   memo.set(id,found);return found;
  }
  for(const a of actions)ancestors(a.id);
  let dispatched=false;
  function dispatch({decision,expectedRevision}){
   fresh();if(dispatched||expectedRevision!==revision||decision?.actor!==actor||decision.complete!==true||!owners.has(decision.selected)||!decision.candidates?.some(c=>c.id===decision.selected&&c.eligible===true))throw Error("Invalid selected opportunity dispatch");
   dispatched=true;const x=owners.get(decision.selected);
   return providers.get(x.provider).execute({world,actor,time,expectedRevision:revision,choice:structuredClone(x.choice),decision:structuredClone(decision)});
  }
  return {choices,graph:choices.length?{initial:opening,metrics:bindings,roots:{...roots},actions}:null,dispatch};
 }
 return {register,compose,definitions:()=>[...providers.keys()].sort(cmp).map(id=>({id,kind:"registered-opportunity-provider"}))};
}
export {createOpportunityRegistry};
