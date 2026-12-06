// Exact-person route decision evidence. The model chooses from supplied
// perceptions; authoritative world movement remains a separate transaction.
const activityId="reference.perceived-route-decision.v1";
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const eventId=x=>Number.isSafeInteger(x)&&x>0;
const living=new Set(["susceptible","resistant","incubating","ill"]);
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function recordAt(world,id,actor){
 if(!eventId(id)||id>world.eventCount)throw Error("Invalid route decision event");
 const e=world.events(id-1,1)[0],r=e?.evidence?.routeDecision;
 if(e?.kind!=="activity"||e.activityId!==activityId||e.assessment||e.template!=="human"||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||r?.version!==1||r.decision?.actor!==actor||r.decision.at!==e.at||r.region!==e.region)throw Error("Route decision not owned by actor");
 return {event:e,record:r};
}
function priorAt(world,actor,priorEvent,topologyVersion){
 if(priorEvent===null)return null;
 const {record}=recordAt(world,priorEvent,actor);
 if(record.topologyVersion!==topologyVersion)throw Error("Prior route topology version mismatch");
 return record.decision.status==="found"?record.decision:null;
}
// Collect raw guidance provenance as well as direct observations. Inputs
// are validated by the trusted navigation model before the event commits.
function observationSources(inputs){
 const out=inputs.observations.map(x=>x.sourceEvent),g=inputs.guidance;
 if(g!==undefined){
  for(const x of g.known??[])out.push(x.observation.sourceEvent);
  for(const x of g.dependencies??[])out.push(x.sourceEvent);
  for(const x of g.sources??[]){out.push(x.accessEvent);for(const i of x.instructions)out.push(i.observation.sourceEvent)}
 }
 return out;
}
function commitRouteDecision(world,{expectedRevision,navigation,topologyVersion,nodeRegions,actor,from,to,mode,access=[],observations=[],guidance,priorEvent=null,workBudget=100000,contextCauses=[],purpose="destination"}){
 if(world.revision!==expectedRevision)throw Error("Stale route decision");
 if(!["destination","exploration"].includes(purpose))throw Error("Invalid route decision purpose");
 if(typeof actor!=="bigint"||actor<0n||actor>=world.total||!token(topologyVersion)||typeof navigation?.choose!=="function"||!nodeRegions||typeof nodeRegions.get!=="function"||!Array.isArray(observations)||observations.length>4096)throw Error("Invalid route decision admission");
 const p=world.locate(actor);
 if(p.template!=="human"||!living.has(p.state)||nodeRegions.get(from)!==p.region)throw Error("Route origin does not match current actor region");
 const prior=priorAt(world,actor,priorEvent,topologyVersion);
 if(observations.some(o=>o?.sourceEvent!==null&&(!eventId(o?.sourceEvent)||o.sourceEvent>world.eventCount)))throw Error("Invalid route observation source");
 const inputs={actor,at:world.time,revision:expectedRevision,from,to,mode,access,observations,workBudget,...(guidance===undefined?{}:{guidance})};
 const decision=navigation.choose({...inputs,prior});
 if(world.revision!==expectedRevision)throw Error("Route evaluation mutated world");
 // Causal links include all supplied observations, not just the successful
 // path, because excluded alternatives also influenced the comparison.
 const sources=observationSources(inputs);
 if(sources.some(x=>x!==null&&(!eventId(x)||x>world.eventCount)))throw Error("Invalid route observation source");
 if(!Array.isArray(contextCauses)||contextCauses.length>64||contextCauses.some(x=>!eventId(x)||x>world.eventCount))throw Error("Invalid route context causes");
 const causes=[...new Set([...sources,priorEvent,...contextCauses].filter(eventId))].sort((a,b)=>a-b);
 const record={version:1,topologyVersion,region:p.region,priorEvent,...(purpose==="destination"?{}:{purpose}),inputs:structuredClone(inputs),decision};
 return world.recordParticipation({expectedRevision,region:p.region,activityId,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Modeled perceived route evaluation",causes,evidence:{routeDecision:record}});
}
function explainRouteDecision(world,{actor,eventId:id,navigation=null,topologyVersion=null}){
 if(typeof actor!=="bigint"||actor<0n||actor>=world.total)throw Error("Invalid route explanation actor");
 const {event,record}=recordAt(world,id,actor);
 if(record.priorEvent!==null&&(!eventId(record.priorEvent)||record.priorEvent>=id||!event.causes.includes(record.priorEvent)))throw Error("Invalid route decision chronology");
 if(observationSources(record.inputs).some(x=>x!==null&&(!eventId(x)||x>=id||!event.causes.includes(x))))throw Error("Invalid route observation chronology");
 const base={classification:"recorded-route-model-attribution",eventId:id,actor,at:event.at,region:event.region,topologyVersion:record.topologyVersion,priorEvent:record.priorEvent,...(record.purpose===undefined?{}:{purpose:record.purpose}),decision:structuredClone(record.decision),sourceVerification:"recorded-input-only"};
 if(navigation===null)return base;
 if(topologyVersion!==record.topologyVersion||typeof navigation.choose!=="function")throw Error("Route explanation topology version mismatch");
 const prior=priorAt(world,actor,record.priorEvent,record.topologyVersion);
 const result=navigation.choose({...structuredClone(record.inputs),prior});
 if(canonical(result)!==canonical(record.decision))throw Error("Route decision model replay mismatch");
 return {...base,classification:"verified-route-model-replay"};
}
export {commitRouteDecision,explainRouteDecision};
