// Sparse, exact-person direct observations. Neither world truth at a distance
// nor a fabricated memory. Rebuild the bounded expectation cache from history.
const mechanism="experience.availability.v1",eligible=new Set(["susceptible","resistant","incubating"]);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid experience contract")};
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function normalizeExperience(raw){
 plain(raw,["version","topics","actors","samples","maxAgeTicks","priorSuccess","priorFailure"]);
 if(raw.version!==1||!Array.isArray(raw.topics)||!raw.topics.length||raw.topics.length>128||!Array.isArray(raw.actors)||!raw.actors.length||raw.actors.length>4096||!integer(raw.samples,1,64)||typeof raw.maxAgeTicks!=="bigint"||raw.maxAgeTicks<1n||!integer(raw.priorSuccess,1,1000)||!integer(raw.priorFailure,1,1000))throw Error("Invalid experience configuration");
 const ids=new Set(),actors=[...raw.actors].sort(cmp);
 if(actors.some((x,i)=>typeof x!=="bigint"||x<0n||i>0&&x===actors[i-1]))throw Error("Invalid experience actors");
 const topics=raw.topics.map(x=>{
  plain(x,["id","region","stock","unit","quantity","source"]);
  if(![x.id,x.region,x.stock,x.unit,x.source].every(token)||ids.has(x.id)||typeof x.quantity!=="bigint"||x.quantity<=0n)throw Error("Invalid visible availability topic");
  ids.add(x.id);return {...x};
 }).sort((a,b)=>cmp(a.id,b.id));
 return {version:1,topics,actors,samples:raw.samples,maxAgeTicks:raw.maxAgeTicks,priorSuccess:raw.priorSuccess,priorFailure:raw.priorFailure};
}
class ExperienceLedger{
 #world;#config;#topics;#actors;#records=new Map();#cursor=0;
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
 #sync(){
  const w=this.#world,{events,next}=w.mechanismEvents(this.#cursor,[mechanism]);
  const staged=new Map(this.#records);
  for(const e of events){
   const p=e.evidence,t=this.#binding(p?.actor,p?.topic),s=this.#source(t,e.id),key=this.#key(p.actor,p.topic),rows=staged.get(key)??[],prior=rows.at(-1);
   if(e.kind!=="activity"||e.assessment||e.template!=="human"||!eligible.has(e.state)||e.region!==t.region||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==p.actor||e.ranges[0].end!==p.actor+1n||prior?.at===e.at)throw Error("Invalid direct experience participants or duplicate");
   const evidence={version:1,actor:p.actor,topic:t.id,quantity:t.quantity,unit:t.unit,available:s.amount>=t.quantity,source:t.source};
   if(!same(p,evidence)||[s.lastEvent,prior?.event].filter(Number.isSafeInteger).some(id=>!e.causes.includes(id)))throw Error("Experience observation replay mismatch");
   staged.set(key,[...rows,{event:e.id,at:e.at,available:evidence.available}].slice(-this.#config.samples));
  }
  this.#records=staged;this.#cursor=next;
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
 expectation(actor,topic){
  this.#sync();this.#binding(actor,topic);
  const rows=this.#records.get(this.#key(actor,topic))??[],fresh=rows.filter(x=>this.#world.time-x.at<=this.#config.maxAgeTicks),successes=fresh.filter(x=>x.available).length,failures=fresh.length-successes,alpha=this.#config.priorSuccess+successes,beta=this.#config.priorFailure+failures;
  return structuredClone({actor,topic,asOf:this.#world.time,samples:fresh.length,successes,failures,probabilityBps:Math.floor(10000*alpha/(alpha+beta)),latest:rows.at(-1)??null,sources:fresh.map(x=>x.event)});
 }
 verify(){this.#sync();return {actors:this.#actors.size,topics:this.#topics.size,observedPairs:this.#records.size,samples:[...this.#records.values()].reduce((n,x)=>n+x.length,0)}}
}
export {normalizeExperience,ExperienceLedger};
