// Finite merchant offers over the existing economic ledger. A requester
// sees configured terms and their own tender only, never seller stock or
// private authority. The responder boundary performs actual ledger preview.
import {proveExchange} from "./encounter-exchange-evidence.mjs";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const nat=x=>typeof x==="bigint"&&x>=0n;
const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function merchantCheckoutProvider({world,ledger,id="economy.encounter-checkout.v1",offers}){
 if(!ledger?.boundTo(world)||!token(id)||!Array.isArray(offers)||!offers.length||offers.length>256)throw Error("Invalid merchant encounter provider");
 const config=ledger.configuration,rows=new Map();
 for(const o of offers){
  if(!token(o?.id)||rows.has(o.id)||!token(o.merchant)||!nat(o.buyer)||!nat(o.seller)||o.buyer===o.seller||!nat(o.quantity)||o.quantity===0n||!token(o.from)||!token(o.to)||!nat(o.amount)||o.amount===0n||!Number.isSafeInteger(o.assessment)||o.assessment<0||o.assessment>10000||[o.grant,o.terminal,o.credential,o.method].some(x=>x!==undefined&&!token(x)))throw Error("Invalid merchant encounter offer");
  const m=config.settlement?.merchants?.find(x=>x.id===o.merchant),a=ledger.account(o.from),b=ledger.account(o.to);
  if(!m||!m.collection.some(x=>x.buyer===o.buyer)||a?.owner.kind!=="individual"||a.owner.id!==String(o.buyer)||!b||b.owner.kind!==m.owner.kind||b.owner.id!==m.owner.id||a.unit!==b.unit||!m.prices.some(x=>x.unit===a.unit&&x.perLot*o.quantity===o.amount)||m.owner.kind==="individual"&&m.owner.id!==String(o.seller)||m.owner.kind==="organization"&&!o.grant)throw Error("Merchant offer does not match ledger configuration");
  rows.set(o.id,structuredClone(o));
 }
 function terms(o){return {merchant:o.merchant,buyer:o.buyer,seller:o.seller,quantity:o.quantity,from:o.from,to:o.to,amount:o.amount,...Object.fromEntries(["grant","terminal","credential","method"].filter(k=>o[k]!==undefined).map(k=>[k,o[k]]))}}
 function normalizePayload(p){if(!p||!rows.has(p.offer)||Object.keys(p).some(k=>!["offer","terms"].includes(k)))throw Error("Unknown merchant offer");const normalized=terms(rows.get(p.offer));if(p.terms!==undefined&&!equal(p.terms,normalized))throw Error("Merchant offer terms mismatch");return {offer:p.offer,terms:normalized}}
 function order(o){return {merchant:o.merchant,quantity:o.quantity,buyerAssent:true,...(o.grant?{grant:o.grant}:{}),offer:{buyer:o.buyer,seller:o.seller,purpose:"Encounter merchant purchase",legs:[{from:o.from,to:o.to,amount:o.amount,...Object.fromEntries(["terminal","credential","method"].filter(k=>o[k]!==undefined).map(k=>[k,o[k]]))}],assessments:[{actor:o.seller,value:o.assessment,basis:"Configured tender assessment; independent response decision required"}]}}}
 function row(c){const o=rows.get(normalizePayload(c.payload).offer);return o.buyer===c.requester&&o.seller===c.responder?o:null}
 function assess(c){
  const o=row(c);if(!o)return {capability:null,causes:[],evidence:{outcome:"incompatible-offer"}};
  const request=order(o);
  if(o.grant){
   const grant=config.settlement.authority?.find(g=>g.id===o.grant);
   if(!grant)throw Error("Unknown configured merchant grant");
   const members=[grant.group,grant.staffGroup].map(id=>({id,...world.groupMembershipBefore(id,o.seller)}));
   const conditions=grant.requires.map(q=>({region:q.region,id:q.id,required:q.value,actual:world.conditionBefore(q.region,q.id,world.eventCount+1)}));
   const causes=[...new Set([...members.map(m=>m.lastEvent),...conditions.map(q=>q.actual?.lastEvent)].filter(Number.isSafeInteger))].sort((a,b)=>a-b);
   if(members.some(m=>!m.member)||conditions.some(q=>q.actual?.value!==q.required))return {capability:null,causes,evidence:{outcome:"authority-unavailable",members,conditions}};
  }
  const p=ledger.previewCheckout(request,{expectedRevision:c.expectedRevision,includeCauses:true});
  return {capability:p.outcome==="settled"?{offer:o.id}:null,causes:p.causes,evidence:{outcome:p.outcome,issues:p.issues,decisions:p.decisions}};
 }
 return {id,normalizePayload,configuration:()=>({version:1,ledger:config,offers:[...rows.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)}),
  requestContext({actor,payload,contact,expectedRevision}){
   if(world.revision!==expectedRevision)throw Error("Stale merchant opportunity");
   const o=rows.get(normalizePayload(payload).offer);if(o.buyer!==actor||o.seller!==contact.other)return null;
   const a=ledger.account(o.from);return a.balance>=o.amount?{causes:[a.lastEvent].filter(Number.isSafeInteger)}:null;
  },
  capability:c=>assess(c).capability,assessCapability:assess,
  fulfill(c){
   const link={encounter:c.encounter,requestEvent:c.requestEvent,responseEvent:c.responseEvent,provider:id,payload:c.payload};
   proveExchange(world,{link,requester:c.requester,responder:c.responder,region:world.locate(c.requester).region,at:world.time,before:world.eventCount+1});
   const available=assess(c).capability;if(!available||!equal(available,c.capability))throw Error("Merchant capability changed before fulfillment");
   const result=ledger.checkout({...order(row(c)),encounterExchange:link},{expectedRevision:c.expectedRevision});
   if(result.outcome!=="settled")throw Error("Merchant settlement changed after preview");return result;
  }
 };
}
export {merchantCheckoutProvider};
