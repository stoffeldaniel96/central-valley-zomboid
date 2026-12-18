// Exact-person competition over simultaneously due departure opportunities.
// A forecast is neither an occurrence nor permission to bypass domain checks.
import {attachAnticipation} from "./commitment-anticipation.mjs";
import {departure,restIntent,scheduled,departureIntent,departureChoices,combineActivityChoices} from "./activity-choice.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {compileMotivation} from "./motivation-template.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {allocateOpportunities} from "./opportunity-competition.mjs";
import {normalizeInstrumental,compileInstrumental} from "./instrumental-opportunities.mjs";
import {normalizeExploration,explorationWeight} from "./opportunity-exploration.mjs";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const identical=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
function installActivityCompetition(scheduler,{commitments,motivation,measure,instrumental=null,plan=null,exploration=null,evidence=null,individualResources=null,effortLedger=null,actorMotivations=[],anticipation=null,planVerification=null,rule="activity.competition"}){
 if(!commitments||!token(rule)||instrumental===null&&typeof measure!=="function"||instrumental!==null&&typeof plan!=="function")throw Error("Invalid activity competition");
 if(exploration!==null&&typeof evidence!=="function")throw Error("Exploration requires an evidence adapter");
 // The generic ranker has no legacy allocation or exploration weighting.
 // Its explicit resources and common graph define the decision contract.
 if(individualResources!==null&&(!Array.isArray(individualResources)||individualResources.length>128||new Set(individualResources).size!==individualResources.length||!individualResources.includes("time")||individualResources.some(k=>typeof k!=="string"||!k.length)||instrumental===null||exploration!==null))throw Error("Invalid individual activity resource binding");
 const resources=individualResources===null?null:[...individualResources].sort(cmp);
 const sharedEffort=effortLedger!==null;
 if(sharedEffort&&(!resources?.includes("effort")||!effortLedger.boundTo(scheduler.world)))throw Error("Invalid shared activity ledger");
 if(planVerification!==null&&(!sharedEffort||planVerification.configuration?.version!==1||typeof planVerification.verify!=="function"))throw Error("Invalid activity plan verification adapter");
 if(anticipation!==null&&(!sharedEffort||anticipation.configuration?.version!==1||typeof anticipation.project!=="function"))throw Error("Invalid activity anticipation adapter");
 function planned(actor,alternatives){
  const world=scheduler.world,graph=plan({world,actor,alternatives:structuredClone(alternatives)});
  return anticipation===null?graph:attachAnticipation(graph,anticipation.project({actor,alternatives,roots:graph.roots,at:world.time,before:world.eventCount+1}));
 }
 const explorationPolicy=exploration===null?null:normalizeExploration(exploration);
 const model=compileMotivation(motivation),limits=instrumental===null?null:normalizeInstrumental(instrumental),sources=new Map(),decisions=new Map();
 const priorities=new Map(),personalModels=new Map();
 if(!Array.isArray(actorMotivations)||actorMotivations.length>4096||actorMotivations.length&&!resources)throw Error("Invalid individual motivation overrides");
 for(const x of actorMotivations){
  if(typeof x?.actor!=="bigint"||x.actor<0n||x.actor>=scheduler.world.total||personalModels.has(x.actor))throw Error("Invalid individual motivation actor");
  personalModels.set(x.actor,compileMotivation(x.motivation));
 }
 const personalProfile=[...personalModels].sort(([a],[b])=>cmp(a,b)).map(([actor,m])=>({actor,motivation:m.definition}));
 const modelFor=actor=>personalModels.get(actor)??model;
 let epoch=null,binding=null;
 function refresh(){if(epoch!==scheduler.time){decisions.clear();epoch=scheduler.time}}
 function preview(task,actor,prospective=false){
  const source=sources.get(task.rule);if(!source||task.at!==scheduler.time)return null;
  const x=source(structuredClone(task),actor,prospective);
  if(x===null||x===undefined)return null;
  if(x.actor!==actor||!token(x.owner)||typeof x.duration!=="bigint"||x.duration<=0n||typeof x.weight!=="number"||!Number.isFinite(x.weight)||x.weight<=0)throw Error("Invalid activity opportunity projection");
  return commitments.canAcquire(actor,x.owner,x.duration)?x:null;
 }
 function individual(actor,alternatives,graph){
  const {template,state}=scheduler.world.locate(actor);
  if(sharedEffort&&graph.initial.effort!==effortLedger.effortState(actor).available)throw Error("Invalid shared effort opening");
  return {actor,subject:{template,state,tags:["scope:activity-choice"]},
   opening:{actor,revision:scheduler.world.revision,at:epoch,quantities:graph.initial},
   resources,motivation:modelFor(actor).definition,graph,limits,choices:departureChoices(graph,alternatives,resources)};
 }
 function summarizeRanking(decision){
  return {actor:decision.actor,selected:decision.selected,projections:decision.candidates.map(({id,costs,...projection})=>({id,projection:{...projection,costs}})),complete:decision.complete};
 }
 function collect(actor,current=null){
  const options=current?[current]:[],ids=new Set(options.map(x=>x.owner));
  for(const id of [...sources.keys()].sort(cmp))for(const pending of scheduler.pendingExplicit(id)){
   if(pending.at!==epoch)continue;
   const x=preview(pending,actor,binding!==null);
   if(!x)continue;
   if(ids.has(x.owner))throw Error("Duplicate simultaneous activity owner");
   ids.add(x.owner);options.push(x);
   if(options.length>64)throw Error("Too many simultaneous individual opportunities");
  }
  return {options,ids,alternatives:options.slice().sort((a,b)=>cmp(a.owner,b.owner))};
 }
 function scheduledOffers(actor,alternatives,graph){
  const input=individual(actor,alternatives,graph);
  return {sharedEffort,
   offers:alternatives.map(x=>({id:x.owner,operation:x.context.kind==="rest"?restIntent:departure,input:{...x,at:epoch},view:{kind:x.context.kind},causes:[...new Set([...(x.context.recognition?.rows??[]).map(r=>r.sourceEvent),x.context.discovery?.event,x.context.siteReport?.event,...(x.context.localDelivery||x.context.kind==="portablePurchase"?[x.context.sourceEvent]:[]),...(x.context.journey?.causes??[]),...(x.context.storageRoute?.causes??[]),...(x.context.earningsUse?.causes??[]),...(x.context.readiness?.causes??[]),...(x.context.collection?.causes??[]),...(graph.calendar?.windows.map(w=>w.agreement)??[])].filter(Number.isSafeInteger))].sort((a,b)=>a-b)})),
   compose:cognitive=>combineActivityChoices(input,cognitive,binding.configuration.duration,sharedEffort),
   remember({record,decision}){decisions.set(actor,{...summarizeRanking(decision),jointEvent:record.id})}
  };
 }
 function bindConcerns({scheduler:clock,commitments:shared,id,priority,duration,replay,record,ledger}){
  if(binding||!resources||sharedEffort&&ledger!==effortLedger||shared!==commitments||clock!==scheduler||!shared?.boundTo(clock.world)||
     [...priorities.values()].some(p=>!Number.isSafeInteger(p)||p<=priority))throw Error("Incompatible joint activity boundary");
  const configuration={rule,id,priority,duration,...(sharedEffort?{sharedEffort:true}:{}),...(personalProfile.length?{actorMotivations:personalProfile}:{}),...(anticipation?{anticipation:structuredClone(anticipation.configuration)}:{}),...(planVerification?{planVerification:structuredClone(planVerification.configuration)}:{})};
  function frontier(){
   refresh();
   return [...decisions.values()].filter(d=>d.jointEvent).map(d=>d.jointEvent).sort(cmp);
  }
  binding={configuration,replay,record};
  const operations=[departureIntent(configuration)];
  if(sharedEffort)operations.push(departureIntent(configuration,restIntent));
  return {operations,frontier,verifyInput(d){
   const alternatives=d.offers.filter(o=>scheduled(o.operation)).map(({input:{at,...x}})=>x);
   if(planVerification&&alternatives.length&&planVerification.verify(d)!==true)return false;
   if(!anticipation||!alternatives.length)return d.input.graph?.calendar===undefined;
   const expected=anticipation.project({actor:d.actor,alternatives,roots:d.input.graph.roots,at:d.at,before:d.openingEventCount+1});
   return identical(expected,d.input.graph.calendar)&&d.offers.filter(o=>scheduled(o.operation)).every(o=>expected.windows.every(w=>o.causes.includes(w.agreement)));
  },decided(actor){refresh();return decisions.has(actor)},open(actor){
   refresh();
   if(decisions.has(actor))throw Error("Duplicate joint activity decision");
   const {alternatives}=collect(actor);
   if(!alternatives.length)return null;
   if(decisions.size>=4096)throw Error("Activity competition exceeds detailed decision budget");
   const graph=planned(actor,alternatives);
   return scheduledOffers(actor,alternatives,graph);
  }};
 }
 function history(id,actor,at=epoch){
  if(!Number.isSafeInteger(id)||id<1||id>scheduler.world.eventCount)throw Error("Invalid joint activity witness");
  const e=scheduler.world.events(id-1,1)[0],d=e?.evidence?.cognitiveChoice;
  if(!binding||e?.id!==id||e.at!==at||d?.profile!==binding.configuration.id||d.actor!==actor||
     !d.offers.some(o=>scheduled(o.operation)))throw Error("Invalid joint activity witness");
  return d;
 }
 function stillEligible(current,id){
  const {actor,owner}=current,world=scheduler.world,revision=world.revision,d=history(id,actor);
  const alternatives=d.offers.filter(o=>scheduled(o.operation)).map(({input:{at,...x}})=>x);
  if(!scheduled(d.selectedOperation)||d.decision.selected!==owner||!identical(current,alternatives.find(x=>x.owner===owner))||
     world.locate(actor).state!==d.input.subject.state)return false;
  // Changes to another resident's journal need not invalidate this choice.
  // Rebuild this person's forecast with the original set of options.
  const g=planned(actor,alternatives),prior=d.input.graph;
  if(world.revision!==revision||world.time!==epoch)throw Error("Activity measurement mutated world");
  return identical(g.calendar??null,prior.calendar??null)&&["initial","metrics","roots"].every(k=>Object.entries(g[k]).every(([key,value])=>identical(value,prior[k][key])))&&
   identical(g.actions,prior.actions.filter(a=>!d.offers.some(o=>!scheduled(o.operation)&&o.id===a.id)));
 }
 function authorize(task,actor,owner){
  if(typeof actor!=="bigint"||actor<0n||!token(owner)||!sources.has(task.rule)||task.at!==scheduler.time)throw Error("Invalid activity arbitration request");
  refresh();const world=scheduler.world,rev=world.revision;
  // Bound sources keep remote conditions out of prospective ranking even
  // on days when no concern happens to be due.
  const current=preview(task,actor,binding!==null);
  if(world.revision!==rev)throw Error("Activity preview mutated world");
  if(!current||current.owner!==owner)return false;
  if(commitments.owner(actor)!==null)return false;
  function allowed(){
   const result=decisions.get(actor);
   if(result.selected!==owner)return false;
   if(!binding)return true;
   const beforeAdmission=world.revision,admitted=preview(task,actor);
   if(world.revision!==beforeAdmission||world.time!==epoch)throw Error("Activity admission mutated world");
   return identical(admitted,current)&&(!result.jointEvent||stillEligible(current,result.jointEvent));
  }
  if(!decisions.has(actor)){
   if(decisions.size>=4096)throw Error("Activity competition exceeds detailed decision budget");
   const {options,ids,alternatives}=collect(actor,current);
   const person=world.locate(actor),subject={template:person.template,state:person.state,tags:["scope:activity-choice"]};
   const graph=limits===null?null:planned(actor,alternatives);
   if(sharedEffort){
    if(!binding||world.revision!==rev||world.time!==epoch)throw Error("Invalid scheduled effort boundary");
    const scheduled=scheduledOffers(actor,alternatives,graph);
    scheduled.remember(binding.record(actor,scheduled));
    return allowed();
   }
   if(resources!==null){
    const decision=rankIndividualChoices(individual(actor,alternatives,graph));
    if(world.revision!==rev||world.time!==epoch)throw Error("Activity measurement mutated world");
    decisions.set(actor,summarizeRanking(decision));
    return allowed();
   }
   const projected=limits===null?null:compileInstrumental(graph,limits);
   if(projected&&Object.keys(projected.roots).some(k=>!ids.has(k)))throw Error("Unbound instrumental departure");
   const diagnostics=[],explorationDiagnostics=[];
   function weight(x,projection){
    if(!explorationPolicy||!projection.eligible)return x.weight;
    const observed=evidence({world,actor,opportunity:structuredClone(x)});
    // Null means this domain has no configured information-value signal.
    if(observed===null)return x.weight;
    const detail=explorationWeight(explorationPolicy,observed,epoch),weighted=x.weight*detail.multiplier;
    explorationDiagnostics.push({id:x.owner,baseScore:projection.score,baseWeight:x.weight,...detail,weightedScore:projection.score*weighted});return weighted;
   }
   const candidates=options.map(x=>{
    if(projected){const projection=projected.evaluate({owner:x.owner,model,subject});diagnostics.push({id:x.owner,projection});return {id:x.owner,ranges:[{start:actor,end:actor+1n}],maximum:1n,claims:[],weight:weight(x,projection),project:()=>projection};}
    const m=measure({world,actor,opportunity:structuredClone(x),alternatives:structuredClone(options.slice().sort((a,b)=>cmp(a.owner,b.owner)))});
    if(!m||!m.current||!m.after)throw Error("Missing activity motivation measurements");
    const projection=model.evaluate({subject,current:m.current,after:m.after});
    return {id:x.owner,ranges:[{start:actor,end:actor+1n}],maximum:1n,claims:[],weight:weight(x,projection),project:()=>projection};
   });
   if(world.revision!==rev)throw Error("Activity measurement mutated world");
   const result=allocateOpportunities({candidates,capacities:new Map(),seed:"activity:"+actor+":"+epoch});
   decisions.set(actor,{actor,selected:result.allocations[0]?.id??null,...(projected?{projections:diagnostics.sort((a,b)=>cmp(a.id,b.id))}:{}),...(explorationPolicy?{exploration:explorationDiagnostics.sort((a,b)=>cmp(a.id,b.id))}:{})});
  }
  return allowed();
 }
 const jointProfile=()=>binding?{...binding.configuration,priorities:[...priorities].sort(([a],[b])=>cmp(a,b))}:null;
 const snapshot=()=>({version:1,...(binding?{joint:jointProfile()}:{}),motivation:model.definition,...(personalProfile.length?{actorMotivations:personalProfile}:{}),...(limits?{instrumental:limits}:{}),...(resources?{individualResources:resources}:{}),...(explorationPolicy?{exploration:explorationPolicy}:{}),sources:[...sources.keys()].sort(cmp),epoch:scheduler.time,decisions:epoch===scheduler.time?[...decisions.values()].sort((a,b)=>cmp(a.actor,b.actor)):[]});
 scheduler.register({id:rule,execute:()=>{throw Error("Activity competition has no direct activations")},saveState:snapshot,loadState:s=>{
  if(s?.version!==1||s.epoch!==scheduler.time||!same(s.joint??null,jointProfile())||!same(s.motivation,model.definition)||!same(s.actorMotivations??[],personalProfile)||!same(s.instrumental??null,limits)||!same(s.exploration??null,explorationPolicy)||!same(s.individualResources??null,resources)||!same(s.sources,[...sources.keys()].sort(cmp))||!Array.isArray(s.decisions)||s.decisions.length>4096)throw Error("Incompatible activity competition checkpoint");
  epoch=s.epoch;decisions.clear();
  for(const x of s.decisions){if(typeof x.actor!=="bigint"||x.actor<0n||decisions.has(x.actor)||x.selected!==null&&!token(x.selected))throw Error("Invalid activity decision checkpoint");scheduler.world.locate(x.actor);
   if(Object.hasOwn(x,"jointEvent")){
    history(x.jointEvent,x.actor);
    const actual={...summarizeRanking(binding.replay(x.jointEvent).decision),jointEvent:x.jointEvent};
    if(!identical(x,actual))throw Error("Invalid joint activity checkpoint");
    decisions.set(x.actor,actual);continue;
   }
   if(sharedEffort)throw Error("Missing scheduled effort decision");
   decisions.set(x.actor,{actor:x.actor,selected:x.selected,...(limits?{projections:structuredClone(x.projections??[])}:{}),...(resources?{complete:x.complete===true}:{}),...(explorationPolicy?{exploration:structuredClone(x.exploration??[])}:{})})}
 }});
 return {registerSource(id,provider,priority){
  if(!token(id)||sources.has(id)||typeof provider!=="function"||binding&&(!Number.isSafeInteger(priority)||priority<=binding.configuration.priority))throw Error("Invalid activity competition source");
  sources.set(id,provider);priorities.set(id,priority);
 },authorize,bindConcerns,
 verifyIntent(actor,owner,at,id){
  const d=history(id,actor,at);
  if(d.selectedOperation!==departure||binding.replay(id).decision.selected!==owner)throw Error("Invalid scheduled departure intent");
 },
 witness(actor,owner){refresh();const d=decisions.get(actor);return d?.selected===owner?d.jointEvent??null:null},
 decision(actor){refresh();return structuredClone(decisions.get(actor)??null)}};
}
export {installActivityCompetition};
