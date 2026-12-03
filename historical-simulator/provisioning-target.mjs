// Deterministic, bounded household provisioning requirements. Requirements
// are scenario-authored, not inferred nutritional facts or legal obligations.
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid household provisioning contract")};
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const exact=x=>{if(typeof x==="bigint")return x;if(typeof x==="string"&&/^(0|[1-9][0-9]*)$/.test(x))return BigInt(x);if(Number.isSafeInteger(x))return BigInt(x);throw Error("Provisioning quantities must be exact integers")};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const key=(age,state)=>JSON.stringify([age,state]);
function normalizeRequirements(raw){
 plain(raw,["version","source","unit","horizonPeriods","periodTicks","rates"]);
 const horizonPeriods=exact(raw.horizonPeriods),periodTicks=exact(raw.periodTicks);
 if(raw.version!==1||!token(raw.source)||!token(raw.unit)||horizonPeriods<1n||horizonPeriods>3650n||periodTicks<1n||!Array.isArray(raw.rates)||!raw.rates.length||raw.rates.length>128)throw Error("Invalid household requirements");
 const seen=new Set(),rates=raw.rates.map(x=>{
  plain(x,["age","state","perPeriod"]);const perPeriod=exact(x.perPeriod),k=key(x.age,x.state);
  if(!["adult","minor"].includes(x.age)||!token(x.state)||perPeriod<0n||seen.has(k))throw Error("Invalid household requirement rate");
  seen.add(k);return {age:x.age,state:x.state,perPeriod};
 }).sort((a,b)=>cmp(key(a.age,a.state),key(b.age,b.state)));
 return {version:1,source:raw.source,unit:raw.unit,horizonPeriods,periodTicks,rates};
}
function deriveProvisionTarget(raw){
 plain(raw,["version","household","buyer","merchant","delivery","requirements","members","membershipEvent"]);
 plain(raw.household,["home","index"]);plain(raw.delivery,["region","stock"]);
 const index=exact(raw.household.index),buyer=exact(raw.buyer),requirements=normalizeRequirements(raw.requirements);
 if(raw.version!==1||!token(raw.household.home)||index<0n||buyer<0n||!token(raw.merchant)||!token(raw.delivery.region)||!token(raw.delivery.stock)||!Array.isArray(raw.members)||raw.members.length>100||!(raw.membershipEvent===null||Number.isSafeInteger(raw.membershipEvent)&&raw.membershipEvent>0))throw Error("Invalid household provisioning snapshot");
 const seen=new Set(),members=raw.members.map(m=>{
  plain(m,["ordinal","age","state","region"]);const ordinal=exact(m.ordinal);
  if(ordinal<0n||seen.has(ordinal)||!["adult","minor"].includes(m.age)||!token(m.state)||!token(m.region))throw Error("Invalid household provisioning member");
  seen.add(ordinal);return {ordinal,age:m.age,state:m.state,region:m.region};
 }).sort((a,b)=>cmp(a.ordinal,b.ordinal));
 if(!members.some(m=>m.ordinal===buyer&&m.age==="adult"))throw Error("Provisioning buyer must be a current adult household member");
 const rates=new Map(requirements.rates.map(x=>[key(x.age,x.state),x.perPeriod])),rows=members.map(m=>{
  const perPeriod=rates.get(key(m.age,m.state))??null;
  return {...m,present:m.region===raw.delivery.region,perPeriod,target:perPeriod===null?null:perPeriod*requirements.horizonPeriods};
 });
 const unresolved=rows.filter(m=>m.target===null).map(m=>m.ordinal),knownTarget=rows.reduce((n,m)=>n+(m.target??0n),0n);
 const snapshot={version:1,household:{home:raw.household.home,index},buyer,merchant:raw.merchant,delivery:{region:raw.delivery.region,stock:raw.delivery.stock},requirements,members,membershipEvent:raw.membershipEvent};
 return {snapshot,rows,unresolved,knownTarget,target:unresolved.length?null:knownTarget,complete:!unresolved.length};
}
export {normalizeRequirements,deriveProvisionTarget};
