// Persistent household membership is a derived, immutable partition of
// original residence + age memberships. It is not a second owner index.
// Rank windows encode all households without creating 24k MacroWorld groups.
import {homeGroup} from "./local-activity.mjs";
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const max=(a,b)=>a>b?a:b,min=(a,b)=>a<b?a:b;
function intersect(a,b){const out=[];let i=0,j=0;while(i<a.length&&j<b.length){const x=a[i],y=b[j],start=max(x.start,y.start),end=min(x.end,y.end);if(start<end)out.push({start,end});if(x.end<=y.end)i++;else j++}return out}
function slice(rs,start,end){let offset=0n;const result=[];for(const r of rs){const next=offset+r.end-r.start,a=max(start,offset),b=min(end,next);if(a<b)result.push({start:r.start+a-offset,end:r.start+b-offset});if(next>=end)break;offset=next}return result}
function rank(rs,id){let n=0n;for(const r of rs){if(id>=r.start&&id<r.end)return n+id-r.start;n+=r.end-r.start}return null}
const cut=(n,groups,index)=>index*(n/groups)+min(index,n%groups);
function bucket(n,groups,rank){const base=n/groups,extra=n%groups,limit=extra*(base+1n);return rank<limit?rank/(base+1n):extra+(rank-limit)/base}
class HouseholdIndex{
 #world;#homes=new Map();
 constructor(world,data){
  this.#world=world;
  for(const c of data.localActivity??[])if(c.version===2)for(const id of c.homes){
   const d=data.regions.find(r=>r.id===id).demographics,members=world.groupMembers(homeGroup(c,id)),adults=intersect(members,world.groupMembers("geography.adults")),minors=intersect(members,world.groupMembers("geography.minors")),a=size(adults),m=size(minors),gq=d.groupQuarters,h=d.occupiedHousing;
   if(a+m!==size(members)||gq>a+m||h>a+m-gq||!h)throw Error("Invalid household controls");
   // Assign group quarters from adults first, reserving an adult for each
   // household where possible. No inferred kinship or marriage relations.
   const ga=min(gq,a>h?a-h:0n),gm=gq-ga;if(gm>m)throw Error("Insufficient household adults or group quarters");
   const na=a-ga,nm=m-gm;if(na<h)throw Error("Household pilot needs one adult per household");
   this.#homes.set(id,{id,city:c.city,source:c.source,h,ga,gm,na,nm,adults,minors});
  }
 }
 controls(home){const h=this.#homes.get(home);return h?{households:h.h,householdPopulation:h.na+h.nm,groupQuarters:h.ga+h.gm,source:h.source}:null}
 #members(h,index){return [...slice(h.adults,h.ga+cut(h.na,h.h,index),h.ga+cut(h.na,h.h,index+1n)),...slice(h.minors,h.gm+cut(h.nm,h.h,index),h.gm+cut(h.nm,h.h,index+1n))].sort((a,b)=>a.start<b.start?-1:1)}
 locate(id){
  for(const h of this.#homes.values()){
   const a=rank(h.adults,id),m=a===null?rank(h.minors,id):null;if(a===null&&m===null)continue;
   if(a!==null&&a<h.ga||m!==null&&m<h.gm)return {home:h.id,kind:"group-quarters",id:h.id+".gq",source:h.source,groupQuartersPopulation:h.ga+h.gm};
   const index=a!==null?bucket(h.na,h.h,a-h.ga):bucket(h.nm,h.h,m-h.gm);return this.household(h.id,index);
  }return null
 }
 household(home,index){
  const h=this.#homes.get(home);if(!h||typeof index!=="bigint"||index<0n||index>=h.h)throw Error("Unknown household");
  const ranges=this.#members(h,index),count=size(ranges);if(count>100n)throw Error("Household detail exceeds bound");
  const members=[];for(const r of ranges)for(let id=r.start;id<r.end;id++)members.push({...this.#world.locate(id),age:rank(h.adults,id)!==null?"adult":"minor"});
  return {home,kind:"household",id:home+".hh."+index,index,source:h.source,count,atHome:members.filter(m=>m.region===home).length,members};
 }
 page(home,after=0n,limit=20){
  const h=this.#homes.get(home);if(!h||after<0n||after>h.h||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error("Invalid household page");
  const end=min(h.h,after+BigInt(limit)),households=[];
  for(let i=after;i<end;i++)households.push(this.household(home,i));
  return {home,...this.controls(home),households,next:end,complete:end===h.h};
 }
}
export {HouseholdIndex};
