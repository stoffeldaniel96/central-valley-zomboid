import {storageContinuation,validateStorageContinuationRoute,validateRankedProvisioningContinuation} from "./provisioning-continuation.mjs";
import {verifySupplyAdvance} from "./supply-advance-valuation.mjs";
import {ArrangementState,verifyTransferAppraisals} from "./arrangement-state.mjs";
import {IntentionState} from "./intention-state.mjs";
import {scheduled,restIntent} from "./activity-choice.mjs";
import {normalizeEffort,ActivityEffort,restActivity,restTerms} from "./activity-effort.mjs";
import {inspectConditions,conditionDiscontinuities} from "./situated-affordances.mjs";
import {projectAcceptedSituatedReport} from "./situated-reports.mjs";
import {verifyProductionValuation,verifyRestValuation} from "./production-valuation.mjs";
import {normalizePhysicalProduction,PhysicalProduction,startActivity,finishActivity} from "./physical-production.mjs";
// H6I-B1: exact sparse quantity accounting, independent of geography and host.
// Opening balances are authored commitments against explicit boundary accounts.
// A quantity account is not physical title, possession, or an autonomous agent.
import {proveExchange,proveNegotiation} from "./encounter-exchange-evidence.mjs";
import {normalizeSettlement,planSettlement} from "./settlement.mjs";
import {AssetCustody} from "./asset-custody.mjs";
import {DeferredPayments} from "./deferred-payment.mjs";
import {ServiceContracts} from "./service-contracts.mjs";
import {RecurringObligations} from "./recurring-expenses.mjs";
import {proveEconomicAuthority} from "./economic-authority.mjs";
import {assessMethod} from "./transaction-era.mjs";
import {evaluatePurchaseIntent} from "./purchase-opportunities.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {destinationTravelMovement,verifyDestinationTravel} from "./destination-travel.mjs";
const journeys=["employment.commute.v1","household.provisioning-travel.v1",destinationTravelMovement];
const choiceEffort="activity.effort-choice.v1";
const arrangedTransfer="economy.arranged-transfer.v1";
const mechanism="economy.exchange.v1",tradeMechanism="economy.settlement.v1",custodyMechanism="economy.custody.v1",clearingMechanism="economy.clearing.v1",repaymentMechanism="economy.repayment.v1",agreementMechanism="economy.service-agreement.v1",earnMechanism="economy.service-earned.v1",terminationMechanism="economy.service-termination.v1",recurringAgreementMechanism="economy.recurring-agreement.v1",recurringDueMechanism="economy.recurring-due.v1",merchantMechanism="economy.merchant-checkout.v1",procurementMechanism="economy.procurement.v1",creditProcurementMechanism="economy.credit-procurement.v1",extensionMechanism="economy.obligation-extension.v1",deliveryMechanism="economy.merchant-delivery.v1",portableMechanism="economy.portable-purchase.v1",distributionMechanism="economy.claim-distribution.v1",debitMechanism="economy.claim-collection.v1",consumptionMechanism="economy.physical-consumption.v1",eligible=["susceptible","resistant","incubating"];
const kinds=["individual","household","organization","public","boundary"];
const validId=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=200;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid economic contract")};
function integer(v){
 if(typeof v==="bigint")return v;
 if(typeof v==="string"&&/^(0|-?[1-9]\d*)$/.test(v))return BigInt(v);
 if(typeof v==="number"&&Number.isSafeInteger(v))return BigInt(v);
 throw Error("Economic quantities must be exact integers");
}
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const unique=xs=>[...new Set(xs)];
const exactTerms=(a,b)=>{const encode=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);return encode(a)===encode(b)};
// Stable dyadic disaggregation: every interval splits a conserved integer
// total. A domain-separated hash chooses bounded imbalance, never query order.
// No floating point, mutable random stream, or per-person baseline objects.
const poolAlgorithm="he.asset-pool.dyadic.v1",householdAlgorithm="he.asset-pool.household.v1",sparseAlgorithm="he.asset-pool.sparse-fixed.v1",poolPrefix="pool:";
// Household coordinates use exactly the same quotient/remainder rank
// partition as the immutable baseline household layout. No roster expansion.
const rangeCount=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const min=(a,b)=>a<b?a:b;
const cut=(n,h,i)=>i*(n/h)+min(i,n%h);
const rank=(rs,id)=>{let offset=0n;for(const r of rs){if(id<r.start)return null;if(id<r.end)return offset+id-r.start;offset+=r.end-r.start}return null};
const bucket=(n,h,i)=>{const base=n/h,extra=n%h,limit=extra*(base+1n);return i<limit?i/(base+1n):extra+(i-limit)/base};
function normalizeLayout(raw,h){
 plain(raw,["home","households","adults","minors","adultWeight","minorWeight","correlation"]);
 const norm=rs=>{
  if(!Array.isArray(rs)||rs.length>100000)throw Error("Invalid household asset ranges");
  const out=rs.map(r=>{plain(r,["start","end"]);const start=integer(r.start),end=integer(r.end);if(start<0n||end<=start||end>18446744073709551616n)throw Error("Invalid household asset range");return {start,end}}).sort((a,b)=>cmp(a.start,b.start));
  for(let i=1;i<out.length;i++)if(out[i].start<out[i-1].end)throw Error("Overlapping household asset ranges");return out;
 };
 const adults=norm(raw.adults),minors=norm(raw.minors),all=[...adults,...minors].sort((a,b)=>cmp(a.start,b.start));
 for(let i=1;i<all.length;i++)if(all[i].start<all[i-1].end)throw Error("Overlapping household age ranges");
 const adultWeight=integer(raw.adultWeight),minorWeight=integer(raw.minorWeight);
 if(!validId(raw.home)||integer(raw.households)!==h||!validId(raw.correlation)||rangeCount(adults)<h||adultWeight<=0n||minorWeight<0n||adultWeight>1000000n||minorWeight>1000000n)throw Error("Invalid household asset layout");
 return {home:raw.home,households:h,adults,minors,adultWeight,minorWeight,correlation:raw.correlation};
}
function memberOf(rs,id){
 let lo=0,hi=rs.length;while(lo<hi){const mid=(lo+hi)>>>1;if(rs[mid].end<=id)lo=mid+1;else hi=mid}
 return lo<rs.length&&rs[lo].start<=id;
}
function poolCoordinate(p,actor){
 if(p.members)return memberOf(p.members,actor)?{index:actor}:null;
 if(!p.layout)return actor>=p.start&&actor<p.end?{index:actor}:null;
 const l=p.layout,ar=rank(l.adults,actor),mr=ar===null?rank(l.minors,actor):null;if(ar===null&&mr===null)return null;
 const na=rangeCount(l.adults),nm=rangeCount(l.minors),h=l.households,index=ar!==null?bucket(na,h,ar):bucket(nm,h,mr);
 const a0=cut(na,h,index),a1=cut(na,h,index+1n),m0=cut(nm,h,index),m1=cut(nm,h,index+1n);
 const weight=ar!==null?l.adultWeight:l.minorWeight,offset=ar!==null?(ar-a0)*weight:(a1-a0)*l.adultWeight+(mr-m0)*weight;
 return {index,age:ar!==null?"adult":"minor",offset,weight,totalWeight:(a1-a0)*l.adultWeight+(m1-m0)*l.minorWeight};
}
function normalizePools(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>1024)throw Error("Invalid economic asset pools");
 const ids=new Set();
 return raw.map(p=>{
  plain(p,["id","unit","start","end","total","seed","skew","source","algorithm","layout","members","fixedOpening"]);
  const start=integer(p.start),end=integer(p.end),total=integer(p.total),algorithm=p.members!==undefined?sparseAlgorithm:p.layout===undefined?poolAlgorithm:householdAlgorithm;
  if(typeof p.id!=="string"||!/^[A-Za-z0-9._-]{1,100}$/.test(p.id)||ids.has(p.id)||!validId(p.unit)||!validId(p.seed)||!validId(p.source)||start<0n||end<=start||end>18446744073709551616n||total<0n||!Number.isSafeInteger(p.skew)||p.skew<0||p.skew>5000||p.algorithm!==undefined&&p.algorithm!==algorithm||p.layout!==undefined&&start!==0n)throw Error("Invalid asset pool allocation");
  let sparse={};
  if(p.members!==undefined){
   if(p.layout!==undefined||p.skew!==0||!Array.isArray(p.members)||!p.members.length||p.members.length>100000)throw Error("Invalid sparse asset pool");
   const members=p.members.map(r=>{plain(r,["start","end"]);const start=integer(r.start),end=integer(r.end);if(start<0n||end<=start)throw Error("Invalid sparse asset range");return {start,end}}).sort((a,b)=>cmp(a.start,b.start));
   if(members[0].start!==start||members.at(-1).end!==end||members.some((r,i)=>i>0&&r.start<members[i-1].end))throw Error("Invalid sparse asset coverage");
   const fixedOpening=integer(p.fixedOpening);
   if(fixedOpening<=0n||fixedOpening*rangeCount(members)!==total)throw Error("Sparse asset pool total mismatch");
   sparse={members:mergeRanges(members),fixedOpening};
  }else if(p.fixedOpening!==undefined)throw Error("Fixed opening requires sparse membership");
  ids.add(p.id);return {id:p.id,unit:p.unit,start,end,total,seed:p.seed,skew:p.skew,source:p.source,algorithm,...sparse,...(p.layout===undefined?{}:{layout:normalizeLayout(p.layout,end)})};
 }).sort((a,b)=>cmp(a.id,b.id));
}
function hash64(parts){
 let h=14695981039346656037n;
 for(const ch of JSON.stringify(parts)){h^=BigInt(ch.codePointAt(0));h=BigInt.asUintN(64,h*1099511628211n)}
 return h;
}
function poolSplit(p,lo,hi,n){
 const mid=(lo+hi)/2n,base=n*(mid-lo)/(hi-lo),other=n-base;
 const signed=hash64(p.layout?[p.algorithm,p.seed,p.layout.home,p.layout.correlation,String(lo),String(hi)]:[p.algorithm,p.seed,p.id,p.unit,String(lo),String(hi)])%BigInt(2*p.skew+1)-BigInt(p.skew);
 return {mid,left:base+min(base,other)*signed/10000n};
}
function poolAllocation(p,start,end){
 if(start<p.start||end>p.end||end<start)throw Error("Invalid asset pool range");
 if(start===end)return 0n;
 if(p.members)return p.fixedOpening*overlapCount(p.members,[{start,end}]);
 function sum(lo,hi,n){
  if(end<=lo||start>=hi)return 0n;
  if(start<=lo&&hi<=end)return n;
  const {mid,left}=poolSplit(p,lo,hi,n);
  return sum(lo,mid,left)+sum(mid,hi,n-left);
 }
 return sum(p.start,p.end,p.total);
}
function virtualAccount(pools,id){
 if(typeof id!=="string")return null;
 const m=/^pool:([A-Za-z0-9._-]{1,100}):(0|[1-9]\d{0,19})$/.exec(id);if(!m)return null;
 const p=pools.get(m[1]),actor=BigInt(m[2]),coordinate=p?poolCoordinate(p,actor):null;if(!coordinate)return null;
 const total=p.members?p.fixedOpening:poolAllocation(p,coordinate.index,coordinate.index+1n),opening=p.layout?total*(coordinate.offset+coordinate.weight)/coordinate.totalWeight-total*coordinate.offset/coordinate.totalWeight:total;
 return {id,owner:{kind:"individual",id:String(actor)},unit:p.unit,opening,signers:[actor],balance:opening,lastEvent:null,allocation:{pool:p.id,algorithm:p.algorithm,source:p.source,...(p.layout?{baselineHousehold:{home:p.layout.home,index:coordinate.index},baselineAge:coordinate.age}:{})}};
}
// Intersect compressed identity ranges without expanding recipients.
function overlapCount(a,b){
 let n=0n,i=0,j=0;while(i<a.length&&j<b.length){const x=a[i],y=b[j],lo=x.start>y.start?x.start:y.start,hi=min(x.end,y.end);if(lo<hi)n+=hi-lo;if(x.end<=y.end)i++;else j++}return n;
}
function rankSlice(rs,start,end){
 let offset=0n;const out=[];for(const r of rs){const next=offset+r.end-r.start,lo=start>offset?start:offset,hi=min(end,next);if(lo<hi)out.push({start:r.start+lo-offset,end:r.start+hi-offset});if(next>=end)break;offset=next}return out;
}
function poolIdentityRanges(p,start=p.start,end=p.end){
 if(p.members)return start===end?[]:intersectRanges(p.members,[{start,end}]);
 if(!p.layout)return start===end?[]:[{start,end}];
 const l=p.layout,a=rangeCount(l.adults),m=rangeCount(l.minors),h=l.households;
 return [...rankSlice(l.adults,cut(a,h,start),cut(a,h,end)),...rankSlice(l.minors,cut(m,h,start),cut(m,h,end))].sort((a,b)=>cmp(a.start,b.start));
}
// Conservative integer per-coordinate bounds for every descendant of a
// dyadic node. A child allocation lies between its proportional integer
// share +/- the configured fraction of that share. The lower and upper
// integer average bounds therefore propagate at each remaining depth.
// With zero skew, floor/ceil of the current average are sufficient.
const ceilDiv=(a,b)=>(a+b-1n)/b;
function openingBounds(p,lo,hi,total,age){
 if(p.members)return {lower:p.fixedOpening,upper:p.fixedOpening};
 const length=hi-lo,skew=BigInt(p.skew);
 let lower=total/length,upper=ceilDiv(total,length);
 for(let n=length;n>1n;n=ceilDiv(n,2n)){
  lower=lower*(10000n-skew)/10000n;upper=ceilDiv(upper*(10000n+skew),10000n);
 }
 if(!p.layout)return {lower,upper};
 const l=p.layout,h=l.households,a=rangeCount(l.adults),m=rangeCount(l.minors);
 const weight=age==="adult"?l.adultWeight:l.minorWeight;
 if(!weight)return {lower:0n,upper:0n};
 // Each household's composition is a quotient/remainder partition; use
 // exact local extrema (the extra member ranks occupy an initial prefix).
 const minMembers=n=>n/h+(hi<=n%h?1n:0n);
 const maxMembers=n=>n/h+(lo<n%h?1n:0n);
 const minWeight=minMembers(a)*l.adultWeight+minMembers(m)*l.minorWeight,maxWeight=maxMembers(a)*l.adultWeight+maxMembers(m)*l.minorWeight;
 return {lower:lower*weight/maxWeight,upper:ceilDiv(upper*weight,minWeight)};
}
function intersectRanges(a,b){
 const out=[];let i=0,j=0;while(i<a.length&&j<b.length){const x=a[i],y=b[j],start=x.start>y.start?x.start:y.start,end=min(x.end,y.end);if(start<end)out.push({start,end});if(x.end<=y.end)i++;else j++}return out;
}
function mergeRanges(rs){
 const out=[];for(const r of rs.sort((a,b)=>cmp(a.start,b.start))){const prev=out.at(-1);if(prev&&r.start<=prev.end){if(r.end>prev.end)prev.end=r.end}else out.push({...r})}return out;
}
function normalizeDistributions(raw,pools,accounts,s){
 if(!s?.custody||!Array.isArray(raw)||!raw.length||raw.length>256)throw Error("Invalid claim distribution profile");
 const ids=new Set();
 return raw.map(x=>{
  plain(x,["id","pool","account","kind","mechanism","region","rate","terminal","credential","method","grant"]);
  const p=pools.get(x.pool),a=accounts.find(a=>a.id===x.account),t=s.terminals.find(t=>t.id===x.terminal),c=s.credentials.find(c=>c.id===x.credential),rate=integer(x.rate),m=s.era?.methods.find(m=>m.id===x.method);
  if(!validId(x.id)||ids.has(x.id)||!p||!a||!["individual","organization"].includes(a.owner.kind)||a.unit!==p.unit||s.units.find(u=>u.unit===p.unit)?.form!=="claim"||!["activity","resource-flow"].includes(x.kind)||!validId(x.mechanism)||x.mechanism.startsWith("economy.")||!validId(x.region)||rate<=0n||!t||t.region!==x.region||!t.units.includes(p.unit)||!c||c.account!==a.id||!a.signers.includes(c.holder))throw Error("Invalid claim distribution binding");
  if(s.era?(!m||m.form!=="claim"||m.workflow!=="immediate"||m.recipientAccess!=="open"||!m.units.includes(p.unit)||!t.methods.includes(m.id)||!c.methods.includes(m.id)):x.method!==undefined)throw Error("Invalid distribution rail method");
  if(a.owner.kind==="organization"?(!s.authority?.some(g=>g.id===x.grant&&g.organization===a.owner.id&&g.region===x.region&&g.permissions.includes("distribution"))):x.grant!==undefined)throw Error("Invalid distribution authority binding");
  ids.add(x.id);return {id:x.id,pool:p.id,account:a.id,kind:x.kind,mechanism:x.mechanism,region:x.region,rate,terminal:t.id,credential:c.id,...(m?{method:m.id}:{}),...(x.grant===undefined?{}:{grant:x.grant})};
 }).sort((a,b)=>cmp(a.id,b.id));
}
// Standing mandates are explicit trusted scenario/adapter facts, not
// inferred from account ownership, attendance, or affordability.
function normalizeCollections(raw,pools,accounts,s){
 if(!s?.custody||!Array.isArray(raw)||!raw.length||raw.length>256)throw Error("Invalid claim collection profile");
 const ids=new Set(),groups=new Set();
 return raw.map(x=>{
  plain(x,["id","pool","account","mechanism","region","rate","terminal","credential","method","grant","mandateGroup","mandateStock","mandateUnit","mandateSource","maxNodes"]);
  const p=pools.get(x.pool),a=accounts.find(a=>a.id===x.account),t=s.terminals.find(t=>t.id===x.terminal),c=s.credentials.find(c=>c.id===x.credential),rate=integer(x.rate),m=s.era?.methods.find(m=>m.id===x.method),maxNodes=x.maxNodes??10000;
  if(!validId(x.id)||ids.has(x.id)||!p||!a||!["individual","organization"].includes(a.owner.kind)||a.unit!==p.unit||s.units.find(u=>u.unit===p.unit)?.form!=="claim"||!validId(x.mechanism)||x.mechanism.startsWith("economy.")||!validId(x.region)||rate<=0n||!t||t.region!==x.region||!t.units.includes(p.unit)||!c||c.account!==a.id||!a.signers.includes(c.holder)||![x.mandateGroup,x.mandateStock,x.mandateUnit,x.mandateSource].every(validId)||groups.has(x.mandateGroup)||!Number.isSafeInteger(maxNodes)||maxNodes<1||maxNodes>1000000)throw Error("Invalid claim collection binding");
  if(s.era?(!m||m.form!=="claim"||m.workflow!=="immediate"||m.senderAccess!=="open"||!m.units.includes(p.unit)||!t.methods.includes(m.id)||!c.methods.includes(m.id)):x.method!==undefined)throw Error("Invalid collection rail method");
  if(a.owner.kind==="organization"?(!s.authority?.some(g=>g.id===x.grant&&g.organization===a.owner.id&&g.region===x.region&&g.permissions.includes("collection"))):x.grant!==undefined)throw Error("Invalid collection authority binding");
  ids.add(x.id);groups.add(x.mandateGroup);return {id:x.id,pool:p.id,account:a.id,mechanism:x.mechanism,region:x.region,rate,terminal:t.id,credential:c.id,mandateGroup:x.mandateGroup,mandateStock:x.mandateStock,mandateUnit:x.mandateUnit,mandateSource:x.mandateSource,maxNodes,...(m?{method:m.id}:{}),...(x.grant===undefined?{}:{grant:x.grant})};
 }).sort((a,b)=>cmp(a.id,b.id));
}
function normalizeEconomy(raw){
 plain(raw,["version","source","accounts","settlement","pools","distributions","collections","consumables","production","effort"]);
 if(raw.version!==1||!validId(raw.source)||!Array.isArray(raw.accounts)||!raw.accounts.length||raw.accounts.length>100000)throw Error("Invalid economy baseline");
 const ids=new Set(),totals=new Map();
 const accounts=raw.accounts.map(x=>{
  plain(x,["id","owner","unit","opening","signers"]);plain(x.owner,["kind","id"]);
  if(!validId(x.id)||x.id.startsWith(poolPrefix)||ids.has(x.id)||!kinds.includes(x.owner.kind)||!validId(x.owner.id)||!validId(x.unit)||!Array.isArray(x.signers)||x.signers.length>64)throw Error("Invalid economic account");
  ids.add(x.id);
  const opening=integer(x.opening),signers=x.signers.map(integer).sort(cmp),boundary=x.owner.kind==="boundary";
  if(signers.some(n=>n<0n)||unique(signers).length!==signers.length||boundary&&(signers.length||opening>0n)||!boundary&&(opening<0n||!signers.length))throw Error("Invalid opening balance or signers");
  if(x.owner.kind==="individual"&&(!/^(0|[1-9]\d*)$/.test(x.owner.id)||signers.length!==1||String(signers[0])!==x.owner.id))throw Error("Personal account must be authorized by its owner");
  totals.set(x.unit,(totals.get(x.unit)??0n)+opening);
  return {id:x.id,owner:{kind:x.owner.kind,id:x.owner.id},unit:x.unit,opening,signers};
 }).sort((a,b)=>cmp(a.id,b.id));
 const pools=raw.pools===undefined?[]:normalizePools(raw.pools),poolMap=new Map(pools.map(p=>[p.id,p]));
 const correlations=new Map();
 for(const p of pools){
  totals.set(p.unit,(totals.get(p.unit)??0n)+p.total);
  if(p.layout){
   const k=JSON.stringify([p.layout.home,p.layout.correlation]),signature=JSON.stringify([p.seed,p.skew,p.layout.households,p.layout.adults,p.layout.minors],(_,v)=>typeof v==="bigint"?String(v)+"n":v);
   if(correlations.has(k)&&correlations.get(k)!==signature)throw Error("Inconsistent correlated household asset layout");correlations.set(k,signature);
  }
 }
 if([...totals.values()].some(n=>n!==0n))throw Error("Opening balances require explicit balanced boundary accounts per unit");
 const settlement=raw.settlement===undefined?null:normalizeSettlement(raw.settlement,accounts,{poolUnits:pools.map(p=>p.unit),resolveAccount:id=>virtualAccount(poolMap,id)});
 const consumables=raw.consumables===undefined?[]:raw.consumables;
 if(!Array.isArray(consumables)||consumables.length>256||consumables.length&& !settlement?.custody)throw Error("Invalid physical consumption configuration");
 const consumedUnits=new Set(),consumption=consumables.map(x=>{
  plain(x,["unit","boundary"]);const a=accounts.find(a=>a.id===x.boundary);
  if(consumedUnits.has(x.unit)||settlement?.units.find(u=>u.unit===x.unit)?.form!=="physical"||a?.owner.kind!=="boundary"||a.unit!==x.unit)throw Error("Invalid physical consumption boundary");
  consumedUnits.add(x.unit);return {unit:x.unit,boundary:x.boundary};
 }).sort((a,b)=>cmp(a.unit,b.unit));
 const production=raw.production===undefined?null:normalizePhysicalProduction(raw.production,accounts,settlement);
 const effort=raw.effort===undefined?null:normalizeEffort(raw.effort,production??[]);
 if(!effort&&production?.some(r=>r.effort!==undefined))throw Error("Missing effort profiles");
 return {version:1,source:raw.source,accounts,...(effort?{effort}:{}),...(production?{production}:{}),...(consumption.length?{consumables:consumption}:{}),...(pools.length?{pools}:{}),...(settlement?{settlement}:{}),...(raw.distributions===undefined?{}:{distributions:normalizeDistributions(raw.distributions,poolMap,accounts,settlement)}),...(raw.collections===undefined?{}:{collections:normalizeCollections(raw.collections,poolMap,accounts,settlement)})};
}
class EconomicLedger{
 #arrangements=null;#arrangedTransfers=new Map();#portableBindings=new Map();#portableQuantities=new Map();
 #world;#config;#accounts=new Map();#personalAccounts=new Map();#householdReserves=new Map();#pools=new Map();#credits=new Map();#distributed=new Set();#collected=new Set();#cursor=0;#transactions=0;#attempts=0;#refused=0;#infeasible=0;#custody=null;#deferred=null;#services=null;#recurring=null;#tradeCredit=new Map();#production=null;#effort=null;
 constructor(world,raw){this.#world=world;this.#config=normalizeEconomy(raw);if(this.#config.settlement?.arrangedExchange)this.#arrangements=new ArrangementState(world,{intentions:new IntentionState(world,{maxActivePerActor:128}),maxActivePerActor:128});
 for(const p of this.#config.pools??[])this.#pools.set(p.id,p);
 for(const m of this.#config.settlement?.merchants??[])for(const c of m.collection){if(c.delivery?.portableAsset)this.#portableBindings.set(c.delivery.portableAsset,{merchant:m.id,buyer:c.buyer});}
 for(const m of this.#config.settlement?.merchants??[])for(const c of m.collection)if(c.delivery?.household){
  const h=c.delivery.household,k=JSON.stringify([h.home,String(h.index),m.unit]),r=this.#householdReserves.get(k)??[];
  r.push({merchant:m.id,buyer:c.buyer,upstream:[{region:m.region,stock:c.stock},...c.delivery.stops.slice(0,-1)]});this.#householdReserves.set(k,r);
 }
 if(this.#pools.size){
  // Validate human identity coverage using compressed ranges once, not one
  // lookup per citizen. Baseline membership is by identity, not current site.
  const human=[...world.ranges(undefined,undefined,"human")].sort((a,b)=>cmp(a.start,b.start));
  for(const p of this.#pools.values()){
   const ranges=p.members??(p.layout?[...p.layout.adults,...p.layout.minors]:[{start:p.start,end:p.end}]);
   for(const range of ranges){let next=range.start;for(const r of human){if(r.end<=next)continue;if(r.start>next)break;next=r.end;if(next>=range.end)break}
    if(next<range.end||range.end>world.total)throw Error("Asset pool must cover existing human identities");
   }
  }
 }
 for(const x of this.#config.accounts){this.#accounts.set(x.id,{...x,balance:x.opening,lastEvent:null});if(x.owner.kind==="individual"){const ids=this.#personalAccounts.get(x.owner.id)??[];ids.push(x.id);this.#personalAccounts.set(x.owner.id,ids)}}if(this.#config.settlement?.custody)this.#custody=new AssetCustody(this.#config.settlement,{purchase:id=>{const b=this.#portableBindings.get(id);return b?{owner:b.buyer,quantity:this.#portableQuantities.get(id)??0n}:null}});if(this.#config.production)this.#production=new PhysicalProduction(this.#config.production);if(this.#config.effort){for(const p of this.#config.effort)if(world.locate(p.actor).template!=="human")throw Error("Invalid effort individual");this.#effort=new ActivityEffort(this.#config.effort)}if(this.#config.settlement?.deferred)this.#deferred=new DeferredPayments(this.#config.settlement);if(this.#config.settlement?.deferred?.services)this.#services=new ServiceContracts(this.#config.settlement.deferred.services);if(this.#config.settlement?.deferred?.recurring)this.#recurring=new RecurringObligations(this.#config.settlement.units)}
 get configuration(){return structuredClone(this.#config)}
 boundTo(world){return this.#world===world}
 // Validate authoritative history without scanning aggregate account totals.
 verifyHistory(){this.#sync();return this.#cursor}
 #plan(raw,actors){
  if(!Array.isArray(raw)||raw.length<2||raw.length>64||!Array.isArray(actors)||!actors.length||actors.length>32||unique(actors).length!==actors.length||actors.some(a=>typeof a!=="bigint"||a<0n))throw Error("Invalid economic participants or postings");
  const ids=new Set(),totals=new Map(),used=new Set(),postings=[];
  for(const x of raw){
   plain(x,["account","delta","signer"]);
   const a=this.#resolve(x.account),delta=integer(x.delta),signer=integer(x.signer);
   if(!a||a.owner.kind==="boundary"||ids.has(a.id)||!delta||!actors.includes(signer)||!a.signers.includes(signer))throw Error("Invalid account posting or authorization");
   ids.add(a.id);used.add(signer);
   if(a.balance+delta<0n)throw Error("Insufficient account balance");
   totals.set(a.unit,(totals.get(a.unit)??0n)+delta);
   postings.push({account:a.id,delta,signer,unit:a.unit,before:a.balance,after:a.balance+delta});
  }
  if(used.size!==actors.length||[...totals.values()].some(n=>n!==0n))throw Error("Economic postings must balance per unit with exact participating signers");
  postings.sort((a,b)=>cmp(a.account,b.account));
  return {postings,causes:unique(postings.map(p=>this.#lookup(p.account).lastEvent).filter(n=>n!==null)).sort((a,b)=>a-b)};
 }
 #participants(e,actors){
  const roles=e.kind==="activity"?[{template:e.template,state:e.state,ranges:e.ranges}]:e.kind==="interaction"&&e.observation?e.participants:[];
  if(e.assessment||roles.length!==actors.length||roles.some((r,i)=>r.template!=="human"||!eligible.includes(r.state)||r.ranges?.length!==1||r.ranges[0].start!==actors[i]||r.ranges[0].end!==actors[i]+1n))throw Error("Economic journal participant mismatch");
 }
 #apply(e){
  const p=e.evidence;
  if(p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors)||!Array.isArray(p.postings)||!validId(p.purpose))throw Error("Invalid economic journal evidence");
  const actors=p.actors;this.#participants(e,actors);
  const plan=this.#plan(p.postings.map(({account,delta,signer})=>({account,delta,signer})),actors);
  if(plan.postings.some((x,i)=>Object.keys(x).some(k=>x[k]!==p.postings[i]?.[k]))||plan.causes.some(id=>!e.causes.includes(id)))throw Error("Economic journal replay mismatch");
  for(const x of plan.postings)this.#writePosting(x,e.id)
  this.#transactions++;
 }
 #applyTrade(e){
  const p=e.evidence,s=this.#config.settlement;
  if(!s||p?.version!==1||p.source!==this.#config.source||!p.offer||!Array.isArray(p.actors)||!Array.isArray(p.checks)||!Array.isArray(p.postings)||e.kind!=="interaction"||!e.observation)throw Error("Invalid settlement journal");
  this.#participants(e,p.actors);
  let index=0;
  const plan=planSettlement(s,p.offer,id=>this.#lookup(id),e.region,(region,id)=>{
   const c=p.checks?.[index++];
   if(!c||c.region!==region||c.id!==id)throw Error("Invalid settlement condition evidence");
   const actual=this.#world.conditionBefore(region,id,e.id);
   if(!actual||c.value!==actual.value||c.lastEvent!==actual.lastEvent||actual.lastEvent!==null&&!e.causes.includes(actual.lastEvent))throw Error("Invalid settlement infrastructure provenance");
   return actual;
  },actor=>{const role=e.participants.find(r=>r.ranges[0].start===actor);return this.#subject(role.template,role.state)},e.at,this.#custody?x=>this.#custody.check(x,id=>this.#lookup(id)):undefined,this.#deferred?id=>this.#deferred.documentEvent(id):undefined);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(index!==p.checks.length||!equal(plan.actors,p.actors)||!equal(plan.decisions,p.decisions)||!equal(plan.checks,p.checks)||!equal(plan.issues,p.issues)||plan.outcome!==p.outcome||!equal(plan.methodEvidence,p.methodEvidence??[])||!equal(plan.custodyEvidence,p.custodyEvidence??[]))throw Error("Settlement replay mismatch");
  const negotiation=this.#negotiation(p.negotiation,p.offer,e.region,e.at,e.id);
  const causes=[...this.#tradeCauses(plan),...(negotiation?.causes??[])];if(causes.some(id=>!e.causes.includes(id)))throw Error("Missing settlement causal predecessor");
  if(plan.outcome==="settled"||plan.outcome==="issued"){
   const obligation=plan.outcome==="issued"?this.#deferred.issue(plan.deferredLeg,{id:e.id,at:e.at,account:id=>this.#lookup(id)}):null;
   if(!equal(obligation,p.obligation??null))throw Error("Deferred issue replay mismatch");
   const expected=this.#plan(plan.postings,plan.actors);
   if(!equal(expected.postings,p.postings))throw Error("Invalid settled postings");
   const custodyChanges=this.#custody?.trade(plan.legs,id=>this.#lookup(id));
   if(obligation)custodyChanges.push(this.#custody.documentHandoff(obligation.document,obligation.debtor,obligation.creditor,id=>this.#lookup(id)));
   for(const x of expected.postings)this.#writePosting(x,e.id)
   if(custodyChanges)this.#custody.applyTrade(custodyChanges,e.id);
   if(obligation)this.#deferred.applyIssue(obligation);else this.#transactions++;
  }else if(p.postings.length||p.obligation)throw Error("Unsettled trade cannot have postings");
  this.#attempts++;if(plan.outcome==="refused")this.#refused++;if(plan.outcome==="infeasible")this.#infeasible++;
 }
 #negotiation(link,offer,region,at,before){
  const required=this.#config.settlement.acceptance.some(p=>p.negotiationRequired&&(p.actor===offer.buyer||p.actor===offer.seller));
  if(link===undefined){if(required)throw Error("Negotiation proof required");return null}
  return proveNegotiation(this.#world,{link,offer,region,at,before});
 }
 #subject(template,state){const definition=this.#world.templates().find(t=>t.id===template);return {template,state,tags:definition?.tags??[]}}
 #tradeCauses(plan){return unique([...plan.deferredCauses,...(plan.valuationCauses??[]),...plan.checks.map(x=>x.lastEvent),...plan.custodyEvidence.flatMap(x=>x.assets.map(a=>a.lastEvent)),...plan.postings.map(p=>this.#lookup(p.account).lastEvent)].filter(Number.isSafeInteger)).sort((a,b)=>a-b)}
 #creditInfo(pool,actor){
  let amount=0n,lastEvent=null;for(const b of this.#credits.get(pool)??[])if(b.ranges.some(r=>r.start<=actor&&actor<r.end)){amount+=b.rate;lastEvent=b.event}return {amount,lastEvent};
 }
 #creditTotal(p,start=p.start,end=p.end,sign=0){
  const ranges=poolIdentityRanges(p,start,end);let total=0n;
  for(const b of this.#credits.get(p.id)??[])if(!sign||sign>0&&b.rate>0n||sign<0&&b.rate<0n)total+=b.rate*overlapCount(ranges,b.ranges);
  return total;
 }
 #resolve(id){
  const a=this.#accounts.get(id)??virtualAccount(this.#pools,id);if(!a?.allocation)return a;
  const credit=this.#creditInfo(a.allocation.pool,BigInt(a.owner.id));return {...a,balance:a.balance+credit.amount,lastEvent:Math.max(a.lastEvent??0,credit.lastEvent??0)||null};
 }
 #lookup(id){const a=this.#resolve(id);if(!a)throw Error("Unknown economic account");return a}
 // Store only exact deviations from the immutable opening plus compressed credits.
 #writePosting(x,event){const a=this.#lookup(x.account);a.balance=x.after-(a.allocation?this.#creditInfo(a.allocation.pool,BigInt(a.owner.id)).amount:0n);a.lastEvent=event;this.#accounts.set(a.id,a)}
 poolRange(id,start,end){
  this.#sync();const p=this.#pools.get(id);if(!p)throw Error("Unknown asset pool");
  start=integer(start??p.start);end=integer(end??p.end);
  const opening=poolAllocation(p,start,end);let delta=this.#creditTotal(p,start,end),materialized=0;
  for(const a of this.#accounts.values())if(a.allocation?.pool===id){const n=poolCoordinate(p,BigInt(a.owner.id))?.index;if(n!==undefined&&n>=start&&n<end){delta+=a.balance-a.opening;materialized++}}
  return {pool:id,unit:p.unit,start,end,opening,balance:opening+delta,materialized,algorithm:p.algorithm,source:p.source,...(p.layout?{axis:"baseline-household",home:p.layout.home}:{})};
 }
 // Financial qualification only: no assumption of assent, spendable
 // custody, payment rail access, current location, or permission to debit.
 affordability(request){this.#sync();return this.#affordability(request)}
 #affordability(request){
  plain(request,["pool","minimum","ranges","maxNodes"]);
  const p=this.#pools.get(request.pool),minimum=integer(request.minimum),maxNodes=request.maxNodes??10000;
  if(!p||minimum<0n||!Number.isSafeInteger(maxNodes)||maxNodes<1||maxNodes>1000000)throw Error("Invalid affordability query");
  const coverage=poolIdentityRanges(p),raw=request.ranges??coverage;
  if(!Array.isArray(raw)||raw.length>100000)throw Error("Invalid affordability ranges");
  const candidates=raw.map(r=>{plain(r,["start","end"]);const start=integer(r.start),end=integer(r.end);if(start<0n||end<=start)throw Error("Invalid affordability range");return {start,end}}).sort((a,b)=>cmp(a.start,b.start));
  if(candidates.some((r,i)=>i>0&&r.start<candidates[i-1].end)||overlapCount(candidates,coverage)!==rangeCount(candidates))throw Error("Affordability ranges overlap or leave asset pool");
  // Sweep additive credits and exact account deviations into disjoint
  // identity intervals with constant balance adjustment. No per-recipient
  // expansion. Restrict breakpoints to candidate ranges.
  const changes=new Map(),add=(id,delta)=>changes.set(id,(changes.get(id)??0n)+delta);
  for(const b of this.#credits.get(p.id)??[])for(const r of intersectRanges(candidates,b.ranges)){add(r.start,b.rate);add(r.end,-b.rate)}
  for(const a of this.#accounts.values())if(a.allocation?.pool===p.id&&a.balance!==a.opening){
   const id=BigInt(a.owner.id),r={start:id,end:id+1n};
   // One binary search, rather than one scan per materialized account.
   let lo=0,hi=candidates.length;while(lo<hi){const mid=(lo+hi)>>>1;if(candidates[mid].end<=id)lo=mid+1;else hi=mid}
   if(candidates[lo]?.start<=id){const delta=a.balance-a.opening;add(r.start,delta);add(r.end,-delta)}
  }
  const points=[...changes].filter(([,delta])=>delta!==0n).sort(([a],[b])=>cmp(a,b));
  const result={affordable:[],unaffordable:[],unresolved:[]};let visited=0,exact=0;
  const append=(kind,rs)=>{for(const r of rs)result[kind].push(r)};
  function walk(lo,hi,n,rs,delta,age){
   if(!rs.length)return;
   if(visited>=maxNodes){append("unresolved",rs);return}visited++;
   const bound=openingBounds(p,lo,hi,n,age);
   if(bound.lower+delta>=minimum){append("affordable",rs);return}
   if(bound.upper+delta<minimum){append("unaffordable",rs);return}
   if(hi-lo===1n){
    // Household member rounding can straddle a threshold even when the
    // exact household allocation is known. Resolve only within budget.
    for(const r of rs){
     let id=r.start;for(;id<r.end&&visited<maxNodes;id++){visited++;exact++;const coord=poolCoordinate(p,id),opening=p.layout?n*(coord.offset+coord.weight)/coord.totalWeight-n*coord.offset/coord.totalWeight:n;append(opening+delta>=minimum?"affordable":"unaffordable",[{start:id,end:id+1n}])}
     if(id<r.end)append("unresolved",[{start:id,end:r.end}]);
    }return;
   }
   const {mid,left}=poolSplit(p,lo,hi,n);
   let leftCoverage;
   if(!p.layout)leftCoverage=[{start:lo,end:mid}];
   else {const group=age==="adult"?p.layout.adults:p.layout.minors,count=rangeCount(group);leftCoverage=rankSlice(group,cut(count,p.layout.households,lo),cut(count,p.layout.households,mid))}
   const leftRanges=intersectRanges(rs,leftCoverage);
   let rightCoverage;
   if(!p.layout)rightCoverage=[{start:mid,end:hi}];
   else {const group=age==="adult"?p.layout.adults:p.layout.minors,count=rangeCount(group);rightCoverage=rankSlice(group,cut(count,p.layout.households,mid),cut(count,p.layout.households,hi))}
   walk(lo,mid,left,leftRanges,delta,age);walk(mid,hi,n-left,intersectRanges(rs,rightCoverage),delta,age);
  }
  const segment=(start,end,delta)=>{
   if(start>=end)return;const rs=[{start,end}];
   if(!p.layout)walk(p.start,p.end,p.total,rs,delta);
   else for(const [age,group] of [["adult",p.layout.adults],["minor",p.layout.minors]])walk(p.start,p.end,p.total,intersectRanges(rs,group),delta,age);
  };
  let cursor=0,delta=0n;
  for(const r of candidates){
   let start=r.start;
   while(cursor<points.length&&points[cursor][0]<=start)delta+=points[cursor++][1];
   while(cursor<points.length&&points[cursor][0]<r.end){const [at,change]=points[cursor++];segment(start,at,delta);start=at;delta+=change}
   segment(start,r.end,delta);
  }
  for(const k of Object.keys(result))result[k]=mergeRanges(result[k]);
  const counts=Object.fromEntries(Object.entries(result).map(([k,v])=>[k,rangeCount(v)])),count=rangeCount(candidates);
  if(counts.affordable+counts.unaffordable+counts.unresolved!==count)throw Error("Affordability partition mismatch");
  return {pool:p.id,unit:p.unit,minimum,count,counts,...result,complete:counts.unresolved===0n,visited,exact,maxNodes,revision:this.#world.revision};
 }
 citizenAssets(id){
  this.#sync();const n=integer(id),person=this.#world.locate(n);
  if(person.template!=="human")throw Error("Citizen assets require human identity");
  const accounts=(this.#personalAccounts.get(String(n))??[]).map(id=>this.#lookup(id));
  for(const p of this.#pools.values())if(poolCoordinate(p,n))accounts.push(this.#lookup(poolPrefix+p.id+":"+n));
  accounts.sort((a,b)=>cmp(a.id,b.id));const totals=new Map();
  for(const a of accounts)totals.set(a.unit,(totals.get(a.unit)??0n)+a.balance);
  return structuredClone({citizen:n,accounts,units:[...totals].sort(([a],[b])=>cmp(a,b)).map(([unit,amount])=>({unit,amount}))});
 }
 #applyCustody(e){
  const p=e.evidence;if(!this.#custody||p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors))throw Error("Invalid custody journal");
  this.#participants(e,p.actors);
  const plan=this.#custody.plan(p.request,e.region,id=>this.#lookup(id));
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(plan,p.plan)||!equal(plan.actors,p.actors)||plan.prior!==null&&!e.causes.includes(plan.prior))throw Error("Custody replay mismatch");
  this.#custody.apply(plan,e.id);
 }
 #applyClearing(e){
  const p=e.evidence;if(!this.#deferred||p?.version!==1||p.source!==this.#config.source||e.kind!=="activity"||!Array.isArray(p.actors))throw Error("Invalid clearing journal");
  this.#participants(e,p.actors);
  const plan=this.#deferred.plan(p.request,{region:e.region,at:e.at,account:id=>this.#lookup(id),readCondition:(r,id)=>this.#world.conditionBefore(r,id,e.id),custody:a=>this.#custody.state(a,id=>this.#lookup(id))});
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p.actors,[plan.request.actor])||!equal(plan,p.plan)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Clearing replay mismatch");
  const o=this.#deferred.state(plan.request.id),postings=plan.outcome==="cleared"?this.#plan(plan.postings,[o.debtor,o.creditor].sort(cmp)).postings:[];
  if(!equal(postings,p.postings))throw Error("Clearing posting mismatch");
  for(const x of postings)this.#writePosting(x,e.id)
  this.#deferred.applyPresentation(plan,e.id);if(plan.outcome==="cleared")this.#transactions++;
 }
 #authority(grant,organization,actor,region,permission,before,readCondition){return proveEconomicAuthority(this.#config.settlement.authority,{grant,organization,actor,region,permission,member:(id,n)=>this.#world.groupMembershipBefore(id,n,before),condition:readCondition})}
 #repaymentPlan(request,region,tick,readCondition,subjectFor,before){
  plain(request,["id","reduction","offer","debtorAssent","grant"]);
  if(!this.#deferred||request.debtorAssent!==true)throw Error("Repayment requires explicit debtor assent and obligation");
  const o=this.#deferred.state(request.id),organization=typeof o.debtor==="bigint"?null:o.debtor.id,representative=integer(request.offer?.buyer);
  if(organization===null&&request.grant!==undefined)throw Error("Unexpected organizational repayment grant");
  const authority=organization===null?null:this.#authority(request.grant,organization,representative,region,"repayment",before,readCondition);
  const plan=planSettlement(this.#config.settlement,request.offer,id=>this.#lookup(id),region,readCondition,subjectFor,tick,x=>this.#custody.check(x,id=>this.#lookup(id)),undefined,"repayment",organization);
  if(o.origin?.kind==="trade-credit"&&(plan.legs.length!==1||this.#lookup(plan.legs[0].from).unit!==o.unit||plan.legs[0].amount!==integer(request.reduction)))throw Error("Trade credit requires exact same-unit repayment");
  const change=this.#deferred.repayment(request.id,request.reduction,plan,representative);
  const postings=change.applied?this.#plan(plan.postings,plan.actors).postings:[];
  const offer={buyer:plan.buyer,seller:plan.seller,purpose:plan.purpose,legs:plan.legs,assessments:plan.assessments,...(plan.bundleAssessments.length?{bundleAssessments:plan.bundleAssessments}:{})};
  const evidence={version:1,source:this.#config.source,actors:plan.actors,request:{id:change.id,reduction:change.requested,offer,debtorAssent:true,...(authority?{grant:authority.grant}:{})},...(authority?{authority}:{}),change,outcome:plan.outcome,issues:plan.issues,checks:plan.checks,decisions:plan.decisions,methodEvidence:plan.methodEvidence,custodyEvidence:plan.custodyEvidence,postings};
  const causes=unique([...this.#tradeCauses(plan),change.prior,...(change.sourceEvents??[]),...(authority?.causes??[])].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  const custodyChanges=change.applied?this.#custody.trade(plan.legs,id=>this.#lookup(id)):[];
  return {evidence,causes,custodyChanges};
 }
 #applyExtension(e){
  const p=e.evidence;if(!this.#deferred||p?.version!==1||p.source!==this.#config.source||e.kind!=="interaction"||!e.observation||e.batches!==1n||e.resources.length||e.effects.length||e.created.length)throw Error("Invalid obligation extension journal");
  const plan=this.#deferred.extension(p.request,{at:e.at,event:e.id}),actors=[plan.request.debtor,plan.request.creditor].sort(cmp);
  this.#participants(e,actors);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,{version:1,source:this.#config.source,actors,...plan})||!e.causes.includes(plan.change.prior))throw Error("Obligation extension replay mismatch");
  this.#deferred.applyExtension(plan.change);
 }
 previewObligationExtension(proposal,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale obligation extension");
  this.#sync();if(!this.#deferred)throw Error("Deferred obligations not enabled");
  const terms=this.#deferred.extensionTerms(proposal,{at:w.time}),people=[terms.debtor,terms.creditor].map(id=>w.locate(id)),region=people[0].region;
  if(people.some(p=>p.template!=="human"||!eligible.includes(p.state)||p.region!==region))throw Error("Extension requires eligible co-located parties");
  return structuredClone({revision:expectedRevision,at:w.time,region,terms});
 }
 extendObligation(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale obligation extension");
  this.#sync();if(!this.#deferred)throw Error("Deferred obligations not enabled");
  const plan=this.#deferred.extension(request,{at:w.time,event:w.eventCount+1}),actors=[plan.request.debtor,plan.request.creditor].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(people.some(p=>p.template!=="human"||!eligible.includes(p.state)||p.region!==region))throw Error("Extension requires eligible co-located parties");
  const e=w.commitInteraction({expectedRevision,region,interactionId:extensionMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:"Individuals agree to postpone an existing obligation without changing principal",causes:[plan.change.prior],evidence:{version:1,source:this.#config.source,actors,...plan}});
  this.#sync();return {eventId:e.id,obligation:this.obligation(plan.change.id)};
 }
 #applyRepayment(e){
  const p=e.evidence;if(!this.#deferred||p?.version!==1||p.source!==this.#config.source||e.kind!=="interaction"||!e.observation||!Array.isArray(p.actors))throw Error("Invalid repayment journal");
  this.#participants(e,p.actors);
  const result=this.#repaymentPlan(p.request,e.region,e.at,(r,id)=>this.#world.conditionBefore(r,id,e.id),actor=>{const role=e.participants.find(r=>r.ranges[0].start===actor);return this.#subject(role.template,role.state)},e.id);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,result.evidence)||result.causes.some(c=>!e.causes.includes(c)))throw Error("Repayment replay mismatch");
  for(const x of p.postings)this.#writePosting(x,e.id)
  this.#custody.applyTrade(result.custodyChanges,e.id);
  this.#deferred.applyRepayment(p.change,e.id);
  if(p.change.applied)this.#transactions++;
 }
 #serviceAgreementBasis(basis,actors,region,at,before){
  if(basis===undefined)return [];
  if(!Number.isSafeInteger(basis)||basis<1||basis>=before)throw Error("Invalid service agreement basis");
  const e=this.#world.events(basis-1,1)[0];
  if(e?.id!==basis||e.kind!=="interaction"||!e.observation||e.batches!==1n||e.region!==region||e.at!==at)throw Error("Service agreement basis requires a current local encounter");
  this.#participants(e,actors);return [basis];
 }
 #applyAgreement(e){
  const p=e.evidence;if(!this.#services||p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors)||e.kind!=="interaction"||!e.observation)throw Error("Invalid service agreement journal");
  this.#participants(e,p.actors);
  const contract=this.#services.agree(p.request,{id:e.id,at:e.at,region:e.region}),actors=[contract.representative??contract.debtor,contract.worker].sort(cmp);
  const authority=contract.representative===undefined?null:this.#authority(contract.grant,contract.debtor.id,contract.representative,e.region,"service-agreement",e.id,(r,id)=>this.#world.conditionBefore(r,id,e.id));
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  const basis=this.#serviceAgreementBasis(p.basis,actors,e.region,e.at,e.id);
  if(!equal(actors,p.actors)||!equal(contract,p.contract)||!equal(authority,p.authority??null)||[...(authority?.causes??[]),...basis].some(c=>!e.causes.includes(c)))throw Error("Service agreement replay mismatch");
  this.#services.applyAgreement(contract);
 }
 #checkTerminationAuthorization(plan){
  const id=plan.request.authorization;if(id===undefined)return;
  const e=this.#world.events(id-1,1)[0],a=plan.request.actor;
  if(e?.id!==id||e.kind!=="activity"||!e.assessment||e.template!=="human"||e.ranges?.length!==1||e.ranges[0].start!==a||e.ranges[0].end!==a+1n||e.at!==plan.termination.at)throw Error("Termination authorization must be current actor-owned assessment");
 }
 #applyServiceTermination(e){
  const p=e.evidence;
  if(!this.#services||p?.version!==1||p.source!==this.#config.source||e.kind!=="interaction"||!e.observation||e.batches!==1n||e.resources.length||e.effects.length||e.created.length)throw Error("Invalid service termination journal");
  const plan=this.#services.terminate(p.request,{id:e.id,at:e.at,region:e.region}),actors=[plan.request.actor,plan.termination.worker].sort(cmp);
  this.#participants(e,actors);this.#checkTerminationAuthorization(plan);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,{version:1,source:this.#config.source,actors,request:plan.request,termination:plan.termination})||!equal(e.causes,plan.causes))throw Error("Service termination replay mismatch");
  this.#services.applyTermination(plan);
 }
 #applyRecurringAgreement(e){
  const p=e.evidence;if(!this.#recurring||p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors)||e.kind!=="interaction"||!e.observation||e.resources.length||e.effects.length||e.created.length)throw Error("Invalid recurring agreement journal");
  this.#participants(e,p.actors);const c=this.#recurring.agree(p.request,{id:e.id,at:e.at,region:e.region}),actors=[c.debtor,c.creditor].sort(cmp);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(actors,p.actors)||!equal(c,p.agreement))throw Error("Recurring agreement replay mismatch");
  this.#recurring.applyAgreement(c);
 }
 #applyRecurringDue(e){
  const p=e.evidence;if(!this.#recurring||p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors)||e.kind!=="activity")throw Error("Invalid recurring installment journal");
  this.#participants(e,p.actors);const plan=this.#recurring.recognize(p.request,{id:e.id,at:e.at});
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p.actors,[plan.request.creditor])||!equal(p.obligation,plan.obligation)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Recurring installment replay mismatch");
  this.#recurring.applyRecognition(plan);this.#deferred.applyIssue(plan.obligation);
 }
 #applyEarned(e){
  const p=e.evidence;if(!this.#services||p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors)||e.kind!=="activity")throw Error("Invalid earned obligation journal");
  this.#participants(e,p.actors);
  const plan=this.#services.earn(p.request,{id:e.id,at:e.at,event:id=>this.#world.events(id-1,1)[0]});
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p.actors,[plan.request.worker])||!equal(p.obligation,plan.obligation)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Earned obligation replay mismatch");
  this.#services.applyEarn(plan);this.#deferred.applyIssue(plan.obligation);
 }
 #merchantPlan(request,region,tick,before,subjectFor){
  plain(request,["merchant","quantity","offer","buyerAssent","grant","intent","journeyEvent","encounterExchange","localDecision"]);
  const s=this.#config.settlement,m=s?.merchants?.find(x=>x.id===request.merchant),amount=integer(request.quantity);
  if(!m||m.region!==region||amount<=0n||request.buyerAssent!==true||request.offer?.legs?.length!==1)throw Error("Invalid merchant checkout or buyer assent");
  const buyer=integer(request.offer.buyer),seller=integer(request.offer.seller),slot=m.collection.find(x=>x.buyer===buyer);
  if(!slot)throw Error("No exact buyer collection binding");
  const exchange=request.encounterExchange===undefined?null:proveExchange(this.#world,{link:request.encounterExchange,requester:buyer,responder:seller,region,at:tick,before});
  if(exchange){
   const terms=exchange.link.payload.terms,pay=request.offer.legs[0];
   if(!terms||terms.merchant!==m.id||terms.buyer!==buyer||terms.seller!==seller||terms.quantity!==amount||terms.from!==pay.from||terms.to!==pay.to||terms.amount!==integer(pay.amount)||["terminal","credential","method"].some(k=>terms[k]!==pay[k])||terms.grant!==request.grant||!exactTerms(terms.intent??null,request.intent??null)||(terms.collection!==undefined&&(terms.collection!==slot.stock||!exactTerms(terms.delivery??null,slot.delivery??null))))throw Error("Merchant exchange terms mismatch");
  }
  const organization=m.owner.kind==="organization"?m.owner.id:null,readCondition=(r,id)=>this.#world.conditionBefore(r,id,before);
  if(organization===null&&(m.owner.id!==String(seller)||request.grant!==undefined))throw Error("Invalid individual merchant authority");
  const authority=organization===null?null:this.#authority(request.grant,organization,seller,region,"sale",before,readCondition);
  const pay=request.offer.legs[0],from=this.#lookup(pay.from),to=this.#lookup(pay.to),price=m.prices.find(x=>x.unit===from.unit);
  if(!price||integer(pay.amount)!==price.perLot*amount||to.owner.kind!==m.owner.kind||to.owner.id!==m.owner.id)throw Error("Tender does not match merchant quote or owner");
  const plan=planSettlement(s,request.offer,id=>this.#lookup(id),region,readCondition,subjectFor,tick,x=>this.#custody.check(x,id=>this.#lookup(id)),undefined,"merchant",organization);
  const stock=this.#world.resourceBefore(region,m.stock,before),collection=this.#world.resourceBefore(region,slot.stock,before);
  if(!stock||!collection||stock.unit!==m.unit||collection.unit!==m.unit)throw Error("Missing authoritative merchant stock binding");
  const intention=request.intent===undefined?null:evaluatePurchaseIntent(request.intent,{quantity:amount,price:price.perLot,balance:from.balance,subject:subjectFor(buyer),stocks:this.#purchaseReserveStocks(m,slot,before)});
  const provisioning=intention?.policy.provisioning;
  if(slot.delivery?.household&&(!provisioning||!exactTerms(slot.delivery.household,provisioning.household)))throw Error("Shared household checkout requires matching provisioning intent");
  let journeyCause=null;
  if(request.journeyEvent!==undefined){
   const id=request.journeyEvent;
   if(!Number.isSafeInteger(id)||id<1||id>=before)throw Error("Invalid purchase journey predecessor");
   const e=this.#world.events(id-1,1)[0];
   if(e?.kind!=="transfer"||e.movementId!=="household.provisioning-travel.v1"||e.to!==region||e.template!=="human"||e.count!==1n||e.ranges.length!==1||e.ranges[0].start!==buyer||e.ranges[0].end!==buyer+1n||e.evidence?.merchant!==m.id||e.evidence?.mode!=="out")throw Error("Invalid purchase journey predecessor");
   journeyCause=id;
  }
  let localDecision=null;
  if(request.localDecision!==undefined){
   const id=request.localDecision;
   if(journeyCause!==null||!provisioning||!Number.isSafeInteger(id)||id<1||id>=before)throw Error("Invalid local purchase decision");
   const e=this.#world.events(id-1,1)[0],d=e?.evidence?.cognitiveChoice,o=d?.offers.find(x=>x.id===d.decision.selected),c=o?.input?.context;
   if(e?.activityId!=="shared.cognitive-choice.v1"||!e.assessment||e.region!==region||e.at!==tick||e.template!=="human"||e.count!==1n||
      e.ranges.length!==1||e.ranges[0].start!==buyer||e.ranges[0].end!==buyer+1n||d?.actor!==buyer||d.selectedOperation!=="he.activity.departure-intent"||
      o?.operation!==d.selectedOperation||o.input.actor!==buyer||c?.kind!=="provisioning"||c.localPurchase!==true||c.merchant!==m.id||c.region!==region||
      c.price!==price.perLot||typeof c.maximum!=="bigint"||amount>c.maximum||!exactTerms(rankIndividualChoices(d.input),d.decision))throw Error("Invalid ranked local purchase");
   if(this.#world.entityHistory(buyer,id,{before,kinds:["transfer"],mechanisms:[merchantMechanism]}).some(x=>x.id>id&&x.id<before&&(x.kind==="transfer"||x.interactionId===merchantMechanism&&x.evidence?.request?.localDecision===id)))throw Error("Consumed or displaced local purchase decision");
   if(c.completionQuantity!==undefined||c.storageRoute!==undefined){
    const asset=slot.delivery?.portableAsset,free=asset?slot.delivery.carryLimit-(this.#portableQuantities.get(asset)??0n):0n,q=c.completionQuantity,step=o.input.duration;
    if(!asset||typeof q!=="bigint"||q<=0n||q!==(c.maximum<free?c.maximum:free)||typeof step!=="bigint"||step<=0n)throw Error("Invalid local provisioning continuation quantity");
    const home=slot.delivery.stops.at(-1).region,leg=this.#config.effort?.find(p=>p.actor===buyer)?.scheduled?.leg;
    validateStorageContinuationRoute(this.#world,{route:c.storageRoute,actor:buyer,region,home,leg,choice:e,offer:o});
    validateRankedProvisioningContinuation({choice:e,offer:o,root:{duration:step,minimum:{cash:c.maximum*c.price},delta:{cash:-c.maximum*c.price,cargo:c.maximum}},followups:storageContinuation({quantity:q,stepTicks:step,route:c.storageRoute})});
   }
   localDecision=id;
  }
  let membershipCause=null;
  if(provisioning){
   const destination=intention.stocks.at(-1);
   if(provisioning.buyer!==buyer||provisioning.merchant!==m.id||provisioning.requirements.unit!==m.unit||!slot.delivery||destination.region!==provisioning.delivery.region||destination.id!==provisioning.delivery.stock)throw Error("Provisioning snapshot does not match buyer delivery");
   membershipCause=provisioning.membershipEvent;
   if(membershipCause!==null){
    if(membershipCause>=before)throw Error("Invalid household membership predecessor");
    const event=this.#world.events(membershipCause-1,1)[0],p=event?.evidence;
    const matches=x=>x?.home===provisioning.household.home&&x.index===provisioning.household.index;
    if(!(event?.activityId==="household.membership.v1"||event?.interactionId==="household.membership.v1")||!(matches(p?.from)||matches(p?.to)))throw Error("Invalid household membership predecessor");
   }
  }
  const issues=[...plan.issues,...(stock.amount<amount?[{reason:"insufficient-merchant-stock"}]:[])],outcome=issues.length?"infeasible":plan.outcome,settled=outcome==="settled";
  const postings=settled?this.#plan(plan.postings,plan.actors).postings:[],custodyChanges=settled?this.#custody.trade(plan.legs,id=>this.#lookup(id)):[];
  const transfers=settled?[{from:stock.id,to:collection.id,unit:m.unit,amount}]:[];
  const resources=settled?[{region,id:stock.id,unit:m.unit,before:stock.amount,after:stock.amount-amount,debit:amount,credit:0n},{region,id:collection.id,unit:m.unit,before:collection.amount,after:collection.amount+amount,debit:0n,credit:amount}]:[];
  const offer={buyer,seller,purpose:plan.purpose,legs:plan.legs,assessments:plan.assessments,...(plan.bundleAssessments.length?{bundleAssessments:plan.bundleAssessments}:{})};
  const evidence={version:1,source:this.#config.source,actors:plan.actors,request:{merchant:m.id,quantity:amount,offer,buyerAssent:true,...(authority?{grant:authority.grant}:{}),...(intention?{intent:intention.policy}:{}),...(journeyCause===null?{}:{journeyEvent:journeyCause}),...(localDecision===null?{}:{localDecision}),...(exchange?{encounterExchange:exchange.link}:{})},...(authority?{authority}:{}),...(price.calibration?{quote:price}:{}),...(intention?{intention}:{}),stock,collection,outcome,issues,decisions:plan.decisions,checks:plan.checks,methodEvidence:plan.methodEvidence,custodyEvidence:plan.custodyEvidence,postings};
  const causes=unique([...this.#tradeCauses(plan),stock.lastEvent,collection.lastEvent,...(intention?.stocks.map(s=>s.lastEvent)??[]),membershipCause,journeyCause,localDecision,...(exchange?.causes??[]),...(authority?.causes??[])].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  return {evidence,causes,transfers,resources,custodyChanges};
 }
 #applyMerchant(e){
  const p=e.evidence;if(p?.version!==1||p.source!==this.#config.source||e.kind!=="interaction"||!e.observation||!Array.isArray(p.actors))throw Error("Invalid merchant journal");
  this.#participants(e,p.actors);
  const result=this.#merchantPlan(p.request,e.region,e.at,e.id,actor=>{const role=e.participants.find(r=>r.ranges[0].start===actor);return this.#subject(role.template,role.state)});
  if(result.evidence.intention&&!result.evidence.intention.eligible)throw Error("Unmotivated purchase journal");
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,result.evidence)||!equal(e.resources,result.resources)||result.causes.some(c=>!e.causes.includes(c)))throw Error("Merchant checkout replay mismatch");
  for(const x of p.postings)this.#writePosting(x,e.id)
  this.#custody.applyTrade(result.custodyChanges,e.id);
  this.#attempts++;if(p.outcome==="settled")this.#transactions++;else if(p.outcome==="refused")this.#refused++;else this.#infeasible++;
 }
 #checkoutPlan(request,expectedRevision){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale merchant checkout");
  this.#sync();const buyer=integer(request?.offer?.buyer),seller=integer(request?.offer?.seller),actors=[buyer,seller].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(buyer===seller||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Checkout actors must be distinct eligible and co-located");
  const result=this.#merchantPlan(request,region,w.time,w.eventCount+1,actor=>{const e=people[actors.indexOf(actor)];return this.#subject(e.template,e.state)});
  return {result,region,actors,people};
 }
 previewCheckout(request,{expectedRevision,includeCauses=false}={}){
  const {result}=this.#checkoutPlan(request,expectedRevision),p=result.evidence;
  return structuredClone({revision:expectedRevision,outcome:p.outcome,issues:p.issues,intention:p.intention??null,decisions:p.decisions,...(includeCauses?{causes:result.causes}:{})});
 }
 checkout(request,{expectedRevision}={}){
  const w=this.#world,{result,region,actors,people}=this.#checkoutPlan(request,expectedRevision);
  if(result.evidence.intention&&!result.evidence.intention.eligible)throw Error("Purchase intent does not authorize checkout");
  const e=w.commitInteraction({expectedRevision,region,interactionId:merchantMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),localTransfers:result.transfers,reason:result.evidence.outcome==="settled"?"Individuals settle tender and allocate finite merchandise for collection":"Merchant checkout does not settle",causes:result.causes,evidence:result.evidence});
  this.#sync();return {eventId:e.id,outcome:result.evidence.outcome,issues:structuredClone(result.evidence.issues),postings:structuredClone(result.evidence.postings),resources:structuredClone(e.resources)};
 }
 #procurementBinding(id){
  const s=this.#config.settlement,p=s?.procurement?.find(x=>x.id===id),m=s?.merchants?.find(x=>x.id===p?.merchant);
  if(!p||!m)throw Error("Unknown procurement binding");return {s,p,m};
 }
 procurementState(id,account){
  this.#sync();const {p,m}=this.#procurementBinding(id),a=this.#lookup(account),quote=p.prices.find(q=>q.unit===a.unit);
  if(!quote||a.owner.kind!==m.owner.kind||a.owner.id!==m.owner.id)throw Error("Invalid procurement tender account");
  const stock=this.#world.resourceBefore(m.region,m.stock),supplier=this.#world.resourceBefore(m.region,p.supplier.stock);
  if(!stock||!supplier||stock.unit!==m.unit||supplier.unit!==m.unit)throw Error("Missing procurement stock binding");
  return structuredClone({procurement:p.id,merchant:m.id,region:m.region,unit:m.unit,stock,supplier,quote,balance:a.balance,requires:p.requires});
 }
 #creditPosition(id){
  const {p,m}=this.#procurementBinding(id);
  if(!p.credit||!this.#deferred)throw Error("Trade credit not enabled");
  const records=(this.#tradeCredit.get(id)??[]).map(id=>this.#deferred.state(id)),outstanding=records.reduce((n,o)=>n+o.remaining,0n);
  return {procurement:id,merchant:m.id,unit:p.credit.unit,limit:p.credit.limit,maxDelay:p.credit.maxDelay,outstanding,available:p.credit.limit-outstanding,records};
 }
 creditPosition(id){this.#sync();return structuredClone(this.#creditPosition(id))}
 #creditProcurementPlan(request,region,tick,before){
  plain(request,["procurement","quantity","buyer","seller","unit","delay","buyerAssent","creditorAssent"]);
  const {p,m}=this.#procurementBinding(request.procurement),position=this.#creditPosition(p.id),quantity=integer(request.quantity),buyer=integer(request.buyer),seller=integer(request.seller),delay=integer(request.delay);
  if(region!==m.region||buyer===seller||m.owner.kind!=="individual"||p.supplier.owner.kind!=="individual"||m.owner.id!==String(buyer)||p.supplier.owner.id!==String(seller)||request.unit!==position.unit||quantity<=0n||delay<=0n||delay>position.maxDelay||request.buyerAssent!==true||typeof request.creditorAssent!=="boolean")throw Error("Invalid trade credit terms or authority");
  const quote=p.prices.find(q=>q.unit===position.unit),amount=quantity*quote.perLot,stock=this.#world.resourceBefore(region,m.stock,before),supplier=this.#world.resourceBefore(region,p.supplier.stock,before);
  if(!stock||!supplier||stock.unit!==m.unit||supplier.unit!==m.unit)throw Error("Missing procurement stock binding");
  const requirements=p.requires.map(q=>{const c=this.#world.conditionBefore(q.region,q.id,before);if(!c)throw Error("Missing procurement condition");return {...q,actual:c.value,lastEvent:c.lastEvent}});
  const issues=[...(amount>position.available?[{reason:"credit-limit"}]:[]),...(position.records.length>=4096?[{reason:"credit-record-limit"}]:[]),...(supplier.amount<quantity?[{reason:"insufficient-supplier-stock"}]:[]),...requirements.filter(q=>q.actual!==q.value).map(q=>({reason:"procurement-condition-unavailable",region:q.region,id:q.id}))];
  const outcome=issues.length?"infeasible":request.creditorAssent?"issued":"refused",issued=outcome==="issued";
  const obligation=issued?{id:"trade-credit:"+before,method:null,document:null,debtor:buyer,creditor:seller,from:null,to:null,unit:position.unit,amount,issuedAt:tick,earliestAt:null,expiresAt:null,status:"outstanding",lastEvent:before,presentations:0,origin:{kind:"trade-credit",procurement:p.id,dueAt:tick+delay}}:null;
  const transfers=issued?[{from:supplier.id,to:stock.id,unit:m.unit,amount:quantity}]:[],resources=issued?[{region,id:supplier.id,unit:m.unit,before:supplier.amount,after:supplier.amount-quantity,debit:quantity,credit:0n},{region,id:stock.id,unit:m.unit,before:stock.amount,after:stock.amount+quantity,debit:0n,credit:quantity}]:[];
  const evidence={version:1,source:this.#config.source,actors:[buyer,seller].sort(cmp),request:{procurement:p.id,quantity,buyer,seller,unit:position.unit,delay,buyerAssent:true,creditorAssent:request.creditorAssent},quote,credit:{limit:position.limit,outstanding:position.outstanding,available:position.available},stock,supplier,requirements,outcome,issues,postings:[],obligation};
  const causes=unique([stock.lastEvent,supplier.lastEvent,...requirements.map(q=>q.lastEvent),...position.records.map(o=>o.lastEvent)].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  return {evidence,causes,transfers,resources};
 }
 #applyCreditProcurement(e){
  const p=e.evidence;if(p?.version!==1||p.source!==this.#config.source||e.kind!=="interaction"||!e.observation||!Array.isArray(p.actors)||e.batches!==1n||e.effects.length||e.created.length)throw Error("Invalid trade credit journal");
  this.#participants(e,p.actors);const plan=this.#creditProcurementPlan(p.request,e.region,e.at,e.id);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,plan.evidence)||!equal(e.resources,plan.resources)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Trade credit replay mismatch");
  if(p.obligation){this.#deferred.applyIssue(p.obligation);const id=p.request.procurement;this.#tradeCredit.set(id,[...(this.#tradeCredit.get(id)??[]),p.obligation.id]);}
  this.#attempts++;if(p.outcome==="refused")this.#refused++;else if(p.outcome==="infeasible")this.#infeasible++;
 }
 // Terms and physical feasibility only; no buyer or creditor assent is
 // inferred, and the hypothetical issue ID never leaves this preview.
 previewCreditProcurement(proposal,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale credit procurement");
  plain(proposal,["procurement","quantity","buyer","seller","unit","delay"]);
  this.#sync();const actors=[integer(proposal.buyer),integer(proposal.seller)].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(actors[0]===actors[1]||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Credit procurement requires distinct eligible co-located parties");
  const {evidence:p}=this.#creditProcurementPlan({...proposal,buyerAssent:true,creditorAssent:false},region,w.time,w.eventCount+1);
  return structuredClone({revision:expectedRevision,at:w.time,region,feasible:p.issues.length===0,issues:p.issues,terms:{procurement:p.request.procurement,quantity:p.request.quantity,buyer:p.request.buyer,seller:p.request.seller,unit:p.request.unit,delay:p.request.delay,principal:p.request.quantity*p.quote.perLot,dueAt:w.time+p.request.delay},credit:p.credit});
 }
 creditProcure(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale credit procurement");
  this.#sync();const actors=[integer(request.buyer),integer(request.seller)].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(actors[0]===actors[1]||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Credit procurement requires distinct eligible co-located parties");
  const plan=this.#creditProcurementPlan(request,region,w.time,w.eventCount+1),p=plan.evidence;
  const e=w.commitInteraction({expectedRevision,region,interactionId:creditProcurementMechanism,batches:1n,observation:true,roles:people.map((x,i)=>({id:"party."+i,template:"human",state:x.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),localTransfers:plan.transfers,reason:p.outcome==="issued"?"Individuals agree to deliver finite inventory on trade credit":"Proposed inventory credit not issued",causes:plan.causes,evidence:p});
  this.#sync();return {eventId:e.id,outcome:p.outcome,issues:structuredClone(p.issues),obligation:p.obligation?this.obligation(p.obligation.id):null,resources:structuredClone(e.resources)};
 }
 #procurementPlan(request,region,tick,before,subjectFor){
  plain(request,["procurement","quantity","offer","buyerAssent","buyerGrant","sellerGrant"]);
  const {s,p,m}=this.#procurementBinding(request.procurement),quantity=integer(request.quantity),buyer=integer(request.offer?.buyer),seller=integer(request.offer?.seller),o=p.supplier.owner;
  if(region!==m.region||quantity<=0n||request.buyerAssent!==true||request.offer?.legs?.length!==1)throw Error("Invalid procurement quantity or assent");
  const readCondition=(r,id)=>this.#world.conditionBefore(r,id,before);
  const prove=(owner,actor,grant,permission)=>{
   if(owner.kind==="organization")return this.#authority(grant,owner.id,actor,region,permission,before,readCondition);
   if(owner.id!==String(actor)||grant!==undefined)throw Error("Invalid individual procurement authority");return null;
  };
  const buyerAuthority=prove(m.owner,buyer,request.buyerGrant,"procurement"),sellerAuthority=prove(o,seller,request.sellerGrant,"sale");
  const pay=request.offer.legs[0],a=this.#lookup(pay.from),b=this.#lookup(pay.to),quote=p.prices.find(q=>q.unit===a.unit);
  if(!quote||a.owner.kind!==m.owner.kind||a.owner.id!==m.owner.id||b.owner.kind!==o.kind||b.owner.id!==o.id||integer(pay.amount)!==quantity*quote.perLot)throw Error("Tender does not match procurement quote or owners");
  const plan=planSettlement(s,request.offer,id=>this.#lookup(id),region,readCondition,subjectFor,tick,x=>this.#custody.check(x,id=>this.#lookup(id)),undefined,"procurement",{buyer:buyerAuthority?.organization??null,seller:sellerAuthority?.organization??null});
  const stock=this.#world.resourceBefore(region,m.stock,before),supplier=this.#world.resourceBefore(region,p.supplier.stock,before);
  if(!stock||!supplier||stock.unit!==m.unit||supplier.unit!==m.unit)throw Error("Missing procurement stock binding");
  const requirements=p.requires.map(q=>{const c=readCondition(q.region,q.id);if(!c)throw Error("Missing procurement condition");return {...q,actual:c.value,lastEvent:c.lastEvent}});
  const issues=[...plan.issues,...(supplier.amount<quantity?[{reason:"insufficient-supplier-stock"}]:[]),...requirements.filter(q=>q.actual!==q.value).map(q=>({reason:"procurement-condition-unavailable",region:q.region,id:q.id}))],outcome=issues.length?"infeasible":plan.outcome,settled=outcome==="settled";
  const postings=settled?this.#plan(plan.postings,plan.actors).postings:[],custodyChanges=settled?this.#custody.trade(plan.legs,id=>this.#lookup(id)):[];
  const transfers=settled?[{from:supplier.id,to:stock.id,unit:m.unit,amount:quantity}]:[],resources=settled?[{region,id:supplier.id,unit:m.unit,before:supplier.amount,after:supplier.amount-quantity,debit:quantity,credit:0n},{region,id:stock.id,unit:m.unit,before:stock.amount,after:stock.amount+quantity,debit:0n,credit:quantity}]:[];
  const offer={buyer,seller,purpose:plan.purpose,legs:plan.legs,assessments:plan.assessments,...(plan.bundleAssessments.length?{bundleAssessments:plan.bundleAssessments}:{})};
  const evidence={version:1,source:this.#config.source,actors:plan.actors,request:{procurement:p.id,quantity,offer,buyerAssent:true,...(buyerAuthority?{buyerGrant:buyerAuthority.grant}:{}),...(sellerAuthority?{sellerGrant:sellerAuthority.grant}:{})},buyerAuthority,sellerAuthority,quote,stock,supplier,requirements,outcome,issues,decisions:plan.decisions,checks:plan.checks,methodEvidence:plan.methodEvidence,custodyEvidence:plan.custodyEvidence,postings};
  const causes=unique([...this.#tradeCauses(plan),stock.lastEvent,supplier.lastEvent,...requirements.map(q=>q.lastEvent),...(buyerAuthority?.causes??[]),...(sellerAuthority?.causes??[])].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  return {evidence,causes,transfers,resources,custodyChanges};
 }
 #applyProcurement(e){
  const p=e.evidence;if(p?.version!==1||p.source!==this.#config.source||e.kind!=="interaction"||!e.observation||!Array.isArray(p.actors))throw Error("Invalid procurement journal");
  this.#participants(e,p.actors);
  const result=this.#procurementPlan(p.request,e.region,e.at,e.id,actor=>{const role=e.participants.find(r=>r.ranges[0].start===actor);return this.#subject(role.template,role.state)});
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,result.evidence)||!equal(e.resources,result.resources)||result.causes.some(c=>!e.causes.includes(c)))throw Error("Procurement replay mismatch");
  for(const x of p.postings)this.#writePosting(x,e.id);
  this.#custody.applyTrade(result.custodyChanges,e.id);
  this.#attempts++;if(p.outcome==="settled")this.#transactions++;else if(p.outcome==="refused")this.#refused++;else this.#infeasible++;
 }
 previewProcurement(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale procurement");
  this.#sync();const buyer=integer(request?.offer?.buyer),seller=integer(request?.offer?.seller),actors=[buyer,seller].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(buyer===seller||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Procurement actors must be distinct eligible and co-located");
  const result=this.#procurementPlan(request,region,w.time,w.eventCount+1,actor=>{const e=people[actors.indexOf(actor)];return this.#subject(e.template,e.state)});
  return structuredClone({revision:expectedRevision,outcome:result.evidence.outcome,issues:result.evidence.issues,quote:result.evidence.quote,quantity:result.evidence.request.quantity});
 }
 procure(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale procurement");
  this.#sync();const buyer=integer(request?.offer?.buyer),seller=integer(request?.offer?.seller),actors=[buyer,seller].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(buyer===seller||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Procurement actors must be distinct eligible and co-located");
  const result=this.#procurementPlan(request,region,w.time,w.eventCount+1,actor=>{const e=people[actors.indexOf(actor)];return this.#subject(e.template,e.state)});
  const e=w.commitInteraction({expectedRevision,region,interactionId:procurementMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),localTransfers:result.transfers,reason:result.evidence.outcome==="settled"?"Individuals settle procurement and replenish finite merchant inventory":"Proposed procurement does not settle",causes:result.causes,evidence:result.evidence});
  this.#sync();return {eventId:e.id,outcome:result.evidence.outcome,issues:structuredClone(result.evidence.issues),postings:structuredClone(result.evidence.postings),resources:structuredClone(e.resources)};
 }
 #purchaseReserveStocks(m,slot,before){
  const stops=slot.delivery?.stops??[],final=stops.at(-1),route=[{region:m.region,stock:slot.stock},...stops],others=[],related=[[m,slot]];
  if(slot.delivery?.household){
   const h=slot.delivery.household,k=JSON.stringify([h.home,String(h.index),m.unit]);
   for(const entry of this.#householdReserves.get(k)??[])if(entry.merchant!==m.id||entry.buyer!==slot.buyer){others.push(...entry.upstream);const other=this.#config.settlement.merchants.find(x=>x.id===entry.merchant);related.push([other,other.collection.find(x=>x.buyer===entry.buyer)]);}
  }else if(slot.delivery?.sharedFinal)for(const other of this.#config.settlement.merchants){
   if(other.id===m.id||other.unit!==m.unit)continue;
   const c=other.collection.find(x=>x.buyer===slot.buyer&&x.delivery?.sharedFinal&&!x.delivery.household),end=c?.delivery.stops.at(-1);
   if(end?.region===final.region&&end.stock===final.stock){others.push({region:other.region,stock:c.stock},...c.delivery.stops.slice(0,-1));related.push([other,c]);}
  }
  const stocks=[...others,...route].map(s=>{const v=this.#world.resourceBefore(s.region,s.stock,before);if(!v||v.unit!==m.unit)throw Error("Missing purchase reserve stock");return v});
  const held=related.flatMap(([merchant,c])=>{
   if(!c.delivery?.portableAsset)return [];
   const state=this.#custody.state({kind:"purchase",id:c.delivery.portableAsset},id=>this.#lookup(id));
   return [{kind:"portablePurchase",asset:state.asset,merchant:merchant.id,buyer:c.buyer,unit:m.unit,amount:state.quantity,lastEvent:state.lastEvent}];
  });
  // Keep the physical final destination last for existing provisioning proof.
  stocks.splice(Math.max(0,stocks.length-1),0,...held);return stocks;
 }
 #deliveryRoute(merchant,buyer){
  const m=this.#config.settlement?.merchants?.find(x=>x.id===merchant),slot=m?.collection.find(x=>x.buyer===buyer);
  if(!m||!slot?.delivery)throw Error("No exact buyer delivery binding");
  return {m,slot,route:[{region:m.region,stock:slot.stock,requires:[]},...slot.delivery.stops]};
 }
 #deliveryPlan(request,from,before,at){
  plain(request,["merchant","buyer","to","quantity","returnContext","deliveryContext"]);
  const buyer=integer(request.buyer),amount=integer(request.quantity),{m,slot,route}=this.#deliveryRoute(request.merchant,buyer),index=route.findIndex(s=>s.region===from),dest=route[index+1];
  if(index<0||!dest||dest.region!==request.to||amount<=0n||amount>slot.delivery.carryLimit)throw Error("Invalid delivery leg or carrying capacity");
  const source=this.#world.resourceBefore(from,route[index].stock,before),target=this.#world.resourceBefore(dest.region,dest.stock,before);
  if(!source||!target||source.unit!==m.unit||target.unit!==m.unit||source.amount<amount)throw Error("Missing or insufficient purchased stock");
  const checks=dest.requires.map(c=>{const actual=this.#world.conditionBefore(c.region,c.id,before);if(!actual||actual.value!==c.value)throw Error("Delivery route unavailable");return {...c,lastEvent:actual.lastEvent}});
  const resources=[{region:source.region,id:source.id,unit:m.unit,before:source.amount,after:source.amount-amount,debit:amount,credit:0n},{region:target.region,id:target.id,unit:m.unit,before:target.amount,after:target.amount+amount,debit:0n,credit:amount}];
  const causes=unique([source.lastEvent,target.lastEvent,...checks.map(c=>c.lastEvent)].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  let returnContext,deliveryContext;
  if(request.returnContext!==undefined){
   const r=request.returnContext;plain(r,["blocked","decision"]);
   if(!Number.isSafeInteger(r.blocked)||!Number.isSafeInteger(r.decision)||r.blocked<1||r.blocked>=r.decision||r.decision>=before||route.length!==2||index!==0)throw Error("Invalid cargo return context");
   const blocked=this.#world.events(r.blocked-1,1)[0],decision=this.#world.events(r.decision-1,1)[0],b=blocked?.evidence,d=decision?.evidence?.cognitiveChoice;
   const o=d?.offers.find(x=>x.id===d.decision.selected),c=o?.input?.context;
   if(blocked?.activityId!=="household.return-blocked.v1"||!blocked.assessment||blocked.count!==1n||blocked.ranges[0].start!==buyer||
      blocked.region!==from||b?.actor!==buyer||b.merchant!==m.id||b.from!==from||b.to!==dest.region||
      decision?.activityId!=="shared.cognitive-choice.v1"||decision.at!==at||decision.region!==from||d?.actor!==buyer||d.selectedOperation!=="he.activity.departure-intent"||
      o?.operation!==d.selectedOperation||o.input.actor!==buyer||c?.kind!=="return"||c.blocked!==r.blocked||c.home!==dest.region||c.merchant!==m.id||c.cargo!==amount||
      !exactTerms(rankIndividualChoices(d.input),d.decision))throw Error("Invalid ranked cargo return");
   returnContext={blocked:r.blocked,decision:r.decision};
   causes.push(r.blocked,r.decision);causes.sort((a,b)=>a-b);
  }
  if(request.deliveryContext!==undefined){
   const r=request.deliveryContext;plain(r,["decision"]);
   if(returnContext||route.length!==2||index!==0||!Number.isSafeInteger(r.decision)||r.decision<1||r.decision>=before)throw Error("Invalid local delivery context");
   const choice=this.#world.events(r.decision-1,1)[0],d=choice?.evidence?.cognitiveChoice,o=d?.offers.find(x=>x.id===d.decision.selected),c=o?.input?.context;
   if(choice?.activityId!=="shared.cognitive-choice.v1"||!choice.assessment||choice.at!==at||choice.region!==from||choice.template!=="human"||choice.count!==1n||
      choice.ranges.length!==1||choice.ranges[0].start!==buyer||choice.ranges[0].end!==buyer+1n||d?.actor!==buyer||d.selectedOperation!=="he.activity.departure-intent"||
      o?.operation!==d.selectedOperation||o.input.actor!==buyer||c?.kind!=="return"||c.localDelivery!==true||c.blocked!==undefined||c.merchant!==m.id||c.from!==from||c.home!==dest.region||
      c.cargo!==amount||!Number.isSafeInteger(c.sourceEvent)||c.sourceEvent!==source.lastEvent||c.sourceEvent>=r.decision||!choice.causes.includes(c.sourceEvent)||
      !exactTerms(rankIndividualChoices(d.input),d.decision))throw Error("Invalid ranked local delivery");
   if(this.#world.entityHistory(buyer,r.decision,{before,kinds:["transfer","transition"]}).some(x=>x.id<before&&(x.kind==="transfer"||x.kind==="transition"&&!eligible.includes(x.to))))throw Error("Consumed or displaced local delivery decision");
   deliveryContext={decision:r.decision};causes.push(r.decision);causes.sort((a,b)=>a-b);
  }
  return {evidence:{version:1,source:this.#config.source,request:{merchant:m.id,buyer,to:dest.region,quantity:amount,...(returnContext?{returnContext}:{}),...(deliveryContext?{deliveryContext}:{})},sourceStock:source,targetStock:target,checks},resources,causes:unique(causes),cargo:[{from:source.id,to:target.id,unit:m.unit,amount}]};
 }
 #portablePurchasePlan(request,region,before,at){
  plain(request,["merchant","buyer","phase","quantity","assent","localDecision"]);
  const buyer=integer(request.buyer),quantity=integer(request.quantity),{m,slot,route}=this.#deliveryRoute(request.merchant,buyer),id=slot.delivery.portableAsset;
  if(!id||request.assent!==true||!["pickup","deposit"].includes(request.phase)||quantity<=0n)throw Error("Invalid portable purchase request");
  const pickup=request.phase==="pickup",stop=pickup?route[0]:route.at(-1);
  if(region!==stop.region)throw Error("Portable purchase requires local collection or deposit");
  const stock=this.#world.resourceBefore(region,stop.stock,before),asset={kind:"purchase",id};
  if(!stock||stock.unit!==m.unit||pickup&&stock.amount<quantity)throw Error("Insufficient or missing portable purchase stock");
  const opening=this.#custody.state(asset,k=>this.#lookup(k)),delta=pickup?quantity:-quantity,after=opening.quantity+delta;
  if(after<0n||pickup&&after>slot.delivery.carryLimit)throw Error("Invalid portable purchase quantity or carrying limit");
  const change=this.#custody.purchaseChange(asset,buyer,delta,k=>this.#lookup(k));
  const resources=[{region,id:stock.id,unit:m.unit,before:stock.amount,after:stock.amount-delta,debit:pickup?quantity:0n,credit:pickup?0n:quantity}];
  let localDecision=null;
  if(request.localDecision!==undefined){
   const id=request.localDecision,sourceEvent=pickup?stock.lastEvent:opening.lastEvent;
   if(!Number.isSafeInteger(id)||id<1||id>=before||!Number.isSafeInteger(sourceEvent)||sourceEvent>=id)throw Error("Invalid portable purchase decision frontier");
   const e=this.#world.events(id-1,1)[0],d=e?.evidence?.cognitiveChoice,o=d?.offers.find(x=>x.id===d.decision.selected),c=o?.input?.context;
   if(e?.activityId!=="shared.cognitive-choice.v1"||!e.assessment||e.region!==region||e.at!==at||e.template!=="human"||e.count!==1n||e.ranges.length!==1||
      e.ranges[0].start!==buyer||e.ranges[0].end!==buyer+1n||d?.actor!==buyer||d.openingEventCount+1!==id||d.selectedOperation!=="he.activity.departure-intent"||
      d.result?.status!=="pending-admission"||d.result.effect!==null||o?.operation!==d.selectedOperation||o.input.actor!==buyer||o.input.owner!==o.id||o.input.at!==at||
      c?.kind!=="portablePurchase"||c.merchant!==m.id||c.asset!==asset.id||c.region!==region||c.phase!==request.phase||c.quantity!==quantity||
      c.sourceEvent!==sourceEvent||c.custodyEvent!==opening.lastEvent||!o.causes.includes(sourceEvent)||!e.causes.includes(sourceEvent)||
      !exactTerms(rankIndividualChoices(d.input),d.decision))throw Error("Invalid ranked portable purchase");
   if(this.#world.entityHistory(buyer,id,{before,kinds:["transfer","transition"],mechanisms:["shared.cognitive-choice.v1",portableMechanism]}).some(x=>x.id<before&&(x.kind==="transfer"||x.kind==="transition"&&!eligible.includes(x.to)||x.activityId==="shared.cognitive-choice.v1"||x.flowId===portableMechanism&&x.evidence?.request?.localDecision===id)))throw Error("Consumed or displaced portable purchase decision");
   if(c.storageRoute!==undefined){
    const r=c.storageRoute,g=d.input.graph,root=g.actions.find(x=>x.id===g.roots[o.id]),travel=g.actions.filter(x=>x.requires.includes(root?.id)),deposit=g.actions.filter(x=>x.requires.includes(travel[0]?.id));
    const site=Number.isSafeInteger(r.siteEvent)&&r.siteEvent>0&&r.siteEvent<id?this.#world.events(r.siteEvent-1,1)[0]:null,v=site?.evidence?.situatedDiscovery;
    if(!pickup||r.version!==1||r.origin!==region||r.region!==route.at(-1).region||r.site!=="storage."+r.region||r.siteEvent>=id||
       site?.activityId!=="shared.situated-discovery.v1"||!site.assessment||site.template!=="human"||site.count!==1n||site.ranges?.[0]?.start!==buyer||site.region!==r.region||
       v?.actor!==buyer||v.kind!=="storage"||v.site!==r.site||v.profile!==r.profile||v.region!==r.region||
       !Array.isArray(r.nodes)||r.nodes[0]!==region||r.nodes.at(-1)!==r.region||!Array.isArray(r.edges)||!r.edges.length||r.edges.length!==r.nodes.length-1||
       r.edges.some(x=>typeof x.ticks!=="bigint"||x.ticks<=0n||!Number.isSafeInteger(x.sourceEvent)||x.sourceEvent<1||x.sourceEvent>=id)||
       r.travelTicks!==r.edges.reduce((n,x)=>n+x.ticks,0n)||typeof r.travelEffort!=="bigint"||r.travelEffort<=0n||
       !Array.isArray(r.causes)||!exactTerms(r.causes,unique([r.siteEvent,...r.edges.map(x=>x.sourceEvent)]).sort(cmp))||r.causes.some(x=>!o.causes.includes(x)||!e.causes.includes(x))||
       root?.delta.cargo!==-quantity||root.delta.heldCargo!==quantity||root.delta.food!==undefined||root.delta.ownedSupplies!==undefined||
       travel.length!==1||BigInt(travel[0].ticks)!==r.travelTicks||travel[0].minimum.effort!==r.travelEffort||travel[0].delta.effort!==-r.travelEffort||travel[0].successBps!==r.successBps||travel[0].delta.food!==undefined||
       deposit.length!==1||deposit[0].delta.heldCargo!==-quantity||deposit[0].delta.food!==quantity||deposit[0].delta.ownedSupplies!==undefined)throw Error("Invalid ranked pickup storage route forecast");
   }
   if(c.completionHome!==undefined){
    if(c.completionHome!==true||!pickup||!c.storageRoute)throw Error("Invalid pickup completion forecast");
    const leg=this.#config.effort?.find(p=>p.actor===buyer)?.scheduled?.leg,step=o.input.duration;
    validateStorageContinuationRoute(this.#world,{route:c.storageRoute,actor:buyer,region,home:route.at(-1).region,leg,choice:e,offer:o});
    validateRankedProvisioningContinuation({choice:e,offer:o,root:{duration:step,minimum:{cargo:quantity},delta:{cargo:-quantity,heldCargo:quantity},successBps:10000},followups:storageContinuation({quantity,stepTicks:step,route:c.storageRoute,alreadyPickedUp:true})});
   }
   localDecision=id;
  }
  const causes=unique([stock.lastEvent,change.prior,localDecision].filter(Number.isSafeInteger)).sort(cmp);
  return {evidence:{version:1,source:this.#config.source,request:{merchant:m.id,buyer,phase:request.phase,quantity,assent:true,...(localDecision===null?{}:{localDecision})},stock,asset,before:opening.quantity,after,custody:change},resources,causes,change};
 }
 #applyPortablePurchase(e){
  const p=e.evidence,worker=e.participants,buyer=p?.request?.buyer;
  if(e.kind!=="resource-flow"||e.flowKind!=="custody"||p?.version!==1||p.source!==this.#config.source||worker?.template!=="human"||!eligible.includes(worker.state)||worker.count!==1n||worker.ranges?.length!==1||worker.ranges[0].start!==buyer||worker.ranges[0].end!==buyer+1n||e.boundary!==null||e.requirements?.length||e.supportingWorkers?.length||e.effects?.length)throw Error("Invalid portable purchase journal");
  const plan=this.#portablePurchasePlan(p.request,worker.region,e.id,e.at);
  if(!exactTerms(p,plan.evidence)||!exactTerms(e.resources,plan.resources)||!exactTerms(e.causes,plan.causes))throw Error("Portable purchase replay mismatch");
  if(p.after===0n)this.#portableQuantities.delete(p.asset.id);else this.#portableQuantities.set(p.asset.id,p.after);
  this.#custody.applyTrade([plan.change],e.id);
 }
 // Trusted local action or verified independently ranked local operation.
 movePortablePurchase(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale portable purchase transfer");
  this.#sync();const buyer=integer(request?.buyer),person=w.locate(buyer);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid portable purchase actor");
  const plan=this.#portablePurchasePlan(request,person.region,w.eventCount+1,w.time),r=plan.resources[0],entry={region:r.region,id:r.id,unit:r.unit,amount:plan.evidence.request.quantity};
  const e=w.commitResourceFlow({expectedRevision,flowId:portableMechanism,kind:"custody",inputs:r.debit?[entry]:[],outputs:r.credit?[entry]:[],workers:{region:person.region,template:"human",state:person.state,count:1n,ranges:[{start:buyer,end:buyer+1n}]},reason:r.debit?"Buyer collects owned merchandise into physical custody":"Buyer deposits held merchandise into bound household stock",causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,asset:this.custodyLocations(plan.evidence.asset)};
 }
 #applyDelivery(e){
  const p=e.evidence;
  if(p?.version!==1||p.source!==this.#config.source||e.kind!=="transfer"||e.template!=="human"||!eligible.includes(e.state)||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==p.request?.buyer||e.ranges[0].end!==p.request.buyer+1n||e.to!==p.request.to)throw Error("Invalid purchased cargo journal");
  const plan=this.#deliveryPlan(p.request,e.from,e.id,e.at);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,plan.evidence)||!equal(e.resources,plan.resources)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Purchased cargo replay mismatch");
 }
 // Read only: declared route and quote, not actual merchant availability.
 purchaseRoute(merchant,buyer,tenderAccount){
  this.#sync();const id=integer(buyer),{m,slot,route}=this.#deliveryRoute(merchant,id),a=this.#lookup(tenderAccount),quote=m.prices.find(x=>x.unit===a.unit);
  if(a.owner.kind!=="individual"||a.owner.id!==String(id)||!quote)throw Error("Invalid purchase route tender account");
  return structuredClone({merchant:m.id,buyer:id,unit:m.unit,carryLimit:slot.delivery.carryLimit,stops:route,quote,...(slot.delivery.portableAsset?{portableAsset:slot.delivery.portableAsset}:{}),...(slot.delivery.sharedFinal?{sharedFinal:true}:{}),...(slot.delivery.household?{household:slot.delivery.household}:{})});
 }
 deliveryState(merchant,buyer){
  this.#sync();const {m,slot,route}=this.#deliveryRoute(merchant,integer(buyer));
  return {merchant:m.id,buyer:slot.buyer,unit:m.unit,carryLimit:slot.delivery.carryLimit,location:this.#world.locate(slot.buyer).region,...(slot.delivery.household?{household:structuredClone(slot.delivery.household)}:{}),stocks:route.map(s=>{const v=this.#world.resourceBefore(s.region,s.stock);if(!v||v.unit!==m.unit)throw Error("Missing delivery stock");return v}),...(slot.delivery.portableAsset?{portable:this.#custody.state({kind:"purchase",id:slot.delivery.portableAsset},id=>this.#lookup(id))}:{}),...(slot.delivery.sharedFinal||slot.delivery.portableAsset?{reserveStocks:this.#purchaseReserveStocks(m,slot,this.#world.eventCount+1)}:{})};
 }
 carryPurchase(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale purchased cargo transfer");
  this.#sync();const buyer=integer(request?.buyer),person=w.locate(buyer);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid purchased cargo carrier");
  if(!this.canFundActivity(buyer,1n,0n))throw Error("Insufficient delivery effort");
  const plan=this.#deliveryPlan(request,person.region,w.eventCount+1,w.time);
  const e=w.transferRanges({expectedRevision,from:person.region,to:request.to,template:"human",state:person.state,ranges:[{start:buyer,end:buyer+1n}],movementId:deliveryMechanism,cargo:plan.cargo,reason:"Buyer moves purchased goods along configured route",causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,delivery:this.deliveryState(request.merchant,buyer)};
 }
 #distributionPlan(request,region,tick,before){
  plain(request,["policy","sourceEvent","actor","assent"]);
  const rule=this.#config.distributions?.find(p=>p.id===request.policy),actor=integer(request.actor),id=request.sourceEvent;
  if(!rule||request.assent!==true||region!==rule.region||!Number.isSafeInteger(id)||id<1||id>=before)throw Error("Invalid claim distribution request");
  const key=JSON.stringify([rule.id,id]);if(this.#distributed.has(key))throw Error("Source occurrence already credited by distribution policy");
  const e=this.#world.events(id-1,1)[0],role=rule.kind==="activity"?e:e?.participants;
  if(!e||e.kind!==rule.kind||e.assessment||(rule.kind==="activity"?e.activityId:e.flowId)!==rule.mechanism||rule.kind==="resource-flow"&&e.flowKind!=="production"||role?.region!==region||role.template!=="human"||!eligible.includes(role.state)||!role.ranges?.length||e.at>tick)throw Error("Distribution source occurrence does not qualify");
  const ranges=role.ranges.map(r=>({start:r.start,end:r.end})).sort((a,b)=>cmp(a.start,b.start)),count=rangeCount(ranges),p=this.#pools.get(rule.pool);
  if(!count||count!==role.count||ranges.some((r,i)=>r.end<=r.start||i>0&&r.start<ranges[i-1].end)||overlapCount(ranges,poolIdentityRanges(p))!==count)throw Error("Distribution recipients outside configured asset pool");
  const a=this.#lookup(rule.account),s=this.#config.settlement,t=s.terminals.find(t=>t.id===rule.terminal),c=s.credentials.find(c=>c.id===rule.credential);
  if(!a.signers.includes(actor)||c.holder!==actor)throw Error("Distribution signer lacks account authorization");
  const readCondition=(r,id)=>this.#world.conditionBefore(r,id,before),authority=a.owner.kind==="organization"?this.#authority(rule.grant,a.owner.id,actor,region,"distribution",before,readCondition):null;
  const checks=t.requires.map(req=>{const v=readCondition(req.region,req.id);if(!v||v.value!==req.value)throw Error("Distribution rail unavailable");return v});
  const credential=this.#custody.state({kind:"credential",id:c.id},id=>this.#lookup(id));
  if(!credential.lots.some(l=>l.holder.kind==="person"&&l.holder.id===actor&&l.amount===1n))throw Error("Distribution credential not held");
  const method=s.era?assessMethod(s.era,{method:rule.method,unit:s.units.find(u=>u.unit===p.unit),sender:actor,recipient:null,region,tick}):null;
  if(method?.issues.length)throw Error("Distribution method unavailable");
  const total=count*rule.rate;if(a.balance<total)throw Error("Insufficient distribution funding");
  const posting={account:a.id,unit:a.unit,signer:actor,delta:-total,before:a.balance,after:a.balance-total};
  const credit={pool:p.id,unit:p.unit,ranges,count,rate:rule.rate,total};
  const causes=unique([id,a.lastEvent,credential.lastEvent,...checks.map(c=>c.lastEvent),...(authority?.causes??[])].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  return {key,causes,evidence:{version:1,source:this.#config.source,request:{policy:rule.id,sourceEvent:id,actor,assent:true},posting,credit,checks,credential,...(authority?{authority}:{}),...(method?{method}:{})}};
 }
 #applyDistribution(e){
  const p=e.evidence;
  if(p?.version!==1||p.source!==this.#config.source||e.kind!=="activity"||e.assessment)throw Error("Invalid claim distribution journal");
  this.#participants(e,[p.request.actor]);const plan=this.#distributionPlan(p.request,e.region,e.at,e.id);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,plan.evidence)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Claim distribution replay mismatch");
  this.#writePosting(p.posting,e.id);const list=this.#credits.get(p.credit.pool)??[];list.push({...p.credit,event:e.id});this.#credits.set(p.credit.pool,list);this.#distributed.add(plan.key);this.#transactions++;
 }
 distributeClaims(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale claim distribution");
  this.#sync();const actor=integer(request?.actor),person=w.locate(actor);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid distribution signer");
  const plan=this.#distributionPlan(request,person.region,w.time,w.eventCount+1);
  const e=w.recordParticipation({expectedRevision,region:person.region,activityId:distributionMechanism,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Authorized individual transfers funded claims to eligible prior participants",causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,posting:structuredClone(plan.evidence.posting),credit:structuredClone(plan.evidence.credit)};
 }
 #collectionPlan(request,region,tick,before){
  plain(request,["policy","sourceEvent","actor","assent"]);
  const rule=this.#config.collections?.find(x=>x.id===request.policy),actor=integer(request.actor),id=request.sourceEvent;
  if(!rule||request.assent!==true||region!==rule.region||!Number.isSafeInteger(id)||id<1||id>=before)throw Error("Invalid claim collection request");
  const key=JSON.stringify([rule.id,id]);if(this.#collected.has(key))throw Error("Source occurrence already collected by policy");
  const e=this.#world.events(id-1,1)[0],p=this.#pools.get(rule.pool);
  if(!e||e.kind!=="activity"||e.assessment||e.activityId!==rule.mechanism||e.region!==region||e.template!=="human"||!eligible.includes(e.state)||!e.ranges?.length||e.at>tick)throw Error("Collection source occurrence does not qualify");
  const source=mergeRanges(e.ranges.map(r=>({start:r.start,end:r.end}))),sourceCount=rangeCount(source);
  if(!sourceCount||sourceCount!==e.count)throw Error("Invalid collection source ranges");
  const mandates=this.#world.groupMembersBefore(rule.mandateGroup,before),mandateCount=rangeCount(mandates.ranges),archive=this.#world.resourceBefore(region,rule.mandateStock,before);
  if(!archive||archive.unit!==rule.mandateUnit||archive.amount<mandateCount)throw Error("Physical mandate archive unavailable or incomplete");
  const candidates=intersectRanges(intersectRanges(source,mandates.ranges),poolIdentityRanges(p));
  const count=rangeCount(candidates);if(!count)throw Error("No authorized collection candidates");
  const a=this.#lookup(rule.account),s=this.#config.settlement,t=s.terminals.find(t=>t.id===rule.terminal),c=s.credentials.find(c=>c.id===rule.credential);
  if(!a.signers.includes(actor)||c.holder!==actor)throw Error("Collection signer lacks account authorization");
  const readCondition=(r,id)=>this.#world.conditionBefore(r,id,before),authority=a.owner.kind==="organization"?this.#authority(rule.grant,a.owner.id,actor,region,"collection",before,readCondition):null;
  const checks=t.requires.map(req=>{const v=readCondition(req.region,req.id);if(!v||v.value!==req.value)throw Error("Collection rail unavailable");return v});
  const credential=this.#custody.state({kind:"credential",id:c.id},id=>this.#lookup(id));
  if(!credential.lots.some(l=>l.holder.kind==="person"&&l.holder.id===actor&&l.amount===1n))throw Error("Collection credential not held");
  const method=s.era?assessMethod(s.era,{method:rule.method,unit:s.units.find(u=>u.unit===p.unit),sender:null,recipient:actor,region,tick}):null;
  if(method?.issues.length)throw Error("Collection method unavailable");
  const {revision,...qualification}=this.#affordability({pool:p.id,minimum:rule.rate,ranges:candidates,maxNodes:rule.maxNodes});
  if(!qualification.complete)throw Error("Collection affordability unresolved");
  if(!qualification.counts.affordable)throw Error("No affordable authorized collection candidates");
  const total=qualification.counts.affordable*rule.rate,posting={account:a.id,unit:a.unit,signer:actor,delta:total,before:a.balance,after:a.balance+total};
  const debit={pool:p.id,unit:p.unit,ranges:qualification.affordable,count:qualification.counts.affordable,rate:rule.rate,total};
  const dependencies=[];
  for(const b of this.#credits.get(p.id)??[])if(overlapCount(candidates,b.ranges)>0n)dependencies.push(b.event);
  for(const a of this.#accounts.values())if(a.allocation?.pool===p.id&&memberOf(candidates,BigInt(a.owner.id)))dependencies.push(a.lastEvent);
  const causes=unique([id,a.lastEvent,credential.lastEvent,mandates.lastEvent,archive.lastEvent,...dependencies,...checks.map(c=>c.lastEvent),...(authority?.causes??[])].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  return {key,causes,evidence:{version:1,source:this.#config.source,request:{policy:rule.id,sourceEvent:id,actor,assent:true},mandate:{group:rule.mandateGroup,source:rule.mandateSource,count:mandateCount,lastEvent:mandates.lastEvent,archive},sourceCount,excludedCount:sourceCount-count,qualification,posting,debit,checks,credential,...(authority?{authority}:{}),...(method?{method}:{})}};
 }
 #applyCollection(e){
  const p=e.evidence;
  if(p?.version!==1||p.source!==this.#config.source||e.kind!=="activity"||e.assessment)throw Error("Invalid claim collection journal");
  this.#participants(e,[p.request.actor]);const plan=this.#collectionPlan(p.request,e.region,e.at,e.id);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,plan.evidence)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Claim collection replay mismatch");
  this.#writePosting(p.posting,e.id);const list=this.#credits.get(p.debit.pool)??[];list.push({...p.debit,rate:-p.debit.rate,event:e.id});this.#credits.set(p.debit.pool,list);this.#collected.add(plan.key);this.#transactions++;
 }
 collectClaims(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale claim collection");
  this.#sync();const actor=integer(request?.actor),person=w.locate(actor);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid collection signer");
  const plan=this.#collectionPlan(request,person.region,w.time,w.eventCount+1);
  const e=w.recordParticipation({expectedRevision,region:person.region,activityId:debitMechanism,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Authorized individual collects standing mandated claims from financially qualified prior participants",causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,posting:structuredClone(plan.evidence.posting),debit:structuredClone(plan.evidence.debit),excludedCount:plan.evidence.excludedCount,unaffordableCount:plan.evidence.qualification.counts.unaffordable};
 }
 #sync(){const r=this.#world.mechanismEvents(this.#cursor,[mechanism,tradeMechanism,arrangedTransfer,consumptionMechanism,startActivity,finishActivity,restActivity,choiceEffort,custodyMechanism,clearingMechanism,repaymentMechanism,agreementMechanism,earnMechanism,terminationMechanism,recurringAgreementMechanism,recurringDueMechanism,merchantMechanism,procurementMechanism,creditProcurementMechanism,extensionMechanism,deliveryMechanism,portableMechanism,distributionMechanism,debitMechanism,...(this.#effort?.scheduled?journeys:[]),...(this.#services?.automaticMechanisms??[])]);for(const e of r.events){if(e.interactionId===tradeMechanism)this.#applyTrade(e);else if(e.interactionId===arrangedTransfer)this.#applyArrangedTransfer(e);else if(e.activityId===consumptionMechanism)this.#applyPhysicalConsumption(e);else if((e.activityId??e.interactionId)===startActivity||e.activityId===finishActivity)this.#applyProduction(e);else if(e.activityId===restActivity)this.#applyRest(e);else if(e.activityId===choiceEffort)this.#applyChoiceEffort(e);else if((e.activityId??e.interactionId)===custodyMechanism)this.#applyCustody(e);else if(e.activityId===clearingMechanism)this.#applyClearing(e);else if(e.interactionId===repaymentMechanism)this.#applyRepayment(e);else if(e.interactionId===agreementMechanism)this.#applyAgreement(e);else if(e.activityId===earnMechanism)this.#applyEarned(e);else if(e.interactionId===terminationMechanism)this.#applyServiceTermination(e);else if(e.interactionId===recurringAgreementMechanism)this.#applyRecurringAgreement(e);else if(e.activityId===recurringDueMechanism)this.#applyRecurringDue(e);else if(e.interactionId===merchantMechanism)this.#applyMerchant(e);else if(e.interactionId===procurementMechanism)this.#applyProcurement(e);else if(e.interactionId===creditProcurementMechanism)this.#applyCreditProcurement(e);else if(e.interactionId===extensionMechanism)this.#applyExtension(e);else if(e.flowId===portableMechanism)this.#applyPortablePurchase(e);else if(e.movementId===deliveryMechanism){this.#applyDelivery(e);this.#effort?.applyLeg(e)}
  else if(this.#effort?.scheduled&&journeys.includes(e.movementId)){if(e.movementId===destinationTravelMovement){
    const j=verifyDestinationTravel(this.#world,e,this.#config.effort.find(p=>p.actor===e.ranges[0].start)?.scheduled?.leg);
    if(j.cargo){const {slot,route}=this.#deliveryRoute(j.cargo.merchant,e.ranges[0].start);if(slot.delivery.portableAsset!==j.cargo.asset||route.at(-1).region!==j.destination.region)throw Error("Invalid storage destination purchase binding");}
   }this.#effort.applyLeg(e); }
  else if(e.activityId===distributionMechanism)this.#applyDistribution(e);else if(e.activityId===debitMechanism)this.#applyCollection(e);else if(this.#services?.automaticMechanisms.includes(e.activityId??e.interactionId??e.flowId??e.opportunity?.id)){for(const plan of this.#services.accrue(e)){
   this.#deferred.applyIssue(plan.obligation);
   if(e.kind==="resource-flow"&&e.flowKind==="production")this.#effort?.applyShift(plan.request.worker,e);
  }}else {if(this.#config.settlement)throw Error("Abstract exchange cannot bypass settlement");this.#apply(e)}this.#cursor=e.id}this.#cursor=r.next}
 #productionPlan(request,region,at,before,subject,preview=false){
  if(!this.#production)throw Error("Physical production not enabled");
  const plan=this.#production.plan(request,{world:this.#world,region,at,before,account:id=>this.#lookup(id),custody:this.#custody,source:this.#config.source});
  const recipe=this.#config.production.find(r=>r.id===request.recipe);
  if(request.phase==="start"&&recipe.effort!==undefined){const change=this.#effort.work(request.actor,recipe,at);plan.evidence.effort=change;if(change.prior!==null)plan.causes=unique([...plan.causes,change.prior]).sort(cmp)}
  if(request.phase==="start"&&recipe.valuation){
   if(request.valuation===undefined){if(!preview)throw Error("Missing productive valuation proof")}
   else{
    const terms=rows=>rows.map(x=>({unit:this.#lookup(x.account).unit,quantity:x.quantity}));
    const causes=verifyProductionValuation({definition:recipe.valuation,proof:request.valuation,actor:request.actor,subject,at,before,costs:terms(recipe.inputs),receive:terms(recipe.outputs),duration:recipe.duration,exclusive:recipe.exclusive===true||recipe.effort!==undefined,effortCost:recipe.effort,effortState:recipe.effort===undefined?undefined:this.#effort.state(request.actor,at)});
    const profile=this.#config.effort?.find(p=>p.actor===request.actor);
    if(profile?.metric!==undefined&&request.valuation.snapshot.timeline.effort.metric!==profile.metric)throw Error("Productive effort metric mismatch");
    const forecast=plan.evidence.experience;
    if(forecast){
     const work=request.valuation.snapshot.uses.find(u=>u.id==="productive-work"),probability=work.outcomes.find(o=>o.receive?.length)?.probabilityBps??0;
     if(probability!==forecast.probabilityBps||forecast.causes.some(c=>!work.evidence.includes(c)))throw Error("Production experience appraisal mismatch");
    }
    plan.causes=unique([...plan.causes,...causes]).sort(cmp);
   }
  }else if(request.valuation!==undefined)throw Error("Unexpected productive valuation proof");
  return plan;
 }
 #applyProduction(e){
  const p=e.evidence;
  if(p?.version!==1||p.source!==this.#config.source||(e.activityId??e.interactionId)!==(p.request?.phase==="start"?startActivity:finishActivity))throw Error("Invalid physical production journal");
  const extraction=e.kind==="interaction";
  const role=extraction?e.participants?.[0]:e;
  if(extraction){
   if(e.observation||e.interactionId!==startActivity||e.batches!==1n||e.participants?.length!==1||role.id!=="worker"||role.count!==1n||role.template!=="human"||!eligible.includes(role.state)||role.ranges?.length!==1||role.ranges[0].start!==p.request.actor||role.ranges[0].end!==p.request.actor+1n||e.effects?.length||e.created?.length||e.requirements?.length)throw Error("Invalid extraction journal participants");
  }else{
   if(e.kind!=="activity")throw Error("Invalid physical production journal");
   this.#participants(e,[p.request.actor]);
  }
  const plan=this.#productionPlan(p.request,e.region,e.at,e.id,this.#subject(role.template,role.state));
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
  if(extraction!==!!plan.resources.length||extraction&&!equal(e.resources,plan.resources)||!equal(p,plan.evidence)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Physical production replay mismatch");
  for(const x of plan.evidence.postings)this.#writePosting(x,e.id);
  this.#custody.applyTrade(plan.changes,e.id);this.#production.apply(plan,e.id);if(plan.evidence.effort)this.#effort.apply(plan.evidence.effort,e.id);
 }
 #verifyRestChoice(request,profile,region,at,before,change){
  const n=request.decision,actor=request.actor;
  if(!Number.isSafeInteger(n)||n<1||n>=before)throw Error("Missing scheduled rest decision");
  const e=this.#world.events(n-1,1)[0],d=e?.evidence?.cognitiveChoice;
  if(e?.activityId!=="shared.cognitive-choice.v1"||e.kind!=="activity"||!e.assessment||e.template!=="human"||
     e.region!==region||e.at!==at||e.count!==1n||e.ranges.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||
     d?.actor!==actor||d.at!==at||d.input.actor!==actor||d.input.opening.at!==at||d.input.opening.quantities.effort!==change.before||
     d.selectedOperation!==restIntent||d.result?.status!=="pending-admission"||d.result.effect!==null)throw Error("Invalid scheduled rest decision");
  const rank=rankIndividualChoices(d.input),offer=d.offers.find(o=>o.id===rank.selected);
  const action=d.input.graph.actions.find(a=>a.id===d.input.graph.roots[rank.selected]);
  const site=restTerms(profile,region),recovery=profile.capacity-change.before<site.recovery?profile.capacity-change.before:site.recovery;
  const remembered=offer?.input?.context?.discovery;
  const reported=offer?.input?.context?.siteReport;
  if(reported){
   if(remembered||!site.discovery?.report||!Number.isSafeInteger(reported.event)||!offer.causes.includes(reported.event))throw Error("Invalid rest site report witness");
   const r=projectAcceptedSituatedReport(this.#world,site.discovery.report,actor,reported.event,{at,before:n});
   if(r.values.profile!==site.discovery.profile||r.values.site!==site.discovery.site||r.values.region!==region||r.values.kind!=="rest"||!exactTerms(reported,{profile:r.profile,event:r.eventId,site:r.values.site,trust:r.trust,observedAt:r.values.observedAt}))throw Error("Invalid rest site report witness");
  }else if(site.discovery){
   if(!remembered||remembered.profile!==site.discovery.profile||remembered.site!==site.discovery.site||!Number.isSafeInteger(remembered.event)||remembered.event<1||remembered.event>=n||!offer.causes.includes(remembered.event))throw Error("Invalid rest site discovery witness");
   const found=this.#world.events(remembered.event-1,1)[0],v=found?.evidence?.situatedDiscovery;
   if(found?.activityId!=="shared.situated-discovery.v1"||!found.assessment||found.count!==1n||found.ranges[0].start!==actor||found.region!==region||v?.actor!==actor||v.profile!==remembered.profile||v.site!==remembered.site||v.region!==region||v.kind!=="rest")throw Error("Invalid rest site discovery witness");
  }else if(remembered)throw Error("Unexpected rest site discovery witness");
  const recognized=offer?.input?.context?.recognition;
  if(recognized){
   if(!Array.isArray(recognized.rows)||!recognized.rows.length||recognized.rows.some(r=>r.known!==true||r.sourceEvent!==null&&(!Number.isSafeInteger(r.sourceEvent)||r.sourceEvent>=n||!offer.causes.includes(r.sourceEvent))))throw Error("Invalid rest recognition witness");
   for(const r of recognized.rows)if(r.sourceEvent!==null){const source=this.#world.events(r.sourceEvent-1,1)[0],k=source?.evidence?.semanticKnowledge;if(source?.activityId!=="shared.semantic-knowledge.v1"||source.ranges[0].start!==actor||k?.actor!==actor||k.profile!==recognized.knowledgeProfile||k.kind!==r.kind||k.id!==r.id||k.known!==true)throw Error("Invalid rest recognition witness");}
  }
  if(!exactTerms(rank,d.decision)||offer?.operation!==restIntent||offer.input.actor!==actor||offer.input.at!==at||
     offer.input.owner!==rank.selected||offer.input.context.kind!=="rest"||offer.input.context.region!==region||
     offer.input.duration!==site.duration+1n||offer.input.context.recovery!==recovery||action?.delta.effort!==recovery||action.delta.time!==-offer.input.duration||
     this.#effort.state(actor,at).lastEvent!==offer.input.context.prior)throw Error("Invalid ranked rest projection");
 }
 // Only actual actor-owned history can interrupt a scheduled rest.
 #restInterruption(actor,start,before){
  const w=this.#world,moved=w.entityHistory(actor,start,{before,kinds:["transfer","transition"]}).find(e=>e.id<before&&(e.kind==="transfer"||e.kind==="transition"&&!eligible.includes(e.to)))?.id??null;
  const opening=w.events(start-1,1)[0],profile=this.#config.effort.find(p=>p.actor===actor),site=restTerms(profile,opening.region);
  if(!site?.condition)return moved;
  const changed=conditionDiscontinuities(w,[{region:site.region,id:site.condition,value:true}],start,before);
  return [moved,...changed].filter(Number.isSafeInteger).sort(cmp)[0]??null;
 }
 restInterruption(actor,start){
  this.#sync();const s=this.#effort?.state(actor,this.#world.time);
  if(s?.busy?.kind!=="rest"||s.busy.event!==start)throw Error("Invalid rest interruption query");
  return this.#restInterruption(actor,start,this.#world.eventCount+1);
 }
 #restPlan(request,region,at,before,subject){
  if(!this.#effort)throw Error("Effort not enabled");
  const change=this.#effort.rest(request,region,at);
  const profile=this.#config.effort.find(p=>p.actor===request.actor),causes=change.prior===null?[]:[change.prior];
  if(request.phase==="start"&&profile.restSites){
   const site=restTerms(profile,region);
   if(site.condition){const result=inspectConditions(this.#world,[{region,id:site.condition,value:true}],before);if(!result.available)throw Error("Local rest site unavailable");causes.push(...result.causes);}
  }
  if(profile.scheduled&&request.phase!=="start"){
   const interruption=this.#restInterruption(request.actor,request.start,before);
   if(request.phase==="interrupt"){
    if(interruption===null)throw Error("Rest interruption requires actual discontinuity");
    causes.push(interruption);
   }else if(interruption!==null)throw Error("Interrupted rest cannot recover effort");
  }
  if(request.phase==="start"&&profile.scheduled){
   this.#verifyRestChoice(request,profile,region,at,before,change);
   causes.push(request.decision);
  }else if(request.decision!==undefined)throw Error("Unexpected scheduled rest decision");
  if(request.phase==="start"&&profile.valuation){
   if(!request.valuation)throw Error("Missing rest valuation proof");
   if(request.valuation.snapshot?.timeline?.effort?.metric!==profile.metric)throw Error("Rest effort metric mismatch");
   causes.push(...verifyRestValuation({definition:profile.valuation,proof:request.valuation,actor:request.actor,subject,at,before,duration:profile.restDuration,recovery:profile.restRecovery,effortState:this.#effort.state(request.actor,at)}));
  }else if(request.valuation!==undefined)throw Error("Unexpected rest valuation proof");
  return {evidence:{version:1,source:this.#config.source,request:structuredClone(request),change},causes:unique(causes).sort(cmp)};
 }
 #applyRest(e){
  const p=e.evidence;if(e.kind!=="activity"||p?.version!==1||p.source!==this.#config.source)throw Error("Invalid rest journal");
  this.#participants(e,[p.request.actor]);
  const plan=this.#restPlan(p.request,e.region,e.at,e.id,this.#subject(e.template,e.state));
  const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
  if(!same(p,plan.evidence)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Rest replay mismatch");
  this.#effort.apply(plan.evidence.change,e.id);
 }
 // Only the immediately preceding committed selection can be charged.
 // Reconstruct the selected cost from the ranked input, never caller data.
 #choicePlan(actor,decision,at,before){
  if(!this.#effort||!Number.isSafeInteger(decision)||decision<1||decision!==before-1)throw Error("Invalid effort decision frontier");
  const e=this.#world.events(decision-1,1)[0],d=e?.evidence?.cognitiveChoice;
  if(e?.id!==decision||e.at!==at||e.kind!=="activity"||!e.assessment||e.activityId!=="shared.cognitive-choice.v1"||
     e.template!=="human"||e.count!==1n||e.ranges.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||
     d?.version!==1||d.actor!==actor||d.at!==at||d.input.actor!==actor||d.input.opening.at!==at||
     d.input.opening.quantities.effort!==this.#effort.state(actor,at).available)throw Error("Invalid actor effort choice");
  const ranking=rankIndividualChoices(d.input),winner=ranking.candidates.find(c=>c.id===ranking.selected);
  if(scheduled(d.selectedOperation)||!winner||!exactTerms(ranking,d.decision)||!d.offers.some(o=>o.id===ranking.selected&&o.operation===d.selectedOperation))throw Error("Invalid effort choice ranking");
  const change=this.#effort.spend(actor,winner.costs.effort,at);
  return {evidence:{version:1,source:this.#config.source,decision,change},causes:change.prior===null?[decision]:[change.prior,decision]};
 }
 #applyChoiceEffort(e){
  const actor=e.evidence?.change?.actor;
  this.#participants(e,[actor]);
  const plan=this.#choicePlan(actor,e.evidence.decision,e.at,e.id);
  if(!exactTerms(e.evidence,plan.evidence)||!exactTerms(e.causes,plan.causes))throw Error("Invalid effort debit replay");
  this.#effort.apply(plan.evidence.change,e.id);
 }
 chargeChoiceEffort({actor,decision,expectedRevision}){
  const w=this.#world;
  if(w.revision!==expectedRevision)throw Error("Stale effort choice");
  this.#sync();
  const p=w.locate(actor);
  if(p.template!=="human"||!eligible.includes(p.state))throw Error("Invalid effort individual");
  const plan=this.#choicePlan(actor,decision,w.time,w.eventCount+1);
  const e=w.recordParticipation({expectedRevision,region:p.region,activityId:choiceEffort,template:p.template,state:p.state,
   ranges:[{start:actor,end:actor+1n}],reason:"Effort expended on selected operation",...plan});
  this.#sync();return e;
 }
 canFundActivity(actor,legs,shifts){
  if(!this.#effort?.scheduled)return true;
  this.#sync();return this.#effort.canFund(actor,legs,shifts,this.#world.time);
 }
 effortState(actor){this.#sync();if(!this.#effort)throw Error("Effort not enabled");return this.#effort.state(integer(actor),this.#world.time)}
 rest(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale rest");
  this.#sync();const actor=request?.actor,p=w.locate(actor);
  if(p.template!=="human"||!eligible.includes(p.state))throw Error("Invalid resting individual");
  const plan=this.#restPlan(request,p.region,w.time,w.eventCount+1,this.#subject(p.template,p.state));
  const e=w.recordParticipation({expectedRevision,region:p.region,activityId:restActivity,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Individual "+(request.phase==="start"?"commits to rest":request.phase==="interrupt"?"ends interrupted rest":"completes rest"),causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,due:plan.evidence.change.due};
 }
 productionEstimate(actor,recipe){this.#sync();if(!this.#production)throw Error("Physical production not enabled");return this.#production.estimate(integer(actor),recipe,this.#world.time)}
 productionState(actor){this.#sync();if(!this.#production)throw Error("Physical production not enabled");return this.#production.state(integer(actor),this.#world.time)}
 previewProduction(request){
  this.#sync();const w=this.#world,person=w.locate(request.actor);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid productive individual");
  return structuredClone(this.#productionPlan(request,person.region,w.time,w.eventCount+1,this.#subject(person.template,person.state),true).evidence);
 }
 producePhysical(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale physical production");
  this.#sync();const actor=request?.actor,person=w.locate(actor);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid productive individual");
  const plan=this.#productionPlan(request,person.region,w.time,w.eventCount+1,this.#subject(person.template,person.state));
  const e=plan.resources.length?w.commitInteraction({expectedRevision,region:person.region,interactionId:startActivity,batches:1n,roles:[{id:"worker",template:"human",state:person.state,count:1n,ranges:[{start:actor,end:actor+1n}]}],costs:plan.resources.map(x=>({region:x.region,id:x.id,unit:x.unit,amount:x.debit})),reason:"Individual commits finite environmental material to productive work",causes:plan.causes,evidence:plan.evidence}):w.recordParticipation({expectedRevision,region:person.region,activityId:request.phase==="start"?startActivity:finishActivity,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],reason:request.phase==="start"?"Individual begins productive transformation and consumes inputs":"Individual completes productive transformation and receives output",causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,due:plan.evidence.due,postings:structuredClone(plan.evidence.postings)};
 }
 #physicalConsumptionPlan(request){
  plain(request,["actor","account","quantity","assent"]);const actor=integer(request.actor),quantity=integer(request.quantity),a=this.#lookup(request.account),binding=this.#config.consumables?.find(x=>x.unit===a.unit);
  if(!binding||request.assent!==true||actor<0n||quantity<=0n||a.owner.kind!=="individual"||a.owner.id!==String(actor)||!a.signers.includes(actor)||a.balance<quantity)throw Error("Invalid physical consumption request");
  const b=this.#lookup(binding.boundary);if(b.balance+quantity>0n)throw Error("Physical consumption exceeds boundary quantity");
  const change=this.#custody.consume(a.id,actor,quantity,id=>this.#lookup(id));
  const postings=[{account:a.id,unit:a.unit,signer:actor,delta:-quantity,before:a.balance,after:a.balance-quantity},{account:b.id,unit:b.unit,signer:actor,delta:quantity,before:b.balance,after:b.balance+quantity}].sort((a,b)=>cmp(a.account,b.account));
  return {change,causes:unique([a.lastEvent,b.lastEvent,change.prior].filter(Number.isSafeInteger)).sort(cmp),evidence:{version:1,source:this.#config.source,request:{actor,account:a.id,quantity,assent:true},postings,custody:{asset:change.asset,lots:change.lots,prior:change.prior}}};
 }
 #applyPhysicalConsumption(e){
  const p=e.evidence;if(e.kind!=="activity"||p?.version!==1||p.source!==this.#config.source)throw Error("Invalid physical consumption journal");
  this.#participants(e,[p.request.actor]);const plan=this.#physicalConsumptionPlan(p.request);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,plan.evidence)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Physical consumption replay mismatch");
  for(const x of plan.evidence.postings)this.#writePosting(x,e.id);
  this.#custody.applyTrade([plan.change],e.id);
 }
 consumePhysical(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale physical consumption");
  this.#sync();const actor=integer(request?.actor),person=w.locate(actor);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid consuming individual");
  const plan=this.#physicalConsumptionPlan(request);
  const e=w.recordParticipation({expectedRevision,region:person.region,activityId:consumptionMechanism,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Individual consumes owned and physically held resource",causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,postings:structuredClone(plan.evidence.postings)};
 }
 serviceContract(id){this.#sync();if(!this.#services)throw Error("Service contracts not enabled");return this.#services.state(id)}
 obligation(id){this.#sync();if(!this.#deferred)throw Error("Deferred payment profile not enabled");return this.#deferred.state(id)}
 // Authoritative earned-and-unsettled obligations of one service contract (outstanding, including partially
 // settled), in issue order. Cost is proportional to the open obligations of that contract, not to history.
 openServiceObligations(contract){this.#sync();if(!this.#deferred||!this.#services)throw Error("Service obligations not enabled");this.#services.state(contract);return this.#deferred.open("service:"+contract)}
 openObligationIndexSize(){this.#sync();if(!this.#deferred)throw Error("Deferred payment profile not enabled");return this.#deferred.openIndexSize()}
 custodyState(asset){this.#sync();if(!this.#custody)throw Error("Custody profile not enabled");return this.#custody.state(asset,id=>this.#lookup(id))}
 // Present-only authoritative location view, not a perception or load limit.
 custodyLocations(asset){this.#sync();if(!this.#custody)throw Error("Custody profile not enabled");return this.#custody.locatedState(asset,id=>this.#lookup(id),this.#world)}
 account(id){this.#sync();return structuredClone(this.#lookup(id))}
 stats(){
  this.#sync();const totals=new Map(),poolStats=new Map();
  for(const p of this.#pools.values()){
   const credited=this.#creditTotal(p),t=totals.get(p.unit)??{unit:p.unit,held:0n,boundary:0n};t.held+=p.total+credited;totals.set(p.unit,t);
   poolStats.set(p.id,{id:p.id,unit:p.unit,identities:p.members?rangeCount(p.members):p.layout?rangeCount(p.layout.adults)+rangeCount(p.layout.minors):p.end-p.start,...(p.layout?{households:p.layout.households,home:p.layout.home}:{}),opening:p.total,unmaterialized:p.total,balance:p.total+credited,materialized:0,...(this.#config.distributions?{credited:this.#creditTotal(p,p.start,p.end,1)}: {}),...(this.#config.collections?{debited:-this.#creditTotal(p,p.start,p.end,-1)}:{})});
  }
  for(const a of this.#accounts.values()){
   const t=totals.get(a.unit)??{unit:a.unit,held:0n,boundary:0n};
   if(a.owner.kind==="boundary")t.boundary+=a.balance;
   else if(a.allocation){const p=poolStats.get(a.allocation.pool);p.unmaterialized-=a.opening;p.balance+=a.balance-a.opening;p.materialized++;t.held+=a.balance-a.opening}
   else t.held+=a.balance;totals.set(a.unit,t)
  }
  return {source:this.#config.source,accounts:this.#accounts.size,...(this.#pools.size?{pools:[...poolStats.values()]}:{}),transactions:this.#transactions,...(this.#config.settlement?{attempts:this.#attempts,refused:this.#refused,infeasible:this.#infeasible}:{}),...(this.#custody?{touchedCustodyAssets:this.#custody.touched}:{}),...(this.#deferred?{obligations:this.#deferred.stats()}:{}),...(this.#services?{services:this.#services.stats()}:{}),units:[...totals.values()].sort((a,b)=>cmp(a.unit,b.unit))};
 }
 // Trusted in-process command. The caller supplies actual individuals, and
 // the adapter must validate present authority beyond the authored grants.
 commit(request,{expectedRevision,authorize}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale economic transaction");
  if(this.#config.settlement)throw Error("Settlement-enabled profile requires a tender offer");
  plain(request,["actors","postings","purpose"]);if(!validId(request.purpose)||typeof authorize!=="function"||!Array.isArray(request.actors))throw Error("Economic transaction requires explicit authorization");
  this.#sync();const actors=request.actors.map(integer).sort(cmp),plan=this.#plan(request.postings,actors);
  const people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Economic actors must be eligible and co-located");
  for(const p of plan.postings){const a=this.#lookup(p.account);if(authorize({account:structuredClone(a),signer:p.signer,delta:p.delta})!==true)throw Error("Economic signer lacks current authority")}
  const evidence={version:1,source:this.#config.source,purpose:request.purpose,actors,postings:plan.postings},common={expectedRevision,region,reason:"Individuals authorize a balanced economic exchange",causes:plan.causes,evidence};
  const ranges=id=>[{start:id,end:id+1n}];
  const event=actors.length===1?w.recordParticipation({...common,activityId:mechanism,template:"human",state:people[0].state,ranges:ranges(actors[0])}):w.commitInteraction({...common,interactionId:mechanism,batches:1n,observation:true,roles:people.map((e,i)=>({id:"signer."+i,template:"human",state:e.state,count:1n,ranges:ranges(actors[i])}))});
  this.#sync();return {eventId:event.id,postings:structuredClone(plan.postings)};
 }
 // Physical movement is a separate attributed occurrence, not a title transfer.
 moveCustody(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale custody movement");
  if(!this.#custody)throw Error("Custody profile not enabled");
  this.#sync();const actor=integer(request?.actor),person=w.locate(actor),region=person.region;
  const plan=this.#custody.plan(request,region,id=>this.#lookup(id)),actors=plan.actors,people=actors.map(id=>w.locate(id));
  if(people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Custody actors must be eligible and co-located");
  const evidence={version:1,source:this.#config.source,actors,request:plan.request,plan},causes=plan.prior===null?[]:[plan.prior],common={expectedRevision,region,reason:"Individuals move physical custody without transferring title",causes,evidence};
  const ranges=id=>[{start:id,end:id+1n}];
  const event=actors.length===1?w.recordParticipation({...common,activityId:custodyMechanism,template:"human",state:person.state,ranges:ranges(actor)}):w.commitInteraction({...common,interactionId:custodyMechanism,batches:1n,observation:true,roles:people.map((e,i)=>({id:"custodian."+i,template:"human",state:e.state,count:1n,ranges:ranges(actors[i])}))});
  this.#sync();return {eventId:event.id,asset:this.custodyState(plan.request.asset)};
 }
 // Present a signed mandate. The exact creditor participates; the absent
 // debtor is an obligation party and original signer, not a new participant.
 presentPayment(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale payment presentation");
  if(!this.#deferred)throw Error("Deferred payment profile not enabled");
  this.#sync();const actor=integer(request?.actor),person=w.locate(actor),region=person.region;
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid presenting individual");
  const plan=this.#deferred.plan(request,{region,at:w.time,account:id=>this.#lookup(id),readCondition:(r,id)=>w.condition(r,id),custody:a=>this.#custody.state(a,id=>this.#lookup(id))});
  const o=this.#deferred.state(plan.request.id),postings=plan.outcome==="cleared"?this.#plan(plan.postings,[o.debtor,o.creditor].sort(cmp)).postings:[];
  const evidence={version:1,source:this.#config.source,actors:[actor],request:plan.request,plan,postings};
  const e=w.recordParticipation({expectedRevision,region,activityId:clearingMechanism,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],reason:plan.outcome==="cleared"?"Individual presents and clears signed payment":"Individual presents payment that remains unpaid",causes:plan.causes,evidence});
  this.#sync();return {eventId:e.id,outcome:plan.outcome,issues:structuredClone(plan.issues),postings:structuredClone(postings),obligation:this.obligation(o.id)};
 }
 // Explicit alternative tender reduces a named obligation, without
 // asserting an automatic conversion between its unit and tender units.
 repay(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale obligation repayment");
  if(!this.#deferred)throw Error("Deferred payment profile not enabled");
  this.#sync();const o=this.#deferred.state(request?.id),actors=[typeof o.debtor==="bigint"?o.debtor:integer(request.offer?.buyer),o.creditor].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Repayment actors must be eligible and co-located");
  const result=this.#repaymentPlan(request,region,w.time,(r,id)=>w.condition(r,id),actor=>{const e=people[actors.indexOf(actor)];return this.#subject(e.template,e.state)},w.eventCount+1);
  const event=w.commitInteraction({expectedRevision,region,interactionId:repaymentMechanism,batches:1n,observation:true,roles:people.map((e,i)=>({id:"party."+i,template:"human",state:e.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:result.evidence.change.applied?"Individuals agree alternative tender reduces debt":"Proposed repayment does not settle",causes:result.causes,evidence:result.evidence});
  this.#sync();return {eventId:event.id,outcome:result.evidence.outcome,issues:structuredClone(result.evidence.issues),change:structuredClone(result.evidence.change),postings:structuredClone(result.evidence.postings),obligation:this.obligation(o.id)};
 }
 // An agreement is an actual bilateral occurrence, never an institutional
 // decision. A configured rate applies to later qualifying service events.
 agreeRecurring(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale recurring agreement");if(!this.#recurring)throw Error("Recurring agreements not enabled");
  this.#sync();const c=this.#recurring.agree(request,{id:w.eventCount+1,at:w.time,region:w.locate(request.debtor).region}),actors=[c.debtor,c.creditor].sort(cmp),people=actors.map(id=>w.locate(id));
  if(people.some(p=>p.template!=="human"||!eligible.includes(p.state)||p.region!==c.region))throw Error("Recurring parties must be eligible and co-located");
  const e=w.commitInteraction({expectedRevision,region:c.region,interactionId:recurringAgreementMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:"Individuals accept fixed scheduled financial obligations",evidence:{version:1,source:this.#config.source,actors,request:structuredClone(request),agreement:c}});
  this.#sync();return {eventId:e.id,agreement:this.recurringAgreement(e.id)};
 }
 recognizeRecurring(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale recurring installment");if(!this.#recurring)throw Error("Recurring agreements not enabled");
  this.#sync();const p=this.#recurring.recognize(request,{id:w.eventCount+1,at:w.time}),actor=p.request.creditor,person=w.locate(actor);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid recurring creditor");
  const e=w.recordParticipation({expectedRevision,region:person.region,activityId:recurringDueMechanism,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Creditor recognizes due installment under prior agreement",causes:p.causes,evidence:{version:1,source:this.#config.source,actors:[actor],request:p.request,obligation:p.obligation}});
  this.#sync();return {eventId:e.id,obligation:this.obligation(p.obligation.id)};
 }
 recurringAgreement(id){this.#sync();if(!this.#recurring)throw Error("Recurring agreements not enabled");return this.#recurring.state(id)}
 recurringExposure(id,through){this.#sync();if(!this.#recurring)throw Error("Recurring agreements not enabled");return this.#recurring.exposure(id,through,id=>this.#deferred.state(id))}
 agreeService(request,{expectedRevision,basis}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale service agreement");
  if(!this.#services)throw Error("Service contracts not enabled");
  this.#sync();const debtor=integer(request?.debtor),worker=integer(request?.worker),actors=[debtor,worker].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(debtor===worker||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Service parties must be eligible and co-located");
  const contract=this.#services.agree(request,{id:w.eventCount+1,at:w.time,region});
  const authority=contract.representative===undefined?null:this.#authority(contract.grant,contract.debtor.id,debtor,region,"service-agreement",w.eventCount+1,(r,id)=>w.condition(r,id));
  const normalized={policy:contract.policy,debtor,worker,duration:contract.until-contract.openedAt,debtorAssent:true,workerAssent:true,...(authority?{organization:authority.organization,grant:authority.grant}:{})};
  const e=w.commitInteraction({expectedRevision,region,interactionId:agreementMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:"Individuals agree compensation for qualifying future service",causes:unique([...(authority?.causes??[]),...this.#serviceAgreementBasis(basis,actors,region,w.time,w.eventCount+1)]).sort(cmp),evidence:{version:1,source:this.#config.source,actors,request:normalized,contract,...(basis===undefined?{}:{basis}),...(authority?{authority}:{})}});
  this.#sync();return {eventId:e.id,contract:this.serviceContract(e.id)};
 }
 // Actual local unilateral notice under explicitly agreed personal-service
 // policy. Worker participation is receipt, not assent to dismissal.
 terminateService(request,{expectedRevision}={}){
  const w=this.#world;
  if(expectedRevision!==w.revision||!this.#services)throw Error("Stale or unavailable service termination");
  this.#sync();
  const actor=integer(request?.actor),person=w.locate(actor),plan=this.#services.terminate(request,{id:w.eventCount+1,at:w.time,region:person.region});
  this.#checkTerminationAuthorization(plan);
  const actors=[actor,plan.termination.worker].sort(cmp),people=actors.map(a=>w.locate(a));
  if(people.some(p=>p.template!=="human"||!eligible.includes(p.state)||p.region!==person.region))throw Error("Service termination notice requires eligible co-located parties");
  const e=w.commitInteraction({expectedRevision,region:person.region,interactionId:terminationMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:"Authorized employer delivers local service termination notice",causes:plan.causes,evidence:{version:1,source:this.#config.source,actors,request:plan.request,termination:plan.termination}});
  this.#sync();return {eventId:e.id,contract:this.serviceContract(plan.request.contract)};
 }
 // Explicit recognition of already performed service. Only the claimant
 // participates in this record; the actual service and prior agreement
 // supply evidence, and no new work or debtor attendance is fabricated.
 recognizeService(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale service recognition");
  if(!this.#services)throw Error("Service contracts not enabled");
  this.#sync();const worker=integer(request?.worker),person=w.locate(worker);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid service claimant");
  const plan=this.#services.earn(request,{id:w.eventCount+1,at:w.time,event:id=>w.events(id-1,1)[0]});
  const e=w.recordParticipation({expectedRevision,region:person.region,activityId:earnMechanism,template:"human",state:person.state,ranges:[{start:worker,end:worker+1n}],reason:"Individual recognizes compensation for committed service",causes:plan.causes,evidence:{version:1,source:this.#config.source,actors:[worker],request:plan.request,obligation:plan.obligation}});
  this.#sync();return {eventId:e.id,obligation:this.obligation(e.id)};
 }
 // Resolve an actual bilateral proposal. Neither rejection nor physical
 // infeasibility changes balances. Attempts are exact observed encounters.
 #arrangedPlan(request,region,at,before){
  plain(request,["arrangement","stage","appraisals","from","to"]);
  if(!this.#arrangements)throw Error("Arranged exchange not enabled");
  const row=this.#arrangements.before(request.arrangement,before);
  const causes=verifyTransferAppraisals(this.#world,row,request.stage,request.appraisals,{at,region,before});
  const prior=this.#arrangedTransfers.get(row.id)??{},advance=request.stage==="advance";
  if(prior[request.stage]!==undefined||!advance&&prior.advance!==row.advanceEvent)throw Error("Duplicate or unmatched arranged transfer");
  const lot=row.terms.exchange[request.stage],sender=advance?row.proposer:row.recipient,recipient=advance?row.recipient:row.proposer;
  const a=this.#lookup(request.from),b=this.#lookup(request.to),unit=this.#config.settlement.units.find(u=>u.unit===lot.unit);
  if(unit?.form!=="physical"||a.owner.kind!=="individual"||a.owner.id!==String(sender)||b.owner.kind!=="individual"||b.owner.id!==String(recipient)||a.unit!==lot.unit||b.unit!==lot.unit)throw Error("Arranged transfer exact parties or unit mismatch");
  const actors=[sender,recipient].sort(cmp),leg={from:a.id,to:b.id,amount:lot.quantity};
  if(advance){
   const x=row.terms.exchange,recipe=this.#config.production?.find(r=>r.actor===recipient&&r.region===region&&r.inputs.length===1&&r.outputs.length===1&&this.#lookup(r.inputs[0].account).unit===x.advance.unit&&r.inputs[0].quantity===x.advance.quantity&&this.#lookup(r.outputs[0].account).unit===x.return.unit&&r.outputs[0].quantity>=x.return.quantity);
   if(!recipe)throw Error("Missing funded production recipe");
   for(const id of request.appraisals){
    const e=this.#world.events(id-1,1)[0],p=e.evidence.arrangedTransferAppraisal,actor=p.actor,role=actor===sender?"advancer":"producer",definition=this.#config.settlement.acceptance.find(q=>q.actor===actor)?.valuation;
    const proofRecipe=role==="producer"?{id:recipe.id,input:x.advance,output:{unit:x.return.unit,quantity:recipe.outputs[0].quantity},duration:recipe.duration}:null;
    const proofCauses=verifySupplyAdvance({definition,proof:p.basis,actor,subject:this.#subject(e.template,e.state),at,before:id,terms:row.terms,role,recipe:proofRecipe});
    if(proofCauses.some(c=>!e.causes.includes(c)))throw Error("Missing supply advance appraisal evidence");
    causes.push(...proofCauses);
   }
  }
  const custody=this.#custody.check({unit,from:a.id,to:b.id,sender,recipient,amount:lot.quantity},id=>this.#lookup(id));
  if(a.balance<lot.quantity||!custody.available)throw Error("Arranged transfer physical tender unavailable");
  const postings=this.#plan([{account:a.id,delta:-lot.quantity,signer:sender},{account:b.id,delta:lot.quantity,signer:recipient}],actors);
  const evidence={version:1,source:this.#config.source,purpose:"arranged-"+request.stage,actors,arrangement:row.id,agreement:row.agreementEvent,stage:request.stage,...(advance?{}:{advance:row.advanceEvent}),request:{arrangement:row.id,stage:request.stage,appraisals:[...request.appraisals].sort(cmp),from:a.id,to:b.id},leg,custody,postings:postings.postings};
  return {evidence,causes:unique([...causes,...postings.causes,...custody.assets.map(x=>x.lastEvent)].filter(Number.isSafeInteger)).sort(cmp),changes:this.#custody.trade([leg],id=>this.#lookup(id))};
 }
 #applyArrangedTransfer(e){
  if(e.kind!=="interaction"||!e.observation||e.batches!==1n||e.resources.length||e.effects.length||e.created.length)throw Error("Invalid arranged transfer journal");
  const p=e.evidence,plan=this.#arrangedPlan(p.request,e.region,e.at,e.id);
  this.#participants(e,plan.evidence.actors);
  if(!exactTerms(plan.evidence,p)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Arranged transfer replay mismatch");
  for(const x of p.postings)this.#writePosting(x,e.id);
  this.#custody.applyTrade(plan.changes,e.id);
  this.#arrangedTransfers.set(p.arrangement,{...this.#arrangedTransfers.get(p.arrangement),[p.stage]:e.id});
  this.#transactions++;
 }
 arrangedTransferState(id){this.#sync();return structuredClone(this.#arrangedTransfers.get(id)??{});}
 performArrangedTransfer(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale arranged transfer");
  this.#sync();const row=this.#arrangements?.get(request?.arrangement);
  if(!row)throw Error("Unknown arranged transfer");
  const actors=[row.proposer,row.recipient].sort(cmp),people=actors.map(a=>w.locate(a)),region=people[0].region;
  if(people.some(p=>p.template!=="human"||!eligible.includes(p.state)||p.region!==region))throw Error("Arranged transfer requires eligible co-located parties");
  const plan=this.#arrangedPlan(request,region,w.time,w.eventCount+1);
  const e=w.commitInteraction({expectedRevision,region,interactionId:arrangedTransfer,batches:1n,observation:true,roles:people.map((p,i)=>({id:"signer."+i,template:p.template,state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:"Individuals perform exact agreed physical "+request.stage,causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,stage:request.stage,postings:structuredClone(plan.evidence.postings)};
 }
 settle(request,{expectedRevision,negotiation:negotiationLink}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale economic settlement");
  if(!this.#config.settlement)throw Error("Settlement profile not enabled");
  this.#sync();const buyer=integer(request?.buyer),seller=integer(request?.seller),actors=[buyer,seller].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(buyer===seller||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Trade actors must be distinct eligible and co-located");
  const plan=planSettlement(this.#config.settlement,request,id=>this.#lookup(id),region,(r,id)=>w.condition(r,id),actor=>{const e=people[actors.indexOf(actor)];return this.#subject(e.template,e.state)},w.time,this.#custody?x=>this.#custody.check(x,id=>this.#lookup(id)):undefined,this.#deferred?id=>this.#deferred.documentEvent(id):undefined);
  if(plan.valuationCauses.some(id=>id>w.eventCount))throw Error("Unknown prospective valuation causal predecessor");
  const negotiation=this.#negotiation(negotiationLink,request,region,w.time,w.eventCount+1);
  const postings=["settled","issued"].includes(plan.outcome)?this.#plan(plan.postings,actors).postings:[];
  const obligation=plan.outcome==="issued"?this.#deferred.issue(plan.deferredLeg,{id:w.eventCount+1,at:w.time,account:id=>this.#lookup(id)}):null;
  if(postings.length&&this.#custody)this.#custody.trade(plan.legs,id=>this.#lookup(id));
  if(obligation)this.#custody.documentHandoff(obligation.document,obligation.debtor,obligation.creditor,id=>this.#lookup(id));
  const offer={buyer,seller,purpose:plan.purpose,legs:plan.legs,assessments:plan.assessments,...(plan.bundleAssessments.length?{bundleAssessments:plan.bundleAssessments}:{}),...(plan.valuationAssessments.length?{valuationAssessments:plan.valuationAssessments}:{})};
  const evidence={version:1,source:this.#config.source,purpose:plan.purpose,actors,offer,decisions:plan.decisions,checks:plan.checks,issues:plan.issues,outcome:plan.outcome,postings,...(negotiation?{negotiation:negotiation.link}:{}),...(obligation?{obligation}:{}),...(plan.methodEvidence.length?{methodEvidence:plan.methodEvidence}:{}),...(plan.custodyEvidence.length?{custodyEvidence:plan.custodyEvidence}:{})};
  const event=w.commitInteraction({expectedRevision,region,interactionId:tradeMechanism,batches:1n,observation:true,roles:people.map((e,i)=>({id:"signer."+i,template:"human",state:e.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:plan.outcome==="settled"?"Individuals settle reciprocal tender":plan.outcome==="issued"?"Individuals exchange goods for signed deferred payment":plan.outcome==="refused"?"Individual refuses offered tender":"Proposed tender cannot settle",causes:unique([...this.#tradeCauses(plan),...(negotiation?.causes??[])]).sort(cmp),evidence});
  this.#sync();return {eventId:event.id,outcome:plan.outcome,feasible:plan.feasible,accepted:plan.accepted,issues:structuredClone(plan.issues),decisions:structuredClone(plan.decisions),postings:structuredClone(postings),...(obligation?{obligation:this.obligation(event.id)}:{}),...(plan.methodEvidence.length?{methodEvidence:structuredClone(plan.methodEvidence)}:{}),...(plan.custodyEvidence.length?{custodyEvidence:structuredClone(plan.custodyEvidence)}:{})};
 }
}
export {EconomicLedger,normalizeEconomy};
