// Generic, read-only allocation of competing opportunities over exact
// identity intervals and shared finite capacity. Scores are projected,
// not evidence of private mental states or permission to commit effects.
import {stratifiedRanges,selectExact} from "./selection.mjs";
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const order=(a,b)=>a.start<b.start?-1:a.start>b.start?1:0;
function intersect(a,b){const out=[];let i=0,j=0;while(i<a.length&&j<b.length){const x=a[i],y=b[j],start=max(x.start,y.start),end=min(x.end,y.end);if(start<end)out.push({...x,start,end});if(x.end<=y.end)i++;else j++}return out}
function union(rs){const out=[];for(const r of [...rs].sort(order)){const last=out.at(-1);if(last&&last.end>=r.start)last.end=max(last.end,r.end);else out.push({start:r.start,end:r.end})}return out}
function validateRanges(rs){if(!Array.isArray(rs))throw Error("Invalid opportunity ranges");const sorted=[...rs].sort(order);let end=0n;for(const r of sorted){if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<end||r.end<=r.start)throw Error("Invalid opportunity ranges");end=r.end}return sorted}
function allocateOpportunities({candidates,capacities,seed=""}){
 if(!Array.isArray(candidates)||candidates.length>4096||!(capacities instanceof Map))throw Error("Invalid opportunity competition");
 const remaining=new Map(capacities),used=[],ids=new Set();
 for(const [k,n] of remaining)if(typeof k!=="string"||!k||typeof n!=="bigint"||n<0n)throw Error("Invalid shared capacity");
 const prepared=candidates.map(c=>{
  if(typeof c.id!=="string"||!c.id||ids.has(c.id)||typeof c.maximum!=="bigint"||c.maximum<0n||typeof c.project!=="function"||typeof c.weight!=="number"||!Number.isFinite(c.weight)||c.weight<=0||!Array.isArray(c.claims))throw Error("Invalid opportunity candidate");
  ids.add(c.id);const claims=new Set();
  for(const q of c.claims){if(!remaining.has(q.key)||claims.has(q.key)||typeof q.perEntity!=="bigint"||q.perEntity<=0n||q.partial!==undefined&&typeof q.partial!=="boolean")throw Error("Invalid capacity claim");claims.add(q.key)}
  return {...c,ranges:validateRanges(c.ranges)};
 });
 let reserved=[];
 function assess(c,usedRanges){
  const excluded=intersect(c.ranges,usedRanges),available=selectExact(c.ranges,excluded).rest;
  let n=min(size(available),c.maximum);
  for(const q of c.claims){const balance=remaining.get(q.key);n=min(n,q.partial?(balance+q.perEntity-1n)/q.perEntity:balance/q.perEntity)}
  if(!n)return {available,n,debits:[],projection:null,score:null,reason:"capacity-or-participants"};
  const debits=c.claims.map(q=>({key:q.key,amount:min(remaining.get(q.key),n*q.perEntity)}));
  const projection=c.project({count:n,debits,balances:new Map(remaining),ranges:available});const score=projection?.eligible?projection.score*c.weight:null;
  if(score!==null&&(!Number.isFinite(score)||score<=0))throw Error("Invalid projected score");
  return {available,n,debits,projection,score,reason:score===null?"force-policy":null};
 }
 // Greedy rank with a fresh projection after any earlier allocation.
 // Ties are deterministic; no per-person enumeration or invented pairing.
 const initial=prepared.map(c=>({c,preview:assess(c,[])}));
 const ranked=initial.sort((a,b)=>(b.preview.score??-Infinity)-(a.preview.score??-Infinity)||a.c.id.localeCompare(b.c.id));
 const decisions=[];
 for(const {c,preview} of ranked){
  const x=assess(c,reserved),ranges=x.score===null?[]:selectExact(x.available,stratifiedRanges(x.available,x.n,{seed:seed+":"+c.id})).selected;
  if(ranges.length){reserved=union([...reserved,...ranges]);for(const d of x.debits)remaining.set(d.key,remaining.get(d.key)-d.amount)}
  const allocated=size(ranges);
  const row={id:c.id,eligibleCount:size(c.ranges),maximum:c.maximum,initialCount:preview.n,initialScore:preview.score,allocated,score:x.score,reason:x.reason,projection:x.projection,debits:allocated?x.debits:[],ranges};
  decisions.push(row);if(allocated)used.push(row);
 }
 return {allocations:used,decisions,remaining};
}
function overlapCount(a,b){return size(intersect(validateRanges(a),validateRanges(b)))}
export {allocateOpportunities,overlapCount};
