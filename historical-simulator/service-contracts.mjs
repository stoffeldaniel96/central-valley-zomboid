// Service compensation is earned by exact participation in a configured
// committed occurrence, not by being assigned, scheduled or assessed.
import {normalizeServiceClauses,clauseTerms,serviceClauseViolation} from "./service-clauses.mjs";
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid service contract")};
const token=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const effectiveUntil=c=>c.termination?.at??c.until;
// At a same-tick notice, journal order distinguishes already earned work
// from later work. Historical manual recognition remains possible.
function serviceOccurrenceActive(c,at,eventId=null){
 return at>=c.openedAt&&at<c.until&&(!c.termination||at<c.termination.at||at===c.termination.at&&eventId!==null&&eventId<c.termination.event);
}
function integer(x){if(typeof x==="bigint"&&x>=0n)return x;if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x)||Number.isSafeInteger(x)&&x>=0)return BigInt(x);throw Error("Invalid service contract integer")}
function normalizeServices(raw,units){
 if(!Array.isArray(raw)||!raw.length||raw.length>256)throw Error("Invalid service policies");
 const ids=new Set(),byUnit=new Set(units.map(u=>u.unit));
 return raw.map(x=>{
  if(x?.accrual!==undefined&&x.accrual!=="automatic")throw Error("Invalid service accrual mode");
  if(x?.termination!==undefined&&x.termination!=="local-employer-notice")throw Error("Invalid service termination policy");
  const accrual={...(x?.accrual===undefined?{}:{accrual:x.accrual}),...(x?.termination===undefined?{}:{termination:x.termination})};
  if(x?.clauses!==undefined){plain(x,["id","clauses","accrual","termination"]);if(!token(x.id)||ids.has(x.id))throw Error("Invalid service template");ids.add(x.id);return {id:x.id,clauses:normalizeServiceClauses(x.clauses,byUnit),...accrual}}
  plain(x,["id","kind","mechanism","role","unit","rate","maxTicks","accrual","termination"]);
  if(!token(x.id)||ids.has(x.id)||!token(x.mechanism)||/^(economy|obligation)\./.test(x.mechanism)||!["activity","interaction","resource-flow"].includes(x.kind)||!byUnit.has(x.unit)||x.kind==="interaction"&&!token(x.role)||x.kind!=="interaction"&&x.role!==undefined)throw Error("Invalid qualifying service policy");
  const rate=integer(x.rate),maxTicks=integer(x.maxTicks);if(!rate||!maxTicks)throw Error("Invalid compensation rate or term");
  ids.add(x.id);return {id:x.id,kind:x.kind,mechanism:x.mechanism,...(x.role===undefined?{}:{role:x.role}),unit:x.unit,rate,maxTicks,...accrual};
 }).sort((a,b)=>cmp(a.id,b.id));
}
class ServiceContracts{
 #policies;#contracts=new Map();#credited=new Map();#scopes=new Map();#automaticIds;
 constructor(policies){this.#policies=new Map(policies.map(p=>[p.id,p]));this.#automaticIds=[...new Set(policies.filter(p=>p.accrual==="automatic").map(p=>(p.clauses?clauseTerms(p.clauses):p).mechanism))].sort()}
 get automaticMechanisms(){return [...this.#automaticIds]}
 #terms(c){return c.terms?clauseTerms(c.terms.clauses):this.#policies.get(c.policy)}
 #scope(region,p){return JSON.stringify([region,p.kind,p.mechanism])}
 #bucket(c){return this.#scopes.get(this.#scope(c.region,this.#terms(c)))}
 #validateOverlap(c){const prior=this.#bucket(c)?.workers.get(c.worker)??[];
  if(prior.some(p=>(p.accrual==="automatic"||c.accrual==="automatic")&&p.openedAt<effectiveUntil(c)&&c.openedAt<effectiveUntil(p)))throw Error("Ambiguous overlapping automatic service agreements");
 }
 #qualify(c,p,e){
  if(!e||e.kind!==p.kind||e.assessment||(e.kind==="resource-flow"?e.participants?.region:e.region)!==c.region||!serviceOccurrenceActive(c,e.at,e.id)||(p.kind==="activity"?e.activityId:p.kind==="resource-flow"?e.flowId:e.interactionId)!==p.mechanism||p.kind==="resource-flow"&&e.flowKind!=="production")return "Service occurrence does not qualify";
  const role=p.kind==="activity"?e:p.kind==="resource-flow"?e.participants:e.participants.find(x=>x.id===p.role);
  if(role?.template!=="human"||!["susceptible","resistant","incubating"].includes(role.state)||!role.ranges?.some(r=>r.start<=c.worker&&c.worker<r.end))return "Worker did not perform qualifying service";
  const violation=c.terms&&serviceClauseViolation(c.terms.clauses,e,c);
  if(violation)return "Service occurrence violates clause "+violation;
  if(this.#credited.has(String(c.worker)+":"+e.id))return "Service occurrence already compensated";
  return null;
 }
 #earned(c,e,{id,at,lastEvent,automatic=false}){
  const obligation={id,method:null,document:null,debtor:c.debtor,creditor:c.worker,from:null,to:null,unit:c.unit,amount:c.rate,issuedAt:at,earliestAt:null,expiresAt:null,status:"outstanding",lastEvent,presentations:0,origin:{kind:"service",contract:c.id,event:e.id,earnedAt:e.at,...(automatic?{accrual:"automatic"}:{})}};
  return {request:{contract:c.id,serviceEvent:e.id,worker:c.worker},obligation,causes:[...new Set([c.id,c.lastEvent,e.id])].sort((a,b)=>a-b)};
 }
 agree(request,{id,at,region}){
  plain(request,["policy","debtor","worker","duration","debtorAssent","workerAssent","organization","grant"]);
  const template=this.#policies.get(request.policy),policy=template?.clauses?{id:template.id,...clauseTerms(template.clauses)}:template,debtor=integer(request.debtor),worker=integer(request.worker),duration=integer(request.duration);
  if(!policy||debtor===worker||request.debtorAssent!==true||request.workerAssent!==true||!duration||duration>policy.maxTicks)throw Error("Invalid service agreement or assent");
  if((request.organization===undefined)!==(request.grant===undefined)||request.organization!==undefined&&(!token(request.organization)||!token(request.grant)))throw Error("Invalid organizational service scope");
  const contract={id,policy:policy.id,debtor:request.organization===undefined?debtor:{kind:"organization",id:request.organization},...(request.organization===undefined?{}:{representative:debtor,grant:request.grant}),worker,region,openedAt:at,until:at+duration,unit:policy.unit,rate:policy.rate,...(template.clauses?{terms:{version:1,clauses:structuredClone(template.clauses)}}:{}),...(template.accrual?{accrual:template.accrual}:{}),...(template.termination?{terminationPolicy:template.termination}:{}),credited:0,lastEvent:id};
  this.#validateOverlap(contract);return contract;
 }
 applyAgreement(contract){this.#contracts.set(contract.id,contract);if(this.#automaticIds.includes(this.#terms(contract).mechanism)){const key=this.#scope(contract.region,this.#terms(contract));let b=this.#scopes.get(key);if(!b){b={workers:new Map(),sorted:null};this.#scopes.set(key,b)}const list=b.workers.get(contract.worker);if(list)list.push(contract);else{b.workers.set(contract.worker,[contract]);b.sorted=null}}}
 terminate(request,{id,at,region}){
  plain(request,["contract","actor","authorization"]);
  const c=this.state(request.contract),actor=integer(request.actor);
  if(c.terminationPolicy!=="local-employer-notice"||typeof c.debtor!=="bigint"||actor!==c.debtor||c.region!==region||c.termination||!serviceOccurrenceActive(c,at)||id<=c.lastEvent)throw Error("Service termination requires authorized active personal employer at the contracted workplace");
  const authorization=request.authorization;
  if(authorization!==undefined&&(!Number.isSafeInteger(authorization)||authorization<=c.id||authorization>=id))throw Error("Invalid service termination authorization");
  return {request:{contract:c.id,actor,...(authorization===undefined?{}:{authorization})},termination:{event:id,at,actor,worker:c.worker,prior:c.lastEvent,...(authorization===undefined?{}:{authorization})},causes:[...new Set([c.id,c.lastEvent,...(authorization===undefined?[]:[authorization])])].sort(cmp)};
 }
 applyTermination(plan){
  const c=this.#contracts.get(plan.request.contract);c.termination=structuredClone(plan.termination);c.lastEvent=plan.termination.event;
 }
 state(id){if(!Number.isSafeInteger(id)||!this.#contracts.has(id))throw Error("Unknown service contract");return structuredClone(this.#contracts.get(id))}
 earn(request,{id,at,event}){
  plain(request,["contract","serviceEvent","worker"]);
  const c=this.state(request.contract),worker=integer(request.worker),p=this.#terms(c);
  if(c.accrual==="automatic")throw Error("Automatic service contracts cannot be manually recognized");
  if(worker!==c.worker||!Number.isSafeInteger(request.serviceEvent)||request.serviceEvent<=c.id||request.serviceEvent>=id)throw Error("Invalid service evidence chronology or worker");
  const e=event(request.serviceEvent);
  if(!e||e.id!==request.serviceEvent||e.at>at)throw Error("Service occurrence does not qualify");
  const issue=this.#qualify(c,p,e);if(issue)throw Error(issue);
  return this.#earned(c,e,{id,at,lastEvent:id});
 }
 // Intersect only indexed contracted worker ordinals with compressed actual
 // participant ranges. No iteration over uncontracted population identities.
 accrue(event){
  const region=event.kind==="resource-flow"?event.participants?.region:event.region,mechanism=event.activityId??event.interactionId??event.flowId;
  if(event.assessment||!region||!mechanism)return [];
  const b=this.#scopes.get(this.#scope(region,{kind:event.kind,mechanism}));if(!b)return [];
  const ranges=event.kind==="activity"?event.ranges:event.kind==="resource-flow"?event.participants?.ranges:event.kind==="interaction"?event.participants.flatMap(p=>p.ranges):[];
  if(!ranges?.length)return [];
  const workers=b.sorted??(b.sorted=[...b.workers.keys()].sort(cmp)),candidates=new Set();
  for(const r of ranges){let lo=0,hi=workers.length;while(lo<hi){const mid=(lo+hi)>>>1;if(workers[mid]<r.start)lo=mid+1;else hi=mid}for(let i=lo;i<workers.length&&workers[i]<r.end;i++)for(const c of b.workers.get(workers[i]))if(c.accrual==="automatic"&&c.id<event.id&&serviceOccurrenceActive(c,event.at,event.id))candidates.add(c)}
  const plans=[];
  for(const c of [...candidates].sort((a,b)=>a.id-b.id)){if(this.#qualify(c,this.#terms(c),event))continue;
   const plan=this.#earned(c,event,{id:"service:"+c.id+":"+event.id,at:event.at,lastEvent:event.id,automatic:true});
   this.applyEarn(plan);plans.push(plan);
  }
  return plans;
 }
 applyEarn(plan){const c=this.#contracts.get(plan.request.contract);this.#credited.set(String(c.worker)+":"+plan.request.serviceEvent,plan.obligation.id);c.credited++;c.lastEvent=plan.obligation.lastEvent}
 stats(){return {contracts:this.#contracts.size,creditedOccurrences:this.#credited.size}}
}
export {normalizeServices,ServiceContracts,serviceOccurrenceActive,effectiveUntil};
