// Persistent observed need history is not pantry stock, future supply,
// or a physiological reserve. Absent/unobserved periods do not imply relief.
const empty=()=>({event:null,at:null,observedPeriods:0n,required:0n,allocated:0n,shortfall:0n,shortfallStreak:0n,lastRequired:null,lastAllocated:null});
const nat=n=>typeof n==="bigint"&&n>=0n;
function advanceObservedNeed(prior,{event,at,required,allocated}){
 const p=prior??empty();
 if(!Number.isSafeInteger(event)||event<=0||p.event!==null&&event<=p.event||!nat(at)||p.at!==null&&at<p.at||
    !nat(required)||required===0n||!nat(allocated)||allocated>required)throw Error("Invalid observed need boundary");
 const missing=required-allocated;
 return {event,at,observedPeriods:p.observedPeriods+1n,required:p.required+required,allocated:p.allocated+allocated,
  shortfall:p.shortfall+missing,shortfallStreak:missing>0n?p.shortfallStreak+1n:0n,lastRequired:required,lastAllocated:allocated};
}
// A capped *additional* preparedness valuation from repeated observed
// shortfall. This changes hypothetical value, not actual historical relief.
// The same stock and acquisition delta are represented on a separate metric.
const pressureCap=4n,pressureWeight=8;
function foodPreparednessDelta(foodDelta,shortfallStreak){
 if(typeof foodDelta!=="bigint"||!nat(shortfallStreak))throw Error("Invalid food preparedness delta");
 const streak=shortfallStreak<pressureCap?shortfallStreak:pressureCap;
 return foodDelta*streak;
}
function applyObservedFoodPressure(graph,need,target){
 if(!nat(target)||target===0n||!nat(need.shortfallStreak)||!nat(graph.initial.food))throw Error("Invalid food preparedness projection");
 const streak=need.shortfallStreak<pressureCap?need.shortfallStreak:pressureCap;
 graph.initial.foodNeedStreak=need.shortfallStreak;
 graph.initial.foodNeedSource=BigInt(need.event??0);
 graph.initial.foodPreparedness=(pressureCap-streak)*target+graph.initial.food*streak;
 graph.metrics.foodPreparedness={quantity:"foodPreparedness",unit:"ratio",scale:pressureCap*target};
 for(const a of graph.actions)if(a.delta.food)a.delta.foodPreparedness=foodPreparednessDelta(a.delta.food,need.shortfallStreak);
 return graph;
}
export {empty as emptyObservedNeed,advanceObservedNeed,applyObservedFoodPressure,foodPreparednessDelta,pressureCap,pressureWeight};
