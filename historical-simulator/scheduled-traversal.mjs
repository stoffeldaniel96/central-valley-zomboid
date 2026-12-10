// Scheduled coarse traversal. Authoritative containment at each edge and
// node, compressed batches, explicit service admission and retry policy.
// No implicit route discovery: itineraries are supplied by the host as
// usable intentions. A planned edge is never a historical location.
import {selectExact} from "./selection.mjs";
import {compileTraversal} from "./traversal-model.mjs";
import {registerTraversalProvider} from "./traversal-handoff.mjs";
const mechanism="reference.scheduled-traversal.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0, nat=x=>typeof x==="bigint"&&x>=0n,pos=x=>nat(x)&&x>0n;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const ceil=(a,b)=>(a+b-1n)/b,max=(a,b)=>a>b?a:b;
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const fingerprint=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?{bigint:String(v)}:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const clone=x=>structuredClone(x);
function handoffPolicy(raw,count){
 if(raw===undefined)return undefined;
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["hosts","states"].includes(k))||count!==1n)throw Error("Physical handoff requires an exact single-member traversal");
 const normalize=(v,k)=>{if(!Array.isArray(v)||!v.length||v.length>64||v.some(x=>typeof x!=="string"||!x.trim()||x.length>256)||new Set(v).size!==v.length)throw Error("Invalid physical handoff "+k);return [...v].sort(cmp)};
 return {hosts:normalize(raw.hosts,"hosts"),states:normalize(raw.states,"states")};
}
function ownerMatches(a,b){return ["host","world","branch","ordinal","leaseToken","nativeSession","nativeHandle"].every(k=>a?.[k]===b?.[k])}
function ownerValid(o,actor,world){
 return o&&o.ordinal===actor&&o.world===world&&["host","world","branch","leaseToken","nativeSession","nativeHandle"].every(k=>typeof o[k]==="string"&&o[k].length>0&&o[k].length<=256);
}
function membership(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>100000)throw Error("Invalid traversal membership");
 const out=[];
 for(const r of [...raw].sort((a,b)=>cmp(a.start,b.start))){
  if(!nat(r.start)||!nat(r.end)||r.end<=r.start||out.at(-1)?.end>r.start)throw Error("Invalid traversal membership");
  if(out.at(-1)?.end===r.start)out.at(-1).end=r.end;else out.push({start:r.start,end:r.end});
 }
 return out;
}
function installScheduledTraversal(scheduler,{id="scheduled.traversal",nodes,edges,jobs,seed=true,retryTicks=1n,profile,priority=-100,agency=null}){
 const w=scheduler.world,model=compileTraversal(profile);
 if(!token(id)||!Array.isArray(nodes)||!nodes.length||!Array.isArray(edges)||!edges.length||!Array.isArray(jobs)||jobs.length>100000||typeof seed!=="boolean"||!pos(retryTicks)||!Number.isSafeInteger(priority))throw Error("Invalid traversal configuration");
 const locations=new Map(),links=new Map(),lanes=new Set(),specs=new Map(),states=new Map(),service=new Map(),claims=new Map();
 if(agency!==null&&(!token(agency.id)||typeof agency.configuration!=="function"||typeof agency.decide!=="function"))throw Error("Invalid traversal agency");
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
  const c={id:j.id,template:j.template,firstAt:j.firstAt,traveler:clone(j.traveler),origin:j.origin,destination:j.destination,members,routes,count:size(members),guided:j.guided===true};
  const policy=handoffPolicy(j.physicalHandoff,c.count);if(policy!==undefined)c.physicalHandoff=policy;
  if(c.guided&&(!agency||c.count!==1n||c.template!=="human"))throw Error("Guided traversal requires an exact human and agency");
  for(const r of members)all.push({...r,job:j.id});
  specs.set(j.id,c);states.set(j.id,{node:j.origin,phase:"node",edge:null,due:j.firstAt,last:[],route:0,started:false,...(c.guided?{decisionEvent:null,feedback:[],attempts:0,waits:0,visited:[j.origin]}: {})});
 }
 // One scheduled ownership contract per identity in this reference. Repeat
 // journeys and split/rejoin are a future extension, not overlapping claims.
 membership(all);all.sort((a,b)=>cmp(a.start,b.start));
 const configuration=fingerprint({version:1,id,retryTicks,priority,profile:model.definition(),nodes:[...locations].sort(([a],[b])=>cmp(a,b)),edges:[...links].sort(([a],[b])=>cmp(a,b)),jobs:[...specs].sort(([a],[b])=>cmp(a,b)),...(agency===null?{}:{agency:{id:agency.id,configuration:agency.configuration()}})});
 const task=(j,at)=>({key:j.id,at,priority,payload:j.id});
 const findJob=ordinal=>{
  let lo=0,hi=all.length;
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(all[mid].end<=ordinal)lo=mid+1;else hi=mid}
  return lo<all.length&&all[lo].start<=ordinal?specs.get(all[lo].job):null;
 };
 function handoffEvent(j,s,operation,owner,hostSequence,evidenceRef,reason){
  const entity=w.locate(owner.ordinal),proof={version:1,provider:id,job:j.id,edge:s.edge,operation,owner,
    hostSequence,evidenceRef,at:w.time,due:s.due,...(s.handoff?{grantEvent:s.handoff.grantEvent}:{})};
  const event=w.recordAssessment({expectedRevision:w.revision,region:entity.region,template:entity.template,state:entity.state,
    ranges:[{start:entity.ordinal,end:entity.ordinal+1n}],activityId:"host.traversal-handoff.v1",reason,
    causes:[...new Set(s.last)].sort(cmp),evidence:{traversalHandoff:proof}});
  s.last=[event.id];return event;
 }
 function handoffSubject({job,owner,hostSequence,evidenceRef=null}){
  const ready=scheduler.readiness();
  if(!ready.ready||ready.acceptedTarget!==null)throw Error("Traversal handoff requires settled scheduler");
  const j=specs.get(job),s=j&&states.get(j.id);
  if(!j?.physicalHandoff||!ownerValid(owner,j.members[0].start,w.id)||!j.physicalHandoff.hosts.includes(owner.host)||
     !pos(hostSequence)||evidenceRef!==null&&(typeof evidenceRef!=="string"||!evidenceRef.trim()||evidenceRef.length>256))throw Error("Traversal handoff not authorized");
  if(s.phase!=="edge")throw Error("Traversal handoff requires admitted edge");
  const e=links.get(s.edge),entity=w.locate(owner.ordinal);
  if(entity.region!==e.lane||entity.template!==j.template)throw Error("Traversal handoff containment mismatch");
  return {j,s,e,entity};
 }
 const handoff={
  inspect(ordinal){
   const j=findJob(ordinal),s=j&&states.get(j.id);
   if(!j||["done","abandoned"].includes(s.phase))return null;
   return clone({job:j.id,phase:s.phase,edge:s.edge,due:s.due,physicalHandoff:j.physicalHandoff??null,grant:s.handoff??null});
  },
  claims(){
   // Offline adoption/checkpoint verification, not a per-frame scan.
   if(claims.size){
    const pending=new Map(scheduler.pendingExplicit(id).map(t=>[t.key,t]));
    for(const [job,g] of claims){
     const task=pending.get(job);
     if(g.waiting?task!==undefined:(!task||task.at!==g.due||task.priority!==priority||task.payload!==job))
      throw Error("Saved traversal handoff activation mismatch");
    }
   }
   return [...claims].map(([job,grant])=>clone({job,grant}));
  },
  grant(input){
   const {j,s,entity}=handoffSubject(input);
   if(s.handoff)throw Error("Traversal edge already delegated");
   if(!j.physicalHandoff.states.includes(entity.state))throw Error("Traversal handoff state not authorized");
   if(w.time>=s.due)throw Error("Traversal handoff must precede modeled due");
   const {owner,hostSequence,evidenceRef=null}=input;
   const event=handoffEvent(j,s,"grant",owner,hostSequence,evidenceRef,"Physical edge execution granted");
   s.handoff={version:1,owner:clone(owner),grantEvent:event.id,edge:s.edge,due:s.due,waiting:false};
   claims.set(j.id,s.handoff);
   return {event,grant:clone(s.handoff),classification:"edge-execution-grant"};
  },
  release(input){
   const {j,s}=handoffSubject(input),g=s.handoff;
   if(!g||g.grantEvent!==input.grantEvent||!ownerMatches(g.owner,input.owner))throw Error("Invalid traversal handoff grant");
   const event=handoffEvent(j,s,"release",input.owner,input.hostSequence,input.evidenceRef??null,"Physical edge execution returned to provider");
   delete s.handoff;claims.delete(j.id);
   if(g.waiting){s.due=w.time;scheduler.schedule(id,task(j,w.time))}
   return {event,classification:"edge-execution-return",resumeAt:s.due};
  },
  arrive(input){
   const {j,s,e,entity}=handoffSubject(input),g=s.handoff;
   if(!g||g.grantEvent!==input.grantEvent||!ownerMatches(g.owner,input.owner))throw Error("Invalid traversal handoff grant");
   if(!g.waiting||w.time<g.due)throw Error("Physical arrival precedes modeled due");
   if(!j.physicalHandoff.states.includes(entity.state))throw Error("Physical arrival state not authorized");
   const c=condition(e);
   if(!c.value)throw Error("Physical arrival blocked by corridor condition");
   const proof={version:1,provider:id,job:j.id,edge:e.id,operation:"arrival",owner:input.owner,grantEvent:g.grantEvent,
    hostSequence:input.hostSequence,evidenceRef:input.evidenceRef??null,at:w.time,due:g.due,
    source:"trusted-host-report",validation:"provider-admission-not-independent-physical-proof"};
   const events=commit(j,s,e.lane,locations.get(e.to),{phase:"exit",edge:e.id,node:e.to,at:w.time,physicalHandoff:proof},[c.lastEvent]);
   delete s.handoff;claims.delete(j.id);
   s.node=e.to;if(j.guided&&!s.visited.includes(e.to))s.visited.push(e.to);s.edge=null;s.phase=s.node===j.destination?"done":"node";s.due=w.time;
   if(s.phase!=="done")scheduler.schedule(id,task(j,w.time));
   return {event:events[0],classification:"accepted-edge-arrival",region:locations.get(e.to),complete:s.phase==="done"};
  }
 };
 const condition=e=>e.condition===null?{value:true,lastEvent:null}:w.condition(e.condition.region,e.condition.id);
 const rows=(j,region)=>{
  const p=selectExact([...w.ranges(region,undefined,j.template)],j.members);
  if(p.count!==j.count)throw Error("Traversal member mismatch");return p.selected;
 };
 function byState(rs){const out=new Map();for(const r of rs){const list=out.get(r.state)??[];list.push(r);out.set(r.state,list)}return [...out].sort(([a],[b])=>cmp(a,b))}
 function commit(j,s,from,to,evidence,checks=[]){
  if(w.summary(to).children.length)throw Error("Traversal target is not a leaf");
  const selected=rows(j,from),causes=[...new Set([...s.last,...checks].filter(x=>x!==null))].sort(cmp),events=[],committed=[];
  for(const [state,rs] of byState(selected)){
   const e=w.transferRanges({expectedRevision:w.revision,from,to,template:j.template,state,ranges:rs.map(({start,end})=>({start,end})),movementId:mechanism,reason:evidence.phase==="enter"?"Scheduled corridor entry":"Scheduled corridor exit",causes,evidence:{traversal:{version:1,job:j.id,...evidence}}});events.push(e.id);committed.push(e);
  }
  s.last=events;return committed;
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
 function guidedChoice(j,s){
  const opening=w.revision,decision=agency.decide({world:w,expectedRevision:opening,job:clone(j),state:clone(s),nodeRegions:new Map(locations),at:w.time});
  if(!decision||!Number.isSafeInteger(decision.eventId)||decision.eventId!==w.eventCount||w.revision!==opening+1)throw Error("Guided traversal requires exactly one recorded decision");
  const event=w.events(decision.eventId-1,1)[0],d=event?.evidence?.routeDecision?.decision;
  if(event?.activityId!=="reference.perceived-route-decision.v1"||event.region!==locations.get(s.node)||event.ranges?.length!==1||event.ranges[0].start!==j.members[0].start||event.ranges[0].end!==j.members[0].end||d?.actor!==j.members[0].start||d.from!==s.node||d.mode!==j.traveler.mode||d.at!==w.time)throw Error("Invalid guided decision evidence");
  const purpose=event.evidence.routeDecision.purpose??"destination";
  if(purpose==="destination"?d.to!==j.destination:purpose!=="exploration"||d.status!=="found"||d.edges?.length!==1||s.visited.includes(d.to))throw Error("Invalid guided exploration intent");
  s.decisionEvent=event.id;s.attempts++;s.last=[...s.last,event.id];
  if(d.status!=="found")return {evaluations:[],reason:d.status==="work-budget"?"knowledge-search-incomplete":"no-usable-route-knowledge",decision:d};
  const next=d.edges?.[0]?.edge,e=links.get(next);
  if(!e||e.from!==s.node||d.nodes?.[1]!==e.to)throw Error("Guided decision next edge is not bound to current node");
  // Only evaluate the selected intention. Do not scan hidden alternatives.
  const a=evaluate(e,j),reason=!a.open?"physical-restriction":a.occupancy+j.count>a.capacity?"occupancy-capacity":service.get(e.id)>w.time?"service-headway":"admissible";
  const evaluations=[{edge:e.id,open:a.open,occupancy:a.occupancy,capacity:a.capacity,serviceAt:service.get(e.id),sourceEvent:a.sourceEvent,reason}];
  return reason==="admissible"?{route:s.route,e,a,evaluations,decision:d}:{evaluations,reason,decision:d};
 }
 scheduler.register({id,saveState:()=>({configuration,states:[...states],service:[...service]}),loadState(raw){
  if(raw?.configuration!==configuration||!Array.isArray(raw.states)||!Array.isArray(raw.service)||raw.states.length!==states.size||raw.service.length!==service.size)throw Error("Incompatible traversal checkpoint");
  const seen=new Set();
  for(const [key,s] of raw.states){
   const j=specs.get(key);
   if(!j||seen.has(key)||!locations.has(s.node)||!["node","edge","done","abandoned"].includes(s.phase)||!nat(s.due)||!Array.isArray(s.last)||s.last.some(x=>!Number.isSafeInteger(x)||x<1||x>w.eventCount)||!Number.isSafeInteger(s.route)||!j.routes[s.route]||typeof s.started!=="boolean"||(s.phase==="edge"?(!links.has(s.edge)||links.get(s.edge).from!==s.node||!j.guided&&!j.routes[s.route].includes(s.edge)):s.edge!==null)||s.phase==="done"&&s.node!==j.destination)throw Error("Invalid traversal checkpoint state");
   if(j.guided&&(!Array.isArray(s.visited)||s.visited.length>locations.size||new Set(s.visited).size!==s.visited.length||s.visited.some(n=>!locations.has(n))||!s.visited.includes(s.node)||!Number.isSafeInteger(s.attempts)||s.attempts<0||!Number.isSafeInteger(s.waits)||s.waits<0||s.decisionEvent!==null&&(!Number.isSafeInteger(s.decisionEvent)||s.decisionEvent<1||s.decisionEvent>w.eventCount)||(!Array.isArray(s.feedback)||s.feedback.length>4096||new Set(s.feedback.map(f=>f.edge)).size!==s.feedback.length||s.feedback.some(f=>!f||!links.has(f.edge)||links.get(f.edge).from!==s.node||!nat(f.at)||f.at>w.time||!Number.isSafeInteger(f.eventId)||f.eventId<1||f.eventId>w.eventCount))))throw Error("Invalid guided checkpoint state");
   if(s.handoff!==undefined){
    const g=s.handoff,actor=j.members[0].start;
    if(!j.physicalHandoff||s.phase!=="edge"||g.version!==1||!ownerValid(g.owner,actor,w.id)||!j.physicalHandoff.hosts.includes(g.owner.host)||
       g.edge!==s.edge||g.due!==s.due||typeof g.waiting!=="boolean"||(g.waiting?g.due>w.time:g.due<w.time)||
       !Number.isSafeInteger(g.grantEvent)||g.grantEvent<1||g.grantEvent>w.eventCount)throw Error("Invalid saved traversal handoff");
    const event=w.events(g.grantEvent-1,1)[0],proof=event?.evidence?.traversalHandoff;
    if(event?.activityId!=="host.traversal-handoff.v1"||proof?.version!==1||proof.operation!=="grant"||proof.provider!==id||proof.job!==key||
       proof.edge!==g.edge||proof.due!==g.due||proof.at!==event.at||event.at>=g.due||!ownerMatches(proof.owner,g.owner)||
       event.assessment!==true||event.region!==links.get(g.edge).lane||event.template!==j.template||
       event.ranges?.length!==1||event.ranges[0].start!==actor||event.ranges[0].end!==actor+1n)throw Error("Saved traversal handoff evidence mismatch");
    if(s.last.length!==1)throw Error("Invalid saved traversal handoff frontier");
    if(g.waiting){
     const hold=w.events(s.last[0]-1,1)[0],p=hold?.evidence?.traversalHandoff;
     if(hold?.activityId!=="host.traversal-handoff.v1"||hold.assessment!==true||hold.id<=g.grantEvent||hold.at!==g.due||
        hold.region!==links.get(g.edge).lane||hold.ranges?.length!==1||hold.ranges[0].start!==actor||hold.ranges[0].end!==actor+1n||
        p?.version!==1||p.operation!=="hold"||p.provider!==id||p.job!==key||p.edge!==g.edge||
        p.at!==hold.at||p.due!==g.due||p.grantEvent!==g.grantEvent||!hold.causes.includes(g.grantEvent))throw Error("Saved traversal hold evidence mismatch");
    }else if(s.last[0]!==g.grantEvent)throw Error("Saved traversal grant frontier mismatch");
   }else if(j.physicalHandoff&&s.phase==="edge"&&s.last.length===1){
    const p=w.events(s.last[0]-1,1)[0]?.evidence?.traversalHandoff;
    if(p?.provider===id&&p.job===key&&["grant","hold"].includes(p.operation))throw Error("Missing saved traversal handoff");
   }
   if(s.started)rows(j,s.phase==="edge"?links.get(s.edge).lane:locations.get(s.node));
   seen.add(key);const restored=clone(s);states.set(key,restored);if(restored.handoff)claims.set(key,restored.handoff);
  }
  seen.clear();for(const [key,t] of raw.service){if(!links.has(key)||seen.has(key)||!nat(t))throw Error("Invalid traversal service checkpoint");seen.add(key);service.set(key,t)}
 },execute({world,time,activation,schedule}){
  const j=specs.get(activation.payload),s=j&&states.get(j.id);
  if(world!==w||!j||activation.key!==j.id||activation.source!=="explicit"||activation.priority!==priority||["done","abandoned"].includes(s.phase)||s.due!==time)throw Error("Invalid traversal activation");
  const reschedule=at=>{s.due=at;schedule(id,task(j,at))};
  if(s.phase==="edge"){
   const e=links.get(s.edge),c=condition(e);
   if(s.handoff){
    if(s.handoff.waiting)throw Error("Unexpected activation of held traversal");
    const g=s.handoff,entity=w.locate(g.owner.ordinal);
    const event=w.recordAssessment({expectedRevision:w.revision,region:e.lane,template:j.template,state:entity.state,
      ranges:[{start:entity.ordinal,end:entity.ordinal+1n}],activityId:"host.traversal-handoff.v1",
      reason:"Traversal awaiting physical arrival",causes:[...new Set([...s.last,c.lastEvent].filter(x=>x!==null))].sort(cmp),
      evidence:{traversalHandoff:{version:1,provider:id,job:j.id,edge:e.id,operation:"hold",grantEvent:g.grantEvent,at:time,due:g.due}}});
    s.last=[event.id];g.waiting=true;return;
   }
   // Reference closure policy holds occupants in the corridor until open;
   // no teleport, retroactive route edit, or uncommitted arrival.
   if(!c.value){recordWait(j,s,e.lane,"exit-restricted",{edge:e.id,at:time},[c.lastEvent]);return reschedule(time+retryTicks)}
   commit(j,s,e.lane,locations.get(e.to),{phase:"exit",edge:e.id,node:e.to,at:time},[c.lastEvent]);
   s.node=e.to;if(j.guided&&!s.visited.includes(e.to))s.visited.push(e.to);s.edge=null;s.phase=s.node===j.destination?"done":"node";
   if(s.phase==="done"){s.due=time;return}
   return reschedule(time);
  }
  rows(j,locations.get(s.node));s.started=true;
  const choice=j.guided?guidedChoice(j,s):choose(j,s),checks=choice.evaluations.map(x=>x.sourceEvent);
  if(!choice.e){
   const reason=choice.reason??"no-admissible-intended-edge";
   recordWait(j,s,locations.get(s.node),reason,{node:s.node,at:time,alternatives:choice.evaluations,...(j.guided?{decisionEvent:s.decisionEvent}: {})},checks);
   if(j.guided){
    s.waits++;
    // Actual failed admission is evidence of this attempt, not knowledge
    // about the rest of the physical network.
    const observed=choice.evaluations[0];
    if(observed?.reason==="physical-restriction"){
     if(s.feedback.length>=4096&&!s.feedback.some(f=>f.edge===observed.edge))throw Error("Traversal feedback limit");
     s.feedback=[...s.feedback.filter(f=>f.edge!==observed.edge),{edge:observed.edge,eventId:s.last.at(-1),at:time}].sort((a,b)=>cmp(a.edge,b.edge));
    }
    const policy=agency.interruption?.({job:clone(j),state:clone(s),reason})??"wait";
    if(!["wait","abandon"].includes(policy))throw Error("Invalid interruption policy");
    if(policy==="abandon"){
     recordWait(j,s,locations.get(s.node),"objective-abandoned",{node:s.node,at:time,decisionEvent:s.decisionEvent},[]);
     s.phase="abandoned";s.due=time;return;
    }
   }
   return reschedule(time+retryTicks);
  }
  const {e,a,route}=choice,serviceTicks=max(1n,ceil(j.count*a.flow.denominator,a.flow.numerator));
  // Conservative batch occupancy: the whole batch occupies the lane from
  // entry until the last modeled member can finish. Service is serialized
  // by edge headway; it is not an exact per-person entry timestamp.
  const due=time+a.ticks+serviceTicks-1n;
  commit(j,s,locations.get(s.node),e.lane,{phase:"enter",edge:e.id,node:s.node,at:time,due,priorRoute:s.route,route,reason:j.guided?"guided-intention-admitted":route===s.route?"retained-intention":"alternative-intention-admitted",...(j.guided?{decisionEvent:s.decisionEvent}:{}),alternatives:choice.evaluations,assessment:a.assessment,serviceTicks},checks);
  service.set(e.id,time+serviceTicks);if(j.guided){s.waits=0;s.feedback=[]}s.route=route;s.edge=e.id;s.phase="edge";reschedule(due);
 }});
 if(seed){
  for(const lane of lanes)if(w.summary(lane).total)throw Error("Scheduled traversal requires empty exclusive transit leaves");
  for(const j of specs.values())scheduler.schedule(id,task(j,j.firstAt));
 }
 registerTraversalProvider(scheduler,id,handoff);
 const guidedActors=new Map([...specs.values()].filter(j=>j.guided).map(j=>[j.members[0].start,j]));
 return {assistanceNeed(actor){const j=guidedActors.get(actor);if(!j)return null;const s=states.get(j.id);if(s.phase!=="node"||!s.waits||!s.last.length)return null;const eventId=s.last.at(-1),e=w.events(eventId-1,1)[0],d=e?.evidence?.traversal;if(e?.activityId!=="reference.traversal-wait.v1"||d?.job!==j.id||d.reason!=="no-usable-route-knowledge"||d.node!==s.node||e.region!==w.locate(actor).region)return null;return {actor,job:j.id,node:s.node,destination:j.destination,mode:j.traveler.mode,eventId}},state:key=>{const s=states.get(key);if(!s)throw Error("Unknown traversal job");return clone(s)},serviceAt:edge=>service.get(edge)??null};
}
export {installScheduledTraversal};
