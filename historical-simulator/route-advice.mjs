// Route advice is a sourced report, not independently learned geography.
// A recipient may interpret it using the existing guidance model. No global
// path cache or physical condition is disclosed implicitly.
import {encounterPeer} from "./spatial-encounter.mjs";
const U=1000000n,mechanism="reference.route-advice.v1";
const nat=x=>typeof x==="bigint"&&x>=0n,ratio=x=>nat(x)&&x<=U;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const eventId=x=>Number.isSafeInteger(x)&&x>0;
const eligible=new Set(["susceptible","resistant","incubating"]);
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function sourceObservation(world,{actor,sourceEvent,topologyVersion,mode,edge}){
 if(!eventId(sourceEvent)||sourceEvent>world.eventCount)throw Error("Invalid route advice source");
 const e=world.events(sourceEvent-1,1)[0],d=e?.evidence?.discovery;
 if(e?.activityId!=="reference.navigation-discovery.v1"||e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||d?.version!==1||d.topologyVersion!==topologyVersion||d.mode!==mode||d.edge!==edge||d.available!==true||!ratio(d.confidence))throw Error("Route advice lacks owned discovery source");
 return {edge,available:true,expectedTicks:d.expectedTicks,effort:d.effort,risk:d.risk,pathKind:d.pathKind,observedAt:e.at,sourceEvent};
}
function validateExchange(world,{requester,responder,encounter,requestEvent,responseEvent}){
 if(![encounter,requestEvent,responseEvent].every(eventId)||!(encounter<requestEvent&&requestEvent<responseEvent&&responseEvent<=world.eventCount))throw Error("Invalid route advice exchange chronology");
 const c=encounterPeer(world,{eventId:encounter,actor:requester}),q=world.events(requestEvent-1,1)[0],a=world.events(responseEvent-1,1)[0],r=q?.evidence?.exchange,b=a?.evidence?.exchange;
 const owns=(e,actor)=>e?.activityId==="reference.encounter-exchange.v1"&&e.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===actor&&e.ranges[0].end===actor+1n;
 if(c?.other!==responder||!owns(q,requester)||!owns(a,responder)||q.at!==c.at||a.at!==c.at||q.region!==c.region||a.region!==c.region||r?.stage!=="request"||r.actor!==requester||r.other!==responder||r.encounter!==encounter||!token(r.selected)||b?.stage!=="response"||b.actor!==responder||b.other!==requester||b.encounter!==encounter||b.request!==requestEvent||b.selected!==r.selected||!q.causes.includes(encounter)||!a.causes.includes(requestEvent))throw Error("Route advice requires a selected bilateral exchange");
 return c;
}
function routeAdviceProvider({discovery,topologyVersion,id="reference.route-advice",maxAgeTicks=100n,clarity=U,requirements={}}){
 if(!token(topologyVersion)||!token(id)||!nat(maxAgeTicks)||!ratio(clarity)||!requirements||Object.keys(requirements).some(k=>!["orientation","comprehension","localization","attention"].includes(k)||!ratio(requirements[k])))throw Error("Invalid route advice configuration");
 const config=structuredClone({version:1,topologyVersion,maxAgeTicks,clarity,requirements,discovery:discovery.configuration()});
 if(config.discovery.topologyVersion!==topologyVersion)throw Error("Route advice topology version mismatch");
 function capability({world,responder,payload,expectedRevision}){
  if(world.revision!==expectedRevision||!token(payload.edge)||!token(payload.mode))throw Error("Invalid route advice capability boundary");
  if(!discovery.sync({budget:100000}).complete)throw Error("Route advice discovery projection requires preparation");
  const k=discovery.knowledge(responder,{mode:payload.mode}).find(x=>x.observation.edge===payload.edge);
  if(!k||!k.observation.available||world.time-k.observation.observedAt>maxAgeTicks)return null;
  const o=sourceObservation(world,{actor:responder,sourceEvent:k.observation.sourceEvent,topologyVersion,mode:payload.mode,edge:payload.edge});
  return {sourceEvent:o.sourceEvent,observation:o,clarity:clarity*k.confidence/U,requirements:structuredClone(requirements)};
 }
 return {id,configuration:()=>structuredClone(config),capability,fulfill(context){
  const {world,requester,responder,expectedRevision,encounter,requestEvent,responseEvent,payload}=context,c=capability(context);
  if(!c||canonical(c)!==canonical(context.capability))throw Error("Route advice source changed");
  const c0=validateExchange(world,context),a=world.locate(responder),b=world.locate(requester);
  if(world.time!==c0.at||a.region!==c0.region||responder===requester||a.region!==b.region||[a,b].some(p=>p.template!=="human"||!eligible.has(p.state)))throw Error("Route advice requires eligible co-location");
  return world.commitInteraction({expectedRevision,region:a.region,interactionId:mechanism,batches:1n,observation:true,roles:[{id:"speaker",template:"human",state:a.state,count:1n,ranges:[{start:responder,end:responder+1n}]},{id:"listener",template:"human",state:b.state,count:1n,ranges:[{start:requester,end:requester+1n}]}],reason:"Fulfilled request for sourced local route advice",causes:[...new Set([encounter,requestEvent,responseEvent,c.sourceEvent])].sort((a,b)=>a-b),evidence:{routeAdvice:{version:1,topologyVersion,mode:payload.mode,from:responder,to:requester,encounter,requestEvent,responseEvent,...c}}});
 }};
}
// Explicit bounded retrieval, suitable for a sparse recipient knowledge
// provider. The original observation age is retained; receiving advice
// does not refresh the reported world condition or prove correct translation.
function routeAdviceSources(world,{actor,topologyVersion,mode,eventIds,maxAgeTicks=100n}){
 if(!nat(actor)||actor>=world.total||!token(topologyVersion)||!token(mode)||!nat(maxAgeTicks)||!Array.isArray(eventIds)||eventIds.length>64||new Set(eventIds).size!==eventIds.length)throw Error("Invalid route advice query");
 const out=[];
 for(const id of [...eventIds].sort((a,b)=>a-b)){
  if(!eventId(id)||id>world.eventCount)throw Error("Invalid route advice event");
  const e=world.events(id-1,1)[0],r=e?.evidence?.routeAdvice;
  if(e?.interactionId!==mechanism||e.observation!==true||r?.version!==1||r.to!==actor||r.topologyVersion!==topologyVersion||r.mode!==mode||e.participants?.length!==2||[r.from,r.to].some((x,i)=>{const p=e.participants[i];return p.id!==(i?"listener":"speaker")||p.count!==1n||p.ranges?.length!==1||p.ranges[0].start!==x||p.ranges[0].end!==x+1n})||!ratio(r.clarity)||!e.causes.includes(r.sourceEvent)||r.sourceEvent>=id)throw Error("Route advice not owned by recipient");
  validateExchange(world,{requester:r.to,responder:r.from,encounter:r.encounter,requestEvent:r.requestEvent,responseEvent:r.responseEvent});
  if(r.responseEvent>=id||![r.encounter,r.requestEvent,r.responseEvent].every(x=>e.causes.includes(x)))throw Error("Invalid route advice exchange causes");
  const o=sourceObservation(world,{actor:r.from,sourceEvent:r.sourceEvent,topologyVersion,mode,edge:r.observation.edge});
  if(canonical(o)!==canonical(r.observation)||o.observedAt>e.at)throw Error("Route advice observation mismatch");
  if(world.time-o.observedAt>maxAgeTicks)continue;
  out.push({id:"advice."+id,actor,kind:"person",accessible:true,accessEvent:id,requires:[],instructions:[{observation:{...o,sourceEvent:id},clarity:r.clarity,requirements:structuredClone(r.requirements)}]});
 }
 return out;
}
export {routeAdviceProvider,routeAdviceSources};
