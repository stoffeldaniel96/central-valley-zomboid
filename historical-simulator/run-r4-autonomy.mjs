// Optional local diagnostic. No machine-dependent pass threshold.
import {performance} from "node:perf_hooks";
import {runR4Reference,integratedScenarios,workReturnScenarios,shoppingScenarios,continuationScenarios,routeSlackScenarios,earningsUseScenarios,remoteEarningsScenarios,readinessScenarios,collectionScenarios,legacyScenarios,scenarios} from "./r4-autonomy.mjs";
const args=process.argv.slice(2),days=args.length?Number(args[0]):8,selection=args[1]??"all";
if(args.length>2||!Number.isSafeInteger(days)||days<8||days>28||!["all","provisioning-pair","work-return-pair","shopping-window-pair","provisioning-continuation-pair","route-slack-pair","earnings-use-pair","remote-earnings-pair","readiness-pair","payment-collection-pair",...scenarios].includes(selection))throw Error("Usage: node historical-simulator/run-r4-autonomy.mjs [8-28 days] [all|ordinary|substitute|mixed|provisioning|provisioning-moderate|provisioning-pair|work-return-control|work-return-enabled|work-return-pair|shopping-window-control|shopping-window-enabled|shopping-window-pair|provisioning-continuation-control|provisioning-continuation-enabled|provisioning-continuation-pair|route-slack-control|route-slack-enabled|route-slack-pair|earnings-use-control|earnings-use-enabled|earnings-use-pair|remote-earnings-control|remote-earnings-enabled|remote-earnings-pair|readiness-control|readiness-enabled|readiness-pair|payment-collection-control|payment-collection-enabled|payment-collection-pair]");
const results=[];
for(const scenario of selection==="all"?legacyScenarios:selection==="provisioning-pair"?integratedScenarios:selection==="work-return-pair"?workReturnScenarios:selection==="shopping-window-pair"?shoppingScenarios:selection==="provisioning-continuation-pair"?continuationScenarios:selection==="route-slack-pair"?routeSlackScenarios:selection==="earnings-use-pair"?earningsUseScenarios:selection==="remote-earnings-pair"?remoteEarningsScenarios:selection==="readiness-pair"?readinessScenarios:selection==="payment-collection-pair"?collectionScenarios:[selection]){
 const start=performance.now();
 console.error(`[R4] ${scenario}: starting ${days}-day full comparison`);
 const result=runR4Reference({scenario,days,onProgress:({phase,day})=>{
  const detail=phase==="day"?`day ${day}/${days} verified`:phase==="audit"?"auditing both histories":"complete";
  console.error(`[R4] ${scenario}: ${detail} (${((performance.now()-start)/1000).toFixed(1)}s)`);
 }});
 results.push({...result,elapsedMs:Math.round(performance.now()-start),rssMiB:Math.round(process.memoryUsage().rss/1048576)});
}
console.log(JSON.stringify({version:1,kind:"r4-autonomy-reference",status:"passed",acceptanceScope:"structural replay and reference scenario assertions",economicLiveness:results.map(r=>({scenario:r.scenario,classification:r.liveness.classification,warnings:r.liveness.warnings})),results},(_,v)=>typeof v==="bigint"?String(v):v,2));
