// A host-neutral reference economy. Household demand is resolved at the
// residential-pool level, not as an invented ledger for each household.
// Every actual trip, service attempt, cargo debit and arrival is committed.
import {stratifiedRanges,selectExact} from "./selection.mjs";
const WALK=["susceptible","resistant","incubating"],LIVE=[...WALK,"ill"],ALL=[...LIVE,"dead","infected-corpse","reanimated","destroyed"];
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n),min=(...xs)=>xs.reduce((a,b)=>a<b?a:b),max=(a,b)=>a>b?a:b,ceil=(n,d)=>(n+d-1n)/d;
const FOOD="food",PACK="grocery-cargo";
const line=(region,id,amount)=>({region,id,unit:"q",amount});
const rawRanges=rs=>rs.map(({start,end})=>({start,end}));
function normalizeCommerce(raw,{version,places,dayTicks}){
 const keys=["version","triggerPerResident","targetPerResident","carryPerShopper","deliveryPerTick","storeReservePerOccupant","maxShoppersPerHome"];
 const bad=()=>{throw Error("Invalid commerce contract")};
 if(version!==2||!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!keys.includes(k))||raw.version!==1)bad();
 const num=k=>{const n=raw[k];if(!Number.isSafeInteger(n)||n<1||n>1000000)bad();return n};
 const c={version:1,...Object.fromEntries(keys.slice(1).map(k=>[k,num(k)]))};
 if(c.triggerPerResident>=c.targetPerResident||places.filter(p=>p.purpose==="retail").some(p=>p.visitorStart<p.start+2||p.visitorStart+4>p.end||p.end+1>=dayTicks))bad();
 return c;
}
function initializeCommerce(w,c){
 for(const p of c.places.filter(p=>p.purpose==="retail")){
  w.defineCondition({region:p.id,id:"grocery-deliveries",value:true});
  w.defineResource({region:p.lane,id:PACK,unit:"q",amount:0n});
 }
}
function installCommerce(scheduler,configs,{regions,move,members,phase,open,assignmentGroup,homeGroup}){
 const w=scheduler.world,cities=new Map(configs.filter(c=>c.commerce).map(c=>[c.city,c]));
 const stock=(id,key=FOOD)=>w.resource(id,key).amount;
 const get=(a)=>{const c=cities.get(a.city),p=c?.places.find(p=>p.id===a.place&&p.purpose==="retail");if(!c||!p)throw Error("Unknown commerce destination");return {c,p}};
 const ev=(c,p,extra)=>({city:c.city,source:c.source,purpose:"grocery-replenishment",place:p.id,...extra});
 const living=(c,home)=>size(w.groupRanges(homeGroup(c,home),{template:"human"}).filter(r=>LIVE.includes(r.state)));
 const select=(rs,n,seed)=>selectExact(rs,stratifiedRanges(rs,n,{seed})).selected;
 const exact=(rs,region,states)=>rs.length?w.identityRanges({ranges:rs,template:"human"}).filter(r=>r.region===region&&states.includes(r.state)):[];
 const record=(region,rs,id,evidence,causes=[])=>{const result=[];for(const state of WALK){const ranges=rs.filter(r=>r.state===state);if(ranges.length)result.push(w.recordParticipation({expectedRevision:w.revision,region,activityId:id,template:"human",state,ranges,reason:id,evidence,causes}).id)}return result};
 const convert=(from,fromId,to,toId,amount,flowId,reason,evidence,causes=[])=>w.commitResourceFlow({expectedRevision:w.revision,flowId,kind:fromId===toId?"transport":"production",inputs:[line(from,fromId,amount)],outputs:[line(to,toId,amount)],reason,evidence,causes}).id;
 function replenish(c,time){
  const stores=c.places.filter(p=>p.purpose==="retail"),producers=c.places.filter(p=>p.purpose==="food-work");
  for(const p of stores){
   if(!w.condition(p.id,"grocery-deliveries").value||!open(p))continue;
   let remaining=BigInt(c.commerce.deliveryPerTick),need=max(0n,regions.get(p.id).model.foodTarget-stock(p.id));
   for(const source of producers){
    if(!open(source))continue;
    const floor=w.summary(source.id).total*4n,available=max(0n,stock(source.id)-floor),n=min(remaining,need,available);
    if(n){convert(source.id,FOOD,p.id,FOOD,n,"commerce.restock","Deliver grocery inventory",ev(c,p,{supplier:source.id,amount:n,classification:"abstract stock delivery; no vehicle inferred"}));remaining-=n;need-=n}
   }
  }
 }
 function depart(c,p,time,schedule){
  if(!open(p)||w.summary(p.lane).total)return;
  const staff=members(assignmentGroup(c,p,"staff"),p.id,WALK);
  // A place is available on the basis of declared operation and present
  // staff. The customer does not inspect actual stock before the trip.
  if(!staff.length)return;
  const q=c.commerce,homes=[...c.homes],offset=Number(time/BigInt(c.dayTicks)%BigInt(homes.length)),ordered=homes.slice(offset).concat(homes.slice(0,offset));
  let room=max(0n,regions.get(p.id).model.livingCapacity-w.summary(p.id).total),manifest=[],causes=[];
  for(const home of ordered){
   if(w.condition(home,"alert").value)continue;
   const population=living(c,home),current=stock(home),trigger=population*BigInt(q.triggerPerResident),target=population*BigInt(q.targetPerResident);
   if(!population||current>=trigger)continue;
   const deficit=target-current,eligible=w.groupRanges("geography.adults",{region:home,template:"human"}).filter(r=>WALK.includes(r.state));
   // Existing assigned adult residence membership, not a random visitor.
   const rs=intersect(eligible,w.groupMembers(homeGroup(c,home)));
   const n=min(size(rs),room,ceil(deficit,BigInt(q.carryPerShopper)),BigInt(q.maxShoppersPerHome));
   if(!n)continue;
   const chosen=select(rs,n,home+":"+p.id+":"+time+":grocery");
   const details=ev(c,p,{home,stockBefore:current,trigger,target,requested:min(deficit,n*BigInt(q.carryPerShopper)),classification:"residential-pool demand, not individual pantry",departedAt:time,earliestArrival:time+1n});
   const pressure=record(home,chosen,"commerce.replenishment-intention",details);
   const departures=move(home,p.lane,chosen,"Depart to replenish residential food stock",details,pressure);
   manifest.push({home,ranges:rawRanges(chosen),requested:details.requested,departures});causes.push(...departures);room-=n;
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
   const arrivals=move(p.lane,p.id,[...w.ranges(p.lane)],"Arrive for grocery shopping",ev(c,p,{departedAt:a.departedAt,arrivedAt:time}),a.causes);
   if(w.summary(p.lane).total)throw Error("Shopping lane not cleared");
   schedule("commerce.checkout",{key:p.lane,at:time+1n,priority:-300,payload:{...a,arrivals,arrivedAt:time}});
  }});
  scheduler.register({id:"commerce.checkout",execute:({activation,time,schedule})=>{
   const a=activation.payload,{c,p}=get(a);if(a.arrivedAt+1n!==time||w.summary(p.lane).total)throw Error("Invalid shopping checkout boundary");
   const q=c.commerce,staff=members(assignmentGroup(c,p,"staff"),p.id,WALK);
   let slots=open(p)?size(staff)*BigInt(p.visitorsPerStaff):0n;
   let available=max(0n,stock(p.id)-w.summary(p.id).total*BigInt(q.storeReservePerOccupant));
   const returns=[],departures=[];
   for(const m of a.manifest){
    const shoppers=exact(m.ranges,p.id,WALK),attempts=record(p.id,shoppers,"commerce.checkout-attempt",ev(c,p,{home:m.home,requested:m.requested,stockAvailable:available,staffCapacity:slots}),a.arrivals);
    const n=min(size(shoppers),slots,ceil(min(available,m.requested),BigInt(q.carryPerShopper)));
    const buyers=select(shoppers,n,m.home+":"+p.id+":"+time+":checkout"),amount=min(available,m.requested,n*BigInt(q.carryPerShopper));
    let purchase=null;
    if(amount){
     const completed=record(p.id,buyers,"commerce.checkout-completed",ev(c,p,{home:m.home,amount,requested:m.requested}),attempts);
     // Same physical quantity packed into cargo; no production boundary.
     purchase=convert(p.id,FOOD,p.lane,PACK,amount,"commerce.purchase","Pack purchased food for return journey",ev(c,p,{home:m.home,amount,requested:m.requested,classification:"finite in-kind exchange; currency not modeled"}),completed);
     available-=amount;slots-=n;
    }
    const failed=size(shoppers)-n,rest=selectExact(shoppers,rawRanges(buyers)).rest;
    if(failed)record(p.id,rest,"commerce.checkout-unfulfilled",ev(c,p,{home:m.home,requested:m.requested,fulfilled:amount,reason:!open(p)?"alert":!slots?"staff-capacity":!available?"stock":"partial-demand"}),attempts);
    const links=[...attempts,...(purchase===null?[]:[purchase])],ids=move(p.id,p.lane,shoppers,"Return from grocery shopping",ev(c,p,{home:m.home,amount,departedAt:time,earliestArrival:time+1n}),links);
    if(ids.length){departures.push(...ids);returns.push({home:m.home,ranges:rawRanges(shoppers),buyers:rawRanges(buyers),amount,purchase})}
   }
   if(departures.length)schedule("commerce.home",{key:p.lane,at:time+1n,priority:-1400,payload:{city:c.city,place:p.id,departedAt:time,returns,departures}});
  }});
  scheduler.register({id:"commerce.home",execute:({activation,time})=>{
   const a=activation.payload,{c,p}=get(a);if(a.departedAt+1n!==time)throw Error("Invalid grocery return time");
   for(const m of a.returns){
    const actual=exact(m.ranges,p.lane,ALL),carriers=exact(m.buyers,p.lane,LIVE),count=size(m.buyers);
    const arrived=move(p.lane,m.home,actual,"Arrive home from grocery shopping",ev(c,p,{home:m.home,departedAt:a.departedAt,arrivedAt:time}),a.departures);
    const delivered=count?m.amount*size(carriers)/count:0n;
    if(delivered)convert(p.lane,PACK,m.home,FOOD,delivered,"commerce.delivery","Deliver carried groceries to residential stock",ev(c,p,{home:m.home,amount:delivered,purchased:m.amount}),[...arrived,m.purchase]);
    // Any undelivered cargo stays physically in the lane. It is not
    // silently credited to a household or allocated to later shoppers.
   }
   if(w.summary(p.lane).total)throw Error("Unresolved grocery return manifest");
  }});
  scheduler.register({id:"commerce.delivery-signal",execute:({activation})=>{
   const a=activation.payload,{p}=get(a);if(typeof a.open!=="boolean")throw Error("Invalid delivery signal");
   const prior=w.condition(p.id,"grocery-deliveries");if(prior.value!==a.open)w.setCondition({expectedRevision:w.revision,region:p.id,id:"grocery-deliveries",value:a.open,reason:"Explicit supply availability signal",evidence:{source:"scenario-signal"}});
  }});
 }
 return {depart,replenish};
}
export {normalizeCommerce,initializeCommerce,installCommerce};
