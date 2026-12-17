// Destination-conditioned instrumental forecasts. No world writes, movement
// admission, capacity reservation, or actual downstream activity.
import {earningsContinuation} from "./earnings-use.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const event=x=>Number.isSafeInteger(x)&&x>0;
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const links=xs=>[...new Set(xs)].sort(cmp);
const duration=x=>nat(x)&&x>0n&&x<=1000000n;

// Identity, not present usability. Query the actor's own sparse discovery
// index and accepted-report projection. Firsthand wins for the same identity;
// otherwise the report authority's deterministic trust/age order wins.
function knownDestinations({world,actor,discovery,reports=null,kind=null}){
 if(!discovery?.boundTo(world)||reports!==null&&!reports.boundTo(world)||!nat(actor)||actor>=world.total||kind!==null&&!token(kind))throw Error("Invalid destination knowledge binding");
 const person=world.locate(actor),at=world.time,revision=world.revision,bySite=new Map();
 const remember=(r,source)=>{
  const v=r.values,key=JSON.stringify([v.profile,v.site]);
  if(bySite.has(key)){
   const prior=bySite.get(key);
   if(prior.region!==v.region||prior.kind!==v.kind)throw Error("Conflicting destination identity");
   return;
  }
  bySite.set(key,{version:1,actor,at,revision,origin:person.region,profile:v.profile,site:v.site,region:v.region,kind:v.kind,observedAt:v.observedAt,
   source:{kind:source,event:r.eventId,...(source==="report"?{profile:r.profile,trust:r.trust,reporter:r.reporter,firsthandEvent:r.sourceEvent}:{})}});
 };
 for(const r of discovery.planningSources(actor))remember(r,"firsthand");
 for(const r of reports?.planningSources(actor)??[])remember(r,"report");
 if(world.revision!==revision||world.time!==at)throw Error("Destination knowledge projection mutated world");
 return [...bySite.values()].filter(x=>x.region!==person.region&&(kind===null||x.kind===kind)).sort((a,b)=>cmp(a.profile,b.profile)||cmp(a.site,b.site));
}

