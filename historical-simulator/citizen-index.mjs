// Append-only sparse interval postings. Canonical dyadic blocks represent
// ranges in O(log ordinal span), not O(population). Point lookup merges
// sorted occurrence IDs from ancestor blocks, then exact projection filters.
import {projectOccurrence} from "./history-model.mjs";
const nat=x=>typeof x==="bigint"&&x>=0n;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const block=(level,start)=>level+":"+start;
const upper=(xs,x)=>{let lo=0,hi=xs.length;while(lo<hi){const m=lo+Math.floor((hi-lo)/2);if(xs[m]<=x)lo=m+1;else hi=m}return lo};
function rangeBlocks(start,end){
 if(!nat(start)||!nat(end)||end<=start)throw Error("Invalid citizen index range");
 const out=[];
 while(start<end){
  let size=1n,level=0;
  while(start%(size*2n)===0n&&size*2n<=end-start){size*=2n;level++}
  out.push({level,start});start+=size;
 }
 return out;
}
class CitizenOccurrenceIndex{
 #world;#owners=new Map();#postings=new Map();#cursor=0;#levels=new Set();#entries=0;#contracts=new Map();
 constructor({world,accounts=[]}){
  if(!world||typeof world.events!=="function"||!Array.isArray(accounts))throw Error("Invalid citizen index source");
  this.#world=world;
  for(const a of accounts)if(a.owner?.kind==="individual"&&/^(0|[1-9]\d*)$/.test(a.owner.id))this.#owners.set(a.id,BigInt(a.owner.id));
 }
 get cursor(){return this.#cursor}
 stats(){return {indexedThrough:this.#cursor,blocks:this.#postings.size,postings:this.#entries,levels:this.#levels.size,serviceContracts:this.#contracts.size}}
 #append(event){
  const o=projectOccurrence(event),e=o.evidence??{},id=o.mechanism.id,keys=new Map();
  const range=(start,end)=>{for(const b of rangeBlocks(start,end))keys.set(block(b.level,b.start),b.level)};
  const person=x=>{if(nat(x))range(x,x+1n)};
  const parties=(...xs)=>xs.forEach(person);
  for(const r of o.roles)for(const q of r.ranges)range(q.start,q.end);
  if(id==="economy.service-agreement.v1"&&e.contract){
   const c=e.contract;parties(c.worker,c.debtor,c.representative);
   if(c.accrual==="automatic")this.#contracts.set(event.id,{worker:c.worker,debtor:c.debtor});
  }
  if(id==="economy.recurring-agreement.v1"&&e.agreement)parties(e.agreement.debtor,e.agreement.creditor);
  if(["economy.recurring-due.v1","economy.service-earned.v1","economy.credit-procurement.v1","economy.settlement.v1"].includes(id))parties(e.obligation?.debtor,e.obligation?.creditor);
  if(o.kind==="resource-flow"&&Number.isSafeInteger(e.contract)&&e.contract<event.id){const c=this.#contracts.get(e.contract);if(c)parties(c.worker,c.debtor)}
  for(const p of o.effects)if(p.kind==="account-posting")person(this.#owners.get(p.account));
  if(id==="economy.repayment.v1"&&e.change?.applied>0n)parties(e.request?.offer?.buyer,e.request?.offer?.seller);
  if(id==="economy.obligation-extension.v1")parties(e.request?.debtor,e.request?.creditor);
  if(["economy.merchant-checkout.v1","economy.procurement.v1","economy.credit-procurement.v1"].includes(id))parties(e.request?.offer?.buyer??e.request?.buyer,e.request?.offer?.seller??e.request?.seller);
  if(["household.consumption.v1","household.provisioning-shortfall.v1"].includes(id)&&e.firstEvent===event.id)for(const r of e.plan?.rows??[])person(r.ordinal);
  for(const [key,level] of keys){
   const xs=this.#postings.get(key)??[];xs.push(event.id);this.#postings.set(key,xs);this.#levels.add(level);this.#entries++;
  }
 }
 sync({through=this.#world.eventCount,budget=2048}={}){
  if(!integer(through)||through>this.#world.eventCount||!integer(budget)||budget<1||budget>10000||this.#cursor>this.#world.eventCount)throw Error("Invalid citizen index boundary");
  const end=Math.min(through,this.#cursor+budget),start=this.#cursor;
  while(this.#cursor<end){
   const batch=this.#world.events(this.#cursor,Math.min(256,end-this.#cursor));if(!batch.length)throw Error("Missing citizen index event");
   for(const e of batch){if(e.id!==this.#cursor+1)throw Error("Noncontiguous citizen index");this.#append(e);this.#cursor++}
  }
  return {...this.stats(),indexed:this.#cursor-start,complete:this.#cursor>=through};
 }
 candidates({actor,after=0,through=this.#cursor,limit=1000}={}){
  if(!nat(actor)||!integer(after)||!integer(through)||after>through||through>this.#cursor||!integer(limit)||limit<1||limit>10001)throw Error("Invalid citizen index query");
  const lists=[];
  for(const level of this.#levels){
   const size=1n<<BigInt(level),xs=this.#postings.get(block(level,actor/size*size));
   if(xs){const i=upper(xs,after);if(i<xs.length&&xs[i]<=through)lists.push({xs,i})}
  }
  const ids=[];let complete=false;
  while(ids.length<limit){
   let best=Infinity;
   for(const l of lists)if(l.i<l.xs.length&&l.xs[l.i]<=through)best=Math.min(best,l.xs[l.i]);
   if(best===Infinity){complete=true;break}
   ids.push(best);
   for(const l of lists)if(l.xs[l.i]===best)l.i++;
  }
  if(!complete)complete=lists.every(l=>l.i===l.xs.length||l.xs[l.i]>through);
  return {ids,complete,lists:lists.length};
 }
}
export {rangeBlocks,CitizenOccurrenceIndex};
