// Compressed journeys are authoritative MacroWorld transfers, not an
// independent population or a detailed path simulation. Each active manifest
// occupies an exclusive, preconfigured transit leaf. Capacity is deliberately
// conservative: reserve every route edge until the last member arrives.
const movementId="reference.compressed-journey.v1";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const id=x=>Number.isSafeInteger(x)&&x>0;
function ranges(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>100000)throw Error("Invalid manifest ranges");
 const out=[];
 for(const r of [...raw].sort((a,b)=>cmp(a.start,b.start))){
  if(!nat(r.start)||!nat(r.end)||r.end<=r.start||out.at(-1)?.end>r.start)throw Error("Invalid manifest ranges");
  if(out.at(-1)?.end===r.start)out.at(-1).end=r.end;else out.push({start:r.start,end:r.end});
 }
 return out;
}
const count=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const contains=(rs,a)=>{let lo=0,hi=rs.length;while(lo<hi){const m=(lo+hi)>>>1;if(rs[m].end<=a)lo=m+1;else hi=m}return lo<rs.length&&rs[lo].start<=a};
const equal=(a,b)=>a.length===b.length&&a.every((r,i)=>r.start===b[i].start&&r.end===b[i].end);
function subtract(a,b){
 const out=[];let j=0;
 for(const r of a){let start=r.start;
  while(j<b.length&&b[j].start<r.end){const x=b[j++];if(x.start<start||x.end>r.end)throw Error("Manifest member mismatch");if(start<x.start)out.push({start,end:x.start});start=x.end}
  if(start<r.end)out.push({start,end:r.end});
 }
 if(j!==b.length)throw Error("Manifest member mismatch");return out;
}
class CompressedJourneys{
 #world;#lod;#lanes=new Map();#active=new Map();#reservations=new Map();#cursor=0;#mechanism;
 constructor({world,lod,lanes,mechanism=movementId}){
  if(!world||typeof lod?.plan!=="function"||typeof lod?.validatePlan!=="function"||!token(mechanism)||!Array.isArray(lanes)||!lanes.length||lanes.length>100000)throw Error("Invalid journey configuration");
  this.#world=world;this.#lod=lod;this.#mechanism=mechanism;
  for(const l of lanes){
   if(![l.lane,l.from,l.to,l.origin,l.destination].every(token)||new Set([l.lane,l.origin,l.destination]).size!==3||l.from===l.to||this.#lanes.has(l.lane))throw Error("Invalid journey lane");
   for(const region of [l.lane,l.origin,l.destination])if(world.summary(region).children.length)throw Error("Journey requires leaf containers");
   if(world.summary(l.lane).kind!=="transit")throw Error("Journey lane must be transit");
   this.#lanes.set(l.lane,{lane:l.lane,from:l.from,to:l.to,origin:l.origin,destination:l.destination});
  }
  const laneIds=new Set(this.#lanes.keys());
  for(const l of this.#lanes.values())if(laneIds.has(l.origin)||laneIds.has(l.destination))throw Error("Transit lane cannot be endpoint");
 }
 // Bounded event replay. Restoring this projection does not create world
 // events. External transfers through exclusive lanes fail closed.
 sync({budget=10000}={}){
  if(!Number.isSafeInteger(budget)||budget<0||budget>100000)throw Error("Invalid journey sync budget");
  const w=this.#world;
  const page=w.events(this.#cursor,budget);
  for(const e of page){
   if(e.id!==this.#cursor+1)throw Error("Journey event gap");
   if(e.kind==="transfer"&&(this.#lanes.has(e.from)||this.#lanes.has(e.to))){
    if(e.movementId!==this.#mechanism)throw Error("External transfer through exclusive journey lane");
    const m=e.evidence?.journey;
    if(m?.version!==1)throw Error("Invalid journey evidence");
    if(m.phase==="departure"){
     const l=this.#lanes.get(e.to),p=m.plan;
     if(!l||this.#active.has(l.lane)||l.origin!==e.from||m.lane!==l.lane||!p||p.status!=="found"||p.classification!=="hypothetical-coarse-route"||p.from!==l.from||p.to!==l.to||p.requiredCapacity!==e.count||!nat(p.ticks)||p.ticks===0n||!Array.isArray(p.segments)||!p.segments.length||p.segments.some(s=>!token(s.edge)||typeof s.capacity!=="bigint"||s.capacity<e.count)||new Set(p.segments.map(s=>s.edge)).size!==p.segments.length||m.due!==e.at+p.ticks)throw Error("Invalid journey departure");
     this.#lod.validatePlan(p);
     const members=ranges(e.ranges);if(count(members)!==e.count)throw Error("Invalid departure membership");
     if(this.#reserved(p,e.count).length)throw Error("Historical journey exceeds corridor capacity");
     const a={departure:e.id,lane:l.lane,origin:l.origin,destination:l.destination,template:e.template,departedAt:e.at,due:m.due,plan:structuredClone(p),members,remaining:structuredClone(members),count:e.count};
     this.#reserve(a);this.#active.set(l.lane,a);
    }else if(m.phase==="arrival"){
     const a=this.#active.get(e.from);
     if(!a||m.lane!==a.lane||m.departure!==a.departure||e.to!==a.destination||e.template!==a.template||e.at<a.due||!e.causes?.includes(a.departure))throw Error("Invalid journey arrival");
     const arrived=ranges(e.ranges);if(count(arrived)!==e.count)throw Error("Invalid arrival membership");
     a.remaining=subtract(a.remaining,arrived);if(!a.remaining.length){this.#release(a);this.#active.delete(a.lane)}
    }else throw Error("Invalid journey phase");
   }
   this.#cursor=e.id;
  }
  return {cursor:this.#cursor,complete:this.#cursor===w.eventCount,work:page.length};
 }
 #ready(expectedRevision){
  if(this.#world.revision!==expectedRevision)throw Error("Stale journey revision");
  if(this.#cursor!==this.#world.eventCount)throw Error("Journey projection requires synchronization");
 }
 #occupancy(lane,a){
  const rows=[...this.#world.ranges(lane)];
  if(!a){if(rows.length)throw Error("Occupied unbound transit lane");return rows}
  if(!rows.length||rows.some(r=>r.template!==a.template)||!equal(ranges(rows),a.remaining))throw Error("Transit membership differs from manifest");
  return rows;
 }
 active(lane){if(this.#cursor!==this.#world.eventCount)throw Error("Journey projection requires synchronization");const a=this.#active.get(lane);return a?structuredClone(a):null}
 nextDue(){if(this.#cursor!==this.#world.eventCount)throw Error("Journey projection requires synchronization");return [...this.#active.values()].map(a=>({lane:a.lane,at:a.due,departure:a.departure})).sort((a,b)=>cmp(a.at,b.at)||cmp(a.lane,b.lane))[0]??null}
 // Per-corridor sparse reservation totals and capacity histograms; only
 // edges in the candidate path are queried. Min is recomputed on release
 // only when the final reservation at that capacity disappears.
 #key(graph,edge){return JSON.stringify([graph,edge])}
 #reserve(a){
  for(const s of a.plan.segments){
   const k=this.#key(a.plan.graph,s.edge),r=this.#reservations.get(k)??{used:0n,min:s.capacity,limits:new Map()};
   r.used+=a.count;r.limits.set(s.capacity,(r.limits.get(s.capacity)??0)+1);if(s.capacity<r.min)r.min=s.capacity;this.#reservations.set(k,r);
  }
 }
 #release(a){
  for(const s of a.plan.segments){
   const k=this.#key(a.plan.graph,s.edge),r=this.#reservations.get(k);
   if(!r||r.used<a.count||!r.limits.has(s.capacity))throw Error("Journey reservation projection mismatch");
   r.used-=a.count;const n=r.limits.get(s.capacity)-1;if(n)r.limits.set(s.capacity,n);else r.limits.delete(s.capacity);
   if(!r.used){if(r.limits.size)throw Error("Journey reservation projection mismatch");this.#reservations.delete(k)}
   else if(!n&&s.capacity===r.min)r.min=[...r.limits.keys()].reduce((a,b)=>a<b?a:b);
  }
 }
 #reserved(plan,n){
  const blocked=[];
  for(const s of plan.segments){
   const r=this.#reservations.get(this.#key(plan.graph,s.edge)),used=r?.used??0n,capacity=r&&r.min<s.capacity?r.min:s.capacity;
   if(used+n>capacity)blocked.push({edge:s.edge,capacity,used});
  }
  return blocked;
 }
 reservation({graph,edge}){
  if(this.#cursor!==this.#world.eventCount)throw Error("Journey projection requires synchronization");
  const r=this.#reservations.get(this.#key(graph,edge));
  return r?{used:r.used,capacity:r.min}:null;
 }
 dispatch({expectedRevision,lane,template,state,members,mode,access=[],snapshot,chunkVersions,workBudget,causes=[]}){
  this.#ready(expectedRevision);const w=this.#world,l=this.#lanes.get(lane);
  if(!l||!token(template)||!token(state))throw Error("Invalid journey dispatch");
  if(this.#active.has(lane))return {status:"lane-busy"};
  this.#occupancy(lane,null);
  const selected=ranges(members),n=count(selected);
  // Recompute the route internally from the exact cohort count. Do not
  // accept an externally supplied hypothetical plan as a committed route.
  const p=this.#lod.plan({from:l.from,to:l.to,mode,access,requiredCapacity:n,snapshot,chunkVersions,workBudget});
  if(p.status!=="found")return {status:p.status,work:p.work};
  if(p.ticks===0n||!p.segments.length||p.requiredCapacity!==n)throw Error("Invalid journey route");
  const blocked=this.#reserved(p,n);if(blocked.length)return {status:"capacity-unavailable",blocked};
  const due=w.time+p.ticks;
  const e=w.transferRanges({expectedRevision,from:l.origin,to:l.lane,template,state,ranges:selected,movementId:this.#mechanism,reason:"Compressed journey departure",causes:[...causes,...p.sourceEvents],evidence:{journey:{version:1,phase:"departure",lane,due,plan:p}}});
  this.sync({budget:1});return {status:"departed",eventId:e.id,due,count:n};
 }
 arrive({expectedRevision,lane,causes=[]}){
  this.#ready(expectedRevision);const w=this.#world,a=this.#active.get(lane);
  if(!a)throw Error("No active journey");
  if(w.time<a.due)return {status:"not-due",due:a.due};
  const rows=this.#occupancy(lane,a),byState=new Map();
  // Lifecycle can change while in transit. Move current states, not the
  // state at departure. One event per state; no per-member enumeration.
  for(const r of rows){const xs=byState.get(r.state)??[];xs.push(r);byState.set(r.state,xs)}
  // Check destination still a leaf and causal IDs before first mutation.
  if(w.summary(a.destination).children.length||!Array.isArray(causes)||causes.some(c=>!id(c)||c>w.eventCount))throw Error("Invalid journey arrival admission");
  const events=[];
  for(const [state,rs] of [...byState].sort(([a],[b])=>cmp(a,b))){
   const e=w.transferRanges({expectedRevision:w.revision,from:a.lane,to:a.destination,template:a.template,state,ranges:ranges(rs),movementId:this.#mechanism,reason:"Compressed journey arrival",causes:[a.departure,...causes],evidence:{journey:{version:1,phase:"arrival",lane,departure:a.departure}}});
   events.push(e.id);this.sync({budget:1});
  }
  return {status:"arrived",events,count:count(rows)};
 }
}
// Historical inspection is anchored to actual departure membership; time
// inside the lane is not proof of a specific physical position or traversal.
function inspectJourney(world,{departure,actor,mechanism=movementId,arrival=null}){
 if(!id(departure)||departure>world.eventCount||!nat(actor)||actor>=world.total)throw Error("Invalid journey inspection");
 const e=world.events(departure-1,1)[0],m=e?.evidence?.journey;
 if(e?.kind!=="transfer"||e.movementId!==mechanism||m?.version!==1||m.phase!=="departure"||!contains(ranges(e.ranges),actor))throw Error("Actor not in journey departure");
 let arrived=null;
 if(arrival!==null){
  if(!id(arrival)||arrival<=departure||arrival>world.eventCount)throw Error("Invalid journey arrival inspection");
  const a=world.events(arrival-1,1)[0],j=a?.evidence?.journey;
  if(a?.kind!=="transfer"||a.movementId!==mechanism||j?.version!==1||j.phase!=="arrival"||j.departure!==departure||a.from!==e.to||a.template!==e.template||a.at<m.due||!a.causes?.includes(departure)||!contains(ranges(a.ranges),actor))throw Error("Actor not in journey arrival");
  arrived={eventId:arrival,at:a.at,destination:a.to,state:a.state};
 }
 return {classification:arrived?"committed-coarse-journey":"committed-coarse-departure",actor,departure,departedAt:e.at,origin:e.from,lane:e.to,earliestArrival:m.due,plannedRoute:structuredClone(m.plan),arrival:arrived,limitations:["Route segments are planned, not committed intermediate positions",...(arrived?[]:["Arrival requires separate historical transfer evidence"])]};
}
export {CompressedJourneys,inspectJourney};
