// Finite merchant offers over the existing economic ledger. A requester
// sees configured terms and their own tender only, never seller stock or
// private authority. The responder boundary performs actual ledger preview.
import {normalizeRequirements,deriveProvisionTarget} from "./provisioning-target.mjs";
import {normalizeMotivation} from "./motivation-template.mjs";
import {planHouseholdPurchase} from "./household-provisioning.mjs";
import {evaluatePurchaseIntent} from "./purchase-opportunities.mjs";
import {scenarioDate} from "./transaction-era.mjs";
import {proveExchange} from "./encounter-exchange-evidence.mjs";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const nat=x=>typeof x==="bigint"&&x>=0n;
const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function merchantCheckoutProvider({world,ledger,id="economy.encounter-checkout.v1",offers=[],templates=[],households=null,householdDestinations=[]}){
 if(!ledger?.boundTo(world)||!token(id)||!Array.isArray(offers)||!Array.isArray(templates)||!offers.length&&!templates.length||offers.length+templates.length>256)throw Error("Invalid merchant encounter provider");
 if(!Array.isArray(householdDestinations)||householdDestinations.length>4096||householdDestinations.length&&!households?.boundTo?.(world))throw Error("Invalid merchant household bindings");
 const destinations=new Map(),destinationStocks=new Set(),hhKey=(h,unit)=>JSON.stringify([h.home,String(h.index),unit]);
 for(const d of householdDestinations){
  if(!d||Object.keys(d).some(k=>!["household","delivery","unit"].includes(k))||!d.household||Object.keys(d.household).length!==2||!token(d.household.home)||!nat(d.household.index)||!d.delivery||Object.keys(d.delivery).length!==2||!token(d.delivery.region)||!token(d.delivery.stock)||!token(d.unit))throw Error("Invalid merchant household destination");
  const key=hhKey(d.household,d.unit),stockKey=JSON.stringify([d.delivery.region,d.delivery.stock]),stock=world.resource(d.delivery.region,d.delivery.stock);
  if(destinations.has(key)||destinationStocks.has(stockKey)||stock?.unit!==d.unit)throw Error("Duplicate or invalid household destination");
  households.household(d.household.home,d.household.index);
  destinations.set(key,structuredClone(d));destinationStocks.add(stockKey);
 }
 const config=ledger.configuration,rows=new Map(),dynamic=new Map(),s=config.settlement;
 for(const o of offers){
  if(!token(o?.id)||rows.has(o.id)||!token(o.merchant)||!nat(o.buyer)||!nat(o.seller)||o.buyer===o.seller||!nat(o.quantity)||o.quantity===0n||!token(o.from)||!token(o.to)||!nat(o.amount)||o.amount===0n||!Number.isSafeInteger(o.assessment)||o.assessment<0||o.assessment>10000||[o.grant,o.terminal,o.credential,o.method].some(x=>x!==undefined&&!token(x)))throw Error("Invalid merchant encounter offer");
  const m=config.settlement?.merchants?.find(x=>x.id===o.merchant),a=ledger.account(o.from),b=ledger.account(o.to);
  if(!m||!m.collection.some(x=>x.buyer===o.buyer&&!x.delivery?.household)||a?.owner.kind!=="individual"||a.owner.id!==String(o.buyer)||!b||b.owner.kind!==m.owner.kind||b.owner.id!==m.owner.id||a.unit!==b.unit||!m.prices.some(x=>x.unit===a.unit&&x.perLot*o.quantity===o.amount)||m.owner.kind==="individual"&&m.owner.id!==String(o.seller)||m.owner.kind==="organization"&&!o.grant)throw Error("Merchant offer does not match ledger configuration");
  rows.set(o.id,structuredClone(o));
 }
 // One public template per merchant/quantity/tender rail, never per buyer-seller pair.
 const credentials=new Map(),acceptance=new Map((s?.acceptance??[]).map(a=>[a.actor,a]));
 for(const c of s?.credentials??[]){const k=c.account+"\0"+c.holder;const list=credentials.get(k)??[];list.push(c);credentials.set(k,list)}
 for(const t of templates){
  if(!t||Object.keys(t).some(k=>!["id","merchant","quantity","unit","to","assessment","grant","terminal","method","provisioning"].includes(k))||!token(t.id)||rows.has(t.id)||dynamic.has(t.id)||!token(t.merchant)||!nat(t.quantity)||!t.quantity||!token(t.unit)||!token(t.to)||!Number.isSafeInteger(t.assessment)||t.assessment<0||t.assessment>10000||[t.grant,t.terminal,t.method].some(x=>x!==undefined&&!token(x)))throw Error("Invalid dynamic merchant template");
  const merchant=s?.merchants?.find(x=>x.id===t.merchant),unit=s?.units.find(x=>x.unit===t.unit),quote=merchant?.prices.find(x=>x.unit===t.unit),receipt=ledger.account(t.to),grant=s?.authority?.find(x=>x.id===t.grant),terminal=s?.terminals.find(x=>x.id===t.terminal),method=s?.era?.methods.find(x=>x.id===t.method);
  if(!merchant||!unit||!quote||receipt.unit!==t.unit||!equal(receipt.owner,merchant.owner)|| (merchant.owner.kind==="organization"?(!grant||grant.organization!==merchant.owner.id||grant.region!==merchant.region||!grant.permissions.includes("sale")):t.grant!==undefined)|| (unit.form==="claim"?(!terminal||terminal.region!==merchant.region||!terminal.units.includes(t.unit)):t.terminal!==undefined)|| (s.era?(!method||method.workflow!=="immediate"||!method.units.includes(t.unit)||terminal&&!terminal.methods.includes(method.id)):t.method!==undefined))throw Error("Dynamic merchant template does not match ledger configuration");
  let provisioning;
  if(t.provisioning!==undefined){
   const p=t.provisioning,policy=p?.policy;
   if(!destinations.size||!p||Object.keys(p).some(k=>!["requirements","policy"].includes(k))||!policy||Object.keys(policy).some(k=>!["motivation","bindings","tenderReserve"].includes(k))||!nat(policy.tenderReserve)||!policy.tenderReserve)throw Error("Invalid merchant provisioning policy");
   const requirements=normalizeRequirements(p.requirements),motivation=normalizeMotivation(policy.motivation),metrics=[...new Set(motivation.forces.map(f=>f.metric))];
   if(requirements.unit!==merchant.unit||!policy.bindings||Object.keys(policy.bindings).length!==metrics.length||metrics.some(k=>!["goodsReserve","tenderReserve"].includes(policy.bindings[k]))||!Object.values(policy.bindings).includes("goodsReserve")||!Object.values(policy.bindings).includes("tenderReserve")||motivation.forces.some(f=>f.unit!=="ratio"))throw Error("Invalid merchant provisioning measurements");
   provisioning={requirements,policy:{motivation,bindings:structuredClone(policy.bindings),tenderReserve:policy.tenderReserve}};
  }
  dynamic.set(t.id,{template:structuredClone({...t,...(provisioning?{provisioning}:{})}),merchant,unit,amount:quote.perLot*t.quantity,receipt,method,slots:new Map(merchant.collection.map(c=>[c.buyer,c]))});
 }
 // Household destination is a trusted binding, not inferred from a person's
 // current physical location. Actual membership and reserve are live reads.
 function provision(d,actor,slot,a){
  const spec=d.template.provisioning;if(!spec)return null;
  const hh=households.locate(actor),destination=hh?.kind==="household"?destinations.get(hhKey(hh,spec.requirements.unit)):null,end=slot.delivery?.stops.at(-1);
  if(!destination||slot.delivery?.household&&!equal(slot.delivery.household,destination.household)||!hh.members.some(m=>m.ordinal===actor&&m.age==="adult")||!end||end.region!==destination.delivery.region||end.stock!==destination.delivery.stock||d.template.quantity>slot.delivery.carryLimit)return {eligible:false,causes:[hh?.lastMembershipEvent].filter(Number.isSafeInteger),reason:"household-binding-unavailable"};
  const binding={household:destination.household,buyer:actor,merchant:d.merchant.id,delivery:destination.delivery};
  const plan=planHouseholdPurchase({world,households,ledger},{binding,requirements:spec.requirements,expectedRevision:world.revision});
  const route=ledger.deliveryState(d.merchant.id,actor),stocks=route.reserveStocks??route.stocks;
  const causes=[...new Set([plan.snapshot.membershipEvent,...stocks.map(s=>s.lastEvent)].filter(Number.isSafeInteger))].sort((a,b)=>a-b);
  if(!plan.complete||!plan.shortfall||d.template.quantity>plan.shortfall)return {eligible:false,causes,reason:"household-reserve-sufficient-or-unresolved"};
  const person=world.locate(actor),subject={template:person.template,state:person.state,tags:world.templates().find(t=>t.id===person.template)?.tags??[]};
  const intent=evaluatePurchaseIntent({version:1,...spec.policy,target:plan.target,provisioning:plan.snapshot},{quantity:d.template.quantity,price:d.amount/d.template.quantity,balance:a.balance,stocks,subject});
  return {eligible:intent.eligible,causes,intent:intent.policy,reason:"household-intent-unavailable"};
 }
 function dynamicRow(p){
  const d=dynamic.get(p.offer),q=p.terms,t=d.template;
  if(!q||!nat(q.buyer)||!nat(q.seller)||q.buyer===q.seller||!token(q.from))throw Error("Invalid resolved merchant terms");
  const slot=d.slots.get(q.buyer),a=ledger.account(q.from),credential=credentials.get(q.from+"\0"+q.buyer)?.find(c=>c.id===q.credential);
  if(!slot||a.owner.kind!=="individual"||a.owner.id!==String(q.buyer)||a.unit!==t.unit||!a.signers.includes(q.buyer)||d.unit.form==="claim"&&(!credential||d.method&&!credential.methods.includes(d.method.id))||d.unit.form==="physical"&&q.credential!==undefined)throw Error("Invalid resolved merchant tender");
  let intent;
  if(t.provisioning){
   const raw=q.intent,derived=deriveProvisionTarget(raw?.provisioning),destination=destinations.get(hhKey(derived.snapshot.household,t.provisioning.requirements.unit)),end=slot.delivery?.stops.at(-1);
   if(!destination||slot.delivery?.household&&!equal(slot.delivery.household,destination.household)||!end||end.region!==destination.delivery.region||end.stock!==destination.delivery.stock||!derived.complete||derived.target<=0n||derived.snapshot.buyer!==q.buyer||derived.snapshot.merchant!==t.merchant||!equal(derived.snapshot.delivery,destination.delivery)||!equal(derived.snapshot.requirements,t.provisioning.requirements))throw Error("Invalid resolved household intent");
   intent={version:1,...t.provisioning.policy,target:derived.target,provisioning:derived.snapshot};
   if(!equal(raw,intent))throw Error("Merchant household intent mismatch");
  }
  const o={...t,buyer:q.buyer,seller:q.seller,from:a.id,amount:d.amount,...(credential?{credential:credential.id}:{}),collection:slot.stock,...(slot.delivery?{delivery:slot.delivery}:{}),...(intent?{intent}:{})};
  if(!equal(q,terms(o)))throw Error("Merchant offer terms mismatch");
  return o;
 }
 function terms(o){return {merchant:o.merchant,buyer:o.buyer,seller:o.seller,quantity:o.quantity,from:o.from,to:o.to,amount:o.amount,...Object.fromEntries(["grant","terminal","credential","method","collection","delivery","intent"].filter(k=>o[k]!==undefined).map(k=>[k,o[k]]))}}
 function normalizePayload(p){if(!p||!rows.has(p.offer)&&!dynamic.has(p.offer)||Object.keys(p).some(k=>!["offer","terms"].includes(k)))throw Error("Unknown merchant offer");if(dynamic.has(p.offer))return p.terms===undefined?{offer:p.offer}:{offer:p.offer,terms:terms(dynamicRow(p))};const normalized=terms(rows.get(p.offer));if(p.terms!==undefined&&!equal(p.terms,normalized))throw Error("Merchant offer terms mismatch");return {offer:p.offer,terms:normalized}}
 function order(o){return {merchant:o.merchant,quantity:o.quantity,buyerAssent:true,...(o.intent?{intent:o.intent}:{}),...(o.grant?{grant:o.grant}:{}),offer:{buyer:o.buyer,seller:o.seller,purpose:"Encounter merchant purchase",legs:[{from:o.from,to:o.to,amount:o.amount,...Object.fromEntries(["terminal","credential","method"].filter(k=>o[k]!==undefined).map(k=>[k,o[k]]))}],assessments:[{actor:o.seller,value:o.assessment,basis:"Configured tender assessment; independent response decision required"}]}}}
 function row(c){const p=normalizePayload(c.payload),o=dynamic.has(p.offer)?dynamicRow(p):rows.get(p.offer);return o.buyer===c.requester&&o.seller===c.responder?o:null}
 function assess(c){
  const o=row(c);if(!o)return {capability:null,causes:[],evidence:{outcome:"incompatible-offer"}};
  let householdCauses=[];
  if(dynamic.has(o.id)){
   const d=dynamic.get(o.id),policy=acceptance.get(o.seller);
   if(d.merchant.owner.kind==="individual"&&d.merchant.owner.id!==String(o.seller)||!d.receipt.signers.includes(o.seller)||!policy||policy.motivation)return {capability:null,causes:[],evidence:{outcome:"seller-binding-unavailable"}};
   if(o.intent){
    const q=provision(d,o.buyer,d.slots.get(o.buyer),ledger.account(o.from));householdCauses=q.causes;
    if(!q.eligible||!equal(q.intent,o.intent))return {capability:null,causes:q.causes,evidence:{outcome:q.eligible?"household-intent-changed":q.reason}};
   }
  }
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
  return {capability:p.outcome==="settled"&&(!o.intent||p.intention?.eligible)?{offer:o.id}:null,causes:[...new Set([...p.causes,...householdCauses])].sort((a,b)=>a-b),evidence:{outcome:p.outcome,issues:p.issues,decisions:p.decisions}};
 }
 return {id,normalizePayload,configuration:()=>({version:1,ledger:config,offers:[...rows.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),...(destinations.size?{householdDestinations:[...destinations].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,d])=>d)}:{}),...(dynamic.size?{templates:[...dynamic.values()].map(d=>d.template).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)}:{})}),
  ...(dynamic.size?{resolveRequest({actor,payload,contact,expectedRevision}){
   if(world.revision!==expectedRevision)throw Error("Stale merchant opportunity");
   const p=normalizePayload(payload),d=dynamic.get(p.offer);if(!d)return {payload:p,causes:[]};
   if(p.terms!==undefined)throw Error("Dynamic opportunity must start with public template");
   const t=d.template,slot=d.slots.get(actor);if(!slot||slot.delivery?.household&&!t.provisioning||actor===contact.other||contact.region!==d.merchant.region)return null;
   if(d.method){const at=scenarioDate(s.era.calendar,world.time);if(at<d.method.introduced||d.method.withdrawn!==undefined&&at>=d.method.withdrawn)return null;}
   for(const a of ledger.citizenAssets(actor).accounts){
    if(a.unit!==t.unit||a.balance<d.amount||!a.signers.includes(actor))continue;
    const held=(state,amount)=>state.lots.some(l=>l.holder.kind==="person"&&l.holder.id===actor&&l.amount>=amount);
    let c=null,custody;
    if(d.unit.form==="physical"){custody=ledger.custodyState({kind:"account",id:a.id});if(!held(custody,d.amount))continue;}
    else{for(const candidate of credentials.get(a.id+"\0"+actor)??[]){if(d.method&&!candidate.methods.includes(d.method.id))continue;const state=ledger.custodyState({kind:"credential",id:candidate.id});if(held(state,1n)){c=candidate;custody=state;break}}if(!c)continue;}
    const q=provision(d,actor,slot,a);if(q&&!q.eligible)continue;
    const o={...t,buyer:actor,seller:contact.other,from:a.id,amount:d.amount,...(c?{credential:c.id}:{}),collection:slot.stock,...(slot.delivery?{delivery:slot.delivery}:{}),...(q?{intent:q.intent}:{})};
    return {payload:{offer:t.id,terms:terms(o)},causes:[...new Set([a.lastEvent,custody.lastEvent,...(q?.causes??[])].filter(Number.isSafeInteger))]};
   }
   return null;
  }}:{}),
  requestContext({actor,payload,contact,expectedRevision}){
   if(world.revision!==expectedRevision)throw Error("Stale merchant opportunity");
   const p=normalizePayload(payload),o=dynamic.has(p.offer)?dynamicRow(p):rows.get(p.offer);if(o.buyer!==actor||o.seller!==contact.other)return null;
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
