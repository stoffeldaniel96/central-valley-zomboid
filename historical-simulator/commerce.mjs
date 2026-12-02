import {supplyPermission,operator} from "./organizations.mjs";
import {serviceCapacity} from "./institutional-capacity.mjs";
// A host-neutral reference economy. Household demand is resolved at the
// residential-pool level, not as an invented ledger for each household.
// Every actual trip, service attempt, cargo debit and arrival is committed.
import {stratifiedRanges,selectExact} from "./selection.mjs";
import {normalizeAcquisition,acquisitionSpec,isDestination,isSupplier,projectAcquisitionMotivation} from "./acquisition-template.mjs";
import {compileMotivation} from "./motivation-template.mjs";
const WALK=["susceptible","resistant","incubating"],LIVE=[...WALK,"ill"],ALL=[...LIVE,"dead","infected-corpse","reanimated","destroyed"];
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n),min=(...xs)=>xs.reduce((a,b)=>a<b?a:b),max=(a,b)=>a>b?a:b,ceil=(n,d)=>(n+d-1n)/d;
const line=(region,id,amount,unit)=>({region,id,unit,amount});
const rawRanges=rs=>rs.map(({start,end})=>({start,end}));
function normalizeCommerce(raw,{version,places,dayTicks}){
 if(raw?.version===2)return normalizeAcquisition(raw,{version,places,dayTicks});
 const keys=["version","triggerPerResident","targetPerResident","carryPerShopper","deliveryPerTick","storeReservePerOccupant","maxShoppersPerHome"];
 const bad=()=>{throw Error("Invalid commerce contract")};
 if(version!==2||!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!keys.includes(k))||raw.version!==1)bad();
 const num=k=>{const n=raw[k];if(!Number.isSafeInteger(n)||n<1||n>1000000)bad();return n};
 const c={version:1,...Object.fromEntries(keys.slice(1).map(k=>[k,num(k)]))};
 if(c.triggerPerResident>=c.targetPerResident||places.filter(p=>p.purpose==="retail").some(p=>p.visitorStart<p.start+2||p.visitorStart+4>p.end||p.end+1>=dayTicks))bad();
 return c;
}
function initializeCommerce(w,c){
 const q=acquisitionSpec(c),city=w.summary(c.city).total;
 if(q.initial){
  for(const home of c.homes)w.defineResource({region:home,id:q.stock,unit:q.unit,amount:w.summary(home).total*BigInt(q.initial.homePerResident)});
  for(const p of c.places.filter(p=>isSupplier(c,p)))w.defineResource({region:p.id,id:q.stock,unit:q.unit,amount:city*BigInt(q.initial.supplierPerCity)});
 }
 for(const p of c.places.filter(p=>isDestination(c,p))){
  w.defineCondition({region:p.id,id:q.deliveryCondition,value:true});
  w.defineResource({region:p.lane,id:q.cargo,unit:q.unit,amount:0n});
  if(q.initial)w.defineResource({region:p.id,id:q.stock,unit:q.unit,amount:city*BigInt(q.initial.destinationPerCity)});
 }
}
function installCommerce(scheduler,configs,{regions,move,members,phase,open,assignmentGroup,homeGroup}){
 const w=scheduler.world,cities=new Map(configs.filter(c=>c.commerce).map(c=>[c.city,c]));
 const models=new Map([...cities.values()].filter(c=>c.commerce.version===2).map(c=>[c.city,compileMotivation(c.commerce.motivation)]));
 const stock=(c,id,key=acquisitionSpec(c).stock)=>w.resource(id,key).amount;
 const get=(a)=>{const c=cities.get(a.city),p=c?.places.find(p=>p.id===a.place&&isDestination(c,p));if(!c||!p)throw Error("Unknown commerce destination");return {c,p}};
 const ev=(c,p,extra)=>({city:c.city,source:c.source,purpose:acquisitionSpec(c).purpose,place:p.id,...(operator(c,p)?{organization:operator(c,p).id}:{}),...(c.commerce.version===2?{acquisitionTemplate:c.commerce.id,resource:c.commerce.stock,resourceLabel:c.commerce.label,customerGroup:c.commerce.customerGroup,deliveryCondition:c.commerce.deliveryCondition}:{}),...extra});
 const living=(c,home)=>size(w.groupRanges(homeGroup(c,home),{template:"human"}).filter(r=>LIVE.includes(r.state)));
 const select=(rs,n,seed)=>selectExact(rs,stratifiedRanges(rs,n,{seed})).selected;
 const exact=(rs,region,states)=>rs.length?w.identityRanges({ranges:rs,template:"human"}).filter(r=>r.region===region&&states.includes(r.state)):[];
 const record=(region,rs,id,evidence,causes=[])=>{const result=[];for(const state of WALK){const ranges=rs.filter(r=>r.state===state);if(ranges.length)result.push(w.recordParticipation({expectedRevision:w.revision,region,activityId:id,template:"human",state,ranges,reason:id,evidence,causes}).id)}return result};
 const convert=(c,from,fromId,to,toId,amount,flowId,reason,evidence,causes=[])=>w.commitResourceFlow({expectedRevision:w.revision,flowId,kind:fromId===toId?"transport":"production",inputs:[line(from,fromId,amount,acquisitionSpec(c).unit)],outputs:[line(to,toId,amount,acquisitionSpec(c).unit)],reason,evidence,causes}).id;
 function replenish(c,time){
  const q=acquisitionSpec(c),stores=c.places.filter(p=>isDestination(c,p)),producers=c.places.filter(p=>isSupplier(c,p));
  for(const p of stores){
   if(!w.condition(p.id,acquisitionSpec(c).deliveryCondition).value||!open(p))continue;
   let remaining=BigInt(q.deliveryPerTick),target=q.initial?regions.get(c.city).population*BigInt(q.initial.destinationTargetPerCity):regions.get(p.id).model.foodTarget,need=max(0n,target-stock(c,p.id));
   for(const source of producers){
    if(!open(source))continue;
    const permission=supplyPermission(w,c,source,p);if(!permission.allowed)continue;
    const floor=w.summary(source.id).total*BigInt(q.supplierReservePerOccupant),available=max(0n,stock(c,source.id)-floor),n=min(remaining,need,available);
    if(n){convert(c,source.id,q.stock,p.id,q.stock,n,"commerce.restock",q.version===1?"Deliver grocery inventory":"Replenish "+q.label+" inventory",ev(c,p,{supplier:source.id,amount:n,classification:"abstract stock delivery; no vehicle inferred",...(permission.relationship?{supplyRelationship:permission.relationship}:{})}),permission.causes);remaining-=n;need-=n}
   }
  }
 }
 function depart(c,p,time,schedule){
  if(!open(p)||w.summary(p.lane).total)return;
  const staff=members(assignmentGroup(c,p,"staff"),p.id,WALK);
  // A place is available on the basis of declared operation and present
  // staff. The customer does not inspect actual stock before the trip.
  if(!staff.length)return;
  const q=acquisitionSpec(c),homes=[...c.homes],offset=Number(time/BigInt(c.dayTicks)%BigInt(homes.length)),ordered=homes.slice(offset).concat(homes.slice(0,offset));
  let room=max(0n,regions.get(p.id).model.livingCapacity-w.summary(p.id).total),manifest=[],causes=[];
  for(const home of ordered){
   if(w.condition(home,"alert").value)continue;
   const population=living(c,home),current=stock(c,home),trigger=q.version===1?population*BigInt(q.triggerPerResident):null,target=population*BigInt(q.targetPerResident);
   if(!population||current>=target||q.version===1&&current>=trigger)continue;
   const deficit=target-current,eligible=w.groupRanges(q.customerGroup,{region:home,template:"human"}).filter(r=>WALK.includes(r.state));
   // Existing assigned adult residence membership, not a random visitor.
   const rs=intersect(eligible,w.groupMembers(homeGroup(c,home)));
   const n=min(size(rs),room,ceil(deficit,BigInt(q.carryPerShopper)),BigInt(q.maxShoppersPerHome));
   if(!n)continue;
   const requested=min(deficit,n*BigInt(q.carryPerShopper)),motivation=q.version===2?projectAcquisitionMotivation(q,{population,stock:current,requested,place:p.id},models.get(c.city)):null;
   if(motivation&&!motivation.eligible)continue;
   const chosen=select(rs,n,home+":"+p.id+":"+time+(q.version===1?":grocery":":"+q.id));
   const details=ev(c,p,{home,stockBefore:current,trigger,target,requested,...(motivation?{motivation}:{}),classification:"residential-pool demand, not individual pantry",departedAt:time,earliestArrival:time+1n});
   const pressure=record(home,chosen,"commerce.replenishment-intention",details);
   const departures=move(home,p.lane,chosen,q.version===1?"Depart to replenish residential food stock":"Depart to replenish "+q.label,details,pressure);
   manifest.push({home,ranges:rawRanges(chosen),requested:details.requested,departures});causes.push(...departures);room-=n;
  }
  if(manifest.length)schedule("commerce.arrive",{key:p.lane,at:time+1n,priority:-1400,payload:{city:c.city,place:p.id,departedAt:time,manifest,causes}});
 }
 // Competition adapter: preview the same acquisition mechanics without
 // moving anyone. Demand claims are shared across all destination offers.
 function competitionOffers(c,p,time,capacities,pending){
  if(!open(p)||w.summary(p.lane).total||!members(assignmentGroup(c,p,"staff"),p.id,WALK).length)return [];
  const q=acquisitionSpec(c),offers=[],siteKey="site:"+p.id;
  for(const home of c.homes){
   if(w.condition(home,"alert").value)continue;
   const population=living(c,home),current=stock(c,home),target=population*BigInt(q.targetPerResident),demandKey=JSON.stringify(["demand",c.city,home,q.stock]),outstanding=pending.get(demandKey)??0n,deficit=max(0n,target-current-outstanding);
   if(!population||!deficit)continue;
   if(!capacities.has(demandKey))capacities.set(demandKey,deficit);
   const eligible=w.groupRanges(q.customerGroup,{region:home,template:"human"}).filter(r=>WALK.includes(r.state)),rs=intersect(eligible,w.groupMembers(homeGroup(c,home)));
   if(!rs.length)continue;
   offers.push({id:JSON.stringify(["acquire",p.id,home]),kind:"acquire",place:p,home,ranges:rs,maximum:BigInt(q.maxShoppersPerHome),weight:c.coordination.acquisitionWeight,claims:[{key:siteKey,perEntity:1n},{key:demandKey,perEntity:BigInt(q.carryPerShopper),partial:true}],demandKey,
    project:({debits,balances})=>projectAcquisitionMotivation(q,{population,stock:current+outstanding+deficit-balances.get(demandKey),requested:debits.find(d=>d.key===demandKey).amount,place:p.id},models.get(c.city)),
    details:{home,stockBefore:current,target,outstanding,trigger:null,classification:"residential-pool demand, not individual pantry",departedAt:time,earliestArrival:time+1n}});
  }
  return offers;
 }
 function commitCompetition(c,p,time,schedule,entries){
  const manifest=[],causes=[];
  for(const {offer,allocation} of entries){
   const requested=allocation.debits.find(d=>d.key===offer.demandKey).amount,details=ev(c,p,{...offer.details,requested,motivation:allocation.projection,competition:allocation.competition});
   const pressure=record(offer.home,allocation.ranges,"commerce.replenishment-intention",details);
   const departures=move(offer.home,p.lane,allocation.ranges,"Depart to replenish "+acquisitionSpec(c).label,details,pressure);
   manifest.push({home:offer.home,ranges:rawRanges(allocation.ranges),requested,departures});causes.push(...departures);
  }
  if(manifest.length)schedule("commerce.arrive",{key:p.lane,at:time+1n,priority:-1400,payload:{city:c.city,place:p.id,departedAt:time,manifest,causes}});
 }
 // The range intersection below is deliberately exact even when residents
 // have moved between geographic pools. No identity is allocated here.
 function intersect(rs,groups){const out=[];let i=0,j=0;while(i<rs.length&&j<groups.length){const r=rs[i],g=groups[j],start=max(r.start,g.start),end=min(r.end,g.end);if(start<end)out.push({...r,start,end});if(r.end<=g.end)i++;else j++}return out}
 if(cities.size){
  scheduler.register({id:"commerce.arrive",execute:({activation,time,schedule})=>{
   const a=activation.payload,{c,p}=get(a);
   if(a.departedAt+1n!==time)throw Error("Invalid shopping arrival time");
   const arrivals=move(p.lane,p.id,[...w.ranges(p.lane)],c.commerce.version===1?"Arrive for grocery shopping":"Arrive for "+c.commerce.label,ev(c,p,{departedAt:a.departedAt,arrivedAt:time}),a.causes);
   if(w.summary(p.lane).total)throw Error("Shopping lane not cleared");
   schedule("commerce.checkout",{key:p.lane,at:time+1n,priority:-300,payload:{...a,arrivals,arrivedAt:time}});
  }});
  scheduler.register({id:"commerce.checkout",execute:({activation,time,schedule})=>{
   const a=activation.payload,{c,p}=get(a);if(a.arrivedAt+1n!==time||w.summary(p.lane).total)throw Error("Invalid shopping checkout boundary");
   const q=acquisitionSpec(c),staff=members(assignmentGroup(c,p,"staff"),p.id,WALK);
   const service=serviceCapacity(w,c,p,"checkout",open(p)?size(staff)*BigInt(p.visitorsPerStaff):0n);
   let slots=service.capacity;
   let available=max(0n,stock(c,p.id)-w.summary(p.id).total*BigInt(q.storeReservePerOccupant));
   const returns=[],departures=[];
   for(const m of a.manifest){
    const shoppers=exact(m.ranges,p.id,WALK),attempts=record(p.id,shoppers,"commerce.checkout-attempt",ev(c,p,{home:m.home,requested:m.requested,stockAvailable:available,staffCapacity:slots,...(service.institution?{institution:service.institution}:{})}),[...a.arrivals,...(service.causes??[])]);
    const n=min(size(shoppers),slots,ceil(min(available,m.requested),BigInt(q.carryPerShopper)));
    const buyers=select(shoppers,n,m.home+":"+p.id+":"+time+":checkout"),amount=min(available,m.requested,n*BigInt(q.carryPerShopper));
    let purchase=null;
    if(amount){
     const completed=record(p.id,buyers,"commerce.checkout-completed",ev(c,p,{home:m.home,amount,requested:m.requested}),attempts);
     // Same physical quantity packed into cargo; no production boundary.
     purchase=convert(c,p.id,q.stock,p.lane,q.cargo,amount,"commerce.purchase",q.version===1?"Pack purchased food for return journey":"Pack "+q.label+" for return journey",ev(c,p,{home:m.home,amount,requested:m.requested,classification:"finite in-kind exchange; currency not modeled"}),completed);
     available-=amount;slots-=n;
    }
    const failed=size(shoppers)-n,rest=selectExact(shoppers,rawRanges(buyers)).rest;
    if(failed)record(p.id,rest,"commerce.checkout-unfulfilled",ev(c,p,{home:m.home,requested:m.requested,fulfilled:amount,reason:!open(p)?"alert":!slots?"staff-capacity":!available?"stock":"partial-demand"}),attempts);
    const links=[...attempts,...(purchase===null?[]:[purchase])],ids=move(p.id,p.lane,shoppers,q.version===1?"Return from grocery shopping":"Return from "+q.label+" acquisition",ev(c,p,{home:m.home,amount,departedAt:time,earliestArrival:time+1n}),links);
    if(ids.length){departures.push(...ids);returns.push({home:m.home,ranges:rawRanges(shoppers),buyers:rawRanges(buyers),amount,purchase})}
   }
   if(departures.length)schedule("commerce.home",{key:p.lane,at:time+1n,priority:-1400,payload:{city:c.city,place:p.id,departedAt:time,returns,departures}});
  }});
  scheduler.register({id:"commerce.home",execute:({activation,time})=>{
   const a=activation.payload,{c,p}=get(a),q=acquisitionSpec(c);if(a.departedAt+1n!==time)throw Error("Invalid acquisition return time");
   for(const m of a.returns){
    const actual=exact(m.ranges,p.lane,ALL),carriers=exact(m.buyers,p.lane,LIVE),count=size(m.buyers);
    const arrived=move(p.lane,m.home,actual,q.version===1?"Arrive home from grocery shopping":"Arrive home from "+q.label+" acquisition",ev(c,p,{home:m.home,departedAt:a.departedAt,arrivedAt:time}),a.departures);
    const delivered=count?m.amount*size(carriers)/count:0n;
    if(delivered)convert(c,p.lane,q.cargo,m.home,q.stock,delivered,"commerce.delivery",q.version===1?"Deliver carried groceries to residential stock":"Deliver "+q.label+" to residential stock",ev(c,p,{home:m.home,amount:delivered,purchased:m.amount}),[...arrived,m.purchase]);
    // Any undelivered cargo stays physically in the lane. It is not
    // silently credited to a household or allocated to later shoppers.
   }
   if(w.summary(p.lane).total)throw Error("Unresolved grocery return manifest");
  }});
  scheduler.register({id:"commerce.delivery-signal",execute:({activation})=>{
   const a=activation.payload,{c,p}=get(a);if(typeof a.open!=="boolean")throw Error("Invalid delivery signal");
   const prior=w.condition(p.id,acquisitionSpec(c).deliveryCondition);if(prior.value!==a.open)w.setCondition({expectedRevision:w.revision,region:p.id,id:acquisitionSpec(c).deliveryCondition,value:a.open,reason:"Explicit supply availability signal",evidence:{source:"scenario-signal",...(c.commerce.version===2?{acquisitionTemplate:c.commerce.id,resource:c.commerce.stock,resourceLabel:c.commerce.label,deliveryCondition:c.commerce.deliveryCondition}:{})}});
  }});
 }
 return {depart,replenish,competitionOffers,commitCompetition};
}
export {normalizeCommerce,initializeCommerce,installCommerce};
