// Prospective compensation may enable a later household purchase. Every
// step remains conditional and the execution providers retain authority.
import {storageContinuation,validateStorageContinuationRoute,validateRankedProvisioningContinuation} from "./provisioning-continuation.mjs";
const min=(a,b)=>a<b?a:b;
const links=xs=>[...new Set(xs)].sort((a,b)=>a-b);
function earningsUseQuantity({shortfall,maximum,carryLimit,cash,rate,price}){
 const q=min(min(shortfall,maximum),min(carryLimit,(cash+rate)/price));
 return q>0n&&q*price>cash?q:0n;
}
function earningsContinuation(use){
 const {quantity:q,price,paidAt,encounter,stepTicks,storageRoute,successBps}=use;
 return [{duration:encounter-paidAt+stepTicks,minimum:{cash:q*price},delta:{cash:-q*price,cargo:q},successBps},
  ...storageContinuation({quantity:q,stepTicks,route:storageRoute})];
}
function verifyEarningsUse(world,{d,offer,job,contract,binding,quote,home,leg,shift,duration,nextEncounter}){
 const c=offer.input.context,u=c.earningsUse,g=d.input.graph,actor=d.actor,choice={id:d.openingEventCount+1,causes:links(d.offers.flatMap(o=>o.causes)),evidence:{cognitiveChoice:d}};
 const fail=()=>{throw Error("Invalid ranked prospective use of earnings")};
 const merchant=Number.isSafeInteger(u?.merchantEvent)&&u.merchantEvent>0&&u.merchantEvent<choice.id?world.events(u.merchantEvent-1,1)[0]:null,v=merchant?.evidence?.situatedDiscovery;
 if(u?.version!==1||!job||!binding||!quote||!contract||contract.worker!==actor||contract.region!==c.workplace||contract.rate!==c.rate||
    c.workAt!==d.at+c.shiftTicks||c.shiftTicks!==job.commute.shiftTicks||offer.input.duration!==c.shiftTicks||
    c.workAt<job.firstAt||(c.workAt-job.firstAt)%job.workEvery!==0n||c.workAt>=contract.until||
    u.paidAt!==c.workAt+job.payDelay||u.stepTicks!==binding.stepTicks||u.encounter!==nextEncounter(binding,u.paidAt)||
    u.price!==quote.quote.perLot||quote.stops[0].region!==c.workplace||quote.stops.at(-1).region!==home||
    typeof u.quantity!=="bigint"||u.quantity<=0n||u.quantity>binding.maxQuantity||u.quantity>quote.carryLimit||
    u.quantity*u.price<=g.initial.cash||u.quantity*u.price>g.initial.cash+c.rate||
    u.quantity>g.metrics.food.scale||!Number.isSafeInteger(u.successBps)||u.successBps<0||u.successBps>10000||
    !merchant?.assessment||merchant.activityId!=="shared.situated-discovery.v1"||merchant.template!=="human"||merchant.count!==1n||
    merchant.ranges.length!==1||merchant.ranges[0].start!==actor||merchant.ranges[0].end!==actor+1n||
    v?.actor!==actor||v.kind!=="merchant"||v.site!=="merchant."+u.merchant||v.region!==c.workplace||
    !u.storageRoute||u.encounter+3n*u.stepTicks+u.storageRoute.travelTicks>=duration||
    u.encounter+3n*u.stepTicks+u.storageRoute.travelTicks-d.at>48n)fail();
 const causes=links([c.contract,u.merchantEvent,...u.storageRoute.causes]);
 if(!Array.isArray(u.causes)||causes.length!==u.causes.length||causes.some((id,i)=>u.causes[i]!==id||!offer.causes.includes(id)))fail();
 validateStorageContinuationRoute(world,{route:u.storageRoute,actor,region:c.workplace,home,leg,choice,offer});
 validateRankedProvisioningContinuation({choice,offer,root:{duration:c.shiftTicks,minimum:{effort:shift},delta:{effort:-shift},successBps:10000},followups:[
  {duration:job.payDelay,minimum:{},delta:{cash:c.rate},successBps:8000},...earningsContinuation(u)
 ]});
 return true;
}
export {earningsUseQuantity,earningsContinuation,verifyEarningsUse};
