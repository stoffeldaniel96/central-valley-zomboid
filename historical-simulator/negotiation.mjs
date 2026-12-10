// Bounded contemporaneous bargaining. Every activation evaluates only
// the active individual's own context plus the received public terms.
import {encounterPeer} from "./spatial-encounter.mjs";
import {negotiationActivity} from "./encounter-exchange-evidence.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {constructExchangeOffers,evaluateProposal,rankNegotiatedOffers,knownExchangeQuotes} from "./exchange-search.mjs";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const token=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9._:-]{0,95}$/.test(x);
const eligible=new Set(["susceptible","resistant","incubating"]);
const legs=p=>p.legs.map(({id,side,unit,...l})=>l);
const terms=p=>({buyer:p.buyer,seller:p.seller,purpose:p.purpose,legs:legs(p).sort((a,b)=>cmp(a.from,b.from)||cmp(a.to,b.to))});
const publicProposal=p=>structuredClone(p);
function installNegotiation(scheduler,{ledger,encounterContext,provider,actors,id="reference.negotiation",priority=3,maxRounds=6,roundCost=0,experience=null,discoverQuotes=false,deduplicatePairs=false,trace=null}){
 const w=scheduler.world;
 if(typeof deduplicatePairs!=="boolean")throw Error("Invalid negotiation dispatch policy");
 if(trace!==null&&typeof trace!=="function")throw Error("Invalid negotiation trace");
 if(!ledger?.boundTo(w)||!encounterContext?.boundTo(w)||!token(id)||!Number.isSafeInteger(priority)||!Number.isSafeInteger(maxRounds)||maxRounds<2||maxRounds>8||typeof roundCost!=="number"||!Number.isFinite(roundCost)||roundCost<0||!Array.isArray(actors)||actors.length>4096||typeof provider?.configuration!=="function"||typeof provider?.observe!=="function")throw Error("Invalid negotiation configuration");
 if(experience!==null&&(!experience.boundTo?.(w)||typeof experience.estimateNegotiation!=="function"||typeof experience.configuration!=="function"||typeof experience.negotiationLearningWindow!=="function"))throw Error("Invalid negotiation learning experience");
 if(typeof discoverQuotes!=="boolean"||discoverQuotes&&(experience===null||typeof experience.negotiationObservations!=="function"))throw Error("Invalid negotiation quote discovery");
 const learningConfig=experience?.configuration()??null,learningActors=new Set(learningConfig?.actors??[]);
 const people=new Map(),policies=new Map(ledger.configuration.settlement.acceptance.map(p=>[p.actor,p]));
 for(const a of actors){
  if(typeof a.actor!=="bigint"||a.actor<0n||a.actor>=w.total||people.has(a.actor)||typeof a.initiate!=="boolean"||!policies.get(a.actor)?.valuation||w.locate(a.actor).template!=="human")throw Error("Invalid negotiation actor");
  if(experience!==null&&!learningActors.has(a.actor))throw Error("Missing negotiation learning actor");
  people.set(a.actor,{actor:a.actor,initiate:a.initiate,model:compileSubjectiveValuation(policies.get(a.actor).valuation)});
 }
 const config={version:1,id,priority,maxRounds,roundCost,actors:[...people.values()].map(({actor,initiate,model})=>({actor,initiate,model:model.definition})).sort((a,b)=>cmp(a.actor,b.actor)),perception:encounterContext.configuration(),provider:structuredClone(provider.configuration()),...(experience!==null?{learning:{version:1,policy:"expected-immediate-exchange-gain",experience:learningConfig}}:{}),...(discoverQuotes?{quoteDiscovery:{version:1}}:{}),...(deduplicatePairs?{pairDispatch:"one-per-pair-tick"}:{})};
 let dispatchAt=null;const dispatched=new Set();
 const configuration=()=>structuredClone(config);
 const task=(encounter,actor,buyer,previous,at)=>({key:[encounter,String(buyer),previous??0].join(":"),at,priority,payload:{encounter,actor,buyer,previous}});
 function read(id){const e=w.events(id-1,1)[0],p=e?.evidence?.negotiation;if(e?.activityId!==negotiationActivity||!p)throw Error("Invalid negotiation predecessor");return {e,p}}
 function local(contact){return [contact.actor,contact.other].every(a=>{const p=w.locate(a);return p.region===contact.region&&p.template==="human"&&eligible.has(p.state)})}
 function record({contact,actor,buyer,seller,previous,round,action,proposal=null,snapshot=null,perception,reason,learning=null}){
  const p=w.locate(actor),causes=[...new Set([contact.eventId,previous,...perception.causes,...(learning?.causes??[]),...(snapshot?.evidence??[]),...(snapshot?.uses.flatMap(u=>u.evidence??[])??[])].filter(Number.isSafeInteger))].sort(cmp);
  return w.recordParticipation({expectedRevision:w.revision,region:contact.region,activityId:negotiationActivity,template:"human",state:p.state,ranges:[{start:actor,end:actor+1n}],reason:"Individual negotiation "+action,causes,evidence:{negotiation:{version:1,encounter:contact.eventId,buyer,seller,actor,other:contact.other,previous,round,action,proposal,snapshot,perception,reason,...(learning?{learning}:{})}}});
 }
 scheduler.register({id,saveState:()=>({configuration:configuration(),...(deduplicatePairs?{dispatchAt,dispatched:[...dispatched].sort(cmp)}:{})}),loadState:s=>{
  if(!same(s?.configuration,config))throw Error("Incompatible negotiation checkpoint");
  if(deduplicatePairs){
   if(s.dispatchAt!==null&&(typeof s.dispatchAt!=="bigint"||s.dispatchAt<0n||s.dispatchAt>w.time)||!Array.isArray(s.dispatched)||s.dispatched.length>65536||new Set(s.dispatched).size!==s.dispatched.length||s.dispatchAt===null&&s.dispatched.length||s.dispatched.some(k=>typeof k!=="string"||!/^\d+:\d+$/.test(k)||!k.split(":").every(v=>people.has(BigInt(v)))||BigInt(k.split(":")[0])>=BigInt(k.split(":")[1])))throw Error("Invalid negotiation dispatch checkpoint");
   dispatchAt=s.dispatchAt;dispatched.clear();for(const k of s.dispatched)dispatched.add(k);
  }
 },execute({time,activation,schedule}){
  const {encounter,actor,buyer,previous}=activation.payload,contact=encounterPeer(w,{eventId:encounter,actor}),a=people.get(actor);
  if(!contact||!a||contact.at!==time||!local(contact))return; // a contact is not a persistent session
  const seller=actor===buyer?contact.other:actor;
  if(!people.has(contact.other)||buyer===seller||![actor,contact.other].includes(buyer))throw Error("Invalid negotiation counterpart");
  const prior=previous===null?null:read(previous),round=prior?prior.p.round+1:1;
  if(prior&&(prior.p.encounter!==encounter||prior.p.buyer!==buyer||prior.p.seller!==seller||prior.p.actor!==contact.other||!["propose","counter"].includes(prior.p.action)||!prior.p.perception.result.outbound.received||prior.e.at!==time)||!prior&&actor!==buyer||round>maxRounds)throw Error("Invalid negotiation continuation");
  if(encounterContext.prepare&&!encounterContext.prepare()){schedule(id,task(encounter,actor,buyer,previous,time));return}
  const revision=w.revision,perception=encounterContext.observe({eventId:encounter,actor,expectedRevision:revision});
  const emit=(stage,data)=>{if(trace)trace(structuredClone({kind:"negotiation",at:time,actor,other:contact.other,encounter,round,previous,stage,...data}))};
  const write=(action,proposal,snapshot,reason,learning=null)=>{const e=record({contact,actor,buyer,seller,previous,round,action,proposal,snapshot,perception,reason,learning});emit("decision",{event:e.id,action,proposal,reason});return e};
  if(!prior&&!perception.result.aware){write("abandon",null,null,"unnoticed-contact");return}
  if(!perception.result.outbound.received){write("abandon",null,null,"communication-unavailable");return}
  const received=prior?publicProposal(prior.p.proposal):null;
  const own=provider.observe({actor,other:contact.other,region:contact.region,at:time,round,received,perception:structuredClone(perception)});
  if(w.revision!==revision)throw Error("Negotiation observation mutated world");
  if(!own){write("abandon",null,null,"no-known-opportunities");return}
  if(own.context.actor!==actor||own.context.at!==time)throw Error("Invalid negotiation actor context");
  if(trace)emit("menu",{context:own.context,routes:own.routes,purpose:own.purpose,...(own.knowledge===undefined?{}:{knowledge:own.knowledge}),...(own.opportunityForecast===undefined?{}:{opportunityForecast:own.opportunityForecast}),...(own.purchaseForecasts===undefined?{}:{purchaseForecasts:own.purchaseForecasts})});
  const appraisal=v=>({eligible:v.eligible,score:v.score,reasons:v.reasons,offerStatus:v.offerStatus,comparison:v.comparison});
  const acceptable=v=>v.eligible&&v.score>roundCost*(round-1);
  if(received){
   const v=evaluateProposal(a.model,own.context,received,actor);
   if(trace)emit("received",{proposal:received,appraisal:appraisal(v),acceptable:acceptable(v)});
   if(acceptable(v)){
    const accept=write("accept",received,v.snapshot,"independent-appraisal");
    const snapshots=[{actor:prior.p.actor,snapshot:prior.p.snapshot,assent:true},{actor,snapshot:v.snapshot,assent:true}].sort((a,b)=>cmp(a.actor,b.actor));
    const exact=legs(received);
    ledger.settle({buyer,seller,purpose:received.purpose,legs:exact,assessments:exact.map(()=>null),valuationAssessments:snapshots},{expectedRevision:w.revision,negotiation:{encounter,acceptEvent:accept.id}});return;
   }
   if(round===maxRounds){write("refuse",received,v.snapshot,"round-limit-or-cost");return}
  }
  if(round===maxRounds){write("abandon",null,null,"round-limit");return}
  const seen=[];for(let p=prior;p;){seen.push(terms(p.p.proposal));p=p.p.previous===null?null:read(p.p.previous)}
  const purpose=received?.purpose??own.purpose;
  const quotes=discoverQuotes?knownExchangeQuotes(experience,{actor,counterpart:contact.other,region:contact.region,purpose,at:time}):[];
  const search=constructExchangeOffers({model:a.model,context:own.context,buyer:actor,seller:contact.other,purpose,routes:own.routes,maxCandidates:own.maxCandidates??64,quotes,region:contact.region});
  const ranked=search.candidates.filter(c=>acceptable(c.appraisal)).map(c=>{
   const p=c.proposal;
   const proposal=actor===buyer?p:{...p,buyer,seller,legs:p.legs.map(l=>({...l,side:l.side==="give"?"receive":"give"}))};
   // Canonical ordering is independent of which participant proposed it.
   proposal.legs=[...proposal.legs].sort((a,b)=>cmp(a.from,b.from)||cmp(a.to,b.to));
   return {proposal,appraisal:c.appraisal,...(c.sourceEvent===undefined?{}:{sourceEvent:c.sourceEvent})};
  }).filter(c=>!seen.some(p=>same(p,terms(c.proposal)))).sort((a,b)=>b.appraisal.score-a.appraisal.score||a.proposal.legs.length-b.proposal.legs.length||cmp(a.proposal.id,b.proposal.id));
  const learned=experience===null?null:rankNegotiatedOffers({experience,actor,counterpart:contact.other,region:contact.region,at:time,candidates:ranked});
  const selected=(learned?.ranked??ranked)[0];
  if(trace)emit("search",{candidates:search.candidates.map(c=>({proposal:c.proposal,appraisal:appraisal(c.appraisal),acceptable:acceptable(c.appraisal)})),ranked:ranked.map(c=>c.proposal.id),selected:selected?.proposal.id??null,minimumRoundGain:roundCost*(round-1)});
  if(!selected){write(prior?"refuse":"abandon",received,null,"no-improving-untried-offer");return}
  const v=evaluateProposal(a.model,own.context,selected.proposal,actor);
  const discovery=ranked.filter(c=>c.sourceEvent!==undefined).map(c=>({id:c.proposal.id,sourceEvent:c.sourceEvent})).sort((a,b)=>cmp(a.id,b.id));
  const learning=learned?{version:2,policy:"expected-immediate-exchange-gain",window:experience.negotiationLearningWindow(),candidateCount:ranked.length,gain:selected.appraisal.score,forecast:selected.forecast,alternatives:learned.alternatives,causes:[...new Set([...learned.causes,...discovery.map(d=>d.sourceEvent)])].sort(cmp),...(discovery.length?{discovery}:{})}:null;
  const e=write(prior?"counter":"propose",selected.proposal,v.snapshot,"independent-search",learning);
  schedule(id,task(encounter,contact.other,buyer,e.id,time));
 }});
 return {configuration,dispatch({world,time,eventId,schedule}){
  if(world!==w||time!==w.time)throw Error("Foreign negotiation dispatch");
  if(deduplicatePairs&&dispatchAt!==time){dispatchAt=time;dispatched.clear()}
  for(const a of [...people.values()].sort((a,b)=>cmp(a.actor,b.actor))){
   if(!a.initiate)continue;const p=encounterPeer(w,{eventId,actor:a.actor});
   if(!p||!people.has(p.other)||people.get(p.other).initiate&&p.other<a.actor)continue;
   if(deduplicatePairs){
    const key=[a.actor,p.other].sort(cmp).join(":");
    if(dispatched.has(key))continue;
    if(dispatched.size>=65536)throw Error("Negotiation pair dispatch budget exceeded");
    dispatched.add(key);
   }
   schedule(id,task(eventId,a.actor,a.actor,null,time));
  }
 }};
}
export {installNegotiation};
