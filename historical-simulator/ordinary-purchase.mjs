// Actor-local ordinary purchase projection. No ledger or world queries.
import {estimateRecordedContact} from "./contact-forecast.mjs";
import {observedExchangeProbability} from "./contingent-experience.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const lot=(unit,quantity)=>({unit,quantity});
const links=xs=>[...new Set(xs)].sort(cmp);
function projectOrdinaryPurchase({actor,at,horizon,region,unit,mealDelays,contact,experience,maxAge=12n,prior=null,knownRoutes=[]}){
 const observations=experience.negotiationObservations(actor).filter(o=>o.region===region&&o.sourceAt<=at&&at-o.sourceAt<=maxAge);
 const outcomes=experience.negotiatedOutcomes(actor).filter(o=>o.region===region&&o.sourceAt<=at&&at-o.sourceAt<=maxAge);
 if(!Array.isArray(knownRoutes)||knownRoutes.length>64||knownRoutes.some(r=>r.observer!==actor||typeof r.counterpart!=="bigint"||r.counterpart<0n||r.counterpart===actor||r.region!==region||typeof r.unit!=="string"||typeof r.observedAt!=="bigint"||r.observedAt<0n||r.observedAt>at||!Number.isSafeInteger(r.event)||r.event<1))throw Error("Invalid remembered purchase route scope");
 const peers=new Map();
 const remember=(counterpart,sourceAt,event,kind)=>{
  if(counterpart===actor)return;
  const old=peers.get(counterpart)??{counterpart,known:[]};
  old.known.push({kind,sourceAt,event});peers.set(counterpart,old);
 };
 // A received offer or previous receipt supports a known trading route,
 // not a claim of present or future stock. Current public specialty is
 // an explicit reference advertisement, not inferred from private stock.
 for(const o of observations)if(o.direction==="received"&&["propose","counter"].includes(o.action)&&o.receive.some(x=>x.unit===unit))remember(o.counterpart,o.sourceAt,o.sourceEvent,"received-offer");
 for(const o of outcomes)if(o.outcome==="settled"&&o.receive.some(x=>x.unit===unit))remember(o.counterpart,o.sourceAt,o.sourceEvent,"past-receipt");
 for(const r of knownRoutes)if(r.unit===unit&&at-r.observedAt<=maxAge)remember(r.counterpart,r.observedAt,r.event,"remembered-capability");
 if(contact?.unit===unit&&contact.received)remember(contact.counterpart,at,contact.event,"public-specialty");
 const lastMeal=mealDelays.reduce((a,b)=>a>b?a:b,0n),candidates=[];
 for(const peer of [...peers.values()].sort((a,b)=>cmp(a.counterpart,b.counterpart))){
  const current=contact?.counterpart===peer.counterpart&&contact.received;
  const history=observations.filter(o=>o.counterpart===peer.counterpart&&(!current||o.sourceAt<at));
  const latest=[...history,...peer.known.filter(k=>k.kind==="remembered-capability").map(k=>({sourceAt:k.sourceAt,sourceEvent:k.event}))].sort((a,b)=>cmp(b.sourceAt,a.sourceAt)||cmp(b.sourceEvent,a.sourceEvent))[0];
  const anchor=current?{sourceAt:at,sourceEvent:contact.event}:latest;
  if(!anchor)continue;
  const exchange=observedExchangeProbability(experience,{actor,counterpart:peer.counterpart,region,at,give:[lot("note",1n)],receive:[lot(unit,1n)]});
  for(let delay=1n;delay<lastMeal&&delay<=horizon;delay++){
   const elapsed=at-anchor.sourceAt,arrival=estimateRecordedContact({actor,counterpart:peer.counterpart,region,at:anchor.sourceAt,encounter:anchor.sourceEvent,observations:history.filter(o=>o.sourceAt<anchor.sourceAt),delay:elapsed+delay,maxAge,prior});
   const probabilityBps=arrival.probabilityBps===null?null:Math.floor(arrival.probabilityBps*exchange.probabilityBps/10000);
   const evidence=links([...peer.known.map(k=>k.event),...arrival.causes,...exchange.causes]);
   if(evidence.length>64)continue;
   candidates.push({counterpart:peer.counterpart,delay,anchorAt:anchor.sourceAt,arrival,exchange,probabilityBps,availability:{status:"unknown",knownRoutes:peer.known},evidence});
  }
 }
 const ranked=candidates.filter(c=>c.probabilityBps!==null).sort((a,b)=>b.probabilityBps-a.probabilityBps||cmp(a.delay,b.delay)||cmp(a.counterpart,b.counterpart));
 const selected=ranked[0]??null,p=selected?.probabilityBps??0;
 // Retain a zero-benefit slot when unknown, so contingent alternatives
 // can substitute it without changing menu cardinality or inventing a trade.
 const use={id:"exchange-"+unit+".0",delay:selected?.delay??1n,costs:[lot("note",1n)],outcomes:[...(p?[{probabilityBps:p,effects:{},receive:[lot(unit,1n)]}]:[]),...(p<10000?[{probabilityBps:10000-p,effects:{},costs:[],receive:[]}]:[])],evidence:selected?.evidence??[],...(selected?{forecast:{version:1,arrivalBps:selected.arrival.probabilityBps,conditionalBps:selected.exchange.probabilityBps,topic:"buy-"+unit}}:{})};
 return {use,diagnostic:{unit,status:selected?(p?"estimated":"zero-estimate"):"unknown",selected,candidates}};
}
export {projectOrdinaryPurchase};
