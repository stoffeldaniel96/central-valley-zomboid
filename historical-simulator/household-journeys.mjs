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
 plain(raw,["id","binding","requirements","policy","tenderAccount","firstAt","idleTicks","stepTicks","maxQuantity","departureEvery","departureOffsets","departureWindowTicks","encounterWaitTicks","localPurchase","localDelivery","purchaseContinuation"]);
 const b=raw.binding;plain(b,["household","buyer","merchant","delivery"]);plain(b.household,["home","index"]);plain(b.delivery,["region","stock"]);
 plain(raw.policy,["motivation","bindings","tenderReserve"]);
 if(!token(raw.id)||!token(b.household.home)||typeof b.household.index!=="bigint"||b.household.index<0n||typeof b.buyer!=="bigint"||b.buyer<0n||!token(b.merchant)||!token(b.delivery.region)||!token(b.delivery.stock)||!token(raw.tenderAccount)||typeof raw.firstAt!=="bigint"||raw.firstAt<0n||!pos(raw.idleTicks)||!pos(raw.stepTicks)||!pos(raw.maxQuantity)||raw.maxQuantity>64n)throw Error("Invalid provisioning journey binding");
 if(raw.purchaseContinuation!==undefined&&(raw.purchaseContinuation!==true||!raw.localPurchase))throw Error("Invalid local provisioning continuation policy");
 if(raw.localDelivery!==undefined&&(typeof raw.localDelivery!=="boolean"||raw.localDelivery&&!raw.localPurchase))throw Error("Invalid local delivery policy");
 if(raw.localPurchase!==undefined&&(typeof raw.localPurchase!=="boolean"||raw.localPurchase&&raw.encounterWaitTicks!==undefined))throw Error("Invalid local purchase policy");
 if(raw.encounterWaitTicks!==undefined&&(!pos(raw.encounterWaitTicks)||raw.encounterWaitTicks>10000n))throw Error("Invalid encounter shopping window");
 if(raw.departureEvery!==undefined&&(!pos(raw.departureEvery)||raw.departureEvery<raw.stepTicks))throw Error("Invalid recurring departure cadence");
 if(raw.departureOffsets!==undefined&&(!raw.departureEvery||!Array.isArray(raw.departureOffsets)||!raw.departureOffsets.length||raw.departureOffsets.length>32||raw.departureOffsets[0]!==0n||raw.departureOffsets.some((x,i,a)=>typeof x!=="bigint"||x<0n||x>=raw.departureEvery||i>0&&x-a[i-1]<raw.stepTicks)||raw.departureEvery-raw.departureOffsets.at(-1)<raw.stepTicks))throw Error("Invalid recurring departure offsets");
 // A flexible window contains regularly sampled opportunities, not stock,
 // merchant presence, exclusive access or a reservation. The exclusive end
 // must not overlap the next authored anchor (including across periods).
 if(raw.departureWindowTicks!==undefined){
  const n=raw.departureWindowTicks,offsets=raw.departureOffsets??[0n];
  if(!raw.departureEvery||!pos(n)||n%raw.stepTicks!==0n||n/raw.stepTicks>64n||
     offsets.some((x,i)=>n>(offsets[i+1]??raw.departureEvery)-x))throw Error("Invalid recurring provisioning window");
 }
 return structuredClone({...raw,requirements:normalizeRequirements(raw.requirements)});
}
// Strictly later encounter, preserving the authored periodic calendar.
function nextProvisioningEncounter(c,time){
 if(time<c.firstAt)return c.firstAt;
 if(c.departureEvery===undefined)return time+c.idleTicks;
 const base=c.firstAt+(time-c.firstAt)/c.departureEvery*c.departureEvery;
 for(const offset of c.departureOffsets??[0n]){
  const start=base+offset;
  if(start>time)return start;
  if(c.departureWindowTicks!==undefined){
   const next=start+((time-start)/c.stepTicks+1n)*c.stepTicks;
   if(next<start+c.departureWindowTicks)return next;
  }
 }
 return base+c.departureEvery;
}
const windowSample=(c,time)=>time>=c.firstAt&&(time===c.firstAt||nextProvisioningEncounter(c,time-1n)===time);
function installProvisioningJourneys(scheduler,{households,ledger,journeys,offers=null,commitments=null,competition=null,observeArrival=null,onReturn=null,reserveFor=null,strandedReturns=false,pickupRoute=null},{rule="household.provision",priority=10,seed=true}={}){
 if(typeof strandedReturns!=="boolean"||strandedReturns&&(!competition||!commitments))throw Error("Invalid provisioning stranded return policy");
 if(pickupRoute!==null&&typeof pickupRoute!=="function")throw Error("Invalid pickup route provider");
 if(reserveFor!==null&&typeof reserveFor!=="function")throw Error("Invalid purchase reserve provider");
 if(observeArrival!==null&&typeof observeArrival!=="function")throw Error("Invalid arrival observation provider");
 if(competition&&!commitments)throw Error("Activity competition requires commitments");
 if(!Array.isArray(journeys)||!journeys.length||journeys.length>4096||offers!==null&&typeof offers!=="function"||!token(rule)||!Number.isSafeInteger(priority)||typeof seed!=="boolean")throw Error("Invalid provisioning journey provider");
 const specs=new Map(),buyers=new Map(),stocks=new Map();
 const scheduledEffort=new Set((ledger.configuration.effort??[]).filter(p=>p.scheduled).map(p=>p.actor));
 const blockedActivity="household.return-blocked.v1",recoveryEvery=4n;
 const recoverable=(c,route)=>strandedReturns&&scheduledEffort.has(c.binding.buyer)&&route.stops.length===2;
 function obstruction(world,c,route,previous){
  const b=c.binding,p=world.locate(b.buyer),from=route.stops[0].region,to=route.stops[1].region;
  const checks=route.stops[1].requires.map(r=>({...r,actual:world.condition(r.region,r.id)}));
  if(!recoverable(c,route)||p.region!==from||!checks.some(x=>x.actual?.value!==x.value))throw Error("Invalid provisioning obstruction");
  return world.recordAssessment({expectedRevision:world.revision,region:from,template:p.template,state:p.state,ranges:[{start:b.buyer,end:b.buyer+1n}],activityId:blockedActivity,reason:"Resident encounters obstructed provisioning return",causes:links([previous,...checks.map(x=>x.actual?.lastEvent)]),evidence:{version:1,journey:c.id,merchant:b.merchant,actor:b.buyer,from,to,checks,previous}});
 }
 function recoveryWitness(world,c,route,n){
  const b=c.binding,e=Number.isSafeInteger(n)&&n>0&&n<=world.eventCount?world.events(n-1,1)[0]:null,d=e?.evidence;
  if(!recoverable(c,route)||e?.activityId!==blockedActivity||!e.assessment||e.template!=="human"||e.count!==1n||e.ranges[0].start!==b.buyer||e.region!==route.stops[0].region||d?.version!==1||d.journey!==c.id||d.merchant!==b.merchant||d.actor!==b.buyer||d.from!==e.region||d.to!==b.delivery.region||!same(d.checks.map(({actual,...r})=>r),route.stops[1].requires)||!d.checks.some(r=>r.actual?.value!==r.value)||d.checks.some(r=>!same(r.actual,world.conditionBefore(r.region,r.id,n))||r.actual.lastEvent!==null&&!e.causes.includes(r.actual.lastEvent)))throw Error("Invalid provisioning return witness");
  return e;
 }
 for(const raw of journeys){
  const c=normalizeJourney(raw),b=c.binding,k=JSON.stringify([b.delivery.region,b.delivery.stock]),buyer=String(b.buyer);
  if(c.localPurchase&&(!competition||!commitments||!scheduledEffort.has(b.buyer)))throw Error("Local purchase requires ranked scheduled activity");
  if(c.encounterWaitTicks===undefined&&!offers)throw Error("Direct provisioning journey requires offer provider");
  const route=ledger.purchaseRoute(b.merchant,b.buyer,c.tenderAccount),prior=buyers.get(buyer),stockPrior=stocks.get(k),signature=JSON.stringify({household:b.household,delivery:b.delivery,requirements:c.requirements},(_,v)=>typeof v==="bigint"?String(v)+"n":v);
  if(specs.has(c.id)||seed&&c.firstAt<scheduler.time||prior&&(!competition||!route.sharedFinal||!prior.sharedFinal||prior.signature!==signature||prior.merchants.has(b.merchant))||stockPrior&&stockPrior.buyer!==buyer&&(!route.household||!stockPrior.household||stockPrior.signature!==signature))throw Error("Duplicate or past provisioning journey");
  if(!prior)buyers.set(buyer,{sharedFinal:route.sharedFinal===true,signature,merchants:new Set([b.merchant])});else prior.merchants.add(b.merchant);stocks.set(k,{buyer,household:route.household??null,signature});specs.set(c.id,c);
  if(c.purchaseContinuation&&(!route.portableAsset||!pickupRoute))throw Error("Local provisioning continuation requires portable route projection");
  if(route.portableAsset&&(!c.localPurchase||c.localDelivery||!competition||!commitments||route.stops.length!==2))throw Error("Portable collection requires independent local purchase and custody activities");
  if(c.localDelivery&&(!strandedReturns||route.stops.length!==2))throw Error("Local delivery requires direct ranked return policy");
  if(route.household&&(route.household.home!==b.household.home||route.household.index!==b.household.index)||route.unit!==c.requirements.unit||route.stops.at(-1).region!==b.delivery.region||route.stops.at(-1).stock!==b.delivery.stock)throw Error("Journey does not match bound delivery route");
 }
 const flexible=[...specs.values()].filter(c=>c.departureWindowTicks!==undefined).sort((a,b)=>cmp(a.id,b.id));
 const windowProfile=flexible.length?{version:1,windows:flexible.map(({id,firstAt,departureEvery,departureOffsets,departureWindowTicks,stepTicks})=>({id,firstAt,departureEvery,departureOffsets:departureOffsets??[0n],departureWindowTicks,stepTicks}))}:null;
 // Collection is already purchased stock, not a new merchant offer.
 // The single direct delivery option does not assume road availability.
 function localDeliveryOffer(world,c,route){
  const b=c.binding,person=world.locate(b.buyer);
  if(!c.localDelivery||person.template!=="human"||!eligible.has(person.state)||person.region!==route.stops[0].region)return null;
  const hh=households.household(b.household.home,b.household.index);
  if(!hh.members.some(m=>m.ordinal===b.buyer&&m.age==="adult"))return null;
  const stock=ledger.deliveryState(b.merchant,b.buyer).stocks[0],cargo=min(stock.amount,route.carryLimit);
  if(cargo<=0n||!Number.isSafeInteger(stock.lastEvent))return null;
  return {actor:b.buyer,owner:rule+":"+c.id+":deliver",duration:c.stepTicks,weight:1,context:{kind:"return",localDelivery:true,merchant:b.merchant,from:person.region,home:b.delivery.region,travelTicks:c.stepTicks,cargo,sourceEvent:stock.lastEvent}};
 }
 function localPurchaseOffer(world,c,route){
  const b=c.binding,person=world.locate(b.buyer);
  if(!c.localPurchase||person.template!=="human"||!eligible.has(person.state)||person.region!==route.stops[0].region)return null;
  const hh=households.household(b.household.home,b.household.index);
  if(!hh.members.some(m=>m.ordinal===b.buyer&&m.age==="adult"))return null;
  const q=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,expectedRevision:world.revision}),balance=ledger.account(c.tenderAccount).balance;
  if(!q.complete||!q.shortfall||balance<route.quote.perLot)return null;
  const maximum=min(min(q.shortfall,min(route.carryLimit,c.maxQuantity)),balance/route.quote.perLot);
  if(maximum<=0n)return null;
  let continuation={};
  if(c.purchaseContinuation){
   const v=ledger.deliveryState(b.merchant,b.buyer),completionQuantity=min(maximum,v.carryLimit-v.portable.quantity),revision=world.revision;
   const storageRoute=completionQuantity>0n?pickupRoute({actor:b.buyer,merchant:b.merchant,region:b.delivery.region}):null;
   if(world.revision!==revision)throw Error("Provisioning continuation mutated world");
   if(storageRoute&&storageRoute.travelTicks+3n*c.stepTicks<=48n)continuation={completionQuantity,storageRoute};
  }
  return {actor:b.buyer,owner:rule+":"+c.id,duration:c.stepTicks,weight:1,context:{kind:"provisioning",localPurchase:true,merchant:b.merchant,region:person.region,target:q.target,available:q.available,outstanding:q.outstanding,shortfall:q.shortfall,balance,price:route.quote.perLot,maximum,...continuation}};
 }
 function checkout(world,c,route,q,person,maximum,predecessor={}){
  const b=c.binding,revision=world.revision;
  const candidates=offers({world,journey:structuredClone(c),route:structuredClone(route),maximum});
  if(world.revision!==revision)throw Error("Provisioning offer provider mutated world");
  if(!Array.isArray(candidates)||candidates.length>64)throw Error("Invalid provisioning offers");
  const actual=candidates.filter(x=>{
   const req=x?.request;
   if(req?.buyerAssent===false)return false;
   if(req?.merchant!==b.merchant||req?.offer?.buyer!==b.buyer||req?.offer?.legs?.[0]?.from!==c.tenderAccount||typeof req.quantity!=="bigint"||req.quantity<=0n||req.quantity>maximum)throw Error("Provisioning offer does not match journey");
   const seller=world.locate(req.offer.seller);
   return seller.template==="human"&&eligible.has(seller.state)&&seller.region===person.region&&seller.ordinal!==b.buyer;
  }).map(x=>({...x,request:{...x.request,...predecessor}}));
  if(!actual.length)return null;
  const reserve=reserveFor?reserveFor({world,journey:structuredClone(c),route:structuredClone(route)}):c.policy.tenderReserve;
  if(world.revision!==revision||reserveFor&&!pos(reserve))throw Error("Invalid dynamic purchase reserve");
  return planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,policy:{...c.policy,tenderReserve:reserve},candidates:actual,expectedRevision:revision,commit:true}).selection?.checkout??null;
 }
 function step(world,c,p,activation){
  const b=c.binding,owner=rule+":"+c.id,person=world.locate(b.buyer),route=ledger.purchaseRoute(b.merchant,b.buyer,c.tenderAccount),state=ledger.deliveryState(b.merchant,b.buyer),index=route.stops.findIndex(s=>s.region===person.region),home=route.stops.length-1;
  const idle=()=>({mode:"home",last:null,delay:nextProvisioningEncounter(c,world.time)-world.time});
  const next=(mode,last=p.last)=>({mode,last,delay:c.stepTicks});
  const blocked=p.mode==="recover"?recoveryWitness(world,c,route,p.last):null;
  if(blocked&&(world.time<blocked.at+recoveryEvery||(world.time-blocked.at)%recoveryEvery!==0n))throw Error("Invalid provisioning recovery cadence");
  if(person.template!=="human"||!eligible.has(person.state)||index<0)return idle();
  const hh=households.household(b.household.home,b.household.index);
  const member=hh.members.find(m=>m.ordinal===b.buyer&&m.age==="adult");
  if(!member)return idle(); // no implied authority after a membership change
  if(p.mode==="home"&&index!==home){
   const delivery=localDeliveryOffer(world,c,route);
   if(delivery){
    if(!competition.authorize(activation,b.buyer,delivery.owner)||ledger.canFundActivity(b.buyer,1n,0n)===false)return idle();
    const decision=competition.witness(b.buyer,delivery.owner);
    if(!decision||!commitments.acquire(b.buyer,delivery.owner,c.stepTicks))throw Error("Invalid local delivery admission");
    let eventId;
    try{
     // Only a selected and funded actual attempt can observe an obstruction.
     if(route.stops[1].requires.some(r=>world.condition(r.region,r.id)?.value!==r.value)){
      const blocked=obstruction(world,c,route,decision);
      return {mode:"recover",last:blocked.id,delay:recoveryEvery};
     }
     eventId=ledger.carryPurchase({merchant:b.merchant,buyer:b.buyer,to:b.delivery.region,quantity:delivery.context.cargo,deliveryContext:{decision}},{expectedRevision:world.revision}).eventId;
    }finally{commitments.release(b.buyer,delivery.owner)}
    onReturn?.(b.buyer,eventId);return idle();
   }
   const x=localPurchaseOffer(world,c,route);
   if(!x||!competition.authorize(activation,b.buyer,owner))return idle();
   const decision=competition.witness(b.buyer,owner);
   if(!decision||!commitments.acquire(b.buyer,owner,c.stepTicks))throw Error("Invalid local purchase admission");
   try{
    if(observeArrival)observeArrival({world,buyer:b.buyer,merchant:b.merchant,journey:c.id});
    const q=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,expectedRevision:world.revision});
    if(q.complete&&q.shortfall>0n)checkout(world,c,route,q,person,min(q.shortfall,x.context.maximum),{localDecision:decision});
   }finally{commitments.release(b.buyer,owner)}
   return idle();
  }
  if(route.portableAsset)return idle(); // no implicit home-origin checkout or legacy cargo transfer
  if(commitments&&p.mode!=="home"&&p.mode!=="recover"&&commitments.owner(b.buyer)!==owner)return idle(); // do not commandeer an externally moved individual
  const current=state.stocks[index];
  const edge=(a,z)=>{
   const checks=route.stops[Math.max(a,z)].requires.map(q=>{
    const v=world.condition(q.region,q.id);
    return {...q,actual:v?.value??null,lastEvent:v?.lastEvent??null};
   });
   return checks.every(q=>q.actual===q.value)?checks:null;
  };
  function move(to,mode,amount=0n){
   const checks=edge(index,to);if(!checks){
    if(mode==="back"&&recoverable(c,route)&&index===0){
     const e=obstruction(world,c,route,p.last);return {mode:"recover",last:e.id,delay:recoveryEvery};
    }
    return next(mode);
   }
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
  if(p.mode==="recover"){
   if(index===home)return idle();
   const recoveryOwner=owner+":recover",retry=(n=blocked.id)=>({mode:"recover",last:n,delay:recoveryEvery});
   if(!competition.authorize(activation,b.buyer,recoveryOwner)||ledger.canFundActivity?.(b.buyer,1n,0n)===false)return retry();
   const checks=edge(index,index+1);
   if(!checks)return retry(obstruction(world,c,route,blocked.id).id);
   const decision=competition.witness(b.buyer,recoveryOwner),amount=min(current.amount,route.carryLimit);
   if(!decision||!commitments.acquire(b.buyer,recoveryOwner,c.stepTicks))throw Error("Invalid provisioning return admission");
   let eventId;
   try{
    if(amount)eventId=ledger.carryPurchase({merchant:b.merchant,buyer:b.buyer,to:b.delivery.region,quantity:amount,returnContext:{blocked:blocked.id,decision}},{expectedRevision:world.revision}).eventId;
    else eventId=world.transferRanges({expectedRevision:world.revision,from:person.region,to:b.delivery.region,template:"human",state:person.state,ranges:[{start:b.buyer,end:b.buyer+1n}],movementId:"household.provisioning-travel.v1",reason:"Independently selected provisioning return",causes:links([blocked.id,decision,hh.lastMembershipEvent,...checks.map(r=>r.lastEvent)]),evidence:{version:1,journey:c.id,merchant:b.merchant,buyer:b.buyer,household:b.household,mode:"back",recovery:blocked.id,decision,checks}}).id;
   }finally{commitments.release(b.buyer,recoveryOwner)}
   onReturn?.(b.buyer,eventId);return idle();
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
    const maximum=min(q.shortfall,min(route.carryLimit,c.maxQuantity));
    const purchased=checkout(world,c,route,q,person,maximum,p.last===null?{}:{journeyEvent:p.last});
    if(purchased)return next("back",purchased.eventId);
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
  const c=specs.get(task.key),p=task.payload;if(!c||c.binding.buyer!==actor||!["home","recover"].includes(p?.mode)||!same(p.config,c))return null;
  if(c.departureWindowTicks!==undefined&&p.mode==="home"&&!windowSample(c,task.at))throw Error("Invalid provisioning window boundary");
  const world=scheduler.world,b=c.binding,person=world.locate(actor),route=ledger.purchaseRoute(b.merchant,actor,c.tenderAccount),home=route.stops.length-1;
  if(p.mode==="recover"){
   const blocked=recoveryWitness(world,c,route,p.last);
   if(task.at<blocked.at+recoveryEvery||(task.at-blocked.at)%recoveryEvery!==0n)throw Error("Invalid provisioning recovery cadence");
   if(person.template!=="human"||!eligible.has(person.state)||person.region!==route.stops[0].region)return null;
   const hh=households.household(b.household.home,b.household.index);if(!hh.members.some(m=>m.ordinal===actor&&m.age==="adult"))return null;
   const cargo=min(ledger.deliveryState(b.merchant,actor).stocks[0].amount,route.carryLimit);
   return {actor,owner:rule+":"+c.id+":recover",duration:c.stepTicks,weight:1,context:{kind:"return",home:b.delivery.region,blocked:blocked.id,travelTicks:c.stepTicks,merchant:b.merchant,cargo}};
  }
  if(person.region!==b.delivery.region)return localDeliveryOffer(world,c,route)??localPurchaseOffer(world,c,route);
  if(route.portableAsset)return null;
  if(person.template!=="human"||!eligible.has(person.state)||person.region!==b.delivery.region||!prospective&&!route.stops[home].requires.every(q=>world.condition(q.region,q.id)?.value===q.value))return null;
  const hh=households.household(b.household.home,b.household.index);if(!hh.members.some(m=>m.ordinal===actor&&m.age==="adult"))return null;
  const q=planHouseholdPurchase({world,households,ledger},{binding:b,requirements:c.requirements,expectedRevision:world.revision}),balance=ledger.account(c.tenderAccount).balance;
  if((q.routeOutstanding??q.outstanding)===0n&&(!q.complete||!q.shortfall||balance<route.quote.perLot))return null;
  return {actor,owner:rule+":"+c.id,duration:(BigInt(2*home+1)*c.stepTicks+(c.encounterWaitTicks??0n)),weight:1,context:{kind:"provisioning",merchant:b.merchant,routeOutstanding:q.routeOutstanding??q.outstanding,target:q.target,available:q.available,outstanding:q.outstanding,shortfall:q.shortfall,balance,price:route.quote.perLot}};
 },priority);
 scheduler.register({id:rule,...(windowProfile?{saveState:()=>windowProfile,loadState:v=>{if(!same(v,windowProfile))throw Error("Incompatible provisioning window profile")}}:{}),execute:({world,time,activation,schedule})=>{
  const c=specs.get(activation.key),p=activation.payload;
  if(!c||!same(p?.config,c)||!["home","out","back","encounter","recover"].includes(p.mode)||p.mode==="recover"&&!strandedReturns||p.mode==="encounter"&&c.encounterWaitTicks===undefined||!(p.last===null||Number.isSafeInteger(p.last)&&p.last>0&&p.last<=world.eventCount))throw Error("Invalid provisioning activation payload");
  if(c.departureWindowTicks!==undefined&&p.mode==="home"&&!windowSample(c,time))throw Error("Invalid provisioning window boundary");
  const result=step(world,c,p,activation);
  if(result.mode==="home"||result.mode==="recover")commitments?.release(c.binding.buyer,rule+":"+c.id);
  schedule(rule,{key:c.id,at:time+result.delay,priority,payload:{config:c,mode:result.mode,last:result.last}});
 }});
 if(seed)for(const c of [...specs.values()].sort((a,b)=>cmp(a.id,b.id)))scheduler.schedule(rule,{key:c.id,at:c.firstAt,priority,payload:{config:c,mode:"home",last:null}});
 const portableSpecs=new Map([...specs].filter(([,c])=>ledger.purchaseRoute(c.binding.merchant,c.binding.buyer,c.tenderAccount).portableAsset));
 if(portableSpecs.size){
  const portableRule=rule+".portable",portablePriority=priority+1;
  function offerPortable(task,actor){
   const c=portableSpecs.get(task.key),b=c?.binding,w=scheduler.world;
   if(!c||b.buyer!==actor||!same(task.payload,{id:c.id}))return null;
   const p=w.locate(actor);
   if(p.template!=="human"||!eligible.has(p.state)||!households.household(b.household.home,b.household.index).members.some(m=>m.ordinal===actor&&m.age==="adult"))return null;
   const v=ledger.deliveryState(b.merchant,actor),a=v.portable,collection=v.stocks[0],destination=v.stocks.at(-1),held=a.lots.filter(l=>l.holder.kind==="person"&&l.holder.id===actor).reduce((sum,l)=>sum+l.amount,0n);
   const phase=p.region===collection.region?"pickup":p.region===destination.region?"deposit":null;
   if(!phase)return null;
   const pickup=phase==="pickup",quantity=pickup?min(collection.amount,v.carryLimit-a.quantity):held,sourceEvent=pickup?collection.lastEvent:a.lastEvent;
   if(quantity<=0n||!Number.isSafeInteger(sourceEvent))return null;
   // A divided lot's last global custody change need not be observed by its owner.
   // Only a source occurrence this exact actor participated in enters a decision.
   const e=w.events(sourceEvent-1,1)[0],own=r=>r?.template==="human"&&r.count===1n&&r.ranges?.length===1&&r.ranges[0].start===actor&&r.ranges[0].end===actor+1n;
   if(!(e?.kind==="activity"&&own(e)||e?.kind==="transfer"&&own(e)||e?.kind==="resource-flow"&&e.flowKind==="custody"&&e.flowId==="economy.portable-purchase.v1"&&own(e.participants)||e?.kind==="interaction"&&e.observation===true&&e.batches===1n&&e.participants.every(r=>r.count===1n&&r.ranges?.length===1&&r.ranges[0].end===r.ranges[0].start+1n)&&e.participants.some(own)))return null;
   const revision=w.revision,storageRoute=pickup&&pickupRoute?pickupRoute({actor,merchant:b.merchant,region:destination.region}):null;
   if(w.revision!==revision)throw Error("Pickup route projection mutated world");
   // In route-aware mode an unknown path does not imply an invented trip.
   if(pickup&&pickupRoute&&!storageRoute)return null;
   return {actor,owner:portableRule+":"+c.id+":"+phase,duration:c.stepTicks,weight:1,context:{kind:"portablePurchase",merchant:b.merchant,asset:a.asset.id,phase,region:p.region,home:destination.region,quantity,sourceEvent,custodyEvent:a.lastEvent,travelTicks:c.stepTicks,...(storageRoute?{storageRoute,...(c.purchaseContinuation?{completionHome:true}:{})}: {})}};
  }
  competition.registerSource(portableRule,offerPortable,portablePriority);
  scheduler.register({id:portableRule,execute:({world,time,activation,schedule})=>{
   const c=portableSpecs.get(activation.key);
   if(!c||!same(activation.payload,{id:c.id}))throw Error("Invalid portable purchase activation");
   const actor=c.binding.buyer,x=offerPortable(activation,actor);
   if(x&&competition.authorize(activation,actor,x.owner)){
    const decision=competition.witness(actor,x.owner);
    if(!decision||!commitments.acquire(actor,x.owner,x.duration))throw Error("Invalid portable purchase admission");
    try{ledger.movePortablePurchase({merchant:x.context.merchant,buyer:actor,phase:x.context.phase,quantity:x.context.quantity,assent:true,localDecision:decision},{expectedRevision:world.revision});}
    finally{commitments.release(actor,x.owner)}
   }
   schedule(portableRule,{key:c.id,at:time+c.stepTicks,priority:portablePriority,payload:{id:c.id}});
  }});
  if(seed)for(const c of portableSpecs.values())scheduler.schedule(portableRule,{key:c.id,at:c.firstAt,priority:portablePriority,payload:{id:c.id}});
 }
 return rule;
}
export {normalizeJourney,installProvisioningJourneys,nextProvisioningEncounter};