// Compile one remote opportunity into the native instrumental graph shape.
// Node/region bindings and exact travel effort are provided by the navigation
// adapter; perceived resistance is not an exact physical effort quantity.
// The destination activity's effects are conditional on reaching the root.
// This is not an admission contract: all bindings require authority checks
// again before actual travel and at the destination.
function destinationJourneyProjection({id,owner,destination,route,binding,travelEffort,routeSuccessBps,activity,arrivalDelta=null}){
 if(!token(id)||id.length>118||typeof owner!=="string"||!owner.length||owner.length>200||["constructor","prototype","__proto__"].includes(owner)||
    destination?.version!==1||!nat(destination.actor)||!nat(destination.at)||!Number.isSafeInteger(destination.revision)||!event(destination.source?.event)||
    !["firsthand","report"].includes(destination.source.kind)||destination.origin===destination.region||
    !token(destination.site)||!token(destination.profile)||!token(destination.kind)||
    route?.classification!=="perceived-route-decision"||route.status!=="found"||route.actor!==destination.actor||route.at!==destination.at||route.revision!==destination.revision||
    binding?.from?.region!==destination.origin||binding?.to?.region!==destination.region||binding.from.node!==route.from||binding.to.node!==route.to||
    route.from===route.to||!Array.isArray(route.nodes)||route.nodes[0]!==route.from||route.nodes.at(-1)!==route.to||
    !Array.isArray(route.edges)||!route.edges.length||route.edges.length!==route.nodes.length-1||!Array.isArray(route.sourceEvents)||!route.sourceEvents.every(event)||
    !duration(route.expectedTravelTicks)||!nat(travelEffort)||!bps(routeSuccessBps)||
    (arrivalDelta===null?(!activity||!duration(activity.duration)||!bps(activity.successBps)):activity!==null))throw Error("Invalid destination journey projection");
 const quantities=(x,minimum)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.entries(x).every(([k,v])=>token(k)&&k!=="time"&&typeof v==="bigint"&&(!minimum||v>=0n));
 if(arrivalDelta===null?(!quantities(activity.minimum,true)||!quantities(activity.delta,false)):
    (!quantities(arrivalDelta,true)||!Object.keys(arrivalDelta).length||Object.values(arrivalDelta).some(v=>v===0n)||Object.hasOwn(arrivalDelta,"effort")))throw Error("Invalid destination activity quantities");
 const followups=activity?.followups??[];
 if(!Array.isArray(followups)||followups.length>3||followups.some(a=>!duration(a?.duration)||!bps(a.successBps)||!quantities(a.minimum,true)||!quantities(a.delta,false)))throw Error("Invalid destination followup forecast");
 const earnings=activity?.earningsUse;
 if(earnings&&(destination.kind!=="workplace"||activity.storageRoute||activity.jobSearch||!event(activity.workAgreement)||followups.length!==(activity.homeRoute?1:0)))throw Error("Invalid destination earnings continuation");
 const spending=earnings?earningsContinuation(earnings):[];
 if(spending.some(a=>!duration(a.duration)||!bps(a.successBps)||!quantities(a.minimum,true)||!quantities(a.delta,false)))throw Error("Invalid destination earnings actions");
 const exclusive=earnings&&followups.length?{exclusiveGroup:id+"-post-work"}:{};
 const root=id+"-travel",next=id+"-activity",ticks=route.expectedTravelTicks,after=activity?.duration;
 return {
  descriptor:{version:1,owner,destination:structuredClone(destination),route:structuredClone(route),binding:structuredClone(binding),travelEffort,routeSuccessBps,activity:structuredClone(activity),...(arrivalDelta===null?{}:{arrivalDelta:structuredClone(arrivalDelta)}),
   causes:links([destination.source.event,...route.sourceEvents])},
  roots:{[owner]:root},
  actions:[
   {id:root,ticks:Number(ticks),requires:[],minimum:{time:ticks,effort:travelEffort},delta:{time:-ticks,effort:-travelEffort,...(arrivalDelta??{})},successBps:routeSuccessBps},
   ...(activity===null?[]:[{id:next,ticks:Number(after),requires:[root],minimum:{...activity.minimum,time:after},delta:{...activity.delta,time:-after},successBps:activity.successBps}]),
   ...followups.map((a,i)=>({id:id+"-followup-"+i,ticks:Number(a.duration),requires:[i===0?next:id+"-followup-"+(i-1)],minimum:{...a.minimum,time:a.duration},delta:{...a.delta,time:-a.duration},successBps:a.successBps,...(i===0?exclusive:{})})),
   ...spending.map((a,i)=>({id:id+"-earnings-"+i,ticks:Number(a.duration),requires:[i===0?next:id+"-earnings-"+(i-1)],minimum:{...a.minimum,time:a.duration},delta:{...a.delta,time:-a.duration},successBps:a.successBps,...(i===0?exclusive:{})}))
  ]
 };
}
// Rank a complete remaining route; admit only the first leg.
function firstLegJourneyProjection(input,{leg,remainingSuccessBps,previous=null}){
 const p=destinationJourneyProjection(input),r=input.route;
 if(!leg||leg.edge!==r.edges[0].edge||leg.from!==r.from||leg.to!==r.nodes[1]||leg.origin!==input.destination.origin||!token(leg.region)||leg.region===leg.origin||
    !duration(leg.ticks)||leg.ticks!==r.edges[0].expectedTicks||!nat(leg.effort)||leg.effort>input.travelEffort||!bps(leg.successBps)||!bps(remainingSuccessBps)||previous!==null&&!event(previous)||
    (r.edges.length===1?(leg.region!==input.destination.region||leg.ticks!==r.expectedTravelTicks||leg.effort!==input.travelEffort):(leg.region===input.destination.region||leg.ticks>=r.expectedTravelTicks)))throw Error("Invalid first destination leg");
 const [root,activity]=p.actions;
 p.descriptor.leg=structuredClone(leg);p.descriptor.previous=previous;
 p.descriptor.causes=links([...p.descriptor.causes,...(previous===null?[]:[previous])]);
 root.ticks=Number(leg.ticks);root.minimum={time:leg.ticks,effort:leg.effort};root.delta={time:-leg.ticks,effort:-leg.effort,...(r.edges.length===1?input.arrivalDelta??{}:{})};root.successBps=leg.successBps;
 if(r.edges.length>1){
  const ticks=r.expectedTravelTicks-leg.ticks,effort=input.travelEffort-leg.effort;
  const suffix={id:input.id+"-remaining",ticks:Number(ticks),requires:[root.id],minimum:{time:ticks,effort},delta:{time:-ticks,effort:-effort,...(input.arrivalDelta??{})},successBps:remainingSuccessBps};
  if(activity)activity.requires=[suffix.id];p.actions.splice(1,0,suffix);
 }
 return p;
}
export {knownDestinations,destinationJourneyProjection,firstLegJourneyProjection};
