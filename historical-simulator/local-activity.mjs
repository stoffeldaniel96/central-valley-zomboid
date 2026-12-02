import {compileMembershipPolicies,resolveMembershipOpportunities} from "./membership-opportunities.mjs";
import {SocialLedger} from "./social-ledger.mjs";
import {compileRepresentativePolicies,resolveRepresentativeOpportunities} from "./representative-opportunities.mjs";
import {initializeAuthority,authoritySnapshot} from "./organizational-authority.mjs";
import {initializeOrganizations,facilityAccessible,changeOrganizationCondition,operator} from "./organizations.mjs";
import {initializeInstitutions,serviceCapacity,settleInstitution} from "./institutional-capacity.mjs";
import {ObligationCycles} from "./obligation-cycles.mjs";
import {TemporalMeasurements} from "./temporal-measurements.mjs";
import {projectOccurrence} from "./history-model.mjs";
import {normalizeCoordination,compileCoordination} from "./coordination-template.mjs";
import {allocateOpportunities,overlapCount} from "./opportunity-competition.mjs";
import {stratifiedRanges,selectExact} from "./selection.mjs";
import {installCommerce,initializeCommerce,normalizeCommerce} from "./commerce.mjs";
import {acquisitionSpec,isDestination,managesFood} from "./acquisition-template.mjs";
const HEALTHY=["susceptible","resistant"],WALKING=[...HEALTHY,"incubating"],STATES=[...WALKING,"ill","dead","infected-corpse","reanimated","destroyed"];
const PURPOSES=["food-work","service-work","school","retail","recreation"];
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const min=(a,b)=>a<b?a:b;
const homeGroup=(c,home)=>"local."+c.city+".home."+home;
const roleGroup=(c,purpose,role)=>"local."+c.city+"."+purpose+"."+role;
const byPurpose=(c,purpose)=>c.places.find(p=>p.purpose===purpose);
const assignmentKey=(c,p)=>c.version===2?p.id:p.purpose;
const assignmentGroup=(c,p,role)=>roleGroup(c,assignmentKey(c,p),role);
const localGroups=c=>[...c.homes.map(h=>homeGroup(c,h)),...c.places.flatMap(p=>[assignmentGroup(c,p,"staff"),...(p.purpose==="school"||p.purpose==="retail"||p.purpose==="recreation"?[assignmentGroup(c,p,"visitor")]:[])])];
function localActivityV1(raw,regions,sources){
 if(!Array.isArray(raw))throw Error("Local activity must be an array");
 const occupied=new Set(),cities=new Set();
 const result=raw.map(c=>{
  const bad=()=>{throw Error("Invalid local activity contract for "+c?.city)};
  if(!c||typeof c!=="object"||Object.keys(c).some(k=>!["version","city","source","dayTicks","homes","places","studentPercent","shoppingPercent","leisurePercent","commerce","coordination"].includes(k))||![1,2].includes(c.version)||cities.has(c.city)||!sources.has(c.source)||regions.get(c.city)?.model||!regions.has(c.city))bad();
  cities.add(c.city);
  const int=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)bad();return v};
  const dayTicks=int(c.dayTicks,24,168);
  const take=id=>{if(typeof id!=="string"||occupied.has(id)||!regions.get(id)?.model||regions.get(id).parent!==c.city)bad();occupied.add(id);return id};
  if(!Array.isArray(c.homes)||!c.homes.length||!Array.isArray(c.places)||(c.version===1?c.places.length!==PURPOSES.length:c.places.length<PURPOSES.length||c.places.length>64))bad();
  const homes=c.homes.map(take).sort();if(homes.some(h=>!regions.get(h).demographics||!regions.get(h).population))bad();
  const ps=new Set(),places=c.places.map(p=>{
   if(!p||Object.keys(p).some(k=>!["id","lane","purpose","start","end","visitorStart","staffWeight","visitorsPerStaff",...(c.version===2?["days","visitorDays","reference"]:[])].includes(k))||!PURPOSES.includes(p.purpose)||c.version===1&&ps.has(p.purpose))bad();ps.add(p.purpose);
   const id=take(p.id),lane=take(p.lane);if(regions.get(id).population||regions.get(lane).population||regions.get(lane).kind!=="local-transit")bad();
   const start=int(p.start,1,dayTicks-4),end=int(p.end,start+2,dayTicks-2),staffWeight=int(p.staffWeight,0,100),visitorsPerStaff=int(p.visitorsPerStaff,1,100);
   const visitorStart=p.visitorStart===null?null:int(p.visitorStart,start,end-2);
   if((["school","retail","recreation"].includes(p.purpose))!==(visitorStart!==null)||p.purpose==="food-work"&&c.version===1&&staffWeight!==0||p.purpose!=="food-work"&&!staffWeight)bad();
   const daySet=v=>{if(!Array.isArray(v)||!v.length||v.some(x=>!Number.isSafeInteger(x)||x<0||x>6)||new Set(v).size!==v.length)bad();return [...v].sort((a,b)=>a-b)};
   let extra={};if(c.version===2){const days=daySet(p.days),visitorDays=visitorStart===null?[]:daySet(p.visitorDays);if(visitorDays.some(x=>!days.includes(x)))bad();extra={days,visitorDays};if(p.reference!==undefined){const ref=p.reference;if(!ref||Object.keys(ref).some(k=>!["source","lon","lat","name"].includes(k))||!sources.has(ref.source)||typeof ref.name!=="string"||!Number.isFinite(ref.lon)||Math.abs(ref.lon)>180||!Number.isFinite(ref.lat)||Math.abs(ref.lat)>90)bad();extra.reference={...ref}}}
   return {id,lane,purpose:p.purpose,start,end,visitorStart,staffWeight,visitorsPerStaff,...extra};
  }).sort((a,b)=>a.purpose.localeCompare(b.purpose)||a.id.localeCompare(b.id));
  if(PURPOSES.some(p=>!ps.has(p))||places.filter(p=>p.purpose!=="food-work").reduce((n,p)=>n+p.staffWeight,0)!==100||c.version===2&&!places.filter(p=>p.purpose==="food-work").every(p=>p.staffWeight>0))bad();
  if(places.some(p=>p.purpose==="school"&&p.visitorStart!==p.start))bad();
  if(c.version===1&&places.some(p=>p.purpose!=="retail"&&p.purpose!=="recreation"&&p.end+1>byPurpose({places},"retail").visitorStart))bad();
  if(c.version===1&&byPurpose({places},"retail").end+1>byPurpose({places},"recreation").visitorStart)bad();
  // Local site leaves are mutually exclusive; there are no unclassified
  // children or extra baseline people within a detailed city.
  if([...regions.values()].filter(r=>r.parent===c.city).some(r=>!occupied.has(r.id)))bad();
  const commerce=c.commerce===undefined?undefined:normalizeCommerce(c.commerce,{version:c.version,places,dayTicks});
  const coordination=c.coordination===undefined?undefined:normalizeCoordination(c.coordination,{version:c.version,places,commerce});
  return {version:c.version,city:c.city,source:c.source,dayTicks,homes,places,...(commerce?{commerce}:{}),...(coordination?{coordination}:{}),studentPercent:int(c.studentPercent,0,100),shoppingPercent:int(c.shoppingPercent,0,100),leisurePercent:int(c.leisurePercent,0,100)};
 });
 return result.sort((a,b)=>a.city.localeCompare(b.city));
}
function initializeLocalActivity(w,configs){
 for(const c of configs){
  const groups=new Map(localGroups(c).map(id=>[id,[]]));
  const append=(g,rs)=>groups.get(g).push(...rs);
  for(const home of c.homes){
   const all=[...w.ranges(home)],adults=w.groupRanges("geography.adults",{region:home}),minors=w.groupRanges("geography.minors",{region:home});
   append(homeGroup(c,home),all);
   const distribute=(rs,places,role,seed)=>{
    const total=size(rs),weight=places.reduce((n,p)=>n+BigInt(role==="staff"?p.staffWeight:1),0n);let remaining=total;
    for(const [i,p] of places.entries()){const n=i===places.length-1?remaining:total*BigInt(role==="staff"?p.staffWeight:1)/weight,part=selectExact(rs,stratifiedRanges(rs,n,{seed:seed+":"+p.id}));append(assignmentGroup(c,p,role),part.selected);rs=part.rest;remaining-=n}
   };
   const food=w.groupRanges("geography.food-workers",{region:home});
   if(c.version===1)append(roleGroup(c,"food-work","staff"),food);else distribute(food,c.places.filter(p=>p.purpose==="food-work"),"staff",home+":food");
   let service=w.groupRanges("geography.service-workers",{region:home}),total=size(service),remaining=total;
   const servicePlaces=c.places.filter(p=>p.purpose!=="food-work");
   for(const [i,p] of servicePlaces.entries()){
    const n=i===servicePlaces.length-1?remaining:total*BigInt(p.staffWeight)/100n,chosen=stratifiedRanges(service,n,{seed:home+":"+p.purpose+":staff"}),parts=selectExact(service,chosen);
    append(assignmentGroup(c,p,"staff"),parts.selected);service=parts.rest;remaining-=n;
   }
   const pupils=selectExact(minors,stratifiedRanges(minors,size(minors)*BigInt(c.studentPercent)/100n,{seed:home+":pupils"})).selected;
   if(c.version===1)append(roleGroup(c,"school","visitor"),pupils);else distribute(pupils,c.places.filter(p=>p.purpose==="school"),"visitor",home+":pupils");
   for(const [purpose,percent,eligible] of [["retail",c.shoppingPercent,adults],["recreation",c.leisurePercent,all]]){
    if(c.commerce&&purpose===acquisitionSpec(c).destinationPurpose)continue;
    // A site's own staff are not also its visitors. Visitors may have
    // different primary occupations and may fail to travel if still away.
    const dests=c.places.filter(p=>p.purpose===purpose),staff=dests.flatMap(p=>groups.get(assignmentGroup(c,p,"staff"))).filter(r=>all.some(x=>x.start<=r.start&&r.end<=x.end));
    const base=selectExact(eligible,staff).rest;
    const visitors=selectExact(base,stratifiedRanges(base,size(base)*BigInt(percent)/100n,{seed:home+":"+purpose+":visitors"})).selected;
    if(c.version===1)append(roleGroup(c,purpose,"visitor"),visitors);else distribute(visitors,dests,"visitor",home+":"+purpose+":visitors");
   }
  }
  for(const [id,members] of groups)w.defineGroup({id,kind:id.includes(".home.")?"residence":"daily-assignment",members});
  if(c.commerce)initializeCommerce(w,c);
  initializeInstitutions(w,c);
  initializeOrganizations(w,c);
  initializeAuthority(w,c,assignmentGroup);
 }
}
function installLocalActivity(scheduler,configs,{resume=false,regions}){
 const w=scheduler.world,byCity=new Map(configs.map(c=>[c.city,c]));
 if(!configs.length)return;
 const line=(region,amount)=>({region,id:"food",unit:"q",amount});
 const food=region=>w.resource(region,"food").amount;
 const allPlaces=c=>[...c.homes,...c.places.flatMap(p=>[p.id,p.lane])];
 const members=(group,region,states)=>w.groupRanges(group,{region,template:"human"}).filter(r=>states.includes(r.state));
 const move=(from,to,rs,reason,evidence,causes=[])=>{
  const ids=[];for(const state of STATES){const ranges=rs.filter(r=>r.state===state);if(ranges.length)ids.push(w.transferRanges({expectedRevision:w.revision,from,to,template:"human",state,ranges,reason,evidence,causes}).id)}return ids
 };
 const attendance=(region,rs,id,evidence)=>{
  const ids=[];for(const state of WALKING){const ranges=rs.filter(r=>r.state===state);if(ranges.length)ids.push(w.recordParticipation({expectedRevision:w.revision,region,activityId:id,template:"human",state,ranges,reason:"Resolved "+id,evidence}).id)}return ids
 };
 const phase=(time,c)=>Number(time%BigInt(c.dayTicks));
 const open=(p)=>!w.condition(p.id,"alert").value&&facilityAccessible(w,byCity.get(siteCity.get(p.id)),p);
 const siteCity=new Map(configs.flatMap(c=>c.places.map(p=>[p.id,c.city])));
 const commerce=installCommerce(scheduler,configs,{regions,move,members,phase,open,assignmentGroup,homeGroup});
 if(configs.some(c=>c.coordination?.organizations))scheduler.register({id:"organization.signal",execute:({activation})=>{const a=activation.payload,c=byCity.get(a.city);if(!c)throw Error("Unknown organization city");changeOrganizationCondition(w,c,a)}});
 const membershipModels=new Map(configs.filter(c=>c.coordination?.membership).map(c=>[c.city,compileMembershipPolicies(c)]));
 const representativeModels=new Map(configs.filter(c=>c.coordination?.representatives).map(c=>[c.city,compileRepresentativePolicies(c)]));
 const coordinationModels=new Map(configs.filter(c=>c.coordination).map(c=>[c.city,compileCoordination(c.coordination)]));
 const temporal=new Map(configs.filter(c=>c.coordination?.temporal).map(c=>[c.city,new TemporalMeasurements(c.coordination.temporal,{identityLimit:w.summary("world").total})]));
 const obligations=new Map(configs.filter(c=>c.coordination?.obligations).map(c=>[c.city,new ObligationCycles()]));
 const social=new Map(configs.filter(c=>c.coordination?.social).map(c=>[c.city,new SocialLedger(c.coordination.social)]));
 const temporalHooks=temporal.size||obligations.size||social.size?{saveState:()=>({version:1,cities:[...temporal].map(([city,ledger])=>({city,state:ledger.checkpoint()})),...(obligations.size?{obligations:[...obligations].map(([city,cycles])=>({city,cycles:cycles.checkpoint()}))}:{}),...(social.size?{social:[...social].map(([city,ledger])=>({city,state:ledger.checkpoint()}))}:{})}),loadState:s=>{
  if(s?.version!==1||!Array.isArray(s.cities)||s.cities.length!==temporal.size||new Set(s.cities.map(x=>x.city)).size!==temporal.size)throw Error("Invalid local temporal checkpoint");
  for(const {city,state} of s.cities){const ledger=temporal.get(city);if(!ledger)throw Error("Unknown temporal city");ledger.restore(state,{time:w.time,eventCount:w.eventCount})}
  if(obligations.size){if(!Array.isArray(s.obligations)||s.obligations.length!==obligations.size||new Set(s.obligations.map(x=>x.city)).size!==obligations.size)throw Error("Invalid local obligation state");
   for(const row of s.obligations){const cycles=obligations.get(row.city),c=byCity.get(row.city);if(!cycles)throw Error("Unknown obligation city");cycles.restore(row.cycles,{time:w.time,eventCount:w.eventCount,policies:c.coordination.obligations.policies,places:c.places,identityLimit:w.summary("world").total})}
  }
  if(social.size){if(!Array.isArray(s.social)||s.social.length!==social.size||new Set(s.social.map(x=>x.city)).size!==social.size)throw Error("Invalid local social state");for(const row of s.social){const ledger=social.get(row.city);if(!ledger)throw Error("Unknown social city");ledger.restore(row.state,{world:w})}}
 }}:{};
 const LIVING=[...WALKING,"ill"];
 const feedback=(c,ids)=>{const ledger=temporal.get(c.city);if(ledger)for(const id of ids)ledger.consume(projectOccurrence(w.events(id-1,1)[0]))};

 function coordinatedDepartures(c,time,t,weekday,schedule){
  const candidates=[],capacities=new Map(),pending=new Map(),model=coordinationModels.get(c.city);
  const q=acquisitionSpec(c);
  // Outstanding demands remain reserved from departure until delivery.
  // Read the existing explicit manifests, which already survive checkpoints.
  for(const rule of ["commerce.arrive","commerce.checkout","commerce.home"])for(const task of scheduler.pendingExplicit(rule)){
   const a=task.payload;if(a.city!==c.city)continue;
   for(const m of a.manifest??a.returns??[]){const key=JSON.stringify(["demand",c.city,m.home,q.stock]),amount=m.requested??m.amount;pending.set(key,(pending.get(key)??0n)+amount)}
  }
  for(const p of c.places){
   if(!open(p)||w.summary(p.lane).total)continue;
   const staffDay=p.days.includes(weekday),visitorDay=!isDestination(c,p)&&p.visitorDays.includes(weekday);
   const roles=[...(staffDay&&t===p.start?["staff"]:[]),...(visitorDay&&t===p.visitorStart?["visitor"]:[])];
   const acquire=isDestination(c,p)&&staffDay&&t===p.visitorStart;
   if(!roles.length&&!acquire)continue;
   const key="site:"+p.id,room=regions.get(p.id).model.livingCapacity-w.summary(p.id).total;
   if(room<=0n)continue;capacities.set(key,room);
   if(acquire)candidates.push(...commerce.competitionOffers(c,p,time,capacities,pending));
   for(const role of roles)for(const home of c.homes){
    if(w.condition(home,"alert").value)continue;
    const ranges=members(assignmentGroup(c,p,role),home,WALKING);
    if(!ranges.length)continue;
    const ledger=temporal.get(c.city),m=model(p,role,{ledger,time}),parentId=JSON.stringify(["attendance",p.id,role,home]);
    const groups=c.coordination.differentiation&&m.fields.length?ledger.partition(m.fields,ranges,time,{maxGroups:c.coordination.differentiation.maxGroupsPerOffer}):null;
    const common={kind:"attendance",place:p,home,role,weight:m.weight,claims:[{key,perEntity:1n}],project:m.project};
    if(groups){
     for(const g of groups)candidates.push({...common,id:groups.length===1?parentId:JSON.stringify([parentId,g.key]),ranges:g.ranges,maximum:g.count,project:x=>m.project({...x,values:g.values}),differentiation:{version:1,parentId,groups:groups.length,parentPopulation:size(ranges),values:g.values}});
    }else candidates.push({...common,id:parentId,ranges,maximum:size(ranges)});
   }
  }
  if(!candidates.length)return;
  const plan=allocateOpportunities({candidates,capacities,seed:c.city+":"+time}),byId=new Map(candidates.map(x=>[x.id,x])),byPlace=new Map();
  for(const row of plan.allocations){
   const offer=byId.get(row.id);
   // Record only actual overlap with competing eligible cohorts. Other
   // alternatives remain hypotheses; they are not additional occurrences.
   const alternatives=plan.decisions.filter(x=>x.id!==row.id&&byId.get(x.id).home===offer.home&&x.initialCount>0n).map(x=>({id:x.id,overlap:overlapCount(row.ranges,byId.get(x.id).ranges),initialScore:x.initialScore,initialCount:x.initialCount,allocated:x.allocated,reason:x.reason})).filter(x=>x.overlap>0n);
   const competition={policyVersion:c.coordination.version,rankedScore:row.score,eligibleCount:row.eligibleCount,allocated:row.allocated,alternatives,capacityClaims:row.debits,...(offer.differentiation?{differentiation:offer.differentiation}:{})};
   const entry={offer,allocation:{...row,competition}},list=byPlace.get(offer.place.id)??[];list.push(entry);byPlace.set(offer.place.id,list);
  }
  for(const [id,entries] of byPlace){
   const p=entries[0].offer.place,acquire=entries.filter(x=>x.offer.kind==="acquire"),attendanceEntries=entries.filter(x=>x.offer.kind==="attendance");
   // A single site cannot host acquisition and a scheduled outbound role
   // in this profile: template validation and windows keep them apart.
   if(acquire.length&&attendanceEntries.length)throw Error("Mixed site departure primitives");
   if(acquire.length){commerce.commitCompetition(c,p,time,schedule,acquire);continue}
   const ids=[];
   for(const {offer,allocation} of attendanceEntries){
    const evidence={source:c.source,city:c.city,purpose:p.purpose,role:offer.role,direction:"outbound",home:offer.home,destination:p.id,departedAt:time,earliestArrival:time+1n,motivation:allocation.projection,competition:allocation.competition};
    const causes=attendance(offer.home,allocation.ranges,"local.intention",evidence);
    ids.push(...move(offer.home,p.lane,allocation.ranges,"Depart for "+p.purpose,evidence,causes));
   }
   if(ids.length)schedule("local.arrive",{key:p.lane,at:time+1n,priority:-1400,payload:{city:c.city,purpose:p.purpose,place:p.id,direction:"outbound",at:time,causes:ids}});
  }
 }
 const observe=(c,p)=>{
  const staff=members(assignmentGroup(c,p,"staff"),p.id,WALKING),evidence={source:c.source,city:c.city,place:p.id,purpose:p.purpose,phase:phase(w.time,c),classification:"actual co-location and declared schedule; no pairwise inference",...(operator(c,p)?{organization:operator(c,p).id}:{})};
  const staffIds=c.version===1||phase(w.time,c)===p.start+1?attendance(p.id,staff,"local."+p.purpose+".attendance",evidence):[];
  feedback(c,staffIds);
  const cycles=obligations.get(c.city);if(cycles)for(const id of staffIds){const e=w.events(id-1,1)[0];cycles.credit({place:p.id,eventId:id,at:e.at,ranges:e.ranges})}
  if(isDestination(c,p)||!["school","retail","recreation"].includes(p.purpose)||!staff.length||!open(p)||c.version===2&&phase(w.time,c)!==p.visitorStart+1)return;
  const eligible=members(assignmentGroup(c,p,"visitor"),p.id,WALKING),service=serviceCapacity(w,c,p,"encounter",size(staff)*BigInt(p.visitorsPerStaff)),cap=min(size(eligible),service.capacity);
  if(!cap)return;
  const visitor=selectExact(eligible,stratifiedRanges(eligible,cap,{seed:c.city+":"+(c.version===1?p.purpose:p.id)+":"+w.time+":service"})).selected;
  // Resolved group service/learning/recreation interaction. There is no
  // claim of specific pairwise contacts or material effects.
  const roles=[];for(const [key,rs] of [["staff",staff],["visitor",visitor]])for(const state of WALKING){const ranges=rs.filter(r=>r.state===state);if(ranges.length)roles.push({id:key+"."+state,template:"human",state,count:size(ranges),ranges})}
  const encounter=w.commitInteraction({expectedRevision:w.revision,region:p.id,interactionId:"local."+p.purpose+".encounter",batches:1n,roles,observation:true,reason:"Resolved "+p.purpose+" group encounter",causes:[...staffIds,...(service.causes??[])],evidence:{...evidence,visitorCapacity:cap,visitorsPerStaff:p.visitorsPerStaff,...(service.institution?{institution:service.institution}:{})}});
  feedback(c,[encounter.id]);
 };
 scheduler.register({id:"local.arrive",execute:({activation,time})=>{
  const a=activation.payload,c=byCity.get(a.city),p=c?.places.find(p=>a.place?p.id===a.place:p.purpose===a.purpose);
  if(!c||!p||a.at+1n!==time||!a.causes.length)throw Error("Invalid local arrival");
  const evidence={source:c.source,city:c.city,purpose:p.purpose,direction:a.direction,departedAt:a.at,arrivedAt:time,place:p.id};
  if(a.direction==="outbound")move(p.lane,p.id,[...w.ranges(p.lane)],"Arrive for "+p.purpose,evidence,a.causes);
  else if(a.direction==="homeward")for(const home of c.homes)move(p.lane,home,members(homeGroup(c,home),p.lane,STATES),"Return to assigned residence",{...evidence,home},a.causes);
  else throw Error("Invalid local direction");
  if(w.summary(p.lane).total)throw Error("Unresolved local transit identities");
 }});
 scheduler.register({id:"local.day",...temporalHooks,execute:({activation,time,schedule})=>{
  const c=byCity.get(activation.payload),t=phase(time,c),weekday=Number(time/BigInt(c.dayTicks)%7n),producers=c.places.filter(p=>p.purpose==="food-work").map(p=>p.id);
  // Finite local stock redistribution. A distribution transaction is not
  // represented as a citizen journey or fabricated logistics vehicle.
  for(const producer of producers)for(const dest of allPlaces(c))if(!producers.includes(dest)&&!(managesFood(c)&&(c.homes.includes(dest)||c.places.some(p=>isDestination(c,p)&&p.id===dest)))){const target=regions.get(dest).model.foodTarget,need=target>food(dest)?target-food(dest):0n,reserve=w.summary(producer).total*4n,available=food(producer)>reserve?food(producer)-reserve:0n,n=min(need,available);
   if(n)w.commitResourceFlow({expectedRevision:w.revision,flowId:"local.food."+dest,kind:"transport",inputs:[line(producer,n)],outputs:[line(dest,n)],reason:"Distribute local food stock",evidence:{source:c.source,city:c.city}});
  }
  if(membershipModels.has(c.city))resolveMembershipOpportunities(w,c,membershipModels.get(c.city),{assignmentGroup,ledger:temporal.get(c.city)});
  if(representativeModels.has(c.city)){const results=resolveRepresentativeOpportunities(w,c,representativeModels.get(c.city),{assignmentGroup,regions,ledger:temporal.get(c.city),social:social.get(c.city)});if(social.has(c.city))for(const result of results)social.get(c.city).observeOwnAction(w,result)}
  if(c.commerce)commerce.replenish(c,time);
  const cycles=obligations.get(c.city);
  if(cycles)for(const policy of c.coordination.obligations.policies)for(const p of c.places.filter(p=>p.purpose===policy.purpose&&p.start===t&&p.days.includes(weekday))){
   const rs=w.groupRanges(assignmentGroup(c,p,policy.role),{template:"human"}).filter(r=>LIVING.includes(r.state));
   cycles.open({id:policy.id,place:p.id,at:time,due:time+BigInt(policy.deadlineOffset),ranges:rs});
  }
  if(c.coordination)coordinatedDepartures(c,time,t,weekday,schedule);
  for(const p of c.places){
   const staffDay=c.version===1||p.days.includes(weekday),visitorDay=!(isDestination(c,p))&&(c.version===1||p.visitorDays.includes(weekday));
   if(!c.coordination&&isDestination(c,p)&&staffDay&&t===p.visitorStart)commerce.depart(c,p,time,schedule);
   const manifest=(direction,ids)=>{if(ids.length)schedule("local.arrive",{key:p.lane,at:time+1n,priority:-1400,payload:{city:c.city,purpose:p.purpose,...(c.version===2?{place:p.id}:{}),direction,at:time,causes:ids}})};
   if(!c.coordination&&(t===p.start&&staffDay||t===p.visitorStart&&visitorDay)){
    const ids=[];
    if(open(p)){
     if(w.summary(p.lane).total)throw Error("Local lane busy");
     for(const home of c.homes){
      if(w.condition(home,"alert").value)continue;
      for(const role of [...(t===p.start&&staffDay?["staff"]:[]),...(t===p.visitorStart&&visitorDay?["visitor"]:[])]){
       const rs=members(assignmentGroup(c,p,role),home,WALKING),cap=regions.get(p.id).model.livingCapacity,occupied=w.summary(p.id).total+w.summary(p.lane).total,room=cap>occupied?cap-occupied:0n;
       const selected=selectExact(rs,stratifiedRanges(rs,min(size(rs),room),{seed:home+":"+p.purpose+":"+role+":"+time})).selected;
       ids.push(...move(home,p.lane,selected,"Depart for "+p.purpose,{source:c.source,city:c.city,purpose:p.purpose,role,direction:"outbound",home,destination:p.id,departedAt:time,earliestArrival:time+1n}));
      }
     }
    }
    manifest("outbound",ids);
   }
   if(social.has(c.city)&&open(p)&&staffDay&&t>p.start&&t<p.end){const eligible=members(assignmentGroup(c,p,"staff"),p.id,WALKING);for(const policy of c.coordination.social.policies.filter(x=>x.purpose===p.purpose)){const scoped=policy.roleScope?authoritySnapshot(w,c,assignmentGroup).filter(a=>a.facility===p.id&&a.organization===policy.roleScope.organization&&a.role===policy.roleScope.role).flatMap(a=>a.holders.filter(h=>h.available).map(h=>({start:h.id,end:h.id+1n}))):eligible;social.get(c.city).resolve(w,c,p,policy,scoped)}}
   if(t===p.end){
    if(w.summary(p.lane).total)throw Error("Local return lane busy");
    const ids=[];for(const home of c.homes)ids.push(...move(p.id,p.lane,members(homeGroup(c,home),p.id,WALKING),"Depart for assigned residence",{source:c.source,city:c.city,purpose:p.purpose,direction:"homeward",home,origin:p.id,departedAt:time,earliestArrival:time+1n}));
    manifest("homeward",ids);
   }
   // One explicit attendance/encounter session per purpose per day at
   // the first full tick after visitors (or staff) arrive.
   if(c.version===1?t===(p.visitorStart??p.start)+1:(staffDay&&t===p.start+1)||(visitorDay&&p.visitorStart!==null&&p.visitorStart!==p.start&&t===p.visitorStart+1))observe(c,p);
  }
  if(cycles)for(const cycle of cycles.settle(time,{living:rs=>w.identityRanges({ranges:rs,template:"human"}).filter(r=>LIVING.includes(r.state))})){
   const assessmentIds=[];
   for(const status of ["fulfilled","missed","cancelled"]){
    const rs=cycle[status];if(!rs.length)continue;
    const groups=new Map();for(const r of w.identityRanges({ranges:rs,template:"human"})){const key=JSON.stringify([r.region,r.state]),g=groups.get(key)??[];g.push(r);groups.set(key,g)}
    for(const ranges of groups.values()){
     const {region,state}=ranges[0],event=w.recordAssessment({expectedRevision:w.revision,region,activityId:"obligation."+cycle.id+"."+status,template:"human",state,ranges,reason:"Deadline assessment: "+status,causes:status==="fulfilled"?cycle.causes:[],evidence:{source:c.source,city:c.city,obligation:cycle.id,place:cycle.place,openedAt:cycle.at,deadline:cycle.due,status,roster:size(cycle.roster),classification:"administrative outcome; not inferred intent or cause of absence"}});
     feedback(c,[event.id]);assessmentIds.push(event.id);
    }
   }
   if(c.coordination.institutions)settleInstitution(w,c,cycle,assessmentIds);
  }
  schedule("local.day",{key:c.city,at:time+1n,priority:-200,payload:c.city});
 }});
 if(!resume)for(const c of configs)scheduler.schedule("local.day",{key:c.city,at:1n,priority:-200,payload:c.city});
}
export {localActivityV1,initializeLocalActivity,installLocalActivity,localGroups,homeGroup,roleGroup,assignmentGroup};
