import { MacroWorld } from "./macro-world.mjs";
import { registerReferenceForces } from "./forces.mjs";
import { OpportunityRegistry, OpportunityResolver } from "./opportunities.mjs";
import { ActivationScheduler, createMaintenanceRule } from "./activation.mjs";
import { ResourceNetwork } from "./network.mjs";
import { InteractionRegistry, InteractionEngine } from "./interactions.mjs";

// Synthetic scale/heterogeneity benchmark; not a calibrated world.
function benchInt(n,k,min=1,max=1000000){if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("Invalid "+k);return n}

function benchRand(seed){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x}}

function benchTemplate(id,metric,forceId,capacity,drain,resource,states=["living","dead"]){
  const live=states.filter(s=>s!=="dead");
  return {id,tags:[forceId==="viability.energy"?"requires:energy":"requires:water",...(id==="human"?["contact-host"]:[])],states,lifecycle:{transitions:[...live.map(from=>({from,to:"dead",via:"exhaustion"})),...(id==="human"?[{from:"living",to:"ill",via:"interaction"}]:[])],requirements:[{id:resource,forceId,metric,states:live,capacity,drain,onExhaustion:"dead",resource:{id:resource,unit:"q",perReserve:1}}]}};
}

function createBenchmarkWorld({regions=1000,pairs=4,scale=1000,seed=42,ticks=12,budget=32}={}){
  benchInt(regions,"regions",2,100000);benchInt(pairs,"pairs",1,Math.floor(regions/2));benchInt(scale,"scale",1,1000000000);benchInt(ticks,"ticks",1,1000000);benchInt(budget,"budget",1,1000000);benchInt(seed,"seed",0,0xffffffff);
  const random=benchRand(seed),mult=BigInt(scale),cells=[],groups=[],totals=new Map(),active=2*pairs;
  const add=(arr,template,state,count)=>{if(!count)return;arr.push({template,state,count});const key=JSON.stringify([template,state]);totals.set(key,(totals.get(key)??0n)+count)};
  for(let i=0;i<regions;i++){
    const populations=[],humans=BigInt(20+random()%21)*mult,cattle=BigInt(5+random()%11)*mult,trees=BigInt(50+random()%101)*mult;
    add(populations,"human","living",humans-(i<active&&i%2===0?1n:0n));
    if(i<active&&i%2===0)add(populations,"human","ill",1n);
    add(populations,"cattle","living",cattle);add(populations,"tree","living",trees);
    if(i<active)add(populations,"seedling","living",BigInt(1+i%3)*mult);
    cells.push({id:"r"+String(i).padStart(6,"0"),populations});
  }
  for(let i=0;i<cells.length;i+=1000){
    const children=cells.slice(i,i+1000+(cells.length-i===1001?1:0)),counts=new Map();
    for(const cell of children)for(const p of cell.populations){const k=JSON.stringify([p.template,p.state]);counts.set(k,(counts.get(k)??0n)+p.count)}
    groups.push({id:"g"+i,children,populations:[...counts].map(([k,count])=>{const [template,state]=JSON.parse(k);return {template,state,count}})});
    if(children.length===1001)i++;
  }
  const templates=[benchTemplate("human","energyBalance","viability.energy",1000,2,"food",["living","ill","dead"]),benchTemplate("cattle","energyBalance","viability.energy",1200,3,"food"),benchTemplate("tree","waterBalance","viability.water",2000,1,"water"),benchTemplate("seedling","waterBalance","viability.water",11,1,"water")];
  const world=new MacroWorld({id:"heterogeneous-"+seed,templates,populations:[...totals].map(([k,count])=>{const [template,state]=JSON.parse(k);return {template,state,count}})});
  if(groups.length>1){world.partition("world",groups.map(({id,populations})=>({id,populations})));for(const g of groups)world.partition(g.id,g.children)}
  else world.partition("world",cells);
  const scheduler=new ActivationScheduler({world}),network=new ResourceNetwork({world}),opportunities=new OpportunityRegistry(),forces=registerReferenceForces();
  for(const [resource,tag] of [["food","requires:energy"],["water","requires:water"]])opportunities.register({id:"maintain."+resource,facts:["accessible"],selector:{all:[tag,"phase:metabolic"]},effect:{kind:"activity",restore:{requirement:resource,amount:4}},costs:[{id:resource,unit:"q",perEntity:4}]});
  const movers=[];
  for(let i=0;i<pairs;i++){
    const source=cells[i*2].id,target=cells[i*2+1].id;
    for(const region of [source,target]){
      world.defineResource({region,id:"food",unit:"q",amount:0});
      world.defineResource({region,id:"water",unit:"q",amount:0});
      world.defineCondition({region,id:"service",value:true});
    }
    network.addDerivedCondition({id:"delivery-"+i,target:{region:target,id:"service"},sources:[{region:source,id:"service",value:true}]});
    network.addProduction({id:"produce-"+i,boundary:"synthetic harvest",outputs:[{region:source,id:"food",unit:"q",perBatch:1,target:400n*mult}],maxBatches:400n*mult,period:4,first:2,priority:-20,requirements:[{region:source,id:"service",value:true}],workers:{region:source,template:"human",state:"living",batchesPerWorker:40}});
    network.addRoute({id:"route-"+i,from:source,to:target,resource:"food",unit:"q",target:200n*mult,capacity:200n*mult,sourceFloor:100n*mult,period:4,first:2,priority:-10,requirements:[{region:target,id:"service",value:true}]});
    // Water is finite and initial stocks are deliberately absent. Seedlings
    // therefore reach a mandatory deadline at tick 11.
    const first=[...world.ranges(source,"ill","human")][0];movers.push({source,target,ordinal:first.start});
  }
  network.install(scheduler);
  const resolver=new OpportunityResolver({world,forces,registry:opportunities});
  scheduler.register(createMaintenanceRule({resolver,registry:opportunities,context:()=>({tags:["phase:metabolic"],facts:{accessible:true}})}));
  const interactions=new InteractionRegistry();interactions.register({id:"contact",roles:[{id:"source",selector:{all:["contact-host"],states:["ill"]}},{id:"target",selector:{all:["contact-host"],states:["living"]},to:"ill"}],period:3,first:3,maxBatches:2});
  const engine=new InteractionEngine({world,registry:interactions});let encounterChecks=0;const preview=engine.preview.bind(engine);engine.preview=(...args)=>{encounterChecks++;return preview(...args)};engine.install(scheduler);
  scheduler.register({id:"migration",execute:({activation,time,schedule})=>{
    const m=movers[activation.payload],e=world.locate(m.ordinal),to=e.region===m.source?m.target:m.source;
    world.transferEntity({ordinal:m.ordinal,expectedRevision:world.revision,to,reason:"Benchmark migration"});
    schedule("migration",{key:String(activation.payload),at:time+4n,priority:-5,payload:activation.payload});
  }});
  for(let i=0;i<movers.length;i++)scheduler.schedule("migration",{key:String(i),at:4,priority:-5,payload:i});
  scheduler.register({id:"signal",execute:({activation})=>world.setCondition({region:movers[0].source,id:"service",value:activation.payload,reason:"Benchmark service change"})});
  if(ticks>=6)scheduler.schedule("signal",{key:"off",at:6,priority:-2000,payload:false});
  if(ticks>=10)scheduler.schedule("signal",{key:"on",at:10,priority:-2000,payload:true});
  return {world,scheduler,config:{regions,pairs,scale,seed,ticks,budget},encounterChecks:()=>encounterChecks};
}

