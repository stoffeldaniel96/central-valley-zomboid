// Scheduled coarse traversal. Authoritative containment at each edge and
// node, compressed batches, explicit service admission and retry policy.
// No implicit route discovery: itineraries are supplied by the host as
// usable intentions. A planned edge is never a historical location.
import {selectExact} from "./selection.mjs";
import {compileTraversal} from "./traversal-model.mjs";
const mechanism="reference.scheduled-traversal.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0, nat=x=>typeof x==="bigint"&&x>=0n,pos=x=>nat(x)&&x>0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const ceil=(a,b)=>(a+b-1n)/b,max=(a,b)=>a>b?a:b;
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const fingerprint=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?{bigint:String(v)}:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const clone=x=>structuredClone(x);
function membership(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>100000)throw Error("Invalid traversal membership");
 const out=[];
 for(const r of [...raw].sort((a,b)=>cmp(a.start,b.start))){
  if(!nat(r.start)||!nat(r.end)||r.end<=r.start||out.at(-1)?.end>r.start)throw Error("Invalid traversal membership");
  if(out.at(-1)?.end===r.start)out.at(-1).end=r.end;else out.push({start:r.start,end:r.end});
 }
 return out;
}
function installScheduledTraversal(scheduler,{id="scheduled.traversal",nodes,edges,jobs,seed=true,retryTicks=1n,profile,priority=-100}){
 const w=scheduler.world,model=compileTraversal(profile);
 if(!token(id)||!Array.isArray(nodes)||!nodes.length||!Array.isArray(edges)||!edges.length||!Array.isArray(jobs)||jobs.length>100000||typeof seed!=="boolean"||!pos(retryTicks)||!Number.isSafeInteger(priority))throw Error("Invalid traversal configuration");
 const locations=new Map(),links=new Map(),lanes=new Set(),specs=new Map(),states=new Map(),service=new Map();
 for(const n of nodes){
  if(!token(n.id)||!token(n.region)||locations.has(n.id)||[...locations.values()].includes(n.region)||w.summary(n.region).children.length)throw Error("Invalid traversal node");
  locations.set(n.id,n.region);
 }
 for(const e of edges){
  if(!token(e.id)||links.has(e.id)||!locations.has(e.from)||!locations.has(e.to)||e.from===e.to||!token(e.lane)||lanes.has(e.lane)||[...locations.values()].includes(e.lane)||w.summary(e.lane).children.length||w.summary(e.lane).kind!=="transit")throw Error("Invalid traversal edge");
  if(e.condition!==null&&(!token(e.condition?.region)||!token(e.condition?.id)||!w.condition(e.condition.region,e.condition.id)))throw Error("Invalid traversal condition");
  if(e.geometry!==null){
   if(e.geometry?.id!==e.id||e.coarse!==null)throw Error("Invalid detailed traversal edge");
  }else if(!pos(e.coarse?.ticks)||!pos(e.coarse?.capacity)||!pos(e.coarse?.flow?.numerator)||!pos(e.coarse?.flow?.denominator)||!Array.isArray(e.coarse?.modes)||!e.coarse.modes.length||e.coarse.modes.some(m=>!token(m)))throw Error("Invalid coarse traversal edge");
  links.set(e.id,clone(e));lanes.add(e.lane);service.set(e.id,0n);
 }
 const all=[];
 for(const j of jobs){
  if(!token(j.id)||specs.has(j.id)||!token(j.template)||!nat(j.firstAt)||seed&&j.firstAt<w.time||!token(j.traveler?.mode)||!Array.isArray(j.routes)||!j.routes.length||j.routes.length>16||!token(j.origin)||!token(j.destination)||!locations.has(j.origin)||!locations.has(j.destination)||j.origin===j.destination)throw Error("Invalid traversal job");
  const members=membership(j.members),routes=[];
  for(const route of j.routes){
   if(!Array.isArray(route)||!route.length||route.length>1024||new Set(route).size!==route.length)throw Error("Invalid traversal itinerary");
   let node=j.origin;const visited=new Set([node]);
   for(const edge of route){const e=links.get(edge);if(!e||e.from!==node||visited.has(e.to))throw Error("Invalid traversal itinerary continuity");node=e.to;visited.add(node)}
   if(node!==j.destination)throw Error("Invalid traversal destination");routes.push([...route]);
  }
  const c={id:j.id,template:j.template,firstAt:j.firstAt,traveler:clone(j.traveler),origin:j.origin,destination:j.destination,members,routes,count:size(members)};
  for(const r of members)all.push({...r,job:j.id});
  specs.set(j.id,c);states.set(j.id,{node:j.origin,phase:"node",edge:null,due:j.firstAt,last:[],route:0,started:false});
 }
 // One scheduled ownership contract per identity in this reference. Repeat
 // journeys and split/rejoin are a future extension, not overlapping claims.
 membership(all);
 const configuration=fingerprint({version:1,id,retryTicks,priority,profile:model.definition(),nodes:[...locations].sort(([a],[b])=>cmp(a,b)),edges:[...links].sort(([a],[b])=>cmp(a,b)),jobs:[...specs].sort(([a],[b])=>cmp(a,b))});
 const task=(j,at)=>({key:j.id,at,priority,payload:j.id});
 const condition=e=>e.condition===null?{value:true,lastEvent:null}:w.condition(e.condition.region,e.condition.id);
 const rows=(j,region)=>{
  const p=selectExact([...w.ranges(region,undefined,j.template)],j.members);
  if(p.count!==j.count)throw Error("Traversal member mismatch");return p.selected;
 };
 function byState(rs){const out=new Map();for(const r of rs){const list=out.get(r.state)??[];list.push(r);out.set(r.state,list)}return [...out].sort(([a],[b])=>cmp(a,b))}
 function commit(j,s,from,to,evidence,checks=[]){
  if(w.summary(to).children.length)throw Error("Traversal target is not a leaf");
  const selected=rows(j,from),causes=[...new Set([...s.last,...checks].filter(x=>x!==null))].sort(cmp),events=[];
  for(const [state,rs] of byState(selected)){
   const e=w.transferRanges({expectedRevision:w.revision,from,to,template:j.template,state,ranges:rs.map(({start,end})=>({start,end})),movementId:mechanism,reason:evidence.phase==="enter"?"Scheduled corridor entry":"Scheduled corridor exit",causes,evidence:{traversal:{version:1,job:j.id,...evidence}}});events.push(e.id);
  }
  s.last=events;
 }
 function recordWait(j,s,region,reason,details,checks=[]){
  const causes=[...new Set([...s.last,...checks].filter(x=>x!==null))].sort(cmp),events=[];
  for(const [state,rs] of byState(rows(j,region))){
   const e=w.recordParticipation({expectedRevision:w.revision,region,template:j.template,state,ranges:rs.map(({start,end})=>({start,end})),activityId:"reference.traversal-wait.v1",reason:"Scheduled traversal interrupted",causes,evidence:{traversal:{version:1,job:j.id,phase:"wait",reason,...details}}});events.push(e.id);
  }
  s.last=events;
 }
 function evaluate(e,j){
  const c=condition(e),occupancy=w.summary(e.lane).total;
  if(e.geometry!==null){
   const physical=model.evaluate({edge:{...e.geometry,open:e.geometry.open&&c.value},traveler:j.traveler,occupancy});
   // A single traveler can have a reproducible physical complication.
   // Background batches retain a shared estimate, no per-member draw.
   const evaluated=j.count===1n&&physical.feasible?model.attempt({edge:{...e.geometry,open:e.geometry.open&&c.value},traveler:j.traveler,occupancy},{seed:w.id,world:w.id,actor:j.members[0].start,occurrence:JSON.stringify([id,j.id,e.id,String(w.time)])}):physical;
   return {open:physical.feasible,ticks:evaluated.estimatedTicks??physical.travelTicks,capacity:physical.occupancyCapacity,flow:physical.flow,occupancy,sourceEvent:c.lastEvent,assessment:evaluated};
  }
  return {open:c.value&&e.coarse.modes.includes(j.traveler.mode),ticks:e.coarse.ticks,capacity:e.coarse.capacity,flow:e.coarse.flow,occupancy,sourceEvent:c.lastEvent,assessment:{classification:"authored-coarse-estimate"}};
 }
 function choose(j,s){
  // Prefer current itinerary; alternatives are explicitly supplied, not
  // discovered by querying the engine's omniscient graph. Switch only
  // at an actual node and only if the next edge is admissible.
  const options=[s.route,...j.routes.map((_,i)=>i).filter(i=>i!==s.route)],evaluations=[];
  for(const route of options){
   const e=j.routes[route].map(x=>links.get(x)).find(x=>x.from===s.node);if(!e)continue;
   const a=evaluate(e,j),available=a.open&&a.occupancy+j.count<=a.capacity&&service.get(e.id)<=w.time;
   evaluations.push({route,edge:e.id,open:a.open,occupancy:a.occupancy,capacity:a.capacity,serviceAt:service.get(e.id),sourceEvent:a.sourceEvent,reason:!a.open?"physical-restriction":a.occupancy+j.count>a.capacity?"occupancy-capacity":service.get(e.id)>w.time?"service-headway":"admissible"});
   if(available)return {route,e,a,evaluations};
  }
  return {evaluations};
 }
 scheduler.register({id,saveState:()=>({configuration,states:[...states],service:[...service]}),loadState(raw){
  if(raw?.configuration!==configuration||!Array.isArray(raw.states)||!Array.isArray(raw.service)||raw.states.length!==states.size||raw.service.length!==service.size)throw Error("Incompatible traversal checkpoint");
  const seen=new Set();
  for(const [key,s] of raw.states){
   const j=specs.get(key);
   if(!j||seen.has(key)||!locations.has(s.node)||!["node","edge","done"].includes(s.phase)||!nat(s.due)||!Array.isArray(s.last)||s.last.some(x=>!Number.isSafeInteger(x)||x<1||x>w.eventCount)||!Number.isSafeInteger(s.route)||!j.routes[s.route]||typeof s.started!=="boolean"||(s.phase==="edge"?(!links.has(s.edge)||links.get(s.edge).from!==s.node||!j.routes[s.route].includes(s.edge)):s.edge!==null)||s.phase==="done"&&s.node!==j.destination)throw Error("Invalid traversal checkpoint state");
   if(s.started)rows(j,s.phase==="edge"?links.get(s.edge).lane:locations.get(s.node));
   seen.add(key);states.set(key,clone(s));
  }
  seen.clear();for(const [key,t] of raw.service){if(!links.has(key)||seen.has(key)||!nat(t))throw Error("Invalid traversal service checkpoint");seen.add(key);service.set(key,t)}
 },execute({world,time,activation,schedule}){
  const j=specs.get(activation.payload),s=j&&states.get(j.id);
  if(world!==w||!j||activation.key!==j.id||activation.source!=="explicit"||activation.priority!==priority||s.phase==="done"||s.due!==time)throw Error("Invalid traversal activation");
  const reschedule=at=>{s.due=at;schedule(id,task(j,at))};
  if(s.phase==="edge"){
   const e=links.get(s.edge),c=condition(e);
   // Reference closure policy holds occupants in the corridor until open;
   // no teleport, retroactive route edit, or uncommitted arrival.
   if(!c.value){recordWait(j,s,e.lane,"exit-restricted",{edge:e.id,at:time},[c.lastEvent]);return reschedule(time+retryTicks)}
   commit(j,s,e.lane,locations.get(e.to),{phase:"exit",edge:e.id,node:e.to,at:time},[c.lastEvent]);
   s.node=e.to;s.edge=null;s.phase=s.node===j.destination?"done":"node";
   if(s.phase==="done"){s.due=time;return}
   return reschedule(time);
  }
  rows(j,locations.get(s.node));s.started=true;
  const choice=choose(j,s),checks=choice.evaluations.map(x=>x.sourceEvent);
  if(!choice.e){
   recordWait(j,s,locations.get(s.node),"no-admissible-intended-edge",{node:s.node,at:time,alternatives:choice.evaluations},checks);
   return reschedule(time+retryTicks);
  }
  const {e,a,route}=choice,serviceTicks=max(1n,ceil(j.count*a.flow.denominator,a.flow.numerator));
  // Conservative batch occupancy: the whole batch occupies the lane from
  // entry until the last modeled member can finish. Service is serialized
  // by edge headway; it is not an exact per-person entry timestamp.
  const due=time+a.ticks+serviceTicks-1n;
  commit(j,s,locations.get(s.node),e.lane,{phase:"enter",edge:e.id,node:s.node,at:time,due,priorRoute:s.route,route,reason:route===s.route?"retained-intention":"alternative-intention-admitted",alternatives:choice.evaluations,assessment:a.assessment,serviceTicks},checks);
  service.set(e.id,time+serviceTicks);s.route=route;s.edge=e.id;s.phase="edge";reschedule(due);
 }});
 if(seed){
  for(const lane of lanes)if(w.summary(lane).total)throw Error("Scheduled traversal requires empty exclusive transit leaves");
  for(const j of specs.values())scheduler.schedule(id,task(j,j.firstAt));
 }
 return {state:key=>{const s=states.get(key);if(!s)throw Error("Unknown traversal job");return clone(s)},serviceAt:edge=>service.get(edge)??null};
}
export {installScheduledTraversal};
