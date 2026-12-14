// Shared authority-side situated affordance readers. These are not actor
// beliefs, semantic recognition, permission, or an execution dispatcher.
// Providers bind requirements to an actually local affordance; arbitrary
// remote conditions must never be exposed as perceived information.
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200;
const nat=x=>typeof x==="bigint"&&x>=0n;
const eligibleStates=["susceptible","resistant","incubating"];
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort((a,b)=>a-b);
function normalizeConditions(requirements){
 if(!Array.isArray(requirements)||requirements.length>64)throw Error("Invalid situated requirements");
 const seen=new Set();
 return requirements.map(r=>{
  if(!r||Object.keys(r).length!==3||!token(r.region)||!token(r.id)||typeof r.value!=="boolean")throw Error("Invalid situated requirement");
  const key=JSON.stringify([r.region,r.id]);if(seen.has(key))throw Error("Duplicate situated requirement");seen.add(key);
  return {region:r.region,id:r.id,value:r.value};
 });
}
function inspectConditions(world,requirements,before=null){
 if(before!==null&&(!Number.isSafeInteger(before)||before<1||before>world.eventCount+1))throw Error("Invalid situated history boundary");
 const checks=normalizeConditions(requirements).map(r=>({...r,actual:before===null?world.condition(r.region,r.id):world.conditionBefore(r.region,r.id,before)}));
 return {available:checks.every(r=>r.actual?.value===r.value),checks,causes:links(checks.map(r=>r.actual?.lastEvent))};
}
// Inspect only a provider-bound local affordance, not an arbitrary remote
// candidate. No condition reads occur before presence is established.
function inspectSituatedAffordance(world,{actor,region,requirements=[],states=eligibleStates,visible=true,expectedRevision=world.revision}){
 if(world.revision!==expectedRevision)throw Error("Stale situated affordance boundary");
 if(!nat(actor)||actor>=world.total||!token(region)||!Array.isArray(states)||!states.length||states.some(s=>!token(s))||typeof visible!=="boolean")throw Error("Invalid situated affordance query");
 const p=world.locate(actor);
 if(p.template!=="human"||!states.includes(p.state)||p.region!==region||!visible)return {available:false,local:false,checks:[],causes:[]};
 return {local:true,...inspectConditions(world,requirements)};
}
// Binary changes are actual discontinuities even when restored. Return a
// witnessed change, not a fictional exact time of first failure.
function conditionDiscontinuities(world,requirements,opening,before){
 if(!Number.isSafeInteger(opening)||opening<1||!Number.isSafeInteger(before)||before<=opening||before>world.eventCount+1)throw Error("Invalid situated continuity boundary");
 const start=inspectConditions(world,requirements,opening),end=inspectConditions(world,requirements,before);
 if(!start.available||end.checks.some(r=>r.actual===null))throw Error("Invalid situated opening");
 return links(end.checks.map(r=>r.actual.lastEvent>opening?r.actual.lastEvent:null));
}
export {inspectConditions,inspectSituatedAffordance,conditionDiscontinuities};
