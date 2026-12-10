// H8C/D reference diagnostic with actual Node page store and generation
// publication. Combined memory of multiple worlds, not production RSS.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBenchmarkWorld } from "./heterogeneous.mjs";
import { HistoricalArchive } from "./history.mjs";
import { WorkAdmission, LiveSimulationDriver } from "./live-scheduling.mjs";
import { OptionalWorkQueue } from "./optional-work.mjs";
import { HistoryPageService } from "./history-page-service.mjs";
import { AsyncHistoryPageService } from "./async-history-page-service.mjs";
import { CheckpointPublicationService } from "./checkpoint-publication-service.mjs";
import { captureCheckpointParts } from "./checkpoint.mjs";
import { NodeHistoryPageStore } from "./history-page-store.node.mjs";
import { writeCheckpointGenerationFromParts, restoreCheckpointGenerationPaged } from "./checkpoint-segments.node.mjs";

const config={ticks:120},policy={workBudget:32,reconcileBatch:64,planBatch:32,timeBudgetMs:4,stageTicks:12,historyBudget:32,archivePages:4,continuationTicks:12,
  asyncPages:false,boundedIndex:false,cacheCodeUnits:null};
const keys={"work-budget":"workBudget","reconcile-batch":"reconcileBatch","plan-batch":"planBatch","cache-code-units":"cacheCodeUnits","time-budget-ms":"timeBudgetMs","stage-ticks":"stageTicks","history-budget":"historyBudget","archive-pages":"archivePages","continuation-ticks":"continuationTicks"};
for(const arg of process.argv.slice(2)){
  if(arg==="--async-pages"){policy.asyncPages=true;continue}
  if(arg==="--bounded-index"){policy.boundedIndex=true;continue}
  if(arg==="--no-time-budget"){policy.timeBudgetMs=Infinity;continue}
  const m=/^--(regions|pairs|scale|seed|ticks|budget|work-budget|reconcile-batch|plan-batch|cache-code-units|time-budget-ms|stage-ticks|history-budget|archive-pages|continuation-ticks)=(\d+(?:\.\d+)?)$/.exec(arg);
  if(!m)throw Error("Invalid argument: "+arg);
  const n=Number(m[2]),key=keys[m[1]];
  if(!Number.isFinite(n)||m[1]!=="time-budget-ms"&&!Number.isSafeInteger(n)||n<0)throw Error("Invalid numeric argument: "+arg);
  if(key)policy[key]=n;else config[m[1]]=n;
}
for(const k of ["workBudget","reconcileBatch","planBatch","stageTicks","historyBudget","archivePages","continuationTicks"])if(!Number.isSafeInteger(policy[k])||policy[k]<1)throw Error("Invalid policy "+k);
if(policy.timeBudgetMs<=0)throw Error("Positive time budget required");
const now=()=>performance.now(),memory=()=>{global.gc?.();const {rss,heapUsed,heapTotal}=process.memoryUsage();return {rss,heapUsed,heapTotal}};
const git=args=>spawnSync("git",args,{encoding:"utf8"});
const head=git(["rev-parse","HEAD"]),dirty=git(["status","--porcelain","--untracked-files=no"]);
const sliceOptions={workBudget:policy.workBudget,timeBudgetMs:policy.timeBudgetMs,clock:now,reconcileBatch:policy.reconcileBatch,planBatch:policy.planBatch};
const phases={};
function record(name,start,admission){
  const p=phases[name]??={durations:[],admitted:0,overruns:0,maxOverrunMs:0,atomic:{}};
  p.durations.push(now()-start);p.admitted+=admission.admitted;p.overruns+=admission.atomicOverruns;
  p.maxOverrunMs=Math.max(p.maxOverrunMs,admission.maxOverrunMs);
  assert.ok(admission.admitted<=policy.workBudget);
  for(const [k,v] of Object.entries(admission.byKind)){
    const row=p.atomic[k]??={count:0,elapsedMs:0,maxAtomicMs:0};
    row.count+=v.count;row.elapsedMs+=v.elapsedMs;row.maxAtomicMs=Math.max(row.maxAtomicMs,v.maxAtomicMs);
  }
  if(p.durations.length>1000000)throw Error("Nonconvergent "+name+" phase");
}
function phaseReport(){
  return Object.fromEntries(Object.entries(phases).map(([name,p])=>{
    const {durations,...metrics}=p;durations.sort((a,b)=>a-b);
    const at=q=>durations[Math.max(0,Math.ceil(q*durations.length)-1)];
    return [name,{...metrics,slices:durations.length,p50Ms:at(.5),p95Ms:at(.95),p99Ms:at(.99),maxMs:at(1),elapsedMs:durations.reduce((n,x)=>n+x,0)}];
  }));
}
function equalParts(a,b){
  assert.deepEqual(a.state,b.state);assert.deepEqual(a.counts,b.counts);
  for(const name of ["events","changes"])for(let at=0;at<a.counts[name];at+=256){
    const n=Math.min(256,a.counts[name]-at);
    assert.deepEqual(a.readJournal(name,at,n),b.readJournal(name,at,n));
  }
}
const root=await mkdtemp(join(tmpdir(),"he-live-history-"));
try{
  const mem={start:memory()},a=createBenchmarkWorld(config),b=createBenchmarkWorld(config);
  const sites=Array.from({length:a.config.regions},(_,i)=>({id:"records-"+i,region:"r"+String(i).padStart(6,"0"),medium:"benchmark-record",portable:true}));
  const hooks=sites.flatMap(s=>[
    {id:s.id+":stock",kind:"inventory-record",facet:"resource",site:s.id},
    {id:s.id+":participant",kind:"participant-record",facet:"participant",site:s.id}
  ]);
  hooks.push({id:"logical-transition",kind:"transition-trace",facet:"effect",match:{kind:"transition"}});
  for(const x of [a,b])x.world.bindHistoryContract({sites,hooks});
  const archive=x=>new HistoricalArchive({world:x.world,...x.world.historyContract(),
    isSettled:()=>{const n=x.scheduler.next();return !n||n.at>x.world.time},
    isReady:()=>x.scheduler.readiness().ready});
  const control=archive(a),derived=archive(b);
  const driver=new LiveSimulationDriver({scheduler:b.scheduler,maxPendingTargets:Math.ceil(a.config.ticks/policy.stageTicks)+1});
  const optional=new OptionalWorkQueue({scheduler:b.scheduler,capacity:2});
  const store=new NodeHistoryPageStore(root),pages=new HistoryPageService({scheduler:b.scheduler,store,capacity:2});
  const targets=[];
  for(let t=Math.min(a.config.ticks,policy.stageTicks);;t=Math.min(a.config.ticks,t+policy.stageTicks)){
    targets.push(BigInt(t));driver.requestThrough(t);if(t===a.config.ticks)break;
  }
  mem.built=memory();let t=now();
  for(const target of targets)assert.equal(a.scheduler.advance(target).complete,true);
  const legacyMs=now()-t;t=now();control.sync();const legacyIndexMs=now()-t;
  let r,firstBoundary=null,peakArchiveDebt=0,optionalDeferredSlices=0,prefixCursor=0,staleCalls=0,prefixCalls=0;
  do{
    t=now();r=driver.slice(sliceOptions);record("mandatory",t,r.admission);
    if(r.ready){
      const h=derived.readiness();
      assert.equal(h.indexedThrough,0);peakArchiveDebt=Math.max(peakArchiveDebt,h.remaining);
      if(r.sliceComplete&&!r.complete&&firstBoundary===null){
        firstBoundary={tick:r.time,events:h.target,revision:h.revision};
        assert.equal(optional.submit({key:"stale",priority:10,step:()=>{staleCalls++;return {done:false}}}),true);
        assert.equal(optional.submit({key:"prefix",basis:{kind:"prefix",throughEvent:h.target},step:({readEvents})=>{
          const rows=readEvents(prefixCursor,64);prefixCalls++;
          for(const e of rows)assert.equal(e.id,++prefixCursor);
          return {done:prefixCursor===firstBoundary.events,value:prefixCursor};
        }}),true);
        assert.equal(optional.submit({key:"overflow",basis:{kind:"prefix",throughEvent:h.target},step:()=>({done:true})}),false);
      }
    }
    if(!r.complete&&optional.status().pending)optionalDeferredSlices++;
  }while(!r.complete);
  assert.equal(r.tickDebt,0n);assert.equal(r.ready,true);
  const targetEvents=b.world.eventCount,lag=derived.readiness();
  assert.equal(lag.indexedThrough,0);assert.equal(lag.remaining,targetEvents);
  assert.equal(derived.queryReady("available",{site:sites[0].id}).status,targetEvents?"index-lag":"ready");
  const checkpointAtTarget=captureCheckpointParts({world:a.world,scheduler:a.scheduler,scenario:"live-history-reference"});
  equalParts(checkpointAtTarget,captureCheckpointParts({world:b.world,scheduler:b.scheduler,scenario:"live-history-reference"}));
  mem.mandatory=memory();

  let archived=0,transferWallMs=0,transferCalls=0;
  const asyncPages=policy.asyncPages?new AsyncHistoryPageService({scheduler:b.scheduler,store}):null;
  async function transferPage(kind,journal,index,service=asyncPages){
    let x;
    do{t=now();x=service.prepare({kind,journal,index,...sliceOptions});record(kind+"-prepare",t,x.admission)}
    while(!x.preparedThisSlice&&x.blockedReason==="time-budget");
    assert.equal(x.preparedThisSlice,true,JSON.stringify(x.blockedReason));
    t=now();const transferred=await service.transfer();transferWallMs+=now()-t;transferCalls++;
    assert.equal(transferred.status,"verified",transferred.error);
    do{t=now();x=service.finish(sliceOptions);record(kind+"-install",t,x.admission)}
    while(x.result===null&&x.blockedReason==="time-budget");
    assert.ok(x.result,x.blockedReason);return x;
  }
  while(true){
    const stats=b.world.historyStorageStats();
    if(!stats.events.archivablePages&&!stats.changes.archivablePages)break;
    if(asyncPages){
      const journal=stats.events.archivablePages&&(!stats.changes.archivablePages||archived%2===0)?"events":"changes";
      const x=await transferPage("archive",journal);
      assert.equal(x.result.status,"archived");archived++;
    }else{
      t=now();const x=pages.service({...sliceOptions,archivePages:policy.archivePages});record("archive",t,x.admission);
      assert.notEqual(x.blockedReason,"archive-failed");archived+=x.archivedThisSlice;
    }
  }
  if(policy.cacheCodeUnits!==null)for(const journal of ["events","changes"])b.world.configureHistoryCache(journal,{cacheCodeUnits:policy.cacheCodeUnits});
  b.world.clearHistoryCache();const external=b.world.historyStorageStats(),beforePrefetch=store.stats();
  let prefetchBlocked=null,prefetch=null,prefetchHit=null;
  if(external.events.externalPages){
    const info=b.world.historyPageInfo("events",0);
    if(asyncPages){
      const limited=new AsyncHistoryPageService({scheduler:b.scheduler,maxReadBytes:0});
      do{t=now();prefetchBlocked=limited.prepare({kind:"prefetch",index:0,...sliceOptions});record("prefetch-blocked",t,prefetchBlocked.admission)}
      while(prefetchBlocked.blockedReason==="time-budget");
      assert.equal(prefetchBlocked.blockedReason,"read-byte-budget");assert.equal(store.stats().gets,beforePrefetch.gets);
      prefetch=await transferPage("prefetch","events",0);
      assert.equal(prefetch.result.status,"loaded");
    }else{
      assert.equal(pages.requestPrefetch("events",0),true);
      t=now();prefetchBlocked=pages.service({...sliceOptions,prefetchPages:1,maxReadBytes:0});
      record("prefetch",t,prefetchBlocked.admission);
      assert.equal(prefetchBlocked.blockedReason,"read-byte-budget");assert.equal(store.stats().gets,beforePrefetch.gets);
      t=now();prefetch=pages.service({...sliceOptions,prefetchPages:1,maxReadBytes:info.externalBytes,maxDecodedPages:1});
      record("prefetch",t,prefetch.admission);
      assert.equal(prefetch.pending,0);assert.equal(prefetch.results[0].status,"loaded");
    }
    const gets=store.stats().gets;assert.equal(b.world.events(0,1)[0].id,1);
    prefetchHit=store.stats().gets===gets;assert.equal(prefetchHit,true);
  }
  mem.archived=memory();
  const optionalResults=[];
  while(!derived.readiness().indexComplete||optional.status().pending){
    t=now();const admission=new WorkAdmission(sliceOptions);
    if(optional.status().pending){
      const x=optional.service({optionalBudget:2},admission);optionalResults.push(...x.results);
    }
    let processed=0;
    while(processed<policy.historyBudget&&derived.cursor<targetEvents){
      if(!admission.run("history-index",()=>{
        const x=derived.syncReadyPage({budget:1,throughEvent:targetEvents});
        assert.equal(x.processed,1);processed++;
      }))break;
    }
    record("derived",t,admission.report());
  }
  assert.deepEqual(derived.stats(),control.stats());
  if(firstBoundary!==null){
    assert.equal(staleCalls,0);assert.equal(prefixCursor,firstBoundary.events);
    assert.deepEqual(optionalResults.map(x=>[x.key,x.status]),[["stale","invalidated"],["prefix","completed"]]);
  }
  const querySnapshot=[];
  for(const i of [0,Math.min(1,sites.length-1)]){
    const input={site:sites[i].id,limit:64};
    const discover=control.discover(input),available=control.available(input);
    assert.deepEqual(derived.queryReady("discover",input).value,discover);
    assert.deepEqual(derived.queryReady("available",input).value,available);
    querySnapshot.push({input,discover,available});
  }
  const indexedStats=control.stats(),indexedStoreStats=store.stats();mem.indexed=memory();
  let boundedIndex=null;
  if(policy.boundedIndex){
    derived.configureResidency({maxResidue:64,release:true});
    let blocked=false;
    while(!derived.readiness().indexComplete&&!blocked){
      t=now();const admission=new WorkAdmission(sliceOptions);
      while(!derived.readiness().indexComplete&&!blocked){
        if(!admission.run("history-index",()=>{
          const x=derived.syncReadyPage({budget:1});
          blocked=x.blockedReason==="index-capacity";
          assert.ok(blocked||x.processed===1);
        }))break;
      }
      record("index-cap",t,admission.report());
    }
    const capped=derived.residency();
    assert.ok(capped.residue<=64);
    if(indexedStats.residue>64)assert.equal(blocked,true);
    derived.configureResidency({maxResidue:0,release:true});
    mem.indexReleased=memory();
    let scans=0,matched=0;
    for(const snapshot of querySnapshot)for(const mode of ["discover","available"]){
      const expected=snapshot[mode],scan=derived.beginScan({mode,site:snapshot.input.site}),rows=[];
      let x;
      do{
        t=now();x=scan.step({...sliceOptions,maxResults:Math.min(16,Math.max(1,snapshot.input.limit-rows.length))});
        record("bounded-scan",t,x.admission);
        assert.ok(!["scan-failed","invalidated","unsettled","mandatory-debt"].includes(x.blockedReason),x.error);
        rows.push(...x.residue);
      }while(!x.complete&&(expected.complete||rows.length<expected.residue.length));
      assert.deepEqual(rows,expected.residue);matched+=rows.length;scans++;
    }
    boundedIndex={capped,released:derived.residency(),scans,matched};
    assert.equal(boundedIndex.released.residue,0);
  }

  const saves=new CheckpointPublicationService({scheduler:b.scheduler,capacity:1,
    captureParts:()=>captureCheckpointParts({world:b.world,scheduler:b.scheduler,scenario:"live-history-reference"}),
    publishParts:(parts,{expectedGeneration})=>writeCheckpointGenerationFromParts(join(root,"run"),parts,{expectedGeneration,pageRows:external.events.pageRows})});
  assert.equal(saves.request({key:"reference",expectedGeneration:0}),true);
  let captured;
  do{t=now();captured=saves.capture(sliceOptions);record("capture",t,captured.admission)}while(!captured.capturedThisSlice&&captured.blockedReason==="time-budget");
  assert.equal(captured.capturedThisSlice,true);assert.equal(captured.active.counts.events,targetEvents);
  mem.captured=memory();
  t=now();const publication=saves.publish(),publishStarted=now()-t;
  // Same additional logical target on both controls while publication is
  // pinned. Publication may perform synchronous encoding before yielding.
  const continuation=BigInt(a.config.ticks)+BigInt(policy.continuationTicks);
  assert.equal(a.scheduler.advance(continuation).complete,true);driver.requestThrough(continuation);
  do{const start=now();r=driver.slice(sliceOptions);record("continuation",start,r.admission)}while(!r.complete);
  const saved=await publication,publishWallMs=now()-t;
  assert.equal(saved.status,"published",saved.error);assert.equal(saved.result.generation,1);
  equalParts(captureCheckpointParts({world:a.world,scheduler:a.scheduler,scenario:"live-history-reference"}),
    captureCheckpointParts({world:b.world,scheduler:b.scheduler,scenario:"live-history-reference"}));
  const liveEvents=b.world.eventCount;
  mem.published=memory();t=now();
  const restored=await restoreCheckpointGenerationPaged(join(root,"run"),{expectedLatestGeneration:1});
  const restoreMs=now()-t;
  const restoredParts=restored.world.checkpointParts();
  assert.deepEqual(restored.state,checkpointAtTarget.state);
  equalParts({...checkpointAtTarget,state:checkpointAtTarget.state.world},restoredParts);
  const restoredArchive=new HistoricalArchive({world:restored.world,...restored.world.historyContract()});
  restoredArchive.sync();assert.deepEqual(restoredArchive.stats(),indexedStats);
  for(const {input,discover,available} of querySnapshot){
    assert.deepEqual(restoredArchive.discover(input),discover);
    assert.deepEqual(restoredArchive.available(input),available);
  }
  mem.restored=memory();
  console.log(JSON.stringify({kind:"h8-live-history-diagnostic",version:1,status:"exact-parity",
    environment:{head:head.status===0?head.stdout.trim():null,trackedChanges:dirty.status===0?!!dirty.stdout.trim():null,
      node:process.version,platform:process.platform,arch:process.arch,explicitGc:typeof global.gc==="function",peakRssKiB:process.resourceUsage().maxRSS},
    config:a.config,policy:{...policy,timeBudgetMs:Number.isFinite(policy.timeBudgetMs)?policy.timeBudgetMs:null},
    represented:String(b.world.total),events:targetEvents,changes:checkpointAtTarget.counts.changes,legacyMs,legacyIndexMs,
    mandatory:{targets:targets.length,finalTickDebt:String(r.tickDebt),peakArchiveDebt,optionalDeferredSlices},
    derived:{stats:indexedStats,optional:optional.status(),firstBoundary,prefixCursor,prefixCalls,staleCalls,results:optionalResults},
    storage:{archived,external,prefetch:asyncPages?asyncPages.status():pages.status(),prefetchBlocked:prefetchBlocked?.blockedReason??null,prefetchHit,indexedStoreStats,finalStoreStats:store.stats(),
      cacheResidency:b.world.historyCacheResidency(),...(asyncPages?{asyncTransfers:{calls:transferCalls,wallMs:transferWallMs}}:{})},
    ...(boundedIndex?{boundedIndex}:{}),
    persistence:{capture:captured.active,publishStartedMs:publishStarted,publishWallMs,restoreMs,liveEvents,restoredEvents:restored.world.eventCount,result:saved.result},
    phases:phaseReport(),memory:mem,
    limitations:["Combined memory includes control, live and restored worlds.","Publication wall time includes concurrent logical continuation, not isolated I/O latency.","Mandatory and page reads remain synchronous; event hook fan-out and capture are atomic.","Restored scheduler snapshot is compared exactly, not rebound by this diagnostic."]},
    (_,v)=>typeof v==="bigint"?String(v):v,2));
}finally{await rm(root,{recursive:true,force:true})}
