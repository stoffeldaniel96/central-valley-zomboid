// Exact-person journey admission, one physical edge per selected root. Perceived route and site identity
// enter the existing competition; actual movement remains a separate event.
import {validateRemoteEarningsGraph} from "./work-earnings-journey.mjs";
import {knownDestinations,destinationJourneyProjection,firstLegJourneyProjection} from "./destination-journey.mjs";
import {PerceivedNavigation} from "./perceived-navigation.mjs";
import {inspectConditions,conditionDiscontinuities} from "./situated-affordances.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {portableCargoWitness} from "./portable-cargo-destination.mjs";
import {applyObservedFoodPressure} from "./observed-need.mjs";
import {createObjectiveLifecycle,objectiveTransitionAllowed} from "./objective-lifecycle.mjs";
const startActivity="activity.destination-travel-start.v1",blockedActivity="activity.destination-travel-blocked.v1",movement="activity.destination-travel.v1",exploratoryArrival="activity.destination-exploratory-arrival.v1",homeArrival="activity.destination-home-inquiry.v1";
const same=(a,b)=>encodeCheckpoint(a)===encodeCheckpoint(b);
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const nat=x=>typeof x==="bigint"&&x>=0n;
const pos=x=>nat(x)&&x>0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort(cmp);
const eligible=p=>p.template==="human"&&["susceptible","resistant","incubating"].includes(p.state);
const owned=(e,a)=>e?.template==="human"&&e.count===1n&&e.ranges?.length===1&&e.ranges[0].start===a&&e.ranges[0].end===a+1n;
function event(world,id){if(!Number.isSafeInteger(id)||id<1||id>world.eventCount)throw Error("Invalid destination travel event");return world.events(id-1,1)[0]}
function legOf(j){return j.leg??{edge:j.route.edges[0].edge,from:j.route.from,to:j.route.to,origin:j.destination.origin,region:j.destination.region,ticks:j.route.expectedTravelTicks,effort:j.travelEffort}}
function selectedOffer(world,actor,owner,decision,at,context){
 const e=event(world,decision),d=e.evidence?.cognitiveChoice;
 if(e.activityId!=="shared.cognitive-choice.v1"||!e.assessment||!owned(e,actor)||e.at!==at||e.region!==context.journey.destination.origin||
    d?.actor!==actor||d.selectedOperation!=="he.activity.departure-intent"||d.result?.status!=="pending-admission"||d.result.effect!==null)throw Error("Invalid destination travel decision");
 const rank=rankIndividualChoices(d.input),o=d.offers.find(x=>x.id===owner),root=d.input.graph.actions.find(a=>a.id===d.input.graph.roots[owner]);
 if(rank.selected!==owner||!same(rank,d.decision)||o?.operation!==d.selectedOperation||o.input.actor!==actor||o.input.owner!==owner||o.input.at!==at||
    !same(o.input.context,context)||o.input.duration!==legOf(context.journey).ticks||
    root?.delta.time!==-o.input.duration||root.delta.effort!==-legOf(context.journey).effort||
    context.journey.causes.some(n=>!o.causes.includes(n)||n>=decision))throw Error("Invalid ranked destination travel");
 const j=context.journey;
 if(j.destination.kind==="storage"){
  const c=j.cargo,source=event(world,j.destination.source.event),v=source.evidence?.situatedDiscovery,graph=d.input.graph;
  if(j.destination.source.kind!=="firsthand"||source.activityId!=="shared.situated-discovery.v1"||!source.assessment||!owned(source,actor)||source.region!==j.destination.region||
     v?.actor!==actor||v.site!==j.destination.site||v.kind!=="storage"||v.profile!==j.destination.profile||v.region!==j.destination.region||
     !portableCargoWitness(world,actor,c,decision)||!j.causes.includes(c.sourceEvent)||typeof graph.initial.heldCargo!=="bigint"||graph.initial.heldCargo<c.quantity||j.arrivalDelta!==undefined||
     root.delta.food!==undefined||root.delta.cargo!==undefined||root.delta.heldCargo!==undefined||root.delta.ownedSupplies!==undefined)
   throw Error("Invalid ranked storage cargo witness");
  if(!j.exploratory&&!j.backtracking){
   const q=c.quantity,a=j.activity,leg=legOf(j),final=leg.region===j.destination.region;
   const next=graph.actions.filter(x=>x.requires.includes(root.id)),remaining=final?null:next[0],suffix=final?next:graph.actions.filter(x=>x.requires.includes(remaining?.id));
   if(!a||!same(a.minimum,{heldCargo:q})||!same(a.delta,{heldCargo:-q,food:q})||a.successBps!==10000||
      next.length!==1||!final&&(!remaining||remaining.delta.food!==undefined||remaining.delta.cargo!==undefined||remaining.delta.heldCargo!==undefined||remaining.delta.ownedSupplies!==undefined)||
      suffix.length!==1||suffix[0].minimum.heldCargo!==q||suffix[0].delta.heldCargo!==-q||suffix[0].delta.food!==q||suffix[0].delta.ownedSupplies!==undefined||BigInt(suffix[0].ticks)!==a.duration)
    throw Error("Invalid ranked storage deposit forecast");
  }
 }else if(j.cargo!==undefined)throw Error("Unexpected portable cargo destination witness");
 if(j.activity?.jobSearch){
  const a=j.activity,s=a.jobSearch,source=event(world,j.destination.source.event),p=source.evidence?.situatedDiscovery;
  if(j.destination.kind!=="workplace"||j.destination.source.kind!=="firsthand"||s.version!==1||s.actor!==actor||j.destination.site!=="workplace."+s.employer||!owned(source,actor)||!source.assessment||source.activityId!=="shared.situated-discovery.v1"||p?.site!==j.destination.site||p?.actor!==actor||!Array.isArray(s.causes)||!s.causes.length||s.causes.some(id=>{const e=event(world,id);return !j.causes.includes(id)||id>=decision||e.kind!=="interaction"||!e.observation||!["economy.service-agreement.v1","economy.service-termination.v1"].includes(e.interactionId)||!e.participants.some(p=>owned(p,actor))})||!same(a.minimum,{})||!same(a.delta,{jobSearchProgress:1n})||a.duration!==1n||a.successBps!==6500||root.delta.cash!==undefined||root.delta.jobSearchProgress!==undefined||d.input.graph.initial.jobSearchProgress!==0n)throw Error("Invalid prospective employment inquiry");
  const suffix=d.input.graph.actions.filter(x=>x.requires.includes(root.id)),final=legOf(j).region===j.destination.region,activity=final?suffix[0]:d.input.graph.actions.find(x=>x.requires.includes(suffix[0]?.id));
  if(!activity||activity.delta.jobSearchProgress!==1n||activity.delta.cash!==undefined||activity.ticks!==1||activity.successBps!==6500)throw Error("Invalid ranked job inquiry suffix");
 }
 if(j.activity?.homeRoute&&(j.activity.storageRoute||j.activity.jobSearch))throw Error("Conflicting destination followup forecasts");
 if(j.activity?.storageRoute){
  const a=j.activity,r=a.storageRoute,q=a.delta.cargo,site=event(world,r.siteEvent),v=site.evidence?.situatedDiscovery;
  if(j.destination.kind!=="merchant"||typeof q!=="bigint"||q<=0n||r.origin!==j.destination.region||r.site!=="storage."+r.region||
     site.id>=decision||site.activityId!=="shared.situated-discovery.v1"||!site.assessment||!owned(site,actor)||site.region!==r.region||
     v?.actor!==actor||v.profile!==r.profile||v.site!==r.site||v.kind!=="storage"||v.region!==r.region||
     !Array.isArray(r.nodes)||r.nodes[0]!==r.origin||r.nodes.at(-1)!==r.region||!Array.isArray(r.edges)||r.edges.length!==r.nodes.length-1||!r.edges.length||
     r.edges.some(x=>!Number.isSafeInteger(x.sourceEvent)||x.sourceEvent>=decision||!pos(x.ticks)||!owned(event(world,x.sourceEvent),actor))||
     r.travelTicks!==r.edges.reduce((s,x)=>s+x.ticks,0n)||!pos(r.travelEffort)||
     !same(r.causes,links([r.siteEvent,...r.edges.map(x=>x.sourceEvent)]))||r.causes.some(x=>!j.causes.includes(x))||
     !Array.isArray(a.followups)||a.followups.length!==3||
     !same(a.followups[0].minimum,{cargo:q})||!same(a.followups[0].delta,{cargo:-q,heldCargo:q})||
     !same(a.followups[1].minimum,{heldCargo:q,effort:r.travelEffort})||!same(a.followups[1].delta,{effort:-r.travelEffort,atHome:1n})||
     a.followups[1].duration!==r.travelTicks||a.followups[1].successBps!==r.successBps||
     !same(a.followups[2].minimum,{heldCargo:q})||!same(a.followups[2].delta,{heldCargo:-q,food:q}))
   throw Error("Invalid prospective provisioning route witness");
  // The ranked graph adds owned-reserve accounting and, when enabled,
  // persistent observed food preparedness. Reconstruct both exact derived
  // quantities with the same policy used by the town, including zero delta
  // when a food-changing suffix has a zero shortfall streak.
  const graph=d.input.graph,opening=graph.initial,prepared=Object.hasOwn(opening,"foodNeedStreak");
  const suffixes=context.actions.slice(1).map(f=>{
   const ownedDelta=(f.delta.food??0n)+(f.delta.cargo??0n)+(f.delta.heldCargo??0n);
   return {...f,delta:{...f.delta,...(ownedDelta!==0n?{ownedSupplies:ownedDelta}:{})}};
  });
  if(prepared){
   if(!nat(opening.foodNeedStreak)||!nat(opening.foodNeedSource)||opening.foodNeedSource>=BigInt(decision)||
      !nat(opening.food)||!pos(graph.metrics.food?.scale))throw Error("Invalid ranked provisioning preparedness opening");
   const expected=applyObservedFoodPressure({initial:{food:opening.food},metrics:{},actions:suffixes},
    {shortfallStreak:opening.foodNeedStreak,event:opening.foodNeedSource},graph.metrics.food.scale);
   if(opening.foodPreparedness!==expected.initial.foodPreparedness||
      !same(graph.metrics.foodPreparedness,expected.metrics.foodPreparedness))throw Error("Invalid ranked provisioning preparedness projection");
  }
  // Match the entire suffix, not an allowlist of selected fields.
  let node=root;
  for(const f of suffixes){
   const next=graph.actions.filter(x=>x.requires.includes(node.id));
   if(next.length!==1||next[0].ticks!==f.ticks||next[0].successBps!==f.successBps||!same(next[0].minimum,f.minimum)||
      !same(next[0].delta,f.delta))throw Error("Invalid ranked prospective provisioning suffix");
   node=next[0];
  }
 }else if(j.activity?.earningsUse){
  validateRemoteEarningsGraph(world,{d,offer:o});
 }else if(j.activity?.homeRoute){
  const a=j.activity,r=a.homeRoute,site=event(world,r.siteEvent),v=site.evidence?.situatedDiscovery,
   agreement=event(world,a.workAgreement),c=agreement.evidence?.contract;
  if(j.destination.kind!=="workplace"||j.destination.site!=="workplace."+c?.policy||agreement.id>=decision||
     agreement.interactionId!=="economy.service-agreement.v1"||!agreement.observation||!agreement.participants.some(p=>owned(p,actor))||
     c?.worker!==actor||c.region!==j.destination.region||c.accrual!=="automatic"||!j.causes.includes(agreement.id)||
     world.entityHistory(actor,0,{before:decision,mechanisms:["economy.service-termination.v1"]}).some(e=>e.id<decision&&e.interactionId==="economy.service-termination.v1"&&e.evidence?.request?.contract===agreement.id)||
     !pos(a.minimum.effort)||!same(a.minimum,{effort:a.minimum.effort})||!same(a.delta,{effort:-a.minimum.effort,cash:c.rate})||
     a.successBps!==8000||!pos(a.duration)||at+j.route.expectedTravelTicks+a.duration>c.until||
     r.origin!==j.destination.region||r.site!=="residence."+r.region||site.id>=decision||
     site.activityId!=="shared.situated-discovery.v1"||!site.assessment||!owned(site,actor)||site.region!==r.region||
     v?.actor!==actor||v.profile!==r.profile||v.site!==r.site||v.kind!=="home"||v.region!==r.region||
     !Array.isArray(r.nodes)||r.nodes[0]!==r.origin||r.nodes.at(-1)!==r.region||!Array.isArray(r.edges)||r.edges.length!==r.nodes.length-1||!r.edges.length||
     r.edges.some((x,i)=>{const e=event(world,x.sourceEvent),o=e.evidence?.discovery;return e.id>=decision||!owned(e,actor)||e.activityId!=="reference.navigation-discovery.v1"||o?.node!==r.nodes[i]||o.edge!==x.edge||o.mode!==j.route.mode||!o.available||o.expectedTicks!==x.ticks||!pos(x.ticks)})||
     r.travelTicks!==r.edges.reduce((s,x)=>s+x.ticks,0n)||r.travelEffort!==legOf(j).effort*BigInt(r.edges.length)||
     r.successBps!==r.edges.reduce((p,x)=>Math.floor(p*Number(event(world,x.sourceEvent).evidence.discovery.confidence/100n)/10000),10000)||
     !same(r.causes,links([r.siteEvent,...r.edges.map(x=>x.sourceEvent)]))||r.causes.some(id=>!j.causes.includes(id))||
     !Array.isArray(a.followups)||a.followups.length!==1||
     !same(a.followups[0],{duration:r.travelTicks,minimum:{effort:r.travelEffort},delta:{effort:-r.travelEffort,atHome:1n},successBps:r.successBps}))
   throw Error("Invalid prospective work return witness");
  const graph=d.input.graph,leg=legOf(j),homeOpening=j.destination.origin===r.region?1n:0n,final=leg.region===j.destination.region,
   successor=node=>graph.actions.filter(x=>x.requires.includes(node.id));
  if(graph.initial.atHome!==homeOpening||!same(root.delta,{time:-leg.ticks,effort:-leg.effort,...(homeOpening?{atHome:-1n}:{})}))
   throw Error("Invalid prospective work return opening");
  let node=root;
  const expected=final?[]:[{duration:j.route.expectedTravelTicks-leg.ticks,minimum:{effort:j.travelEffort-leg.effort},delta:{effort:-(j.travelEffort-leg.effort)}}];
  expected.push(a,a.followups[0]);
  for(const f of expected){
   const next=successor(node);
   if(next.length!==1||BigInt(next[0].ticks)!==f.duration||f.successBps!==undefined&&next[0].successBps!==f.successBps||
      !same(next[0].minimum,{...f.minimum,time:f.duration})||!same(next[0].delta,{...f.delta,time:-f.duration}))
    throw Error("Invalid ranked prospective work return suffix");
   node=next[0];
  }
  if(successor(node).length)throw Error("Unexpected prospective work return action");
 }else if(j.activity?.followups!==undefined)throw Error("Unbound destination followup forecast");
 if(j.arrivalDelta!==undefined){
  const leg=legOf(j),final=leg.region===j.destination.region,source=event(world,j.destination.source.event),v=source.evidence?.situatedDiscovery;
  const suffix=d.input.graph.actions.filter(a=>a.requires.includes(root.id));
  if(j.destination.kind!=="home"||j.activity!==null||!same(j.arrivalDelta,{atHome:1n})||j.exploratory||j.backtracking||
     j.destination.source.kind!=="firsthand"||source.activityId!=="shared.situated-discovery.v1"||!owned(source,actor)||!source.assessment||source.region!==j.destination.region||
     v?.actor!==actor||v.site!==j.destination.site||v.kind!=="home"||v.profile!==j.destination.profile||v.region!==j.destination.region||
     !same(root.delta,{time:-leg.ticks,effort:-leg.effort,...(final?{atHome:1n}:{})})||
     (final?suffix.length!==0:suffix.length!==1||!same(suffix[0].delta,{time:-(j.route.expectedTravelTicks-leg.ticks),effort:-(j.travelEffort-leg.effort),atHome:1n})||d.input.graph.actions.some(a=>a.requires.includes(suffix[0].id))))throw Error("Invalid ranked home arrival projection");
 }
 if(j.exploratory&&j.backtracking)throw Error("Ambiguous exploratory movement");
 if(j.destination.kind==="home"&&(j.exploratory||j.backtracking)&&
    !same(root.delta,{time:-legOf(j).ticks,effort:-legOf(j).effort,...(j.exploratory?{explorationAccess:1n}:{backtrackAccess:1n})}))
  throw Error("Invalid speculative home arrival credit");
 if(j.exploratory&&(j.route.status!=="unreachable"||root.delta.explorationAccess!==1n||
    Object.keys(root.delta).some(k=>!["time","effort","explorationAccess","atHome"].includes(k))||
    d.input.graph.actions.some(a=>a.requires.includes(root.id))))throw Error("Invalid ranked exploratory movement");
 if(j.backtracking&&(j.route.status!=="unreachable"||root.delta.backtrackAccess!==1n||
    Object.keys(root.delta).some(k=>!["time","effort","backtrackAccess","atHome"].includes(k))||
    d.input.graph.actions.some(a=>a.requires.includes(root.id))))throw Error("Invalid ranked backtracking movement");
 return e;
}
// Bounded causal lineage, independent of unrelated historical visits.
function exploratoryLineage(world,{actor,owner,site,previous,before}){
 const visited=new Set();let hops=0,frontier=previous,upper=before,region=null;
 while(Number.isSafeInteger(frontier)&&frontier>0&&frontier<upper){
  const e=event(world,frontier),v=e.evidence?.destinationTravel;
  if(!owned(e,actor))throw Error("Foreign exploratory predecessor");
  if(e.activityId===blockedActivity&&e.assessment&&v?.owner===owner&&v.site===site&&v.checks?.some(c=>c.actual?.value!==c.value)){
   if(region!==null&&e.region!==region||visited.has(e.region))throw Error("Invalid exploratory root continuity");
   visited.add(e.region);return {root:e.id,hops,visited:[...visited].sort(cmp)};
  }
  if(e.activityId===homeArrival){
   const {v}=homeArrivalWitness(world,actor,e);
   if(v.home.site!==site||region!==null&&e.region!==region||visited.has(e.region))throw Error("Invalid home exploration root continuity");
   visited.add(e.region);return {root:e.id,hops,visited:[...visited].sort(cmp)};
  }
  if(e.kind!=="transfer"||e.movementId!==movement||++hops>16||!Number.isSafeInteger(v?.start)||v.start>=e.id)throw Error("Invalid exploratory predecessor chain");
  const s=event(world,v.start),d=s.evidence?.destinationTravel,j=d?.context?.journey,leg=j?.leg;
  if(s.activityId!==startActivity||!owned(s,actor)||d.actor!==actor||d.owner!==owner||j?.destination.site!==site||
     j.exploratory!==true||leg?.origin!==e.from||leg.region!==e.to||v.decision!==d.decision||e.at!==d.due||
     !e.causes.includes(s.id)||!Number.isSafeInteger(j.previous)||j.previous>=s.id||visited.has(e.to)||region!==null&&e.to!==region)
   throw Error("Invalid exploratory predecessor continuity");
  visited.add(e.to);region=e.from;upper=s.id;frontier=j.previous;
 }
 throw Error("Missing exploratory inquiry root");
}
function startWitness(world,id){
 const e=event(world,id),d=e.evidence?.destinationTravel;
 if(e.activityId!==startActivity||!e.assessment||!d||d.version!==1||!owned(e,d.actor)||e.region!==d.context.journey.destination.origin||
    d.due!==e.at+legOf(d.context.journey).ticks||d.decision>=id||!e.causes.includes(d.decision))throw Error("Invalid destination travel start");
 selectedOffer(world,d.actor,d.owner,d.decision,e.at,d.context);
 const j=d.context.journey,previous=j.previous;
 if(previous!==undefined&&previous!==null){
  const p=event(world,previous),v=p.evidence?.destinationTravel;
  if(previous>=d.decision||!owned(p,d.actor)||!j.causes.includes(previous))throw Error("Invalid destination intention predecessor");
  if(p.movementId===movement){
   const q=event(world,v.start).evidence?.destinationTravel;
   if(q?.owner!==d.owner||q.context.journey.destination.site!==j.destination.site||p.to!==e.region||p.to===j.destination.region)throw Error("Invalid destination intention predecessor");
  }else if(p.activityId===homeArrival){
   const {v:h}=homeArrivalWitness(world,d.actor,p);
   if(j.exploratory!==true||j.destination.kind!=="home"||h.home.site!==j.destination.site||p.region!==e.region)throw Error("Invalid home inquiry predecessor");
  }else if(p.activityId!==blockedActivity||v?.owner!==d.owner||v.site!==j.destination.site||p.region!==e.region)throw Error("Invalid destination intention predecessor");
 }
 if(j.exploratory){
  const leg=legOf(j),observation=event(world,j.survey),v=observation.evidence?.discovery;
  if(j.exploratory!==true||j.previous===null||j.previous===undefined||
     j.previous>=j.survey||j.survey>=d.decision||!j.causes.includes(j.survey)||!owned(observation,d.actor)||
     observation.activityId!=="reference.navigation-discovery.v1"||observation.assessment||observation.region!==e.region||
     v?.available!==true||v.edge!==leg.edge||v.node!==leg.from||v.mode!==j.route.mode||v.expectedTicks!==leg.ticks||
     j.route.from!==leg.from||j.route.status!=="unreachable"||leg.region===j.destination.region||j.activity!==null)
   throw Error("Invalid exploratory destination witness");
  const lineage=exploratoryLineage(world,{actor:d.actor,owner:d.owner,site:j.destination.site,previous:j.previous,before:d.decision});
  verifyHomeExplorationRoot(world,d,j,lineage);
  const limit=j.explorationLimit??1;
  if(!Number.isSafeInteger(limit)||limit<1||limit>16||lineage.hops>=limit||lineage.visited.includes(leg.region)||
     (j.explorationLimit!==undefined&&(!same(j.explorationLineage,lineage)||!j.causes.includes(lineage.root))))
   throw Error("Invalid exploratory hop limit or repeated location");
 }
 if(j.backtracking){
  const leg=legOf(j),p=event(world,j.previous),v=p.evidence?.destinationTravel,s=event(world,v?.start),q=s.evidence?.destinationTravel,
   observation=event(world,j.survey),o=observation.evidence?.discovery;
  if(j.backtracking!==true||p.movementId!==movement||p.kind!=="transfer"||!owned(p,d.actor)||q?.context?.journey?.exploratory!==true||
     q.owner!==d.owner||q.context.journey.destination.site!==j.destination.site||p.to!==e.region||p.from!==leg.region||
     j.previous>=j.survey||j.survey>=d.decision||!j.causes.includes(j.survey)||!owned(observation,d.actor)||
     observation.activityId!=="reference.navigation-discovery.v1"||observation.assessment||observation.region!==e.region||
     o?.available!==true||o.edge!==leg.edge||o.node!==leg.from||o.mode!==j.route.mode||o.expectedTicks!==leg.ticks||
     j.route.from!==leg.from||j.route.status!=="unreachable"||leg.region===j.destination.region||j.activity!==null)
   throw Error("Invalid backtracking witness");
  const lineage=exploratoryLineage(world,{actor:d.actor,owner:d.owner,site:j.destination.site,previous:j.previous,before:d.decision});
  verifyHomeExplorationRoot(world,d,j,lineage);
  if(!same(lineage,j.explorationLineage)||!j.causes.includes(lineage.root)||!lineage.visited.includes(leg.region))
   throw Error("Invalid backtracking lineage");
 }
 const opening=inspectConditions(world,d.requirements,id);
 if(!opening.available||!same(opening.checks,d.opening)||!same(e.causes,links([d.decision,...opening.causes])))throw Error("Invalid destination travel opening");
 return {e,d};
}
function disruptions(world,start,before){
 const {e,d}=start,p=d.actor;
 return links([...conditionDiscontinuities(world,d.requirements,e.id,before),
  ...world.entityHistory(p,e.id,{before,kinds:["transfer","transition"]}).filter(x=>x.id<before&&(x.kind==="transfer"||x.kind==="transition"&&!["susceptible","resistant","incubating"].includes(x.to))).map(x=>x.id)]);
}
// The ledger invokes this on replay before charging its ordinary leg cost.
function verifyDestinationTravel(world,e,legCost){
 const v=e.evidence?.destinationTravel;
 if(e.kind!=="transfer"||e.movementId!==movement||!v||v.version!==1||!owned(e,v.actor)||v.start>=e.id)throw Error("Invalid destination travel movement");
 const start=startWitness(world,v.start),{d}=start,checks=inspectConditions(world,d.requirements,e.id);
 if(v.actor!==d.actor||v.decision!==d.decision||e.at!==d.due||e.from!==start.e.region||e.to!==legOf(d.context.journey).region||
    legOf(d.context.journey).effort!==legCost||!checks.available||disruptions(world,start,e.id).length||
    !same(v.checks,checks.checks)||!same(e.causes,links([v.start,...checks.causes])))throw Error("Invalid destination travel arrival");
 return d.context.journey;
}
// Actor history supplies the last causal boundary. No second location or
// active intention table; unrelated external movement breaks continuity.
function priorBoundary(world,actor,owner,site,before=world.eventCount+1,allowHomeInquiry=false){
 const rows=world.entityHistory(actor,0,{before,kinds:["transfer"],mechanisms:[movement,blockedActivity,...(allowHomeInquiry?[homeArrival]:[])]}).filter(e=>e.id<before);
 for(let i=rows.length-1;i>=0;i--){
  const e=rows[i],v=e.evidence?.destinationTravel;
  if(allowHomeInquiry&&e.activityId===homeArrival&&e.evidence?.homeArrival?.home?.site===site){
   homeArrivalWitness(world,actor,e);return e.id;
  }
  if(e.movementId===movement){
   const d=startWitness(world,v.start).d;
   if(d.owner!==owner||d.context.journey.destination.site!==site||e.to===d.context.journey.destination.region)return null;
   return e.id;
  }
  if(e.kind==="transfer")return null;
  if(e.activityId===blockedActivity&&v?.owner===owner&&v.site===site)return e.id;
 }
 return null;
}
// A genuine local obstruction may identify a question for the existing
// navigation concern system. Neither a new observation nor a belief is
// created by this projection. Historical reads remain at the witness boundary.
function createDestinationObstructionCue({world,navigation}){
 if(!navigation?.boundTo(world))throw Error("Foreign destination obstruction authority");
 const nav=navigation.configuration(),edges=new Map(nav.globalGraph.edges.map(e=>[e.id,e])),nodes=new Map(nav.nodes.map(n=>[n.id,n.region])),candidates=new Map(nav.candidates.map(c=>[c.edge,c]));
 return (actor,e)=>{
  const v=e?.evidence?.destinationTravel;
  if(e?.activityId!==blockedActivity||!v?.site||!v.edge)return null; // persistent journey evidence only
  if(e.kind!=="activity"||!e.assessment||!owned(e,actor)||v.version!==1||v.actor!==actor||!same(event(world,e.id),e))throw Error("Invalid destination obstruction witness");
  if(!Array.isArray(v.checks)||!v.checks.some(c=>c.actual?.value!==c.value))return null; // interruption is not a closed road
  const edge=edges.get(v.edge),candidate=candidates.get(v.edge);
  if(!edge||!candidate?.condition)throw Error("Invalid destination obstruction edge");
  // A person displaced during a leg did not necessarily perceive the road.
  if(nodes.get(edge.from)!==e.region)return null;
  const requirements=[{...candidate.condition,value:true}],checks=inspectConditions(world,requirements,e.id);
  if(checks.available||!same(checks.checks,v.checks))throw Error("Invalid destination obstruction condition");
  let context;
  if(v.start===null){
   context=event(world,v.decision).evidence?.cognitiveChoice?.offers.find(o=>o.id===v.owner)?.input.context;
   if(!context||v.decision>=e.id||!same(e.causes,links([v.decision,...checks.causes])))throw Error("Invalid destination obstruction decision");
   selectedOffer(world,actor,v.owner,v.decision,e.at,context);
  }else{
   const start=startWitness(world,v.start),{d}=start,changes=disruptions(world,start,e.id);
   context=d.context;
   if(v.start>=e.id||d.actor!==actor||d.owner!==v.owner||d.decision!==v.decision||d.due!==e.at||!same(d.requirements,requirements)||
      !same(v.disruptions,changes)||!same(e.causes,links([v.start,...changes,...checks.causes])))throw Error("Invalid interrupted destination obstruction");
  }
  const j=context.journey,leg=legOf(j),mode=j.route.mode;
  if(j.destination.site!==v.site||j.route.graph!==nav.globalGraph.id||!edge.modes.includes(mode)||leg.edge!==edge.id||leg.from!==edge.from||leg.to!==edge.to||leg.origin!==e.region)throw Error("Invalid destination obstruction context");
  return {topologyVersion:nav.topologyVersion,edge:edge.id,mode};
 };
}
// Arrival records a new location in the continuing journey, not the
// availability, identity or usefulness of any onward connection.
function createExploratoryArrivalCue({world,navigation}){
 if(!navigation?.boundTo(world))throw Error("Foreign exploratory arrival authority");
 const nav=navigation.configuration(),edges=new Map(nav.globalGraph.edges.map(e=>[e.id,e])),nodes=new Map(nav.nodes.map(n=>[n.id,n.region]));
 return (actor,e)=>{
  if(e?.activityId!==exploratoryArrival)return null;
  const v=e.evidence?.exploratoryArrival;
  if(e.kind!=="activity"||!e.assessment||!owned(e,actor)||!same(event(world,e.id),e)||
     v?.version!==1||v.actor!==actor||!Number.isSafeInteger(v.arrival)||v.arrival!==e.id-1||!same(e.causes,[v.arrival]))
   throw Error("Invalid exploratory arrival witness");
  const arrival=event(world,v.arrival),proof=arrival.evidence?.destinationTravel;
  if(arrival.movementId!==movement||arrival.kind!=="transfer"||!owned(arrival,actor)||arrival.at!==e.at||arrival.to!==e.region||
     arrival.state!==e.state||!proof)throw Error("Invalid exploratory arrival transfer");
  const {d}=startWitness(world,proof.start),j=d.context.journey,leg=legOf(j),edge=edges.get(leg.edge);
  verifyDestinationTravel(world,arrival,leg.effort);
  if(j.exploratory!==true||d.actor!==actor||v.owner!==d.owner||v.site!==j.destination.site||
     !edge||j.route.graph!==nav.globalGraph.id||edge.from!==leg.from||edge.to!==leg.to||edge.ticks!==leg.ticks||
     !edge.modes.includes(j.route.mode)||nodes.get(leg.from)!==arrival.from||nodes.get(leg.to)!==e.region||
     e.region===j.destination.region)throw Error("Invalid exploratory arrival context");
  return {topologyVersion:nav.topologyVersion,edge:leg.edge,mode:j.route.mode};
 };
}
// A completed ordinary destination journey can motivate a new objective:
// finding a route to a separately recognized residence. The source does
// not confer knowledge of an unseen edge or change the old disposition.
function homeArrivalWitness(world,actor,e){
 const v=e.evidence?.homeArrival,h=v?.home;
 if(!h||h.actor!==actor||!token(h.site)||!token(h.profile)||!token(h.node)||!token(h.region)||
    e.activityId!==homeArrival||e.kind!=="activity"||!e.assessment||!owned(e,actor)||!same(e,event(world,e.id))||
    v.version!==1||v.actor!==actor||v.arrival!==e.id-1||!Number.isSafeInteger(v.homeDiscovery)||v.homeDiscovery>=v.arrival||
    !same(e.causes,links([v.arrival,v.homeDiscovery])))throw Error("Invalid home arrival witness");
 const arrival=event(world,v.arrival),known=event(world,v.homeDiscovery),k=known.evidence?.situatedDiscovery;
 if(arrival.kind!=="transfer"||arrival.movementId!==movement||!owned(arrival,actor)||arrival.at!==e.at||arrival.to!==e.region||
    arrival.state!==e.state||e.region===h.region||known.activityId!=="shared.situated-discovery.v1"||!known.assessment||
    !owned(known,actor)||known.region!==h.region||k?.actor!==actor||k.version!==1||k.kind!=="home"||k.site!==h.site||k.profile!==h.profile||k.region!==h.region)
  throw Error("Invalid home arrival identity witness");
 const {d}=startWitness(world,arrival.evidence.destinationTravel.start),j=d.context.journey,leg=legOf(j);
 verifyDestinationTravel(world,arrival,leg.effort);
 if(j.exploratory||j.backtracking||j.destination.kind!=="rest"||j.destination.region!==e.region||d.actor!==actor)
  throw Error("Invalid completed destination home inquiry");
 return {v,arrival,j,leg};
}
function verifyHomeExplorationRoot(world,d,j,lineage){
 const root=event(world,lineage.root);
 if(root.activityId!==homeArrival){
  if(j.destination.kind==="home")throw Error("Missing ordinary arrival home exploration root");
  return;
 }
 const {v,j:approach}=homeArrivalWitness(world,d.actor,root),h=v.home;
 if(j.destination.kind!=="home"||j.destination.source.kind!=="firsthand"||j.destination.source.event!==v.homeDiscovery||
    j.destination.site!==h.site||j.destination.profile!==h.profile||j.destination.region!==h.region||j.route.to!==h.node||j.route.mode!==approach.route.mode||
    world.entityHistory(d.actor,j.previous,{before:d.decision,kinds:["transfer"]}).some(e=>e.id>j.previous&&e.id<d.decision&&e.kind==="transfer"))
  throw Error("Invalid home exploration lineage");
}
function createHomeArrivalCue({world,navigation,homeArrivals}){
 if(!navigation?.boundTo(world)||!Array.isArray(homeArrivals)||!homeArrivals.length||homeArrivals.length>4096)throw Error("Invalid home arrival concern binding");
 const nav=navigation.configuration(),nodes=new Map(nav.nodes.map(n=>[n.id,n.region])),edges=new Map(nav.globalGraph.edges.map(e=>[e.id,e])),homes=new Map();
 for(const h of homeArrivals){
  if(!nat(h.actor)||h.actor>=world.total||homes.has(h.actor)||!nodes.has(h.node)||nodes.get(h.node)!==h.region||!token(h.site)||!token(h.profile))throw Error("Invalid home arrival identity");
  homes.set(h.actor,structuredClone(h));
 }
 return (actor,e)=>{
  if(e?.activityId!==homeArrival)return null;
  const {v,arrival,j,leg}=homeArrivalWitness(world,actor,e),h=homes.get(actor),edge=edges.get(leg.edge);
  if(!h||!same(v.home,h)||!edge||j.route.graph!==nav.globalGraph.id||edge.from!==leg.from||edge.to!==leg.to||edge.ticks!==leg.ticks||
     !edge.modes.includes(j.route.mode)||nodes.get(leg.from)!==arrival.from||nodes.get(leg.to)!==e.region)
   throw Error("Invalid completed destination home inquiry");
  return {topologyVersion:nav.topologyVersion,edge:leg.edge,mode:j.route.mode};
 };
}
// A locally encountered closed edge supersedes an older observation.
// A newer actual survey supersedes the obstruction; no remote reads.
function encounteredObservations(world,actor,known,mode,before=world.eventCount+1){
 const byEdge=new Map(known.map(k=>[k.observation.edge,structuredClone(k)]));
 for(const e of world.entityHistory(actor,0,{before,mechanisms:[blockedActivity]})){
  const v=e.evidence?.destinationTravel,k=byEdge.get(v?.edge);
  if(e.id>=before||e.activityId!==blockedActivity||!e.assessment||!owned(e,actor)||!token(v?.owner)||!k||e.id<=k.observation.sourceEvent||
     !Array.isArray(v.checks)||!v.checks.some(c=>c.actual?.value!==c.value))continue;
  const checks=inspectConditions(world,v.checks.map(({actual,...q})=>q),e.id);
  if(!same(checks.checks,v.checks)||checks.available)throw Error("Invalid encountered destination obstruction");
  const started=v.start===null?null:startWitness(world,v.start).d;
  const context=started?started.context:event(world,v.decision).evidence?.cognitiveChoice?.offers.find(o=>o.id===v.owner)?.input.context;
  if(!context||context.journey.route.mode!==mode||legOf(context.journey).edge!==v.edge||legOf(context.journey).origin!==e.region)continue;
  if(started){if(started.owner!==v.owner||started.actor!==actor||started.decision!==v.decision||started.due!==e.at)throw Error("Invalid encountered destination obstruction ownership");}
  else selectedOffer(world,actor,v.owner,v.decision,e.at,context);
  k.observation={...k.observation,available:false,observedAt:e.at,sourceEvent:e.id};
 }
 return [...byEdge.values()];
}
// Only a still-relevant obstruction with no perceived route can motivate
// local unfamiliar-edge surveys. This projection is read-only, and never
// exposes the endpoint, condition or usefulness of an unobserved connection.
function createDestinationSurveyOptions({world,navigation,homeArrivals=null}){
 const cue=createDestinationObstructionCue({world,navigation}),arrivalCue=createExploratoryArrivalCue({world,navigation}),nav=navigation.configuration(),
  planner=new PerceivedNavigation({knownGraph:nav.globalGraph}),homeCue=homeArrivals?createHomeArrivalCue({world,navigation,homeArrivals}):null;
 return ({actor,source,subject,revision,limit=2})=>{
  if(revision!==world.revision||!Number.isSafeInteger(limit)||limit<1||limit>2)throw Error("Invalid destination survey boundary");
  const e=event(world,source);
  if(e.activityId===homeArrival){
   if(!homeCue)return [];
   const topic=homeCue(actor,e),v=e.evidence.homeArrival;
   // The concern controller canonicalizes object keys; topic identity is
   // semantic, not checkpoint serialization order.
   if(!subject||topic.topologyVersion!==subject.topologyVersion||topic.edge!==subject.edge||topic.mode!==subject.mode||
      world.locate(actor).region!==e.region||world.entityHistory(actor,v.arrival,{kinds:["transfer"]}).some(x=>x.id>v.arrival&&x.kind==="transfer"))return [];
   const {d}=startWitness(world,event(world,v.arrival).evidence.destinationTravel.start),node=legOf(d.context.journey).to;
   const known=encounteredObservations(world,actor,navigation.knowledge(actor,{mode:topic.mode}),topic.mode);
   const route=planner.choose({actor,at:world.time,revision,from:node,to:v.home.node,mode:topic.mode,observations:known.map(k=>k.observation)});
   if(route.status!=="unreachable")return [];
   return navigation.local({actor,node,expectedRevision:revision,limit:16}).candidates.filter(c=>!navigation.knownObservation(actor,{edge:c.edge,mode:topic.mode})).slice(0,limit)
    .map(c=>({topologyVersion:topic.topologyVersion,node,edge:c.edge,mode:topic.mode}));
  }
  const arrived=e.activityId===exploratoryArrival;
  if(!arrived&&e.activityId!==blockedActivity)return [];
  const topic=arrived?arrivalCue(actor,e):cue(actor,e);
  if(!topic||topic.topologyVersion!==subject.topologyVersion||topic.edge!==subject.edge||topic.mode!==subject.mode)return [];
  const v=arrived?e.evidence.exploratoryArrival:e.evidence.destinationTravel,boundary=arrived?v.arrival:e.id;
  if(world.locate(actor).region!==e.region||priorBoundary(world,actor,v.owner,v.site)!==boundary)return [];
  const context=arrived?startWitness(world,event(world,v.arrival).evidence.destinationTravel.start).d.context:
   v.start===null?event(world,v.decision).evidence.cognitiveChoice.offers.find(o=>o.id===v.owner).input.context:startWitness(world,v.start).d.context;
  const j=context.journey,leg=legOf(j),node=arrived?leg.to:leg.from,known=encounteredObservations(world,actor,navigation.knowledge(actor,{mode:topic.mode}),topic.mode);
  const route=planner.choose({actor,at:world.time,revision,from:node,to:j.route.to,mode:topic.mode,observations:known.map(k=>k.observation)});
  if(route.status!=="unreachable")return [];
  // Bounded local affordance page. No global graph search for novel
  // edges or hidden paths. Mode support is tested by the actual survey.
  const page=navigation.local({actor,node,expectedRevision:revision,limit:16});
  return page.candidates.filter(c=>!navigation.knownObservation(actor,{edge:c.edge,mode:topic.mode})).slice(0,limit)
   .map(c=>({topologyVersion:topic.topologyVersion,node,edge:c.edge,mode:topic.mode}));
 };
}
// Objective disposition is a selected internal operation, not an
// automatic consequence of failed routing or a change to the need itself.
const objectiveActivity="activity.destination-objective.v1",deferObjective="he.cognition.defer-destination",abandonObjective="he.cognition.abandon-destination",readoptObjective="he.cognition.readopt-destination",objectiveObservation="reference.navigation-discovery.v1";
function createDestinationObjectivePolicy({world,navigation,deferTicks=4n,readoption=false}){
 if(!navigation?.boundTo(world)||!pos(deferTicks)||deferTicks>8n||typeof readoption!=="boolean")throw Error("Invalid objective review policy");
 const nav=navigation.configuration(),planner=new PerceivedNavigation({knownGraph:nav.globalGraph}),
  obstruction=createDestinationObstructionCue({world,navigation}),arrival=createExploratoryArrivalCue({world,navigation});
 const configuration={version:1,topologyVersion:nav.topologyVersion,deferTicks,...(readoption?{readoption:true}:{})};
 const edges=new Map(nav.globalGraph.edges.map(e=>[e.id,e])),candidates=new Map(nav.candidates.map(c=>[c.edge,c])),nodes=new Map(nav.nodes.map(n=>[n.id,n.region]));
 function source(actor,id,before){
  if(!Number.isSafeInteger(id)||id>=before)return null;
  const e=event(world,id),arrived=e.activityId===exploratoryArrival;
  if(!arrived&&e.activityId!==blockedActivity)return null;
  const topic=arrived?arrival(actor,e):obstruction(actor,e);
  if(!topic)return null;
  const v=arrived?e.evidence.exploratoryArrival:e.evidence.destinationTravel,boundary=arrived?v.arrival:e.id;
  if(priorBoundary(world,actor,v.owner,v.site,before)!==boundary)return null;
  const context=arrived?startWitness(world,event(world,v.arrival).evidence.destinationTravel.start).d.context:
   v.start===null?event(world,v.decision).evidence.cognitiveChoice.offers.find(o=>o.id===v.owner).input.context:startWitness(world,v.start).d.context;
  const j=context.journey,leg=legOf(j);
  return {actor,owner:v.owner,site:v.site,boundary,source:id,region:e.region,topic,from:arrived?leg.to:leg.from,to:j.route.to};
 }
 function effectValid(actor,input,result,at){
  if(result.status==="readopted")return readoptEffectValid(actor,input,result,at);
  if(!["deferred","abandoned"].includes(result.status)||!Number.isSafeInteger(result.effect))return false;
  const e=event(world,result.effect),v=e.evidence?.destinationObjective,x=source(actor,input.source,e.id);
  if(!x||e.activityId!==objectiveActivity||!e.assessment||!owned(e,actor)||e.at!==at||e.region!==x.region||
     !same(input,{source:x.source,owner:x.owner,site:x.site,boundary:x.boundary})||!same(e.causes,links([x.source,x.boundary])))return false;
  return same(v,{version:1,actor,...input,status:result.status,until:result.status==="deferred"?e.at+deferTicks:null});
 }
 const lifecycle=createObjectiveLifecycle({world,activityId:objectiveActivity,evidenceKey:"destinationObjective",
  operations:{deferred:deferObjective,abandoned:abandonObjective,...(readoption?{readopted:readoptObjective}:{})},
  identity:v=>[v.owner,v.site],verifyEffect:effectValid});
 const state=(actor,owner,site,options)=>lifecycle.state(actor,[owner,site],options);
 function current(actor,id){
  const x=source(actor,id,world.eventCount+1);
  if(!x||world.locate(actor).region!==x.region)return null;
  const s=state(actor,x.owner,x.site);
  return {x,s};
 }
 function routeUnreachable(x){
  const known=encounteredObservations(world,x.actor,navigation.knowledge(x.actor,{mode:x.topic.mode}),x.topic.mode);
  return planner.choose({actor:x.actor,at:world.time,revision:world.revision,from:x.from,to:x.to,mode:x.topic.mode,observations:known.map(k=>k.observation)}).status==="unreachable";
 }
 function operation(id,status){
  return {id,version:1,configuration,execute({actor,input,expectedRevision}){
   const c=current(actor,input.source);
   if(!c||!objectiveTransitionAllowed(c.s,status,c.x.boundary)||
      !same(input,{source:c.x.source,owner:c.x.owner,site:c.x.site,boundary:c.x.boundary})||!routeUnreachable(c.x))throw Error("Objective review is no longer admissible");
   const p=world.locate(actor),e=world.recordAssessment({expectedRevision,region:p.region,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],activityId:objectiveActivity,
    reason:status==="deferred"?"Resident defers unresolved destination":"Resident abandons unresolved destination",causes:links([input.source,input.boundary]),
    evidence:{destinationObjective:{version:1,actor,...input,status,until:status==="deferred"?world.time+deferTicks:null}}});
   return {status,effect:e.id};
  },verify({actor,input,result,at}){return result.status===status&&effectValid(actor,input,result,at)}};
 }
 function offers({actor,concern},view){
  const c=current(actor,concern.source);
  if(!c||c.s.status!=="active"||!routeUnreachable(c.x))return [];
  const {x,s}=c,input={source:x.source,owner:x.owner,site:x.site,boundary:x.boundary};
  return [[deferObjective,"defer",objectiveTransitionAllowed(s,"deferred",x.boundary)],[abandonObjective,"abandon",objectiveTransitionAllowed(s,"abandoned",x.boundary)]].filter(([, ,allowed])=>allowed).map(([operation,id])=>({
   id:"objective."+id,operation,input:structuredClone(input),view:{...view,objective:{site:x.site,status:"unresolved",disposition:id}},causes:links([x.source,x.boundary])
  }));
 }
 // Re-adoption is deliberately limited to fresh firsthand route evidence
 // at the same unresolved local boundary. Historical projection reads only
 // this actor's survey history, not today's discovery cache or road state.
 function surveyFact(actor,e){
  const v=e?.evidence?.discovery,edge=edges.get(v?.edge),c=candidates.get(v?.edge);
  if(e?.activityId!==objectiveObservation||e.assessment||!owned(e,actor)||v?.version!==1||v.topologyVersion!==nav.topologyVersion||
     !edge||!c?.visible||edge.from!==v.node||nodes.get(v.node)!==e.region||!edge.modes.includes(v.mode)||
     v.expectedTicks!==edge.ticks||v.effort!==c.effort||v.risk!==c.risk||v.pathKind!==c.pathKind||v.confidence!==c.confidence)return null;
  const check=inspectConditions(world,c.condition?[{...c.condition,value:true}]:[],e.id);
  if(v.available!==(check.available&&edge.capacity>0n)||!same(check.causes,links([v.conditionEvent])))return null;
  if(v.conditionEvent!==null&&!e.causes.includes(v.conditionEvent))return null;
  return {actor,confidence:v.confidence,observation:{edge:v.edge,available:v.available,expectedTicks:v.expectedTicks,effort:v.effort,risk:v.risk,pathKind:v.pathKind,observedAt:e.at,sourceEvent:e.id}};
 }
 function historicalRoute(x,before,at){
  const map=new Map();
  for(const e of world.entityHistory(x.actor,0,{before,mechanisms:[objectiveObservation]})){
   if(e.id>=before)break;
   if(e.activityId!==objectiveObservation||e.evidence?.discovery?.mode!==x.topic.mode)continue;
   const k=surveyFact(x.actor,e);if(k)map.set(k.observation.edge,k);
  }
  const known=encounteredObservations(world,x.actor,[...map.values()],x.topic.mode,before);
  return planner.choose({actor:x.actor,at,revision:0,from:x.from,to:x.to,mode:x.topic.mode,observations:known.map(k=>k.observation)});
 }
 function candidate(actor,observation,before,at){
  if(!readoption||!Number.isSafeInteger(observation)||observation>=before)return null;
  const e=event(world,observation),fact=surveyFact(actor,e),v=e.evidence?.discovery;
  if(!fact?.observation.available)return null;
  // Deterministically select one abandoned objective per local observation.
  // Only the most recent disposition of that identity may be reconsidered.
  for(const q of lifecycle.latest(actor,{before})){
   const d=q.evidence.destinationObjective;
   if(d.status!=="abandoned"||q.id>=observation)continue;
   lifecycle.verifyDisposition(q,actor);
   const x=source(actor,d.source,before);
   if(!x||x.boundary!==d.boundary||x.region!==e.region||x.topic.edge!==v.edge||x.topic.mode!==v.mode||x.from!==v.node)continue;
   const route=historicalRoute(x,before,at);
   if(route.status!=="found"||!route.sourceEvents.includes(observation))continue;
   return {x,input:{source:x.source,owner:x.owner,site:x.site,boundary:x.boundary,abandonment:q.id,observation},route};
  }
  return null;
 }
 function identifyReadoption(actor,e){
  if(!readoption||e.activityId!==objectiveObservation)return null;
  const c=candidate(actor,e.id,e.id+1,e.at);
  return c?{...c.x.topic,objectiveReadoption:true}:null;
 }
 function readoptEffectValid(actor,input,result,at){
  if(!readoption||result.status!=="readopted"||!Number.isSafeInteger(result.effect))return false;
  const e=event(world,result.effect),c=candidate(actor,input.observation,e.id,at),v=e.evidence?.destinationObjective;
  if(!c||!same(c.input,input)||e.activityId!==objectiveActivity||!e.assessment||!owned(e,actor)||e.at!==at||e.region!==c.x.region||
     !same(e.causes,links([input.source,input.boundary,input.abandonment,input.observation,...c.route.sourceEvents])))return false;
  return same(v,{version:1,actor,...input,status:"readopted",until:null});
 }
 const readoptOperation={id:readoptObjective,version:1,configuration,execute({actor,input,expectedRevision}){
  const c=candidate(actor,input.observation,world.eventCount+1,world.time);
  if(!c||!same(c.input,input)||world.locate(actor).region!==c.x.region)throw Error("Objective re-adoption is no longer admissible");
  const p=world.locate(actor),e=world.recordAssessment({expectedRevision,region:p.region,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],activityId:objectiveActivity,
   reason:"Resident re-adopts a destination after newly observed route evidence",causes:links([input.source,input.boundary,input.abandonment,input.observation,...c.route.sourceEvents]),
   evidence:{destinationObjective:{version:1,actor,...input,status:"readopted",until:null}}});
  return {status:"readopted",effect:e.id};
 },verify({actor,input,result,at}){return readoptEffectValid(actor,input,result,at)}};
 function readoptOffers({actor,concern},view){
  const c=candidate(actor,concern.source,world.eventCount+1,world.time);
  if(!c||world.locate(actor).region!==c.x.region)return [];
  return [{id:"objective.readopt",operation:readoptObjective,input:c.input,
   view:{...view,objective:{site:c.x.site,status:"abandoned",disposition:"readopt",expectedTravelTicks:c.route.expectedTravelTicks}},
   causes:links([c.input.source,c.input.boundary,c.input.abandonment,c.input.observation,...c.route.sourceEvents])}];
 }
 function suppressed(actor,concern){
  const e=event(world,concern.source),v=e.activityId===blockedActivity?e.evidence?.destinationTravel:e.activityId===exploratoryArrival?e.evidence?.exploratoryArrival:null;
  return !!v?.site&&state(actor,v.owner,v.site).status!=="active";
 }
 return Object.freeze({configuration:()=>structuredClone(configuration),boundTo:w=>w===world,state,suppressed,offers,identifyReadoption,readoptOffers,operations:[operation(deferObjective,"deferred"),operation(abandonObjective,"abandoned"),...(readoption?[readoptOperation]:[])]});
}
function installDestinationTravel(scheduler,{ledger,commitments,competition,navigation,discovery,reports=null,recognition,journeys,forecast,onJobSearchArrival=null,onWorkplaceArrival=null,exploratoryWalk=false,exploratoryArrivalInquiry=false,exploratoryHopLimit=1,backtracking=false,homeArrivalInquiry=false,objectivePolicy=null,first=1n,every=4n,priority=9,seed=true,id="activity.destination-travel"}){
 const w=scheduler.world;
 if(!ledger?.boundTo(w)||!commitments?.boundTo(w)||!competition||!navigation?.boundTo(w)||!discovery?.boundTo(w)||
    reports!==null&&!reports.boundTo(w)||!recognition?.boundTo(w)||typeof forecast!=="function"||onJobSearchArrival!==null&&typeof onJobSearchArrival!=="function"||onWorkplaceArrival!==null&&typeof onWorkplaceArrival!=="function"||
    typeof exploratoryWalk!=="boolean"||typeof exploratoryArrivalInquiry!=="boolean"||exploratoryArrivalInquiry&&!exploratoryWalk||!Number.isSafeInteger(exploratoryHopLimit)||exploratoryHopLimit<1||exploratoryHopLimit>16||exploratoryHopLimit>1&&!exploratoryArrivalInquiry||typeof backtracking!=="boolean"||backtracking&&!exploratoryArrivalInquiry||typeof homeArrivalInquiry!=="boolean"||objectivePolicy!==null&&!objectivePolicy.boundTo(w)||!Array.isArray(journeys)||!journeys.length||journeys.length>4096||!nat(first)||!pos(every)||seed&&first<w.time||!Number.isSafeInteger(priority)||!token(id))throw Error("Invalid destination travel provider");
 const nav=navigation.configuration(),planner=new PerceivedNavigation({knownGraph:nav.globalGraph});
 const edges=new Map(nav.globalGraph.edges.map(e=>[e.id,e])),nodes=new Map(nav.nodes.map(n=>[n.id,n.region])),candidates=new Map(nav.candidates.map(c=>[c.edge,c]));
 const profiles=new Map((ledger.configuration.effort??[]).map(p=>[p.actor,p])),specs=new Map();
 for(const j of journeys){
  const p=profiles.get(j.actor),multi=j.destinationNode!==undefined;
  if(!token(j.id)||specs.has(j.id)||!p?.scheduled||!token(j.site)||!token(j.profile)||!token(j.kind)||!token(j.mode))throw Error("Invalid destination route binding");
  if(multi){
   if(j.edge!==undefined||!nodes.has(j.destinationNode)||new Set(nodes.values()).size!==nodes.size)throw Error("Invalid persistent destination route binding");
   specs.set(j.id,{...structuredClone(j),to:j.destinationNode,region:nodes.get(j.destinationNode),leg:p.scheduled.leg});
  }else{
   const edge=edges.get(j.edge),c=candidates.get(j.edge);
   if(!edge||!c||!edge.modes.includes(j.mode)||edge.requires.length||edge.capacity<1n||nodes.get(edge.from)===nodes.get(edge.to)||!nodes.has(edge.from)||!nodes.has(edge.to))throw Error("Invalid direct destination route binding");
   const requirements=c.condition?[{...c.condition,value:true}]:[];
   specs.set(j.id,{...structuredClone(j),from:edge.from,to:edge.to,origin:nodes.get(edge.from),region:nodes.get(edge.to),ticks:edge.ticks,leg:p.scheduled.leg,requirements});
  }
 }
 const homeSpecs=new Map();
 if(homeArrivalInquiry){
  for(const j of specs.values())if(j.kind==="home"){
   if(j.destinationNode===undefined||homeSpecs.has(j.actor))throw Error("Invalid home inquiry journey binding");
   homeSpecs.set(j.actor,{actor:j.actor,node:j.to,region:j.region,site:j.site,profile:j.profile});
  }
  if(!homeSpecs.size)throw Error("Missing home inquiry journeys");
 }
 const config={version:1,first,every,priority,...(onJobSearchArrival?{jobSearchArrival:true}:{}),...(onWorkplaceArrival?{workplaceArrival:true}:{}),...(homeArrivalInquiry?{homeArrivalInquiry:true}:{}),...(exploratoryWalk?{exploratoryWalk:true}:{}),...(exploratoryArrivalInquiry?{exploratoryArrivalInquiry:true}:{}),...(exploratoryHopLimit!==1?{exploratoryHopLimit}:{}),...(backtracking?{backtracking:true}:{}),...(objectivePolicy?{objectivePolicy:objectivePolicy.configuration()}:{}),nav,discovery:discovery.configuration(),reports:reports?.policy()??null,recognition:recognition.configuration(),journeys:[...specs.values()].sort((a,b)=>cmp(a.id,b.id))};
 const task=(j,at,phase,start=null)=>({key:phase+":"+j.id,at,priority:phase==="finish"?priority-5:priority,payload:{id:j.id,phase,start}});
 const owner=j=>id+":"+j.id;
 // Bounded local exploratory steps per obstruction, each based on an actual newer
 // survey. Rank access to the neighboring region, not a fictional route
 // to the original site or hypothetical satisfaction of the original need.
 function exploratoryOffer(j,actor,recognized,destination,route,known,from,person,balance){
  if(!exploratoryWalk||j.destinationNode===undefined||route.status!=="unreachable")return null;
  const home=j.kind==="home";
  if(home&&(!homeArrivalInquiry||destination.source.kind!=="firsthand"))return null;
  const previous=priorBoundary(w,actor,owner(j),j.site,w.eventCount+1,home);
  if(previous===null)return null;
  const boundary=event(w,previous),blocked=boundary.activityId===blockedActivity?boundary.evidence.destinationTravel:null;
  if(blocked){
   if(boundary.region!==person.region||!blocked.checks.some(c=>c.actual?.value!==c.value))return null;
  }else if(boundary.activityId===homeArrival){
   if(!home||boundary.region!==person.region)return null;
  }else{
   if(exploratoryHopLimit===1||boundary.movementId!==movement||boundary.to!==person.region||
      !startWitness(w,boundary.evidence.destinationTravel.start).d.context.journey.exploratory)return null;
  }
  const lineage=exploratoryLineage(w,{actor,owner:owner(j),site:j.site,previous,before:w.eventCount+1});
  if(home){
   const root=event(w,lineage.root);
   if(root.activityId!==homeArrival)return null;
   const {v,j:approach}=homeArrivalWitness(w,actor,root);
   if(v.homeDiscovery!==destination.source.event||v.home.node!==j.to||v.home.profile!==j.profile||approach.route.mode!==j.mode)return null;
  }
  if(lineage.hops>=exploratoryHopLimit)return null;
  const visited=new Set(lineage.visited);
  const options=known.flatMap(k=>{
   const o=k.observation,e=edges.get(o.edge),c=candidates.get(o.edge);
   if(!o.available||!e||!c||e.from!==from||e.id===blocked?.edge||e.requires.length||e.capacity<1n||
      !e.modes.includes(j.mode)||!nodes.has(e.to)||nodes.get(e.to)===j.region||nodes.get(e.to)===person.region||
      visited.has(nodes.get(e.to))||o.expectedTicks!==e.ticks||!Number.isSafeInteger(o.sourceEvent)||o.sourceEvent<=previous)return [];
   const witness=event(w,o.sourceEvent),v=witness.evidence?.discovery;
   if(!owned(witness,actor)||witness.activityId!=="reference.navigation-discovery.v1"||witness.assessment||witness.region!==person.region||
      v?.available!==true||v.edge!==e.id||v.node!==from||v.mode!==j.mode)return [];
   return [{edge:e,k}];
  }).sort((a,b)=>cmp(b.k.confidence,a.k.confidence)||cmp(a.edge.ticks,b.edge.ticks)||cmp(a.edge.id,b.edge.id));
  const next=options[0];if(!next)return null;
  const edge=next.edge,observation=next.k.observation;
  const leg={edge:edge.id,from,to:edge.to,origin:person.region,region:nodes.get(edge.to),ticks:edge.ticks,effort:j.leg,successBps:Number(next.k.confidence/100n)};
  // Require an existing recognizable destination activity, but do not
  // insert its projected benefits into this unknown-route forecast.
  const future=forecast({actor,destination:structuredClone(destination),balance:structuredClone(balance),travelEffort:j.leg,travelTicks:leg.ticks});if(!future||future.jobSearch)return null;
  const descriptor={version:1,owner:owner(j),destination:structuredClone(destination),route:structuredClone(route),leg,exploratory:true,previous,survey:observation.sourceEvent,activity:null,
   travelEffort:j.leg,routeSuccessBps:leg.successBps,...(exploratoryHopLimit!==1?{explorationLimit:exploratoryHopLimit,explorationLineage:lineage}:{}),causes:links([destination.source.event,previous,observation.sourceEvent,...(exploratoryHopLimit!==1?[lineage.root]:[])])};
  if(future.cargo){descriptor.cargo=structuredClone(future.cargo);descriptor.causes=links([...descriptor.causes,future.cargo.sourceEvent]);}
  delete descriptor.destination.revision;delete descriptor.route.revision;
  return {actor,owner:owner(j),duration:leg.ticks,weight:1,context:{kind:"destination",recognition:recognized,journey:descriptor,
   actions:[{id:"journey-travel",ticks:Number(leg.ticks),requires:[],minimum:{time:leg.ticks,effort:j.leg},delta:{time:-leg.ticks,effort:-j.leg,explorationAccess:1n},successBps:leg.successBps}]}};
 }
 // A distinct, deliberately selected retreat to the immediately previous
 // waypoint, never an inferred reverse edge. This reference offers retreat
 // only when no new forward exploratory offer is available.
 function backtrackOffer(j,actor,recognized,destination,route,known,from,person,balance){
  if(!backtracking||j.destinationNode===undefined||route.status!=="unreachable")return null;
  const previous=priorBoundary(w,actor,owner(j),j.site);
  if(previous===null)return null;
  const p=event(w,previous);
  if(p.kind!=="transfer"||p.movementId!==movement||p.to!==person.region)return null;
  const prior=startWitness(w,p.evidence.destinationTravel.start).d;
  if(prior.context.journey.exploratory!==true)return null;
  const lineage=exploratoryLineage(w,{actor,owner:owner(j),site:j.site,previous,before:w.eventCount+1});
  if(j.kind==="home"){
   const root=event(w,lineage.root);
   if(!homeArrivalInquiry||root.activityId!==homeArrival)return null;
   const {v,j:approach}=homeArrivalWitness(w,actor,root);
   if(v.homeDiscovery!==destination.source.event||v.home.node!==j.to||v.home.profile!==j.profile||approach.route.mode!==j.mode)return null;
  }
  const options=known.flatMap(k=>{
   const o=k.observation,e=edges.get(o.edge);
   if(!o.available||!e||!candidates.has(e.id)||e.from!==from||nodes.get(e.to)!==p.from||e.requires.length||
      e.capacity<1n||!e.modes.includes(j.mode)||o.expectedTicks!==e.ticks||!Number.isSafeInteger(o.sourceEvent)||o.sourceEvent<=previous)return [];
   const witness=event(w,o.sourceEvent),v=witness.evidence?.discovery;
   if(!owned(witness,actor)||witness.activityId!=="reference.navigation-discovery.v1"||witness.assessment||witness.region!==person.region||
      v?.available!==true||v.edge!==e.id||v.node!==from||v.mode!==j.mode)return [];
   return [{edge:e,k}];
  }).sort((a,b)=>cmp(b.k.confidence,a.k.confidence)||cmp(a.edge.ticks,b.edge.ticks)||cmp(a.edge.id,b.edge.id));
  const next=options[0];if(!next)return null;
  const future=forecast({actor,destination:structuredClone(destination),balance:structuredClone(balance),travelEffort:j.leg,travelTicks:next.edge.ticks});if(!future||future.jobSearch)return null;
  const edge=next.edge,survey=next.k.observation.sourceEvent;
  const leg={edge:edge.id,from,to:edge.to,origin:person.region,region:p.from,ticks:edge.ticks,effort:j.leg,successBps:Number(next.k.confidence/100n)};
  const descriptor={version:1,owner:owner(j),destination:structuredClone(destination),route:structuredClone(route),leg,backtracking:true,previous,survey,activity:null,
   travelEffort:j.leg,routeSuccessBps:leg.successBps,explorationLineage:lineage,causes:links([destination.source.event,previous,survey,lineage.root])};
  if(future.cargo){descriptor.cargo=structuredClone(future.cargo);descriptor.causes=links([...descriptor.causes,future.cargo.sourceEvent]);}
  delete descriptor.destination.revision;delete descriptor.route.revision;
  return {actor,owner:owner(j),duration:leg.ticks,weight:1,context:{kind:"destination",recognition:recognized,journey:descriptor,
   actions:[{id:"journey-travel",ticks:Number(leg.ticks),requires:[],minimum:{time:leg.ticks,effort:j.leg},delta:{time:-leg.ticks,effort:-j.leg,backtrackAccess:1n},successBps:leg.successBps}]}};
 }
 // Shared perceived route opening. Instrumental callers can estimate a
 // future trip without creating an actual destination activity or commitment.
 function routeOpening(j,actor,futureOrigin=null){
  const person=w.locate(actor),balance=ledger.effortState(actor),origin=futureOrigin??person.region;
  const multi=j.destinationNode!==undefined,from=multi?[...nodes].find(([,region])=>region===origin)?.[0]:j.from;
  const disposition=objectivePolicy?.state(actor,owner(j),j.site);
  if(disposition&&disposition.status!=="active")return null;
  if(!eligible(person)||!from||!multi&&(origin!==j.origin||futureOrigin!==null)||origin===j.region||balance.busy||commitments.owner(actor)!==null)return null;
  const recognized=recognition.assess({actor});if(!recognized)return null;
  // For a conditional future departure, retain current actor-owned knowledge.
  // No imagined encounter or observation at the hypothetical origin.
  const row=futureOrigin===null?null:discovery.planningSources(actor).find(x=>x.values.profile===j.profile&&x.values.site===j.site&&x.values.region===j.region&&x.values.kind===j.kind);
  const destination=futureOrigin===null?knownDestinations({world:w,actor,discovery,reports,kind:j.kind}).find(x=>x.profile===j.profile&&x.site===j.site&&x.region===j.region):
   row?{version:1,actor,at:w.time,revision:w.revision,origin,profile:j.profile,site:j.site,region:j.region,kind:j.kind,observedAt:row.values.observedAt,source:{kind:"firsthand",event:row.eventId}}:null;
  if(!destination)return null;
  while(!navigation.sync({budget:2048}).complete){}
  const retained=navigation.knowledge(actor,{mode:j.mode}),known=multi?encounteredObservations(w,actor,retained,j.mode):retained;
  const route=planner.choose({actor,at:w.time,revision:w.revision,from,to:j.to,mode:j.mode,observations:known.map(k=>k.observation)});
  return {person,balance,multi,from,disposition,recognized,destination,known,route};
 }
 const probability=rs=>rs.reduce((p,r)=>Math.floor(p*Number(r.confidence/100n)/10000),10000);
 function foundRoute(j,{route,known,multi}){
  if(route.status!=="found"||!route.edges.length||route.edges.length>16||!multi&&(route.edges.length!==1||route.edges[0].edge!==j.edge))return null;
  const rows=route.edges.map(r=>known.find(k=>k.observation.edge===r.edge)),routeEdges=route.edges.map(r=>edges.get(r.edge));
  if(routeEdges.some((e,i)=>!e||!rows[i]||!candidates.has(e.id)||!nodes.has(e.from)||!nodes.has(e.to)||nodes.get(e.from)===nodes.get(e.to)||e.requires.length||e.capacity<1n||e.ticks!==route.edges[i].expectedTicks))return null;
  return {rows,routeEdges,travelEffort:j.leg*BigInt(route.edges.length)};
 }
 function previewKnownRoute({actor,kind,site,origin=null}){
  const j=[...specs.values()].find(x=>x.actor===actor&&x.kind===kind&&x.site===site);
  if(!j)return null;
  const opening=routeOpening(j,actor,origin);if(!opening)return null;
  const found=foundRoute(j,opening),{destination,route}=opening;
  if(!found||destination.source.kind!=="firsthand")return null;
  return {version:1,profile:destination.profile,site:destination.site,origin:destination.origin,region:destination.region,
   siteEvent:destination.source.event,nodes:structuredClone(route.nodes),edges:route.edges.map(e=>({edge:e.edge,ticks:e.expectedTicks,sourceEvent:e.sourceEvent})),
   travelTicks:route.expectedTravelTicks,travelEffort:found.travelEffort,successBps:probability(found.rows),causes:links([destination.source.event,...route.sourceEvents])};
 }
 function offer(j,actor){
  const opening=routeOpening(j,actor);if(!opening)return null;
  const {person,balance,multi,from,disposition,recognized,destination,known,route}=opening;
  if(route.status!=="found"){
   if(j.kind==="home"&&(!homeArrivalInquiry||destination.source.kind!=="firsthand"))return null;
   return exploratoryOffer(j,actor,recognized,destination,route,known,from,person,balance)??backtrackOffer(j,actor,recognized,destination,route,known,from,person,balance);
  }
  const found=foundRoute(j,opening);if(!found)return null;
  const {rows,routeEdges,travelEffort}=found;
  const future=forecast({actor,destination:structuredClone(destination),balance:structuredClone(balance),travelEffort,travelTicks:route.expectedTravelTicks});
  if(!future)return null;
  const {cargo,...activity}=future;
  const arrival=j.kind==="home";
  if(arrival&&(destination.source.kind!=="firsthand"||!multi||!same(activity,{arrivalDelta:{atHome:1n}})))return null;
  const input={id:"journey",owner:owner(j),destination,route,binding:{from:{node:from,region:person.region},to:{node:j.to,region:j.region}},travelEffort,routeSuccessBps:probability(rows),activity:arrival?null:activity,...(arrival?{arrivalDelta:activity.arrivalDelta}:{})};
  const edge=routeEdges[0],leg={edge:edge.id,from:edge.from,to:edge.to,origin:person.region,region:nodes.get(edge.to),ticks:edge.ticks,effort:j.leg,successBps:probability(rows.slice(0,1))};
  const p=multi?firstLegJourneyProjection(input,{leg,remainingSuccessBps:probability(rows.slice(1)),previous:priorBoundary(w,actor,owner(j),j.site)}):destinationJourneyProjection(input);
  if(cargo){p.descriptor.cargo=structuredClone(cargo);p.descriptor.causes=links([...p.descriptor.causes,cargo.sourceEvent]);}
  if(activity.storageRoute)p.descriptor.causes=links([...p.descriptor.causes,...activity.storageRoute.causes]);
  if(activity.workDuty)p.descriptor.causes=links([...p.descriptor.causes,activity.workDuty.agreement]);
  if(activity.earningsUse)p.descriptor.causes=links([...p.descriptor.causes,...activity.earningsUse.causes]);
  if(activity.homeRoute)p.descriptor.causes=links([...p.descriptor.causes,...activity.homeRoute.causes,activity.workAgreement]);
  if(activity.jobSearch)p.descriptor.causes=links([...p.descriptor.causes,...activity.jobSearch.causes]);
  // Frontier revisions are checked during projection, but unrelated journal
  // events (including the ranking itself) must not invalidate equal offers.
  if(disposition?.event&&event(w,disposition.event).evidence?.destinationObjective?.status==="readopted")p.descriptor.causes=links([...p.descriptor.causes,disposition.event]);
  delete p.descriptor.destination.revision;delete p.descriptor.route.revision;
  return {actor,owner:owner(j),duration:leg.ticks,weight:1,context:{kind:"destination",recognition:recognized,journey:p.descriptor,actions:p.actions}};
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
  const requirementsFor=leg=>{const c=candidates.get(leg.edge);if(!c)throw Error("Unknown destination edge");return c.condition?[{...c.condition,value:true}]:[]};
  if(phase==="start"){
   if(start!==null||time<first||(time-first)%every!==0n)throw Error("Invalid destination departure cadence");
   schedule(id,task(j,time+every,"start"));
   const x=offer(j,actor);
   if(!x||!competition.authorize(activation,actor,o))return;
   const decision=competition.witness(actor,o);
   selectedOffer(w,actor,o,decision,time,x.context);
   const leg=legOf(x.context.journey),requirements=requirementsFor(leg),checks=inspectConditions(w,requirements);
   if(!checks.available){recordBlocked(j,person,[decision,...checks.causes],{decision,start:null,...(j.destinationNode?{site:j.site,edge:leg.edge}:{}),checks:checks.checks});return;}
   if(x.duration!==leg.ticks||!ledger.canFundActivity(actor,1n,0n))return;
   if(!commitments.acquire(actor,o,leg.ticks))throw Error("Destination commitment failed");
   try{
    const e=w.recordAssessment({expectedRevision:w.revision,region:person.region,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],activityId:startActivity,
     reason:"Selected destination journey begins",causes:links([decision,...checks.causes]),evidence:{destinationTravel:{version:1,actor,owner:o,decision,due:time+leg.ticks,context:x.context,requirements,opening:checks.checks}}});
    schedule(id,task(j,time+leg.ticks,"finish",e.id));
   }catch(e){commitments.release(actor,o);throw e;}
   return;
  }
  const opened=startWitness(w,start),{d}=opened,leg=legOf(d.context.journey),requirements=requirementsFor(leg),edge=edges.get(leg.edge);
  if(d.actor!==actor||d.owner!==o||d.due!==time||d.context.journey.exploratory&&(d.context.journey.explorationLimit??1)!==exploratoryHopLimit||d.context.journey.backtracking&&!backtracking||d.context.journey.destination.kind==="home"&&(d.context.journey.exploratory||d.context.journey.backtracking)&&!homeArrivalInquiry||!same(d.requirements,requirements)||d.context.journey.destination.region!==j.region||
     !edge||edge.from!==leg.from||edge.to!==leg.to||edge.ticks!==leg.ticks||nodes.get(edge.from)!==leg.origin||nodes.get(edge.to)!==leg.region||leg.effort!==j.leg||
     j.destinationNode===undefined&&leg.edge!==j.edge||commitments.owner(actor)!==o)throw Error("Invalid pending destination journey");
  let searchArrival=null,workplaceArrival=null;
  try{
   const changes=disruptions(w,opened,w.eventCount+1),checks=inspectConditions(w,requirements);
   if(changes.length||!checks.available||!eligible(person)||person.region!==leg.origin||!ledger.canFundActivity(actor,1n,0n)){
    recordBlocked(j,person,[start,...changes,...checks.causes],{start,decision:d.decision,...(j.destinationNode?{site:j.site,edge:leg.edge}:{}),checks:checks.checks,disruptions:changes});return;
   }
   const arrived=w.transferRanges({expectedRevision:w.revision,from:leg.origin,to:leg.region,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],movementId:movement,
    reason:"Resident completes selected destination journey",causes:links([start,...checks.causes]),evidence:{destinationTravel:{version:1,actor,decision:d.decision,start,checks:checks.checks}}});
   ledger.effortState(actor); // verify and debit the actual leg exactly once
   if(onWorkplaceArrival&&d.context.journey.destination.kind==="workplace"&&d.context.journey.activity?.workDuty&&leg.region===d.context.journey.destination.region)workplaceArrival={actor,arrival:arrived.id,journey:d.context.journey};
   if(onJobSearchArrival&&d.context.journey.activity?.jobSearch&&leg.region===d.context.journey.destination.region)searchArrival={actor,search:d.context.journey.activity.jobSearch,arrival:arrived.id};
   if(homeArrivalInquiry&&d.context.journey.destination.kind==="rest"&&!d.context.journey.exploratory&&!d.context.journey.backtracking&&leg.region===d.context.journey.destination.region){
    const home=homeSpecs.get(actor),known=home&&discovery.known(actor,home.site);
    if(home&&home.region!==leg.region&&known?.profile===home.profile)w.recordAssessment({expectedRevision:w.revision,region:leg.region,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],activityId:homeArrival,
     reason:"Completed destination arrival motivates reconsidering a known residence",causes:links([arrived.id,known.event]),evidence:{homeArrival:{version:1,actor,arrival:arrived.id,homeDiscovery:known.event,home}}});
   }
   if(exploratoryArrivalInquiry&&d.context.journey.exploratory===true)w.recordAssessment({expectedRevision:w.revision,region:leg.region,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],activityId:exploratoryArrival,
    reason:"Resident reaches an exploratory waypoint with unresolved destination",causes:[arrived.id],evidence:{exploratoryArrival:{version:1,actor,owner:o,site:j.site,arrival:arrived.id}}});
  }finally{commitments.release(actor,o);}
  if(searchArrival)onJobSearchArrival(searchArrival);
  if(workplaceArrival)onWorkplaceArrival(workplaceArrival);
 }});
 if(seed)for(const j of specs.values())scheduler.schedule(id,task(j,first,"start"));
 return {previewKnownRoute};
}
export {installDestinationTravel,verifyDestinationTravel,createDestinationObstructionCue,createExploratoryArrivalCue,createHomeArrivalCue,homeArrival as destinationHomeArrival,createDestinationSurveyOptions,createDestinationObjectivePolicy,objectiveActivity as destinationObjectiveActivity,deferObjective,abandonObjective,readoptObjective,exploratoryArrival as destinationExploratoryArrival,movement as destinationTravelMovement,startActivity as destinationTravelStart,blockedActivity as destinationTravelBlocked};
