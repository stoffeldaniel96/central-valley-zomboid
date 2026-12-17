// Optional hypothetical opportunity to keep an obligation. Calendar
// intervals are not reservations, observed outcomes, or physical quantities.
const nat=x=>typeof x==="bigint"&&x>=0n;
const eid=x=>Number.isSafeInteger(x)&&x>0;
const record=x=>x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,ks)=>record(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const quantity="dutyOpportunity";
function anticipationOpening(calendar){
 const n=BigInt(calendar.windows.length);
 return {value:n||1n,scale:n?2n*n:1n};
}
function normalizeAnticipation(calendar,graph,limits){
 if(!exact(calendar,["version","at","windows","fulfills"])||calendar.version!==1||!nat(calendar.at)||
    !Array.isArray(calendar.windows)||calendar.windows.length>64||!record(calendar.fulfills))throw Error("Invalid commitment anticipation");
 const seen=new Set();let prior=null;
 for(const w of calendar.windows){
  if(!exact(w,["agreement","start","due"])||!eid(w.agreement)||seen.has(w.agreement)||!nat(w.start)||
     !nat(w.due)||w.start<calendar.at||w.start>=calendar.at+BigInt(limits.horizonTicks)||w.due<=w.start||
     prior&&(prior.start>w.start||prior.start===w.start&&prior.agreement>=w.agreement))throw Error("Invalid anticipated duty window");
  seen.add(w.agreement);prior=w;
 }
 const actions=new Map(graph.actions.map(a=>[a.id,a]));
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
function advanceAnticipation(calendar,after,action,elapsed){
 if(!calendar)return;
 const from=calendar.at+BigInt(elapsed),to=from+BigInt(action.ticks);
 for(const w of calendar.windows){
  if(w.start<from||w.start>=to)continue;
  after[quantity]+=calendar.fulfills[action.id]===w.agreement&&to>=w.due?1n:-1n;
 }
 if(after[quantity]<0n)throw Error("Invalid anticipated duty balance");
}
export {attachAnticipation,normalizeAnticipation,advanceAnticipation};
