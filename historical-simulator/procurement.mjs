// Local, finite supplier-to-merchant inventory transfer with authored quote.
// Procurement owns no balances, no goods and no actors.
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid procurement contract")};
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const exact=x=>{if(typeof x==="bigint")return x;if(typeof x==="string"&&/^(0|[1-9][0-9]*)$/.test(x)||Number.isSafeInteger(x)&&x>=0)return BigInt(x);throw Error("Invalid procurement quantity")};
const cmp=(a,b)=>a<b?-1:a>b?1:0,min=(a,b)=>a<b?a:b;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function normalizeProcurement(raw,{merchants,accounts,units,authority,custody}){
 if(!custody||!Array.isArray(raw)||!raw.length||raw.length>1024||!merchants)throw Error("Invalid procurement profile");
 const ids=new Set(),pairs=new Set(),inventory=new Set(merchants.flatMap(m=>[JSON.stringify([m.region,m.stock]),...m.collection.flatMap(c=>[JSON.stringify([m.region,c.stock]),...(c.delivery?.stops??[]).map(s=>JSON.stringify([s.region,s.stock]))])])),suppliers=new Map();
 return raw.map(x=>{
  plain(x,["id","merchant","supplier","prices","requires","credit"]);plain(x.supplier,["stock","owner"]);plain(x.supplier.owner,["kind","id"]);
  const m=merchants.find(m=>m.id===x.merchant),o=x.supplier.owner;
  if(!m||!token(x.id)||ids.has(x.id)||!token(x.supplier.stock)||!token(o.id)||!["individual","organization"].includes(o.kind)||!accounts.some(a=>a.owner.kind===o.kind&&a.owner.id===o.id)||m.owner.kind===o.kind&&m.owner.id===o.id)throw Error("Invalid procurement parties");
  const key=JSON.stringify([m.region,x.supplier.stock]),pair=JSON.stringify([m.id,key]);
  if(inventory.has(key)||pairs.has(pair)||suppliers.has(key)&&!same(suppliers.get(key),{owner:o,unit:m.unit}))throw Error("Conflicting supplier inventory binding");
  suppliers.set(key,{owner:o,unit:m.unit});pairs.add(pair);ids.add(x.id);
  if(m.owner.kind==="organization"&&!authority?.some(g=>g.organization===m.owner.id&&g.region===m.region&&g.permissions.includes("procurement"))||o.kind==="organization"&&!authority?.some(g=>g.organization===o.id&&g.region===m.region&&g.permissions.includes("sale")))throw Error("Missing procurement authority scope");
  if(!Array.isArray(x.prices)||!x.prices.length||x.prices.length>32||!Array.isArray(x.requires)||x.requires.length>32)throw Error("Invalid procurement quotes or conditions");
  const priced=new Set(),prices=x.prices.map(p=>{
   plain(p,["unit","perLot"]);const perLot=exact(p.perLot),u=units.find(u=>u.unit===p.unit);
   if(!u||priced.has(p.unit)||perLot<=0n||(m.owner.kind==="organization"||o.kind==="organization")&&u.form!=="claim")throw Error("Invalid procurement quote");
   priced.add(p.unit);return {unit:p.unit,perLot};
  }).sort((a,b)=>cmp(a.unit,b.unit));
  const seen=new Set(),requires=x.requires.map(q=>{plain(q,["region","id","value"]);const k=JSON.stringify([q.region,q.id]);if(!token(q.region)||!token(q.id)||typeof q.value!=="boolean"||seen.has(k))throw Error("Invalid procurement condition");seen.add(k);return {...q}}).sort((a,b)=>cmp(JSON.stringify([a.region,a.id]),JSON.stringify([b.region,b.id])));
  let credit;
  if(x.credit!==undefined){
   plain(x.credit,["unit","limit","maxDelay"]);const limit=exact(x.credit.limit),maxDelay=exact(x.credit.maxDelay);
   if(m.owner.kind!=="individual"||o.kind!=="individual"||!priced.has(x.credit.unit)||limit<=0n||maxDelay<=0n)throw Error("Invalid trade credit policy");
   credit={unit:x.credit.unit,limit,maxDelay};
  }
  return {id:x.id,merchant:m.id,supplier:{stock:x.supplier.stock,owner:{kind:o.kind,id:o.id}},prices,requires,...(credit?{credit}:{})};
 }).sort((a,b)=>cmp(a.id,b.id));
}
// Authored reserve target is an upper bound, not automatic authority to buy.
function installProcurement(scheduler,{ledger,policies,offer},{rule="merchant.procure",priority=4,seed=true}={}){
 if(!token(rule)||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||!Array.isArray(policies)||!policies.length||policies.length>1024||typeof offer!=="function")throw Error("Invalid procurement activation provider");
 const specs=new Map(),merchants=new Set();
 for(const x of policies){
  plain(x,["id","procurement","buyer","seller","account","target","maxQuantity","firstAt","every"]);
  const c=ledger.procurementState(x.procurement,x.account),target=exact(x.target),maxQuantity=exact(x.maxQuantity),firstAt=exact(x.firstAt),every=exact(x.every);
  if(!token(x.id)||specs.has(x.id)||merchants.has(c.merchant)||typeof x.buyer!=="bigint"||typeof x.seller!=="bigint"||x.buyer<0n||x.seller<0n||x.buyer===x.seller||target<=0n||maxQuantity<=0n||firstAt<0n||every<=0n||seed&&firstAt<scheduler.time)throw Error("Invalid procurement activation binding");
  const p={...x,target,maxQuantity,firstAt,every};specs.set(x.id,p);merchants.add(c.merchant);
 }
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const p=specs.get(activation.key);
  if(!p||!same(p,activation.payload)||time<p.firstAt||(time-p.firstAt)%p.every!==0n)throw Error("Invalid procurement activation");
  const s=ledger.procurementState(p.procurement,p.account),buyer=world.locate(p.buyer),seller=world.locate(p.seller),eligible=e=>e.template==="human"&&["susceptible","resistant","incubating"].includes(e.state)&&e.region===s.region;
  if(eligible(buyer)&&eligible(seller)&&s.stock.amount<p.target&&s.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)){
   const quantity=min(p.target-s.stock.amount,min(p.maxQuantity,min(s.supplier.amount,s.balance/s.quote.perLot)));
   if(quantity>0n){
    const revision=world.revision,request=offer({world,policy:structuredClone(p),state:s,quantity});
    if(world.revision!==revision)throw Error("Procurement offer provider mutated world");
    if(request?.buyerAssent===true){
     if(request.procurement!==p.procurement||request.quantity!==quantity||request.offer?.buyer!==p.buyer||request.offer?.seller!==p.seller||request.offer?.legs?.[0]?.from!==p.account)throw Error("Procurement offer does not match activation");
     ledger.procure(request,{expectedRevision:revision});
    }
   }
  }
  schedule(rule,{key:p.id,at:time+p.every,priority,payload:p});
 }});
 if(seed)for(const p of specs.values())scheduler.schedule(rule,{key:p.id,at:p.firstAt,priority,payload:p});
 return rule;
}
// One retailer representative, multiple independently offered local suppliers.
// A read-only assessment ranks feasible offers; only the winner settles.
function installCompetingProcurement(scheduler,{ledger,policies,offer,score},{rule="merchant.competing-procure",priority=4,seed=true}={}){
 if(!token(rule)||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||!Array.isArray(policies)||!policies.length||policies.length>1024||typeof offer!=="function"||typeof score!=="function")throw Error("Invalid competing procurement provider");
 const specs=new Map(),merchants=new Set();
 for(const raw of policies){
  plain(raw,["id","buyer","account","target","maxQuantity","firstAt","every","suppliers"]);
  const {id,buyer,account}=raw,target=exact(raw.target),maxQuantity=exact(raw.maxQuantity),firstAt=exact(raw.firstAt),every=exact(raw.every);
  if(!token(id)||specs.has(id)||typeof buyer!=="bigint"||buyer<0n||!token(account)||target<=0n||maxQuantity<=0n||firstAt<0n||every<=0n||seed&&firstAt<scheduler.time||!Array.isArray(raw.suppliers)||!raw.suppliers.length||raw.suppliers.length>64)throw Error("Invalid competing procurement binding");
  const ids=new Set(),suppliers=raw.suppliers.map(x=>{
   plain(x,["procurement","seller"]);if(!token(x.procurement)||ids.has(x.procurement)||typeof x.seller!=="bigint"||x.seller<0n||x.seller===buyer)throw Error("Invalid competing supplier");ids.add(x.procurement);return {...x};
  }).sort((a,b)=>cmp(a.procurement,b.procurement));
  const states=suppliers.map(s=>ledger.procurementState(s.procurement,account)),m=states[0].merchant;
  if(merchants.has(m)||states.some(x=>x.merchant!==m))throw Error("Conflicting competing procurement merchant");merchants.add(m);
  specs.set(id,{id,buyer,account,target,maxQuantity,firstAt,every,suppliers});
 }
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const p=specs.get(activation.key);
  if(!p||!same(p,activation.payload)||time<p.firstAt||(time-p.firstAt)%p.every!==0n)throw Error("Invalid competing procurement activation");
  const rev=world.revision,actor=world.locate(p.buyer),rows=[];
  const eligible=(x,s)=>x.template==="human"&&["susceptible","resistant","incubating"].includes(x.state)&&x.region===s.region;
  for(const supplier of p.suppliers){
   const s=ledger.procurementState(supplier.procurement,p.account),seller=world.locate(supplier.seller);
   if(!eligible(actor,s)||!eligible(seller,s)||s.stock.amount>=p.target||!s.requires.every(q=>world.condition(q.region,q.id)?.value===q.value))continue;
   const quantity=min(p.target-s.stock.amount,min(p.maxQuantity,min(s.supplier.amount,s.balance/s.quote.perLot)));
   if(quantity<=0n)continue;
   const request=offer({world,policy:structuredClone(p),supplier:structuredClone(supplier),state:s,quantity});
   if(world.revision!==rev)throw Error("Competing procurement offer mutated world");
   if(request?.buyerAssent!==true)continue;
   if(request.procurement!==supplier.procurement||request.quantity!==quantity||request.offer?.buyer!==p.buyer||request.offer?.seller!==supplier.seller||request.offer?.legs?.[0]?.from!==p.account)throw Error("Competing procurement offer mismatch");
   const preview=ledger.previewProcurement(request,{expectedRevision:rev});if(preview.outcome!=="settled")continue;
   const value=score({world,policy:structuredClone(p),supplier:structuredClone(supplier),state:s,quantity,preview});
   if(world.revision!==rev||typeof value!=="number"||!Number.isFinite(value))throw Error("Invalid competing procurement score");
   if(value>0)rows.push({id:supplier.procurement,value,request});
  }
  rows.sort((a,b)=>b.value-a.value||cmp(a.id,b.id));if(rows.length)ledger.procure(rows[0].request,{expectedRevision:rev});
  schedule(rule,{key:p.id,at:time+p.every,priority,payload:p});
 }});
 if(seed)for(const p of specs.values())scheduler.schedule(rule,{key:p.id,at:p.firstAt,priority,payload:p});
 return rule;
}
export {normalizeProcurement,installProcurement,installCompetingProcurement};