function runBenchmark(config={},instrument={}){
  const now=instrument.now??(()=>Date.now()),mem=instrument.memory??(()=>null),start=now(),memoryStart=mem();
  const {world,scheduler,config:c,encounterChecks}=createBenchmarkWorld(config);
  const buildMs=now()-start,memoryBuilt=mem(),initStart=now();scheduler.next();
  const initialPlanMs=now()-initStart,initialChecks=encounterChecks(),before=world.lifecycleStats(),beforeQueue=scheduler.queueStats();
  let calls=0,units=0,activations=0,clockJumps=0,commits=0,worstSliceMs=0,elapsed=0,result;
  const t0=now();
  do{
    const s=now();result=scheduler.advance(c.ticks,{budget:c.budget});worstSliceMs=Math.max(worstSliceMs,now()-s);
    calls++;units+=result.units;activations+=result.activations;clockJumps+=result.clockJumps;commits+=result.commits;
    if(calls>1000000)throw Error("Benchmark did not converge");
  }while(!result.complete);
  elapsed=now()-t0;const memoryAdvanced=mem(),after=world.lifecycleStats(),afterQueue=scheduler.queueStats(),auditStart=now();
  const summary=world.summary(),events=world.events(),kinds={};let stockDebits=0n,stockCredits=0n;
  for(const e of events){
    kinds[e.kind]=(kinds[e.kind]??0)+1;
    for(const r of [...(e.resources??[]),...(e.opportunity?.resources??[])]){
      if(r.after<0n||r.before-(r.debit??0n)+(r.credit??0n)!==r.after)throw Error("Stock conservation failed");
      stockDebits+=r.debit??0n;stockCredits+=r.credit??0n;
    }
    if(e.flowKind==="transport"&&e.resources.reduce((n,r)=>n+r.credit-r.debit,0n)!==0n)throw Error("Transport conservation failed");
  }
  let end=0n,ownershipIntervals=0;
  for(const r of world.ownershipRanges()){
    if(r.start!==end||world.locate(r.start).region!==r.region||world.locate(r.end-1n).region!==r.region)throw Error("Ownership conservation failed");
    end=r.end;ownershipIntervals++;
  }
  if(end!==world.total||summary.total!==world.total||events.length!==commits||world.time!==BigInt(c.ticks))throw Error("Benchmark conservation failed");
  const auditMs=now()-auditStart;
  const json=JSON.stringify(events,(_,v)=>typeof v==="bigint"?String(v):v);
  let hash=2166136261;for(let i=0;i<json.length;i++)hash=Math.imul(hash^json.charCodeAt(i),16777619)>>>0;
  return {config:c,represented:String(world.total),segments:summary.segments,ownershipIntervals,leaves:summary.leaves,buildMs,initialPlanMs,advanceMs:elapsed,auditMs,worstSliceMs,calls,units,activations,clockJumps,commits,kinds,stockDebits:String(stockDebits),stockCredits:String(stockCredits),dead:String(summary.counts.dead??0n),historyHash:hash.toString(16).padStart(8,"0"),ledgerJsonChars:json.length,initialEncounterChecks:initialChecks,subsequentEncounterChecks:encounterChecks()-initialChecks,lifecycle:{materializations:after.leafMaterializations-before.leafMaterializations,reindexes:after.leafReindexes-before.leafReindexes,dueLeaves:after.deadlineLeaves-before.deadlineLeaves,indexedLeaves:after.indexedLeaves},queue:{refreshes:afterQueue.refreshes-beforeQueue.refreshes,upserts:afterQueue.upserts-beforeQueue.upserts,removals:afterQueue.removals-beforeQueue.removals,pending:afterQueue.pending,legacyTasks:afterQueue.legacyTasks-beforeQueue.legacyTasks,deltaTasks:afterQueue.deltaTasks-beforeQueue.deltaTasks,deltaRemovals:afterQueue.deltaRemovals-beforeQueue.deltaRemovals,deltaCalls:afterQueue.deltaCalls-beforeQueue.deltaCalls},memory:{start:memoryStart,built:memoryBuilt,advanced:memoryAdvanced}};
}


