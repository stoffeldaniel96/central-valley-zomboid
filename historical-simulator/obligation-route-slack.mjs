// Project only routes present in the decision's recorded actor-owned offers.
// No global route lookup, employer state or inference of reverse edges.
import {readinessFor} from "./work-readiness.mjs";
function routeSlackCalendar(calendar,{alternatives,roots,home,workplace,blockedRegion}){
 const arrivals={},links=new Map(),origins=new Set();
 function link(from,to,ticks){
  if(from===to||typeof ticks!=="bigint"||ticks<1n||ticks>48n)return;
  const row=links.get(from)??new Map();
  if(!row.has(to)||ticks<row.get(to))row.set(to,ticks);
  links.set(from,row);
 }
 function known(r){if(r)link(r.origin,r.region,r.travelTicks);}
 for(const x of alternatives){
  const c=x.context,id=roots[x.owner],j=c.journey;
  const origin=j?.destination.origin??c.region??(c.localWork?c.workplace:c.kind==="return"?(c.from??blockedRegion(c.blocked)):home);
  if(typeof origin!=="string")throw Error("Unbound anticipated route origin");
  origins.add(origin);
  const ready=readinessFor(alternatives,x,calendar.at);
  if(ready?.homeRoute){known(ready.homeRoute);arrivals[id+"-ready-home"]=ready.homeRoute.region;}
  if(ready?.earningsUse){known(ready.earningsUse.storageRoute);arrivals[id+"-ready-earnings-2"]=ready.earningsUse.storageRoute.region;}
  if(j){
   arrivals[id]=j.leg.region;
   if(j.route.status==="found"&&!j.exploratory&&!j.backtracking){
    // A complete perceived route provides its first edge and remaining
    // directed path. No assumption that node IDs equal spatial regions.
    link(origin,j.leg.region,j.leg.ticks);
    if(j.leg.region!==j.destination.region){
     arrivals[id+"-remaining"]=j.destination.region;
     link(j.leg.region,j.destination.region,j.route.expectedTravelTicks-j.leg.ticks);
    }
   }
   const a=j.activity;
   if(a?.homeRoute){known(a.homeRoute);arrivals[id+"-followup-0"]=a.homeRoute.region;}
   if(a?.earningsUse){known(a.earningsUse.storageRoute);arrivals[id+"-earnings-2"]=a.earningsUse.storageRoute.region;}
   if(a?.storageRoute){known(a.storageRoute);arrivals[id+"-followup-1"]=a.storageRoute.region;}
  }else if(c.kind==="return")arrivals[id]=c.home;
  else if(c.kind==="portablePurchase"&&c.phase==="pickup"){
   known(c.storageRoute);arrivals[id+"-travel"]=c.home;
  }else if(c.localWork&&c.earningsUse){
   known(c.earningsUse.storageRoute);arrivals[id+"-earnings-2"]=c.earningsUse.storageRoute.region;
  }else if(c.localPurchase&&c.completionQuantity){
   known(c.storageRoute);arrivals[id+"-completion-1"]=c.storageRoute.region;
  }
 }
 if(origins.size!==1)throw Error("Conflicting anticipated route origins");
 // A small reverse shortest-path search over the offered directed paths.
 // Unknown origins remain unknown, rather than implying zero travel or
 // omniscient knowledge of a blocked connection.
 function travelTo(target){
  const distance=new Map([[target,0n]]),pending=new Set([target]);
  while(pending.size){
   const to=[...pending].sort((a,b)=>distance.get(a)<distance.get(b)?-1:distance.get(a)>distance.get(b)?1:a<b?-1:a>b?1:0)[0];pending.delete(to);
   for(const [from,edges] of links){
    if(!edges.has(to))continue;
    const ticks=distance.get(to)+edges.get(to);
    if(ticks<=48n&&(!distance.has(from)||ticks<distance.get(from))){distance.set(from,ticks);pending.add(from);}
   }
  }
  distance.delete(target);
  return Object.fromEntries([...distance].sort(([a],[b])=>a<b?-1:a>b?1:0));
 }
 const windows=calendar.windows.map(w=>{const target=workplace(w.agreement);return {...w,workplace:target,travel:travelTo(target)}});
 return {...calendar,version:2,windows,origin:[...origins][0],arrivals};
}
export {routeSlackCalendar};
