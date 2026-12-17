// Optional hypothetical opportunity to keep an obligation. Calendar
// intervals are not reservations, observed outcomes, or physical quantities.
const nat=x=>typeof x==="bigint"&&x>=0n;
const eid=x=>Number.isSafeInteger(x)&&x>0;
const record=x=>x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,ks)=>record(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const quantity="dutyOpportunity";
const region=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
function anticipationOpening(calendar){
 const n=BigInt(calendar.windows.length);
 return {value:n||1n,scale:n?2n*n:1n};
}
function normalizeAnticipation(calendar,graph,limits){
 const geographic=calendar?.version===2;
 if(!exact(calendar,["version","at","windows","fulfills",...(geographic?["origin","arrivals"]:[])])||(!geographic&&calendar.version!==1)||!nat(calendar.at)||
    !Array.isArray(calendar.windows)||calendar.windows.length>64||!record(calendar.fulfills))throw Error("Invalid commitment anticipation");
 const seen=new Set();let prior=null;
 for(const w of calendar.windows){
  if(!exact(w,["agreement","start","due",...(geographic?["workplace","travel"]:[])])||!eid(w.agreement)||seen.has(w.agreement)||!nat(w.start)||
     !nat(w.due)||w.start<calendar.at||w.start>=calendar.at+BigInt(limits.horizonTicks)||w.due<=w.start||
     prior&&(prior.start>w.start||prior.start===w.start&&prior.agreement>=w.agreement))throw Error("Invalid anticipated duty window");
  if(geographic&&(!region(w.workplace)||!record(w.travel)||Object.keys(w.travel).length>128||
     Object.entries(w.travel).some(([from,ticks])=>!region(from)||from===w.workplace||!nat(ticks)||ticks===0n||ticks>BigInt(limits.horizonTicks))))throw Error("Invalid anticipated route slack");
  seen.add(w.agreement);prior=w;
 }
 const actions=new Map(graph.actions.map(a=>[a.id,a]));
 if(geographic&&(!region(calendar.origin)||!record(calendar.arrivals)||Object.entries(calendar.arrivals).some(([id,to])=>!actions.has(id)||!region(to))))throw Error("Invalid anticipated arrival binding");
 for(const [id,agreement] of Object.entries(calendar.fulfills)){
  if(!actions.has(id)||!seen.has(agreement))throw Error("Invalid anticipated fulfillment binding");
 }
 const opening=anticipationOpening(calendar),metric=graph.metrics[quantity];
 if(graph.initial[quantity]!==opening.value||!exact(metric,["quantity","unit","scale"])||metric.quantity!==quantity||metric.unit!=="ratio"||metric.scale!==opening.scale||
   graph.actions.some(a=>Object.hasOwn(a.minimum,quantity)||Object.hasOwn(a.delta,quantity)))throw Error("Invalid commitment anticipation metric");
 return structuredClone(calendar);
}
function attachAnticipation(graph,calendar){
 if(Object.hasOwn(graph,"calendar")||Object.hasOwn(graph.initial,quantity)||Object.hasOwn(graph.metrics,quantity))throw Error("Duplicate commitment anticipation");
 const {value,scale}=anticipationOpening(calendar);
 return {...graph,initial:{...graph.initial,[quantity]:value},metrics:{...graph.metrics,[quantity]:{quantity,unit:"ratio",scale}},calendar};
}
// Each start boundary is encountered at most once along the hypothetical
// elapsed-time path. An activity ending exactly at start is not a conflict;
// actual same-tick admission/release order remains an authority concern.
function advanceAnticipation(calendar,after,action,elapsed,position=null){
 if(!calendar)return;
 const from=calendar.at+BigInt(elapsed),to=from+BigInt(action.ticks);
 if(calendar.version===2){
  // Locations and resolved windows are branch-local, not physical quantities.
  const arrived=Object.hasOwn(calendar.arrivals,action.id),location=arrived?calendar.arrivals[action.id]:position.location,
   resolved=new Set(position.resolved);
  for(const w of calendar.windows){
   if(resolved.has(w.agreement))continue;
   const fulfills=calendar.fulfills[action.id]===w.agreement&&from<=w.start&&to>=w.due;
   if(fulfills){after[quantity]++;resolved.add(w.agreement);continue;}
   const lead=Object.hasOwn(w.travel,location)?w.travel[location]:null;
   // A movement completing at start is too late for this reference's
   // local admission. Earlier stationary release still preserves it.
   if(w.start<to||location!==w.workplace&&lead!==null&&to+lead>=w.start||
      to===w.start&&(arrived||location!==w.workplace)){
    after[quantity]--;resolved.add(w.agreement);
   }
  }
  if(after[quantity]<0n)throw Error("Invalid anticipated duty balance");
  return {location,resolved};
 }
 for(const w of calendar.windows){
  if(w.start<from||w.start>=to)continue;
  after[quantity]+=calendar.fulfills[action.id]===w.agreement&&to>=w.due?1n:-1n;
 }
 if(after[quantity]<0n)throw Error("Invalid anticipated duty balance");
}
export {attachAnticipation,normalizeAnticipation,advanceAnticipation};
