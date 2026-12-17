// Read-only diagnostics, separate from authoritative replay/conservation.
// Nonzero economic activity is evidence of liveness, not sustainability.
import {rankIndividualChoices} from "./individual-decision.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const tally=()=>({offered:0,eligible:0,selected:0,insufficientOpening:0,otherRejected:0,reasons:{},counterfactual:null});
const actorRow=actor=>({actor,decisions:0,noSelection:0,incomplete:0,opportunities:{employment:tally(),provisioning:tally(),rest:tally(),destination:tally(),return:tally(),portablePurchase:tally()},restCompletions:0});
function summarizeR4Liveness({rows,actors,produced,consumed,workFlows}){
 const byActor=new Map(actors.map(actor=>[actor,actorRow(actor)])),food=new Map();
 let presentDemand=0n,allocated=0n,shortfall=0n,periods=0;
 for(const e of rows){
  const d=e.evidence?.cognitiveChoice,p=byActor.get(d?.actor);
  if(d?.profile==="town.approach"&&p){
   p.decisions++;if(d.decision.selected===null)p.noSelection++;if(!d.decision.complete)p.incomplete++;
   for(const o of d.offers){
    const bucket=p.opportunities[o.input?.context?.kind];
    if(!bucket||!Object.hasOwn(p.opportunities,o.input?.context?.kind))continue;
    const c=d.decision.candidates.find(x=>x.id===o.id);
    if(!c)throw Error("Missing audited opportunity candidate");
    bucket.offered++;
    if(c.eligible)bucket.eligible++;
    else if(c.reason==="insufficient-opening-resource")bucket.insufficientOpening++;
    else bucket.otherRejected++;
    if(!c.eligible){
     const reason=c.reason??"unspecified";bucket.reasons[reason]=(bucket.reasons[reason]??0)+1;
     // At most one sample per actor and kind. Replay the exact opening,
     // graph and resources, changing only the energy tradeoff weight.
     if(bucket.counterfactual===null&&["employment","provisioning"].includes(o.input.context.kind)&&
        reason==="no-demonstrated-delayed-improvement"&&d.input?.motivation?.tradeoff?.channelWeights?.energy>0.4){
      const input=structuredClone(d.input),originalWeight=input.motivation.tradeoff.channelWeights.energy;
      input.motivation.tradeoff.channelWeights.energy=0.4;
      const hypothetical=rankIndividualChoices(input),q=hypothetical.candidates.find(x=>x.id===o.id);
      bucket.counterfactual={decision:e.id,offer:o.id,originalWeight,comparisonWeight:0.4,originalReason:reason,
       comparisonEligible:q.eligible,comparisonScore:q.score,comparisonReason:q.reason??null,comparisonSelected:hypothetical.selected};
     }
    }
    if(d.decision.selected===o.id)bucket.selected++;
   }
  }
  if(e.activityId==="activity.effort-rest.v1"&&e.evidence.change.kind==="rest-finish"){
   const p=byActor.get(e.evidence.change.actor);if(p)p.restCompletions++;
  }
  if(e.interactionId!=="household.consumption.v1"&&e.activityId!=="household.provisioning-shortfall.v1")continue;
  const v=e.evidence;
  // Both consumption and shortfall steps can carry the same plan.
  // Count the authoritative plan once, at its first journal event.
  if(v.firstEvent!==e.id||v.sequence!==0)continue;
  const plan=v.plan;
  if(!plan?.complete||[plan.demand,plan.consumed,plan.shortfall].some(n=>typeof n!=="bigint"||n<0n)||plan.demand!==plan.consumed+plan.shortfall)
   throw Error("Invalid audited food plan");
  const h=food.get(v.binding.id)??{household:v.binding.id,periods:0,presentDemand:0n,consumed:0n,shortfall:0n};
  h.periods++;h.presentDemand+=plan.demand;h.consumed+=plan.consumed;h.shortfall+=plan.shortfall;food.set(h.household,h);
  periods++;presentDemand+=plan.demand;allocated+=plan.consumed;shortfall+=plan.shortfall;
 }
 if(allocated!==consumed)throw Error("Food liveness totals differ from authoritative consumption");
 const warnings=[];
 if(workFlows===0)warnings.push("no-credited-work");
 if(produced===0n)warnings.push("no-production");
 if(consumed===0n)warnings.push("no-consumption");
 if(shortfall>0n)warnings.push("present-household-food-shortfall");
 if(periods===0)warnings.push("no-observed-food-periods");
 return {classification:produced>0n&&consumed>0n&&workFlows>0?"economic-activity-observed":"economic-liveness-not-demonstrated",
  warnings,food:{periods,presentDemand,consumed:allocated,shortfall,households:[...food.values()].sort((a,b)=>cmp(a.household,b.household))},
  actors:[...byActor.values()].sort((a,b)=>cmp(a.actor,b.actor))};
}
// Additional event-derived outcome funnel. Selected offers and realized
// operations are counted separately; stage totals are not matched cohorts.
const flowCounts=()=>({checkout:0,purchased:0n,pickup:0,pickedUp:0n,deposit:0,deposited:0n,merchantStarts:0,merchantArrivals:0,storageStarts:0,storageArrivals:0,storageLegs:0,workplaceStarts:0,workplaceArrivals:0,workFlows:0,wagesPaid:0n,presentDemand:0n,consumed:0n,shortfall:0n,presentPeriods:0,absentPeriods:0,unknownPeriods:0});
const stageNames=["merchant","storage","workplace","pickup","deposit"];
function summarizeR4Provisioning({rows,actors}){
 const result=new Map(actors.map(actor=>[actor,{actor,...flowCounts(),offers:Object.fromEntries(stageNames.map(k=>[k,{offered:0,eligible:0,selected:0,reasons:{}}]))}]));
 const starts=new Map();
 for(const e of rows){
  const d=e.evidence?.cognitiveChoice,p=result.get(d?.actor);
  if(d?.profile==="town.approach"&&p)for(const o of d.offers){
   const c=o.input?.context,k=c?.kind==="destination"?c.journey?.destination?.kind:c?.kind==="portablePurchase"?c.phase:null;
   if(!stageNames.includes(k))continue;
   const b=p.offers[k],r=d.decision.candidates.find(x=>x.id===o.id);if(!r)throw Error("Missing provisioning candidate");
   b.offered++;if(r.eligible)b.eligible++;else{const reason=r.reason??"unspecified";b.reasons[reason]=(b.reasons[reason]??0)+1;}
   if(d.decision.selected===o.id)b.selected++;
  }
  if(e.activityId==="activity.destination-travel-start.v1"){
   const v=e.evidence.destinationTravel,j=v.context.journey,k=j.destination.kind,p=result.get(v.actor);
   starts.set(e.id,{actor:v.actor,kind:k,region:j.destination.region});
   if(p&&["merchant","storage","workplace"].includes(k))p[k+"Starts"]++;
  }
  if(e.movementId==="activity.destination-travel.v1"){
   const s=starts.get(e.evidence.destinationTravel.start);if(!s)throw Error("Missing provisioning travel start");
   const p=result.get(s.actor);
   if(p&&s.kind==="storage")p.storageLegs++;
   if(p&&["merchant","storage","workplace"].includes(s.kind)&&e.to===s.region)p[s.kind+"Arrivals"]++;
  }
  if(e.interactionId==="economy.merchant-checkout.v1"&&e.evidence.outcome==="settled"){
   const q=e.evidence.request,p=result.get(q.offer.buyer);if(p){p.checkout++;p.purchased+=q.quantity;}
  }
  if(e.flowId==="economy.portable-purchase.v1"){
   const q=e.evidence.request,p=result.get(q.buyer);
   if(p){if(q.phase==="pickup"){p.pickup++;p.pickedUp+=q.quantity;}else if(q.phase==="deposit"){p.deposit++;p.deposited+=q.quantity;}else throw Error("Invalid provisioning custody phase");}
  }
  if(e.flowId?.startsWith("town.production.")){
   const p=result.get(e.participants?.ranges?.[0]?.start);if(p)p.workFlows++;
  }
  if(e.interactionId==="economy.repayment.v1"&&e.evidence.outcome==="settled"&&!e.evidence.request.id.startsWith("recurring:")){
   const p=result.get(e.evidence.request.offer.seller);if(p)p.wagesPaid+=e.evidence.change.applied;
  }
  if(e.interactionId!=="household.consumption.v1"&&e.activityId!=="household.provisioning-shortfall.v1")continue;
  const v=e.evidence;if(v.firstEvent!==e.id||v.sequence!==0)continue;
  for(const m of v.plan.rows??[]){
   const p=result.get(m.ordinal);if(!p)continue;
   if(!m.present){p.absentPeriods++;continue;}
   if(m.required===null){p.unknownPeriods++;continue;}
   if(typeof m.required!=="bigint"||typeof m.allocated!=="bigint"||m.allocated<0n||m.required<m.allocated)throw Error("Invalid provisioning meal allocation");
   p.presentPeriods++;p.presentDemand+=m.required;p.consumed+=m.allocated;p.shortfall+=m.required-m.allocated;
  }
 }
 return [...result.values()].sort((a,b)=>cmp(a.actor,b.actor));
}
function provisioningHoldings(t){
 return t.layout.homes.map(h=>{
  const row={actor:h.actor,collection:0n,intermediateStock:0n,heldByBuyer:0n,heldByOther:0n,storedCustody:0n,pantry:t.world.resource(h.home,h.pantry).amount,cash:t.ledger.account("cash."+h.actor).balance};
  for(const m of t.layout.merchants.filter(m=>m.region!==h.home&&m.actor!==h.actor)){
   const v=t.ledger.deliveryState(m.id,h.actor);
   row.collection+=v.stocks[0].amount;for(const s of v.stocks.slice(1,-1))row.intermediateStock+=s.amount;
   for(const l of v.portable?.lots??[]){
    if(l.holder.kind==="person"){if(l.holder.id===h.actor)row.heldByBuyer+=l.amount;else row.heldByOther+=l.amount;}
    else row.storedCustody+=l.amount;
   }
  }
  return row;
 });
}
// At identical historical openings, project with only the geographic
// calendar removed. This is not a rerun of alternative world history.
function summarizeR4RouteSlack(rows){
 const result={decisions:0,compared:0,incomplete:0,changedSelection:0,candidates:0,eligibilityGained:0,eligibilityLost:0,scoreChanged:0,samples:[]},byKind=new Map();
 for(const e of rows){
  const d=e.evidence?.cognitiveChoice,c=d?.input?.graph?.calendar;
  if(d?.profile!=="town.approach"||c?.version!==2)continue;
  result.decisions++;
  const input={...d.input,graph:{...d.input.graph,calendar:{version:1,at:c.at,windows:c.windows.map(({agreement,start,due})=>({agreement,start,due})),fulfills:c.fulfills}}};
  const prior=rankIndividualChoices(input);
  if(!prior.complete||!d.decision.complete){result.incomplete++;continue;}
  result.compared++;
  if(prior.selected!==d.decision.selected)result.changedSelection++;
  const original=new Map(prior.candidates.map(c=>[c.id,c]));
  for(const offer of d.offers){
   const a=original.get(offer.id),b=d.decision.candidates.find(c=>c.id===offer.id),v=offer.input?.context;
   if(!a||!b)throw Error("Missing route slack comparison candidate");
   const kind=v?.kind==="destination"?"destination."+v.journey.destination.kind:v?.kind??"cognitive";
   const bucket=byKind.get(kind)??{candidates:0,eligibilityGained:0,eligibilityLost:0,scoreChanged:0};byKind.set(kind,bucket);
   result.candidates++;bucket.candidates++;
   const change=a.eligible===b.eligible?null:b.eligible?"eligibilityGained":"eligibilityLost";
   if(change){result[change]++;bucket[change]++;}
   const scoreChanged=Math.abs(a.score-b.score)>1e-12;
   if(scoreChanged){result.scoreChanged++;bucket.scoreChanged++;}
   if((change||scoreChanged)&&result.samples.length<12)result.samples.push({decision:e.id,actor:d.actor,offer:offer.id,kind,temporal:{eligible:a.eligible,score:a.score},geographic:{eligible:b.eligible,score:b.score}});
  }
 }
 return {...result,byKind:Object.fromEntries([...byKind].sort(([a],[b])=>cmp(a,b)))};
}
export {summarizeR4Liveness,summarizeR4Provisioning,provisioningHoldings,summarizeR4RouteSlack};
