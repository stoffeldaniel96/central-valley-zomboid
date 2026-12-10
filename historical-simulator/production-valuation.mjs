// The same temporal valuation operator appraises production, retention
// and other known uses. The recipe is supplied by authoritative policy;
// the completion probability and context remain actor-attributed estimates.
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const canonical=v=>typeof v==="bigint"?["bigint",String(v)]:Array.isArray(v)?["array",v.map(canonical)]:v&&typeof v==="object"?["object",Object.keys(v).sort(cmp).map(k=>[k,canonical(v[k])])]:["scalar",v];
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const useId="productive-work",restId="recovery-rest";
const lots=rows=>rows.map(x=>({unit:x.unit,quantity:x.quantity})).sort((a,b)=>cmp(a.unit,b.unit));
function productionUse({costs,receive,duration,probabilityBps,evidence=[],id=useId,delay=0n,exclusive=false,effortCost}){
 if(effortCost!==undefined&&(typeof effortCost!=="bigint"||effortCost<=0n||!exclusive))throw Error("Invalid productive effort cost");
 if(typeof exclusive!=="boolean"||typeof duration!=="bigint"||duration<=0n||typeof delay!=="bigint"||delay<0n||typeof id!=="string"||!/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(id)||!Number.isSafeInteger(probabilityBps)||probabilityBps<0||probabilityBps>10000)throw Error("Invalid productive forecast");
 return {id,delay,completionDelay:delay+duration,...(exclusive?{exclusive:true}:{}),...(effortCost===undefined?{}:{effortCost}),costs:lots(costs),outcomes:[...(probabilityBps?[{probabilityBps,effects:{},receive:lots(receive)}]:[]),...(probabilityBps<10000?[{probabilityBps:10000-probabilityBps,effects:{}}]:[])],evidence:[...new Set(evidence)].sort(cmp)};
}
// Translate an explicitly known recipe into a future use. This is deliberately
// independent of current input feasibility: an incoming offer may enable it.
// The caller supplies perceived scheduling, capability and reliability.
function projectKnownProductionUse({actor,at,horizon,recipe,startAt,probabilityBps,evidence=[]}){
 if(typeof actor!=="bigint"||actor<0n||typeof at!=="bigint"||at<0n||typeof horizon!=="bigint"||horizon<=0n||!recipe||recipe.actor!==actor||typeof recipe.id!=="string"||typeof recipe.duration!=="bigint"||recipe.duration<=0n||typeof startAt!=="bigint"||startAt<=at||!Array.isArray(evidence)||evidence.length>64||evidence.some(n=>!Number.isSafeInteger(n)||n<1)||!Number.isSafeInteger(probabilityBps)||probabilityBps<0||probabilityBps>10000)throw Error("Invalid known productive opportunity");
 for(const rows of [recipe.costs,recipe.receive]){
  if(!Array.isArray(rows)||!rows.length||rows.length>16||new Set(rows.map(x=>x?.unit)).size!==rows.length||rows.some(x=>!x||typeof x.unit!=="string"||!x.unit.length||typeof x.quantity!=="bigint"||x.quantity<=0n))throw Error("Invalid known productive lots");
 }
 if(startAt+recipe.duration>at+horizon)return null;
 return productionUse({id:"future-work:"+recipe.id,delay:startAt-at,duration:recipe.duration,costs:recipe.costs,receive:recipe.receive,probabilityBps,evidence,...(recipe.effort===undefined?{}:{effortCost:recipe.effort,exclusive:true})});
}
function recoveryUse({duration,recovery,delay=0n,probabilityBps=10000,evidence=[],id=restId}){
 if(typeof duration!=="bigint"||duration<=0n||typeof recovery!=="bigint"||recovery<=0n||typeof delay!=="bigint"||delay<0n||!Number.isSafeInteger(probabilityBps)||probabilityBps<0||probabilityBps>10000)throw Error("Invalid recovery forecast");
 return {id,delay,completionDelay:delay+duration,exclusive:true,effortRest:true,costs:[],outcomes:[...(probabilityBps?[{probabilityBps,effects:{},effortRecovery:recovery}]:[]),...(probabilityBps<10000?[{probabilityBps:10000-probabilityBps,effects:{}}]:[])],evidence:[...new Set(evidence)].sort(cmp)};
}
function assessProduction({definition,context,costs,receive,duration,probabilityBps,evidence=[],exclusive=false,effortCost,observeAlternatives=null}){
 if(observeAlternatives!==null&&typeof observeAlternatives!=="function")throw Error("Invalid production alternatives observer");
 return assessActivity(definition,context,productionUse({costs,receive,duration,probabilityBps,evidence,exclusive,effortCost}),"work",observeAlternatives);
}
function assessRest({definition,context,duration,recovery,probabilityBps=10000,evidence=[]}){
 return assessActivity(definition,context,recoveryUse({duration,recovery,probabilityBps,evidence}),"rest");
}
// A wider conditional menu represents mutually exclusive route intentions,
// not an adaptive same-tick fallback policy. Prune only when the ordinary
// exhaustive budget is exceeded. All alternatives remain individually
// available and prerequisites must be included in the chosen portfolio.
function activityMenuLimit(context){
 const ordinary=context.timeline?.externalActivities?.length?8:6;
 return context.uses?.some(u=>u.requires?.length)?10:ordinary;
}
function activityPlans(uses,timeline,wide){
 const stages=new Map((timeline?.externalActivities??[]).map(s=>[s.id,s])),plans=[];
 for(let mask=1;mask<2**uses.length;mask++){
  const selected=uses.filter((_,i)=>mask&(1<<i));
  if(selected.length>8)continue;
  if(wide){
   const ids=new Set(selected.map(u=>u.id)),starts=new Set();
   if(selected.some(u=>{if(!u.exclusive)return false;const k=String(u.delay);if(starts.has(k))return true;starts.add(k);return false}))continue;
   const possible=(id,seen=new Set())=>{
    const s=stages.get(id);if(!s||seen.has(id))return false;
    return (s.requires??[]).every(group=>group.some(a=>a.kind==="activity"?ids.has(a.id):possible(a.id,new Set([...seen,id]))));
   };
   if(selected.some(u=>(u.requires??[]).some(group=>!group.some(a=>ids.has(a.use)))||(u.requiresExternal??[]).some(group=>!group.some(a=>possible(a.id)))))continue;
  }
  plans.push({id:"production-plan."+String(mask).padStart(2,"0"),uses:selected.map(u=>u.id)});
 }
 if(plans.length>512)throw Error("Productive conditional portfolio budget exceeded");
 return plans;
}
function assessActivity(definition,context,use,label,observeAlternatives=null){
 const model=compileSubjectiveValuation(definition);
 if(model.definition.temporal?.version!==2||context.offer!==undefined||!Array.isArray(context.uses)||context.uses.length>activityMenuLimit(context)||context.uses.some(u=>u.id===use.id)||context.plans!==undefined)throw Error("Invalid productive valuation context");
 const uses=[...structuredClone(context.uses),use].sort((a,b)=>cmp(a.id,b.id));
 const plans=activityPlans(uses,context.timeline,context.uses.length>(context.timeline?.externalActivities?.length?8:6));
 const snapshot={...structuredClone(context),uses,plans,offer:{give:[],receive:[]}};
 return evaluateActivitySnapshot(model,snapshot,use.id,label,observeAlternatives);
}
function evaluateActivitySnapshot(model,snapshot,useId,label,observeAlternatives=null){
 if(model.definition.temporal?.version!==2||snapshot.offer?.give?.length!==0||snapshot.offer?.receive?.length!==0||snapshot.uses.length>activityMenuLimit(snapshot)+1)throw Error("Invalid productive valuation snapshot");
 const use=snapshot.uses.find(u=>u.id===useId);if(!use)throw Error("Missing productive use");
 const v=model.evaluate(snapshot),rows=v.current.plans;
 const attempted=(o,id)=>o.actions.some(a=>a.id===id&&a.kind==="use"&&a.status==="attempted");
 const best=(want,accept=()=>true)=>rows.filter(p=>p.uses.includes(useId)===want&&p.status==="estimated"&&!p.constraintFailures.length&&(!want||p.outcomes.every(o=>attempted(o,useId)))&&accept(p)).sort((a,b)=>a.score-b.score||cmp(a.id,b.id))[0]??null;
 const retain=best(false),work=best(true);
 const complete=!rows.some(p=>p.status==="unknown"),gain=retain&&work?retain.score-work.score:null;
 // If retention cannot satisfy a hard limit but work can, do not pretend
 // the difference has a numerical expected gain.
 const eligible=complete&&!!work&&(!retain||gain>model.definition.minimumGain);
 // Diagnostics describe the best feasible enumerated portfolio actually
 // attempting each opportunity in at least one positive-weight branch.
 // Merely listing a skipped or unfunded use is not evidence of value.
 // No diagnostic enters the committed proof or alters its ranking.
 if(observeAlternatives){
  const view=(p,id)=>p?{id:p.id,score:p.score,uses:[...p.uses],attemptProbability:p.outcomes.filter(o=>attempted(o,id)).reduce((n,o)=>n+o.probability,0),receiptProbability:p.outcomes.filter(o=>o.actions.some(a=>a.id===id&&a.receive?.length)).reduce((n,o)=>n+o.probability,0),gainVsBestRetention:retain?retain.score-p.score:null}:null;
  const alternatives=snapshot.uses.filter(u=>u.id!==useId).map(u=>{
   const accept=p=>p.uses.includes(u.id)&&p.outcomes.some(o=>o.probability>0&&attempted(o,u.id));
   return {use:u.id,retain:view(best(false,accept),u.id),work:view(best(true,accept),u.id)};
  });
  function terminalView(p){
   if(!p)return null;
   const routes=new Map(),services=new Map();
   for(const o of p.outcomes){
    const choice=o.actions.find(a=>a.kind==="terminal-choice"),exchange=o.actions.find(a=>a.kind==="terminal-exchange"),consumption=o.actions.find(a=>a.kind==="terminal-consumption");
    if(!choice||!exchange||!consumption)throw Error("Missing terminal service diagnostic outcome");
    const route=routes.get(choice.selected)??{id:choice.selected,selectionProbability:0,receiptProbability:0};
    route.selectionProbability+=o.probability;
    if(exchange.status==="received")route.receiptProbability+=o.probability;
    routes.set(route.id,route);
    for(const s of consumption.service)services.set(s.metric,(services.get(s.metric)??0)+o.probability*Number(s.quantity));
   }
   return {id:p.id,score:p.score,routes:[...routes.values()].sort((a,b)=>cmp(a.id,b.id)),expectedService:[...services].sort(([a],[b])=>cmp(a,b)).map(([metric,quantity])=>({metric,quantity}))};
  }
  observeAlternatives({version:1,minimumGain:model.definition.minimumGain,complete,alternatives,...(snapshot.timeline?.terminalService?{terminalService:{retain:terminalView(retain),work:terminalView(work)}}:{})});
 }
 return {version:1,snapshot:v.snapshot,retain:retain?{id:retain.id,score:retain.score}:null,[label]:work?{id:work.id,score:work.score}:null,gain,eligible};
}
function verifyProductionValuation({definition,proof,actor,subject,at,costs,receive,duration,before,exclusive=false,effortCost,effortState}){
 if(!proof||proof.version!==1||!proof.snapshot||proof.snapshot.actor!==actor||proof.snapshot.at!==at||!equal(proof.snapshot.subject,subject))throw Error("Invalid productive valuation attribution");
 const snap=proof.snapshot,work=snap.uses.find(u=>u.id===useId);
 if(effortCost!==undefined&&(!effortState||snap.timeline?.effort?.capacity!==effortState.capacity||snap.timeline?.effort?.available!==effortState.available||effortState.lastEvent!==null&&!snap.evidence.includes(effortState.lastEvent)))throw Error("Productive effort observation mismatch");
 const probabilityBps=work?.outcomes?.find(o=>o.receive?.length)?.probabilityBps??0;
 const expected=productionUse({costs,receive,duration,probabilityBps,evidence:work?.evidence??[],exclusive,effortCost});
 if(!equal(work,expected))throw Error("Productive valuation terms mismatch");
 const {offer,plans,uses,...base}=snap;
 const actual=assessProduction({definition,context:{...base,uses:uses.filter(u=>u.id!==useId)},costs,receive,duration,probabilityBps,evidence:work.evidence,exclusive,effortCost});
 const causes=[...new Set([...(snap.evidence??[]),...snap.uses.flatMap(u=>u.evidence??[])])].sort(cmp);
 if(causes.some(n=>!Number.isSafeInteger(n)||n<1||n>=before)||!actual.eligible||!equal(proof,actual))throw Error("Productive valuation replay mismatch");
 return causes;
}
function verifyRestValuation({definition,proof,actor,subject,at,duration,recovery,before,effortState}){
 if(!proof||proof.version!==1||proof.snapshot?.actor!==actor||proof.snapshot.at!==at||!equal(proof.snapshot.subject,subject))throw Error("Invalid rest valuation attribution");
 const snap=proof.snapshot,use=snap.uses.find(u=>u.id===restId);
 if(!effortState||snap.timeline?.effort?.capacity!==effortState.capacity||snap.timeline?.effort?.available!==effortState.available||effortState.lastEvent!==null&&!snap.evidence.includes(effortState.lastEvent))throw Error("Rest effort observation mismatch");
 const probabilityBps=use?.outcomes?.find(o=>o.effortRecovery)?.probabilityBps??0,expected=recoveryUse({duration,recovery,probabilityBps,evidence:use?.evidence??[]});
 if(!equal(use,expected))throw Error("Rest valuation terms mismatch");
 const {offer,plans,uses,...base}=snap;
 const actual=assessRest({definition,context:{...base,uses:uses.filter(u=>u.id!==restId)},duration,recovery,probabilityBps,evidence:use.evidence});
 const causes=[...new Set([...(snap.evidence??[]),...snap.uses.flatMap(u=>u.evidence??[])])].sort(cmp);
 if(causes.some(n=>!Number.isSafeInteger(n)||n<1||n>=before)||!actual.eligible||!equal(proof,actual))throw Error("Rest valuation replay mismatch");
 return causes;
}
export {projectKnownProductionUse,productionUse,recoveryUse,assessProduction,verifyProductionValuation,assessRest,verifyRestValuation};
