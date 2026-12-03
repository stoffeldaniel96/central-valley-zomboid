import {repaymentBase,repaymentTiming} from "./temporal-liquidity.mjs";
// Fixed, explicitly accepted obligations; not evidence of service delivery,
// access, occupancy, or an automatic right to seize assets.
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const tick=x=>typeof x==="bigint"&&x>=0n;
const pos=x=>tick(x)&&x>0n;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid recurring obligation contract")};
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const eligible=x=>x.template==="human"&&["susceptible","resistant","incubating"].includes(x.state);
class RecurringObligations{
 #units;#agreements=new Map();
 constructor(units){this.#units=new Set(units.map(x=>x.unit))}
 agree(raw,{id,at,region}){
  plain(raw,["debtor","creditor","unit","amount","firstDelay","every","installments","purpose","debtorAssent","creditorAssent"]);
  if(!tick(raw.debtor)||!tick(raw.creditor)||raw.debtor===raw.creditor||!this.#units.has(raw.unit)||!pos(raw.amount)||!pos(raw.firstDelay)||!pos(raw.every)||!Number.isSafeInteger(raw.installments)||raw.installments<1||raw.installments>4096||!token(raw.purpose)||raw.debtorAssent!==true||raw.creditorAssent!==true)throw Error("Invalid recurring obligation agreement or assent");
  return {id,region,openedAt:at,debtor:raw.debtor,creditor:raw.creditor,unit:raw.unit,amount:raw.amount,firstDue:at+raw.firstDelay,every:raw.every,installments:raw.installments,purpose:raw.purpose,recognized:0,lastEvent:id};
 }
 applyAgreement(c){if(this.#agreements.has(c.id))throw Error("Duplicate recurring agreement");this.#agreements.set(c.id,c)}
 state(id){const c=this.#agreements.get(id);if(!c)throw Error("Unknown recurring agreement");return structuredClone(c)}
 recognize(raw,{id,at}){
  plain(raw,["agreement","installment","creditor"]);const c=this.state(raw.agreement);
  if(raw.creditor!==c.creditor||raw.installment!==c.recognized+1||raw.installment>c.installments)throw Error("Invalid next recurring installment or creditor");
  const due=c.firstDue+BigInt(raw.installment-1)*c.every;if(at<due)throw Error("Recurring installment is not due");
  const obligation={id:"recurring:"+c.id+":"+raw.installment,method:null,document:null,debtor:c.debtor,creditor:c.creditor,from:null,to:null,unit:c.unit,amount:c.amount,issuedAt:at,earliestAt:null,expiresAt:null,status:"outstanding",lastEvent:id,presentations:0,origin:{kind:"recurring",agreement:c.id,installment:raw.installment,dueAt:due}};
  return {request:{agreement:c.id,installment:raw.installment,creditor:c.creditor},obligation,causes:[...new Set([c.id,c.lastEvent])].sort((a,b)=>a-b)};
 }
 applyRecognition(p){const c=this.#agreements.get(p.request.agreement);c.recognized++;c.lastEvent=p.obligation.lastEvent}
 exposure(id,through,lookup){
  const c=this.state(id);if(!tick(through))throw Error("Invalid recurring forecast horizon");
  const scheduled=through<c.firstDue?0:Math.min(c.installments,Number((through-c.firstDue)/c.every+1n));
  const accrued=BigInt(c.recognized)*c.amount;
  let outstanding=0n;for(let i=1;i<=c.recognized;i++)outstanding+=lookup("recurring:"+id+":"+i).remaining;
  return {agreement:id,unit:c.unit,through,recognized:c.recognized,accrued,outstanding,unrecognizedDue:BigInt(Math.max(0,scheduled-c.recognized))*c.amount,scheduledThrough:BigInt(scheduled)*c.amount,exposure:outstanding+BigInt(Math.max(0,scheduled-c.recognized))*c.amount};
 }
}
// Explicit creditor recognition and separately attempted bilateral payment.
// Retry bounds never forgive a debt; a missing creditor delays recognition.
function installRecurringExpenses(scheduler,{ledger,agreements,payment},{rule="finance.recurring",duePriority=2,payPriority=8,seed=true}={}){
 if(!token(rule)||!Array.isArray(agreements)||!agreements.length||agreements.length>4096||typeof payment!=="function"||!Number.isSafeInteger(duePriority)||!Number.isSafeInteger(payPriority)||typeof seed!=="boolean")throw Error("Invalid recurring expense provider");
 const configs=new Map();
 for(const p of agreements){
  plain(p,["agreement","retryEvery","payDelay","maxPayAttempts","dueAware","recognitionOnly"]);
  const c=ledger.recurringAgreement(p.agreement);
  if(configs.has(c.id)||(p.recognitionOnly!==undefined&&typeof p.recognitionOnly!=="boolean")||(p.dueAware!==undefined&&typeof p.dueAware!=="boolean")||!pos(p.retryEvery)||!pos(p.payDelay)||!Number.isSafeInteger(p.maxPayAttempts)||p.maxPayAttempts<1||p.maxPayAttempts>64)throw Error("Invalid recurring expense activation binding");
  configs.set(c.id,structuredClone(p));
 }
 const dueTask=(p,at)=>({key:"due:"+p.agreement,at,priority:duePriority,payload:{kind:"due",config:p}});
 const payTask=(p,index,at,attempt,slot)=>({key:"pay:"+p.agreement+":"+index,at,priority:payPriority,payload:{kind:"pay",config:p,index,attempt,...(slot===undefined?{}:{slot})}});
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const x=activation.payload,p=configs.get(x?.config?.agreement);if(!p||!same(p,x.config))throw Error("Invalid recurring expense activation");
  const c=ledger.recurringAgreement(p.agreement);
  if(x.kind==="due"){
   if(activation.key!=="due:"+c.id||c.recognized>=c.installments)throw Error("Invalid recurring due activation");
   const due=c.firstDue+BigInt(c.recognized)*c.every;if(time<due)throw Error("Premature recurring due activation");
   if(!eligible(world.locate(c.creditor))){schedule(rule,dueTask(p,time+p.retryEvery));return}
   const i=c.recognized+1;
   ledger.recognizeRecurring({agreement:c.id,installment:i,creditor:c.creditor},{expectedRevision:world.revision});
   if(!p.recognitionOnly)schedule(rule,payTask(p,i,time+p.payDelay,1));
   if(i<c.installments){const next=due+c.every;schedule(rule,dueTask(p,next>time?next:time+1n))}
   return;
  }
  if(p.recognitionOnly||x.kind!=="pay"||!Number.isSafeInteger(x.index)||x.index<1||x.index>c.recognized||activation.key!=="pay:"+c.id+":"+x.index||!Number.isSafeInteger(x.attempt)||x.attempt<1||x.attempt>p.maxPayAttempts)throw Error("Invalid recurring payment activation");
  const o=ledger.obligation("recurring:"+c.id+":"+x.index);
  const timing=repaymentTiming({obligation:o,base:repaymentBase(o,p.payDelay,p.dueAware),interval:p.retryEvery,attempt:x.attempt,slot:x.slot,time,dueAware:p.dueAware});
  if(o.status!=="outstanding")return;
  if(timing.deferAt!==null){schedule(rule,payTask(p,x.index,timing.deferAt,x.attempt,timing.deferSlot));return}
  const a=world.locate(c.debtor),b=world.locate(c.creditor);
  if(eligible(a)&&eligible(b)&&a.region===b.region){
   const rev=world.revision,request=payment({world,agreement:c,obligation:o,attempt:x.attempt});
   if(world.revision!==rev)throw Error("Recurring payment provider mutated world");
   if(request?.debtorAssent===true){
    if(request.id!==o.id||request.offer?.buyer!==c.debtor||request.offer?.seller!==c.creditor||typeof request.reduction!=="bigint"||request.reduction<=0n||request.reduction>o.remaining)throw Error("Recurring payment offer mismatch");
    ledger.repay(request,{expectedRevision:rev});
   }
  }
  if(ledger.obligation(o.id).status==="outstanding"&&x.attempt<p.maxPayAttempts)schedule(rule,payTask(p,x.index,timing.nextAt,x.attempt+1,timing.nextSlot));
 }});
 if(seed)for(const p of configs.values()){const c=ledger.recurringAgreement(p.agreement);if(c.recognized!==0)throw Error("Use checkpoint restoration for recognized recurring expenses");scheduler.schedule(rule,dueTask(p,c.firstDue<scheduler.time?scheduler.time:c.firstDue))}
 return rule;
}
export {RecurringObligations,installRecurringExpenses};
