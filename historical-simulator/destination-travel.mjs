// One-edge exact-person journey admission. Perceived route and site identity
// enter the existing competition; actual movement remains a separate event.
import {knownDestinations,destinationJourneyProjection} from "./destination-journey.mjs";
import {PerceivedNavigation} from "./perceived-navigation.mjs";
import {inspectConditions,conditionDiscontinuities} from "./situated-affordances.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
const startActivity="activity.destination-travel-start.v1",blockedActivity="activity.destination-travel-blocked.v1",movement="activity.destination-travel.v1";
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const pos=x=>nat(x)&&x>0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort(cmp);
const eligible=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const owned=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
function event(world,id){if(!Number.isSafeInteger(id)||id<1||id>world.eventCount)throw Error("Invalid destination travel event");return world.events(id-1,1)[0]}
function selectedOffer(world,actor,owner,decision,at,context){
 const e=event(world,decision),d=e.evidence?.cognitiveChoice;
 if(e.activityId!=="shared.cognitive-choice.v1"||!e.assessment||!owned(e,actor)||e.at!==at||e.region!==context.journey.destination.origin||
    d?.actor!==actor||d.selectedOperation!=="he.activity.departure-intent"||d.result?.status!=="pending-admission"||d.result.effect!==null)throw Error("Invalid destination travel decision");
 const rank=rankIndividualChoices(d.input),o=d.offers.find(x=>x.id===owner),root=d.input.graph.actions.find(a=>a.id===d.input.graph.roots[owner]);
 if(rank.selected!==owner||!same(rank,d.decision)||o?.operation!==d.selectedOperation||o.input.actor!==actor||o.input.owner!==owner||o.input.at!==at||
    !same(o.input.context,context)||o.input.duration!==context.journey.route.expectedTravelTicks||
    root?.delta.time!==-o.input.duration||root.delta.effort!==-context.journey.travelEffort||
    context.journey.causes.some(n=>!o.causes.includes(n)||n>=decision))throw Error("Invalid ranked destination travel");
 return e;
}
function startWitness(world,id){
 const e=event(world,id),d=e.evidence?.destinationTravel;
 if(e.activityId!==startActivity||!e.assessment||!d||d.version!==1||!owned(e,d.actor)||e.region!==d.context.journey.destination.origin||
    d.due!==e.at+d.context.journey.route.expectedTravelTicks||d.decision>=id||!e.causes.includes(d.decision))throw Error("Invalid destination travel start");
 selectedOffer(world,d.actor,d.owner,d.decision,e.at,d.context);
 const opening=inspectConditions(world,d.requirements,id);
 if(!opening.available||!same(opening.checks,d.opening)||!same(e.causes,links([d.decision,...opening.causes])))throw Error("Invalid destination travel opening");
 return {e,d};
}
function disruptions(world,start,before){
 const {e,d}=start,p=d.actor;
 return links([...conditionDiscontinuities(world,d.requirements,e.id,before),
  ...world.entityHistory(p,e.id).filter(x=>x.id<before&&(x.kind==="transfer"||x.kind==="transition"&&!["susceptible","resistant","incubating"].includes(x.to))).map(x=>x.id)]);
}
// The ledger invokes this on replay before charging its ordinary leg cost.
function verifyDestinationTravel(world,e,legCost){
 const v=e.evidence?.destinationTravel;
 if(e.kind!=="transfer"||e.movementId!==movement||!v||v.version!==1||!owned(e,v.actor)||v.start>=e.id)throw Error("Invalid destination travel movement");
 const start=startWitness(world,v.start),{d}=start,checks=inspectConditions(world,d.requirements,e.id);
 if(v.actor!==d.actor||v.decision!==d.decision||e.at!==d.due||e.from!==start.e.region||e.to!==d.context.journey.destination.region||
    d.context.journey.travelEffort!==legCost||!checks.available||disruptions(world,start,e.id).length||
    !same(v.checks,checks.checks)||!same(e.causes,links([v.start,...checks.causes])))throw Error("Invalid destination travel arrival");
}
function installDestinationTravel(scheduler,{ledger,commitments,competition,navigation,discovery,reports=null,recognition,journeys,forecast,first=1n,every=4n,priority=9,seed=true,id="activity.destination-travel"}){
 const w=scheduler.world;
 if(!ledger?.boundTo(w)||!commitments?.boundTo(w)||!competition||!navigation?.boundTo(w)||!discovery?.boundTo(w)||
    reports!==null&&!reports.boundTo(w)||!recognition?.boundTo(w)||typeof forecast!=="function"||
    !Array.isArray(journeys)||!journeys.length||journeys.length>4096||!nat(first)||!pos(every)||seed&&first<w.time||!Number.isSafeInteger(priority)||!token(id))throw Error("Invalid destination travel provider");
 const nav=navigation.configuration(),planner=new PerceivedNavigation({knownGraph:nav.globalGraph});
 const edges=new Map(nav.globalGraph.edges.map(e=>[e.id,e])),nodes=new Map(nav.nodes.map(n=>[n.id,n.region])),candidates=new Map(nav.candidates.map(c=>[c.edge,c]));
 const profiles=new Map((ledger.configuration.effort??[]).map(p=>[p.actor,p])),specs=new Map();
 for(const j of journeys){
  const edge=edges.get(j.edge),c=candidates.get(j.edge),p=profiles.get(j.actor);
  if(!token(j.id)||specs.has(j.id)||!p?.scheduled||!edge||!c||!token(j.site)||!token(j.profile)||!token(j.kind)||!token(j.mode)||
     !edge.modes.includes(j.mode)||edge.requires.length||edge.capacity<1n||nodes.get(edge.from)===nodes.get(edge.to)||!nodes.has(edge.from)||!nodes.has(edge.to))throw Error("Invalid direct destination route binding");
  const requirements=c.condition?[{...c.condition,value:true}]:[];
  specs.set(j.id,{...structuredClone(j),from:edge.from,to:edge.to,origin:nodes.get(edge.from),region:nodes.get(edge.to),ticks:edge.ticks,leg:p.scheduled.leg,requirements});
 }
 const config={version:1,first,every,priority,nav,discovery:discovery.configuration(),reports:reports?.policy()??null,recognition:recognition.configuration(),journeys:[...specs.values()].sort((a,b)=>cmp(a.id,b.id))};
 const task=(j,at,phase,start=null)=>({key:phase+":"+j.id,at,priority:phase==="finish"?priority-5:priority,payload:{id:j.id,phase,start}});
 const owner=j=>id+":"+j.id;
 function offer(j,actor){
  const person=w.locate(actor),balance=ledger.effortState(actor);
  if(!eligible(person)||person.region!==j.origin||balance.busy||commitments.owner(actor)!==null)return null;
  const recognized=recognition.assess({actor});if(!recognized)return null;
  const destination=knownDestinations({world:w,actor,discovery,reports,kind:j.kind}).find(x=>x.profile===j.profile&&x.site===j.site&&x.region===j.region);
  if(!destination)return null;
  while(!navigation.sync({budget:2048}).complete){}
  const known=navigation.knowledge(actor,{mode:j.mode}),observation=known.find(k=>k.observation.edge===j.edge);
  if(!observation)return null;
  const route=planner.choose({actor,at:w.time,revision:w.revision,from:j.from,to:j.to,mode:j.mode,observations:known.map(k=>k.observation)});
  if(route.status!=="found"||route.edges.length!==1||route.edges[0].edge!==j.edge)return null;
  const activity=forecast({actor,destination:structuredClone(destination),balance:structuredClone(balance),travelEffort:j.leg});
  if(!activity)return null;
  const p=destinationJourneyProjection({id:"journey",owner:owner(j),destination,route,binding:{from:{node:j.from,region:j.origin},to:{node:j.to,region:j.region}},
   travelEffort:j.leg,routeSuccessBps:Number(observation.confidence/100n),activity});
  // Frontier revisions are checked during projection, but unrelated journal
  // events (including the ranking itself) must not invalidate equal offers.
  delete p.descriptor.destination.revision;delete p.descriptor.route.revision;
  return {actor,owner:owner(j),duration:route.expectedTravelTicks,weight:1,context:{kind:"destination",recognition:recognized,journey:p.descriptor,actions:p.actions}};
 }
 competition.registerSource(id,(t,a)=>{
  const j=specs.get(t.payload?.id);
  if(!j||j.actor!==a||t.key!=="start:"+j.id||t.payload.phase!=="start"||t.payload.start!==null||t.at<first||(t.at-first)%every!==0n)return null;
  return offer(j,a);
 },priority);
 function recordBlocked(j,person,causes,evidence){
  if(!eligible(person))return;
  w.recordAssessment({expectedRevision:w.revision,region:person.region,template:"human",state:person.state,ranges:[{start:j.actor,end:j.actor+1n}],activityId:blockedActivity,reason:"Destination journey obstructed or interrupted",causes:links(causes),evidence:{destinationTravel:{version:1,actor:j.actor,owner:owner(j),...evidence}}});
 }
 scheduler.register({id,saveState:()=>structuredClone(config),loadState:s=>{if(!same(s,config))throw Error("Incompatible destination travel profile")},execute({time,activation,schedule}){
  const {id:key,phase,start}=activation.payload,j=specs.get(key);
  if(!j||!["start","finish"].includes(phase)||!same(activation.payload,task(j,time,phase,start).payload)||activation.key!==phase+":"+key||activation.priority!==task(j,time,phase,start).priority)throw Error("Invalid destination travel activation");
  const actor=j.actor,o=owner(j),person=w.locate(actor);
  if(phase==="start"){
   if(start!==null||time<first||(time-first)%every!==0n)throw Error("Invalid destination departure cadence");
   schedule(id,task(j,time+every,"start"));
   const x=offer(j,actor);
   if(!x||!competition.authorize(activation,actor,o))return;
   const decision=competition.witness(actor,o);
   selectedOffer(w,actor,o,decision,time,x.context);
   const checks=inspectConditions(w,j.requirements);
   if(!checks.available){recordBlocked(j,person,[decision,...checks.causes],{decision,start:null,checks:checks.checks});return;}
   if(x.duration!==j.ticks||!ledger.canFundActivity(actor,1n,0n))return;
   if(!commitments.acquire(actor,o,j.ticks))throw Error("Destination commitment failed");
   try{
    const e=w.recordAssessment({expectedRevision:w.revision,region:person.region,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],activityId:startActivity,
     reason:"Selected destination journey begins",causes:links([decision,...checks.causes]),evidence:{destinationTravel:{version:1,actor,owner:o,decision,due:time+j.ticks,context:x.context,requirements:j.requirements,opening:checks.checks}}});
    schedule(id,task(j,time+j.ticks,"finish",e.id));
   }catch(e){commitments.release(actor,o);throw e;}
   return;
  }
  const opened=startWitness(w,start),{d}=opened;
  if(d.actor!==actor||d.owner!==o||d.due!==time||!same(d.requirements,j.requirements)||d.context.journey.destination.region!==j.region||d.context.journey.route.edges[0].edge!==j.edge||
     commitments.owner(actor)!==o)throw Error("Invalid pending destination journey");
  try{
   const changes=disruptions(w,opened,w.eventCount+1),checks=inspectConditions(w,j.requirements);
   if(changes.length||!checks.available||!eligible(person)||person.region!==j.origin||!ledger.canFundActivity(actor,1n,0n)){
    recordBlocked(j,person,[start,...changes,...checks.causes],{start,decision:d.decision,checks:checks.checks,disruptions:changes});return;
   }
   w.transferRanges({expectedRevision:w.revision,from:j.origin,to:j.region,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],movementId:movement,
    reason:"Resident completes selected destination journey",causes:links([start,...checks.causes]),evidence:{destinationTravel:{version:1,actor,decision:d.decision,start,checks:checks.checks}}});
   ledger.effortState(actor); // verify and debit the actual leg exactly once
  }finally{commitments.release(actor,o);}
 }});
 if(seed)for(const j of specs.values())scheduler.schedule(id,task(j,first,"start"));
}
export {installDestinationTravel,verifyDestinationTravel,movement as destinationTravelMovement,startActivity as destinationTravelStart,blockedActivity as destinationTravelBlocked};
