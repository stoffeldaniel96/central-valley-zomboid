// Exact-person competition over simultaneously due departure opportunities.
// A forecast is neither an occurrence nor permission to bypass domain checks.
import {compileMotivation} from "./motivation-template.mjs";
import {allocateOpportunities} from "./opportunity-competition.mjs";
import {normalizeInstrumental,compileInstrumental} from "./instrumental-opportunities.mjs";
import {normalizeExploration,explorationWeight} from "./opportunity-exploration.mjs";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function installActivityCompetition(scheduler,{commitments,motivation,measure,instrumental=null,plan=null,exploration=null,evidence=null,rule="activity.competition"}){
 if(!commitments||!token(rule)||instrumental===null&&typeof measure!=="function"||instrumental!==null&&typeof plan!=="function")throw Error("Invalid activity competition");
 if(exploration!==null&&typeof evidence!=="function")throw Error("Exploration requires an evidence adapter");
 const explorationPolicy=exploration===null?null:normalizeExploration(exploration);
 const model=compileMotivation(motivation),limits=instrumental===null?null:normalizeInstrumental(instrumental),sources=new Map(),decisions=new Map();
 let epoch=null;
 function refresh(){if(epoch!==scheduler.time){decisions.clear();epoch=scheduler.time}}
 function preview(task,actor){
  const source=sources.get(task.rule);if(!source||task.at!==scheduler.time)return null;
  const x=source(structuredClone(task),actor);
  if(x===null||x===undefined)return null;
  if(x.actor!==actor||!token(x.owner)||typeof x.duration!=="bigint"||x.duration<=0n||typeof x.weight!=="number"||!Number.isFinite(x.weight)||x.weight<=0)throw Error("Invalid activity opportunity projection");
  return commitments.canAcquire(actor,x.owner,x.duration)?x:null;
 }
 function authorize(task,actor,owner){
  if(typeof actor!=="bigint"||actor<0n||!token(owner)||!sources.has(task.rule)||task.at!==scheduler.time)throw Error("Invalid activity arbitration request");
  refresh();const world=scheduler.world,rev=world.revision;
  const current=preview(task,actor);
  if(world.revision!==rev)throw Error("Activity preview mutated world");
  if(!current||current.owner!==owner)return false;
  if(commitments.owner(actor)!==null)return false;
  if(!decisions.has(actor)){
   if(decisions.size>=4096)throw Error("Activity competition exceeds detailed decision budget");
   const options=[current],ids=new Set([current.owner]);
   for(const id of [...sources.keys()].sort(cmp))for(const pending of scheduler.pendingExplicit(id)){
    if(pending.at!==scheduler.time)continue;
    const x=preview(pending,actor);
    if(!x)continue;
    if(ids.has(x.owner))throw Error("Duplicate simultaneous activity owner");
    ids.add(x.owner);options.push(x);
    if(options.length>64)throw Error("Too many simultaneous individual opportunities");
   }
   const person=world.locate(actor),subject={template:person.template,state:person.state,tags:["scope:activity-choice"]};
   const alternatives=options.slice().sort((a,b)=>cmp(a.owner,b.owner));
   const projected=limits===null?null:compileInstrumental(plan({world,actor,alternatives:structuredClone(alternatives)}),limits);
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
  return decisions.get(actor).selected===owner;
 }
 const snapshot=()=>({version:1,motivation:model.definition,...(limits?{instrumental:limits}:{}),...(explorationPolicy?{exploration:explorationPolicy}:{}),sources:[...sources.keys()].sort(cmp),epoch:scheduler.time,decisions:epoch===scheduler.time?[...decisions.values()].sort((a,b)=>cmp(a.actor,b.actor)):[]});
 scheduler.register({id:rule,execute:()=>{throw Error("Activity competition has no direct activations")},saveState:snapshot,loadState:s=>{
  if(s?.version!==1||s.epoch!==scheduler.time||!same(s.motivation,model.definition)||!same(s.instrumental??null,limits)||!same(s.exploration??null,explorationPolicy)||!same(s.sources,[...sources.keys()].sort(cmp))||!Array.isArray(s.decisions)||s.decisions.length>4096)throw Error("Incompatible activity competition checkpoint");
  epoch=s.epoch;decisions.clear();
  for(const x of s.decisions){if(typeof x.actor!=="bigint"||x.actor<0n||decisions.has(x.actor)||x.selected!==null&&!token(x.selected))throw Error("Invalid activity decision checkpoint");scheduler.world.locate(x.actor);decisions.set(x.actor,{actor:x.actor,selected:x.selected,...(limits?{projections:structuredClone(x.projections??[])}:{}),...(explorationPolicy?{exploration:structuredClone(x.exploration??[])}:{})})}
 }});
 return {registerSource(id,provider){if(!token(id)||sources.has(id)||typeof provider!=="function")throw Error("Invalid activity competition source");sources.set(id,provider)},authorize,decision(actor){refresh();return structuredClone(decisions.get(actor)??null)}};
}
export {installActivityCompetition};
