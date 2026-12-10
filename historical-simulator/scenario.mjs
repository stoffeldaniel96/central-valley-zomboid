import { HistoricalArchive, historicalContract } from "./history.mjs";
import { WorkAdmission } from "./live-scheduling.mjs";
import { OptionalWorkQueue } from "./optional-work.mjs";
import { physicalIngressContracts } from "./physical-ingress.mjs";
import { captureCheckpoint, captureCheckpointParts, restoreWorld, restoreWorldParts, encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

function scText(v,k){if(typeof v!=="string"||!v.trim())throw Error("Invalid "+k);return v}

function scTick(v){if(typeof v==="number"&&!Number.isSafeInteger(v))throw Error("Unsafe tick");if(typeof v!=="bigint"&&typeof v!=="number"&&!(typeof v==="string"&&/^\d+$/.test(v)))throw Error("Invalid tick");const n=BigInt(v);if(n<0n)throw Error("Negative tick");return n}

function scClone(v){return decodeCheckpoint(encodeCheckpoint(v))}

function scStages(values,minimum){
  if(!Array.isArray(values)||!values.length)throw Error("Stages required");
  const seen=new Set();let previous=minimum;
  return values.map(s=>{const id=scText(s.id,"stage"),at=scTick(s.at);if(seen.has(id)||at<previous)throw Error("Invalid stage order");seen.add(id);previous=at;return {id,at,playable:s.playable===true}});
}

class ScenarioRegistry{
  #defs=new Map();
  register({id,version,initialize,bind,historicalHooks=[],historicalSites=[],historicalElaborations=[],physicalIngress=[]}){
    scText(id,"scenario");scText(version,"scenario version");
    if(this.#defs.has(id)||typeof initialize!=="function"||typeof bind!=="function")throw Error("Invalid scenario definition");
    const contract=historicalContract({hooks:historicalHooks,sites:historicalSites,elaborations:historicalElaborations});
    this.#defs.set(id,{id,version,initialize,bind,historyContract:contract,physicalIngress:physicalIngressContracts(physicalIngress)});
  }
  get(id){const d=this.#defs.get(id);if(!d)throw Error("Unknown scenario: "+id);return {...d,historyContract:scClone(d.historyContract),physicalIngress:scClone(d.physicalIngress)}}
}

class HistoricalRun{
  #registry;#def;#configuration;#world;#scheduler;#stages;#cursor=0;#branch;#parent;#playable=false;#history;#optional;
  constructor({registry,definition,configuration,world,scheduler,stages,branch,parent=null,cursor=0,playable=false}){
    if(scheduler.world!==world)throw Error("Scenario scheduler/world mismatch");
    this.#registry=registry;this.#def=definition;this.#configuration=scClone(configuration);this.#world=world;this.#scheduler=scheduler;
    this.#stages=scClone(stages);this.#branch=scText(branch,"branch");this.#parent=scClone(parent);this.#cursor=cursor;this.#playable=playable;world.bindHistoryContract(this.#def.historyContract);this.#history=this.#makeHistory();this.#optional=new OptionalWorkQueue({scheduler});
  }
  #makeHistory(){return new HistoricalArchive({world:this.#world,branch:this.#branch,...this.#def.historyContract,isSettled:()=>{const n=this.#scheduler.next();return !n||n.at>this.#world.time},isReady:()=>this.#scheduler.readiness().ready,isOptionalReady:()=>{const r=this.#scheduler.readiness();return r.ready&&r.acceptedTarget===null}})}
  get history(){this.#history.sync();return this.#history}
  static start({registry,scenario,configuration=null,branch="root",stages}){
    const d=registry.get(scenario),config=scClone(configuration),world=d.initialize(scClone(config));
    const plan=scStages(stages,world.time);
    world.bindHistoryContract(d.historyContract);
    const scheduler=d.bind({world,configuration:scClone(config),resume:false});
    return new HistoricalRun({registry,definition:d,configuration:config,world,scheduler,stages:plan,branch});
  }
  static restore({registry,checkpoint}){
    return HistoricalRun.#restore(registry,scClone(checkpoint),null);
  }
  static restoreParts({registry,parts,historyOptions}){
    const s=scClone(parts?.state);
    return HistoricalRun.#restore(registry,s,(simulation,id)=>restoreWorldParts({...parts,state:simulation},id,historyOptions));
  }
  static #restore(registry,s,restore){
    if(!s||s.format!=="historical-run"||s.version!==1||!s.simulation||!Number.isSafeInteger(s.cursor)||s.cursor<0||typeof s.playable!=="boolean")throw Error("Invalid historical run");
    const d=registry.get(s.simulation.scenario);
    if(d.version!==s.providerVersion)throw Error("Scenario provider version mismatch");
    const expected=d.historyContract;
    if(s.historyContract===undefined?(expected.hooks.length||expected.sites.length||expected.elaborations.length):encodeCheckpoint(historicalContract(s.historyContract))!==encodeCheckpoint(expected))throw Error("Historical provider contract mismatch");
    if(encodeCheckpoint(physicalIngressContracts(s.physicalIngress??[]))!==encodeCheckpoint(d.physicalIngress))throw Error("Physical ingress provider contract mismatch");
    const world=restore?restore(s.simulation,d.id):restoreWorld(s.simulation,d.id),stages=scStages(s.stages,0n);
    if(s.cursor>stages.length||stages.slice(0,s.cursor).some(x=>x.at>world.time)||stages.slice(s.cursor).some(x=>x.at<world.time)||s.playable!==stages.slice(0,s.cursor).some(x=>x.playable))throw Error("Invalid historical progress");
    world.bindHistoryContract(d.historyContract);
    const configuration=s.simulation.configuration,scheduler=d.bind({world,configuration:scClone(configuration),resume:true});
    scheduler.restoreCheckpoint(s.simulation.scheduler);
    return new HistoricalRun({registry,definition:d,configuration,world,scheduler,stages,branch:s.branch,parent:s.parent,cursor:s.cursor,playable:s.playable});
  }
  get world(){return this.#world}
  get scheduler(){return this.#scheduler}
  get branch(){return this.#branch}
  get physicalIngress(){return scClone(this.#def.physicalIngress??[])}
  status(){return {scenario:this.#def.id,providerVersion:this.#def.version,branch:this.#branch,parent:scClone(this.#parent),time:this.#world.time,completed:this.#cursor,totalStages:this.#stages.length,next:scClone(this.#stages[this.#cursor]??null),playable:this.#playable,complete:this.#cursor===this.#stages.length}}
  advance({budget=Number.MAX_SAFE_INTEGER}={}){
    if(!Number.isSafeInteger(budget)||budget<0)throw Error("Invalid historical budget");
    const stage=this.#stages[this.#cursor];if(!stage)return {status:this.status(),stage:null,work:null};
    const work=this.#scheduler.advance(stage.at,{budget});
    let history=null;
    if(work.complete){
      const indexed=this.#history.syncPage({budget:Number.MAX_SAFE_INTEGER});
      this.#cursor++;this.#playable||=stage.playable;
      if(indexed.blockedReason)history=indexed;
    }
    return {status:this.status(),stage:scClone(stage),work,...(history?{history}:{})};
  }
  // Mandatory stage progress is independent of the derived archive cursor.
  #advanceCooperative(options,admission=null){
    const stage=this.#stages[this.#cursor]??null;
    const work=this.#scheduler.advanceCooperative(stage?.at??this.#world.time,options,admission);
    if(stage&&work.complete){this.#cursor++;this.#playable||=stage.playable}
    return {status:this.status(),stage:scClone(stage),work,history:this.#history.readiness()};
  }
  advanceCooperative(options={}){return this.#advanceCooperative(options)}
  historyReadiness(){return this.#history.readiness()}
  historyResidency(){return this.#history.residency()}
  configureHistoryResidency(options){
    const r=this.#scheduler.readiness();
    if(!r.ready||r.acceptedTarget!==null)throw Error("History residency requires settled boundary without mandatory debt");
    return this.#history.configureResidency(options);
  }
  beginHistoryScan(options){return this.#history.beginScan(options)}
  get optionalWork(){return this.#optional}
  configureOptionalWork({capacity=256}={}){
    if(this.#optional.status().pending)throw Error("Optional queue must be empty before reconfiguration");
    this.#optional=new OptionalWorkQueue({scheduler:this.#scheduler,capacity});return this.#optional.status();
  }
  queryHistoryReady(method,input,options){return this.#history.queryReady(method,input,options)}
  queryHistoryCommitted(method,input,options){return this.#history.queryCommitted(method,input,options)}
  #syncHistory(admission,historyBudget){
    const start=this.#history.readiness();
    const mandatory=this.#scheduler.readiness();
    let processed=0,reason=null;
    if(!start.ready)reason="unsettled";
    else if(mandatory.acceptedTarget!==null)reason="mandatory-debt";
    else if(this.#history.residency().capacityBlocked&&start.remaining>0)reason="index-capacity";
    else{
      const target=start.target;
      while(processed<historyBudget&&this.#history.cursor<target){
        if(!admission.run("history-index",()=>{
          const r=this.#history.syncReadyPage({budget:1,throughEvent:target});
          if(!r.ready)throw Error("Historical index admission lost settled boundary");
          if(r.blockedReason==="index-capacity"){reason=r.blockedReason;return}
          if(r.processed!==1)throw Error("Historical index admission lost settled boundary");
          processed++;
        }))break;
        if(reason)break;
      }
      if(this.#history.cursor<target&&reason===null)reason=admission.reason??"history-budget";
    }
    return {...this.#history.readiness(),processed,blockedReason:reason,admission:admission.report()};
  }
  syncHistoryCooperative(options={}){
    const historyBudget=options.historyBudget??64;
    if(!Number.isSafeInteger(historyBudget)||historyBudget<0)throw Error("Invalid history budget");
    return this.#syncHistory(new WorkAdmission(options),historyBudget);
  }
  // Shared admission: mandatory first, optional only after the accepted
  // stage target completes, and only from the unused slice budget.
  slice(options={}){
    const historyBudget=options.historyBudget??0,optionalBudget=options.optionalBudget??0,order=options.optionalOrder??"history-first";
    if(!Number.isSafeInteger(historyBudget)||historyBudget<0)throw Error("Invalid history budget");
    if(!Number.isSafeInteger(optionalBudget)||optionalBudget<0)throw Error("Invalid optional budget");
    if(!["history-first","jobs-first"].includes(order))throw Error("Invalid optional order");
    const admission=new WorkAdmission(options);
    const result=this.#advanceCooperative(options,admission);
    let history={...result.history,processed:0,blockedReason:result.work.complete?"history-budget":"mandatory-debt",admission:admission.report()};
    let optional={...this.#optional.status(),processed:0,results:[],blockedReason:result.work.complete?"optional-budget":"mandatory-debt",admission:admission.report()};
    const index=()=>{if(historyBudget>0)history=this.#syncHistory(admission,historyBudget)};
    const jobs=()=>{if(optionalBudget>0)optional=this.#optional.service({optionalBudget},admission)};
    if(result.work.complete){if(order==="history-first"){index();jobs()}else{jobs();index()}}
    return {...result,history,optional,admission:admission.report()};
  }
  extendStages(stages){
    const next=this.#scheduler.next();
    if(next&&next.at<=this.#world.time)throw Error("Extension requires a settled boundary");
    const extra=scStages(stages,this.#stages.at(-1).at),ids=new Set(this.#stages.map(s=>s.id));
    if(extra[0].at<=this.#stages.at(-1).at||extra.some(s=>ids.has(s.id)))throw Error("Extension must append unique future stages");
    this.#stages.push(...extra);
    return this.status();
  }
  #checkpointWrapper(simulation){
    return {format:"historical-run",version:1,providerVersion:this.#def.version,...(this.#def.historyContract.hooks.length||this.#def.historyContract.sites.length||this.#def.historyContract.elaborations.length?{historyContract:scClone(this.#def.historyContract)}:{}),...(this.#def.physicalIngress?.length?{physicalIngress:scClone(this.#def.physicalIngress)}:{}),branch:this.#branch,parent:scClone(this.#parent),stages:scClone(this.#stages),cursor:this.#cursor,playable:this.#playable,simulation};
  }
  checkpoint(){
    return this.#checkpointWrapper(captureCheckpoint({world:this.#world,scheduler:this.#scheduler,scenario:this.#def.id,configuration:this.#configuration}));
  }
  checkpointParts(){
    const parts=captureCheckpointParts({world:this.#world,scheduler:this.#scheduler,scenario:this.#def.id,configuration:this.#configuration});
    return {...parts,state:this.#checkpointWrapper(parts.state)};
  }
  fork({branch,stages,signals=[],paged=false}){
    scText(branch,"branch");if(branch===this.#branch)throw Error("Branch must differ");
    const next=this.#scheduler.next();
    if(next&&next.at<=this.#world.time)throw Error("Fork requires a settled simulation boundary");
    const plan=scStages(stages,this.#world.time);
    if(!Array.isArray(signals))throw Error("Invalid branch signals");
    if(typeof paged!=="boolean")throw Error("Invalid fork storage mode");
    // Opt-in bounded fork shares immutable external references while
    // copying resident rows and mutable state. Keep legacy fork as
    // the compatibility default, including its codec normalization.
    let child;
    if(paged){
      const storage=this.#world.historyStorageStats().events;
      child=HistoricalRun.restoreParts({registry:this.#registry,parts:this.checkpointParts(),
        historyOptions:{historyPageRows:storage.pageRows,historyCachePages:storage.cacheLimit}});
      child.world.clearHistoryCache();
    }else child=HistoricalRun.restore({registry:this.#registry,checkpoint:this.checkpoint()});
    child.#parent={branch:this.#branch,time:this.#world.time,eventCount:this.#world.eventCount,revision:this.#world.revision};
    child.#branch=branch;child.#history=child.#makeHistory();child.#stages=plan;child.#cursor=0;child.#playable=false;
    for(const signal of signals)child.#scheduler.schedule(scText(signal.rule,"branch signal rule"),signal);
    return child;
  }
}

export { ScenarioRegistry, HistoricalRun };
