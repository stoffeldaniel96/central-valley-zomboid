// Local H8A/B diagnostic; not a production frame-time guarantee.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { spawnSync } from "node:child_process";
import { createBenchmarkWorld } from "./heterogeneous.mjs";
import { LiveSimulationDriver } from "./live-scheduling.mjs";

const config={ticks:120},policy={workBudget:32,reconcileBatch:64,planBatch:32,timeBudgetMs:4,stageTicks:12,profileOperators:false};
const policyKeys={"work-budget":"workBudget","reconcile-batch":"reconcileBatch","plan-batch":"planBatch","time-budget-ms":"timeBudgetMs","stage-ticks":"stageTicks"};
for(const arg of process.argv.slice(2)){
  if(arg==="--profile-operators"){policy.profileOperators=true;continue}
  if(arg==="--no-time-budget"){policy.timeBudgetMs=Infinity;continue}
  const m=/^--(regions|pairs|scale|seed|ticks|budget|work-budget|reconcile-batch|plan-batch|time-budget-ms|stage-ticks)=(\d+(?:\.\d+)?)$/.exec(arg);
  if(!m)throw Error("Invalid argument: "+arg);
  const n=Number(m[2]),key=policyKeys[m[1]];
  if(!Number.isFinite(n)||m[1]!=="time-budget-ms"&&!Number.isSafeInteger(n)||n<0)throw Error("Invalid numeric argument: "+arg);
  if(key)policy[key]=n;else config[m[1]]=n;
}
for(const k of ["workBudget","reconcileBatch","planBatch","stageTicks"])if(!Number.isSafeInteger(policy[k])||policy[k]<1)throw Error("Invalid policy "+k);
if(policy.timeBudgetMs<=0)throw Error("Positive time budget required for convergence");
const now=()=>performance.now(),memory=()=>{global.gc?.();const {rss,heapUsed,heapTotal}=process.memoryUsage();return {rss,heapUsed,heapTotal}};
const head=spawnSync("git",["rev-parse","HEAD"],{encoding:"utf8"}),dirty=spawnSync("git",["status","--porcelain","--untracked-files=no"],{encoding:"utf8"});
const startMemory=memory(),a=createBenchmarkWorld(config),b=createBenchmarkWorld(config),builtMemory=memory();
const targets=[];
for(let t=Math.min(a.config.ticks,policy.stageTicks);;t=Math.min(a.config.ticks,t+policy.stageTicks)){
  targets.push(BigInt(t));if(t===a.config.ticks)break;
}
const driver=new LiveSimulationDriver({scheduler:b.scheduler,maxPendingTargets:targets.length});
for(const t of targets)driver.requestThrough(t);
let start=now(),legacyCalls=0,legacyUnits=0,legacyCommits=0;
for(const t of targets){
  const r=a.scheduler.advance(t);assert.equal(r.complete,true);
  legacyCalls++;legacyUnits+=r.units;legacyCommits+=r.commits;
}
const legacyMs=now()-start,legacyMemory=memory(),durations=[],atomic={},operators={},stops={};
let calls=0,admitted=0,overruns=0,worstOverrunMs=0,plannerCallbacks=0,plannerSteps=0,reconciliationItems=0,lifecycleLeaves=0,commits=0,unready=0,plannerPending=0,lifecyclePending=0,peakSettledDebt=0n,unknownSettled=0;
start=now();
let r;
do{
  const t=now();
  r=driver.slice({workBudget:policy.workBudget,reconcileBatch:policy.reconcileBatch,planBatch:policy.planBatch,timeBudgetMs:policy.timeBudgetMs,clock:now,profileOperators:policy.profileOperators});
  durations.push(now()-t);calls++;
  assert.ok(calls<=1000000,"Cooperative benchmark did not converge");
  assert.ok(r.admission.admitted<=policy.workBudget);
  const reconciles=r.admission.byKind.reconcile?.count??0;
  assert.ok(r.reconciliationItems<=reconciles*policy.reconcileBatch);
  assert.ok(r.plannerCallbacks<=r.plannerSteps&&r.plannerSteps<=reconciles);
  admitted+=r.admission.admitted;overruns+=r.admission.atomicOverruns;worstOverrunMs=Math.max(worstOverrunMs,r.admission.maxOverrunMs);
  plannerCallbacks+=r.plannerCallbacks;plannerSteps+=r.plannerSteps;reconciliationItems+=r.reconciliationItems;lifecycleLeaves+=r.lifecycleLeaves;commits+=r.commits;
  if(!r.ready)unready++;
  if(r.plannerPending)plannerPending++;
  if(r.lifecyclePending)lifecyclePending++;
  if(r.settledTickDebt===null)unknownSettled++;else if(r.settledTickDebt>peakSettledDebt)peakSettledDebt=r.settledTickDebt;
  const reason=r.blockedReason??"complete";stops[reason]=(stops[reason]??0)+1;
  for(const [kind,x] of Object.entries(r.admission.operators??{})){
    const row=operators[kind]??={count:0,elapsedMs:0,maxAtomicMs:0};
    row.count+=x.count;row.elapsedMs+=x.elapsedMs;row.maxAtomicMs=Math.max(row.maxAtomicMs,x.maxAtomicMs);
  }
  for(const [kind,x] of Object.entries(r.admission.byKind)){
    const row=atomic[kind]??={count:0,elapsedMs:0,maxAtomicMs:0};
    row.count+=x.count;row.elapsedMs+=x.elapsedMs;row.maxAtomicMs=Math.max(row.maxAtomicMs,x.maxAtomicMs);
  }
}while(!r.complete);
const cooperativeMs=now()-start,cooperativeMemory=memory();
assert.equal(r.ready,true);assert.equal(r.tickDebt,0n);assert.equal(r.settledTickDebt,0n);assert.equal(r.pendingTargets,0);
assert.equal(commits,legacyCommits);assert.equal(b.world.eventCount,a.world.eventCount);
start=now();
const pa=a.world.checkpointParts(),pb=b.world.checkpointParts();
assert.deepEqual(pa.state,pb.state);assert.deepEqual(pa.counts,pb.counts);
for(const name of ["events","changes"])for(let at=0;at<pa.counts[name];at+=256){
  const n=Math.min(256,pa.counts[name]-at);assert.deepEqual(pa.readJournal(name,at,n),pb.readJournal(name,at,n));
}
assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.deepEqual(a.scheduler.queueStats(),b.scheduler.queueStats());
const parityMs=now()-start;
durations.sort((a,b)=>a-b);const p=q=>durations[Math.max(0,Math.ceil(q*durations.length)-1)];
console.log(JSON.stringify({kind:"h8-mandatory-diagnostic",version:1,status:"exact-parity",
  environment:{head:head.status===0?head.stdout.trim():null,trackedChanges:dirty.status===0?!!dirty.stdout.trim():null,node:process.version,platform:process.platform,arch:process.arch,explicitGc:typeof global.gc==="function",peakRssKiB:process.resourceUsage().maxRSS},
  config:a.config,policy:{...policy,timeBudgetMs:Number.isFinite(policy.timeBudgetMs)?policy.timeBudgetMs:null},represented:String(a.world.total),events:a.world.eventCount,changes:pa.counts.changes,
  legacy:{calls:legacyCalls,units:legacyUnits,commits:legacyCommits,elapsedMs:legacyMs},
  cooperative:{calls,admitted,commits,elapsedMs:cooperativeMs,plannerCallbacks,plannerSteps,reconciliationItems,lifecycleLeaves,unready,plannerPending,lifecyclePending,overruns,worstOverrunMs,
    slices:{p50Ms:p(.5),p95Ms:p(.95),p99Ms:p(.99),maxMs:p(1)},atomic,stops,...(policy.profileOperators?{operators}:{}),
    demand:{requestedTargets:targets.length,peakPendingTargets:targets.length,initialTickDebt:String(targets.at(-1)),peakObservedSettledDebt:String(peakSettledDebt),unknownSettled,finalTickDebt:String(r.tickDebt)}},
  parityMs,memory:{start:startMemory,built:builtMemory,afterLegacy:legacyMemory,afterCooperative:cooperativeMemory,afterParity:memory()},
  limitations:["Both worlds coexist in this diagnostic; memory is combined.","No archive catch-up, host I/O or optional work exercised.","Soft admission; individual callbacks and leaves may overrun."]},null,2));
