// Configured historical availability is not adoption, preference or settlement.
// UTC calendar dates are scenario labels, not the host wall clock.
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid transaction era contract")};
const token=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=200;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const day=86400000;
function date(x){
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||x.startsWith("0000"))throw Error("Invalid scenario calendar date");
 const t=Date.parse(x+"T00:00:00Z");
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==x)throw Error("Invalid scenario calendar date");
 return x;
}
function actor(x){
 if(typeof x==="bigint"&&x>=0n)return x;
 if(typeof x==="string"&&/^(0|[1-9]\d*)$/.test(x)||Number.isSafeInteger(x)&&x>=0)return BigInt(x);
 throw Error("Invalid method enrollment identity");
}
function window(x){
 const from=date(x.from),until=x.until===undefined?null:date(x.until);
 if(until!==null&&until<=from)throw Error("Invalid adoption window");
 return {from,...(until===null?{}:{until})};
}
const active=(w,d)=>w.from<=d&&(w.until===undefined||d<w.until);
function normalizedWindows(rows,key){
 rows.sort((a,b)=>cmp(key(a),key(b))||cmp(a.from,b.from));
 for(let i=1;i<rows.length;i++)if(key(rows[i-1])===key(rows[i])&&(rows[i-1].until===undefined||rows[i-1].until>rows[i].from))throw Error("Overlapping transaction adoption windows");
 return rows;
}
function normalizeEra(raw,units){
 plain(raw,["version","calendar","source","methods","deployments","enrollments"]);
 plain(raw.calendar,["startDate","minutesPerTick"]);
 const startDate=date(raw.calendar.startDate),minutesPerTick=raw.calendar.minutesPerTick;
 if(raw.version!==1||!token(raw.source)||!Number.isSafeInteger(minutesPerTick)||minutesPerTick<1||minutesPerTick>525600||!Array.isArray(raw.methods)||!raw.methods.length||raw.methods.length>256||!Array.isArray(raw.deployments)||raw.deployments.length>100000||!Array.isArray(raw.enrollments)||raw.enrollments.length>100000)throw Error("Invalid transaction era");
 const ids=new Set(),byUnit=new Map(units.map(u=>[u.unit,u]));
 const methods=raw.methods.map(x=>{
  plain(x,["id","form","units","introduced","withdrawn","deployment","senderAccess","recipientAccess","workflow"]);
  const introduced=date(x.introduced),withdrawn=x.withdrawn===undefined?null:date(x.withdrawn);
  if(!token(x.id)||ids.has(x.id)||!["physical","claim"].includes(x.form)||!Array.isArray(x.units)||!x.units.length||new Set(x.units).size!==x.units.length||x.units.some(u=>byUnit.get(u)?.form!==x.form)||withdrawn!==null&&withdrawn<=introduced||!["portable","local"].includes(x.deployment)||!["open","enrolled"].includes(x.senderAccess)||!["open","enrolled"].includes(x.recipientAccess)||!["immediate","deferred"].includes(x.workflow))throw Error("Invalid transaction method");
  ids.add(x.id);return {id:x.id,form:x.form,units:[...x.units].sort(),introduced,...(withdrawn===null?{}:{withdrawn}),deployment:x.deployment,senderAccess:x.senderAccess,recipientAccess:x.recipientAccess,workflow:x.workflow};
 }).sort((a,b)=>cmp(a.id,b.id));
 const byMethod=new Map(methods.map(m=>[m.id,m]));
 const deployments=normalizedWindows(raw.deployments.map(x=>{
  plain(x,["method","region","from","until"]);if(byMethod.get(x.method)?.deployment!=="local"||!token(x.region))throw Error("Invalid local method deployment");
  return {method:x.method,region:x.region,...window(x)};
 }),x=>JSON.stringify([x.method,x.region]));
 const enrollments=normalizedWindows(raw.enrollments.map(x=>{
  plain(x,["method","actor","role","from","until"]);const m=byMethod.get(x.method);
  if(!m||!["sender","recipient"].includes(x.role)||m[x.role+"Access"]!=="enrolled")throw Error("Invalid method enrollment");
  return {method:x.method,actor:actor(x.actor),role:x.role,...window(x)};
 }),x=>JSON.stringify([x.method,String(x.actor),x.role]));
 return {version:1,calendar:{startDate,minutesPerTick},source:raw.source,methods,deployments,enrollments};
}
function scenarioDate(calendar,tick){
 if(typeof tick!=="bigint"||tick<0n)throw Error("Invalid scenario time");
 const ms=BigInt(Date.parse(calendar.startDate+"T00:00:00Z"))+tick*BigInt(calendar.minutesPerTick)*60000n;
 if(ms>BigInt(Date.parse("9999-12-31T23:59:59Z")))throw Error("Scenario calendar exceeds supported dates");
 return new Date(Number(ms)).toISOString().slice(0,10);
}
function assessMethod(era,{method,unit,sender,recipient,region,tick,allowDeferred=false}){
 const m=era.methods.find(x=>x.id===method),at=scenarioDate(era.calendar,tick);
 if(!m||!m.units.includes(unit.unit)||m.form!==unit.form)throw Error("Invalid tender method binding");
 // No occurrence can claim a use of a technology not yet introduced.
 if(at<m.introduced)throw Error("Transaction method not yet introduced");
 if(m.workflow!=="immediate"&&!allowDeferred)throw Error("Deferred workflow requires a clearing contract");
 const deployed=m.deployment==="portable"||era.deployments.some(x=>x.method===m.id&&x.region===region&&active(x,at));
 const enrolled=(id,role)=>m[role+"Access"]==="open"||era.enrollments.some(x=>x.method===m.id&&x.actor===id&&x.role===role&&active(x,at));
 const senderEnrolled=enrolled(sender,"sender"),recipientEnrolled=enrolled(recipient,"recipient"),available=m.withdrawn===undefined||at<m.withdrawn,issues=[];
 if(!available)issues.push("method-withdrawn");
 if(!deployed)issues.push("method-not-deployed");
 if(!senderEnrolled)issues.push("sender-not-enrolled");
 if(!recipientEnrolled)issues.push("recipient-not-enrolled");
 return {method:m.id,date:at,source:era.source,available,deployed,senderEnrolled,recipientEnrolled,issues};
}
export {normalizeEra,scenarioDate,assessMethod};
