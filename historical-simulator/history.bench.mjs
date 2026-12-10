import { performance } from "node:perf_hooks";
import { createBenchmarkWorld } from "./heterogeneous.mjs";
import { HistoricalArchive } from "./history.mjs";
import { MacroWorld } from "./macro-world.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { mkdtemp, readdir, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeCheckpointGeneration, writeCheckpointGenerationFromParts, readCheckpointGeneration, restoreCheckpointGenerationPaged } from "./checkpoint-segments.node.mjs";
import { NodeHistoryPageStore } from "./history-page-store.node.mjs";

const config={};let segmented=false,archivePageRows=256,compact=false,external=false,streamed=false,pagedRestore=false,persistenceOnly=false;
for(const arg of process.argv.slice(2)){
  if(arg==="--segmented"){segmented=true;continue}
  if(arg==="--streamed"){segmented=true;streamed=true;continue}
  if(arg==="--paged-restore"){pagedRestore=true;continue}
  if(arg==="--persistence-only"){persistenceOnly=true;continue}
  if(arg==="--compact"){compact=true;continue}
  if(arg==="--external"){external=true;continue}
  const pageOption=/^--archive-page-rows=(\d+)$/.exec(arg);
  if(pageOption){archivePageRows=Number(pageOption[1]);if(!Number.isSafeInteger(archivePageRows)||archivePageRows<1||archivePageRows>100000)throw Error("Invalid archive page rows");continue}
  const m=/^--(regions|pairs|scale|seed|ticks|budget)=(\d+)$/.exec(arg);
  if(!m)throw Error("Unknown argument: "+arg);
  config[m[1]]=Number(m[2]);
}
const now=()=>performance.now();
const memory=()=>{global.gc?.();const {rss,heapUsed,heapTotal}=process.memoryUsage();return {rss,heapUsed,heapTotal}};
const assert=(v,m)=>{if(!v)throw Error(m)};
if(compact&&external)throw Error("Choose --compact or --external");
if((pagedRestore||persistenceOnly)&&!segmented)throw Error("Paged restore and persistence-only require segmented storage");
if(persistenceOnly&&!pagedRestore)throw Error("Persistence-only requires paged restore");
const storageRoot=segmented||external?await mkdtemp(join(tmpdir(),"he-history-bench-")):null;
const stream=storageRoot&&join(storageRoot,"run");
async function sumFiles(dir){
  let bytes=0;const names=await readdir(dir);
  for(const name of names)bytes+=(await stat(join(dir,name))).size;
  return {files:names.length,bytes};
}
async function saveGeneration(world,expectedGeneration){
  let t=now();const cp=streamed?world.checkpointParts():world.checkpoint(),captureMs=now()-t;t=now();
  const write=streamed?writeCheckpointGenerationFromParts:writeCheckpointGeneration;
  const {directory,...saved}=await write(stream,cp,{expectedGeneration,pageRows:archivePageRows});
  const saveMs=now()-t;
  const objects=await sumFiles(join(storageRoot,"historical-checkpoint-segments-v1"));
  const manifests=await sumFiles(stream);
  return {...saved,captureMs,saveMs,objects,manifests,storedBytes:objects.bytes+manifests.bytes,memory:memory()};
}
try{
const pageStore=external?new NodeHistoryPageStore(storageRoot):null;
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
let compactMs=0,compactedPages=0;
const stageSamples=[];
function compactWorld(){
  if(!compact&&!external)return;
  const t=now();let result;
  do{result=external?world.archiveHistory({store:pageStore,budget:16}):world.compactHistory({budget:16});compactedPages+=result.pages}while(!result.complete);
  world.clearHistoryCache();compactMs+=now()-t;
}
for(let target=Math.min(c.ticks,12);;target=Math.min(c.ticks,target+12)){
  let r,t=now();
  do{r=scheduler.advance(target,{budget:c.budget});calls++;if(calls>1000000)throw Error("Nonconvergent benchmark")}while(!r.complete);
  advanceMs+=now()-t;t=now();archive.sync();
  const elapsed=now()-t;archiveMs+=elapsed;maxStageMs=Math.max(maxStageMs,elapsed);stages++;
  compactWorld();
  // Sample retained heap periodically, not on each simulation tick.
  if(persistenceOnly&&(stages===1||stages%10===0||target===c.ticks)){
    const h=world.historyStorageStats(),stats=archive.stats();
    stageSamples.push({tick:target,events:stats.events,residue:stats.residue,
      externalPages:h.events.externalPages+h.changes.externalPages,
      residentEncodedCodeUnits:h.events.encodedCodeUnits+h.changes.encodedCodeUnits,memory:memory()});
  }
  if(target===c.ticks)break;
}
const generation=archive.stats(),memoryIndexed=memory();
const initialStorage=segmented?await saveGeneration(world,0):null;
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
compactWorld();
const finalStats=archive.stats(),memoryMutated=memory();
const runtimeHistory=world.historyStorageStats(),externalAtMutation=pageStore?.stats();
let checkpoint,checkpointMs,restoreWorldMs,replayMs;
if(!persistenceOnly){
const cpStart=now();checkpoint=encodeCheckpoint(world.checkpoint());checkpointMs=now()-cpStart;
const restoredStart=now(),restored=MacroWorld.fromCheckpoint(decodeCheckpoint(checkpoint));restoreWorldMs=now()-restoredStart;
const replayStart=now(),replay=new HistoricalArchive({world:restored,...restored.historyContract()});replay.sync();
replayMs=now()-replayStart;
assert(encodeCheckpoint(replay.stats())===encodeCheckpoint(finalStats),"Archive replay mismatch");
for(const site of [sites[0].id,sites[1].id,...querySites]){
  assert(encodeCheckpoint(replay.discover({site,limit:64}))===encodeCheckpoint(archive.discover({site,limit:64})),"Historical replay mismatch");
  assert(encodeCheckpoint(replay.available({site,limit:64}))===encodeCheckpoint(archive.available({site,limit:64})),"Availability replay mismatch");
}

}
let segmentedStorage;
if(segmented){
  const incremental=await saveGeneration(world,1),unchanged=await saveGeneration(world,2);
  assert(unchanged.newSegments===0,"Unchanged checkpoint wrote new objects");
  let t=now(),restored,readMs,restoreWorldMs,pagedRestoreMs,restoredHistory;
  if(pagedRestore){
    const loaded=await restoreCheckpointGenerationPaged(stream,{expectedLatestGeneration:3});
    pagedRestoreMs=now()-t;restored=loaded.world;restoredHistory=restored.historyStorageStats();
    if(checkpoint!==undefined)assert(encodeCheckpoint(restored.checkpoint())===checkpoint,"Paged checkpoint differs from legacy codec");
    else{
      // Bounded exact comparison of state and every journal row.
      const a=world.checkpointParts(),b=restored.checkpointParts();
      assert(encodeCheckpoint(a.state)===encodeCheckpoint(b.state),"Paged state mismatch");
      assert(encodeCheckpoint(a.counts)===encodeCheckpoint(b.counts),"Paged cursor mismatch");
      for(const name of ["events","changes"])for(let at=0;at<a.counts[name];at+=archivePageRows){
        const n=Math.min(archivePageRows,a.counts[name]-at);
        assert(encodeCheckpoint(a.readJournal(name,at,n))===encodeCheckpoint(b.readJournal(name,at,n)),"Paged journal mismatch");
      }
    }
  }else{
    const loaded=await readCheckpointGeneration(stream,{expectedLatestGeneration:3});readMs=now()-t;
    assert(encodeCheckpoint(loaded.checkpoint)===checkpoint,"Segmented checkpoint differs from legacy codec");
    t=now();restored=MacroWorld.fromCheckpoint(loaded.checkpoint);restoreWorldMs=now()-t;
  }
  t=now();const rebuilt=new HistoricalArchive({world:restored,...restored.historyContract()});rebuilt.sync();
  const archiveReplayMs=now()-t;
  assert(encodeCheckpoint(rebuilt.stats())===encodeCheckpoint(finalStats),"Segmented archive replay mismatch");
  for(const site of [sites[0].id,sites[1].id,...querySites]){
    assert(encodeCheckpoint(rebuilt.discover({site,limit:64}))===encodeCheckpoint(archive.discover({site,limit:64})),"Segmented history mismatch");
    assert(encodeCheckpoint(rebuilt.available({site,limit:64}))===encodeCheckpoint(archive.available({site,limit:64})),"Segmented availability mismatch");
  }
  segmentedStorage={streamed,pagedRestore,persistenceOnly,pageRows:archivePageRows,initial:initialStorage,incremental,unchanged,readMs,restoreWorldMs,pagedRestoreMs,restoredHistory,archiveReplayMs,memoryRestored:memory()};
}
console.log(JSON.stringify({
  environment:{node:process.version,platform:process.platform,arch:process.arch,explicitGc:typeof global.gc==="function",peakRssKiB:process.resourceUsage().maxRSS},
  config:c,represented:String(world.total),stages,calls,generation,finalStats,
  measurements:{buildMs,contractMs,advanceMs,archiveMs,maxStageMs,queryMs,queryCount,mutationMs,mutationSyncMs,mutations:first.length,checkpointBytes:checkpoint===undefined?undefined:Buffer.byteLength(checkpoint),checkpointMs,restoreWorldMs,replayMs},
  memory:{start:startMemory,built:memoryBuilt,indexed:memoryIndexed,mutated:memoryMutated,replayed:memory()},
  runtimeHistory:{compact,external,compactMs,compactedPages,afterMutation:runtimeHistory,afterQueries:world.historyStorageStats(),...(external?{externalAtMutation,externalFinal:pageStore.stats(),objects:await sumFiles(join(storageRoot,"historical-checkpoint-segments-v1"))}:{})},
  ...(persistenceOnly?{stageSamples}:{}),
  ...(segmented?{segmentedStorage}:{})
},null,2));
}finally{if(storageRoot)await rm(storageRoot,{recursive:true,force:true})}
