// Finite merchant offers over the existing economic ledger. A requester
// sees configured terms and their own tender only, never seller stock or
// private authority. The responder boundary performs actual ledger preview.
import {encounterPeer} from "./spatial-encounter.mjs";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const nat=x=>typeof x==="bigint"&&x>=0n;
const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const activity="reference.encounter-exchange.v1";
function merchantCheckoutProvider({world,ledger,id="economy.encounter-checkout.v1",offers}){
 if(!ledger?.boundTo(world)||!token(id)||!Array.isArray(offers)||!offers.length||offers.length>256)throw Error("Invalid merchant encounter provider");
 const config=ledger.configuration,rows=new Map();
 for(const o of offers){
  if(!token(o?.id)||rows.has(o.id)||!token(o.merchant)||!nat(o.buyer)||!nat(o.seller)||o.buyer===o.seller||!nat(o.quantity)||o.quantity===0n||!token(o.from)||!token(o.to)||!nat(o.amount)||o.amount===0n||!Number.isSafeInteger(o.assessment)||o.assessment<0||o.assessment>10000||[o.grant,o.terminal,o.credential,o.method].some(x=>x!==undefined&&!token(x)))throw Error("Invalid merchant encounter offer");
  const m=config.settlement?.merchants?.find(x=>x.id===o.merchant),a=ledger.account(o.from),b=ledger.account(o.to);
  if(!m||!m.collection.some(x=>x.buyer===o.buyer)||a?.owner.kind!=="individual"||a.owner.id!==String(o.buyer)||!b||b.owner.kind!==m.owner.kind||b.owner.id!==m.owner.id||a.unit!==b.unit||!m.prices.some(x=>x.unit===a.unit&&x.perLot*o.quantity===o.amount)||m.owner.kind==="individual"&&m.owner.id!==String(o.seller)||m.owner.kind==="organization"&&!o.grant)throw Error("Merchant offer does not match ledger configuration");
  rows.set(o.id,structuredClone(o));
 }
 function normalizePayload(p){if(!p||Object.keys(p).length!==1||!rows.has(p.offer))throw Error("Unknown merchant offer");return {offer:p.offer}}
 function order(o){return {merchant:o.merchant,quantity:o.quantity,buyerAssent:true,...(o.grant?{grant:o.grant}:{}),offer:{buyer:o.buyer,seller:o.seller,purpose:"Encounter merchant purchase",legs:[{from:o.from,to:o.to,amount:o.amount,...Object.fromEntries(["terminal","credential","method"].filter(k=>o[k]!==undefined).map(k=>[k,o[k]]))}],assessments:[{actor:o.seller,value:o.assessment,basis:"Configured tender assessment; independent response decision required"}]}}}
 function row(c){const o=rows.get(normalizePayload(c.payload).offer);return o.buyer===c.requester&&o.seller===c.responder?o:null}
 function preview(c){
  const o=row(c);if(!o)return null;
  const request=order(o);
  // Expected authority loss is a failed admission, not a simulation crash.
  // Other malformed contracts or unexpected ledger failures propagate.
  let p;try{p=ledger.previewCheckout(request,{expectedRevision:c.expectedRevision})}catch(e){if(/Economic authority unavailable|Actor lacks economic authority membership/.test(String(e)))return null;throw e}
  return p.outcome==="settled"?{offer:o.id}:null;
 }
 function proof(c){
  const a=world.events(c.requestEvent-1,1)[0],b=world.events(c.responseEvent-1,1)[0],r=a?.evidence?.exchange,s=b?.evidence?.exchange,peer=encounterPeer(world,{eventId:c.encounter,actor:c.requester});
  if(world.revision!==c.expectedRevision||!peer||peer.other!==c.responder||peer.at!==world.time||a?.activityId!==activity||b?.activityId!==activity||a.at!==world.time||b.at!==world.time||!(c.encounter<c.requestEvent&&c.requestEvent<c.responseEvent)||c.responseEvent!==world.eventCount||r?.stage!=="request"||s?.stage!=="response"||r.actor!==c.requester||r.other!==c.responder||s.actor!==c.responder||s.other!==c.requester||r.encounter!==c.encounter||s.encounter!==c.encounter||s.request!==a.id||!r.selected||r.selected!==s.selected||[r,s].some(x=>x.binding?.provider!==id||!equal(x.binding.payload,c.payload)||x.delivery&&x.delivery.received!==true)||!a.causes.includes(c.encounter)||!b.causes.includes(c.encounter)||!b.causes.includes(a.id))throw Error("Invalid merchant exchange evidence");
 }
 return {id,normalizePayload,configuration:()=>({version:1,ledger:config,offers:[...rows.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)}),
  requestContext({actor,payload,contact,expectedRevision}){
   if(world.revision!==expectedRevision)throw Error("Stale merchant opportunity");
   const o=rows.get(normalizePayload(payload).offer);if(o.buyer!==actor||o.seller!==contact.other)return null;
   const a=ledger.account(o.from);return a.balance>=o.amount?{causes:[a.lastEvent].filter(Number.isSafeInteger)}:null;
  },
  capability:preview,
  fulfill(c){proof(c);const available=preview(c);if(!available||!equal(available,c.capability))throw Error("Merchant capability changed before fulfillment");
   const result=ledger.checkout(order(row(c)),{expectedRevision:c.expectedRevision,causes:[c.encounter,c.requestEvent,c.responseEvent]});
   if(result.outcome!=="settled")throw Error("Merchant settlement changed after preview");return result;
  }
 };
}
export {merchantCheckoutProvider};
