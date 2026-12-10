// Reference-independent staged supply agency. Actor-local appraisals
// decide whether to propose, fund and deliver; the existing arrangement
// and ledger journals own the facts. No private stock is queried here.
import {encounterPeer} from "./spatial-encounter.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0,copy=x=>structuredClone(x);
const links=xs=>[...new Set(xs)].sort(cmp);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
function installSupplyAdvanceAgency(scheduler,{id="agency.supply-advance",ledger,intentions,arrangements,encounterContext,commitments,customers,provider,priority=2,seed=true,trace=null}){
 const w=scheduler.world,people=new Set(customers);
 if(!ledger.boundTo(w)||!encounterContext.boundTo(w)||!Array.isArray(customers)||!customers.length||customers.length>4096||people.size!==customers.length||customers.some(a=>typeof a!=="bigint"||a<0n||a>=w.total)||!["configuration","propose","appraise","returnDecision","account"].every(k=>typeof provider?.[k]==="function")||!Number.isSafeInteger(priority)||typeof seed!=="boolean"||trace!==null&&typeof trace!=="function")throw Error("Invalid supply advance agency");
 const config={version:1,id,customers:[...customers].sort(cmp),priority,provider:copy(provider.configuration()),intentions:intentions.configuration(),arrangements:arrangements.configuration(),perception:encounterContext.configuration()};
 const task=(eventId,actor,at)=>({key:eventId+"."+actor,at,priority,payload:{eventId,actor}});
 const expiry=(row)=>({key:"expire."+row.id,at:row.terms.until,priority,payload:{arrangement:row.id}});
 const observe=(actor,eventId)=>encounterContext.observe({actor,eventId,expectedRevision:w.revision});
 function preview(fn,input){const rev=w.revision,out=fn(copy(input));if(w.revision!==rev)throw Error("Supply appraisal mutated world");return out}
 function checked(d){
  if(!d||typeof d.accept!=="boolean"||typeof d.reason!=="string"||!Array.isArray(d.evidence)||d.evidence.length>64||d.evidence.some(n=>!Number.isSafeInteger(n)||n<1||n>w.eventCount))throw Error("Invalid supply decision");
  return d;
 }
 function endIntent(row,action,reason,evidence){
  const i=intentions.get(row.proposer,row.intentionId);
  if(i&&["formed","pursuing","deferred"].includes(i.status))intentions.change({actor:i.actor,id:i.id,action,reason,evidence,...(action==="fulfill"?{actionEvent:evidence[0]}:{})});
 }
 function transfer(row,stage,contact,decisions){
  const actors=[row.proposer,row.recipient];
  const appraisals=actors.map((actor,i)=>arrangements.appraiseTransfer({id:row.id,actor,stage,assent:decisions[i].accept,reason:decisions[i].reason,perception:observe(actor,contact.eventId),evidence:decisions[i].evidence,basis:decisions[i].basis??null}).id);
  if(decisions.some(d=>!d.accept))return {result:null,appraisals};
  const unit=row.terms.exchange[stage].unit,sender=stage==="advance"?row.proposer:row.recipient,recipient=stage==="advance"?row.recipient:row.proposer;
  const from=preview(provider.account,{actor:sender,unit}),to=preview(provider.account,{actor:recipient,unit});
  const result=ledger.performArrangedTransfer({arrangement:row.id,stage,appraisals,from,to},{expectedRevision:w.revision});
  arrangements.change({id:row.id,actor:row.proposer,action:stage==="advance"?"advance":"complete",occurrence:result.eventId,evidence:[result.eventId]});
  if(stage==="return")endIntent(row,"fulfill","actual-agreed-return-received",[result.eventId]);
  if(trace)trace(copy({kind:"supply-advance",stage,actor:row.proposer,other:row.recipient,at:w.time,id:row.id,event:result.eventId}));
  return {result,appraisals};
 }
 function resolve(row,contact){
  if(!row.advanceEvent||w.time<row.terms.from||w.time>=row.terms.until)return;
  const ds=[row.proposer,row.recipient].map(actor=>checked(preview(provider.returnDecision,{actor,arrangement:row,contact,at:w.time})));
  if(trace)trace(copy({kind:"supply-advance",stage:"return-appraisal",at:w.time,id:row.id,actor:row.proposer,decisions:ds.map(d=>({accept:d.accept,reason:d.reason,gain:d.basis?.gain??null}))}));
  transfer(row,"return",contact,ds);
 }
 scheduler.register({id,saveState:()=>({configuration:copy(config)}),loadState:s=>{if(!same(s?.configuration,config))throw Error("Incompatible supply agency checkpoint")},execute({world,time,activation,schedule}){
  if(world!==w||activation.priority!==priority||activation.source!=="explicit")throw Error("Invalid supply activation");
  if(activation.payload?.arrangement!==undefined){
   const row=arrangements.get(activation.payload.arrangement);
   if(!row||activation.key!=="expire."+row.id||time!==row.terms.until)throw Error("Invalid supply expiry activation");
   if(row.status==="agreed"){arrangements.change({id:row.id,actor:row.proposer,action:"miss"});endIntent(row,"abandon","agreed-return-not-observed",[arrangements.get(row.id).lastEvent])}
   else if(row.status==="proposed"){arrangements.change({id:row.id,actor:row.proposer,action:"expire"});endIntent(row,"abandon","proposal-expired",[arrangements.get(row.id).lastEvent])}
   return;
  }
  const {actor,eventId}=activation.payload??{};
  if(!people.has(actor)||activation.key!==eventId+"."+actor)throw Error("Invalid supply contact activation");
  const contact=encounterPeer(w,{eventId,actor});
  if(!contact||contact.at!==time||people.has(contact.other)||[actor,contact.other].some(a=>w.locate(a).region!==contact.region||commitments.owner(a)!==null))return;
  if(encounterContext.prepare&&!encounterContext.prepare()){schedule(id,task(eventId,actor,time));return}
  if([actor,contact.other].some(a=>!observe(a,eventId).result.outbound.received))return;
  const existing=arrangements.active(actor).find(r=>r.terms.exchange&&r.recipient===contact.other);
  if(existing){resolve(existing,contact);return}
  if(arrangements.active(actor).length||arrangements.active(contact.other).length||intentions.active(actor).length)return;
  const proposal=preview(provider.propose,{actor,contact,at:time,perception:observe(actor,eventId)});
  if(proposal===null)return;
  const first=checked(proposal.decision);
  if(trace)trace(copy({kind:"supply-advance",stage:"proposal-appraisal",actor,other:contact.other,at:time,terms:proposal.terms,eligible:first.accept,gain:first.basis?.gain??null}));
  if(!first.accept)return;
  const name="fund-"+actor+"-"+time+"-"+eventId,terms=proposal.terms;
  const form=intentions.change({actor,id:name,action:"form",reason:"future-supply-valued",goal:{kind:terms.kind,target:terms.target,counterpart:contact.other,region:terms.region},motivation:"future-requirements",expiresAt:terms.until+1n,evidence:first.evidence});
  const review=intentions.change({actor,id:name,action:"review",reason:"future-supply-valued",disposition:"pursuing",reviewAt:time,evidence:[form.event]});
  const proposed=arrangements.change({id:name,actor,other:contact.other,action:"propose",intentionId:name,intentionEvent:review.event,terms,perception:observe(actor,eventId),evidence:[review.event,...first.evidence]}).arrangement;
  const second=checked(preview(provider.appraise,{actor:contact.other,arrangement:proposed,contact,at:time}));
  const response=arrangements.appraise({id:name,actor:contact.other,decision:second.accept?"accept":"decline",reason:second.reason,evidence:second.evidence,basis:second.basis??null});
  const row=arrangements.change({id:name,actor:contact.other,other:actor,action:second.accept?"accept":"decline",appraisalEvent:response.id,perception:observe(contact.other,eventId),evidence:[response.id]}).arrangement;
  if(!second.accept){endIntent(row,"abandon","supply-proposal-declined",[row.lastEvent]);return}
  // Reappraise both exact terms under the latest actor-local context.
  const ds=[actor,contact.other].map(actor=>checked(preview(provider.appraise,{actor,arrangement:row,contact,at:time})));
  const funding=transfer(row,"advance",contact,ds);
  if(!funding.result){
   const d=ds.findIndex(x=>!x.accept),sender=d===0?row.proposer:row.recipient;
   const cancelled=arrangements.change({id:name,actor:sender,other:d===0?row.recipient:row.proposer,action:"cancel",reason:ds[d].reason,perception:observe(sender,eventId),evidence:links([...ds[d].evidence,...funding.appraisals])}).arrangement;
   endIntent(cancelled,"abandon","advance-not-performed",[cancelled.lastEvent]);return;
  }
  schedule(id,expiry(row));
 }});
 return {configuration:()=>copy(config),dispatch({world,time,eventId,schedule}){
  if(world!==w||time!==w.time)throw Error("Foreign supply dispatch");
  for(const actor of config.customers)if(encounterPeer(w,{eventId,actor}))schedule(id,task(eventId,actor,time));
 }};
}
export {installSupplyAdvanceAgency};
