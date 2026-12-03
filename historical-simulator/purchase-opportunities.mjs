// Exact, already-present purchase alternatives. A forecast is not history.
import {compileMotivation} from "./motivation-template.mjs";
import {deriveProvisionTarget} from "./provisioning-target.mjs";
const exact=x=>{if(typeof x==="bigint")return x;if(typeof x==="string"&&/^(0|[1-9][0-9]*)$/.test(x))return BigInt(x);if(Number.isSafeInteger(x))return BigInt(x);throw Error("Invalid purchase intent quantity")};
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid purchase intent")};
const ratio=(n,d)=>Number((n<=0n?0n:n>=d?d:n)*1000000n/d)/1000000;
function evaluatePurchaseIntent(raw,{quantity,price,balance,stocks,subject}){
 plain(raw,["version","motivation","bindings","target","tenderReserve","provisioning"]);
 const target=exact(raw.target),tenderReserve=exact(raw.tenderReserve);
 if(raw.version!==1||target<=0n||tenderReserve<=0n||!stocks.length)throw Error("Invalid purchase intent");
 const provisioning=raw.provisioning===undefined?null:deriveProvisionTarget(raw.provisioning);
 if(provisioning&&(!provisioning.complete||provisioning.target!==target))throw Error("Provisioning target mismatch");
 const model=compileMotivation(raw.motivation),metrics=[...new Set(model.definition.forces.map(f=>f.metric))];
 plain(raw.bindings,metrics);const bindings={};
 for(const metric of metrics){
  const binding=raw.bindings[metric];
  if(!["goodsReserve","tenderReserve"].includes(binding)||model.definition.forces.some(f=>f.metric===metric&&f.unit!=="ratio"))throw Error("Invalid purchase intent measurement binding");
  bindings[metric]=binding;
 }
 if(!Object.values(bindings).includes("goodsReserve")||!Object.values(bindings).includes("tenderReserve"))throw Error("Purchase intent must model need and tender");
 const available=stocks.reduce((n,s)=>n+s.amount,0n),cost=quantity*price;
 const measured=(goods,tender)=>Object.fromEntries(metrics.map(id=>[id,{unit:"ratio",value:bindings[id]==="goodsReserve"?ratio(goods,target):ratio(tender,tenderReserve),evidence:"authoritative purchase stock and titled tender projection"}]));
 const projection=model.evaluate({subject,current:measured(available,balance),after:measured(available+quantity,balance-cost)});
 const reasons=[...projection.reasons];
 if(available>=target||quantity>target-available)reasons.push("quantity exceeds unmet bound stock target");
 if(cost>balance)reasons.push("insufficient titled tender");
 return {policy:{version:1,motivation:model.definition,bindings,target,tenderReserve,...(provisioning?{provisioning:provisioning.snapshot}:{})},stocks,available,cost,balance,projection,eligible:projection.eligible&&!reasons.length,reasons};
}
// Alternatives use one buyer, merchant, personally titled tender account,
// and policy. A provider supplies the seller and independent assessment.
function selectPurchase(ledger,{candidates,expectedRevision,commit=false}={}){
 if(!Array.isArray(candidates)||!candidates.length||candidates.length>64||typeof commit!=="boolean")throw Error("Invalid bounded purchase candidates");
 const ids=new Set(),first=candidates[0]?.request;
 const policyKey=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
 if(!first?.intent)throw Error("Missing purchase intent");
 const rows=candidates.map(c=>{
  plain(c,["id","request"]);
  if(typeof c.id!=="string"||!c.id.length||c.id.length>128||ids.has(c.id)||!c.request?.intent||c.request.merchant!==first.merchant||String(c.request.offer?.buyer)!==String(first.offer?.buyer)||c.request.offer?.legs?.[0]?.from!==first.offer?.legs?.[0]?.from||policyKey(c.request.intent)!==policyKey(first.intent))throw Error("Incompatible purchase alternatives");
  ids.add(c.id);
  if(c.request.buyerAssent===false)throw Error("Explicit buyer refusal cannot authorize a purchase");
  const request={...c.request,buyerAssent:true},preview=ledger.previewCheckout(request,{expectedRevision});
  return {id:c.id,request,preview};
 });
 const ranked=rows.filter(x=>x.preview.outcome==="settled"&&x.preview.intention?.eligible).sort((a,b)=>b.preview.intention.projection.score-a.preview.intention.projection.score||(a.id<b.id?-1:a.id>b.id?1:0));
 const selected=ranked[0]??null;
 return {revision:expectedRevision,candidates:rows.map(({id,preview})=>({id,...preview})),selected:selected?.id??null,checkout:commit&&selected?ledger.checkout(selected.request,{expectedRevision}):null};
}
export {evaluatePurchaseIntent,selectPurchase};
