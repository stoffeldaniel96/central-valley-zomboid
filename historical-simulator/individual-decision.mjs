// Domain-neutral exact-person decision over a shared hypothetical state.
// Quantities are not reservations. Admission and execution remain authoritative
// domain adapters; ranking never commits a future action.
import {compileMotivation} from "./motivation-template.mjs";
import {compileInstrumental} from "./instrumental-opportunities.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
function rankIndividualChoices({actor,subject,opening,resources,motivation,graph,limits,choices,blocked={},explain=false}){
 if(!nat(actor)||opening?.actor!==actor||!record(opening.quantities)||!Object.keys(opening.quantities).length||Object.keys(opening.quantities).length>128||Object.entries(opening.quantities).some(([k,v])=>!token(k)||!nat(v))||!Array.isArray(resources)||resources.length>128||new Set(resources).size!==resources.length||resources.some(k=>!Object.hasOwn(opening.quantities,k))||!Array.isArray(choices)||choices.length>64||!record(blocked))throw Error("Invalid individual decision");
 if(!choices.length){if(graph!==null||Object.keys(blocked).length)throw Error("Unbound individual projection");return {actor,selected:null,candidates:[],complete:true}}
 if(!record(graph?.initial)||Object.keys(graph.initial).length!==Object.keys(opening.quantities).length||Object.entries(opening.quantities).some(([k,v])=>graph.initial[k]!==v))throw Error("Individual opening quantities mismatch");
 if(graph.calendar!==undefined&&graph.calendar.at!==opening.at)throw Error("Stale commitment anticipation");
 const ids=new Set(),roots=new Set(Object.keys(graph.roots??{})),actions=new Map((graph.actions??[]).map(a=>[a.id,a]));
 for(const c of choices){
  if(!token(c?.id)||ids.has(c.id)||!roots.has(c.id)||!record(c.costs)||Object.entries(c.costs).some(([k,v])=>!resources.includes(k)||!nat(v)))throw Error("Invalid individual choice");
  ids.add(c.id);const root=actions.get(graph.roots[c.id]);
  if(!root||!Array.isArray(root.requires)||root.requires.length)throw Error("Invalid individual root");
  for(const k of resources){
   const delta=root.delta?.[k]??0n,cost=c.costs[k]??0n;
   if(typeof delta!=="bigint"||cost!==(delta<0n?-delta:0n)||(root.minimum?.[k]??0n)<cost)throw Error("Individual root resource cost mismatch");
  }
 }
 if(ids.size!==roots.size||Object.entries(blocked).some(([k,v])=>!ids.has(k)||typeof v!=="string"||!v.trim()||v.length>200))throw Error("Unbound individual projection");
 const model=compileMotivation(motivation),projection=compileInstrumental(graph,limits);
 const candidates=choices.map(c=>{
  const reason=Object.hasOwn(blocked,c.id)?blocked[c.id]:Object.entries(c.costs).some(([k,v])=>v>opening.quantities[k])?"insufficient-opening-resource":null;
  const result=reason===null?projection.evaluate({owner:c.id,model,subject,explain}):{eligible:false,score:0,path:[],reason,nodes:0,complete:true};
  return {id:c.id,costs:structuredClone(c.costs),...result};
 }).sort((a,b)=>cmp(a.id,b.id));
 if(candidates.some(x=>!x.complete))return {actor,selected:null,candidates,complete:false};
 const ranked=candidates.filter(x=>x.eligible).sort((a,b)=>b.score-a.score||cmp(a.id,b.id));
 return {actor,selected:ranked[0]?.id??null,candidates,complete:true};
}
// Generic scheduled decision boundary. The selected root is dispatched once.
// Existing commitments, reachability and other facts are checked via an
// admission adapter and again by the authority-owning execution provider.
function installDecisionBoundary(scheduler,{actor,firstAt,every,preview,execute,rank,opening,admit,prepare,onNoSelection,checkpointProfile,captureReplay=false,subjectTags=[]},{rule,priority=4,seed=true}={}){
 if(!token(rule)||!nat(actor)||!nat(firstAt)||!nat(every)||every===0n||typeof preview!=="function"||execute!==undefined&&typeof execute!=="function"||typeof rank!=="function"||typeof captureReplay!=="boolean"||captureReplay&&rank!==rankIndividualChoices||typeof opening!=="function"||prepare!==undefined&&typeof prepare!=="function"||onNoSelection!==undefined&&typeof onNoSelection!=="function"||checkpointProfile!==undefined&&(typeof checkpointProfile!=="string"||!checkpointProfile.length)||admit!==undefined&&typeof admit!=="function"||!Array.isArray(subjectTags)||subjectTags.some(x=>typeof x!=="string")||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||seed&&firstAt<scheduler.time)throw Error("Invalid individual decision provider");
 const config={actor,firstAt,every},key=String(actor),task=at=>({key,at,priority,payload:config});
 scheduler.register({id:rule,...(checkpointProfile===undefined?{}:{saveState:()=>({profile:checkpointProfile}),loadState:s=>{if(s?.profile!==checkpointProfile)throw Error("Incompatible individual decision profile")}}),execute:({world,time,activation,schedule})=>{
  const p=activation.payload;
  if(activation.key!==key||p?.actor!==actor||p.firstAt!==firstAt||p.every!==every||time<firstAt||(time-firstAt)%every!==0n)throw Error("Invalid individual decision activation");
  const rev=world.revision,person=world.locate(actor),fresh=()=>{if(world.revision!==rev||world.time!==undefined&&world.time!==time)throw Error("Decision preview mutated world")};
  if(person.template==="human"&&["susceptible","resistant","incubating"].includes(person.state)){
   if(prepare){const ready=prepare({world,actor,time});fresh();if(typeof ready!=="boolean")throw Error("Invalid decision preparation result");if(!ready){schedule(rule,task(time));return}}
   const input=preview({world,actor,time});fresh();
   if(input!==null){
    const state=opening(input);
    if(state?.revision!==rev||state.at!==time||state.actor!==actor)throw Error("Stale individual decision opening");
    const blocked=Object.create(null);
    if(admit){
     if(!Array.isArray(input.choices)||input.choices.length>64)throw Error("Invalid individual choices");
     for(const choice of input.choices){
      if(!token(choice?.id))throw Error("Invalid individual choice identifier");
      const reason=admit({world,actor,time,choice:structuredClone(choice)});fresh();
      if(reason!==null&&(typeof reason!=="string"||!reason.trim()||reason.length>200))throw Error("Invalid opportunity admission result");
      if(reason!==null)blocked[choice.id]=reason;
     }
    }
    const rankInput={...input,actor,subject:{template:person.template,state:person.state,tags:[...subjectTags]},blocked};
    const decision=rank(rankInput);fresh();
    if(typeof input.reportSemanticDecision==="function"){input.reportSemanticDecision(decision);fresh();}
    // Capture only data consumed by the generic ranker; never callbacks or
    // mutable provider internals. Opt-in to avoid changing legacy evidence.
    const replay=captureReplay?structuredClone({version:1,actor,subject:rankInput.subject,opening:state,resources:input.resources,motivation:input.motivation??null,graph:input.graph,limits:input.limits??null,choices:input.choices.map(({id,costs})=>({id,costs})),blocked}):undefined;
    if(decision.selected!==null){
     const choice=input.choices.find(x=>x.id===decision.selected);
     if(execute)execute({world,actor,time,choice:structuredClone(choice),decision:structuredClone(decision),expectedRevision:rev,...(captureReplay?{replay}:{})});
     else {
      if(typeof input.dispatch!=="function")throw Error("Missing registered opportunity dispatcher");
      input.dispatch({decision:structuredClone(decision),expectedRevision:rev,...(captureReplay?{replay}:{})});
     }
    }else if(onNoSelection&&decision.complete)onNoSelection({world,actor,time,decision:structuredClone(decision),expectedRevision:rev,...(captureReplay?{replay}:{})});
   }
  }
  schedule(rule,task(time+every));
 }});
 if(seed)scheduler.schedule(rule,task(firstAt));
 return rule;
}
function installIndividualDecision(scheduler,config,options={}){
 return installDecisionBoundary(scheduler,{...config,rank:rankIndividualChoices,opening:x=>x.opening,subjectTags:["scope:individual-choice"]},{rule:"individual.decision",...options});
}
export {rankIndividualChoices,installIndividualDecision,installDecisionBoundary};
