import { performance } from "node:perf_hooks";
import { createBenchmarkWorld } from "./heterogeneous.mjs";
import { HistoricalArchive } from "./history.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

const config={};
for(const arg of process.argv.slice(2)){
  const m=/^--(regions|pairs|scale|seed|ticks|budget)=(\d+)$/.exec(arg);
  if(!m)throw Error("Unknown argument: "+arg);
  config[m[1]]=Number(m[2]);
}
const now=()=>performance.now();
const memory=()=>{global.gc?.();const {rss,heapUsed,heapTotal}=process.memoryUsage();return {rss,heapUsed,heapTotal}};
const assert=(v,m)=>{if(!v)throw Error(m)};
const startMemory=memory(),start=now();
const {world,scheduler,config:c}=createBenchmarkWorld(config);
const buildMs=now()-start;
const sites=Array.from({length:c.regions},(_,i)=>({id:"records-"+i,region:"r"+String(i).padStart(6,"0"),medium:"benchmark-record",portable:true}));
const hooks=sites.flatMap(s=>[
  {id:s.id+":stock",kind:"inventory-record",facet:"resource",site:s.id},
  {id:s.id+":participant",kind:"participant-record",facet:"participant",site:s.id}
]);
hooks.push({id:"logical-transition",kind:"transition-trace",facet:"effect",match:{kind:"transition"}});
const contractStart=now();world.bindHistoryContract({sites,hooks});
const archive=new HistoricalArchive({world,...world.historyContract(),isSettled:()=>{const n=scheduler.next();return !n||n.at>world.time}});
const contractMs=now()-contractStart,memoryBuilt=memory();
let advanceMs=0,archiveMs=0,maxStageMs=0,stages=0,calls=0;
for(let target=Math.min(c.ticks,12);;target=Math.min(c.ticks,target+12)){
  let r,t=now();
  do{r=scheduler.advance(target,{budget:c.budget});calls++;if(calls>1000000)throw Error("Nonconvergent benchmark")}while(!r.complete);
  advanceMs+=now()-t;t=now();archive.sync();
  const elapsed=now()-t;archiveMs+=elapsed;maxStageMs=Math.max(maxStageMs,elapsed);stages++;
  if(target===c.ticks)break;
}
const generation=archive.stats(),memoryIndexed=memory();
assert(generation.events===world.eventCount,"History cursor mismatch");
assert(generation.hookCandidates<generation.events*generation.hooks,"Local hook index did not exclude inactive regions");
const querySites=[sites[0].id,sites[2*c.pairs-1].id];
let queryCount=0;
const queryStart=now();
for(const site of querySites){
  let p,after=0,expectedRevision;
  do{
    p=archive.available({site,after,limit:64,expectedRevision});
    for(const r of p.residue){
      assert(r.availability.site===site,"Unexpected current site");
      assert(archive.trace({site,id:r.id}).occurrence.eventId===r.eventId,"Residue provenance mismatch");
    }
    queryCount+=p.residue.length;after=p.next;expectedRevision=p.revision;
  }while(!p.complete);
}
const queryMs=now()-queryStart;
const first=archive.available({site:sites[0].id,limit:100}).residue;
const mutateStart=now();
for(const r of first)world.commitResidueChange({id:r.id,expectedRevision:world.revision,action:"move",toSite:sites[1].id,reason:"Explicit benchmark record transfer"});
const mutationMs=now()-mutateStart,mutationSyncStart=now();archive.sync();
const mutationSyncMs=now()-mutationSyncStart;
assert(first.every(r=>archive.residueState(r.id).availability.site===sites[1].id),"Record transfer failed");
assert(first.every(r=>archive.trace({site:sites[0].id,id:r.id}).residue.site===sites[0].id),"Historical origin changed");
const finalStats=archive.stats(),memoryMutated=memory();
const cpStart=now(),checkpoint=encodeCheckpoint(world.checkpoint()),checkpointMs=now()-cpStart;
const restoredStart=now(),restored=MacroWorld.fromCheckpoint(decodeCheckpoint(checkpoint)),restoreWorldMs=now()-restoredStart;
const replayStart=now(),replay=new HistoricalArchive({world:restored,...restored.historyContract()});replay.sync();
const replayMs=now()-replayStart;
assert(encodeCheckpoint(replay.stats())===encodeCheckpoint(finalStats),"Archive replay mismatch");
for(const site of [sites[0].id,sites[1].id,...querySites]){
  assert(encodeCheckpoint(replay.discover({site,limit:64}))===encodeCheckpoint(archive.discover({site,limit:64})),"Historical replay mismatch");
  assert(encodeCheckpoint(replay.available({site,limit:64}))===encodeCheckpoint(archive.available({site,limit:64})),"Availability replay mismatch");
}
console.log(JSON.stringify({
  environment:{node:process.version,platform:process.platform,arch:process.arch,explicitGc:typeof global.gc==="function",peakRssKiB:process.resourceUsage().maxRSS},
  config:c,represented:String(world.total),stages,calls,generation,finalStats,
  measurements:{buildMs,contractMs,advanceMs,archiveMs,maxStageMs,queryMs,queryCount,mutationMs,mutationSyncMs,mutations:first.length,checkpointBytes:Buffer.byteLength(checkpoint),checkpointMs,restoreWorldMs,replayMs},
  memory:{start:startMemory,built:memoryBuilt,indexed:memoryIndexed,mutated:memoryMutated,replayed:memory()}
},null,2));
