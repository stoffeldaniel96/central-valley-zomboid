// Forecast a recorded negotiating contact, not physical proximity or
// guaranteed access. Input is the observer's retained message history;
// only closed historical anchor windows contribute to an estimate.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
function estimateRecordedContact({actor,counterpart,region,at,encounter,observations,delay,maxAge,prior=null}){
 if(!nat(actor)||!nat(counterpart)||actor===counterpart||typeof region!=="string"||!nat(at)||!nat(delay)||delay===0n||!nat(maxAge)||!Number.isSafeInteger(encounter)||encounter<1||!Array.isArray(observations)||observations.length>64)throw Error("Invalid contact forecast scope");
 if(prior!==null&&(!Number.isSafeInteger(prior.success)||!Number.isSafeInteger(prior.failure)||prior.success<0||prior.failure<0||prior.success+prior.failure<1||prior.success+prior.failure>1000000))throw Error("Invalid contact forecast prior");
 const ticks=new Map([[at,encounter]]);
 for(const o of observations){
  if(!nat(o.sourceAt)||o.sourceAt>at||!Number.isSafeInteger(o.sourceEvent)||o.sourceEvent<1)throw Error("Invalid retained contact observation");
  if(o.counterpart!==counterpart||o.region!==region||o.sourceAt>=at||at-o.sourceAt>maxAge)continue;
  if(o.sourceEvent>=encounter)throw Error("Future contact observation");
  const old=ticks.get(o.sourceAt);if(old===undefined||old>o.sourceEvent)ticks.set(o.sourceAt,o.sourceEvent);
 }
 const anchors=[...ticks].sort(([a],[b])=>cmp(a,b)),windows=[];
 // Use disjoint closed windows, most recent first. Silence in a closed
 // retained-message interval means no recorded negotiating contact, not
 // that the actor definitively could not meet the counterpart.
 let boundary=at+1n;
 for(const [start,event] of [...anchors].reverse()){
  const end=start+delay;
  if(end>at||end>=boundary)continue;
  windows.push({start,end,event,arrivalEvent:ticks.get(end)??null});boundary=start;
 }
 windows.reverse();
 const arrived=windows.filter(w=>w.arrivalEvent!==null).length,missed=windows.length-arrived;
 const yes=arrived+(prior?.success??0),no=missed+(prior?.failure??0);
 return {actor,counterpart,region,asOf:at,delay,arrived,missed,prior:prior?{...prior}:null,probabilityBps:yes+no?Number(10000n*BigInt(yes)/BigInt(yes+no)):null,windows,causes:[...new Set([encounter,...windows.flatMap(w=>[w.event,w.arrivalEvent]).filter(Number.isSafeInteger)])].sort(cmp)};
}
export {estimateRecordedContact};
