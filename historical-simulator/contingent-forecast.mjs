// Actor-attributed external activity forecasts. These are hypotheses about
// other agents, never commitments, world mutations, or local receipts.
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid contingent forecast contract");return x};
const bounded=(x,n)=>{if(!Array.isArray(x)||x.length>n)throw Error("Contingent forecast budget exceeded");return x};
function normalizeExternalActivities(raw,{actor,horizon,evidence,lots}){
 const ids=new Set(),known=new Set(evidence);
 const stages=bounded(raw,8).map(s=>{
  plain(s,["id","actor","mechanism","delay","offer","requires","outcomes","evidence"]);
  if(!token(s.id)||ids.has(s.id)||!nat(s.actor)||s.actor===actor||!token(s.mechanism)||!nat(s.delay)||s.delay>horizon)throw Error("Invalid external activity identity or timing");ids.add(s.id);
  const anchors=bounded(s.evidence??[],64);
  if(new Set(anchors).size!==anchors.length||anchors.some(n=>!Number.isSafeInteger(n)||n<1||!known.has(n)))throw Error("Missing external activity causal evidence");
  const outcomes=bounded(s.outcomes,8).map(o=>{
   plain(o,["id","probabilityBps"]);
   if(!token(o.id)||!Number.isSafeInteger(o.probabilityBps)||o.probabilityBps<=0||o.probabilityBps>10000)throw Error("Invalid external activity outcome");
   return {...o};
  });
  if(new Set(outcomes.map(o=>o.id)).size!==outcomes.length||outcomes.reduce((n,o)=>n+o.probabilityBps,0)!==10000)throw Error("Invalid external activity distribution");
  let offer=null;
  if(s.offer!==undefined){
   plain(s.offer,["give","receive"]);
   offer={give:lots(s.offer.give),receive:lots(s.offer.receive)};
   if(!offer.give.size&&!offer.receive.size)throw Error("Empty external activity offer trigger");
  }
  return {id:s.id,actor:s.actor,mechanism:s.mechanism,delay:s.delay,offer,requires:s.requires??[],outcomes,evidence:[...anchors].sort(cmp)};
 }).sort((a,b)=>cmp(a.delay,b.delay)||cmp(a.id,b.id));
 return stages;
}
// Clauses are AND of OR over explicit outcome indices. Local completion
// at the stage's tick is visible; local same-tick instantaneous starts and
// external stages at the same tick are not. This prevents ID-order causality.
function normalizeExternalGates(raw,{delay,uses,stages,externalOnly=false}){
 return bounded(raw,8).map(group=>{
  const seen=new Set();
  const alternatives=bounded(group,8).map(a=>{
   plain(a,["kind","id","outcomes"]);
   const local=a.kind==="activity",external=a.kind==="external";
   const source=local&&!externalOnly?uses.get(a.id):external?stages.get(a.id):null;
   if(!source||seen.has(a.kind+":"+a.id)||(local?(source.completion>delay||source.completion===source.delay&&source.completion===delay):source.delay>=delay))throw Error("Invalid external prerequisite identity or timing");
   seen.add(a.kind+":"+a.id);
   const outcomes=bounded(a.outcomes,8);
   if(!outcomes.length||new Set(outcomes).size!==outcomes.length||outcomes.some(i=>!Number.isSafeInteger(i)||i<0||i>=source.outcomes.length))throw Error("Invalid external prerequisite outcomes");
   return {kind:a.kind,id:a.id,outcomes:[...outcomes].sort(cmp)};
  });
  if(!alternatives.length)throw Error("Empty external prerequisite clause");
  return alternatives.sort((a,b)=>cmp(a.kind,b.kind)||cmp(a.id,b.id));
 });
}
function missingExternalGates(gates,actions,delay){
 return gates.flatMap((group,index)=>group.some(a=>actions.some(event=>event.id===a.id&&a.outcomes.includes(event.outcome)&&(a.kind==="external"?event.kind==="external-activity"&&event.status==="forecasted"&&event.delay<delay:event.kind==="completion"&&event.delay<=delay||event.kind==="use"&&event.status==="attempted"&&event.completionDelay===undefined&&event.delay<delay)))?[]:[index]);
}
function matchesExternalOffer(trigger,offer){
 if(!trigger)return true;
 if(!offer)return false;
 const equal=(a,b)=>a.size===b.size&&[...a].every(([unit,n])=>b.get(unit)===n);
 return equal(trigger.give,offer.give)&&equal(trigger.receive,offer.receive);
}
function advanceExternalActivity(stage,branch,offer){
 const row={id:stage.id,kind:"external-activity",actor:stage.actor,mechanism:stage.mechanism,delay:stage.delay,evidence:stage.evidence};
 if(!matchesExternalOffer(stage.offer,offer))return [{...branch,actions:[...branch.actions,{...row,status:"offer-not-realized"}]}];
 const missing=missingExternalGates(stage.requires,branch.actions,stage.delay);
 if(missing.length)return [{...branch,actions:[...branch.actions,{...row,status:"prerequisite-unsatisfied",clauses:missing}]}];
 return stage.outcomes.map((o,index)=>({...branch,probability:branch.probability*o.probabilityBps/10000,actions:[...branch.actions,{...row,status:"forecasted",outcome:index,outcomeId:o.id}]}));
}
export {normalizeExternalActivities,normalizeExternalGates,missingExternalGates,advanceExternalActivity};
