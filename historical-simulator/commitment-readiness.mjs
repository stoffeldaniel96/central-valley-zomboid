// A funded promise can motivate preparation, independently of whether
// performance has occurred. This reference operator models one promised
// lot; it neither reserves title nor enforces future transfer.
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const metric="promise-readiness",channel="preparedness",cmp=(a,b)=>a<b?-1:a>b?1:0;
function withCommitmentReadiness(definition){
 const m=definition.motivation;
 if(m.forces.some(f=>f.id===metric||f.metric===metric)||Object.hasOwn(m.tradeoff.channelWeights,channel))throw Error("Commitment readiness policy collision");
 return {...definition,motivation:{...m,forces:[...m.forces,{id:metric,metric,unit:"lot",channel,lower:1,scale:1}],activation:[...m.activation,{force:metric,above:0}],tradeoff:{...m.tradeoff,channelWeights:{...m.tradeoff.channelWeights,[channel]:1}}}};
}
function bindCommitmentReadiness(context,row=null){
 if(!context.timeline||Object.hasOwn(context.measurements,metric)||context.timeline.reserves?.some(r=>r.metric===metric))throw Error("Invalid commitment readiness context");
 const out={...context,measurements:{...context.measurements,[metric]:{unit:"lot",value:1}},timeline:{...context.timeline,reserves:[...(context.timeline.reserves??[])]}};
 if(!row)return out;
 const lot=row.terms?.exchange?.return;
 if(row.recipient!==context.actor||row.status!=="agreed"||!Number.isSafeInteger(row.advanceEvent)||row.advanceEvent<1||!Number.isSafeInteger(row.lastEvent)||row.lastEvent<row.advanceEvent||row.terms.until<=context.at||lot?.quantity!==1n||!context.holdings.some(h=>h.unit===lot.unit))throw Error("Invalid funded commitment readiness scope");
 out.measurements[metric]=null;
 out.timeline.reserves.push({metric,holding:lot.unit,cap:1n});
 out.evidence=[...new Set([...context.evidence,row.agreementEvent,row.advanceEvent,row.lastEvent])].sort(cmp);
 return out;
}
// During actual performance the promise-fulfillment force substitutes
// for readiness, so delivery is not counted as failure to prepare.
function dischargeReadiness(context){
 if(!Object.hasOwn(context.measurements,metric))return context;
 return {...context,measurements:{...context.measurements,[metric]:{unit:"lot",value:1}},timeline:{...context.timeline,reserves:(context.timeline.reserves??[]).filter(r=>r.metric!==metric)}};
}
function assessCommitmentConsumption({definition,context,unit}){
 const model=compileSubjectiveValuation(definition);
 if(!context.timeline.reserves?.some(r=>r.metric===metric&&r.holding===unit)||context.uses.length||context.plans.length||context.offer!==undefined)throw Error("Invalid commitment consumption appraisal");
 const use={id:"consume-now",delay:0n,costs:[{unit,quantity:1n}],outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:1}}}],evidence:[]};
 const v=model.evaluate({...context,uses:[use],plans:[{id:"consume",uses:[use.id]}],offer:{give:[],receive:[]}});
 const retain=v.current.plans.find(p=>p.id==="retain"),consume=v.current.plans.find(p=>p.id==="consume");
 const gain=retain.status==="estimated"&&consume.status==="estimated"?retain.score-consume.score:null;
 // Routine consumption has no negotiation threshold. On an equal
 // appraisal prefer immediate nourishment, not promise retention.
 const eligible=v.current.complete&&gain!==null&&!consume.constraintFailures.length&&(retain.constraintFailures.length>0||gain>=-1e-12)&&consume.outcomes.every(o=>o.actions.some(a=>a.id===use.id&&a.status==="attempted"));
 return {version:1,snapshot:v.snapshot,retain:retain.score,consume:consume.score,gain,eligible};
}
export {withCommitmentReadiness,bindCommitmentReadiness,dischargeReadiness,assessCommitmentConsumption};
