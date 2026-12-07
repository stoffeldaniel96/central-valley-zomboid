// Sparse, exact-person direct observations. Neither world truth at a distance
// nor a fabricated memory. Rebuild the bounded expectation cache from history.
const mechanism="experience.availability.v1",reportMechanism="experience.report.v1",eligible=new Set(["susceptible","resistant","incubating"]);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid experience contract")};
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function normalizeExperience(raw){
 plain(raw,["version","topics","actors","samples","maxAgeTicks","priorSuccess","priorFailure","reports"]);
 if(raw.version!==1||!Array.isArray(raw.topics)||!raw.topics.length||raw.topics.length>128||!Array.isArray(raw.actors)||!raw.actors.length||raw.actors.length>4096||!integer(raw.samples,1,64)||typeof raw.maxAgeTicks!=="bigint"||raw.maxAgeTicks<1n||!integer(raw.priorSuccess,1,1000)||!integer(raw.priorFailure,1,1000))throw Error("Invalid experience configuration");
 const ids=new Set(),actors=[...raw.actors].sort(cmp);
 if(actors.some((x,i)=>typeof x!=="bigint"||x<0n||i>0&&x===actors[i-1]))throw Error("Invalid experience actors");
 const topics=raw.topics.map(x=>{
  plain(x,["id","region","stock","unit","quantity","source"]);
  if(![x.id,x.region,x.stock,x.unit,x.source].every(token)||ids.has(x.id)||typeof x.quantity!=="bigint"||x.quantity<=0n)throw Error("Invalid visible availability topic");
  ids.add(x.id);return {...x};
 }).sort((a,b)=>cmp(a.id,b.id));
 let reports;
 if(raw.reports!==undefined){plain(raw.reports,["weightBps","maxHops"]);if(!integer(raw.reports.weightBps,1,10000)||!integer(raw.reports.maxHops,1,8))throw Error("Invalid experience report policy");reports={...raw.reports}}
 return {version:1,topics,actors,samples:raw.samples,maxAgeTicks:raw.maxAgeTicks,priorSuccess:raw.priorSuccess,priorFailure:raw.priorFailure,...(reports?{reports}:{})};
}
class ExperienceLedger{
 #world;#config;#topics;#actors;#records=new Map();#reports=new Map();#cursor=0;
 constructor(world,raw){
  this.#world=world;this.#config=normalizeExperience(raw);
  this.#topics=new Map(this.#config.topics.map(t=>[t.id,t]));this.#actors=new Set(this.#config.actors);
  for(const a of this.#actors)if(world.locate(a).template!=="human")throw Error("Experience requires human identity");
  for(const t of this.#topics.values())if(world.resource(t.region,t.stock)?.unit!==t.unit)throw Error("Missing visible stock binding");
 }
 configuration(){return structuredClone(this.#config)}
 #binding(actor,topic){const t=this.#topics.get(topic);if(!t||!this.#actors.has(actor))throw Error("Unknown observation actor or topic");return t}
 #key(actor,topic){return JSON.stringify([String(actor),topic])}
 #source(t,before){const s=this.#world.resourceBefore(t.region,t.stock,before);if(!s||s.unit!==t.unit)throw Error("Missing observed stock");return s}
 #reportPlan({from,to,topic,sourceEvent},at,records,reports){
  const policy=this.#config.reports;
  if(!policy||from===to||!Number.isSafeInteger(sourceEvent)||sourceEvent<1)throw Error("Invalid experience report request");
  this.#binding(from,topic);this.#binding(to,topic);
  const sender=this.#key(from,topic),receiver=this.#key(to,topic),own=(records.get(sender)??[]).find(x=>x.event===sourceEvent),heard=(reports.get(sender)??[]).find(x=>x.sourceEvent===sourceEvent),prior=reports.get(receiver)??[];
  const origin=own?{origin:from,sourceEvent:own.event,sourceAt:own.at,available:own.available,hops:0,heardEvent:own.event}:heard;
  if(!origin||origin.origin===to||origin.hops>=policy.maxHops||at-origin.sourceAt>this.#config.maxAgeTicks||prior.some(x=>x.sourceEvent===sourceEvent)||prior.length>=this.#config.samples&&sourceEvent<=prior[0].sourceEvent)throw Error("Report lacks fresh unique known source");
  return {version:1,from,to,topic,sourceEvent,sourceAt:origin.sourceAt,origin:origin.origin,available:origin.available,hops:origin.hops+1,priorHeardEvent:origin.heardEvent};
 }
 #sync(){
  const w=this.#world,{events,next}=w.mechanismEvents(this.#cursor,[mechanism,reportMechanism]);
  const staged=new Map(this.#records),reports=new Map(this.#reports);
  for(const e of events){
   if(e.interactionId===reportMechanism){
    const p=e.evidence,expected=this.#reportPlan(p,e.at,staged,reports),roles=e.participants??[];
    if(e.kind!=="interaction"||!e.observation||e.batches!==1n||roles.length!==2||[p.from,p.to].some((actor,i)=>{const x=roles[i];return x.id!==(i?"listener":"speaker")||x.template!=="human"||!eligible.has(x.state)||x.count!==1n||x.ranges.length!==1||x.ranges[0].start!==actor||x.ranges[0].end!==actor+1n})||!same(p,expected)||[p.sourceEvent,p.priorHeardEvent].some(id=>!e.causes.includes(id))||e.resources.length||e.effects.length||e.created.length)throw Error("Experience report replay mismatch");
    const key=this.#key(p.to,p.topic),rows=reports.get(key)??[];reports.set(key,[...rows,{sourceEvent:p.sourceEvent,sourceAt:p.sourceAt,origin:p.origin,available:p.available,hops:p.hops,heardEvent:e.id}].sort((a,b)=>a.sourceEvent-b.sourceEvent).slice(-this.#config.samples));continue;
   }
   const p=e.evidence,t=this.#binding(p?.actor,p?.topic),s=this.#source(t,e.id),key=this.#key(p.actor,p.topic),rows=staged.get(key)??[],prior=rows.at(-1);
   if(e.kind!=="activity"||e.assessment||e.template!=="human"||!eligible.has(e.state)||e.region!==t.region||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==p.actor||e.ranges[0].end!==p.actor+1n||prior?.at===e.at)throw Error("Invalid direct experience participants or duplicate");
   const evidence={version:1,actor:p.actor,topic:t.id,quantity:t.quantity,unit:t.unit,available:s.amount>=t.quantity,source:t.source};
   if(!same(p,evidence)||[s.lastEvent,prior?.event].filter(Number.isSafeInteger).some(id=>!e.causes.includes(id)))throw Error("Experience observation replay mismatch");
   staged.set(key,[...rows,{event:e.id,at:e.at,available:evidence.available}].slice(-this.#config.samples));
  }
  this.#records=staged;this.#reports=reports;this.#cursor=next;
 }
 observe(actor,topic,{expectedRevision}={}){
  const w=this.#world;if(w.revision!==expectedRevision)throw Error("Stale experience observation");
  this.#sync();const t=this.#binding(actor,topic),person=w.locate(actor),prior=this.#records.get(this.#key(actor,topic))?.at(-1);
  if(person.template!=="human"||!eligible.has(person.state)||person.region!==t.region)throw Error("Observation requires eligible local presence");
  if(prior?.at===w.time)return structuredClone(prior); // idempotent same-tick repeated view
  const s=this.#source(t,w.eventCount+1),available=s.amount>=t.quantity;
  const e=w.recordParticipation({expectedRevision,region:t.region,activityId:mechanism,template:"human",state:person.state,ranges:[{start:actor,end:actor+1n}],reason:"Individual observes configured local availability threshold",causes:[...new Set([s.lastEvent,prior?.event].filter(Number.isSafeInteger))].sort((a,b)=>a-b),evidence:{version:1,actor,topic:t.id,quantity:t.quantity,unit:t.unit,available,source:t.source}});
  this.#sync();return {event:e.id,at:e.at,available};
 }
 // Read-only capability discovery for a responder. No disclosure to the
 // requester until the report authority actually commits a transfer.
 reportCapability({from,to,topic}){
  if(!this.#config.reports||!this.#actors.has(from)||!this.#actors.has(to)||!this.#topics.has(topic)||from===to)return null;
  this.#sync();
  const k=this.#key(from,topic),ids=[...new Set([...(this.#records.get(k)??[]).map(x=>x.event),...(this.#reports.get(k)??[]).map(x=>x.sourceEvent)])].sort((a,b)=>b-a);
  for(const sourceEvent of ids){try{return this.#reportPlan({from,to,topic,sourceEvent},this.#world.time,this.#records,this.#reports)}catch(e){if(!String(e).includes("Report lacks fresh unique known source"))throw e}}
  return null;
 }
 share({from,to,topic,sourceEvent},{expectedRevision,causes=[]}={}){
  const w=this.#world;if(w.revision!==expectedRevision)throw Error("Stale experience report");
  this.#sync();const p=this.#reportPlan({from,to,topic,sourceEvent},w.time,this.#records,this.#reports),a=w.locate(from),b=w.locate(to);
  if(a.region!==b.region||[a,b].some(x=>x.template!=="human"||!eligible.has(x.state)))throw Error("Report requires eligible co-located participants");
  const event=w.commitInteraction({expectedRevision,region:a.region,interactionId:reportMechanism,batches:1n,observation:true,roles:[a,b].map((x,i)=>({id:i?"listener":"speaker",template:"human",state:x.state,count:1n,ranges:[{start:x.ordinal,end:x.ordinal+1n}]})),reason:"Individuals exchange a sourced availability report",causes:[...new Set([p.sourceEvent,p.priorHeardEvent,...causes])].sort((a,b)=>a-b),evidence:p});
  this.#sync();return {event:event.id,...p};
 }
 reports(actor,topic){this.#sync();this.#binding(actor,topic);return structuredClone(this.#reports.get(this.#key(actor,topic))??[])}
 expectation(actor,topic){
  this.#sync();this.#binding(actor,topic);
  const rows=this.#records.get(this.#key(actor,topic))??[],fresh=rows.filter(x=>this.#world.time-x.at<=this.#config.maxAgeTicks),successes=fresh.filter(x=>x.available).length,failures=fresh.length-successes,alpha=this.#config.priorSuccess+successes,beta=this.#config.priorFailure+failures;
  const policy=this.#config.reports,heard=(this.#reports.get(this.#key(actor,topic))??[]).filter(x=>this.#world.time-x.sourceAt<=this.#config.maxAgeTicks);
  let a=alpha*10000,b=beta*10000;
  for(const x of heard){let weight=10000;for(let i=0;i<x.hops;i++)weight=Math.floor(weight*policy.weightBps/10000);if(x.available)a+=weight;else b+=weight}
  return structuredClone({actor,topic,asOf:this.#world.time,samples:fresh.length,successes,failures,probabilityBps:Math.floor(10000*a/(a+b)),latest:rows.at(-1)??null,sources:fresh.map(x=>x.event),...(policy?{reports:heard.map(x=>({...x})),reportSamples:heard.length}:{})});
 }
 verify(){this.#sync();return {actors:this.#actors.size,topics:this.#topics.size,observedPairs:this.#records.size,samples:[...this.#records.values()].reduce((n,x)=>n+x.length,0)}}
}
export {normalizeExperience,ExperienceLedger};
