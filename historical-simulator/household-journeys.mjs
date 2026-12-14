// Detailed-household reference provider: recurring provisioning journeys.
// Only authored routes, quotes, and independent seller assessments are used.
import {normalizeRequirements} from "./provisioning-target.mjs";
import {planHouseholdPurchase} from "./household-provisioning.mjs";
const eligible=new Set(["susceptible","resistant","incubating"]);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid provisioning journey contract")};
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const pos=x=>typeof x==="bigint"&&x>0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0,min=(a,b)=>a<b?a:b;
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function normalizeJourney(raw){
 plain(raw,["id","binding","requirements","policy","tenderAccount","firstAt","idleTicks","stepTicks","maxQuantity","departureEvery","departureOffsets","encounterWaitTicks"]);
 const b=raw.binding;plain(b,["household","buyer","merchant","delivery"]);plain(b.household,["home","index"]);plain(b.delivery,["region","stock"]);
 plain(raw.policy,["motivation","bindings","tenderReserve"]);
 if(!token(raw.id)||!token(b.household.home)||typeof b.household.index!=="bigint"||b.household.index<0n||typeof b.buyer!=="bigint"||b.buyer<0n||!token(b.merchant)||!token(b.delivery.region)||!token(b.delivery.stock)||!token(raw.tenderAccount)||typeof raw.firstAt!=="bigint"||raw.firstAt<0n||!pos(raw.idleTicks)||!pos(raw.stepTicks)||!pos(raw.maxQuantity)||raw.maxQuantity>64n)throw Error("Invalid provisioning journey binding");
 if(raw.encounterWaitTicks!==undefined&&(!pos(raw.encounterWaitTicks)||raw.encounterWaitTicks>10000n))throw Error("Invalid encounter shopping window");
 if(raw.departureEvery!==undefined&&(!pos(raw.departureEvery)||raw.departureEvery<raw.stepTicks))throw Error("Invalid recurring departure cadence");
 if(raw.departureOffsets!==undefined&&(!raw.departureEvery||!Array.isArray(raw.departureOffsets)||!raw.departureOffsets.length||raw.departureOffsets.length>32||raw.departureOffsets[0]!==0n||raw.departureOffsets.some((x,i,a)=>typeof x!=="bigint"||x<0n||x>=raw.departureEvery||i>0&&x-a[i-1]<raw.stepTicks)||raw.departureEvery-raw.departureOffsets.at(-1)<raw.stepTicks))throw Error("Invalid recurring departure offsets");
 return structuredClone({...raw,requirements:normalizeRequirements(raw.requirements)});
}
// Strictly later encounter, preserving the authored periodic calendar.
function nextProvisioningEncounter(c,time){
 if(time<c.firstAt)return c.firstAt;
 if(c.departureEvery===undefined)return time+c.idleTicks;
 const base=c.firstAt+(time-c.firstAt)/c.departureEvery*c.departureEvery;
 for(const offset of c.departureOffsets??[0n])if(base+offset>time)return base+offset;
 return base+c.departureEvery;
}
function installProvisioningJourneys(scheduler,{households,ledger,journeys,offers=null,commitments=null,competition=null,observeArrival=null,onReturn=null,reserveFor=null},{rule="household.provision",priority=10,seed=true}={}){
 if(reserveFor!==null&&typeof reserveFor!=="function")throw Error("Invalid purchase reserve provider");
 if(observeArrival!==null&&typeof observeArrival!=="function")throw Error("Invalid arrival observation provider");
 if(competition&&!commitments)throw Error("Activity competition requires commitments");
 if(!Array.isArray(journeys)||!journeys.length||journeys.length>4096||offers!==null&&typeof offers!=="function"||!token(rule)||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid provisioning journey provider");
 const specs=new Map(),buyers=new Map(),stocks=new Map();
 for(const raw of journeys){
  const c=normalizeJourney(raw),b=c.binding,k=JSON.stringify([b.delivery.region,b.delivery.stock]),buyer=String(b.buyer);
  if(c.encounterWaitTicks===undefined&&!offers)throw Error("Direct provisioning journey requires offer provider");
  const route=ledger.purchaseRoute(b.merchant,b.buyer,c.tenderAccount),prior=buyers.get(buyer),stockPrior=stocks.get(k),signature=JSON.stringify({household:b.household,delivery:b.delivery,requirements:c.requirements},(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(specs.has(c.id)||seed&&c.firstAt<scheduler.time||prior&&(!competition||!route.sharedFinal||!prior.sharedFinal||prior.signature!==signature||prior.merchants.has(b.merchant))||stockPrior&&stockPrior.buyer!==buyer&&(!route.household||!stockPrior.household||stockPrior.signature!==signature))throw Error("Duplicate or past provisioning journey");
  if(!prior)buyers.set(buyer,{sharedFinal:route.sharedFinal===true,signature,merchants:new Set([b.merchant])});else prior.merchants.add(b.merchant);stocks.set(k,{buyer,household:route.household??null,signature});specs.set(c.id,c);
  if(route.household&&(route.household.home!==b.household.home||route.household.index!==b.household.index)||route.unit!==c.requirements.unit||route.stops.at(-1).region!==b.delivery.region||route.stops.at(-1).stock!==b.delivery.stock)throw Error("Journey does not match bound delivery route");
 }
 function step(world,c,p,activation){
  const b=c.binding,owner=rule+":"+c.id,person=world.locate(b.buyer),route=ledger.purchaseRoute(b.merchant,b.buyer,c.tenderAccount),state=ledger.deliveryState(b.merchant,b.buyer),index=route.stops.findIndex(s=>s.region===person.region),home=route.stops.length-1;
  const idle=()=>({mode:"home",last:null,delay:nextProvisioningEncounter(c,world.time)-world.time});
  const next=(mode,last=p.last)=>({mode,last,delay:c.stepTicks});
  if(person.template!=="human"||!eligible.has(person.state)||index<0)return idle();
  const hh=households.household(b.household.home,b.household.index);
  const member=hh.members.find(m=>m.ordinal===b.buyer&&m.age==="adult");
  if(!member)return idle(); // no implied authority after a membership change
  if(p.mode==="home"&&index!==home)return idle();
  if(commitments&&p.mode!=="home"&&commitments.owner(b.buyer)!==owner)return idle(); // do not commandeer an externally moved individual
  const current=state.stocks[index];
  const edge=(a,z)=>{
   const checks=route.stops[Math.max(a,z)].requires.map(q=>{
    const v=world.condition(q.region,q.id);
    return {...q,actual:v?.value??null,lastEvent:v?.lastEvent??null};
   });
   return checks.every(q=>q.actual===q.value)?checks:null;
  };
  function move(to,mode,amount=0n){
   const checks=edge(index,to);if(!checks)return next(mode);
   if(ledger.canFundActivity?.(b.buyer,1n,0n)===false)return next(mode);
   let eventId;
   if(amount){
    eventId=ledger.carryPurchase({merchant:b.merchant,buyer:b.buyer,to:route.stops[to].region,quantity:amount},{expectedRevision:world.revision}).eventId;
   }else{
    eventId=world.transferRanges({expectedRevision:world.revision,from:person.region,to:route.stops[to].region,template:"human",state:person.state,ranges:[{start:b.buyer,end:b.buyer+1n}],movementId:"household.provisioning-travel.v1",reason:mode==="out"?"Travel toward configured household supplier":"Return along configured provisioning route",causes:links([p.mode==="home"?competition?.witness?.(b.buyer,owner)??p.last:p.last,hh.lastMembershipEvent,...checks.map(x=>x.lastEvent)]),evidence:{version:1,journey:c.id,merchant:b.merchant,buyer:b.buyer,household:b.household,mode,checks}}).id;
   }
   if(to===home)onReturn?.(b.buyer,eventId);
   return to===home?idle():next(mode,eventId);
  }
  if(p.mode==="home"){
   const q=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,expectedRevision:world.revision});
   // Recover upstream purchased stock even if the household has no need
   // to buy more; no claim about actual merchant stock is used at home.
   const pending=(q.routeOutstanding??q.outstanding)>0n;
   if(!pending&&(!q.complete||!q.shortfall||ledger.account(c.tenderAccount).balance<route.quote.perLot))return idle();
   if(competition&&!competition.authorize(activation,b.buyer,owner))return idle();
   if(!edge(index,index-1)||ledger.canFundActivity?.(b.buyer,2n*BigInt(home),0n)===false)return idle();
   if(commitments&&!commitments.acquire(b.buyer,owner,(BigInt(2*home+1)*c.stepTicks+(c.encounterWaitTicks??0n))))return idle();
   return move(index-1,"out");
  }
  if(p.mode==="out"){
   if(index===home)return idle();
   if(current.amount>0n)return move(index+1,"back",min(current.amount,route.carryLimit));
   if(index>0)return move(index-1,"out");
   if(observeArrival)observeArrival({world,buyer:b.buyer,merchant:b.merchant,journey:c.id});
   const q=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,expectedRevision:world.revision});
   if(c.encounterWaitTicks!==undefined)return {mode:"encounter",last:p.last,delay:c.encounterWaitTicks};
   if(q.complete&&q.shortfall>0n){
    const maximum=min(q.shortfall,min(route.carryLimit,c.maxQuantity)),revision=world.revision;
    const candidates=offers({world,journey:structuredClone(c),route:structuredClone(route),maximum});
    if(world.revision!==revision)throw Error("Provisioning offer provider mutated world");
    if(!Array.isArray(candidates)||candidates.length>64)throw Error("Invalid provisioning offers");
    const actual=candidates.filter(x=>{
     const req=x?.request;
     if(req?.buyerAssent===false)return false;
     if(req?.merchant!==b.merchant||req?.offer?.buyer!==b.buyer||req?.offer?.legs?.[0]?.from!==c.tenderAccount||typeof req.quantity!=="bigint"||req.quantity<=0n||req.quantity>maximum)throw Error("Provisioning offer does not match journey");
     const seller=world.locate(req.offer.seller);
     return seller.template==="human"&&eligible.has(seller.state)&&seller.region===person.region&&seller.ordinal!==b.buyer;
    }).map(x=>({...x,request:{...x.request,...(p.last===null?{}:{journeyEvent:p.last})}}));
    if(actual.length){
     const reserve=reserveFor?reserveFor({world,journey:structuredClone(c),route:structuredClone(route)}):c.policy.tenderReserve;
     if(world.revision!==revision||reserveFor&&!pos(reserve))throw Error("Invalid dynamic purchase reserve");
     const selected=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,policy:{...c.policy,tenderReserve:reserve},candidates:actual,expectedRevision:revision,commit:true}).selection;
     if(selected?.checkout)return next("back",selected.checkout.eventId);
    }
   }
   return next("back");
  }
  if(p.mode==="encounter"){
   if(index!==0||c.encounterWaitTicks===undefined)return idle();
   return move(index+1,"back",min(current.amount,route.carryLimit));
  }
  if(p.mode==="back"){
   if(index===home)return idle();
   return move(index+1,"back",min(current.amount,route.carryLimit));
  }
  throw Error("Invalid provisioning journey phase");
 }
 if(competition)competition.registerSource(rule,(task,actor,prospective)=>{
  const c=specs.get(task.key),p=task.payload;if(!c||c.binding.buyer!==actor||p?.mode!=="home"||!same(p.config,c))return null;
  const world=scheduler.world,b=c.binding,person=world.locate(actor),route=ledger.purchaseRoute(b.merchant,actor,c.tenderAccount),home=route.stops.length-1;
  if(person.template!=="human"||!eligible.has(person.state)||person.region!==b.delivery.region||!prospective&&!route.stops[home].requires.every(q=>world.condition(q.region,q.id)?.value===q.value))return null;
  const hh=households.household(b.household.home,b.household.index);if(!hh.members.some(m=>m.ordinal===actor&&m.age==="adult"))return null;
  const q=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,expectedRevision:world.revision}),balance=ledger.account(c.tenderAccount).balance;
  if((q.routeOutstanding??q.outstanding)===0n&&(!q.complete||!q.shortfall||balance<route.quote.perLot))return null;
  return {actor,owner:rule+":"+c.id,duration:(BigInt(2*home+1)*c.stepTicks+(c.encounterWaitTicks??0n)),weight:1,context:{kind:"provisioning",merchant:b.merchant,routeOutstanding:q.routeOutstanding??q.outstanding,target:q.target,available:q.available,outstanding:q.outstanding,shortfall:q.shortfall,balance,price:route.quote.perLot}};
 },priority);
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const c=specs.get(activation.key),p=activation.payload;
  if(!c||!same(p?.config,c)||!["home","out","back","encounter"].includes(p.mode)||p.mode==="encounter"&&c.encounterWaitTicks===undefined||!(p.last===null||Number.isSafeInteger(p.last)&&p.last>0&&p.last<=world.eventCount))throw Error("Invalid provisioning activation payload");
  const result=step(world,c,p,activation);
  if(result.mode==="home")commitments?.release(c.binding.buyer,rule+":"+c.id);
  schedule(rule,{key:c.id,at:time+result.delay,priority,payload:{config:c,mode:result.mode,last:result.last}});
 }});
 if(seed)for(const c of [...specs.values()].sort((a,b)=>cmp(a.id,b.id)))scheduler.schedule(rule,{key:c.id,at:c.firstAt,priority,payload:{config:c,mode:"home",last:null}});
 return rule;
}
export {normalizeJourney,installProvisioningJourneys,nextProvisioningEncounter};
