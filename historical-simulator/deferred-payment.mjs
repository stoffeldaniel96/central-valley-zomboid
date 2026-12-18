// An accepted deferred tender is a paired receivable/payable, not money.
// A finite single-use physical document evidences the mandate. No institution
// acts autonomously; the creditor explicitly presents the signed document.
import {normalizeServices} from "./service-contracts.mjs";
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid deferred payment contract")};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const integer=x=>{if(typeof x==="bigint"&&x>=0n)return x;if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x)||Number.isSafeInteger(x)&&x>=0)return BigInt(x);throw Error("Invalid deferred payment integer")};
function normalizeDeferred(raw,{era,custody,terminals,credentials,units}){
 plain(raw,["version","rules","services","recurring","extensions"]);
 if(raw.version!==1||!era||!custody||!Array.isArray(raw.rules)||(!raw.rules.length&&raw.services===undefined&&raw.recurring!==true)||raw.recurring!==undefined&&raw.recurring!==true||raw.rules.length>256)throw Error("Deferred payment requires calendar and physical custody");
 const seen=new Set(),methods=new Map(era.methods.map(m=>[m.id,m]));
 const rules=raw.rules.map(x=>{
  plain(x,["method","minimumDelay","presentationWindow"]);
  if(seen.has(x.method)||methods.get(x.method)?.workflow!=="deferred"||methods.get(x.method)?.form!=="claim")throw Error("Invalid deferred payment method");
  const minimumDelay=integer(x.minimumDelay),presentationWindow=integer(x.presentationWindow);
  if(!minimumDelay||presentationWindow<minimumDelay||!terminals.some(t=>t.methods?.includes(x.method))||!credentials.some(c=>c.methods?.includes(x.method)))throw Error("Invalid clearing policy or document binding");
  seen.add(x.method);return {method:x.method,minimumDelay,presentationWindow};
 }).sort((a,b)=>cmp(a.method,b.method));
 // A single-use document must not also act as a reusable immediate credential.
 for(const c of credentials)if(c.methods?.some(m=>seen.has(m))&&(c.methods.length!==1||!seen.has(c.methods[0])))throw Error("Deferred document must bind one exclusive method");
 let extensions;
 if(raw.extensions!==undefined){plain(raw.extensions,["maxExtraTicks","maxAmendments"]);const maxExtraTicks=integer(raw.extensions.maxExtraTicks),maxAmendments=raw.extensions.maxAmendments;if(maxExtraTicks<=0n||!Number.isSafeInteger(maxAmendments)||maxAmendments<1||maxAmendments>32)throw Error("Invalid obligation extension policy");extensions={maxExtraTicks,maxAmendments}}
 return {version:1,rules,...(extensions?{extensions}:{}),...(raw.services===undefined?{}:{services:normalizeServices(raw.services,units)}),...(raw.recurring===true?{recurring:true}:{})};
}
// Open (unsettled) obligations are indexed by an authoritative origin scope so
// a payroll or other reconstruction can enumerate exactly the outstanding
// obligations of one agreement without scanning cleared history or the journal.
// The index is derived from the records below and rebuilt by journal replay.
const openScope=r=>r?.origin?.kind==="service"&&Number.isSafeInteger(r.origin.contract)?"service:"+r.origin.contract:null;
class DeferredPayments{
 #rules;#extensions;#records=new Map();#open=new Map();#documents=new Map();#terminals;#counts={issued:0,cleared:0,failedPresentations:0,repayments:0};
 constructor(profile){this.#extensions=profile.deferred.extensions;this.#rules=new Map(profile.deferred.rules.map(x=>[x.method,x]));this.#terminals=new Map(profile.terminals.map(x=>[x.id,x]))}
 rule(method){return this.#rules.get(method)}
 documentEvent(id){return this.#documents.get(id)??null}
 issue(leg,{id,at,account}){
  const a=account(leg.from),b=account(leg.to),rule=this.rule(leg.method);
  if(!rule||this.#documents.has(leg.credential))throw Error("Deferred document already issued or unsupported");
  return {id,method:leg.method,document:leg.credential,debtor:BigInt(a.owner.id),creditor:BigInt(b.owner.id),from:a.id,to:b.id,unit:a.unit,amount:leg.amount,issuedAt:at,earliestAt:at+rule.minimumDelay,expiresAt:at+rule.presentationWindow,status:"outstanding",lastEvent:id,presentations:0};
 }
 applyIssue(record){if(this.#records.has(record.id))throw Error("Duplicate payment obligation");this.#records.set(record.id,record);if(record.status==="outstanding"){const k=openScope(record);if(k){let m=this.#open.get(k);if(!m)this.#open.set(k,m=new Set());m.add(record.id)}}if(record.document!==null)this.#documents.set(record.document,record.id);this.#counts.issued++}
 state(id){if(!this.#records.has(id))throw Error("Unknown payment obligation");const o=this.#records.get(id);return structuredClone({...o,remaining:o.remaining??(o.status==="cleared"?0n:o.amount),mandateSuperseded:o.mandateSuperseded??false})}
 // The original signature authorizes exactly this amount and payee; no new
 // debtor attendance is invented. The creditor must physically present it.
 plan(request,{region,at,account,readCondition,custody}){
  plain(request,["id","actor","terminal"]);
  const o=this.state(request.id),actor=integer(request.actor),terminal=this.#terminals.get(request.terminal);
  if(o.document===null||o.status!=="outstanding"||actor!==o.creditor||!terminal?.methods?.includes(o.method)||!terminal.units.includes(o.unit))throw Error("Invalid obligation presentation authority");
  if(o.document===null)throw Error("Obligation has no signed payment mandate");
  if(o.mandateSuperseded)throw Error("Original mandate superseded by repayment");
  if(at<o.earliestAt)throw Error("Presentation before clearing delay");
  const issues=[],checks=[];
  if(at>o.expiresAt)issues.push("presentation-expired");
  if(terminal.region!==region)issues.push("clearing-site-not-present");
  const document=custody({kind:"credential",id:o.document}),held=document.lots.some(l=>l.holder.kind==="person"&&l.holder.id===actor&&l.amount===1n);
  if(!held)issues.push("document-not-held");
  for(const requirement of terminal.requires){
   const c=readCondition(requirement.region,requirement.id);
   if(!c||typeof c.value!=="boolean")throw Error("Missing authoritative clearing condition");
   checks.push({region:requirement.region,id:requirement.id,required:requirement.value,value:c.value,lastEvent:c.lastEvent});
   if(c.value!==requirement.value)issues.push("clearing-infrastructure-unavailable");
  }
  const from=account(o.from),to=account(o.to);
  if(from.balance<o.amount)issues.push("insufficient-funds");
  const outcome=issues.length?"unpaid":"cleared",postings=outcome==="cleared"?[{account:o.from,delta:-o.amount,signer:o.debtor},{account:o.to,delta:o.amount,signer:o.creditor}]:[];
  const causes=[...new Set([o.id,o.lastEvent,document.lastEvent,from.lastEvent,to.lastEvent,...checks.map(c=>c.lastEvent)].filter(Number.isSafeInteger))].sort((a,b)=>a-b);
  return {request:{id:o.id,actor,terminal:terminal.id},outcome,issues,checks,documentEvent:document.lastEvent,postings,causes};
 }
 applyPresentation(plan,event){const o=this.#records.get(plan.request.id);o.lastEvent=event;o.presentations++;if(plan.outcome==="cleared"){o.status="cleared";this.#close(o);this.#counts.cleared++}else this.#counts.failedPresentations++}
 extensionTerms(request,{at}){
  plain(request,["id","debtor","creditor","dueAt"]);
  const o=this.state(request.id),p=this.#extensions,original=o.origin?.dueAt,prior=o.effectiveDueAt??original,count=o.amendments??0;
  if(!p||o.status!=="outstanding"||!["recurring","trade-credit"].includes(o.origin?.kind)||o.document!==null||typeof o.debtor!=="bigint"||request.debtor!==o.debtor||request.creditor!==o.creditor||typeof request.dueAt!=="bigint"||request.dueAt<=at||request.dueAt<=prior||request.dueAt>original+p.maxExtraTicks||count>=p.maxAmendments)throw Error("Invalid obligation extension terms or assent");
  return {id:o.id,debtor:o.debtor,creditor:o.creditor,unit:o.unit,principal:o.remaining,originalDueAt:original,priorDueAt:prior,dueAt:request.dueAt,amendments:count+1,prior:o.lastEvent};
 }
 extension(request,{at,event}){
  plain(request,["id","debtor","creditor","dueAt","debtorAssent","creditorAssent"]);
  const {debtorAssent,creditorAssent,...proposal}=request;
  if(debtorAssent!==true||creditorAssent!==true)throw Error("Invalid obligation extension terms or assent");
  const {debtor,creditor,...terms}=this.extensionTerms(proposal,{at});
  return {request:{id:terms.id,debtor,creditor,dueAt:terms.dueAt,debtorAssent:true,creditorAssent:true},change:{...terms,event}};
 }
 applyExtension(change){const o=this.#records.get(change.id);o.effectiveDueAt=change.dueAt;o.amendments=change.amendments;o.lastEvent=change.event}
 repayment(id,reduction,plan,representative){
  const o=this.state(id),n=integer(reduction);
  if(o.status!=="outstanding"||!n||n>o.remaining||plan.buyer!==(typeof o.debtor==="bigint"?o.debtor:representative)||plan.seller!==o.creditor)throw Error("Invalid obligation reduction or parties");
  const applied=plan.outcome==="settled"?n:0n;
  return {id,unit:o.unit,requested:n,applied,before:o.remaining,after:o.remaining-applied,prior:o.lastEvent,...(o.origin?.accrual==="automatic"?{sourceEvents:[o.origin.contract,o.origin.event]}:{}),mandateSuperseded:o.mandateSuperseded||applied>0n};
 }
 applyRepayment(change,event){
  const o=this.#records.get(change.id);
  if(!change.applied)return;
  o.remaining=change.after;o.mandateSuperseded=change.mandateSuperseded;o.lastEvent=event;this.#counts.repayments++;
  if(!o.remaining){o.status="cleared";this.#close(o);this.#counts.cleared++}
 }
 #close(o){const k=openScope(o),m=k?this.#open.get(k):null;if(m){m.delete(o.id);if(!m.size)this.#open.delete(k)}}
 // Outstanding (including partially settled) obligations of one scope, in issue order.
 open(scope){return [...(this.#open.get(scope)??[])].map(id=>this.state(id))}
 openIndexSize(){let n=0;for(const m of this.#open.values())n+=m.size;return n}
 stats(){const units=new Map();for(const o of this.#records.values())if(o.status==="outstanding")units.set(o.unit,(units.get(o.unit)??0n)+(o.remaining??o.amount));return {...this.#counts,outstanding:this.#counts.issued-this.#counts.cleared,units:[...units].sort(([a],[b])=>cmp(a,b)).map(([unit,amount])=>({unit,payable:amount,receivable:amount}))}}
}
export {normalizeDeferred,DeferredPayments};
