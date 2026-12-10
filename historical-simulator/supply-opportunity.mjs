// Retain the entire original menu. Add portfolios substituting one
// same-good unconditional exchange with the contingent acquisition.
// This avoids assuming independent claims on the same future opportunity.
import {estimateRecordedContact} from "./contact-forecast.mjs";
import {projectObservedSupplyChain} from "./contingent-experience.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function augmentContingentSupply({context,knowledge,experience,region,encounter,maxAge=12n,prior=null}){
 const {actor,at,horizon}=context;
 if(!Array.isArray(knowledge)||knowledge.length>1)throw Error("Reference supply chain requires one advertised capability");
 if(!knowledge.length)return {context,forecast:{status:"unknown",reason:"no received capability"}};
 const k=knowledge[0],capability=k.capability,counterpart=capability.actor;
 if(capability.observer!==actor||capability.observedAt!==at||capability.event!==encounter||capability.input.length!==1||capability.output.length!==1)throw Error("Invalid reference supply capability");
 const input=capability.input[0],output=capability.output[0],unit=output.unit,ordinary=context.uses.find(u=>u.id==="exchange-"+unit+".0");
 if(!ordinary)return {context,forecast:{status:"unavailable",reason:"no competing reference purchase menu"}};
 const available=context.holdings.find(h=>h.unit===input.unit)?.quantity;
 if(typeof available!=="bigint"||available<input.quantity)return {context,forecast:{status:available===null||available===undefined?"unknown":"unavailable",reason:"own input not available"}};
 const meals=context.uses.filter(u=>u.id.startsWith("consume-"+unit+"-")&&u.costs.some(c=>c.unit===unit)&&u.delay<=horizon);
 const lastMeal=meals.reduce((n,u)=>u.delay>n?u.delay:n,0n);
 // Receipt is credited after the use phase: a meal at the purchase tick
 // cannot consume the new receipt. The next meal must be strictly later.
 if(lastMeal<=capability.delay+1n)return {context,forecast:{status:"outside-horizon",reason:"no post-production contact before a scheduled use",completionDelay:capability.delay,lastMeal}};
 const observations=experience.negotiationObservations(actor);
 const contacts=[];
 for(let delay=capability.delay+1n;delay<lastMeal;delay++){
  if(contacts.length>=8)throw Error("Reference contact search budget exceeded");
  contacts.push(estimateRecordedContact({actor,counterpart,region,at,encounter,observations,delay,maxAge,prior}));
 }
 const ranked=contacts.filter(c=>c.probabilityBps!==null).sort((a,b)=>b.probabilityBps-a.probabilityBps||cmp(a.delay,b.delay));
 if(!ranked.length)return {context,forecast:{status:"unknown",reason:"no dated contact estimate",contacts}};
 const arrival=ranked[0],lot=(unit,quantity)=>({unit,quantity});
 const forecast=projectObservedSupplyChain({actor,counterpart,at,horizon,region,capability,offer:{give:[input],receive:[lot("note",1n)]},purchase:{delay:arrival.delay,give:[lot("note",1n)],receive:[lot(unit,1n)]},observations:k.observations,maxAge,prior,experience,arrival});
 if(forecast.status!=="estimated")return {context,forecast:{...forecast,contacts}};
 const evidence=[...new Set([...context.evidence,...k.evidence,...forecast.evidence])].sort(cmp);
 if(evidence.length>64)return {context,forecast:{status:"unknown",reason:"supply chain evidence budget exceeded",contacts}};
 const use=forecast.use,stage=forecast.externalActivity;
 // A new alternative must include a later use of the received good.
 // Keep even the retain and ordinary purchase paths unchanged.
 const alternatives=context.plans.filter(p=>p.uses.includes(ordinary.id)&&p.uses.some(id=>meals.some(m=>m.id===id&&m.delay>use.delay))).map(p=>({id:"contingent."+p.id,uses:p.uses.map(id=>id===ordinary.id?use.id:id).sort(cmp)}));
 if(!alternatives.length)return {context,forecast:{status:"outside-horizon",reason:"no compatible consumption portfolio",contacts}};
 if(context.plans.length+alternatives.length>(context.uses.length>6?512:128))throw Error("Contingent supply portfolio budget exceeded");
 return {context:{...context,evidence,uses:[...context.uses,use],plans:[...context.plans,...alternatives],timeline:{...context.timeline,externalActivities:[...(context.timeline.externalActivities??[]),stage]}},forecast:{...forecast,contacts,addedPlans:alternatives.length}};
}
export {augmentContingentSupply};
