// H6I-B2: bounded reference tender instruments and individual acceptance.
// Physical units are authoritative portable lot counts, never bank balances.
// Digital units are claims; credentials and terminals are distinct fixtures.
// No automatic conversion, universal currency, issuer omniscience or agency
// for account-holding structures.
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {normalizeMotivation,compileMotivation} from "./motivation-template.mjs";
import {normalizeEra,assessMethod} from "./transaction-era.mjs";
import {normalizeCustody} from "./asset-custody.mjs";
import {normalizeDeferred} from "./deferred-payment.mjs";
import {normalizeEconomicAuthority} from "./economic-authority.mjs";
import {normalizeProcurement} from "./procurement.mjs";
const valid=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid settlement contract")};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const integer=x=>{if(typeof x==="bigint")return x;if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x)||Number.isSafeInteger(x)&&x>=0)return BigInt(x);throw Error("Invalid tender integer")};
const rating=x=>{if(!Number.isSafeInteger(x)||x<0||x>10000)throw Error("Invalid personal acceptance assessment");return x};
function normalizeSettlement(raw,accounts,{poolUnits=[],resolveAccount=()=>null}={}){
 plain(raw,["version","units","terminals","credentials","acceptance","era","custody","deferred","authority","merchants","procurement","arrangedExchange"]);
 if(raw.version!==1||!Array.isArray(raw.units)||!raw.units.length||raw.units.length>256||!Array.isArray(raw.terminals)||raw.terminals.length>1024||!Array.isArray(raw.credentials)||raw.credentials.length>100000||!Array.isArray(raw.acceptance)||raw.acceptance.length>100000)throw Error("Invalid settlement profile");
 const ids=new Set(),units=raw.units.map(x=>{
  plain(x,["unit","form","denomination","issuer"]);
  if(!valid(x.unit)||ids.has(x.unit)||!["physical","claim"].includes(x.form)||!valid(x.denomination)||!valid(x.issuer))throw Error("Invalid tender unit");
  ids.add(x.unit);return {...x};
 }).sort((a,b)=>cmp(a.unit,b.unit));
 const byUnit=new Map(units.map(x=>[x.unit,x])),byAccount=new Map(accounts.map(a=>[a.id,a]));
 if(poolUnits.some(u=>!byUnit.has(u)))throw Error("Asset pool requires declared tender unit");
 const authority=raw.authority===undefined?null:normalizeEconomicAuthority(raw.authority,accounts);
 if(accounts.some(a=>!byUnit.has(a.unit)||!["boundary","individual"].includes(a.owner.kind)&&!(authority&&a.owner.kind==="organization"&&byUnit.get(a.unit).form==="claim"&&authority.some(g=>g.organization===a.owner.id))))throw Error("Reference settlement requires declared personal assets or scoped organizational claims");
 const era=raw.era===undefined?null:normalizeEra(raw.era,units),byMethod=new Map((era?.methods??[]).map(m=>[m.id,m]));
 const methodBindings=(x,allowed)=>{if(!era){if(x!==undefined)throw Error("Method binding requires transaction era");return {}}if(!Array.isArray(x)||!x.length||new Set(x).size!==x.length||x.some(id=>{const m=byMethod.get(id);return m?.form!=="claim"||!allowed.some(u=>m.units.includes(u))}))throw Error("Invalid instrument method bindings");return {methods:[...x].sort()}};
 const terminalIds=new Set(),terminals=raw.terminals.map(x=>{
  plain(x,["id","region","units","requires","methods"]);
  if(!valid(x.id)||terminalIds.has(x.id)||!valid(x.region)||!Array.isArray(x.units)||!x.units.length||new Set(x.units).size!==x.units.length||x.units.some(u=>byUnit.get(u)?.form!=="claim")||!Array.isArray(x.requires)||!x.requires.length||x.requires.length>32)throw Error("Invalid payment terminal");
  terminalIds.add(x.id);const seen=new Set(),requires=x.requires.map(c=>{
   plain(c,["region","id","value"]);const k=JSON.stringify([c.region,c.id]);
   if(!valid(c.region)||!valid(c.id)||typeof c.value!=="boolean"||seen.has(k))throw Error("Invalid payment infrastructure requirement");
   seen.add(k);return {...c};
  }).sort((a,b)=>cmp(JSON.stringify([a.region,a.id]),JSON.stringify([b.region,b.id])));
  return {id:x.id,region:x.region,units:[...x.units].sort(),requires,...methodBindings(x.methods,x.units)};
 }).sort((a,b)=>cmp(a.id,b.id));
 const credentialIds=new Set(),credentials=raw.credentials.map(x=>{
  plain(x,["id","account","holder","methods"]);const a=byAccount.get(x.account)??resolveAccount(x.account),holder=integer(x.holder);
  if(!valid(x.id)||credentialIds.has(x.id)||!a||!(a.owner.kind==="individual"&&a.owner.id===String(holder)||a.owner.kind==="organization"&&a.signers.includes(holder))||byUnit.get(a.unit)?.form!=="claim")throw Error("Invalid physical payment credential");
  credentialIds.add(x.id);return {id:x.id,account:x.account,holder,...methodBindings(x.methods,[a.unit])};
 }).sort((a,b)=>cmp(a.id,b.id));
 const actors=new Set(),acceptance=raw.acceptance.map(x=>{
  plain(x,["actor","minimum","motivation","valuation","negotiationRequired"]);const actor=integer(x.actor);
  if(actor<0n||actors.has(actor))throw Error("Duplicate acceptance policy");actors.add(actor);
  if([x.minimum,x.motivation,x.valuation].filter(v=>v!==undefined).length!==1)throw Error("Acceptance requires exactly one threshold or motivation policy");
  if(x.negotiationRequired!==undefined&&(typeof x.negotiationRequired!=="boolean"||x.valuation===undefined))throw Error("Invalid negotiation acceptance policy");
  if(x.valuation!==undefined){if(!raw.custody)throw Error("Prospective valuation requires physical custody");return {actor,valuation:compileSubjectiveValuation(x.valuation).definition,...(x.negotiationRequired?{negotiationRequired:true}:{})}}
  return x.motivation===undefined?{actor,minimum:rating(x.minimum)}:{actor,motivation:normalizeMotivation(x.motivation)};
 }).sort((a,b)=>cmp(a.actor,b.actor));
 const custody=raw.custody===undefined?null:normalizeCustody(raw.custody,accounts,units,credentials);
 const merchants=raw.merchants===undefined?null:normalizeMerchants(raw.merchants,accounts,units,authority,custody);
 const procurement=raw.procurement===undefined?null:normalizeProcurement(raw.procurement,{merchants,accounts,units,authority,custody});
 if(raw.arrangedExchange!==undefined&&(raw.arrangedExchange!==true||!custody||era||!acceptance.every(p=>p.valuation)))throw Error("Arranged exchange requires prospective physical custody profile");
 if(procurement?.some(p=>p.credit)&&raw.deferred===undefined)throw Error("Trade credit requires obligation ledger");
 return {version:1,units,terminals,credentials,acceptance,...(raw.arrangedExchange?{arrangedExchange:true}:{}),...(authority?{authority}:{}),...(merchants?{merchants}:{}),...(procurement?{procurement}:{}),...(era?{era}:{}),...(custody?{custody}:{}),...(raw.deferred===undefined?{}:{deferred:normalizeDeferred(raw.deferred,{era,custody,terminals,credentials,units})})};
}
// Bind existing world stock, not a second inventory.
function normalizeQuoteCalibration(raw,perLot){
 plain(raw,["dataset","item","referenceUnit","year","month","observedCents","quantityPerLot","priceBasisPoints","centsPerUnit","source","rounding"]);
 const observedCents=integer(raw.observedCents),quantityPerLot=integer(raw.quantityPerLot),centsPerUnit=integer(raw.centsPerUnit),priceBasisPoints=raw.priceBasisPoints;
 if(![raw.dataset,raw.item,raw.referenceUnit,raw.source].every(valid)||!Number.isSafeInteger(raw.year)||raw.year<1||raw.year>9999||!Number.isSafeInteger(raw.month)||raw.month<1||raw.month>12||observedCents<=0n||quantityPerLot<=0n||centsPerUnit<=0n||!Number.isSafeInteger(priceBasisPoints)||priceBasisPoints<=0||priceBasisPoints>1000000||raw.rounding!=="ceil")throw Error("Invalid merchant quote calibration");
 const d=10000n*centsPerUnit,n=observedCents*quantityPerLot*BigInt(priceBasisPoints);
 if((n+d-1n)/d!==perLot)throw Error("Merchant quote calibration arithmetic mismatch");
 return {dataset:raw.dataset,item:raw.item,referenceUnit:raw.referenceUnit,year:raw.year,month:raw.month,observedCents,quantityPerLot,priceBasisPoints,centsPerUnit,source:raw.source,rounding:raw.rounding};
}
function normalizeMerchants(raw,accounts,units,authority,custody){
 if(!custody||!Array.isArray(raw)||!raw.length||raw.length>1024)throw Error("Invalid merchant profile or missing custody");
 const ids=new Set(),sources=new Set(),slots=new Set(),shared=new Map(),householdRoutes=new Map(),portableAssets=new Set(),byUnit=new Map(units.map(u=>[u.unit,u]));
 const result=raw.map(x=>{
  plain(x,["id","region","stock","unit","owner","prices","collection"]);plain(x.owner,["kind","id"]);
  const key=JSON.stringify([x.region,x.stock]);
  if(!valid(x.id)||ids.has(x.id)||sources.has(key)||!valid(x.region)||!valid(x.stock)||!valid(x.unit)||!["individual","organization"].includes(x.owner.kind)||!valid(x.owner.id)||!accounts.some(a=>a.owner.kind===x.owner.kind&&a.owner.id===x.owner.id)||x.owner.kind==="organization"&&!authority?.some(g=>g.organization===x.owner.id&&g.region===x.region&&g.permissions.includes("sale"))||!Array.isArray(x.prices)||!x.prices.length||x.prices.length>32||!Array.isArray(x.collection)||!x.collection.length||x.collection.length>100000)throw Error("Invalid merchant binding");
  ids.add(x.id);sources.add(key);const priced=new Set(),buyers=new Set();
  const prices=x.prices.map(p=>{plain(p,["unit","perLot","calibration"]);const perLot=integer(p.perLot);if(!byUnit.has(p.unit)||priced.has(p.unit)||perLot<=0n||x.owner.kind==="organization"&&byUnit.get(p.unit).form!=="claim")throw Error("Invalid merchant price");priced.add(p.unit);return {unit:p.unit,perLot,...(p.calibration===undefined?{}:{calibration:normalizeQuoteCalibration(p.calibration,perLot)})}}).sort((a,b)=>cmp(a.unit,b.unit));
  const collection=x.collection.map(c=>{
   plain(c,["buyer","stock","delivery"]);const buyer=integer(c.buyer),k=JSON.stringify([x.region,c.stock]);if(buyer<0n||buyers.has(buyer)||!valid(c.stock)||slots.has(k)||c.stock===x.stock)throw Error("Invalid merchant collection slot");buyers.add(buyer);slots.add(k);
   if(c.delivery===undefined)return {buyer,stock:c.stock};
   plain(c.delivery,["carryLimit","stops","sharedFinal","household","portableAsset"]);if(c.delivery.sharedFinal!==undefined&&typeof c.delivery.sharedFinal!=="boolean")throw Error("Invalid shared final delivery flag");const carryLimit=integer(c.delivery.carryLimit),regions=new Set([x.region]);
   if(carryLimit<=0n||!Array.isArray(c.delivery.stops)||!c.delivery.stops.length||c.delivery.stops.length>32)throw Error("Invalid delivery route");
   const portableAsset=c.delivery.portableAsset;
   if(portableAsset!==undefined){
    if(!valid(portableAsset)||portableAssets.has(portableAsset)||c.delivery.stops.length!==1)throw Error("Invalid portable purchase binding");
    portableAssets.add(portableAsset);
   }
   let household=null;
   if(c.delivery.household!==undefined){
    plain(c.delivery.household,["home","index"]);const {home}=c.delivery.household,index=integer(c.delivery.household.index);
    if(!valid(home)||index<0n||c.delivery.sharedFinal!==true)throw Error("Invalid shared household delivery binding");
    household={home,index};
   }
   const stops=c.delivery.stops.map((s,i)=>{
    plain(s,["region","stock","requires"]);const k=JSON.stringify([s.region,s.stock]);
    const final=c.delivery.sharedFinal===true&&i===c.delivery.stops.length-1,prior=shared.get(k);
    if(!valid(s.region)||regions.has(s.region)||!valid(s.stock)||slots.has(k)&&!(final&&prior?.unit===x.unit&&(household?prior.household?.home===household.home&&prior.household?.index===household.index:!prior.household&&prior.buyer===buyer))||!Array.isArray(s.requires)||s.requires.length>32)throw Error("Invalid delivery stop");
    if(final)shared.set(k,{buyer,unit:x.unit,household});
    regions.add(s.region);slots.add(k);const seen=new Set(),requires=s.requires.map(c=>{
     plain(c,["region","id","value"]);const key=JSON.stringify([c.region,c.id]);
     if(!valid(c.region)||!valid(c.id)||typeof c.value!=="boolean"||seen.has(key))throw Error("Invalid delivery condition");seen.add(key);return {...c};
    }).sort((a,b)=>cmp(JSON.stringify([a.region,a.id]),JSON.stringify([b.region,b.id])));
    return {region:s.region,stock:s.stock,requires};
   });
   if(household){
    const end=stops.at(-1),hk=JSON.stringify([household.home,String(household.index),x.unit]),destination=JSON.stringify([end.region,end.stock]),prior=householdRoutes.get(hk);
    // One final stock per household/unit; limit exact reserve evidence, not population.
    if(prior&&prior.destination!==destination||(prior?.upstream??0)+stops.length>47)throw Error("Conflicting or oversized shared household reserve");
    householdRoutes.set(hk,{destination,upstream:(prior?.upstream??0)+stops.length});
   }
   return {buyer,stock:c.stock,delivery:{carryLimit,stops,...(c.delivery.sharedFinal===true?{sharedFinal:true}:{}),...(household?{household}:{}),...(portableAsset===undefined?{}:{portableAsset})}};
  }).sort((a,b)=>cmp(a.buyer,b.buyer));
  return {id:x.id,region:x.region,stock:x.stock,unit:x.unit,owner:{...x.owner},prices,collection};
 }).sort((a,b)=>cmp(a.id,b.id));
 if([...slots].some(k=>sources.has(k)))throw Error("Collection stock overlaps merchant stock");
 return result;
}
// An assessment is explicitly attributed to the recipient, not derived
// from actual issuer status. It represents a trusted personal projection
// of the desirability of this particular offered leg, not money or belief.
function normalizeMeasurements(raw,motivation){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid personal force measurements");
 const metrics=new Map(motivation.forces.map(f=>[f.metric,f.unit]));
 return Object.fromEntries(Object.entries(raw).sort(([a],[b])=>cmp(a,b)).map(([metric,m])=>{
  if(!metrics.has(metric))throw Error("Unconfigured acceptance metric");
  if(m===null)return [metric,null];
  plain(m,["value","unit","evidence"]);
  if(typeof m.value!=="number"||!Number.isFinite(m.value)||m.unit!==metrics.get(metric)||m.evidence!==undefined&&!valid(m.evidence))throw Error("Invalid personal force measurement");
  return [metric,{value:m.value,unit:m.unit,...(m.evidence===undefined?{}:{evidence:m.evidence})}];
 }));
}
function planSettlement(profile,request,account,region,readCondition,subjectFor,tick,checkCustody,documentEvent,mode="exchange",organization=null){
 plain(request,["buyer","seller","legs","assessments","bundleAssessments","valuationAssessments","purpose"]);
 const buyer=integer(request.buyer),seller=integer(request.seller);
 if(buyer===seller||!valid(request.purpose)||!Array.isArray(request.legs)||request.legs.length<(mode==="exchange"?2:1)||request.legs.length>16||!Array.isArray(request.assessments)||request.assessments.length!==request.legs.length)throw Error("Invalid bilateral offer");
 const actors=[buyer,seller].sort(cmp),used=new Set(),directions=new Set(),legs=[],postings=[],checks=[],decisions=[],issues=[],assessments=[],bundleAssessments=[],methodEvidence=[],custodyEvidence=[];let deferredLeg=null;const deferredCauses=[];
 const bundled=new Map(),valuations=new Map(),valuationAssessments=[],valuationCauses=[],actorPolicies=actors.map(a=>profile.acceptance.find(p=>p.actor===a));
 const prospective=actorPolicies.some(p=>p?.valuation);
 if(prospective&&(mode!=="exchange"||!actorPolicies.every(p=>p?.valuation)||!profile.custody))throw Error("Prospective acceptance requires both reciprocal parties and custody");
 if(request.valuationAssessments!==undefined&&(!prospective||!Array.isArray(request.valuationAssessments)||request.valuationAssessments.length!==2))throw Error("Invalid prospective assessments");
 for(const q of request.valuationAssessments??[]){
  plain(q,["actor","snapshot","assent"]);const actor=integer(q.actor);
  if(!actors.includes(actor)||valuations.has(actor)||typeof q.assent!=="boolean")throw Error("Invalid independent prospective assessment");
  valuations.set(actor,q);
 }
 if(prospective&&valuations.size!==2)throw Error("Missing independent prospective assessments");
 const net=new Map(actors.map(a=>[a,{give:new Map(),receive:new Map()}]));
 const accumulate=(actor,side,unit,amount)=>{const m=net.get(actor)[side];m.set(unit,(m.get(unit)??0n)+amount)};
 if(request.bundleAssessments!==undefined&&!Array.isArray(request.bundleAssessments))throw Error("Invalid bundle assessments");
 for(const q of request.bundleAssessments??[]){
  plain(q,["actor","current","after","basis"]);const actor=integer(q.actor);
  if(!actors.includes(actor)||bundled.has(actor)||!valid(q.basis))throw Error("Invalid independent bundle assessment");
  bundled.set(actor,q);
 }
 for(let i=0;i<request.legs.length;i++){
  const x=request.legs[i];plain(x,["from","to","amount","terminal","credential","method"]);
  const a=account(x.from),b=account(x.to),amount=integer(x.amount),unit=profile.units.find(u=>u.unit===a.unit);
  const sourceOrg=mode==="procurement"?organization?.buyer??null:mode==="repayment"?organization:null,targetOrg=mode==="procurement"?organization?.seller??null:mode==="merchant"?organization:null;
  const ownerMatches=(owner,org)=>org===null?owner.kind==="individual":owner.kind==="organization"&&owner.id===org;
  if(!ownerMatches(a.owner,sourceOrg)||!ownerMatches(b.owner,targetOrg))throw Error("Invalid exact tender leg");
  const sender=sourceOrg===null?integer(a.owner.id):buyer,recipient=targetOrg===null?integer(b.owner.id):seller;
  if(amount<=0n||sender===recipient||!actors.includes(sender)||!actors.includes(recipient)||a.unit!==b.unit||!unit||used.has(a.id)||used.has(b.id))throw Error("Invalid exact tender leg");
  used.add(a.id);used.add(b.id);directions.add(sender);
  const deferred=profile.deferred?.rules.some(r=>r.method===x.method)??false;
  if((mode==="repayment"||mode==="merchant"||mode==="procurement")&&(sender!==buyer||recipient!==seller||deferred))throw Error("Repayment requires immediate debtor-to-creditor tender");
  if(!deferred&&a.balance<amount)issues.push({leg:i,reason:"insufficient-tender"});
  const leg={from:a.id,to:b.id,amount};
  if(profile.era){const evaluation=assessMethod(profile.era,{method:x.method,unit,sender,recipient,region,tick,allowDeferred:deferred});leg.method=x.method;methodEvidence.push({leg:i,...evaluation});for(const reason of evaluation.issues)issues.push({leg:i,reason})}else if(x.method!==undefined)throw Error("Tender method requires transaction era");
  if(unit.form==="physical"){
   if(x.terminal!==undefined||x.credential!==undefined)throw Error("Portable physical lot cannot use a claim rail");
  }else if(deferred){
   const credential=profile.credentials.find(c=>c.id===x.credential);
   if(deferredLeg||sender!==buyer||recipient!==seller||x.terminal!==undefined||!credential||credential.account!==a.id||credential.holder!==sender||!credential.methods.includes(x.method)||typeof documentEvent!=="function")throw Error("Invalid deferred document offer");
   leg.credential=credential.id;deferredLeg=leg;
   const prior=documentEvent(credential.id);if(prior!==null){issues.push({leg:i,reason:"document-already-issued"});deferredCauses.push(prior)}
  }else{
   const terminal=profile.terminals.find(t=>t.id===x.terminal),credential=profile.credentials.find(c=>c.id===x.credential);
   if(!terminal||!credential||!terminal.units.includes(a.unit)||credential.account!==a.id||credential.holder!==sender)throw Error("Invalid payment instrument binding");
   if(profile.era&&(!terminal.methods.includes(x.method)||!credential.methods.includes(x.method)))throw Error("Instrument does not support offered method");
   leg.terminal=terminal.id;leg.credential=credential.id;
   if(terminal.region!==region)issues.push({leg:i,reason:"terminal-not-present"});
   for(const requirement of terminal.requires){
    const state=readCondition(requirement.region,requirement.id);
    if(!state||typeof state.value!=="boolean")throw Error("Missing authoritative payment condition");
    checks.push({leg:i,region:requirement.region,id:requirement.id,required:requirement.value,value:state.value,lastEvent:state.lastEvent});
    if(state.value!==requirement.value)issues.push({leg:i,reason:"infrastructure-unavailable"});
   }
  }
  if(profile.custody){
   if(typeof checkCustody!=="function")throw Error("Physical custody projection required");
   const result=checkCustody({unit,from:a.id,to:b.id,sender,recipient,amount,credential:leg.credential});
   custodyEvidence.push({leg:i,...result});
   if(!result.available)issues.push({leg:i,reason:unit.form==="physical"?"physical-tender-not-held":"credential-not-held"});
  }
  if(prospective){if(deferred)throw Error("Prospective acceptance requires immediate exchange");accumulate(sender,"give",a.unit,amount);accumulate(recipient,"receive",a.unit,amount)}
  const assessment=request.assessments[i],policy=profile.acceptance.find(p=>p.actor===recipient);
  if(!policy)throw Error("Missing recipient-specific acceptance policy");
  if(policy.valuation){
   if(assessment!==null)throw Error("Prospective policy requires whole-offer valuation, not per-leg rating");assessments.push(null);
  }else if(policy.motivation){
   if(assessment!==null||!bundled.has(recipient))throw Error("Force policy requires whole-offer assessment, not per-leg rating");
   assessments.push(null);
  }else{
   plain(assessment,["actor","value","basis"]);
   const value=rating(assessment.value);
   if(integer(assessment.actor)!==recipient||!valid(assessment.basis)||bundled.has(recipient))throw Error("Missing recipient-specific acceptance assessment");
   assessments.push({actor:recipient,value,basis:assessment.basis});
   const accepted=value>=policy.minimum;decisions.push({leg:i,actor:recipient,value,minimum:policy.minimum,basis:assessment.basis,accepted});
  }
  legs.push(leg);if(!deferred)postings.push({account:a.id,delta:-amount,signer:sender},{account:b.id,delta:amount,signer:recipient});
 }
 if(mode==="exchange"&&directions.size!==2)throw Error("Exchange requires reciprocal tender");
 if(deferredLeg&&legs.some(l=>l!==deferredLeg&&profile.units.find(u=>u.unit===account(l.from).unit).form!=="physical"))throw Error("Reference deferred offer requires physical consideration");
 // A configured force policy assesses the complete exchange once, not each
 // incoming leg separately. Candidate measurements include any outgoing cost.
 for(const actor of actors){
  const policy=profile.acceptance.find(p=>p.actor===actor);
  if(!policy?.motivation)continue;
  const q=bundled.get(actor),subject=typeof subjectFor==="function"?subjectFor(actor):null;
  if(!q||!subject)throw Error("Missing individual force context");
  const current=normalizeMeasurements(q.current,policy.motivation),after=normalizeMeasurements(q.after,policy.motivation);
  const projection=compileMotivation(policy.motivation).evaluate({subject,current,after});
  if(!projection.comparison.complete||!projection.comparison.forces.length)throw Error("Unresolved personal acceptance force measurement");
  bundleAssessments.push({actor,current,after,basis:q.basis});
  decisions.push({scope:"bundle",actor,basis:q.basis,accepted:projection.eligible,projection});
 }
 if(bundled.size!==bundleAssessments.length)throw Error("Unexpected bundle assessment");
 if(prospective)for(const actor of actors){
  const q=valuations.get(actor),subject=subjectFor(actor),snapshot=q.snapshot,definition=profile.acceptance.find(p=>p.actor===actor).valuation;
  if(snapshot?.offer?.counterpart!==undefined&&snapshot.offer.counterpart!==actors.find(a=>a!==actor))throw Error("Prospective valuation counterpart mismatch");
  if(snapshot?.actor!==actor||snapshot.at!==tick||snapshot.subject?.template!==subject.template||snapshot.subject?.state!==subject.state||JSON.stringify([...(snapshot.subject?.tags??[])].sort())!==JSON.stringify([...(subject.tags??[])].sort()))throw Error("Prospective valuation actor, subject or time mismatch");
  for(const side of ["give","receive"]){
   const actual=net.get(actor)[side],rows=snapshot.offer?.[side];
   if(!Array.isArray(rows)||rows.length!==actual.size||new Set(rows.map(x=>x.unit)).size!==actual.size||rows.some(x=>actual.get(x.unit)!==x.quantity))throw Error("Prospective valuation terms mismatch");
  }
  const projection=compileSubjectiveValuation(definition).evaluate(snapshot);
  valuationCauses.push(...projection.evidence,...snapshot.uses.flatMap(u=>u.evidence??[]));
  valuationAssessments.push({actor,snapshot:projection.snapshot,assent:q.assent});
  decisions.push({scope:"prospective",actor,assent:q.assent,accepted:q.assent&&projection.eligible,projection});
 }
 const feasible=issues.length===0,accepted=decisions.every(x=>x.accepted);
 return {buyer,seller,actors,legs,decisions,checks,issues,feasible,accepted,outcome:!feasible?"infeasible":!accepted?"refused":deferredLeg?"issued":"settled",purpose:request.purpose,postings,assessments,bundleAssessments,valuationAssessments,valuationCauses:[...new Set(valuationCauses)].sort(cmp),methodEvidence,custodyEvidence,deferredLeg,deferredCauses};
}
export {normalizeSettlement,planSettlement};
