// Generic sparse, exact-identity temporal measurement state. Values are
// integer millionths of a ratio. Time is applied lazily, not tick-by-tick.
// An implicit initial trajectory exists for every in-scope identity.
import {linearValue} from "./model-temporal.mjs";
const UNIT=1000000n;
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const clamp=n=>max(0n,min(UNIT,n));
const id=v=>typeof v==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(v)&&!["constructor","prototype","__proto__"].includes(v);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid temporal force contract")};
const integer=(v,lo,hi)=>{if(!Number.isSafeInteger(v)||v<lo||v>hi)throw Error("Invalid temporal force quantity");return v};
const order=(a,b)=>a.start<b.start?-1:a.start>b.start?1:0;
function ranges(rs){if(!Array.isArray(rs))throw Error("Invalid temporal ranges");let end=0n;return [...rs].sort(order).map(r=>{if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<end||r.end<=r.start)throw Error("Invalid temporal ranges");end=r.end;return {start:r.start,end:r.end}})}
function normalizeTemporal(raw){
 plain(raw,["version","fields"]);if(raw.version!==1||!Array.isArray(raw.fields)||!raw.fields.length||raw.fields.length>32)throw Error("Invalid temporal force fields");
 const seen=new Set();
 return {version:1,fields:raw.fields.map(f=>{
  plain(f,["id","initial","driftPerTick","feedback"]);if(!id(f.id)||seen.has(f.id)||!Array.isArray(f.feedback)||!f.feedback.length||f.feedback.length>32)throw Error("Invalid temporal force field");seen.add(f.id);
  const keys=new Set(),feedback=f.feedback.map(b=>{
   plain(b,["kind","mechanism","rolePrefix","delta"]);const key=JSON.stringify([b.kind,b.mechanism,b.rolePrefix]);
   if(!["activity","interaction","transfer","resource-flow","transition"].includes(b.kind)||!id(b.mechanism)||typeof b.rolePrefix!=="string"||!b.rolePrefix||b.rolePrefix.length>128||keys.has(key))throw Error("Invalid temporal feedback selector");keys.add(key);
   return {kind:b.kind,mechanism:b.mechanism,rolePrefix:b.rolePrefix,delta:integer(b.delta,-1000000,1000000)};
  });
  return {id:f.id,initial:integer(f.initial,0,1000000),driftPerTick:integer(f.driftPerTick,-1000000,1000000),feedback};
 }).sort((a,b)=>a.id.localeCompare(b.id))};
}
class TemporalMeasurements{
 #defs;#rows=new Map();#lastEvent=0;#lastAt=0n;#limit;
 constructor(raw,{identityLimit}={}){
  this.#defs=normalizeTemporal(raw);
  if(typeof identityLimit!=="bigint"||identityLimit<=0n)throw Error("Invalid temporal identity limit");this.#limit=identityLimit;
  for(const f of this.#defs.fields)this.#rows.set(f.id,[]);
 }
 #def(id){const f=this.#defs.fields.find(f=>f.id===id);if(!f)throw Error("Unknown temporal measurement "+id);return f}
 #value(f,value,at,time){if(typeof time!=="bigint"||time<at)throw Error("Invalid temporal observation time");return linearValue(value,time-at,BigInt(f.driftPerTick),0n,UNIT)}
 #initial(f,time){return this.#value(f,BigInt(f.initial),0n,time)}
 #pieces(f,rs,time){
  const out=[],rows=this.#rows.get(f.id);let j=0;
  for(const r of ranges(rs)){
   if(r.end>this.#limit)throw Error("Temporal identity outside namespace");
   let at=r.start;while(j<rows.length&&rows[j].end<=at)j++;
   while(at<r.end){
    const s=rows[j];
    if(!s||s.start>=r.end){out.push({start:at,end:r.end,value:this.#initial(f,time)});break}
    if(s.start>at){const end=min(s.start,r.end);out.push({start:at,end,value:this.#initial(f,time)});at=end;continue}
    const end=min(r.end,s.end);out.push({start:at,end,value:this.#value(f,s.value,s.at,time)});at=end;if(at===s.end)j++;
   }
  }
  return out;
 }
 // Exact joint measurement cohorts; preserve world range metadata.
 partition(fields,rs,time,{maxGroups=128}={}){
  if(!Array.isArray(fields)||!fields.length||new Set(fields).size!==fields.length||fields.length>32)throw Error("Invalid temporal partition fields");
  integer(maxGroups,1,4096);const defs=[...fields].sort().map(id=>this.#def(id));
  const checked=ranges(rs),source=[...rs].sort(order),streams=defs.map(f=>this.#pieces(f,checked,time)),positions=defs.map(()=>0),groups=new Map();
  for(const r of source){
   let start=r.start;
   while(start<r.end){
    let end=r.end;const values=[];
    for(let i=0;i<streams.length;i++){
     const stream=streams[i];while(positions[i]<stream.length&&stream[positions[i]].end<=start)positions[i]++;
     const p=stream[positions[i]];if(!p||p.start>start||p.end<=start)throw Error("Uncovered temporal partition");
     end=min(end,p.end);values.push(Number(p.value));
    }
    const key=JSON.stringify(values);let group=groups.get(key);
    if(!group){
     if(groups.size>=maxGroups)throw Error("Temporal decision cohort limit exceeded");
     group={key,values:Object.fromEntries(defs.map((f,i)=>[f.id,values[i]/Number(UNIT)])),count:0n,ranges:[]};groups.set(key,group);
    }
    group.ranges.push({...r,start,end});group.count+=end-start;start=end;
   }
  }
  return [...groups.values()].sort((a,b)=>a.key.localeCompare(b.key));
 }
 measure(field,rs,time){
  const f=this.#def(field),pieces=this.#pieces(f,rs,time),count=size(pieces);
  if(!count)return {count:0n,value:null,min:null,max:null};
  let total=0n,lo=UNIT,hi=0n;for(const p of pieces){total+=(p.end-p.start)*p.value;lo=min(lo,p.value);hi=max(hi,p.value)}
  return {count,value:Number(total/count)/Number(UNIT),min:Number(lo)/Number(UNIT),max:Number(hi)/Number(UNIT)};
 }
 project(field,rs,time,delta){
  const f=this.#def(field),pieces=this.#pieces(f,rs,time),count=size(pieces);integer(delta,-1000000,1000000);
  if(!count)return {count:0n,current:null,after:null};
  let before=0n,after=0n;for(const p of pieces){const n=p.end-p.start;before+=n*p.value;after+=n*clamp(p.value+BigInt(delta))}
  return {count,current:Number(before/count)/Number(UNIT),after:Number(after/count)/Number(UNIT)};
 }
 #change(f,rs,time,delta){
  const selected=ranges(rs),pieces=this.#pieces(f,selected,time),old=this.#rows.get(f.id),keep=[];let j=0;
  for(const r of old){
   let at=r.start;while(j<selected.length&&selected[j].end<=at)j++;
   let k=j;while(k<selected.length&&selected[k].start<r.end){const s=selected[k];if(s.start>at)keep.push({...r,start:at,end:min(s.start,r.end)});at=max(at,s.end);if(at>=r.end)break;k++}
   if(at<r.end)keep.push({...r,start:at});
  }
  // Materialize only deviations from the implicit trajectory. Rebase
  // surviving records at this time, merging equivalent adjacent spans.
  const updated=pieces.map(p=>({...p,value:clamp(p.value+BigInt(delta)),at:time}));
  const initial=this.#initial(f,time),merged=[];
  for(const r of [...keep,...updated].sort(order)){
   const value=this.#value(f,r.value,r.at,time);if(value===initial)continue;
   const last=merged.at(-1);if(last&&last.end>r.start)throw Error("Overlapping temporal state");
   if(last&&last.end===r.start&&last.value===value)last.end=r.end;else merged.push({start:r.start,end:r.end,value,at:time});
  }
  this.#rows.set(f.id,merged);
 }
 consume(occurrence){
  const o=occurrence;
  if(!Number.isSafeInteger(o.eventId)||o.eventId<=this.#lastEvent||typeof o.at!=="bigint"||o.at<this.#lastAt)throw Error("Temporal feedback must follow committed history order");
  // Validate and collect matching role ranges before changing state.
  const changes=[];
  for(const f of this.#defs.fields)for(const b of f.feedback){
   if(b.kind!==o.kind||b.mechanism!==o.mechanism.id)continue;
   const rs=ranges(o.roles.filter(r=>r.key.startsWith(b.rolePrefix)).flatMap(r=>r.ranges));
   if(rs.some(r=>r.end>this.#limit))throw Error("Temporal identity outside namespace");
   if(rs.length&&b.delta)changes.push({f,rs,delta:b.delta});
  }
  for(const c of changes)this.#change(c.f,c.rs,o.at,c.delta);
  this.#lastEvent=o.eventId;this.#lastAt=o.at;
  return changes.length;
 }
 checkpoint(){return {version:1,lastEvent:this.#lastEvent,lastAt:this.#lastAt,fields:[...this.#rows].map(([id,rows])=>({id,rows:rows.map(r=>({...r}))}))}}
 restore(s,{time,eventCount}){
  plain(s,["version","lastEvent","lastAt","fields"]);if(s.version!==1||!Number.isSafeInteger(s.lastEvent)||s.lastEvent<0||s.lastEvent>eventCount||typeof s.lastAt!=="bigint"||s.lastAt<0n||s.lastAt>time||!Array.isArray(s.fields)||s.fields.length!==this.#defs.fields.length)throw Error("Invalid temporal checkpoint");
  const next=new Map();
  for(const f of s.fields){plain(f,["id","rows"]);this.#def(f.id);if(next.has(f.id)||!Array.isArray(f.rows))throw Error("Invalid temporal checkpoint field");
   let end=0n;const rows=f.rows.map(r=>{plain(r,["start","end","value","at"]);if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<end||r.end<=r.start||r.end>this.#limit||typeof r.value!=="bigint"||r.value<0n||r.value>UNIT||typeof r.at!=="bigint"||r.at<0n||r.at>s.lastAt)throw Error("Invalid temporal checkpoint range");end=r.end;return {...r}});next.set(f.id,rows)
  }
  this.#rows=next;this.#lastEvent=s.lastEvent;this.#lastAt=s.lastAt;return this;
 }
 stats(){return {lastEvent:this.#lastEvent,lastAt:this.#lastAt,fields:[...this.#rows].map(([id,rs])=>({id,segments:rs.length,explicitIdentities:size(rs)}))}}
}
export {normalizeTemporal,TemporalMeasurements};
