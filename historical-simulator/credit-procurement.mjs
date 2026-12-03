import {repaymentBase,repaymentTiming} from "./temporal-liquidity.mjs";
// Explicit local trade credit offers after ordinary procurement. Only a
// committed issue creates a repayment activation; retry exhaustion preserves debt.
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const positive=x=>typeof x==="bigint"&&x>0n;
const min=(a,b)=>a<b?a:b;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const eligible=(x,region)=>x.template==="human"&&["susceptible","resistant","incubating"].includes(x.state)&&x.region===region;
function installCreditProcurement(scheduler,{ledger,policies,offer,payment},{rule="merchant.credit-procure",priority=5,payPriority=3,seed=true}={}){
 if(!token(rule)||!Array.isArray(policies)||!policies.length||policies.length>1024||typeof offer!=="function"||typeof payment!=="function"||!Number.isSafeInteger(priority)||!Number.isSafeInteger(payPriority)||typeof seed!=="boolean")throw Error("Invalid credit procurement provider");
 const specs=new Map(),merchants=new Set();
 for(const p of policies){
  const state=ledger.procurementState(p.procurement,p.account),credit=ledger.creditPosition(p.procurement);
  if(!token(p.id)||(p.dueAware!==undefined&&typeof p.dueAware!=="boolean")||specs.has(p.id)||merchants.has(state.merchant)||typeof p.buyer!=="bigint"||typeof p.seller!=="bigint"||p.buyer<0n||p.seller<0n||p.buyer===p.seller||credit.unit!==state.quote.unit||![p.target,p.maxQuantity,p.every,p.delay,p.payDelay,p.retryEvery].every(positive)||p.delay>credit.maxDelay||typeof p.firstAt!=="bigint"||p.firstAt<0n||seed&&p.firstAt<scheduler.time||!Number.isSafeInteger(p.maxPayAttempts)||p.maxPayAttempts<1||p.maxPayAttempts>64)throw Error("Invalid credit procurement binding");
  specs.set(p.id,structuredClone(p));merchants.add(state.merchant);
 }
 const due=(p,at)=>({key:"buy:"+p.id,at,priority,payload:{kind:"buy",config:p}});
 const pay=(p,id,at,attempt,slot)=>({key:"pay:"+id,at,priority:payPriority,payload:{kind:"pay",config:p,id,attempt,...(slot===undefined?{}:{slot})}});
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const x=activation.payload,p=specs.get(x?.config?.id);if(!p||!same(p,x.config))throw Error("Invalid credit procurement activation");
  if(x.kind==="buy"){
   if(activation.key!=="buy:"+p.id||time<p.firstAt||(time-p.firstAt)%p.every!==0n)throw Error("Invalid credit purchase boundary");
   const s=ledger.procurementState(p.procurement,p.account),c=ledger.creditPosition(p.procurement);
   if(s.stock.amount<p.target&&eligible(world.locate(p.buyer),s.region)&&eligible(world.locate(p.seller),s.region)&&s.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)){
    const quantity=min(p.target-s.stock.amount,min(p.maxQuantity,min(s.supplier.amount,c.available/s.quote.perLot)));
    if(quantity>0n){
     const rev=world.revision,request=offer({world,policy:structuredClone(p),state:s,credit:c,quantity});
     if(world.revision!==rev)throw Error("Credit offer provider mutated world");
     if(request?.buyerAssent===true){
      if(request.procurement!==p.procurement||request.quantity!==quantity||request.buyer!==p.buyer||request.seller!==p.seller||request.unit!==c.unit||request.delay!==p.delay)throw Error("Credit offer mismatch");
      const result=ledger.creditProcure(request,{expectedRevision:rev});if(result.obligation)schedule(rule,pay(p,result.obligation.id,repaymentBase(result.obligation,p.payDelay,p.dueAware),1));
     }
    }
   }
   schedule(rule,due(p,time+p.every));return;
  }
  if(x.kind!=="pay"||activation.key!=="pay:"+x.id||!Number.isSafeInteger(x.attempt)||x.attempt<1||x.attempt>p.maxPayAttempts)throw Error("Invalid credit repayment activation");
  const o=ledger.obligation(x.id),s=ledger.procurementState(p.procurement,p.account);
  if(o.origin?.kind!=="trade-credit"||o.origin.procurement!==p.procurement||o.debtor!==p.buyer||o.creditor!==p.seller )throw Error("Invalid credit repayment boundary");
  const timing=repaymentTiming({obligation:o,base:repaymentBase(o,p.payDelay,p.dueAware),interval:p.retryEvery,attempt:x.attempt,slot:x.slot,time,dueAware:p.dueAware});
  if(o.status!=="outstanding")return;
  if(timing.deferAt!==null){schedule(rule,pay(p,x.id,timing.deferAt,x.attempt,timing.deferSlot));return}
  if(eligible(world.locate(p.buyer),s.region)&&eligible(world.locate(p.seller),s.region)){
   const rev=world.revision,request=payment({world,policy:structuredClone(p),obligation:o,attempt:x.attempt});
   if(world.revision!==rev)throw Error("Credit payment provider mutated world");
   if(request?.debtorAssent===true){if(request.id!==o.id||request.offer?.buyer!==p.buyer||request.offer?.seller!==p.seller||request.offer?.legs?.[0]?.from!==p.account)throw Error("Credit payment mismatch");ledger.repay(request,{expectedRevision:rev})}
  }
  if(ledger.obligation(o.id).status==="outstanding"&&x.attempt<p.maxPayAttempts)schedule(rule,pay(p,x.id,timing.nextAt,x.attempt+1,timing.nextSlot));
 }});
 if(seed)for(const p of specs.values())scheduler.schedule(rule,due(p,p.firstAt));
 return rule;
}
export {installCreditProcurement};
