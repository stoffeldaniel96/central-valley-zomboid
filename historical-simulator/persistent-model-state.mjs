// Persistent, event-sourced temporal projections. The world occurrence log
// is the sole source of committed experience; anchors are rebuildable caches.
// Explicit baseline scope only in v1 (no inferred newborn histories).
import {compileTemporal} from "./model-temporal.mjs";
import {projectOccurrence} from "./history-model.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0,min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const token=(x,k)=>{if(typeof x!=="string"||!x.trim()||x.trim()!==x||x.length>200||["constructor","prototype","__proto__"].includes(x))throw Error("Invalid "+k);return x};
const record=(x,keys,k)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(p=>!keys.includes(p)))throw Error("Invalid "+k);return x};
const exact=(x,k)=>{if(typeof x!=="string"||!(/^(0|-?[1-9][0-9]{0,63})$/).test(x))throw Error("Invalid "+k);return BigInt(x)};
const bounded=(x,min,max,k)=>{if(!Number.isSafeInteger(x)||x<min||x>max)throw Error("Invalid "+k);return x};
const count=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
// Deterministic diagnostic digest of the projected changes, not a signature
// of world history or a substitute for authoritative world restoration.
function digestTrace(h,row){const data=JSON.stringify(row,(_,v)=>typeof v==="bigint"?String(v)+"n":v)+"\n";for(let i=0;i<data.length;i++)h=BigInt.asUintN(64,(h^BigInt(data.charCodeAt(i)))*1099511628211n);return h}
function union(rs){
 const out=[];for(const r of [...rs].sort((a,b)=>cmp(a.start,b.start))){
  if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start)throw Error("Invalid persistent identity range");
  const p=out.at(-1);if(p&&p.end>=r.start)p.end=max(p.end,r.end);else out.push({start:r.start,end:r.end});
 }return out;
}
function intersect(a,b){let i=0,j=0;const out=[];while(i<a.length&&j<b.length){const start=max(a[i].start,b[j].start),end=min(a[i].end,b[j].end);if(start<end)out.push({start,end});if(a[i].end<=b[j].end)i++;else j++}return out}
const sameAnchor=(a,b)=>a.value===b.value&&a.at===b.at&&a.event===b.event;
function merge(rows){const out=[];for(const r of rows.sort((a,b)=>cmp(a.start,b.start))){const p=out.at(-1);if(p&&p.end>r.start)throw Error("Overlapping persistent anchors");if(p&&p.end===r.start&&sameAnchor(p,r))p.end=r.end;else out.push({...r})}return out}
function firstAfter(rows,start){let a=0,b=rows.length;while(a<b){const m=(a+b)>>1;if(rows[m].end<=start)a=m+1;else b=m}return a}
function pieces(rows,selected,initial){
 const out=[];for(const r of selected){let start=r.start,j=firstAfter(rows,start);while(start<r.end){
  const p=rows[j];if(!p||p.start>=r.end){out.push({...initial,start,end:r.end});break}
  if(start<p.start){const end=min(r.end,p.start);out.push({...initial,start,end});start=end;continue}
  const end=min(p.end,r.end);out.push({...p,start,end});start=end;if(start===p.end)j++;
 }}return out;
}
function replace(rows,selected,replacements){
 const keep=[];let j=0;for(const r of rows){let start=r.start;while(j<selected.length&&selected[j].end<=start)j++;let k=j;
  while(k<selected.length&&selected[k].start<r.end){const s=selected[k];if(start<s.start)keep.push({...r,start,end:min(r.end,s.start)});start=max(start,s.end);if(start>=r.end)break;k++}
  if(start<r.end)keep.push({...r,start});
 }return merge([...keep,...replacements]);
}
function compileProfile(raw,world){
 record(raw,["version","id","template","scope","fields"],"persistent model");
 if(raw.version!==1||!Array.isArray(raw.scope)||!raw.scope.length||raw.scope.length>10000||!Array.isArray(raw.fields)||!raw.fields.length||raw.fields.length>64)throw Error("Invalid persistent model");
 const id=token(raw.id,"model id"),template=token(raw.template,"template"),scope=union(raw.scope);
 if(count(scope)!==count(raw.scope)||scope.at(-1).end>world.total||count(world.identityRanges({ranges:scope,template}))!==count(scope))throw Error("Invalid baseline model scope");
 const fields=new Map(),selectors=new Map();
 for(const f of raw.fields){
  record(f,["id","operator","initial","feedback"],"persistent field");
  const name=token(f.id,"field id"),operator=compileTemporal(f.operator),definition=operator.definition(),initial=exact(f.initial,"initial quantity");
  if(fields.has(name)||definition.timeUnit!=="tick"||!Array.isArray(f.feedback)||!f.feedback.length||f.feedback.length>64)throw Error("Invalid persistent field");
  operator.at({value:initial,at:0n},0n);
  const rules=[],seen=new Set();
  for(const r of f.feedback){
   record(r,["id","kind","mechanism","rolePrefix","operation","amount","amountField"],"persistent feedback");
   const rid=token(r.id,"feedback id"),mechanism=token(r.mechanism,"feedback mechanism"),rolePrefix=token(r.rolePrefix,"role prefix");
   if((r.amount===undefined)===(r.amountField===undefined))throw Error("Specify exactly one feedback amount source");
   const amount=r.amount===undefined?null:exact(r.amount,"feedback amount"),amountField=r.amountField===undefined?null:token(r.amountField,"feedback amount field");
   if(seen.has(rid)||!["activity","interaction","transfer","resource-flow","transition"].includes(r.kind)||!["impulse","reinforcement"].includes(r.operation)||r.operation==="reinforcement"&&amount!==null&&(amount< -1000000n||amount>1000000n))throw Error("Invalid persistent feedback");
   seen.add(rid);rules.push({id:rid,kind:r.kind,mechanism,rolePrefix,operation:r.operation,...(amount===null?{amountField}:{amount:String(amount)})});
  }
  // Explicit authored order is meaningful for multiple matching effects.
  const field={id:name,operator,definition,initial:{value:initial,at:0n,event:null},rules};fields.set(name,field);
  for(const r of rules){const key=JSON.stringify([r.kind,r.mechanism]),bucket=selectors.get(key)??[];bucket.push({field,r,amount:r.amount===undefined?null:BigInt(r.amount)});selectors.set(key,bucket)}
 }
 const profile=JSON.stringify({version:1,id,template,scope:scope.map(r=>({start:String(r.start),end:String(r.end)})),fields:[...fields.values()].sort((a,b)=>cmp(a.id,b.id)).map(f=>({id:f.id,operator:f.definition,initial:String(f.initial.value),feedback:f.rules}))});
 for(const bucket of selectors.values())bucket.sort((a,b)=>cmp(a.field.id,b.field.id)||a.field.rules.indexOf(a.r)-b.field.rules.indexOf(b.r));
 return {id,scope,fields,selectors,profile};
}
class PersistentModelState{
 #world;#model;#rows=new Map();#cursor=0;#trace=[];#work=0;#digest=14695981039346656037n;
 constructor(world,raw){this.#world=world;this.#model=compileProfile(raw,world);for(const id of this.#model.fields.keys())this.#rows.set(id,[])}
 configurationKey(){return this.#model.profile}
 boundTo(world){return this.#world===world}
 #field(id){const f=this.#model.fields.get(id);if(!f)throw Error("Unknown persistent field");return f}
 #selected(rs){if(!Array.isArray(rs)||rs.length>10000)throw Error("Invalid model query ranges");const u=union(rs);if(count(u)!==count(rs)||count(intersect(u,this.#model.scope))!==count(u))throw Error("Query outside baseline scope or overlapping ranges");return u}
 #ready(){if(this.#cursor!==this.#world.eventCount)throw Error("Persistent model requires synchronized event boundary")}
 // Bounded explicit sync; no query may advance this cache implicitly.
 sync({budget=2048,through=this.#world.eventCount}={}){
  bounded(budget,0,100000,"sync budget");const w=this.#world;bounded(through,this.#cursor,w.eventCount,"projection frontier");const end=Math.min(through,this.#cursor+budget),events=w.events(this.#cursor,end-this.#cursor);
  let matched=0,changes=0;
  for(const e of events){
   if(e.id!==this.#cursor+1)throw Error("Persistent model history gap");
   // Filter before constructing full occurrence projection.
   const mechanism=e.activityId??e.opportunity?.id??e.movementId??e.interactionId??e.flowId??e.lifecycle?.requirement;
   const entries=this.#model.selectors.get(JSON.stringify([e.kind,mechanism]));
   if(entries){
    const o=projectOccurrence(e),staged=new Map(),trace=[];
    for(const {field:f,r,amount:constant} of entries){
     const participants=union(o.roles.filter(p=>p.key.startsWith(r.rolePrefix)).flatMap(p=>p.ranges)),selected=intersect(participants,this.#model.scope);
     if(!selected.length)continue;
     let amount=constant;
     if(amount===null){
      // An evidence-bound quantity applies to exactly one identified actor,
      // never to a group through broadcast or inferred participation.
      const feedback=o.evidence?.temporalFeedback;
      if(feedback?.version!==1||feedback.model!==this.#model.id||typeof feedback.actor!=="bigint"||count(participants)!==1n||count(selected)!==1n||selected[0].start!==feedback.actor||!feedback.values||!Object.hasOwn(feedback.values,r.amountField)||typeof feedback.values[r.amountField]!=="bigint")throw Error("Invalid actor-scoped temporal feedback");
      amount=feedback.values[r.amountField];
      if(amount< -(10n**64n-1n)||amount>10n**64n-1n||r.operation==="reinforcement"&&(amount< -1000000n||amount>1000000n))throw Error("Temporal feedback amount out of bounds");
     }
     const rows=staged.get(f.id)??this.#rows.get(f.id),updates=[];
     for(const p of pieces(rows,selected,f.initial)){
      const anchor={value:p.value,at:p.at},before=f.operator.at(anchor,e.at),next=r.operation==="impulse"?f.operator.impulse(anchor,e.at,amount):f.operator.reinforcement(anchor,e.at,amount);
      if(next.value===anchor.value&&next.at===anchor.at)continue;
      updates.push({start:p.start,end:p.end,value:next.value,at:next.at,event:e.id});
      trace.push({field:f.id,rule:r.id,operation:r.operation,amount,before,after:next.value,start:p.start,end:p.end,previousEvent:p.event});
     }
     if(updates.length)staged.set(f.id,replace(rows,union(updates),updates));
    }
    // All effects for the occurrence validated before any cache mutation.
    for(const [id,rows] of staged)this.#rows.set(id,rows);
    if(trace.length){const row={event:e.id,at:e.at,kind:o.kind,mechanism:o.mechanism.id,changes:trace};this.#digest=digestTrace(this.#digest,row);this.#trace.push(row);changes+=trace.length}
    matched++;
   }
   this.#cursor=e.id;this.#work++;
  }
  return {cursor:this.#cursor,complete:this.#cursor===through,scanned:events.length,matched,changes};
 }
 measure(field,ranges){
  this.#ready();return this.#measure(field,ranges,this.#world.time);
 }
 // Use a separate projection instance, synced only through eventId-1.
 // Same-tick events are ordered by committed occurrence ID, not just time.
 measureBefore(field,ranges,eventId){
  bounded(eventId,1,this.#world.eventCount,"historical event");if(this.#cursor!==eventId-1)throw Error("Historical projection must stop immediately before event");
  const e=this.#world.events(eventId-1,1)[0];if(e?.id!==eventId)throw Error("Missing historical boundary");
  return {...this.#measure(field,ranges,e.at),through:this.#cursor,classification:"reconstructed-from-prior-occurrences"};
 }
 #measure(field,ranges,at){
  const f=this.#field(field),rs=this.#selected(ranges),rows=pieces(this.#rows.get(field),rs,f.initial);
  return {model:this.#model.id,field,unit:f.definition.unit,asOf:at,count:count(rows),segments:rows.map(p=>({start:p.start,end:p.end,value:f.operator.at({value:p.value,at:p.at},at),anchor:{value:p.value,at:p.at,event:p.event}}))};
 }
 // Joint cohorts group by current exact values, not anchor equivalence.
 // Separate anchor ranges remain authoritative for future deadlines.
 partition(fields,ranges,{maxGroups=128}={}){
  this.#ready();bounded(maxGroups,1,4096,"cohort limit");if(!Array.isArray(fields)||!fields.length||fields.length>64||new Set(fields).size!==fields.length)throw Error("Invalid cohort fields");
  const ids=[...fields].sort(cmp),rs=this.#selected(ranges),streams=ids.map(id=>this.measure(id,rs).segments),positions=ids.map(()=>0),groups=new Map();
  for(const r of rs){let start=r.start;while(start<r.end){let end=r.end;const values={};
   for(let i=0;i<ids.length;i++){const stream=streams[i];while(stream[positions[i]]?.end<=start)positions[i]++;const p=stream[positions[i]];if(!p||p.start>start)throw Error("Invalid cohort coverage");end=min(end,p.end);values[ids[i]]=p.value}
   const key=JSON.stringify(ids.map(id=>String(values[id])));let g=groups.get(key);if(!g){if(groups.size>=maxGroups)throw Error("Persistent cohort limit exceeded");g={values,count:0n,ranges:[]};groups.set(key,g)}
   g.ranges.push({start,end});g.count+=end-start;start=end;
  }}return [...groups.values()];
 }
 nextTransition(field,ranges,{threshold,relation="gte"}={}){
  const f=this.#field(field),m=this.measure(field,ranges);let at=null,affected=[];
  for(const p of m.segments){const t=f.operator.nextTransition({value:p.anchor.value,at:p.anchor.at},{threshold,relation,from:m.asOf});if(t===null)continue;
   if(at===null||t<at){at=t;affected=[]}if(t===at)affected.push({start:p.start,end:p.end})
  }return {at,ranges:union(affected)};
 }
 history(actor,{after=0,limit=50,scan=2048}={}){
  this.#ready();if(typeof actor!=="bigint")throw Error("Invalid model actor");this.#selected([{start:actor,end:actor+1n}]);
  bounded(after,0,this.#cursor,"history cursor");bounded(limit,1,200,"history limit");bounded(scan,1,100000,"history scan");
  let lo=0,hi=this.#trace.length;while(lo<hi){const m=(lo+hi)>>1;if(this.#trace[m].event<=after)lo=m+1;else hi=m}
  let i=lo,cursor=after;const rows=[];
  for(;i<this.#trace.length&&i-lo<scan&&rows.length<limit;i++){const r=this.#trace[i];cursor=r.event;const changes=r.changes.filter(c=>c.start<=actor&&actor<c.end);if(changes.length)rows.push({...r,changes})}
  return {model:this.#model.id,actor,boundary:this.#cursor,rows:structuredClone(rows),next:i===this.#trace.length?null:cursor,complete:i===this.#trace.length,scanned:i-lo};
 }
 // Persist the profile/boundary, not a second authoritative state. Rebuild
 // against a restored world and verify the exact configuration on rebind.
 checkpoint(){this.#ready();return {version:1,world:this.#world.id,profile:this.#model.profile,eventCount:this.#cursor,time:this.#world.time,projectionDigest:this.#digest.toString(16).padStart(16,"0")}}
 verifyCheckpoint(s){this.#ready();if(!s||s.version!==1||s.world!==this.#world.id||s.profile!==this.#model.profile||s.eventCount!==this.#cursor||s.time!==this.#world.time||s.projectionDigest!==this.#digest.toString(16).padStart(16,"0"))throw Error("Incompatible persistent model checkpoint");return this}
 stats(){return {cursor:this.#cursor,scanned:this.#work,traceEvents:this.#trace.length,fields:[...this.#rows].sort(([a],[b])=>cmp(a,b)).map(([id,rs])=>({id,segments:rs.length,explicitIdentities:count(rs)}))}}
}
export {PersistentModelState};
