// One actor, one opening position, one selected present use of capital.
// No domain execution, assent, income, or historical occurrence is synthesized.
import {rankIndividualChoices,installDecisionBoundary} from "./individual-decision.mjs";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
const nonnegative=x=>typeof x==="bigint"&&x>=0n;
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
 const result=rankIndividualChoices({actor,subject,opening:{actor,quantities:graph.initial},resources:["cash"],motivation,graph,limits,choices:choices.map(c=>({id:c.id,costs:{cash:c.spend}}))});
 return {...result,candidates:result.candidates.map(({costs,...c})=>({id:c.id,spend:costs.cash,...c}))};
}
// Compatibility adapter: same rule IDs, task payloads and checkpoint shape.
function installCapitalAllocation(scheduler,{actor,firstAt,every,preview,execute},options={}){
 return installDecisionBoundary(scheduler,{actor,firstAt,every,preview,execute,rank:rankCapitalChoices,opening:x=>x.position,subjectTags:["scope:capital-choice"]},{rule:"finance.capital-allocation",...options});
}
export {rankCapitalChoices,installCapitalAllocation};
