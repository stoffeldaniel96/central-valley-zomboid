// Read-only diagnostics, separate from authoritative replay/conservation.
// Nonzero economic activity is evidence of liveness, not sustainability.
import {rankIndividualChoices} from "./individual-decision.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const tally=()=>({offered:0,eligible:0,selected:0,insufficientOpening:0,otherRejected:0,reasons:{},counterfactual:null});
const actorRow=actor=>({actor,decisions:0,noSelection:0,incomplete:0,opportunities:{employment:tally(),provisioning:tally(),rest:tally(),destination:tally(),return:tally()},restCompletions:0});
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
export {summarizeR4Liveness};
