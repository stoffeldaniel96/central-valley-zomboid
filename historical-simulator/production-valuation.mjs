// The same temporal valuation operator appraises production, retention
// and other known uses. The recipe is supplied by authoritative policy;
// the completion probability and context remain actor-attributed estimates.
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const canonical=v=>typeof v==="bigint"?["bigint",String(v)]:Array.isArray(v)?["array",v.map(canonical)]:v&&typeof v==="object"?["object",Object.keys(v).sort(cmp).map(k=>[k,canonical(v[k])])]:["scalar",v];
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const useId="productive-work";
const lots=rows=>rows.map(x=>({unit:x.unit,quantity:x.quantity})).sort((a,b)=>cmp(a.unit,b.unit));
function productionUse({costs,receive,duration,probabilityBps,evidence=[]}){
 if(typeof duration!=="bigint"||duration<=0n||!Number.isSafeInteger(probabilityBps)||probabilityBps<0||probabilityBps>10000)throw Error("Invalid productive forecast");
 return {id:useId,delay:0n,completionDelay:duration,costs:lots(costs),outcomes:[...(probabilityBps?[{probabilityBps,effects:{},receive:lots(receive)}]:[]),...(probabilityBps<10000?[{probabilityBps:10000-probabilityBps,effects:{}}]:[])],evidence:[...new Set(evidence)].sort(cmp)};
}
function assessProduction({definition,context,costs,receive,duration,probabilityBps,evidence=[]}){
 const model=compileSubjectiveValuation(definition);
 if(model.definition.temporal?.version!==2||context.offer!==undefined||!Array.isArray(context.uses)||context.uses.length>5||context.uses.some(u=>u.id===useId)||context.plans!==undefined)throw Error("Invalid productive valuation context");
 const use=productionUse({costs,receive,duration,probabilityBps,evidence}),uses=[...structuredClone(context.uses),use].sort((a,b)=>cmp(a.id,b.id));
 const plans=[];
 for(let mask=1;mask<2**uses.length;mask++)plans.push({id:"production-plan."+String(mask).padStart(2,"0"),uses:uses.filter((_,i)=>mask&(1<<i)).map(u=>u.id)});
 const snapshot={...structuredClone(context),uses,plans,offer:{give:[],receive:[]}};
 return evaluateProductionSnapshot(model,snapshot);
}
function evaluateProductionSnapshot(model,snapshot){
 if(model.definition.temporal?.version!==2||snapshot.offer?.give?.length!==0||snapshot.offer?.receive?.length!==0||snapshot.uses.length>6)throw Error("Invalid productive valuation snapshot");
 const use=snapshot.uses.find(u=>u.id===useId);if(!use)throw Error("Missing productive use");
 const v=model.evaluate(snapshot),rows=v.current.plans;
 const best=want=>rows.filter(p=>p.uses.includes(useId)===want&&p.status==="estimated"&&!p.constraintFailures.length&&(!want||p.outcomes.every(o=>o.actions.some(a=>a.id===useId&&a.kind==="use"&&a.status==="attempted")))).sort((a,b)=>a.score-b.score||cmp(a.id,b.id))[0]??null;
 const retain=best(false),work=best(true);
 const complete=!rows.some(p=>p.status==="unknown"),gain=retain&&work?retain.score-work.score:null;
 // If retention cannot satisfy a hard limit but work can, do not pretend
 // the difference has a numerical expected gain.
 const eligible=complete&&!!work&&(!retain||gain>model.definition.minimumGain);
 return {version:1,snapshot:v.snapshot,retain:retain?{id:retain.id,score:retain.score}:null,work:work?{id:work.id,score:work.score}:null,gain,eligible};
}
function verifyProductionValuation({definition,proof,actor,subject,at,costs,receive,duration,before}){
 if(!proof||proof.version!==1||!proof.snapshot||proof.snapshot.actor!==actor||proof.snapshot.at!==at||!equal(proof.snapshot.subject,subject))throw Error("Invalid productive valuation attribution");
 const snap=proof.snapshot,work=snap.uses.find(u=>u.id===useId);
 const probabilityBps=work?.outcomes?.find(o=>o.receive?.length)?.probabilityBps??0;
 const expected=productionUse({costs,receive,duration,probabilityBps,evidence:work?.evidence??[]});
 if(!equal(work,expected))throw Error("Productive valuation terms mismatch");
 const {offer,plans,uses,...base}=snap;
 const actual=assessProduction({definition,context:{...base,uses:uses.filter(u=>u.id!==useId)},costs,receive,duration,probabilityBps,evidence:work.evidence});
 const causes=[...new Set([...(snap.evidence??[]),...snap.uses.flatMap(u=>u.evidence??[])])].sort(cmp);
 if(causes.some(n=>!Number.isSafeInteger(n)||n<1||n>=before)||!actual.eligible||!equal(proof,actual))throw Error("Productive valuation replay mismatch");
 return causes;
}
export {productionUse,assessProduction,verifyProductionValuation};
