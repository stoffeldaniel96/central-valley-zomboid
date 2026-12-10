// Appraise directed search as an instrumental action, not intrinsic relief.
// The supplied context is actor-local. No world, ledger or private stock read.
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const links=xs=>[...new Set(xs)].sort(cmp);
const lot=(unit,quantity=1n)=>({unit,quantity});
function projectMarketContactChoice({definition,context,route,duration,searchBps,exchangeBps,evidence=[]}){
 if(!context||!Array.isArray(context.uses)||context.uses.length>6||!Array.isArray(context.plans)||context.offer!==undefined||typeof duration!=="bigint"||duration<=0n||duration>=context.horizon||!bps(searchBps)||!bps(exchangeBps)||!route||typeof route.counterpart!=="bigint"||route.counterpart===context.actor||typeof route.product!=="string"||typeof route.tender!=="string"||route.product===route.tender||!Array.isArray(evidence)||evidence.length>64||evidence.some(e=>!Number.isSafeInteger(e)||e<1))throw Error("Invalid market contact appraisal");
 const id="directed-search",tradeId="directed-exchange",anchors=links(evidence);
 if(context.uses.some(u=>[id,tradeId].includes(u.id)))throw Error("Duplicate directed search use");
 if(!searchBps||!exchangeBps)return {eligible:false,gain:0,reason:"zero-contact-or-exchange-estimate",route:structuredClone(route)};
 const search={id,delay:0n,completionDelay:duration,exclusive:true,costs:[],outcomes:[{probabilityBps:searchBps,effects:{}},...(searchBps<10000?[{probabilityBps:10000-searchBps,effects:{}}]:[])],evidence:anchors};
 const trade={id:tradeId,delay:duration,exclusive:true,costs:[lot(route.tender)],outcomes:[{probabilityBps:exchangeBps,effects:{},receive:[lot(route.product)]},...(exchangeBps<10000?[{probabilityBps:10000-exchangeBps,effects:{},costs:[]}]:[])],requires:[[{use:id,outcomes:[0]}]],evidence:anchors};
 // Search and the corresponding passive purchase are alternative paths
 // to the same service opportunity, not independent claims on stock.
 const compatible=context.uses.filter(u=>u.id!=="exchange-"+route.product+".0");
 const plans=structuredClone(context.plans);
 for(let mask=0;mask<2**compatible.length;mask++){
  const chosen=compatible.filter((_,i)=>mask&(1<<i)).map(u=>u.id);
  plans.push({id:"seek-plan."+String(mask).padStart(2,"0"),uses:[...chosen,id,tradeId]});
 }
 const snapshot={...structuredClone(context),evidence:links([...(context.evidence??[]),...anchors]),uses:[...structuredClone(context.uses),search,trade],plans,offer:{give:[],receive:[]}};
 if(snapshot.evidence.length>64)throw Error("Market contact evidence budget exceeded");
 const model=compileSubjectiveValuation(definition),v=model.evaluate(snapshot),rows=v.current.plans;
 const best=seek=>rows.filter(p=>p.uses.includes(id)===seek&&p.status==="estimated"&&!p.constraintFailures.length&&(!seek||p.outcomes.every(o=>o.actions.some(a=>a.id===id&&a.kind==="use"&&a.status==="attempted")))).sort((a,b)=>a.score-b.score||cmp(a.id,b.id))[0]??null;
 const retain=best(false),pursue=best(true),complete=!rows.some(p=>p.status==="unknown"),gain=retain&&pursue?retain.score-pursue.score:null;
 return {version:1,route:structuredClone(route),searchBps,exchangeBps,snapshot:v.snapshot,retain:retain?{id:retain.id,score:retain.score}:null,pursue:pursue?{id:pursue.id,score:pursue.score}:null,gain,eligible:complete&&!!pursue&&(!retain||gain>model.definition.minimumGain)};
}
export {projectMarketContactChoice};
