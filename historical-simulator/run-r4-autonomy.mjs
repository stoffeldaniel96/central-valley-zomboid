// Optional local diagnostic. No machine-dependent pass threshold.
import {performance} from "node:perf_hooks";
import {runR4Reference} from "./r4-autonomy.mjs";
const args=process.argv.slice(2),days=args.length?Number(args[0]):8;
if(args.length>1||!Number.isSafeInteger(days)||days<8||days>28)throw Error("Usage: node historical-simulator/run-r4-autonomy.mjs [8-28 days]");
const results=[];
for(const scenario of ["ordinary","substitute"]){
 const start=performance.now(),result=runR4Reference({scenario,days});
 results.push({...result,elapsedMs:Math.round(performance.now()-start),rssMiB:Math.round(process.memoryUsage().rss/1048576)});
}
console.log(JSON.stringify({version:1,kind:"r4-autonomy-reference",status:"passed",acceptanceScope:"structural replay and reference scenario assertions",economicLiveness:results.map(r=>({scenario:r.scenario,classification:r.liveness.classification,warnings:r.liveness.warnings})),results},(_,v)=>typeof v==="bigint"?String(v):v,2));
