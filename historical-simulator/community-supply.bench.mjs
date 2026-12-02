import { performance } from "node:perf_hooks";
import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { LaborCalendar } from "./labor-calendar.mjs";
import { CommunitySupply } from "./community-supply.mjs";
const sites=Number(process.argv[2]??128),ticks=Number(process.argv[3]??60),population=1000;
if(!Number.isSafeInteger(sites)||sites<2||!Number.isSafeInteger(ticks)||ticks<1)throw Error("Invalid benchmark");
const begin=performance.now(),w=new MacroWorld({id:"many-area-supply",count:sites*population}),regions=Array.from({length:sites},(_,i)=>"district."+i);
w.partition("world",regions.map(id=>({id,count:population})));
w.defineGroup({id:"staff",members:regions.flatMap(r=>{const x=[...w.ranges(r)][0];return [{start:x.start,end:x.start+100n}]})});
const scheduler=new ActivationScheduler({world:w}),labor=new LaborCalendar(w),supply=new CommunitySupply({world:w,labor});
for(const region of regions){
 for(const [id,amount] of [["raw-material",4],["goods",0],["spent",0]])w.defineResource({region,id,unit:"q",amount});
 supply.add({region,group:"staff",states:["living"],rawCap:8,renewal:4,recipes:[{id:"goods",target:4,limit:4}]});
}
supply.install(scheduler);
scheduler.register({id:"demand",execute:({activation,time,schedule})=>{const region=activation.payload,n=w.resource(region,"goods").amount;if(n)w.commitResourceFlow({expectedRevision:w.revision,kind:"production",flowId:"demand",inputs:[{region,id:"goods",unit:"q",amount:n}],outputs:[{region,id:"spent",unit:"q",amount:n}],reason:"Benchmark demand"});schedule("demand",{key:region,at:time+1n,priority:0,payload:region})}});
for(const region of regions)scheduler.schedule("demand",{key:region,at:1n,priority:0,payload:region});
const initMs=performance.now()-begin,start=performance.now();let activations=0,units=0;
while(true){const r=scheduler.advance(BigInt(ticks),{budget:2048});activations+=r.activations;units+=r.units;if(r.complete)break}
const elapsedMs=performance.now()-start,spent=regions.reduce((n,r)=>n+w.resource(r,"spent").amount,0n);
if(spent!==BigInt(sites*ticks*4)||w.total!==BigInt(sites*population))throw Error("Many-area continuity failed");
console.log(JSON.stringify({workload:"many-area-community-supply",sites,ticks,population:sites*population,workers:sites*100,spent:String(spent),events:w.eventCount,activations,units,initMs,elapsedMs,rssMiB:process.memoryUsage().rss/1048576,peakRssMiB:process.resourceUsage().maxRSS/1024}));
