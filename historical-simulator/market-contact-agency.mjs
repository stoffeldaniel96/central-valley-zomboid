// Search experience is actor-scoped and censored: objective physical
// contact alone is not retained evidence of successful negotiating access.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const nat=x=>typeof x==="bigint"&&x>=0n;
const links=xs=>[...new Set(xs)].sort(cmp);
const copy=x=>structuredClone(x);
function createMarketSearchExperience(world,{maxAge=12n,samples=8,prior={success:1,failure:1}}={}){
 if(!nat(maxAge)||!Number.isSafeInteger(samples)||samples<1||samples>32||!Number.isSafeInteger(prior.success)||!Number.isSafeInteger(prior.failure)||prior.success<0||prior.failure<0||prior.success+prior.failure<1||prior.success+prior.failure>1000000)throw Error("Invalid market search experience policy");
 let cursor=0;const rows=new Map();
 function sync(){
  const page=world.mechanismEvents(cursor,["agency.directed-contact.v1","agency.contact-search-result.v1"]);
  for(const e of page.events){
   const p=e.evidence.directedContact??e.evidence.contactSearchResult;
   if(e.evidence.contactSearchResult&&p.outcome!=="not-found")continue;
   const start=world.events(p.startEvent-1,1)[0],s=start?.evidence?.contactSearch;
   if(start?.activityId!=="agency.contact-search-start.v1"||s?.actor!==p.actor||s.counterpart!==p.counterpart||s.due!==e.at||!e.causes.includes(start.id))throw Error("Invalid market search history");
   const old=rows.get(p.actor)??[];
   old.push({actor:p.actor,counterpart:p.counterpart,region:s.region,intention:s.intention,at:e.at,event:e.id,startEvent:start.id,physicalContact:e.interactionId==="agency.directed-contact.v1"});
   rows.set(p.actor,old.filter(r=>e.at-r.at<=maxAge).slice(-samples));
  }
  cursor=page.next;
 }
 function estimate({actor,counterpart,region,at,messages}){
  if(!nat(actor)||!nat(counterpart)||actor===counterpart||at!==world.time||!Array.isArray(messages)||messages.length>64)throw Error("Invalid market search forecast scope");
  sync();const used=(rows.get(actor)??[]).filter(r=>r.counterpart===counterpart&&r.region===region&&at-r.at<=maxAge).map(r=>{
   const observed=messages.filter(m=>m.encounter===r.event&&m.counterpart===counterpart&&m.region===region&&m.sourceAt===r.at);
   return {event:r.event,startEvent:r.startEvent,at:r.at,outcome:!r.physicalContact?"failed":observed.length?"completed":"unknown",causes:!r.physicalContact?[r.startEvent,r.event]:observed.length?links([r.startEvent,r.event,...observed.map(m=>m.sourceEvent)]):[r.startEvent]};
  });
  const completed=used.filter(r=>r.outcome==="completed").length,failed=used.filter(r=>r.outcome==="failed").length,unknown=used.length-completed-failed;
  const probabilityBps=Number(10000n*BigInt(completed+prior.success)/BigInt(completed+failed+prior.success+prior.failure));
  return {actor,counterpart,region,asOf:at,completed,failed,unknown,prior:copy(prior),probabilityBps,observations:used,causes:links(used.flatMap(r=>r.causes))};
 }
 function latest(actor,intention){sync();return copy((rows.get(actor)??[]).findLast(r=>r.intention===intention)??null)}
 return {configuration:()=>({version:1,maxAge,samples,prior:copy(prior)}),estimate,latest};
}
function installMarketContactAgency(scheduler,{id="reference.market-contact-review",intentions,commitments,search,searchExperience,experience,provider,actors,firstAt=1n,every=1n,lifetime=4n,priority=5,seed=true,trace=null}){
 const w=scheduler.world,people=new Set(actors);
 if(!Array.isArray(actors)||!actors.length||actors.length>4096||people.size!==actors.length||actors.some(a=>!nat(a)||a>=w.total)||!nat(firstAt)||!nat(every)||every===0n||!nat(lifetime)||lifetime<=1n||!Number.isSafeInteger(priority)||typeof provider?.configuration!=="function"||typeof provider?.opportunities!=="function"||typeof seed!=="boolean"||trace!==null&&typeof trace!=="function")throw Error("Invalid market contact agency");
 const config={version:1,id,actors:[...actors].sort(cmp),firstAt,every,lifetime,priority,intentions:intentions.configuration(),search:search.configuration(),experience:searchExperience.configuration(),provider:copy(provider.configuration())};
 const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
 const task=(actor,at)=>({key:String(actor),at,priority,payload:{actor}});
 function assessment(actor,activityId,reason,evidence,causes=[],participation=false){
  const p=w.locate(actor),write=participation?w.recordParticipation.bind(w):w.recordAssessment.bind(w);
  return write({expectedRevision:w.revision,region:p.region,activityId,template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],reason,causes:links(causes),evidence});
 }
 scheduler.register({id,saveState:()=>({configuration:copy(config)}),loadState:s=>{if(!same(s?.configuration,config))throw Error("Incompatible market contact checkpoint")},execute({world,time,activation,schedule}){
  const actor=activation.payload?.actor;
  if(world!==w||!people.has(actor)||activation.key!==String(actor)||activation.priority!==priority||activation.source!=="explicit"||time<firstAt||(time-firstAt)%every!==0n)throw Error("Invalid market contact review activation");
  schedule(id,task(actor,time+every));
  const active=intentions.active(actor);if(active.some(i=>i.id.startsWith("fund-")))return;
  let i=active[0]??null;
  if(i&&time>=i.expiresAt){intentions.change({actor,id:i.id,action:"expire",reason:"acquisition-intention-expired"});i=null}
  if(i){
   const acquired=experience.negotiatedOutcomes(actor).filter(o=>o.counterpart===i.goal.counterpart&&o.region===i.goal.region&&o.outcome==="settled"&&o.sourceEvent>i.lastEvent&&o.receive.some(x=>x.unit===i.goal.target&&x.quantity>0n)).sort((a,b)=>cmp(a.sourceEvent,b.sourceEvent))[0];
   if(acquired){intentions.change({actor,id:i.id,action:"fulfill",reason:"actual-acquisition-observed",actionEvent:acquired.sourceEvent,evidence:[acquired.sourceEvent]});i=null}
   else{
    const latest=searchExperience.latest(actor,i.id);
    if(i.status==="pursuing"&&latest?.physicalContact&&latest.event>i.lastEvent&&time>=i.reviewAt){
     const e=assessment(actor,"agency.market-search-review.v1","Search ended without observed intended acquisition",{version:1,actor,intention:i.id,outcome:"acquisition-not-observed"},[i.lastEvent,latest.startEvent,latest.event],true);
     i=intentions.change({actor,id:i.id,action:"attempt",reason:"acquisition-not-observed",actionEvent:e.id,outcome:"failed",evidence:[e.id]}).intention;
    }
   }
  }
  if(commitments.owner(actor)!==null||i&&time<i.reviewAt)return;
  const rev=w.revision,candidates=provider.opportunities({actor,at:time});
  if(w.revision!==rev||!Array.isArray(candidates)||candidates.length>16||candidates.some(c=>!c||typeof c.eligible!=="boolean"||!c.route||c.gain!==null&&!Number.isFinite(c.gain)||!Array.isArray(c.evidence)||c.evidence.some(e=>!Number.isSafeInteger(e)||e<1||e>w.eventCount)))throw Error("Invalid market contact opportunity appraisal");
  const chosen=candidates.filter(c=>c.eligible&&Number.isFinite(c.gain)&&c.gain>0).sort((a,b)=>b.gain-a.gain||cmp(a.route.counterpart,b.route.counterpart)||cmp(a.route.product,b.route.product)||cmp(a.route.tender,b.route.tender))[0]??null;
  if(trace)trace(copy({kind:"market-contact",stage:"appraisal",actor,at:time,candidates:candidates.map(({proof,...c})=>({...c,retain:proof?.retain??null,pursue:proof?.pursue??null})),chosen:chosen?.route??null}));
  if(!chosen&&!i)return;
  const evidence=links([...candidates.flatMap(c=>c.evidence),...(i?[i.lastEvent]:[])]);
  const e=assessment(actor,"agency.market-contact-appraisal.v1","Actor evaluates directed acquisition against passive opportunities",{version:1,actor,chosen:chosen?.route??null,candidates:candidates.map(c=>({route:c.route,eligible:c.eligible,gain:c.gain})),...(chosen?{proof:chosen.proof}: {})},evidence);
  if(!chosen){
   if(time+every<i.expiresAt)intentions.change({actor,id:i.id,action:"review",reason:"no-improving-directed-opportunity",disposition:"deferred",reviewAt:time+every,evidence:[e.id]});
   return;
  }
  const route=chosen.route;
  if(i&&(i.goal.counterpart!==route.counterpart||i.goal.target!==route.product)){
   intentions.change({actor,id:i.id,action:"abandon",reason:"different-acquisition-preferred",evidence:[e.id]});i=null;
  }
  if(!i)i=intentions.change({actor,id:"acquire-"+route.product+"-"+time,action:"form",reason:"directed-acquisition-valued",goal:{kind:"acquisition",target:route.product,counterpart:route.counterpart,region:route.region},motivation:"future-requirements",expiresAt:time+lifetime,evidence:[e.id]}).intention;
  intentions.change({actor,id:i.id,action:"review",reason:"directed-acquisition-valued",disposition:"pursuing",reviewAt:time,evidence:[e.id]});
  search.start({actor,intentionId:i.id});
 }});
 if(seed)for(const actor of config.actors)scheduler.schedule(id,task(actor,firstAt));
 return {configuration:()=>copy(config)};
}
export {createMarketSearchExperience,installMarketContactAgency};
