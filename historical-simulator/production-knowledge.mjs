// Reference public production advertisement and truthful outcome report
// policy. Only declared advertisements and narrowly scoped cycle results
// are communicated; no counterpart balances, plans or private appraisals
// are exposed. The supplier reports the first advertised cycle following
// a prior bilateral raw delivery. This is a synthetic communication policy,
// not a general model of honesty or production visibility.
import {replayEncounterContext} from "./encounter-context.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
function normalizeProductionAdvertisements(raw){
 if(!Array.isArray(raw)||raw.length>16)throw Error("Invalid production advertisement budget");
 const ids=new Set();
 function lots(xs){
  if(!Array.isArray(xs)||!xs.length||xs.length>8||new Set(xs.map(x=>x.unit)).size!==xs.length||xs.some(x=>!token(x.unit)||!nat(x.quantity)||x.quantity===0n))throw Error("Invalid advertised production lots");
  return xs.map(x=>({unit:x.unit,quantity:x.quantity})).sort((a,b)=>cmp(a.unit,b.unit));
 }
 return raw.map(a=>{
  if(!nat(a.actor)||!token(a.mechanism)||!token(a.region)||ids.has(a.actor+"@"+a.mechanism)||!nat(a.first)||!nat(a.every)||!nat(a.duration)||a.duration===0n||a.every<=a.duration)throw Error("Invalid production advertisement");
  ids.add(a.actor+"@"+a.mechanism);
  return {actor:a.actor,mechanism:a.mechanism,region:a.region,first:a.first,every:a.every,duration:a.duration,input:lots(a.input),output:lots(a.output)};
 }).sort((a,b)=>cmp(a.actor,b.actor)||cmp(a.mechanism,b.mechanism));
}
function nextAdvertisedCycle(ad,after){
 const start=after<ad.first?ad.first:ad.first+((after-ad.first)/ad.every+1n)*ad.every;
 return {start,due:start+ad.duration};
}
// Direct settlements are already actor-local observations. Production
// results are a separate speaker-side report input. Deduplicate deliveries
// enabling the same scheduled cycle; do not count silence as failure.
function projectProductionReports({ad,observer,at,encounter,outcomes,completionReports,maxAge=12n}){
 if(!nat(observer)||observer===ad.actor||!nat(at)||!nat(maxAge)||!Number.isSafeInteger(encounter)||encounter<1||!Array.isArray(outcomes)||outcomes.length>64||!Array.isArray(completionReports)||completionReports.length>64)throw Error("Invalid production report scope");
 const deliveries=new Map();
 for(const o of outcomes){
  if(o.counterpart!==ad.actor||o.region!==ad.region||o.outcome!=="settled"||!nat(o.sourceAt)||o.sourceAt>=at||at-o.sourceAt>maxAge||!Number.isSafeInteger(o.sourceEvent)||o.sourceEvent<1||o.sourceEvent>=encounter)continue;
  if(!ad.input.every(x=>o.give.some(y=>y.unit===x.unit&&y.quantity>=x.quantity)))continue;
  const {start,due}=nextAdvertisedCycle(ad,o.sourceAt);
  if(due>at)continue;
  const prior=deliveries.get(start);
  if(!prior||prior.sourceEvent>o.sourceEvent)deliveries.set(start,o);
 }
 const reports=new Map();
 for(const r of completionReports){
  if(r.actor!==ad.actor||r.mechanism!==ad.mechanism||!nat(r.start)||!nat(r.due)||r.due!==r.start+ad.duration||r.due>at||r.start<ad.first||(r.start-ad.first)%ad.every!==0n||!["completed","failed"].includes(r.outcome)||reports.has(r.start)||r.outcome==="completed"&&(!Number.isSafeInteger(r.event)||r.event<1||r.event>=encounter)||r.outcome==="failed"&&(r.event!==null||r.due>=at))throw Error("Invalid communicated production result");
  reports.set(r.start,r);
 }
 return [...deliveries].sort(([a],[b])=>cmp(a,b)).map(([start,delivery])=>{
  const r=reports.get(start),due=start+ad.duration;
  return {observer,actor:ad.actor,mechanism:ad.mechanism,event:delivery.sourceEvent,observedAt:at,sourceAt:due,outcome:r?.outcome??"unknown",causes:[...new Set([delivery.sourceEvent,encounter,...(r?.event?[r.event]:[])])].sort(cmp)};
 });
}
// In this reference policy, a successful inbound channel carries the
// public declaration and truthful reports about the speaker's own cycles.
// The supplier-side report source is explicit and receives only requested
// cycle IDs. No report is read when communication is unavailable.
function observeProductionAdvertisement({advertisements,perception,actor,counterpart,region,at,experience,reportCycles,maxAge=12n}){
 if(!nat(actor)||!nat(counterpart)||actor===counterpart||!nat(at)||!nat(maxAge)||perception?.actor!==actor||perception.other!==counterpart||perception.at!==at||!Number.isSafeInteger(perception.eventId)||perception.eventId<1||!same(perception.result,replayEncounterContext(perception.input)))throw Error("Invalid production advertisement perception");
 if(!perception.result.inbound.received)return [];
 const ads=normalizeProductionAdvertisements(advertisements).filter(a=>a.actor===counterpart&&a.region===region);
 if(!ads.length)return [];
 const outcomes=experience.negotiatedOutcomes(actor),encounter=perception.eventId;
 return ads.map(ad=>{
  const eligible=projectProductionReports({ad,observer:actor,at,encounter,outcomes,completionReports:[],maxAge});
  const cycles=eligible.map(r=>({start:r.sourceAt-ad.duration,due:r.sourceAt}));
  const reports=reportCycles({actor:counterpart,mechanism:ad.mechanism,region,at,encounter,cycles});
  const observations=projectProductionReports({ad,observer:actor,at,encounter,outcomes,completionReports:reports,maxAge});
  const evidence=[...new Set([encounter,...(perception.causes??[]),...observations.flatMap(r=>r.causes)])].sort(cmp);
  if(evidence.length>64)throw Error("Production advertisement evidence budget exceeded");
  return {capability:{observer:actor,actor:counterpart,mechanism:ad.mechanism,observedAt:at,event:encounter,delay:nextAdvertisedCycle(ad,at).due-at,input:ad.input,output:ad.output},observations,evidence,advertisement:ad};
 });
}
export {normalizeProductionAdvertisements,nextAdvertisedCycle,projectProductionReports,observeProductionAdvertisement};
