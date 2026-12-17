// A departure is an intention. Only its scheduled provider can actually
// acquire the person, start travel or settle work.
import {normalizeMotivation} from "./motivation-template.mjs";
import {compileInstrumental} from "./instrumental-opportunities.mjs";
const departure="he.activity.departure-intent",restIntent="he.activity.rest-intent";
const scheduled=operation=>operation===departure||operation===restIntent;
function departureIntent(configuration,operation=departure){
 return {id:operation,version:1,configuration,
  execute:()=>({status:"pending-admission",effect:null}),
  verify:({actor,id,at,input,result})=>input.actor===actor&&input.owner===id&&input.at===at&&(input.context?.kind==="rest")===(operation===restIntent)&&
   typeof input.duration==="bigint"&&input.duration>0n&&result.status==="pending-admission"&&result.effect===null};
}
function departureChoices(graph,alternatives,resources){
 const actions=new Map((graph?.actions??[]).map(a=>[a.id,a]));
 return alternatives.map(x=>{
  const root=actions.get(graph?.roots?.[x.owner]);
  if(x.weight!==1||!root||BigInt(root.ticks)!==x.duration||(root.delta?.time??0n)!==-x.duration)throw Error("Individual activity root must bind its full commitment duration");
  return {id:x.owner,costs:Object.fromEntries(resources.map(k=>[k,(root.delta?.[k]??0n)<0n?-root.delta[k]:0n]))};
 });
}
function merge(a,b){
 if(Object.keys(a).some(k=>Object.hasOwn(b,k)))throw Error("Conflicting individual projection bindings");
 return {...a,...b};
}
// Use one clock, discount, search budget and force comparison. Each adapter
// may affect only its own quantities. No implicit continuation from an
// inspection to a wage, purchase or any other departure.
function combineActivityChoices(physical,cognitive,duration,sharedEffort=false){
 if(!cognitive?.choices.length)return physical;
 const a=physical.graph,b=cognitive.graph,p=physical.motivation,c=normalizeMotivation(cognitive.motivation);
 compileInstrumental(a,physical.limits);
 compileInstrumental(b,cognitive.limits);
 // Implicit channel policies veto negative steps. Mixing them with
 // explicit weights would silently change that contract.
 if(!p.tradeoff.channelWeights||!c.tradeoff.channelWeights)throw Error("Joint activity requires explicit channel weights");
 const channels=new Set(p.forces.map(f=>f.channel));
 if(c.forces.some(f=>channels.has(f.channel)||!Object.hasOwn(b.metrics,f.metric))||
    p.forces.some(f=>!Object.hasOwn(a.metrics,f.metric))||a.actions.some(x=>!x.requires.length&&!Object.values(a.roots).includes(x.id))||
    duration>BigInt(physical.limits.horizonTicks))throw Error("Incompatible joint activity model");
 // A shared ledger is the sole exception to disjoint resource names.
 // The physical graph owns the common reserve force and opening balance.
 const extra={...b.initial};
 if(sharedEffort){
  if(a.initial.effort!==extra.effort||!physical.resources.includes("effort")||!cognitive.resources.includes("effort")||
     b.actions.some(x=>!(x.minimum.effort>0n)||x.delta.effort!==-x.minimum.effort))throw Error("Inconsistent shared effort projection");
  delete extra.effort;
 }
 const initial=merge(a.initial,extra);
 const timed=b.actions.map(x=>({...x,ticks:Number(duration),minimum:{...x.minimum,time:duration},delta:{...x.delta,time:-duration}}));
 const graph={initial,metrics:merge(a.metrics,b.metrics),roots:merge(a.roots,b.roots),actions:[...a.actions,...timed],...(a.calendar===undefined?{}:{calendar:a.calendar})};
 const tradeoff=Object.fromEntries(["channelWeights","maxPressure"].map(k=>[k,merge(p.tradeoff[k]??{},c.tradeoff[k]??{})]));
 const motivation={version:1,id:"joint.activity",forces:[...p.forces,...c.forces],activation:[...p.activation,...c.activation],tradeoff};
 return {...physical,subject:{...physical.subject,tags:["scope:activity-choice","scope:individual-choice"]},
  opening:{...physical.opening,quantities:initial},resources:[...physical.resources,...cognitive.resources.filter(k=>!sharedEffort||k!=="effort")],
  motivation,graph,choices:[...physical.choices,...cognitive.choices.map(x=>({...x,costs:{...x.costs,time:duration}}))]};
}
export {departure,restIntent,scheduled,departureIntent,departureChoices,combineActivityChoices};
