// Bounded exact decision admission from compressed role-paired contacts.
// Unselected contacts remain objective modeled contacts, not refusals.
import {stratifiedRanges} from "./selection.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
function discoverEncounterActors(world,{eventId,profiles,excluded=[],limit}){
 if(!Number.isSafeInteger(limit)||limit<0||limit>4096||!Array.isArray(excluded)||excluded.length>4096||!Array.isArray(profiles)||profiles.length>64)throw Error("Invalid cohort discovery boundary");
 const e=world.events(eventId-1,1)[0],p=e?.evidence?.spatialEncounter;
 if(e?.interactionId!=="reference.spatial-encounter.v2"||p?.version!==2||e.at!==world.time)return {eligible:0n,actors:[]};
 const omit=[...new Set(excluded)].sort(cmp),ranges=[];
 for(const [i,role] of p.context.roles.entries()){
  if(role.template!=="human"||p.context.roles[1-i].template!=="human"||!profiles.some(x=>x.role===role.id&&x.group===role.group&&x.requests.length))continue;
  let j=0;for(const r of e.participants[i].ranges){let start=r.start;while(j<omit.length&&omit[j]<start)j++;while(j<omit.length&&omit[j]<r.end){const id=omit[j++];if(start<id)ranges.push({start,end:id});start=id+1n}if(start<r.end)ranges.push({start,end:r.end})}
 }
 const eligible=size(ranges),count=eligible<BigInt(limit)?eligible:BigInt(limit);
 const selected=stratifiedRanges(ranges,count,{seed:JSON.stringify([world.id,eventId,String(e.at),"cohort-exchange-v1"])}),actors=[];
 for(const r of selected)for(let id=r.start;id<r.end;id++)actors.push(id);
 return {eligible,actors};
}
export {discoverEncounterActors};