function runDeadlineBurst({regions=1000,scale=1000,budget=1}={},instrument={}){
  benchInt(regions,"regions",2,100000);benchInt(scale,"scale",1,1000000000);benchInt(budget,"budget",1,1000000);
  const now=instrument.now??(()=>Date.now()),mem=instrument.memory??(()=>null),start=now(),memoryStart=mem();
  const world=new MacroWorld({id:"deadline-burst",templates:[benchTemplate("seedling","waterBalance","viability.water",10,1,"water")],populations:[{template:"seedling",state:"living",count:BigInt(regions)*BigInt(scale)}]});
  world.partition("world",Array.from({length:regions},(_,i)=>({id:"r"+i,count:scale})));
  const scheduler=new ActivationScheduler({world}),buildMs=now()-start,memoryBuilt=mem(),pre=world.lifecycleStats();
  const t0=now(),r=scheduler.advance(10,{budget}),advanceMs=now()-t0,memoryAdvanced=mem(),after=world.lifecycleStats();
  if(!r.complete||r.commits!==regions||world.summary().counts.dead!==world.total||world.eventCount!==regions)throw Error("Deadline burst conservation failed");
  return {config:{regions,scale,budget},represented:String(world.total),buildMs,advanceMs,units:r.units,commits:r.commits,dueLeaves:after.deadlineLeaves-pre.deadlineLeaves,materializations:after.leafMaterializations-pre.leafMaterializations,memory:{start:memoryStart,built:memoryBuilt,advanced:memoryAdvanced}};
}

export { createBenchmarkWorld, runBenchmark, runDeadlineBurst };
