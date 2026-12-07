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
function routeAdviceProvider({discovery,topologyVersion,id="reference.route-advice",maxAgeTicks=100n,clarity=U,requirements={},traversal=null}){
 if(!token(topologyVersion)||!token(id)||!nat(maxAgeTicks)||!ratio(clarity)||!requirements||Object.keys(requirements).some(k=>!["orientation","comprehension","localization","attention"].includes(k)||!ratio(requirements[k])))throw Error("Invalid route advice configuration");
 if(traversal!==null&&typeof traversal.assistanceNeed!=="function")throw Error("Invalid route assistance binding");
 const config=structuredClone({version:1,topologyVersion,maxAgeTicks,clarity,requirements,requireNavigationNeed:traversal!==null,discovery:discovery.configuration()});
 if(config.discovery.topologyVersion!==topologyVersion)throw Error("Route advice topology version mismatch");
 const edges=new Map(config.discovery.globalGraph.edges.map(e=>[e.id,e])),regions=new Map(config.discovery.nodes.map(n=>[n.id,n.region]));
 function requestContext({world,actor,payload,expectedRevision}){
  if(world.revision!==expectedRevision)throw Error("Stale route request context");
  if(traversal===null)return {causes:[]};
  const need=traversal.assistanceNeed(actor);
  if(!need||need.mode!==payload.mode||need.destination!==payload.destination)return null;
  return {causes:[need.eventId]};
 }
 function capability({world,responder,payload,expectedRevision}){
  if(world.revision!==expectedRevision||(!token(payload.edge)&&!token(payload.destination)||token(payload.edge)&&token(payload.destination))||!token(payload.mode))throw Error("Invalid route advice capability boundary");
  if(!discovery.sync({budget:100000}).complete)throw Error("Route advice discovery projection requires preparation");
  const region=world.locate(responder).region;
  const k=discovery.knowledge(responder,{mode:payload.mode}).filter(x=>{const e=edges.get(x.observation.edge);return e&&x.observation.available&&world.time-x.observation.observedAt<=maxAgeTicks&&(payload.edge?e.id===payload.edge:regions.get(e.from)===region&&e.to===payload.destination)}).sort((a,b)=>a.observation.expectedTicks<b.observation.expectedTicks?-1:a.observation.expectedTicks>b.observation.expectedTicks?1:a.observation.edge<b.observation.edge?-1:1)[0];
  if(!k||!k.observation.available||world.time-k.observation.observedAt>maxAgeTicks)return null;
  const o=sourceObservation(world,{actor:responder,sourceEvent:k.observation.sourceEvent,topologyVersion,mode:payload.mode,edge:k.observation.edge});
  return {sourceEvent:o.sourceEvent,observation:o,clarity:clarity*k.confidence/U,requirements:structuredClone(requirements)};
 }
 return {id,configuration:()=>structuredClone(config),requestContext,capability,fulfill(context){
  const {world,requester,responder,expectedRevision,encounter,requestEvent,responseEvent,payload}=context,c=capability(context);
  if(!c||canonical(c)!==canonical(context.capability))throw Error("Route advice source changed");
  const c0=validateExchange(world,context),a=world.locate(responder),b=world.locate(requester);
  if(world.time!==c0.at||a.region!==c0.region||responder===requester||a.region!==b.region||[a,b].some(p=>p.template!=="human"||!eligible.has(p.state)))throw Error("Route advice requires eligible co-location");
  const q=world.events(requestEvent-1,1)[0].evidence.exchange,binding=q.binding;
  if(binding&&(binding.provider!==id||canonical(binding.payload)!==canonical(payload)))throw Error("Route advice request binding mismatch");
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
// Sparse bounded projection over received reports; the world journal
// remains the authority. No per-population allocation or global route copy.
class RouteAdviceLedger{
 #world;#version;#actors;#cursor=0;#reports=new Map();
 constructor(world,{topologyVersion,actors}){
  if(!token(topologyVersion)||!Array.isArray(actors)||actors.length>4096||new Set(actors).size!==actors.length||actors.some(a=>!nat(a)||a>=world.total))throw Error("Invalid advice ledger");
  this.#world=world;this.#version=topologyVersion;this.#actors=new Set(actors);
 }
 sync({budget=10000}={}){
  if(!Number.isSafeInteger(budget)||budget<0||budget>100000)throw Error("Invalid advice sync budget");
  const w=this.#world,page=w.events(this.#cursor,budget);
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Advice history gap");
   const r=e.evidence?.routeAdvice;
   if(e.interactionId===mechanism&&r?.topologyVersion===this.#version&&this.#actors.has(r.to)){
    // Keep at most 64 newest reports per actor, regardless of mode.
    // Full authoritative history remains queryable by explicit event ID.
    const rows=this.#reports.get(r.to)??[];
    this.#reports.set(r.to,[...rows,{id:e.id,mode:r.mode}].slice(-64));
   }
   this.#cursor=e.id;
  }
  return {complete:this.#cursor===w.eventCount,work:page.length,cursor:this.#cursor};
 }
 sources(actor,{mode,maxAgeTicks=100n,limit=64}){
  if(this.#cursor!==this.#world.eventCount)throw Error("Advice projection requires synchronization");
  if(!this.#actors.has(actor)||!Number.isSafeInteger(limit)||limit<0||limit>64)throw Error("Invalid advice ledger actor or limit");
  if(!limit)return [];
  const eventIds=(this.#reports.get(actor)??[]).filter(r=>r.mode===mode).slice(-limit).map(r=>r.id);
  return routeAdviceSources(this.#world,{actor,topologyVersion:this.#version,mode,eventIds,maxAgeTicks});
 }
}
export {routeAdviceProvider,routeAdviceSources,RouteAdviceLedger};
