// Bounded recurring productive work and separately attempted wage settlement.
// Contracts, production and tender remain owned by the existing domain ledgers.
import {clauseTerms} from "./service-clauses.mjs";
const eligible=new Set(["susceptible","resistant","incubating"]);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const positive=x=>typeof x==="bigint"&&x>0n;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid employment activation contract")};
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
function normalizeEmployment(raw){
 plain(raw,["id","contract","firstAt","workEvery","group","inputs","outputs","requires","payDelay","retryEvery","maxPayAttempts"]);
 if(!token(raw.id)||!Number.isSafeInteger(raw.contract)||raw.contract<1||typeof raw.firstAt!=="bigint"||raw.firstAt<0n||!positive(raw.workEvery)||!positive(raw.payDelay)||!positive(raw.retryEvery)||!Number.isSafeInteger(raw.maxPayAttempts)||raw.maxPayAttempts<1||raw.maxPayAttempts>64||raw.group!==undefined&&!token(raw.group))throw Error("Invalid employment schedule");
 const lines=(xs)=>{
  if(!Array.isArray(xs)||!xs.length||xs.length>32)throw Error("Employment production requires finite inputs and outputs");
  const seen=new Set();return xs.map(x=>{plain(x,["region","id","unit","amount"]);const k=JSON.stringify([x.region,x.id]);if(!token(x.region)||!token(x.id)||!token(x.unit)||!positive(x.amount)||seen.has(k))throw Error("Invalid employment stock binding");seen.add(k);return {...x}});
 };
 if(!Array.isArray(raw.requires)||raw.requires.length>32)throw Error("Invalid employment requirements");
 const requires=raw.requires.map(q=>{plain(q,["region","id","value"]);if(!token(q.region)||!token(q.id)||typeof q.value!=="boolean")throw Error("Invalid employment condition");return {...q}});
 const inputs=lines(raw.inputs),outputs=lines(raw.outputs);
 if(outputs.some(o=>inputs.some(i=>i.region===o.region&&i.id===o.id)))throw Error("Employment requires distinct input and output stocks");
 return structuredClone({...raw,inputs,outputs,requires});
}
function installEmployment(scheduler,{ledger,jobs,payment},{rule="employment",workPriority=5,payPriority=6,seed=true}={}){
 if(!token(rule)||!Array.isArray(jobs)||!jobs.length||jobs.length>4096||typeof payment!=="function"||!Number.isSafeInteger(workPriority)||!Number.isSafeInteger(payPriority)||typeof seed!=="boolean")throw Error("Invalid bounded employment provider");
 const world=scheduler.world,specs=new Map(),workers=new Set(),policies=ledger.configuration.settlement?.deferred?.services??[];
 for(const raw of jobs){
  const c=normalizeEmployment(raw),contract=ledger.serviceContract(c.contract),policy=policies.find(p=>p.id===contract.policy),terms=policy?.clauses?clauseTerms(policy.clauses):policy;
  if(!terms||contract.accrual!=="automatic"||terms.kind!=="resource-flow"||c.firstAt<contract.openedAt||c.firstAt>=contract.until||seed&&c.firstAt<world.time||specs.has(c.id)||workers.has(contract.worker))throw Error("Employment requires a unique active automatic production contract");
  for(const x of [...c.inputs,...c.outputs])if(x.region!==contract.region||world.resource(x.region,x.id)?.unit!==x.unit)throw Error("Employment requires bound workplace stocks");
  for(const q of c.requires)if(!world.condition(q.region,q.id))throw Error("Unknown employment condition");
  if(c.group!==undefined)world.groupMembers(c.group);
  workers.add(contract.worker);specs.set(c.id,{c,worker:contract.worker,region:contract.region,mechanism:terms.mechanism,until:contract.until});
 }
 const workKey=id=>"work:"+id,payKey=(id,event)=>"pay:"+id+":"+event;
 const workTask=(s,at)=>({key:workKey(s.c.id),at,priority:workPriority,payload:{kind:"work",config:s.c}});
 const payTask=(s,event,at,attempt)=>({key:payKey(s.c.id,event),at,priority:payPriority,payload:{kind:"pay",config:s.c,event,attempt}});
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const p=activation.payload,s=specs.get(p?.config?.id);
  if(!s||!same(p.config,s.c))throw Error("Invalid employment activation binding");
  const c=s.c,contract=ledger.serviceContract(c.contract);
  if(p.kind==="work"){
   if(activation.key!==workKey(c.id)||time<c.firstAt||(time-c.firstAt)%c.workEvery!==0n||time>=s.until)throw Error("Invalid employment work boundary");
   const person=world.locate(s.worker),member=c.group===undefined?true:world.groupMembershipBefore(c.group,s.worker).member;
   const ready=person.template==="human"&&eligible.has(person.state)&&person.region===s.region&&member&&c.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)&&c.inputs.every(x=>world.resource(x.region,x.id)?.amount>=x.amount);
   if(ready){
    const e=world.commitResourceFlow({expectedRevision:world.revision,flowId:s.mechanism,kind:"production",inputs:c.inputs,outputs:c.outputs,requirements:c.requires,workers:{region:s.region,template:"human",state:person.state,count:1n,ranges:[{start:s.worker,end:s.worker+1n}],...(c.group===undefined?{}:{group:c.group})},reason:"Contracted individual performs finite productive work",causes:links([contract.id,contract.lastEvent]),evidence:{version:1,employment:c.id,contract:c.contract,workBoundary:time}});
    const after=ledger.serviceContract(c.contract);
    if(after.credited===contract.credited+1)schedule(rule,payTask(s,e.id,time+c.payDelay,1));
    else if(after.credited!==contract.credited)throw Error("Unexpected employment accrual count");
   }
   if(time+c.workEvery<s.until)schedule(rule,workTask(s,time+c.workEvery));
   return;
  }
  if(p.kind!=="pay"||!Number.isSafeInteger(p.event)||p.event<1||p.event>world.eventCount||activation.key!==payKey(c.id,p.event)||!Number.isSafeInteger(p.attempt)||p.attempt<1||p.attempt>c.maxPayAttempts)throw Error("Invalid payroll activation");
  const id="service:"+c.contract+":"+p.event,o=ledger.obligation(id);
  if(o.origin?.kind!=="service"||o.origin.contract!==c.contract||o.origin.event!==p.event||o.creditor!==s.worker||time!==o.issuedAt+c.payDelay+BigInt(p.attempt-1)*c.retryEvery)throw Error("Invalid payroll obligation boundary");
  if(o.status!=="outstanding")return;
  const revision=world.revision,request=payment({world,job:structuredClone(c),contract,obligation:o,attempt:p.attempt});
  if(world.revision!==revision)throw Error("Payroll offer provider mutated world");
  if(request!==null&&request!==undefined&&request.debtorAssent===true){
   if(request.id!==id||request.offer?.seller!==s.worker||typeof request.reduction!=="bigint"||request.reduction<=0n||request.reduction>o.remaining||typeof request.offer?.buyer!=="bigint")throw Error("Payroll offer does not match earned obligation");
   if(typeof o.debtor==="bigint"&&request.offer.buyer!==o.debtor)throw Error("Payroll offer does not match debtor");
   const debtor=world.locate(request.offer.buyer),worker=world.locate(s.worker);
   if(debtor.ordinal!==worker.ordinal&&debtor.template==="human"&&worker.template==="human"&&eligible.has(debtor.state)&&eligible.has(worker.state)&&debtor.region===worker.region){
    // Authority, acceptance, actual balance, method and custody are
    // independently checked by the economic ledger. No automatic payment.
    ledger.repay(request,{expectedRevision:revision});
   }
  }
  if(ledger.obligation(id).status==="outstanding"&&p.attempt<c.maxPayAttempts)schedule(rule,payTask(s,p.event,time+c.retryEvery,p.attempt+1));
 }});
 if(seed)for(const s of specs.values())scheduler.schedule(rule,workTask(s,s.c.firstAt));
 return rule;
}
export {normalizeEmployment,installEmployment};
