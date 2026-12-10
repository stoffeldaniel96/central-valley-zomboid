// Local native H7 workload gate. Performance is reported, not thresholded.
import {spawnSync} from "node:child_process";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {performance} from "node:perf_hooks";
const directory=dirname(fileURLToPath(import.meta.url)),root=resolve(directory,"..");
const assert=(ok,message)=>{if(!ok)throw Error("H7 acceptance: "+message)};
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const finite=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
function journal(h,rows,label){
  assert(h&&nat(h.rows)&&h.pageRows===rows,label+": journal shape");
  const full=Math.floor(h.rows/rows),tail=Number(h.rows%rows!==0);
  assert(h.externalPages===full&&h.encodedPages===full&&h.expandedPages===tail,label+": complete page eviction");
  assert(h.pages===full+tail&&h.residentEncodedPages===0&&h.encodedCodeUnits===0,label+": no resident encoded payload");
  assert(h.archivablePages===0&&h.cachePages===0,label+": no full resident page or decoded cache");
  return {full,tail};
}
function verifyPaged(b,ticks){
  const s=b.segmentedStorage,h=b.runtimeHistory,c=b.config;
  assert(c?.ticks===ticks&&c.regions===1000&&c.pairs===4&&c.scale===1000&&c.seed===42&&c.budget===32,"reference configuration");
  assert(b.represented==="139516000"&&b.environment?.explicitGc,"population and explicit GC");
  assert(s?.streamed&&s.pagedRestore&&s.persistenceOnly&&h?.external&&!h.compact,"external paged persistence mode");
  assert(!Object.hasOwn(b.measurements,"checkpointBytes")&&!Object.hasOwn(b.measurements,"checkpointMs"),"legacy materialization excluded");
  assert(s.pageRows===256,"aligned page layout");
  let full=0,tail=0;
  for(const name of ["events","changes"]){
    const a=journal(h.afterMutation[name],s.pageRows,"source "+name);
    const q=journal(s.restoredHistory[name],s.pageRows,"restored "+name);
    assert(h.afterMutation[name].rows===s.restoredHistory[name].rows&&a.full===q.full,"restored "+name+" parity");
    full+=a.full;tail+=a.tail;
  }
  assert(h.afterMutation.events.rows===b.finalStats.events&&h.compactedPages===full,"event cursor and maintenance count");
  const samples=b.stageSamples;
  assert(Array.isArray(samples)&&samples.length>=2,"retained memory samples");
  const last=samples.at(-1);
  assert(last.tick===ticks&&last.events===b.generation.events&&last.residue===b.generation.residue,"final pre-mutation sample");
  for(let i=0;i<samples.length;i++){
    const a=samples[i];
    assert(nat(a.events)&&nat(a.residue)&&nat(a.externalPages)&&a.residentEncodedCodeUnits===0&&finite(a.memory?.heapUsed),"sample invariants");
    if(i)assert(a.tick>samples[i-1].tick&&a.events>=samples[i-1].events&&a.externalPages>=samples[i-1].externalPages,"monotonic append-only samples");
  }
  assert(s.initial.generation===1&&s.incremental.generation===2&&s.unchanged.generation===3,"committed generations");
  assert(s.initial.referencedPages===last.externalPages&&s.initial.referencedPages>0,"initial archived page reuse");
  for(const key of ["incremental","unchanged"]){
    assert(s[key].referencedPages===full&&s[key].encodedJournalPages===tail,key+": direct references and partial tails");
  }
  assert(s.unchanged.newSegments===0&&s.unchanged.newSegmentBytes===0&&s.unchanged.bytesWritten===s.unchanged.manifestBytes,"unchanged manifest-only save");
  assert(s.unchanged.logicalBytes===s.incremental.logicalBytes&&s.unchanged.objects.files===s.incremental.objects.files&&s.unchanged.objects.bytes===s.incremental.objects.bytes,"unchanged object set");
  assert(finite(s.pagedRestoreMs)&&finite(s.archiveReplayMs)&&finite(b.memory.mutated.heapUsed)&&finite(b.environment.peakRssKiB),"reported measurements");
  if(ticks===120)assert(b.finalStats.events===5071&&b.finalStats.residue===9814&&h.afterMutation.changes.rows===5096,"previous native reference parity");
  return {ticks,events:b.finalStats.events,changes:h.afterMutation.changes.rows,residue:b.finalStats.residue,
    externalPages:full,encodedTailPages:tail,liveHeapBytes:b.memory.mutated.heapUsed,peakRssKiB:b.environment.peakRssKiB,
    queryMs:b.measurements.queryMs,advanceMs:b.measurements.advanceMs,maintenanceMs:h.compactMs,restoreMs:s.pagedRestoreMs,indexReplayMs:s.archiveReplayMs,
    initial:s.initial,incremental:s.incremental,unchanged:s.unchanged,stageSamples:samples,restoredHistory:s.restoredHistory,externalFinal:h.externalFinal};
}
function run(ticks,mode){
  const args=["--expose-gc",join(directory,"history.bench.mjs"),"--ticks="+ticks];
  if(mode==="paged")args.push("--external","--streamed","--paged-restore","--persistence-only");
  const start=performance.now(),child=spawnSync(process.execPath,args,{cwd:root,encoding:"utf8",windowsHide:true,maxBuffer:8*1024*1024});
  assert(child.status===0&&!child.error,"workload "+ticks+" "+mode+" failed: "+(child.error?.message??child.stderr??"")+"\n"+(child.stdout??""));
  return {report:JSON.parse(child.stdout),elapsedMs:Math.round(performance.now()-start)};
}
function main(){
  const argv=process.argv.slice(2);
  assert(argv.every(x=>["--expanded-control","--help"].includes(x))&&new Set(argv).size===argv.length,"invalid options");
  if(argv.includes("--help")){console.log("node historical-simulator/run-h7-acceptance.mjs [--expanded-control]");return}
  const git=args=>{const x=spawnSync("git",args,{cwd:root,encoding:"utf8",windowsHide:true});return x.status===0?x.stdout.trim():null};
  const head=git(["rev-parse","HEAD"]),dirty=git(["status","--porcelain","--untracked-files=no"]),trackedChanges=dirty===null?null:!!dirty;
  console.log(JSON.stringify({kind:"h7-acceptance-start",version:1,head,trackedChanges,node:process.version,platform:process.platform,arch:process.arch,requested:argv}));
  const results=[];
  try{
    for(const ticks of [120,480]){
      console.error("Running "+ticks+"-tick paged reference workload");
      const {report,elapsedMs}=run(ticks,"paged");
      results.push({id:"paged-"+ticks,status:"passed",elapsedMs,...verifyPaged(report,ticks)});
    }
    const [short,long]=results;
    assert(long.events>short.events&&long.externalPages>short.externalPages,"long workload must grow history");
    let expandedControl;
    if(argv.includes("--expanded-control")){
      console.error("Running 480-tick expanded reference control");
      const {report,elapsedMs}=run(480,"expanded");
      assert(report.finalStats.events===long.events&&report.finalStats.residue===long.residue&&report.runtimeHistory.afterMutation.changes.rows===long.changes,"expanded/paged workload parity");
      expandedControl={elapsedMs,events:long.events,liveHeapBytes:report.memory.mutated.heapUsed,peakRssKiB:report.environment.peakRssKiB,queryMs:report.measurements.queryMs,checkpointMs:report.measurements.checkpointMs,restoreMs:report.measurements.restoreWorldMs};
    }
    console.log(JSON.stringify({kind:"h7-acceptance-result",version:1,status:"workload-invariants-passed",head,trackedChanges,results,
      growth:{eventRatio:long.events/short.events,externalPageRatio:long.externalPages/short.externalPages,retainedHeapRatio:long.liveHeapBytes/short.liveHeapBytes,liveHeapDeltaBytes:long.liveHeapBytes-short.liveHeapBytes},
      ...(expandedControl?{expandedControl}:{}),scope:"Benchmark state/row and archive replay parity plus storage invariants; performance, index growth, native regression and final H7 acceptance require separate review."},null,2));
  }catch(error){
    console.log(JSON.stringify({kind:"h7-acceptance-result",version:1,status:"failed",head,trackedChanges,results,error:String(error.message??error)},null,2));process.exitCode=1;
  }
}
main();
