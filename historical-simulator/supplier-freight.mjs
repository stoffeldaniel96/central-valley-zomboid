// Bounded owner-carried wholesale freight. Title remains with the supplier
// until authoritative local procurement settles. The schedule is not a sale.
const mechanism="economy.supplier-freight.v1";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=160&&x.trim()===x;
const pos=x=>typeof x==="bigint"&&x>0n;
const nat=x=>typeof x==="bigint"&&x>=0n;
const min=(a,b)=>a<b?a:b;
const key=s=>JSON.stringify([s.region,s.stock]);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?v+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?v+"n":v);
const human=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
function installSupplierFreight(scheduler,{ledger,commitments,routes,dispatch,offer},{rule="supplier.freight",priority=8,seed=true}={}){
 if(!commitments||!token(rule)||!Array.isArray(routes)||!routes.length||routes.length>1024||typeof dispatch!=="function"||typeof offer!=="function"||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid freight provider");
 const world=scheduler.world,profile=ledger.configuration.settlement,specs=new Map(),carriers=new Set(),dedicated=new Set();
 const owned=new Map(),reserved=new Set();
 for(const m of profile.merchants??[]){
  reserved.add(key({region:m.region,stock:m.stock}));
  for(const c of m.collection){reserved.add(key({region:m.region,stock:c.stock}));for(const s of c.delivery?.stops??[])reserved.add(key(s))}
 }
 for(const p of profile.procurement??[]){const m=profile.merchants.find(m=>m.id===p.merchant);owned.set(key({region:m.region,stock:p.supplier.stock}),{owner:p.supplier.owner,unit:m.unit})}
 for(const r of routes){
  if(!token(r.id)||specs.has(r.id)||!nat(r.carrier)||carriers.has(r.carrier)||!nat(r.buyer)||r.buyer===r.carrier||!token(r.account)||!token(r.procurement)||!nat(r.firstAt)||!pos(r.every)||!pos(r.stepTicks)||!pos(r.capacity)||!nat(r.reserve)||seed&&r.firstAt<world.time||!Array.isArray(r.stops)||r.stops.length<2||r.stops.length>16||r.every<BigInt(2*r.stops.length-1)*r.stepTicks)throw Error("Invalid freight route");
  const state=ledger.procurementState(r.procurement,r.account),p=profile.procurement.find(p=>p.id===r.procurement),m=profile.merchants.find(m=>m.id===p.merchant),regions=new Set();
  if(p.supplier.owner.kind!=="individual"||p.supplier.owner.id!==String(r.carrier)||m.owner.kind!=="individual"||m.owner.id!==String(r.buyer)||r.stops.at(-1).region!==state.region||r.stops.at(-1).stock!==state.supplier.id)throw Error("Freight title or destination mismatch");
  const stops=r.stops.map((s,i)=>{
   if(!token(s.region)||!token(s.stock)||regions.has(s.region)||!Array.isArray(s.requires)||s.requires.length>32||i===0&&s.requires.length||world.resource(s.region,s.stock)?.unit!==state.unit||reserved.has(key(s)))throw Error("Invalid freight stock or edge");
   regions.add(s.region);const title=owned.get(key(s));
   if(i===0||i===r.stops.length-1){if(title?.owner.kind!=="individual"||title.owner.id!==String(r.carrier)||title.unit!==state.unit)throw Error("Freight title mismatch")}
   if(i>0){if(dedicated.has(key(s))||i<r.stops.length-1&&title||seed&&world.resource(s.region,s.stock).amount!==0n)throw Error("Freight transit stock must be dedicated and initially empty");dedicated.add(key(s))}
   for(const q of s.requires)if(typeof q.value!=="boolean"||!world.condition(q.region,q.id))throw Error("Invalid freight route condition");
   return structuredClone(s);
  });
  const c={...structuredClone(r),stops,unit:state.unit};specs.set(c.id,c);carriers.add(c.carrier);
 }
 const scheduleAt=(c,at,phase,index,last)=>({key:c.id,at,priority,payload:{config:c,phase,index,last}});
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const c=specs.get(activation.key),p=activation.payload;
  if(!c||!same(c,p?.config)||!["idle","out","sale","back"].includes(p.phase)||!Number.isSafeInteger(p.index)||p.index<0||p.index>=c.stops.length||p.phase==="idle"&&p.index!==0||p.phase==="sale"&&p.index!==c.stops.length-1||p.phase==="out"&&(p.index===0||p.index===c.stops.length-1)||p.phase==="back"&&p.index===0||p.last!==null&&(!Number.isSafeInteger(p.last)||p.last<1||p.last>world.eventCount))throw Error("Invalid freight activation");
  const owner=rule+":"+c.id,person=world.locate(c.carrier),here=c.stops[p.index],end=c.stops.length-1;
  const next=(phase,index,last=p.last)=>schedule(rule,scheduleAt(c,time+c.stepTicks,phase,index,last));
  const idle=()=>{commitments.release(c.carrier,owner);const at=time<c.firstAt?c.firstAt:c.firstAt+((time-c.firstAt)/c.every+1n)*c.every;schedule(rule,scheduleAt(c,at,"idle",0,null))};
  const stock=i=>world.resource(c.stops[i].region,c.stops[i].stock);
  const checks=i=>c.stops[i].requires.map(q=>({...q,actual:world.condition(q.region,q.id)?.value??null,lastEvent:world.condition(q.region,q.id)?.lastEvent??null}));
  const allowed=qs=>qs.every(q=>q.actual===q.value);
  function move(to,amount,qs){
   const dest=c.stops[to],causes=[...new Set([p.last,...qs.map(q=>q.lastEvent)].filter(Number.isSafeInteger))].sort((a,b)=>a-b);
   return world.transferRanges({expectedRevision:world.revision,from:here.region,to:dest.region,template:"human",state:person.state,ranges:[{start:c.carrier,end:c.carrier+1n}],movementId:mechanism,reason:"Supplier transports own finite stock along configured route",cargo:amount?[{from:here.stock,to:dest.stock,unit:c.unit,amount}]:[],causes,evidence:{version:1,route:c.id,carrier:c.carrier,procurement:c.procurement,from:p.index,to,quantity:amount,requirements:qs}}).id;
  }
  if(!human(person)||person.region!==here.region||p.phase!=="idle"&&commitments.owner(c.carrier)!==owner){idle();return}
  if(p.phase==="idle"){
   if(time<c.firstAt||(time-c.firstAt)%c.every!==0n)throw Error("Invalid freight encounter time");
   if(c.stops.slice(1).some((_,i)=>stock(i+1).amount!==0n)){idle();return}
   const qs=c.stops.slice(1).flatMap((_,i)=>checks(i+1)),available=stock(0).amount,maximum=available>c.reserve?min(c.capacity,available-c.reserve):0n;
   if(!maximum||!allowed(qs)||!commitments.canAcquire(c.carrier,owner,BigInt(2*c.stops.length-1)*c.stepTicks)){idle();return}
   const rev=world.revision,quantity=dispatch({world,route:structuredClone(c),maximum,stock:stock(0)});
   if(world.revision!==rev||!nat(quantity)||quantity>maximum)throw Error("Invalid freight dispatch decision");
   if(!quantity){idle();return}
   if(!commitments.acquire(c.carrier,owner,BigInt(2*c.stops.length-1)*c.stepTicks))throw Error("Freight commitment changed");
   next(end===1?"sale":"out",1,move(1,quantity,checks(1)));return;
  }
  if(p.phase==="sale"){
   const buyer=world.locate(c.buyer),s=ledger.procurementState(c.procurement,c.account),amount=min(stock(end).amount,s.balance/s.quote.perLot),rev=world.revision;
   let last=p.last;
   if(amount&&human(buyer)&&buyer.region===here.region&&s.requires.every(q=>world.condition(q.region,q.id)?.value===q.value)){
    const req=offer({world,route:structuredClone(c),state:s,maximum:amount});
    if(world.revision!==rev)throw Error("Freight offer mutated world");
    if(req!==null){
     if(req.procurement!==c.procurement||!pos(req.quantity)||req.quantity>amount||req.offer?.buyer!==c.buyer||req.offer?.seller!==c.carrier||req.offer?.legs?.[0]?.from!==c.account||req.buyerAssent!==true)throw Error("Invalid freight sale offer");
     last=ledger.procure(req,{expectedRevision:rev}).eventId;
    }
   }
   next("back",end,last);return;
  }
  const to=p.phase==="out"?p.index+1:p.index-1,qs=checks(Math.max(p.index,to));
  if(!allowed(qs)){next(p.phase,p.index);return}
  const amount=stock(p.index).amount;
  if(amount>c.capacity||to!==0&&stock(to).amount!==0n)throw Error("Freight cargo capacity or route conflict");
  const last=move(to,amount,qs);
  if(to===0)idle();else next(p.phase==="out"&&to===end?"sale":p.phase,to,last);
 }});
 if(seed)for(const c of specs.values())scheduler.schedule(rule,scheduleAt(c,c.firstAt,"idle",0,null));
 return rule;
}
export {installSupplierFreight,mechanism as supplierFreightMechanism};
