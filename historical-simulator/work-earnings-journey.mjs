// Verify a prospective work journey and its exclusive post-pay alternatives.
// Nothing in this graph commits a shift, payment, purchase or return.
import {firstLegJourneyProjection} from "./destination-journey.mjs";
import {validateStorageContinuationRoute} from "./provisioning-continuation.mjs";
import {applyObservedFoodPressure} from "./observed-need.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
const pos=x=>typeof x==="bigint"&&x>0n;
const own=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
const links=xs=>[...new Set(xs)].sort((a,b)=>a-b);
const fail=()=>{throw Error("Invalid ranked remote earnings continuation")};
function validateRemoteEarningsGraph(world,{d,offer,home=offer.input.context.journey.activity.earningsUse.storageRoute.region}){
 const ctx=offer.input.context,j=ctx.journey,a=j.activity,u=a.earningsUse,g=d.input.graph,actor=d.actor,root=g.roots[offer.id],leg=j.leg;
 const choice={id:d.openingEventCount+1,causes:links(d.offers.flatMap(o=>o.causes)),evidence:{cognitiveChoice:d}};
 const get=id=>Number.isSafeInteger(id)&&id>0&&id<choice.id?world.events(id-1,1)[0]:null;
 const agreement=get(a.workAgreement),c=agreement?.evidence?.contract,merchant=get(u?.merchantEvent),v=merchant?.evidence?.situatedDiscovery;
 if(j.destination.kind!=="workplace"||j.exploratory||j.backtracking||!leg||j.destination.actor!==actor||j.destination.site!=="workplace."+c?.policy||
    agreement?.interactionId!=="economy.service-agreement.v1"||!agreement.observation||!agreement.participants.some(p=>own(p,actor))||
    c?.worker!==actor||c.region!==j.destination.region||c.accrual!=="automatic"||!j.causes.includes(agreement.id)||
    world.entityHistory(actor,0,{before:choice.id,mechanisms:["economy.service-termination.v1"]}).some(e=>e.evidence?.request?.contract===agreement.id)||
    !pos(a.minimum.effort)||!same(a.minimum,{effort:a.minimum.effort})||!same(a.delta,{effort:-a.minimum.effort,cash:c.rate})||
    a.successBps!==8000||!pos(a.duration)||u?.version!==1||u.paidAt!==d.at+j.route.expectedTravelTicks+a.duration||u.paidAt>c.until||
    a.workDuty&&(a.workDuty.agreement!==agreement.id||!pos(a.workDuty.due)||a.workDuty.due>=u.paidAt)||
    !pos(u.price)||!pos(u.quantity)||u.quantity>g.metrics.food.scale||u.price*u.quantity<=g.initial.cash||u.price*u.quantity>g.initial.cash+c.rate||
    !pos(u.stepTicks)||u.encounter<=u.paidAt||!u.storageRoute||u.encounter+3n*u.stepTicks+u.storageRoute.travelTicks-d.at>48n||
    !own(merchant,actor)||!merchant.assessment||merchant.activityId!=="shared.situated-discovery.v1"||merchant.region!==c.region||
    v?.actor!==actor||v.kind!=="merchant"||v.site!=="merchant."+u.merchant||v.region!==c.region||
    !same(u.causes,links([agreement.id,u.merchantEvent,...u.storageRoute.causes]))||u.causes.some(id=>!j.causes.includes(id)||!offer.causes.includes(id)))fail();
 validateStorageContinuationRoute(world,{route:u.storageRoute,actor,region:c.region,home,leg:leg.effort,choice,offer});
 if(a.homeRoute){
  const r=a.homeRoute;
  validateStorageContinuationRoute(world,{route:r,actor,region:c.region,home,leg:leg.effort,choice,offer,kind:"home"});
  if(r.causes.some(id=>!j.causes.includes(id))||!same(a.followups,[{duration:r.travelTicks,minimum:{effort:r.travelEffort},delta:{effort:-r.travelEffort,atHome:1n},successBps:r.successBps}]))fail();
 }else if(a.followups!==undefined)fail();
 // Reconstruct the recorded branch graph from the journey descriptor. The
 // missing frontier revisions are deliberately stripped from stored offers.
 const rest=j.route.edges.slice(1).reduce((p,x)=>{
  const e=get(x.sourceEvent),o=e?.evidence?.discovery;
  if(!own(e,actor)||o?.edge!==x.edge||!o.available||o.expectedTicks!==x.expectedTicks||typeof o.confidence!=="bigint")fail();
  return Math.floor(p*Number(o.confidence/100n)/10000);
 },10000);
 const projection=firstLegJourneyProjection({id:"journey",owner:j.owner,destination:{...j.destination,revision:0},route:{...j.route,revision:0},binding:j.binding,travelEffort:j.travelEffort,routeSuccessBps:j.routeSuccessBps,activity:a},{leg,remainingSuccessBps:rest,previous:j.previous??null});
 if(!same(ctx.actions,projection.actions)||g.initial.atHome!==(j.destination.origin===home?1n:0n))fail();
 const names=new Map(projection.actions.map((f,i)=>[f.id,i===0?root:root+f.id.slice("journey".length)]));
 const actions=projection.actions.map((f,i)=>{
  const delta={...f.delta,...(i===0&&g.initial.atHome===1n?{atHome:-1n}:{})},owned=(delta.cargo??0n)+(delta.heldCargo??0n)+(delta.food??0n);
  if(owned!==0n)delta.ownedSupplies=owned;
  return {...f,id:names.get(f.id),requires:f.requires.map(k=>names.get(k)),...(f.exclusiveGroup?{exclusiveGroup:root+f.exclusiveGroup.slice("journey".length)}:{}),delta};
 });
 if(Object.hasOwn(g.initial,"foodNeedStreak")){
  const q=applyObservedFoodPressure({initial:{food:g.initial.food},metrics:{},actions},{shortfallStreak:g.initial.foodNeedStreak,event:g.initial.foodNeedSource},g.metrics.food.scale);
  if(g.initial.foodNeedSource>=BigInt(choice.id)||q.initial.foodPreparedness!==g.initial.foodPreparedness||!same(q.metrics.foodPreparedness,g.metrics.foodPreparedness))fail();
 }
 const expected=new Set(actions.map(f=>f.id));
 for(const f of actions)if(!same(g.actions.find(x=>x.id===f.id),f))fail();
 if(g.actions.some(x=>!expected.has(x.id)&&x.requires.some(k=>expected.has(k))))fail();
 return true;
}
// Town-domain verification additionally binds the forecast to the immutable
// job schedule, actual tender quote and provisioning encounter calendar.
function verifyRemoteEarningsUse(world,{d,offer,job,contract,binding,quote,home,leg,shift,duration,nextEncounter}){
 const j=offer.input.context.journey,a=j.activity,u=a.earningsUse,arrival=d.at+j.route.expectedTravelTicks,first=job.firstAt-job.commute.shiftTicks;
 const start=arrival<first?first:first+((arrival-first)/job.workEvery+1n)*job.workEvery,workAt=start+job.commute.shiftTicks;
 if(job.contract!==a.workAgreement||contract.id!==a.workAgreement||contract.worker!==d.actor||contract.rate!==a.delta.cash||
    a.minimum.effort!==shift||j.leg.effort!==leg||u.paidAt!==workAt+job.payDelay||workAt>=contract.until||
    a.workDuty&&a.workDuty.due!==workAt||u.stepTicks!==binding.stepTicks||u.encounter!==nextEncounter(binding,u.paidAt)||
    u.price!==quote.quote.perLot||!quote.portableAsset||quote.stops[0].region!==j.destination.region||quote.stops.at(-1).region!==home||
    u.quantity>binding.maxQuantity||u.quantity>quote.carryLimit||u.encounter+3n*u.stepTicks+u.storageRoute.travelTicks>=duration)fail();
 return validateRemoteEarningsGraph(world,{d,offer,home});
}
export {validateRemoteEarningsGraph,verifyRemoteEarningsUse};
