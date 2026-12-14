// Direct single-market approaches. A forecast includes both legs and
// any credited shift. Actual expenditure follows committed events only.
import {installEffortRecovery} from "./effort-activation.mjs";
function townDailyLife({leg=1n,shift=2n,restDuration=2n,restRecovery=5n,restEvery=4n,weight=0.4,initial=null,immediateInterruptions=true,strandedReturns=true,cargoReturns=strandedReturns},capacity){
 const positive=x=>typeof x==="bigint"&&x>0n;
 if(![leg,shift,restDuration,restRecovery,restEvery,capacity].every(positive)||restDuration>999999n||
    typeof cargoReturns!=="boolean"||cargoReturns&&!strandedReturns||typeof strandedReturns!=="boolean"||typeof immediateInterruptions!=="boolean"||!Number.isFinite(weight)||weight<=0||initial!==null&&(typeof initial!=="bigint"||initial<0n||initial>capacity))throw Error("Invalid town daily effort policy");
 const roundTrip=2n*leg;
 return {
  immediateInterruptions,strandedReturns,cargoReturns,
  profile(actor){return {actor,initial:initial??capacity,capacity,restDuration,restRecovery:restRecovery>capacity?capacity:restRecovery,scheduled:{leg,shift}}},
  motivation(base){
   const m=structuredClone(base);
   m.forces.push({id:"recover",metric:"energy",channel:"energy",unit:"ratio",lower:1,scale:1});
   m.activation.push({force:"recover",above:0});
   m.tradeoff.channelWeights.energy=weight;
   if(strandedReturns){m.forces.push({id:"return-home",metric:"atHome",channel:"home",unit:"ratio",lower:1,scale:1});m.activation.push({force:"return-home",above:0});m.tradeoff.channelWeights.home=2;}
   return m;
  },
  price(graph,alternatives,balance){
   graph.initial.effort=balance.available;
   graph.metrics.energy={quantity:"effort",unit:"ratio",scale:balance.capacity};
   const kinds=new Map(alternatives.map(x=>[graph.roots[x.owner],x.context.kind]));
   for(const action of graph.actions){
    const kind=kinds.get(action.id);
    // The hypothetical purchase following pay also needs a round trip.
    if(kind==="rest"||!kind&&!action.delta.food)continue;
    const cost=kind==="return"?leg:roundTrip+(kind==="employment"?shift:0n);
    action.minimum.effort=cost;action.delta.effort=-cost;
   }
  },
  install({scheduler,ledger,commitments,competition,layout,seed}){
   installEffortRecovery(scheduler,{ledger,commitments,competition,homes:layout.homes.map(h=>({actor:h.actor,region:h.home})),
    priority:11,first:1n,every:restEvery,seed,immediateInterruptions});
  }
 };
}
export {townDailyLife};
