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
  const sourceAt=o.sourceAt??o.observedAt,causes=o.causes??[o.event];
  if(!nat(sourceAt)||sourceAt>o.observedAt||!Array.isArray(causes)||causes.length>64||!causes.includes(o.event)||causes.some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid activity observation provenance");
  if(o.actor===counterpart&&o.mechanism===mechanism&&at-sourceAt<=maxAge)rows.push({...o,causes:[...new Set(causes)].sort(cmp)});
 }
 rows.sort((a,b)=>cmp(a.event,b.event));
 const completed=rows.filter(o=>o.outcome==="completed").length,failed=rows.filter(o=>o.outcome==="failed").length,unknown=rows.length-completed-failed;
 const yes=completed+(prior?.success??0),no=failed+(prior?.failure??0);
 return {actor,counterpart,mechanism,asOf:at,completed,failed,unknown,prior:prior?{...prior}:null,probabilityBps:yes+no?Number(10000n*BigInt(yes)/BigInt(yes+no)):null,causes:[...new Set(rows.flatMap(o=>o.causes))].sort(cmp)};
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
// Assemble one bounded, known supply-to-production-to-purchase hypothesis.
// Capability/output and timing are explicit actor-known inputs, not derived
// from private counterpart holdings. The local exchange is separately priced.
function projectObservedSupplyChain({actor,counterpart,at,horizon,region,capability,offer,purchase,observations,maxAge,prior=null,experience,arrival=null,id="supply-chain"}){
 if(!nat(actor)||!nat(counterpart)||actor===counterpart||!nat(at)||!nat(horizon)||horizon===0n||!token(id)||id.length>96||!token(region)||!capability||capability.observer!==actor||capability.actor!==counterpart||!token(capability.mechanism)||!nat(capability.observedAt)||capability.observedAt>at||!nat(maxAge)||!nat(capability.delay)||capability.delay===0n||!Number.isSafeInteger(capability.event)||capability.event<1)throw Error("Invalid known supply capability");
 const lots=xs=>{
  if(!Array.isArray(xs)||!xs.length||xs.length>8||new Set(xs.map(x=>x.unit)).size!==xs.length||xs.some(x=>!token(x.unit)||!nat(x.quantity)||x.quantity===0n))throw Error("Invalid known supply lots");
  return xs.map(x=>({unit:x.unit,quantity:x.quantity})).sort((a,b)=>cmp(a.unit,b.unit));
 };
 const output=lots(capability.output),give=lots(offer.give),receive=lots(offer.receive),buyGive=lots(purchase.give),buyReceive=lots(purchase.receive),input=lots(capability.input);
 if(input.some(x=>!give.some(y=>y.unit===x.unit&&y.quantity>=x.quantity))||buyReceive.some(x=>!output.some(y=>y.unit===x.unit&&y.quantity>=x.quantity)))throw Error("Supply chain terms do not cover known input or output");
 if(!nat(purchase.delay)||purchase.delay<=capability.delay||purchase.delay>horizon)throw Error("Invalid supply chain timing");
 if(arrival!==null&&(arrival.actor!==actor||arrival.counterpart!==counterpart||arrival.region!==region||arrival.asOf!==at||arrival.delay!==purchase.delay||arrival.probabilityBps!==null&&!bps(arrival.probabilityBps)||!Array.isArray(arrival.causes)||arrival.causes.length>64||arrival.causes.some(n=>!Number.isSafeInteger(n)||n<1)))throw Error("Invalid supply chain contact estimate");
 if(at-capability.observedAt>maxAge)return {status:"unknown",reason:"stale capability",evidence:[capability.event]};
 const production=estimateObservedActivity({actor,counterpart,mechanism:capability.mechanism,at,maxAge,observations,prior});
 const evidence=[...new Set([capability.event,...production.causes])].sort(cmp);
 if(production.probabilityBps===null)return {status:"unknown",reason:"no activity estimate",production,evidence};
 if(production.probabilityBps===0)return {status:"unavailable",reason:"zero estimated completion",production,evidence};
 const exchange=observedExchangeProbability(experience,{actor,counterpart,region,at,give:buyGive,receive:buyReceive});
 const allEvidence=[...new Set([...evidence,...exchange.causes,...(arrival?.causes??[])])].sort(cmp);
 if(allEvidence.length>64)throw Error("Supply chain evidence budget exceeded");
 if(exchange.probabilityBps===0)return {status:"unavailable",reason:"zero estimated exchange",production,exchange,evidence:allEvidence};
 if(arrival?.probabilityBps===null)return {status:"unknown",reason:"no contact estimate",production,exchange,arrival,evidence:allEvidence};
 const p=production.probabilityBps,q=Math.floor(exchange.probabilityBps*(arrival?.probabilityBps??10000)/10000),stage=id+".produce";
 if(!q)return {status:"unavailable",reason:"zero estimated contact-adjusted exchange",production,exchange,arrival,evidence:allEvidence};
 return {status:"estimated",production,exchange,...(arrival?{arrival}:{}),evidence:allEvidence,
  externalActivity:{id:stage,actor:counterpart,mechanism:capability.mechanism,delay:capability.delay,offer:{counterpart,give,receive},outcomes:[{id:"completed",probabilityBps:p,output},...(p<10000?[{id:"not-completed",probabilityBps:10000-p}]:[])],evidence},
  use:{id:id+".purchase",delay:purchase.delay,costs:buyGive,outcomes:[{probabilityBps:q,effects:{},receive:buyReceive},...(q<10000?[{probabilityBps:10000-q,effects:{},costs:[]}]:[])],requiresExternal:[[{kind:"external",id:stage,outcomes:[0]}]],externalClaims:buyReceive.map(x=>({stage,unit:x.unit,quantity:x.quantity})),...(arrival?{forecast:{version:1,arrivalBps:arrival.probabilityBps,conditionalBps:exchange.probabilityBps,topic:id+".contact-exchange"}}:{}),evidence:[...new Set([...exchange.causes,...(arrival?.causes??[])])].sort(cmp)}};
}
export {estimateObservedActivity,observedExchangeProbability,projectObservedSupplyChain};
