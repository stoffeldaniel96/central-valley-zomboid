// Registered opportunity composition over one actor-owned opening state.
// Providers contribute bounded hypothetical actions, not independent decisions.
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
function createOpportunityRegistry({semanticGate=null}={}){
 if(semanticGate!==null&&["assess","dependencyBlocked","decision","commit","coverage"].some(k=>typeof semanticGate[k]!=="function"))throw Error("Invalid semantic opportunity adapter");
 const providers=new Map();let sealed=false;
 function register({id,discover,execute}){
  if(sealed||!token(id)||providers.has(id)||providers.size>=32||typeof discover!=="function"||typeof execute!=="function")throw Error("Invalid opportunity provider registration");
  providers.set(id,{discover,execute});
 }
 function compose({world,actor,initial,metrics,context,contextEvents,actionContextEvents}){
  if(!world||!nat(actor)||!nat(world.time)||!initial||!metrics||!Object.keys(initial).length)throw Error("Invalid opportunity opening state");
  sealed=true;
  const revision=world.revision,time=world.time,opening=structuredClone(initial),bindings=structuredClone(metrics),shared=structuredClone(context),choices=[],actions=[],roots=Object.create(null),owners=new Map(),actionOwners=new Map(),descriptors=new Map();
  const semanticScope={world,actor,time,revision};
  if(contextEvents!==undefined&&(!semanticGate||!Array.isArray(contextEvents)||contextEvents.length>64||new Set(contextEvents).size!==contextEvents.length||contextEvents.some(id=>!Number.isSafeInteger(id)||id<1||id>world.eventCount)))throw Error("Invalid opportunity context events");
  const causalContext=contextEvents===undefined?undefined:[...contextEvents].sort((a,b)=>a-b);
  if(causalContext!==undefined)semanticScope.contextEvents=causalContext;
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
   if(semanticGate&&result.semanticActions!==undefined){
    const mappings=result.semanticActions;
    if(!mappings||typeof mappings!=="object"||Array.isArray(mappings)||Object.keys(mappings).some(id=>!local.has(id)))throw Error("Invalid semantic action ownership");
    for(const [id,descriptor] of Object.entries(mappings))descriptors.set(id,structuredClone(descriptor));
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
  // Optional action-specific context is supplied by the trusted composer,
  // not by semantic descriptors or arbitrary hypothetical future effects.
  const actionContexts=new Map();
  if(actionContextEvents!==undefined){
   if(!semanticGate||!actionContextEvents||typeof actionContextEvents!=="object"||Array.isArray(actionContextEvents)||Object.keys(actionContextEvents).length>128)throw Error("Invalid action-specific context");
   for(const [id,ids] of Object.entries(actionContextEvents)){
    if(!actionOwners.has(id)||!Array.isArray(ids)||ids.length>64||new Set(ids).size!==ids.length||ids.some(x=>!Number.isSafeInteger(x)||x<1||x>world.eventCount))throw Error("Invalid action-specific context");
    const merged=[...new Set([...(causalContext??[]),...ids])].sort((a,b)=>a-b);
    if(merged.length>64)throw Error("Action-specific context limit");
    actionContexts.set(id,merged);
   }
  }
  const scopeFor=id=>({...semanticScope,...(actionContexts.has(id)?{contextEvents:actionContexts.get(id)}:{})});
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
  let retainedChoices=choices,retainedActions=actions,retainedRoots=roots,semanticAssessments;
  if(semanticGate){
   const assessed=new Map(),retained=new Map();
   for(const a of [...actions].sort((a,b)=>cmp(a.id,b.id))){
    const phase=rootIds.has(a.id)?"root":"plan",assessment=semanticGate.assess({...scopeFor(a.id),projectionTicks:a.ticks},descriptors.get(a.id),phase);
    fresh();assessed.set(a.id,{id:a.id,phase,provider:actionOwners.get(a.id),assessment});
   }
   function keep(id){
    if(retained.has(id))return retained.get(id);
    const row=assessed.get(id),a=byId.get(id),eligible=row.assessment.status===(row.phase==="root"?"eligible":"recognized-action");
    const allowed=eligible&&a.requires.every(keep);retained.set(id,allowed);
    row.projectionStatus=allowed?"retained":eligible?"prerequisite-blocked":"recognition-blocked";
    if(eligible&&!allowed)semanticGate.dependencyBlocked(row.assessment);
    return allowed;
   }
   for(const a of actions)keep(a.id);
   retainedActions=actions.filter(a=>retained.get(a.id)).map(a=>structuredClone(a));
   retainedChoices=choices.filter(c=>retained.get(roots[c.id]));
   retainedRoots=Object.fromEntries(retainedChoices.map(c=>[c.id,roots[c.id]]));
   for(const c of choices)if(!Object.hasOwn(retainedRoots,c.id))owners.delete(c.id);
   semanticAssessments=[...assessed.values()].map(x=>structuredClone(x));
  }
  let dispatched=false,reported=false;
  function reportSemanticDecision(decision){
   if(!semanticGate||!semanticGate.measurementEnabled||reported||world.revision!==revision||world.time!==time||decision?.actor!==actor||!Array.isArray(decision.candidates)||typeof decision.complete!=="boolean")return;
   // Count only actual returned evaluation rows, never absent candidates.
   const seen=new Set(),rootAssessments=new Map(semanticAssessments.map(row=>[row.id,row.assessment]));
   for(const c of decision.candidates){
    if(!owners.has(c?.id)||seen.has(c.id)||typeof c.eligible!=="boolean")continue;
    seen.add(c.id);const assessment=rootAssessments.get(roots[c.id]);
    const status=!decision.complete?"incomplete":!c.eligible?"ineligible":c.id===decision.selected?"selected":"not-selected";
    semanticGate.decision(assessment,status);
   }
   reported=true;
  }
  function dispatch({decision,expectedRevision}){
   fresh();if(dispatched||expectedRevision!==revision||decision?.actor!==actor||decision.complete!==true||!owners.has(decision.selected)||!decision.candidates?.some(c=>c.id===decision.selected&&c.eligible===true))throw Error("Invalid selected opportunity dispatch");
   dispatched=true;const x=owners.get(decision.selected);
   if(semanticGate){reportSemanticDecision(decision);return semanticGate.commit({...scopeFor(roots[decision.selected]),projectionTicks:byId.get(roots[decision.selected]).ticks},descriptors.get(roots[decision.selected]));}
   return providers.get(x.provider).execute({world,actor,time,expectedRevision:revision,choice:structuredClone(x.choice),decision:structuredClone(decision)});
  }
  return {choices:retainedChoices,graph:retainedChoices.length?{initial:opening,metrics:bindings,roots:{...retainedRoots},actions:retainedActions}:null,dispatch,...(semanticGate?{semanticAssessments:structuredClone(semanticAssessments),reportSemanticDecision}:{})};
 }
 return {register,compose,...(semanticGate?{semanticCoverage:()=>semanticGate.coverage()}:{}),definitions:()=>[...providers.keys()].sort(cmp).map(id=>({id,kind:"registered-opportunity-provider"}))};
}
export {createOpportunityRegistry};
