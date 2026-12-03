// One actor, one opening position, one selected present use of capital.
// No domain execution, assent, income, or historical occurrence is synthesized.
import {compileMotivation} from "./motivation-template.mjs";
import {compileInstrumental} from "./instrumental-opportunities.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nonnegative=x=>typeof x==="bigint"&&x>=0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function rankCapitalChoices({actor,subject,position,motivation,graph,limits,choices}){
 if(!nonnegative(actor)||position?.actor!==actor||!nonnegative(position.balance)||!Array.isArray(choices)||choices.length>64)throw Error("Invalid capital decision");
 if(!choices.length){if(graph!==null)throw Error("Unbound capital projection");return {actor,selected:null,candidates:[],complete:true}}
 if(graph?.initial?.cash!==position.balance)throw Error("Capital opening cash mismatch");
 const ids=new Set(),roots=new Set(Object.keys(graph.roots??{})),actions=new Map((graph.actions??[]).map(a=>[a.id,a]));
 for(const c of choices){
  if(!token(c.id)||ids.has(c.id)||!nonnegative(c.spend)||c.spend>position.balance||!roots.has(c.id))throw Error("Invalid capital choice");
  ids.add(c.id);const root=actions.get(graph.roots[c.id]);
  if(!root||(root.delta?.cash??0n)!==-c.spend||(root.minimum?.cash??0n)<c.spend)throw Error("Capital root cash mismatch");
 }
 if(ids.size!==roots.size)throw Error("Unbound capital projection");
 const model=compileMotivation(motivation),projection=compileInstrumental(graph,limits);
 const candidates=choices.map(c=>({id:c.id,spend:c.spend,...projection.evaluate({owner:c.id,model,subject})})).sort((a,b)=>cmp(a.id,b.id));
 if(candidates.some(x=>!x.complete))return {actor,selected:null,candidates,complete:false};
 const ranked=candidates.filter(x=>x.eligible).sort((a,b)=>b.score-a.score||cmp(a.id,b.id));
 return {actor,selected:ranked[0]?.id??null,candidates,complete:true};
}
// Explicit detailed encounter. A selected root may still be refused by
// the authority-owning domain; no automatic fallback or future execution.
function installCapitalAllocation(scheduler,{actor,firstAt,every,preview,execute},{rule="finance.capital-allocation",priority=4,seed=true}={}){
 if(!token(rule)||!nonnegative(actor)||!nonnegative(firstAt)||!nonnegative(every)||every===0n||typeof preview!=="function"||execute!==undefined&&typeof execute!=="function"||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||seed&&firstAt<scheduler.time)throw Error("Invalid capital allocation provider");
 const config={actor,firstAt,every},key=String(actor);
 const task=at=>({key,at,priority,payload:config});
 scheduler.register({id:rule,execute:({world,time,activation,schedule})=>{
  const p=activation.payload;
  if(activation.key!==key||p?.actor!==actor||p.firstAt!==firstAt||p.every!==every||time<firstAt||(time-firstAt)%every!==0n)throw Error("Invalid capital allocation activation");
  const rev=world.revision,person=world.locate(actor);
  if(person.template==="human"&&["susceptible","resistant","incubating"].includes(person.state)){
   const input=preview({world,actor,time});
   if(world.revision!==rev)throw Error("Capital preview mutated world");
   if(input!==null){
    if(input?.position?.revision!==rev||input.position.at!==time||input.position.actor!==actor)throw Error("Stale capital position");
    const decision=rankCapitalChoices({...input,actor,subject:{template:person.template,state:person.state,tags:["scope:capital-choice"]}});
    if(world.revision!==rev)throw Error("Capital projection mutated world");
    if(decision.selected!==null){
     const choice=input.choices.find(x=>x.id===decision.selected);
     if(execute)execute({world,actor,time,choice:structuredClone(choice),decision:structuredClone(decision),expectedRevision:rev});
     else {
      if(typeof input.dispatch!=="function")throw Error("Missing registered opportunity dispatcher");
      input.dispatch({decision:structuredClone(decision),expectedRevision:rev});
     }
    }
   }
  }
  schedule(rule,task(time+every));
 }});
 if(seed)scheduler.schedule(rule,task(firstAt));
 return rule;
}
export {rankCapitalChoices,installCapitalAllocation};
