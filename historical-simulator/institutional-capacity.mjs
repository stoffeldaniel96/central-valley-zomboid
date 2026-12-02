// Institutional state is explicit accounting capacity, not money or
// physical inventory. Transfers between readiness and impairment conserve
// a fixed million-point budget; authoritative history owns both stocks.
const SCALE=1000000n;
const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const count=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const token=v=>typeof v==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(v)&&!["constructor","prototype","__proto__"].includes(v);
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid institutional contract")};
const integer=(x,min,max)=>{if(!Number.isSafeInteger(x)||x<min||x>max)throw Error("Invalid institutional quantity");return x};
function normalizeInstitutions(raw,{places,obligations,commerce}){
 plain(raw,["version","policies"]);if(raw.version!==1||!Array.isArray(raw.policies)||!raw.policies.length||raw.policies.length>32||!obligations)throw Error("Invalid institutional policies");
 const ids=new Set(),targets=new Set();
 return {version:1,policies:raw.policies.map(p=>{
  plain(p,["id","obligation","initial","minimumThroughput","feedback","channels"]);
  const duty=obligations.policies.find(o=>o.id===p.obligation),sites=places.filter(s=>s.purpose===duty?.purpose);
  if(!token(p.id)||ids.has(p.id)||!duty||!sites.length||!Array.isArray(p.channels)||!p.channels.length||new Set(p.channels).size!==p.channels.length)throw Error("Invalid institutional policy binding");
  ids.add(p.id);
  for(const channel of p.channels){
   if(channel==="checkout"?sites.some(s=>s.purpose!==commerce.destinationPurpose):channel==="encounter"?sites.some(s=>s.visitorStart===null||s.purpose===commerce.destinationPurpose||!["school","recreation","retail"].includes(s.purpose)):true)throw Error("Unsupported institutional service channel");
   for(const s of sites){const key=JSON.stringify([s.id,channel]);if(targets.has(key))throw Error("Duplicate institutional capacity binding");targets.add(key)}
  }
  plain(p.feedback,["fulfilled","missed","cancelled"]);
  return {id:p.id,obligation:p.obligation,initial:integer(p.initial,0,1000000),minimumThroughput:integer(p.minimumThroughput,0,1000000),feedback:Object.fromEntries(["fulfilled","missed","cancelled"].map(k=>[k,integer(p.feedback[k]??0,-1000000,1000000)])),channels:[...p.channels].sort()};
 }).sort((a,b)=>a.id.localeCompare(b.id))};
}
const stockIds=p=>({ready:"institution."+p.id+".ready",impaired:"institution."+p.id+".impaired"});
function sitePolicies(c,site){const duty=c.coordination?.obligations?.policies??[];return (c.coordination?.institutions?.policies??[]).filter(p=>duty.some(d=>d.id===p.obligation&&d.purpose===site.purpose))}
function initializeInstitutions(w,c){
 for(const site of c.places)for(const p of sitePolicies(c,site)){
  const ids=stockIds(p);
  w.defineResource({region:site.id,id:ids.ready,unit:"capacity-point",amount:BigInt(p.initial)});
  w.defineResource({region:site.id,id:ids.impaired,unit:"capacity-point",amount:SCALE-BigInt(p.initial)});
 }
}
function readInstitution(w,site,p){
 const ids=stockIds(p),ready=w.resource(site.id,ids.ready)?.amount,impaired=w.resource(site.id,ids.impaired)?.amount;
 if(typeof ready!=="bigint"||typeof impaired!=="bigint"||ready+impaired!==SCALE)throw Error("Institutional capacity ledger mismatch");
 return {id:p.id,place:site.id,ready,impaired,throughput:max(ready,BigInt(p.minimumThroughput)),channels:p.channels,lastEvent:w.resourceLastEvent(site.id,ids.ready)};
}
function serviceCapacity(w,c,site,channel,base){
 const policy=sitePolicies(c,site).find(p=>p.channels.includes(channel));
 if(!policy)return {capacity:base};
 const state=readInstitution(w,site,policy);
 return {capacity:base*state.throughput/SCALE,institution:{...state,baseCapacity:base},causes:state.lastEvent===null?[]:[state.lastEvent]};
}
function settleInstitution(w,c,cycle,assessmentIds){
 const site=c.places.find(s=>s.id===cycle.place);
 if(!site)throw Error("Unknown institutional place");
 const roster=count(cycle.roster),outcomes=Object.fromEntries(["fulfilled","missed","cancelled"].map(k=>[k,count(cycle[k])]));
 if(!roster||Object.values(outcomes).reduce((a,b)=>a+b,0n)!==roster)throw Error("Invalid institutional outcome roster");
 // Read and verify the actual committed assessments, not just a caller's
 // description of the deadline. Each assessment is scoped to this cycle.
 const seen=new Set(),verified={fulfilled:0n,missed:0n,cancelled:0n};
 for(const id of assessmentIds){
  const e=w.events(id-1,1)[0],proof=e?.evidence;
  if(seen.has(id)||!e?.assessment||proof?.obligation!==cycle.id||proof.place!==site.id||proof.openedAt!==cycle.at||proof.deadline!==cycle.due||!Object.hasOwn(verified,proof.status))throw Error("Invalid institutional assessment evidence");
  seen.add(id);verified[proof.status]+=e.count;
 }
 if(Object.keys(outcomes).some(k=>outcomes[k]!==verified[k]))throw Error("Institutional assessment counts mismatch");
 for(const p of sitePolicies(c,site).filter(p=>p.obligation===cycle.id)){
  const state=readInstitution(w,site,p),ids=stockIds(p),delta=Object.keys(outcomes).reduce((n,k)=>n+outcomes[k]*BigInt(p.feedback[k]),0n)/roster;
  const next=max(0n,min(SCALE,state.ready+delta)),change=next-state.ready;
  if(!change)continue;
  const line=(id,amount)=>({region:site.id,id,unit:"capacity-point",amount});
  w.commitResourceFlow({expectedRevision:w.revision,flowId:"institution."+p.id+".adjust",kind:"production",inputs:[line(change>0n?ids.impaired:ids.ready,change>0n?change:-change)],outputs:[line(change>0n?ids.ready:ids.impaired,change>0n?change:-change)],reason:"Reclassify institutional service capacity after deadline assessment",causes:assessmentIds,evidence:{classification:"conserved administrative capacity accounting; not physical stock",institution:p.id,place:site.id,obligation:cycle.id,openedAt:cycle.at,deadline:cycle.due,roster,outcomes,before:state.ready,after:next,delta:change,configuredDelta:delta}});
 }
}
export {normalizeInstitutions,initializeInstitutions,readInstitution,sitePolicies,serviceCapacity,settleInstitution};
