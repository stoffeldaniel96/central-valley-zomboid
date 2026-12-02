// Generic exact-range obligation cycle: opening roster, matching committed
// fulfillment evidence, deadline classification. No inferred intention,
// private awareness, guilt, or reason for nonfulfillment.
import {selectExact} from "./selection.mjs";
const count=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const token=v=>typeof v==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(v)&&!["constructor","prototype","__proto__"].includes(v);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid obligation contract")};
function union(rs){const out=[];for(const r of [...rs].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)){if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start)throw Error("Invalid obligation ranges");const p=out.at(-1);if(p&&p.end>=r.start){if(r.end>p.end)p.end=r.end}else out.push({start:r.start,end:r.end})}return out}
function intersect(a,b){let i=0,j=0;const out=[];while(i<a.length&&j<b.length){const x=a[i],y=b[j],start=x.start>y.start?x.start:y.start,end=x.end<y.end?x.end:y.end;if(start<end)out.push({start,end});if(x.end<=y.end)i++;else j++}return out}
function normalizeObligations(raw,places){
 plain(raw,["version","policies"]);if(raw.version!==1||!Array.isArray(raw.policies)||!raw.policies.length||raw.policies.length>32)throw Error("Invalid obligation policies");
 const ids=new Set();
 return {version:1,policies:raw.policies.map(p=>{
  plain(p,["id","purpose","role","deadlineOffset"]);
  const sites=places.filter(s=>s.purpose===p.purpose);
  // Current provider supplies staff attendance as authoritative fulfillment.
  if(!token(p.id)||ids.has(p.id)||p.role!=="staff"||!sites.length||!Number.isSafeInteger(p.deadlineOffset)||p.deadlineOffset<1||sites.some(s=>s.start+p.deadlineOffset>s.end))throw Error("Invalid obligation binding or deadline");
  ids.add(p.id);return {id:p.id,purpose:p.purpose,role:p.role,deadlineOffset:p.deadlineOffset};
 }).sort((a,b)=>a.id.localeCompare(b.id))};
}
class ObligationCycles{
 #pending=new Map();
 open({id,place,at,due,ranges}){
  const key=JSON.stringify([id,place]);
  if(this.#pending.has(key)||!token(id)||!token(place)||typeof at!=="bigint"||typeof due!=="bigint"||due<=at)throw Error("Invalid obligation opening");
  const roster=union(ranges);if(!roster.length)return;
  this.#pending.set(key,{id,place,at,due,roster,fulfilled:[],causes:[]});
 }
 credit({place,eventId,at,ranges}){
  if(!Number.isSafeInteger(eventId)||eventId<1)throw Error("Invalid fulfillment cause");
  const actual=union(ranges);
  for(const p of this.#pending.values())if(p.place===place&&at>=p.at&&at<=p.due){
   const eligible=intersect(p.roster,actual);if(!eligible.length)continue;
   p.fulfilled=union([...p.fulfilled,...eligible]);if(!p.causes.includes(eventId))p.causes.push(eventId);
  }
 }
 settle(time,{living}){
  const result=[];
  for(const [key,p] of this.#pending){
   if(p.due>time)continue;if(p.due!==time)throw Error("Missed obligation deadline");
   const alive=intersect(p.roster,union(living(p.roster))),fulfilled=intersect(p.fulfilled,alive),missed=selectExact(alive,fulfilled).rest,cancelled=selectExact(p.roster,alive).rest;
   if(count(fulfilled)+count(missed)+count(cancelled)!==count(p.roster))throw Error("Obligation accounting mismatch");
   result.push({...p,fulfilled,missed,cancelled});this.#pending.delete(key);
  }return result;
 }
 checkpoint(){return structuredClone([...this.#pending.values()])}
 restore(rows,{time,eventCount,policies,places,identityLimit}){
  if(!Array.isArray(rows)||rows.length>2048)throw Error("Invalid obligation checkpoint");const next=new Map();
  for(const p of rows){
   plain(p,["id","place","at","due","roster","fulfilled","causes"]);const key=JSON.stringify([p.id,p.place]),policy=policies.find(x=>x.id===p.id),site=places.find(x=>x.id===p.place);
   if(!policy||!site||site.purpose!==policy.purpose||next.has(key)||typeof p.at!=="bigint"||typeof p.due!=="bigint"||p.at<0n||p.at>time||p.due<=time||p.due-p.at!==BigInt(policy.deadlineOffset)||!Array.isArray(p.causes)||new Set(p.causes).size!==p.causes.length||p.causes.some(c=>!Number.isSafeInteger(c)||c<1||c>eventCount))throw Error("Invalid obligation checkpoint cycle");
   const roster=union(p.roster),fulfilled=union(p.fulfilled);if(!roster.length||roster.some(r=>r.end>identityLimit)||count(intersect(roster,fulfilled))!==count(fulfilled))throw Error("Invalid obligation checkpoint identities");
   next.set(key,{...p,roster,fulfilled,causes:[...p.causes]});
  }this.#pending=next;return this;
 }
}
export {normalizeObligations,ObligationCycles};
