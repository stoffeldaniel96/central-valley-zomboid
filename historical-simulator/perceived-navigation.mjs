// Route selection from explicitly supplied perceived conditions. This graph
// represents known topology, not omniscient access to actual geometry.
import {NavigationGraph} from "./navigation.mjs";
const U=1000000n,cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n,positive=x=>nat(x)&&x>0n,ratio=x=>nat(x)&&x<=U;
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const pathKinds=["established","constructed","improvised"];
function referenceRoutePreference(){return {version:1,id:"reference.route-preference",timeWeight:1n,effortTicks:4n,riskTicks:20n,pathPenalty:{established:0n,constructed:1n,improvised:5n}}}
class PerceivedNavigation{
 #graph;#definition;#edges;#profile;
 constructor({knownGraph,preference=referenceRoutePreference()}){
  this.#graph=new NavigationGraph(knownGraph);this.#definition=this.#graph.definition();this.#edges=new Map(this.#definition.edges.map(e=>[e.id,e]));
  const p=structuredClone(preference);
  if(p?.version!==1||!token(p.id)||!positive(p.timeWeight)||!nat(p.effortTicks)||!nat(p.riskTicks)||!p.pathPenalty||Object.keys(p.pathPenalty).length!==3||pathKinds.some(k=>!nat(p.pathPenalty[k]))||Object.keys(p).length!==6)throw Error("Invalid route preference");
  this.#profile=p;
 }
 definition(){return structuredClone(this.#profile)}
 choose({actor,at,revision,from,to,mode,access=[],observations,prior=null,workBudget=100000}){
  if(!nat(actor)||!nat(at)||!Number.isSafeInteger(revision)||revision<0||!Array.isArray(observations)||observations.length>this.#edges.size)throw Error("Invalid route observation boundary");
  const p=this.#profile,seen=new Map(),tags=new Set(access);
  for(const o of observations){
   if(!o||!this.#edges.has(o.edge)||seen.has(o.edge)||typeof o.available!=="boolean"||!positive(o.expectedTicks)||!ratio(o.effort)||!ratio(o.risk)||!pathKinds.includes(o.pathKind)||!nat(o.observedAt)||o.observedAt>at||o.sourceEvent!==null&&(!Number.isSafeInteger(o.sourceEvent)||o.sourceEvent<1))throw Error("Invalid perceived edge");
   const e=this.#edges.get(o.edge),components={time:o.expectedTicks*p.timeWeight,effort:o.effort*p.effortTicks/U,risk:o.risk*p.riskTicks/U,path:p.pathPenalty[o.pathKind]};
   const eligible=o.available&&e.modes.includes(mode)&&e.requires.every(x=>tags.has(x))&&e.capacity>=1n;
   seen.set(o.edge,{edge:o.edge,available:o.available,eligible,expectedTicks:o.expectedTicks,effort:o.effort,risk:o.risk,pathKind:o.pathKind,observedAt:o.observedAt,sourceEvent:o.sourceEvent,components,cost:Object.values(components).reduce((n,x)=>n+x,0n)});
  }
  // Unknown edges are not silently assumed to be open. All weights are
  // perceived generalized resistance, NOT physical travel time.
  const snapshot={revision,changes:this.#definition.edges.map(e=>{
   const o=seen.get(e.id);
   return {edge:e.id,open:o?.eligible??false,...(o?{ticks:o.cost,...(o.sourceEvent===null?{}:{sourceEvent:o.sourceEvent})}:{})};
  })};
  const route=this.#graph.plan({from,to,mode,access,snapshot,workBudget});
  const chosen=route.status==="found"?route.legs.map(e=>seen.get(e.edge)):null;
  let previous=null;
  if(prior!==null){
   if(prior.classification!=="perceived-route-decision"||prior.actor!==actor||prior.graph!==this.#definition.id||prior.to!==to||prior.mode!==mode||!nat(prior.at)||prior.at>at||prior.revision>revision||prior.status!=="found"||!Array.isArray(prior.nodes)||!Array.isArray(prior.edges)||prior.nodes.length!==prior.edges.length+1)throw Error("Invalid prior route decision");
   const i=prior.nodes.indexOf(from);
   if(i<0)previous={comparable:false,reason:"outside-prior-route"};
   else{
    const suffix=prior.edges.slice(i),rows=suffix.map((old,j)=>{
     const e=this.#edges.get(old.edge);if(!e||e.from!==prior.nodes[i+j]||e.to!==prior.nodes[i+j+1])throw Error("Invalid prior route continuity");
     return {edge:old.edge,before:old,current:seen.get(old.edge)??null};
    });
    if(prior.nodes.at(-1)!==to)throw Error("Invalid prior destination");
    const blocked=rows.filter(r=>!r.current?.eligible).map(r=>({edge:r.edge,reason:r.current?"perceived-unavailable-or-restricted":"no-current-observation",sourceEvent:r.current?.sourceEvent??null}));
    previous={comparable:true,edges:suffix.map(x=>x.edge),blocked,cost:blocked.length?null:rows.reduce((n,r)=>n+r.current.cost,0n),changes:rows.filter(r=>!r.current||r.before.cost!==r.current.cost||r.before.eligible!==r.current.eligible||r.before.sourceEvent!==r.current.sourceEvent||r.before.pathKind!==r.current.pathKind||["time","effort","risk","path"].some(k=>r.before.components?.[k]!==r.current.components[k])).map(r=>({edge:r.edge,before:r.before.components,current:r.current?.components??null,sourceEvent:r.current?.sourceEvent??null}))};
   }
  }
  const edges=chosen?.map(x=>x.edge)??[],same=previous?.comparable&&previous.edges.length===edges.length&&previous.edges.every((x,i)=>x===edges[i]);
  let reason;
  if(route.status==="work-budget")reason="search-incomplete";
  else if(route.status!=="found")reason="no-known-feasible-route";
  else if(!previous)reason="initial-choice";
  else if(!previous.comparable)reason="replan-from-new-location";
  else if(same)reason="retained-route";
  else if(previous.blocked.length)reason="prior-route-perceived-blocked";
  else if(route.ticks<previous.cost)reason="lower-perceived-resistance";
  else reason="deterministic-equal-cost-choice";
  const events=[...new Set([...(chosen??[]).map(x=>x.sourceEvent),...(previous?.changes??[]).map(x=>x.sourceEvent),...(previous?.blocked??[]).map(x=>x.sourceEvent)].filter(Number.isSafeInteger))].sort(cmp);
  return {classification:"perceived-route-decision",profile:structuredClone(p),actor,at,revision,graph:this.#definition.id,from,to,mode,status:route.status,work:route.work,reason,changed:route.status==="found"&&previous?.comparable===true?!same:null,nodes:route.nodes??null,edges:chosen,perceivedCost:route.ticks??null,expectedTravelTicks:chosen?chosen.reduce((n,x)=>n+x.expectedTicks,0n):null,previous,sourceEvents:events,limitations:["Perceived resistance is not physical travel time or verified geometry","This is model attribution, not a committed movement or remembered motive"]};
 }
}
export {referenceRoutePreference,PerceivedNavigation};
