// H6I-B1: exact sparse quantity accounting, independent of geography and host.
// Opening balances are authored commitments against explicit boundary accounts.
// A quantity account is not physical title, possession, or an autonomous agent.
import {normalizeSettlement,planSettlement} from "./settlement.mjs";
import {AssetCustody} from "./asset-custody.mjs";
import {DeferredPayments} from "./deferred-payment.mjs";
import {ServiceContracts} from "./service-contracts.mjs";
import {proveEconomicAuthority} from "./economic-authority.mjs";
const mechanism="economy.exchange.v1",tradeMechanism="economy.settlement.v1",custodyMechanism="economy.custody.v1",clearingMechanism="economy.clearing.v1",repaymentMechanism="economy.repayment.v1",agreementMechanism="economy.service-agreement.v1",earnMechanism="economy.service-earned.v1",merchantMechanism="economy.merchant-checkout.v1",deliveryMechanism="economy.merchant-delivery.v1",eligible=["susceptible","resistant","incubating"];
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
// Stable dyadic disaggregation: every interval splits a conserved integer
// total. A domain-separated hash chooses bounded imbalance, never query order.
// No floating point, mutable random stream, or per-person baseline objects.
const poolAlgorithm="he.asset-pool.dyadic.v1",householdAlgorithm="he.asset-pool.household.v1",poolPrefix="pool:";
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
function poolCoordinate(p,actor){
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
  plain(p,["id","unit","start","end","total","seed","skew","source","algorithm","layout"]);
  const start=integer(p.start),end=integer(p.end),total=integer(p.total),algorithm=p.layout===undefined?poolAlgorithm:householdAlgorithm;
  if(typeof p.id!=="string"||!/^[A-Za-z0-9._-]{1,100}$/.test(p.id)||ids.has(p.id)||!validId(p.unit)||!validId(p.seed)||!validId(p.source)||start<0n||end<=start||end>18446744073709551616n||total<0n||!Number.isSafeInteger(p.skew)||p.skew<0||p.skew>5000||p.algorithm!==undefined&&p.algorithm!==algorithm||p.layout!==undefined&&start!==0n)throw Error("Invalid asset pool allocation");
  ids.add(p.id);return {id:p.id,unit:p.unit,start,end,total,seed:p.seed,skew:p.skew,source:p.source,algorithm,...(p.layout===undefined?{}:{layout:normalizeLayout(p.layout,end)})};
 }).sort((a,b)=>cmp(a.id,b.id));
}
function hash64(parts){
 let h=14695981039346656037n;
 for(const ch of JSON.stringify(parts)){h^=BigInt(ch.codePointAt(0));h=BigInt.asUintN(64,h*1099511628211n)}
 return h;
}
function poolAllocation(p,start,end){
 if(start<p.start||end>p.end||end<start)throw Error("Invalid asset pool range");
 if(start===end)return 0n;
 function sum(lo,hi,n){
  if(end<=lo||start>=hi)return 0n;
  if(start<=lo&&hi<=end)return n;
  const mid=(lo+hi)/2n,base=n*(mid-lo)/(hi-lo),other=n-base;
  const signed=hash64(p.layout?[p.algorithm,p.seed,p.layout.home,p.layout.correlation,String(lo),String(hi)]:[p.algorithm,p.seed,p.id,p.unit,String(lo),String(hi)])%BigInt(2*p.skew+1)-BigInt(p.skew);
  const left=base+(base<other?base:other)*signed/10000n;
  return sum(lo,mid,left)+sum(mid,hi,n-left);
 }
 return sum(p.start,p.end,p.total);
}
function virtualAccount(pools,id){
 if(typeof id!=="string")return null;
 const m=/^pool:([A-Za-z0-9._-]{1,100}):(0|[1-9]\d{0,19})$/.exec(id);if(!m)return null;
 const p=pools.get(m[1]),actor=BigInt(m[2]),coordinate=p?poolCoordinate(p,actor):null;if(!coordinate)return null;
 const total=poolAllocation(p,coordinate.index,coordinate.index+1n),opening=p.layout?total*(coordinate.offset+coordinate.weight)/coordinate.totalWeight-total*coordinate.offset/coordinate.totalWeight:total;
 return {id,owner:{kind:"individual",id:String(actor)},unit:p.unit,opening,signers:[actor],balance:opening,lastEvent:null,allocation:{pool:p.id,algorithm:p.algorithm,source:p.source,...(p.layout?{baselineHousehold:{home:p.layout.home,index:coordinate.index},baselineAge:coordinate.age}:{})}};
}
function normalizeEconomy(raw){
 plain(raw,["version","source","accounts","settlement","pools"]);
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
 return {version:1,source:raw.source,accounts,...(pools.length?{pools}:{}),...(raw.settlement===undefined?{}:{settlement:normalizeSettlement(raw.settlement,accounts,{poolUnits:pools.map(p=>p.unit),resolveAccount:id=>virtualAccount(poolMap,id)})})};
}
class EconomicLedger{
 #world;#config;#accounts=new Map();#pools=new Map();#cursor=0;#transactions=0;#attempts=0;#refused=0;#infeasible=0;#custody=null;#deferred=null;#services=null;
 constructor(world,raw){this.#world=world;this.#config=normalizeEconomy(raw);
 for(const p of this.#config.pools??[])this.#pools.set(p.id,p);
 if(this.#pools.size){
  // Validate human identity coverage using compressed ranges once, not one
  // lookup per citizen. Baseline membership is by identity, not current site.
  const human=[...world.ranges(undefined,undefined,"human")].sort((a,b)=>cmp(a.start,b.start));
  for(const p of this.#pools.values()){
   const ranges=p.layout?[...p.layout.adults,...p.layout.minors]:[{start:p.start,end:p.end}];
   for(const range of ranges){let next=range.start;for(const r of human){if(r.end<=next)continue;if(r.start>next)break;next=r.end;if(next>=range.end)break}
    if(next<range.end||range.end>world.total)throw Error("Asset pool must cover existing human identities");
   }
  }
 }
 for(const x of this.#config.accounts)this.#accounts.set(x.id,{...x,balance:x.opening,lastEvent:null});if(this.#config.settlement?.custody)this.#custody=new AssetCustody(this.#config.settlement);if(this.#config.settlement?.deferred)this.#deferred=new DeferredPayments(this.#config.settlement);if(this.#config.settlement?.deferred?.services)this.#services=new ServiceContracts(this.#config.settlement.deferred.services)}
 get configuration(){return structuredClone(this.#config)}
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
  const causes=this.#tradeCauses(plan);if(causes.some(id=>!e.causes.includes(id)))throw Error("Missing settlement causal predecessor");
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
 #subject(template,state){const definition=this.#world.templates().find(t=>t.id===template);return {template,state,tags:definition?.tags??[]}}
 #tradeCauses(plan){return unique([...plan.deferredCauses,...plan.checks.map(x=>x.lastEvent),...plan.custodyEvidence.flatMap(x=>x.assets.map(a=>a.lastEvent)),...plan.postings.map(p=>this.#lookup(p.account).lastEvent)].filter(Number.isSafeInteger)).sort((a,b)=>a-b)}
 #resolve(id){return this.#accounts.get(id)??virtualAccount(this.#pools,id)}
 #lookup(id){const a=this.#resolve(id);if(!a)throw Error("Unknown economic account");return a}
 #writePosting(x,event){const a=this.#lookup(x.account);a.balance=x.after;a.lastEvent=event;this.#accounts.set(a.id,a)}
 poolRange(id,start,end){
  this.#sync();const p=this.#pools.get(id);if(!p)throw Error("Unknown asset pool");
  start=integer(start??p.start);end=integer(end??p.end);
  const opening=poolAllocation(p,start,end);let delta=0n,materialized=0;
  for(const a of this.#accounts.values())if(a.allocation?.pool===id){const n=poolCoordinate(p,BigInt(a.owner.id))?.index;if(n!==undefined&&n>=start&&n<end){delta+=a.balance-a.opening;materialized++}}
  return {pool:id,unit:p.unit,start,end,opening,balance:opening+delta,materialized,algorithm:p.algorithm,source:p.source,...(p.layout?{axis:"baseline-household",home:p.layout.home}:{})};
 }
 citizenAssets(id){
  this.#sync();const n=integer(id),person=this.#world.locate(n);
  if(person.template!=="human")throw Error("Citizen assets require human identity");
  const accounts=[...this.#accounts.values()].filter(a=>a.owner.kind==="individual"&&a.owner.id===String(n)&&!a.allocation);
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
  const change=this.#deferred.repayment(request.id,request.reduction,plan,representative);
  const postings=change.applied?this.#plan(plan.postings,plan.actors).postings:[];
  const offer={buyer:plan.buyer,seller:plan.seller,purpose:plan.purpose,legs:plan.legs,assessments:plan.assessments,...(plan.bundleAssessments.length?{bundleAssessments:plan.bundleAssessments}:{})};
  const evidence={version:1,source:this.#config.source,actors:plan.actors,request:{id:change.id,reduction:change.requested,offer,debtorAssent:true,...(authority?{grant:authority.grant}:{})},...(authority?{authority}:{}),change,outcome:plan.outcome,issues:plan.issues,checks:plan.checks,decisions:plan.decisions,methodEvidence:plan.methodEvidence,custodyEvidence:plan.custodyEvidence,postings};
  const causes=unique([...this.#tradeCauses(plan),change.prior,...(change.sourceEvents??[]),...(authority?.causes??[])].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  const custodyChanges=change.applied?this.#custody.trade(plan.legs,id=>this.#lookup(id)):[];
  return {evidence,causes,custodyChanges};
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
 #applyAgreement(e){
  const p=e.evidence;if(!this.#services||p?.version!==1||p.source!==this.#config.source||!Array.isArray(p.actors)||e.kind!=="interaction"||!e.observation)throw Error("Invalid service agreement journal");
  this.#participants(e,p.actors);
  const contract=this.#services.agree(p.request,{id:e.id,at:e.at,region:e.region}),actors=[contract.representative??contract.debtor,contract.worker].sort(cmp);
  const authority=contract.representative===undefined?null:this.#authority(contract.grant,contract.debtor.id,contract.representative,e.region,"service-agreement",e.id,(r,id)=>this.#world.conditionBefore(r,id,e.id));
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(actors,p.actors)||!equal(contract,p.contract)||!equal(authority,p.authority??null)||(authority?.causes??[]).some(c=>!e.causes.includes(c)))throw Error("Service agreement replay mismatch");
  this.#services.applyAgreement(contract);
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
  plain(request,["merchant","quantity","offer","buyerAssent","grant"]);
  const s=this.#config.settlement,m=s?.merchants?.find(x=>x.id===request.merchant),amount=integer(request.quantity);
  if(!m||m.region!==region||amount<=0n||request.buyerAssent!==true||request.offer?.legs?.length!==1)throw Error("Invalid merchant checkout or buyer assent");
  const buyer=integer(request.offer.buyer),seller=integer(request.offer.seller),slot=m.collection.find(x=>x.buyer===buyer);
  if(!slot)throw Error("No exact buyer collection binding");
  const organization=m.owner.kind==="organization"?m.owner.id:null,readCondition=(r,id)=>this.#world.conditionBefore(r,id,before);
  if(organization===null&&(m.owner.id!==String(seller)||request.grant!==undefined))throw Error("Invalid individual merchant authority");
  const authority=organization===null?null:this.#authority(request.grant,organization,seller,region,"sale",before,readCondition);
  const pay=request.offer.legs[0],from=this.#lookup(pay.from),to=this.#lookup(pay.to),price=m.prices.find(x=>x.unit===from.unit);
  if(!price||integer(pay.amount)!==price.perLot*amount||to.owner.kind!==m.owner.kind||to.owner.id!==m.owner.id)throw Error("Tender does not match merchant quote or owner");
  const plan=planSettlement(s,request.offer,id=>this.#lookup(id),region,readCondition,subjectFor,tick,x=>this.#custody.check(x,id=>this.#lookup(id)),undefined,"merchant",organization);
  const stock=this.#world.resourceBefore(region,m.stock,before),collection=this.#world.resourceBefore(region,slot.stock,before);
  if(!stock||!collection||stock.unit!==m.unit||collection.unit!==m.unit)throw Error("Missing authoritative merchant stock binding");
  const issues=[...plan.issues,...(stock.amount<amount?[{reason:"insufficient-merchant-stock"}]:[])],outcome=issues.length?"infeasible":plan.outcome,settled=outcome==="settled";
  const postings=settled?this.#plan(plan.postings,plan.actors).postings:[],custodyChanges=settled?this.#custody.trade(plan.legs,id=>this.#lookup(id)):[];
  const transfers=settled?[{from:stock.id,to:collection.id,unit:m.unit,amount}]:[];
  const resources=settled?[{region,id:stock.id,unit:m.unit,before:stock.amount,after:stock.amount-amount,debit:amount,credit:0n},{region,id:collection.id,unit:m.unit,before:collection.amount,after:collection.amount+amount,debit:0n,credit:amount}]:[];
  const offer={buyer,seller,purpose:plan.purpose,legs:plan.legs,assessments:plan.assessments,...(plan.bundleAssessments.length?{bundleAssessments:plan.bundleAssessments}:{})};
  const evidence={version:1,source:this.#config.source,actors:plan.actors,request:{merchant:m.id,quantity:amount,offer,buyerAssent:true,...(authority?{grant:authority.grant}:{})},...(authority?{authority}:{}),stock,collection,outcome,issues,decisions:plan.decisions,checks:plan.checks,methodEvidence:plan.methodEvidence,custodyEvidence:plan.custodyEvidence,postings};
  const causes=unique([...this.#tradeCauses(plan),stock.lastEvent,collection.lastEvent,...(authority?.causes??[])].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  return {evidence,causes,transfers,resources,custodyChanges};
 }
 #applyMerchant(e){
  const p=e.evidence;if(p?.version!==1||p.source!==this.#config.source||e.kind!=="interaction"||!e.observation||!Array.isArray(p.actors))throw Error("Invalid merchant journal");
  this.#participants(e,p.actors);
  const result=this.#merchantPlan(p.request,e.region,e.at,e.id,actor=>{const role=e.participants.find(r=>r.ranges[0].start===actor);return this.#subject(role.template,role.state)});
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,result.evidence)||!equal(e.resources,result.resources)||result.causes.some(c=>!e.causes.includes(c)))throw Error("Merchant checkout replay mismatch");
  for(const x of p.postings)this.#writePosting(x,e.id)
  this.#custody.applyTrade(result.custodyChanges,e.id);
  this.#attempts++;if(p.outcome==="settled")this.#transactions++;else if(p.outcome==="refused")this.#refused++;else this.#infeasible++;
 }
 checkout(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale merchant checkout");
  this.#sync();const buyer=integer(request?.offer?.buyer),seller=integer(request?.offer?.seller),actors=[buyer,seller].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(buyer===seller||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Checkout actors must be distinct eligible and co-located");
  const result=this.#merchantPlan(request,region,w.time,w.eventCount+1,actor=>{const e=people[actors.indexOf(actor)];return this.#subject(e.template,e.state)});
  const e=w.commitInteraction({expectedRevision,region,interactionId:merchantMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),localTransfers:result.transfers,reason:result.evidence.outcome==="settled"?"Individuals settle tender and allocate finite merchandise for collection":"Merchant checkout does not settle",causes:result.causes,evidence:result.evidence});
  this.#sync();return {eventId:e.id,outcome:result.evidence.outcome,issues:structuredClone(result.evidence.issues),postings:structuredClone(result.evidence.postings),resources:structuredClone(e.resources)};
 }
 #deliveryRoute(merchant,buyer){
  const m=this.#config.settlement?.merchants?.find(x=>x.id===merchant),slot=m?.collection.find(x=>x.buyer===buyer);
  if(!m||!slot?.delivery)throw Error("No exact buyer delivery binding");
  return {m,slot,route:[{region:m.region,stock:slot.stock,requires:[]},...slot.delivery.stops]};
 }
 #deliveryPlan(request,from,before){
  plain(request,["merchant","buyer","to","quantity"]);
  const buyer=integer(request.buyer),amount=integer(request.quantity),{m,slot,route}=this.#deliveryRoute(request.merchant,buyer),index=route.findIndex(s=>s.region===from),dest=route[index+1];
  if(index<0||!dest||dest.region!==request.to||amount<=0n||amount>slot.delivery.carryLimit)throw Error("Invalid delivery leg or carrying capacity");
  const source=this.#world.resourceBefore(from,route[index].stock,before),target=this.#world.resourceBefore(dest.region,dest.stock,before);
  if(!source||!target||source.unit!==m.unit||target.unit!==m.unit||source.amount<amount)throw Error("Missing or insufficient purchased stock");
  const checks=dest.requires.map(c=>{const actual=this.#world.conditionBefore(c.region,c.id,before);if(!actual||actual.value!==c.value)throw Error("Delivery route unavailable");return {...c,lastEvent:actual.lastEvent}});
  const resources=[{region:source.region,id:source.id,unit:m.unit,before:source.amount,after:source.amount-amount,debit:amount,credit:0n},{region:target.region,id:target.id,unit:m.unit,before:target.amount,after:target.amount+amount,debit:0n,credit:amount}];
  const causes=unique([source.lastEvent,target.lastEvent,...checks.map(c=>c.lastEvent)].filter(Number.isSafeInteger)).sort((a,b)=>a-b);
  return {evidence:{version:1,source:this.#config.source,request:{merchant:m.id,buyer,to:dest.region,quantity:amount},sourceStock:source,targetStock:target,checks},resources,causes,cargo:[{from:source.id,to:target.id,unit:m.unit,amount}]};
 }
 #applyDelivery(e){
  const p=e.evidence;
  if(p?.version!==1||p.source!==this.#config.source||e.kind!=="transfer"||e.template!=="human"||!eligible.includes(e.state)||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==p.request?.buyer||e.ranges[0].end!==p.request.buyer+1n||e.to!==p.request.to)throw Error("Invalid purchased cargo journal");
  const plan=this.#deliveryPlan(p.request,e.from,e.id);
  const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(!equal(p,plan.evidence)||!equal(e.resources,plan.resources)||plan.causes.some(c=>!e.causes.includes(c)))throw Error("Purchased cargo replay mismatch");
 }
 deliveryState(merchant,buyer){
  this.#sync();const {m,slot,route}=this.#deliveryRoute(merchant,integer(buyer));
  return {merchant:m.id,buyer:slot.buyer,unit:m.unit,carryLimit:slot.delivery.carryLimit,location:this.#world.locate(slot.buyer).region,stocks:route.map(s=>{const v=this.#world.resourceBefore(s.region,s.stock);if(!v||v.unit!==m.unit)throw Error("Missing delivery stock");return v})};
 }
 carryPurchase(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale purchased cargo transfer");
  this.#sync();const buyer=integer(request?.buyer),person=w.locate(buyer);
  if(person.template!=="human"||!eligible.includes(person.state))throw Error("Invalid purchased cargo carrier");
  const plan=this.#deliveryPlan(request,person.region,w.eventCount+1);
  const e=w.transferRanges({expectedRevision,from:person.region,to:request.to,template:"human",state:person.state,ranges:[{start:buyer,end:buyer+1n}],movementId:deliveryMechanism,cargo:plan.cargo,reason:"Buyer moves purchased goods along configured route",causes:plan.causes,evidence:plan.evidence});
  this.#sync();return {eventId:e.id,delivery:this.deliveryState(request.merchant,buyer)};
 }
 #sync(){const r=this.#world.mechanismEvents(this.#cursor,[mechanism,tradeMechanism,custodyMechanism,clearingMechanism,repaymentMechanism,agreementMechanism,earnMechanism,merchantMechanism,deliveryMechanism,...(this.#services?.automaticMechanisms??[])]);for(const e of r.events){if(e.interactionId===tradeMechanism)this.#applyTrade(e);else if((e.activityId??e.interactionId)===custodyMechanism)this.#applyCustody(e);else if(e.activityId===clearingMechanism)this.#applyClearing(e);else if(e.interactionId===repaymentMechanism)this.#applyRepayment(e);else if(e.interactionId===agreementMechanism)this.#applyAgreement(e);else if(e.activityId===earnMechanism)this.#applyEarned(e);else if(e.interactionId===merchantMechanism)this.#applyMerchant(e);else if(e.movementId===deliveryMechanism)this.#applyDelivery(e);else if(this.#services?.automaticMechanisms.includes(e.activityId??e.interactionId??e.flowId??e.opportunity?.id)){for(const plan of this.#services.accrue(e))this.#deferred.applyIssue(plan.obligation)}else {if(this.#config.settlement)throw Error("Abstract exchange cannot bypass settlement");this.#apply(e)}this.#cursor=e.id}this.#cursor=r.next}
 serviceContract(id){this.#sync();if(!this.#services)throw Error("Service contracts not enabled");return this.#services.state(id)}
 obligation(id){this.#sync();if(!this.#deferred)throw Error("Deferred payment profile not enabled");return this.#deferred.state(id)}
 custodyState(asset){this.#sync();if(!this.#custody)throw Error("Custody profile not enabled");return this.#custody.state(asset,id=>this.#lookup(id))}
 account(id){this.#sync();return structuredClone(this.#lookup(id))}
 stats(){
  this.#sync();const totals=new Map(),poolStats=new Map();
  for(const p of this.#pools.values()){
   const t=totals.get(p.unit)??{unit:p.unit,held:0n,boundary:0n};t.held+=p.total;totals.set(p.unit,t);
   poolStats.set(p.id,{id:p.id,unit:p.unit,identities:p.layout?rangeCount(p.layout.adults)+rangeCount(p.layout.minors):p.end-p.start,...(p.layout?{households:p.layout.households,home:p.layout.home}:{}),opening:p.total,unmaterialized:p.total,balance:p.total,materialized:0});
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
 agreeService(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale service agreement");
  if(!this.#services)throw Error("Service contracts not enabled");
  this.#sync();const debtor=integer(request?.debtor),worker=integer(request?.worker),actors=[debtor,worker].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(debtor===worker||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Service parties must be eligible and co-located");
  const contract=this.#services.agree(request,{id:w.eventCount+1,at:w.time,region});
  const authority=contract.representative===undefined?null:this.#authority(contract.grant,contract.debtor.id,debtor,region,"service-agreement",w.eventCount+1,(r,id)=>w.condition(r,id));
  const normalized={policy:contract.policy,debtor,worker,duration:contract.until-contract.openedAt,debtorAssent:true,workerAssent:true,...(authority?{organization:authority.organization,grant:authority.grant}:{})};
  const e=w.commitInteraction({expectedRevision,region,interactionId:agreementMechanism,batches:1n,observation:true,roles:people.map((p,i)=>({id:"party."+i,template:"human",state:p.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:"Individuals agree compensation for qualifying future service",causes:authority?.causes??[],evidence:{version:1,source:this.#config.source,actors,request:normalized,contract,...(authority?{authority}:{})}});
  this.#sync();return {eventId:e.id,contract:this.serviceContract(e.id)};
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
 settle(request,{expectedRevision}={}){
  const w=this.#world;if(expectedRevision!==w.revision)throw Error("Stale economic settlement");
  if(!this.#config.settlement)throw Error("Settlement profile not enabled");
  this.#sync();const buyer=integer(request?.buyer),seller=integer(request?.seller),actors=[buyer,seller].sort(cmp),people=actors.map(id=>w.locate(id)),region=people[0].region;
  if(buyer===seller||people.some(e=>e.template!=="human"||!eligible.includes(e.state)||e.region!==region))throw Error("Trade actors must be distinct eligible and co-located");
  const plan=planSettlement(this.#config.settlement,request,id=>this.#lookup(id),region,(r,id)=>w.condition(r,id),actor=>{const e=people[actors.indexOf(actor)];return this.#subject(e.template,e.state)},w.time,this.#custody?x=>this.#custody.check(x,id=>this.#lookup(id)):undefined,this.#deferred?id=>this.#deferred.documentEvent(id):undefined);
  const postings=["settled","issued"].includes(plan.outcome)?this.#plan(plan.postings,actors).postings:[];
  const obligation=plan.outcome==="issued"?this.#deferred.issue(plan.deferredLeg,{id:w.eventCount+1,at:w.time,account:id=>this.#lookup(id)}):null;
  if(postings.length&&this.#custody)this.#custody.trade(plan.legs,id=>this.#lookup(id));
  if(obligation)this.#custody.documentHandoff(obligation.document,obligation.debtor,obligation.creditor,id=>this.#lookup(id));
  const offer={buyer,seller,purpose:plan.purpose,legs:plan.legs,assessments:plan.assessments,...(plan.bundleAssessments.length?{bundleAssessments:plan.bundleAssessments}:{})};
  const evidence={version:1,source:this.#config.source,purpose:plan.purpose,actors,offer,decisions:plan.decisions,checks:plan.checks,issues:plan.issues,outcome:plan.outcome,postings,...(obligation?{obligation}:{}),...(plan.methodEvidence.length?{methodEvidence:plan.methodEvidence}:{}),...(plan.custodyEvidence.length?{custodyEvidence:plan.custodyEvidence}:{})};
  const event=w.commitInteraction({expectedRevision,region,interactionId:tradeMechanism,batches:1n,observation:true,roles:people.map((e,i)=>({id:"signer."+i,template:"human",state:e.state,count:1n,ranges:[{start:actors[i],end:actors[i]+1n}]})),reason:plan.outcome==="settled"?"Individuals settle reciprocal tender":plan.outcome==="issued"?"Individuals exchange goods for signed deferred payment":plan.outcome==="refused"?"Individual refuses offered tender":"Proposed tender cannot settle",causes:this.#tradeCauses(plan),evidence});
  this.#sync();return {eventId:event.id,outcome:plan.outcome,feasible:plan.feasible,accepted:plan.accepted,issues:structuredClone(plan.issues),decisions:structuredClone(plan.decisions),postings:structuredClone(postings),...(obligation?{obligation:this.obligation(event.id)}:{}),...(plan.methodEvidence.length?{methodEvidence:structuredClone(plan.methodEvidence)}:{}),...(plan.custodyEvidence.length?{custodyEvidence:structuredClone(plan.custodyEvidence)}:{})};
 }
}
export {EconomicLedger,normalizeEconomy};
