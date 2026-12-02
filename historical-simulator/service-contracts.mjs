// Service compensation is earned by exact participation in a configured
// committed occurrence, not by being assigned, scheduled or assessed.
import {normalizeServiceClauses,clauseTerms,checkServiceClauses} from "./service-clauses.mjs";
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid service contract")};
const token=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(x);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function integer(x){if(typeof x==="bigint"&&x>=0n)return x;if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x)||Number.isSafeInteger(x)&&x>=0)return BigInt(x);throw Error("Invalid service contract integer")}
function normalizeServices(raw,units){
 if(!Array.isArray(raw)||!raw.length||raw.length>256)throw Error("Invalid service policies");
 const ids=new Set(),byUnit=new Set(units.map(u=>u.unit));
 return raw.map(x=>{
  if(x?.clauses!==undefined){plain(x,["id","clauses"]);if(!token(x.id)||ids.has(x.id))throw Error("Invalid service template");ids.add(x.id);return {id:x.id,clauses:normalizeServiceClauses(x.clauses,byUnit)}}
  plain(x,["id","kind","mechanism","role","unit","rate","maxTicks"]);
  if(!token(x.id)||ids.has(x.id)||!token(x.mechanism)||/^(economy|obligation)\./.test(x.mechanism)||!["activity","interaction","resource-flow"].includes(x.kind)||!byUnit.has(x.unit)||x.kind==="interaction"&&!token(x.role)||x.kind!=="interaction"&&x.role!==undefined)throw Error("Invalid qualifying service policy");
  const rate=integer(x.rate),maxTicks=integer(x.maxTicks);if(!rate||!maxTicks)throw Error("Invalid compensation rate or term");
  ids.add(x.id);return {id:x.id,kind:x.kind,mechanism:x.mechanism,...(x.role===undefined?{}:{role:x.role}),unit:x.unit,rate,maxTicks};
 }).sort((a,b)=>cmp(a.id,b.id));
}
class ServiceContracts{
 #policies;#contracts=new Map();#credited=new Map();
 constructor(policies){this.#policies=new Map(policies.map(p=>[p.id,p]))}
 agree(request,{id,at,region}){
  plain(request,["policy","debtor","worker","duration","debtorAssent","workerAssent","organization","grant"]);
  const template=this.#policies.get(request.policy),policy=template?.clauses?{id:template.id,...clauseTerms(template.clauses)}:template,debtor=integer(request.debtor),worker=integer(request.worker),duration=integer(request.duration);
  if(!policy||debtor===worker||request.debtorAssent!==true||request.workerAssent!==true||!duration||duration>policy.maxTicks)throw Error("Invalid service agreement or assent");
  if((request.organization===undefined)!==(request.grant===undefined)||request.organization!==undefined&&(!token(request.organization)||!token(request.grant)))throw Error("Invalid organizational service scope");
  return {id,policy:policy.id,debtor:request.organization===undefined?debtor:{kind:"organization",id:request.organization},...(request.organization===undefined?{}:{representative:debtor,grant:request.grant}),worker,region,openedAt:at,until:at+duration,unit:policy.unit,rate:policy.rate,...(template.clauses?{terms:{version:1,clauses:structuredClone(template.clauses)}}:{}),credited:0,lastEvent:id};
 }
 applyAgreement(contract){this.#contracts.set(contract.id,contract)}
 state(id){if(!Number.isSafeInteger(id)||!this.#contracts.has(id))throw Error("Unknown service contract");return structuredClone(this.#contracts.get(id))}
 earn(request,{id,at,event}){
  plain(request,["contract","serviceEvent","worker"]);
  const c=this.state(request.contract),worker=integer(request.worker),p=c.terms?clauseTerms(c.terms.clauses):this.#policies.get(c.policy);
  if(worker!==c.worker||!Number.isSafeInteger(request.serviceEvent)||request.serviceEvent<=c.id||request.serviceEvent>=id)throw Error("Invalid service evidence chronology or worker");
  const e=event(request.serviceEvent);
  if(!e||e.id!==request.serviceEvent||e.kind!==p.kind||e.assessment||(e.kind==="resource-flow"?e.participants?.region:e.region)!==c.region||e.at<c.openedAt||e.at>=c.until||e.at>at||(p.kind==="activity"?e.activityId:p.kind==="resource-flow"?e.flowId:e.interactionId)!==p.mechanism||p.kind==="resource-flow"&&e.flowKind!=="production")throw Error("Service occurrence does not qualify");
  const role=p.kind==="activity"?e:p.kind==="resource-flow"?e.participants:e.participants.find(x=>x.id===p.role);
  if(role?.template!=="human"||!["susceptible","resistant","incubating"].includes(role.state)||!role.ranges?.some(r=>r.start<=worker&&worker<r.end))throw Error("Worker did not perform qualifying service");
  if(c.terms)checkServiceClauses(c.terms.clauses,e,c);
  const key=String(worker)+":"+e.id;if(this.#credited.has(key))throw Error("Service occurrence already compensated");
  const obligation={id,method:null,document:null,debtor:c.debtor,creditor:worker,from:null,to:null,unit:c.unit,amount:c.rate,issuedAt:at,earliestAt:null,expiresAt:null,status:"outstanding",lastEvent:id,presentations:0,origin:{kind:"service",contract:c.id,event:e.id,earnedAt:e.at}};
  return {request:{contract:c.id,serviceEvent:e.id,worker},obligation,causes:[...new Set([c.id,c.lastEvent,e.id])].sort((a,b)=>a-b)};
 }
 applyEarn(plan){const c=this.#contracts.get(plan.request.contract);this.#credited.set(String(c.worker)+":"+plan.request.serviceEvent,plan.obligation.id);c.credited++;c.lastEvent=plan.obligation.id}
 stats(){return {contracts:this.#contracts.size,creditedOccurrences:this.#credited.size}}
}
export {normalizeServices,ServiceContracts};
