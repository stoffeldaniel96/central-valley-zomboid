// Reference evidence adapter. Observation acquisition and authentication
// belong to the actor's knowledge provider, not an omniscient ledger query.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
function estimateObservedActivity({actor,counterpart,mechanism,at,maxAge,observations,prior=null}){
 if(!nat(actor)||!nat(counterpart)||actor===counterpart||!token(mechanism)||!nat(at)||!nat(maxAge)||!Array.isArray(observations)||observations.length>64)throw Error("Invalid observed activity scope");
 if(prior!==null&&(!Number.isSafeInteger(prior.success)||!Number.isSafeInteger(prior.failure)||prior.success<0||prior.failure<0||prior.success+prior.failure<1||prior.success+prior.failure>1000000))throw Error("Invalid observed activity prior");
 const seen=new Set(),rows=[];
 for(const o of observations){
  if(o.observer!==actor||!nat(o.actor)||o.actor===actor||!token(o.mechanism)||!nat(o.observedAt)||o.observedAt>at||!Number.isSafeInteger(o.event)||o.event<1||seen.has(o.event)||!["completed","failed","unknown"].includes(o.outcome))throw Error("Invalid actor-attributed activity observation");
  seen.add(o.event);
  if(o.actor===counterpart&&o.mechanism===mechanism&&at-o.observedAt<=maxAge)rows.push({...o});
 }
 rows.sort((a,b)=>cmp(a.event,b.event));
 const completed=rows.filter(o=>o.outcome==="completed").length,failed=rows.filter(o=>o.outcome==="failed").length,unknown=rows.length-completed-failed;
 const yes=completed+(prior?.success??0),no=failed+(prior?.failure??0);
 return {actor,counterpart,mechanism,asOf:at,completed,failed,unknown,prior:prior?{...prior}:null,probabilityBps:yes+no?Number(10000n*BigInt(yes)/BigInt(yes+no)):null,causes:rows.map(o=>o.event)};
}
// The exchange estimate is a conditional probability of assent followed
// by settlement given an attempted exchange, not a stock observation.
function observedExchangeProbability(experience,{actor,counterpart,region,at,give,receive}){
 const e=experience.estimateNegotiation(actor,{counterpart,region,give,receive});
 if(e.actor!==actor||e.counterpart!==counterpart||e.region!==region||e.asOf!==at||!bps(e.assent?.probabilityBps)||!bps(e.settlement?.probabilityBps))throw Error("Stale or foreign exchange estimate");
 const causes=[...new Set([...e.assent.causes,...e.settlement.causes])].sort(cmp);
 if(causes.length>64||causes.some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid exchange forecast evidence");
 return {actor,counterpart,region,asOf:at,assentBps:e.assent.probabilityBps,settlementBps:e.settlement.probabilityBps,probabilityBps:Math.floor(e.assent.probabilityBps*e.settlement.probabilityBps/10000),causes};
}
export {estimateObservedActivity,observedExchangeProbability};
