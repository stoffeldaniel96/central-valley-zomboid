// One bounded post-horizon service episode. This is a subjective
// continuation, not inventory value in currency, not a settlement, and
// not a recursively evaluated plan. Choose an action BEFORE its outcome.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const pos=x=>typeof x==="bigint"&&x>0n;
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid terminal service contract");return x};
const bounded=(x,n)=>{if(!Array.isArray(x)||x.length>n)throw Error("Terminal service budget exceeded");return x};
function normalizeTerminalService(raw,{horizon,balances,metrics,reserves,evidence,effortMetric}){
 plain(raw,["version","contactDelay","serviceDelay","weight","requirements","options"]);
 if(raw.version!==1||typeof raw.contactDelay!=="bigint"||raw.contactDelay<horizon||typeof raw.serviceDelay!=="bigint"||raw.serviceDelay<=raw.contactDelay||raw.serviceDelay>horizon*2n||!Number.isSafeInteger(raw.weight)||raw.weight<1||raw.weight>10000)throw Error("Invalid terminal service timing");
 const anchors=xs=>{if(bounded(xs,64).some(n=>!Number.isSafeInteger(n)||n<1||!evidence.includes(n))||new Set(xs).size!==xs.length)throw Error("Missing terminal service evidence");return [...xs].sort(cmp)};
 const units=new Set(),seen=new Set(),ids=new Set(),requirementsHolding=new Set();
 function holding(u){if(!balances.has(u))throw Error("Unknown terminal service holding");units.add(u);return u}
 const requirements=bounded(raw.requirements,8).map(r=>{
  plain(r,["metric","holding","quantity","baseline","deltaPerLot","evidence"]);
  if(!metrics.has(r.metric)||reserves.has(r.metric)||r.metric===effortMetric||seen.has(r.metric)||requirementsHolding.has(r.holding)||!pos(r.quantity)||r.quantity>BigInt(Number.MAX_SAFE_INTEGER)||!finite(r.baseline)||!finite(r.deltaPerLot)||r.deltaPerLot<=0||!finite(r.baseline+Number(r.quantity)*r.deltaPerLot))throw Error("Invalid terminal service requirement");
  seen.add(r.metric);requirementsHolding.add(r.holding);
  return {...r,holding:holding(r.holding),evidence:anchors(r.evidence)};
 });
 if(!requirements.length)throw Error("Empty terminal service episode");
 function lots(xs){const seen=new Set();return bounded(xs,8).map(x=>{plain(x,["unit","quantity"]);if(seen.has(x.unit)||!pos(x.quantity))throw Error("Invalid terminal service lot");seen.add(x.unit);return {unit:holding(x.unit),quantity:x.quantity}}).sort((a,b)=>cmp(a.unit,b.unit))}
 const options=bounded(raw.options,8).map(o=>{
  plain(o,["id","costs","receive","probabilityBps","evidence"]);
  if(!token(o.id)||o.id==="retain"||ids.has(o.id)||!Number.isSafeInteger(o.probabilityBps)||o.probabilityBps<0||o.probabilityBps>10000)throw Error("Invalid terminal service option");
  ids.add(o.id);const costs=lots(o.costs),receive=lots(o.receive);
  if(!costs.length||!receive.length||!receive.some(x=>requirementsHolding.has(x.unit)))throw Error("Terminal service option must exchange for a service holding");
  return {id:o.id,costs,receive,probabilityBps:o.probabilityBps,evidence:anchors(o.evidence)};
 }).sort((a,b)=>cmp(a.id,b.id));
 return {version:1,contactDelay:raw.contactDelay,serviceDelay:raw.serviceDelay,weight:raw.weight,requirements,options,units:[...units].sort(cmp)};
}
// The evaluator supplies the SAME motivation registry, force weights and
// risk policy used for the preceding window. Each candidate consumes at
// most the remaining stock plus its successful receipts. A failed exchange
// spends nothing. No option is selected using its as-yet unknown outcome.
function evaluateTerminalService(policy,opening,{evaluate,score,available=true}){
 const retain={id:"retain",costs:[],receive:[],probabilityBps:10000,evidence:[]};
 const candidates=[retain,...(available?policy.options.filter(o=>o.probabilityBps>0&&o.costs.every(x=>opening.get(x.unit)>=x.quantity)):[])].map(o=>{
  const outcomes=[...(o.probabilityBps?[{probability:o.probabilityBps/10000,success:true}]:[]),...(o.probabilityBps<10000?[{probability:1-o.probabilityBps/10000,success:false}]:[])].map(row=>{
   const balances=new Map(opening);
   if(row.success){for(const x of o.costs)balances.set(x.unit,balances.get(x.unit)-x.quantity);for(const x of o.receive)balances.set(x.unit,balances.get(x.unit)+x.quantity)}
   const service=policy.requirements.map(r=>{
    const n=balances.get(r.holding),quantity=n<r.quantity?n:r.quantity;
    balances.set(r.holding,n-quantity);
    return {metric:r.metric,holding:r.holding,quantity,value:r.baseline+Number(quantity)*r.deltaPerLot,evidence:r.evidence};
   });
   return {...row,balances,service,forces:evaluate(balances,service),action:{id:o.id,kind:"terminal-exchange",delay:policy.contactDelay,status:o.id==="retain"?"retained":row.success?"received":"failed",costs:row.success?o.costs:[],receive:row.success?o.receive:[],evidence:o.evidence}};
  });
  return {id:o.id,outcomes,...score(outcomes)};
 }).sort((a,b)=>Number(a.violated)-Number(b.violated)||a.score-b.score||Number(a.id!=="retain")-Number(b.id!=="retain")||cmp(a.id,b.id));
 return {selected:candidates[0],alternatives:candidates.map(({id,score,violated})=>({id,score,violated}))};
}
export {normalizeTerminalService,evaluateTerminalService};
