// Economic experience is participant-specific, not a global price oracle.
// Exact quotes/results originate in verified settlement history. Reports
// transmit only those observable terms, never hidden motives or balances.
const trade="economy.settlement.v1",merchant="economy.merchant-checkout.v1",report="experience.economic-report.v1";
const eligible=new Set(["susceptible","resistant","incubating"]);
const token=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid economic experience contract");return x};
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const pos=x=>typeof x==="bigint"&&x>0n;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const links=xs=>[...new Set(xs)].sort(cmp);
const same=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?String(v)+"n":v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
function normalizeEconomicExperience(raw){
 plain(raw,["version","actors","topics","samples","maxAgeTicks","priorSuccess","priorFailure","reports"]);
 if(raw.version!==1||!Array.isArray(raw.actors)||!raw.actors.length||raw.actors.length>4096||!Array.isArray(raw.topics)||!raw.topics.length||raw.topics.length>128||!int(raw.samples,1,16)||!pos(raw.maxAgeTicks)||!int(raw.priorSuccess,1,1000)||!int(raw.priorFailure,1,1000))throw Error("Invalid economic experience configuration");
 const actors=[...raw.actors].sort(cmp);if(actors.some((a,i)=>typeof a!=="bigint"||a<0n||i&&a===actors[i-1]))throw Error("Invalid economic experience actors");
 const ids=new Set(),keys=new Set(),topics=raw.topics.map(t=>{
  plain(t,["id","region","give","receive","quantity","kind"]);
  const key=JSON.stringify([t.region,t.give,t.receive,String(t.quantity),t.kind]);
  if(![t.id,t.region,t.give,t.receive].every(token)||t.give===t.receive||!pos(t.quantity)||!["reciprocal","merchant"].includes(t.kind)||ids.has(t.id)||keys.has(key))throw Error("Invalid or duplicate economic topic");
  ids.add(t.id);keys.add(key);return {...t};
 }).sort((a,b)=>cmp(a.id,b.id));
 let reports;if(raw.reports!==undefined){plain(raw.reports,["weightBps","maxHops"]);if(!int(raw.reports.weightBps,1,10000)||!int(raw.reports.maxHops,1,8))throw Error("Invalid economic report policy");reports={...raw.reports}}
 return {version:1,actors,topics,samples:raw.samples,maxAgeTicks:raw.maxAgeTicks,priorSuccess:raw.priorSuccess,priorFailure:raw.priorFailure,...(reports?{reports}:{})};
}
class EconomicExperience{
 #world;#ledger;#config;#topics;#actors;#matches=new Map();#merchants;#cursor=0;#direct=new Map();#heard=new Map();#accounts=new Map();
 constructor(world,ledger,raw){
  if(!ledger?.boundTo?.(world)||typeof ledger.verifyHistory!=="function")throw Error("Economic experience requires bound authoritative ledger");
  this.#world=world;this.#ledger=ledger;this.#config=normalizeEconomicExperience(raw);this.#actors=new Set(this.#config.actors);this.#topics=new Map(this.#config.topics.map(t=>[t.id,t]));
  for(const a of this.#actors)if(world.locate(a).template!=="human")throw Error("Economic experience requires human identity");
  const s=ledger.configuration.settlement;if(!s)throw Error("Economic experience requires settlement");
  this.#deferredMethods=new Set((s.deferred?.rules??[]).map(r=>r.method));
  const units=new Set(s.units.map(u=>u.unit));this.#merchants=new Map((s.merchants??[]).map(m=>[m.id,m]));
  for(const t of this.#topics.values()){
   if(!units.has(t.give)||t.kind==="reciprocal"&&!units.has(t.receive)||t.kind==="merchant"&&![...this.#merchants.values()].some(m=>m.region===t.region&&m.unit===t.receive))throw Error("Invalid economic topic unit");
   this.#matches.set(this.#match(t.region,t.kind,t.give,t.receive,t.quantity),t.id);
  }
 }
 configuration(){return structuredClone(this.#config)}
 boundTo(world){return this.#world===world}
 #match(region,kind,give,receive,quantity){return JSON.stringify([region,kind,give,receive,String(quantity)])}
 #key(actor,topic){return JSON.stringify([String(actor),topic])}
 #binding(actor,topic){if(!this.#actors.has(actor)||!this.#topics.has(topic))throw Error("Unknown economic actor or topic");return this.#topics.get(topic)}
 #account(id){if(!this.#accounts.has(id)){const a=this.#ledger.account(id);this.#accounts.set(id,{unit:a.unit,owner:a.owner})}return this.#accounts.get(id)}
 #append(map,key,row){const rows=map.get(key)??[];map.set(key,[...rows,row].sort((a,b)=>cmp(a.sourceEvent,b.sourceEvent)).slice(-this.#config.samples))}
 #record(e,direct){
  const p=e.evidence,q=e.interactionId===trade?p.offer:p.request.offer;
  // Deferred issuance is not an observed completed immediate exchange.
  if(!["settled","refused","infeasible"].includes(p.outcome))return;
  // Deferred attempts must not be treated as spot offers.
  if(q.legs.some(l=>l.method&&this.#deferredMethods.has(l.method)))return;
  const add=(actor,kind,give,receive,quantity,amount)=>{
   if(!this.#actors.has(actor))return;
   const topic=this.#matches.get(this.#match(e.region,kind,give,receive,quantity));if(!topic)return;
   this.#append(direct,this.#key(actor,topic),{origin:actor,sourceEvent:e.id,sourceAt:e.at,amount,settled:p.outcome==="settled",hops:0,heardEvent:e.id});
  };
  if(e.interactionId===merchant){
   const m=this.#merchants.get(p.request.merchant),pay=q.legs[0],a=this.#account(pay.from);
   add(q.buyer,"merchant",a.unit,m.unit,p.request.quantity,pay.amount);return;
  }
  // Exact two-leg reciprocal exchange. Mixed bundles need a separate
  // multivariate observation contract, not a manufactured scalar price.
  if(q.legs.length!==2)return;
  for(const l of q.legs){
   const a=this.#account(l.from),b=this.#account(l.to),other=q.legs.find(x=>x!==l),c=this.#account(other.from),d=this.#account(other.to);
   if([a,b,c,d].some(x=>x.owner.kind!=="individual")||a.owner.id!==d.owner.id||b.owner.id!==c.owner.id)continue;
   add(BigInt(a.owner.id),"reciprocal",a.unit,c.unit,other.amount,l.amount);
  }
 }
 #deferredMethods=new Set();
 #reportPlan({from,to,topic,sourceEvent},at,direct,heard){
  const policy=this.#config.reports;if(!policy||from===to||!int(sourceEvent,1,Number.MAX_SAFE_INTEGER))throw Error("Invalid economic report request");
  this.#binding(from,topic);this.#binding(to,topic);const sk=this.#key(from,topic),rk=this.#key(to,topic);
  const origin=(direct.get(sk)??[]).find(x=>x.sourceEvent===sourceEvent)??(heard.get(sk)??[]).find(x=>x.sourceEvent===sourceEvent),prior=heard.get(rk)??[];
  if(!origin||origin.origin===to||origin.hops>=policy.maxHops||at-origin.sourceAt>this.#config.maxAgeTicks||at<origin.sourceAt||prior.some(x=>x.sourceEvent===sourceEvent)||prior.length>=this.#config.samples&&sourceEvent<=prior[0].sourceEvent)throw Error("Economic report lacks fresh unique known source");
  return {version:1,from,to,topic,sourceEvent,sourceAt:origin.sourceAt,origin:origin.origin,amount:origin.amount,settled:origin.settled,hops:origin.hops+1,priorHeardEvent:origin.heardEvent};
 }
 #sync(){
  this.#ledger.verifyHistory();const {events,next}=this.#world.mechanismEvents(this.#cursor,[trade,merchant,report]);
  const direct=new Map(this.#direct),heard=new Map(this.#heard);
  for(const e of events){
   if(e.interactionId!==report){this.#record(e,direct);continue}
   const p=e.evidence,expected=this.#reportPlan(p,e.at,direct,heard),roles=e.participants??[];
   if(e.kind!=="interaction"||!e.observation||e.batches!==1n||roles.length!==2||[p.from,p.to].some((actor,i)=>{const r=roles[i];return r.id!==(i?"listener":"speaker")||r.template!=="human"||!eligible.has(r.state)||r.count!==1n||r.ranges.length!==1||r.ranges[0].start!==actor||r.ranges[0].end!==actor+1n})||!same(p,expected)||[p.sourceEvent,p.priorHeardEvent].some(id=>!e.causes.includes(id))||e.resources.length||e.effects.length||e.created.length)throw Error("Economic report replay mismatch");
   this.#append(heard,this.#key(p.to,p.topic),{origin:p.origin,sourceEvent:p.sourceEvent,sourceAt:p.sourceAt,amount:p.amount,settled:p.settled,hops:p.hops,heardEvent:e.id});
  }
  this.#direct=direct;this.#heard=heard;this.#cursor=next;
 }
 share({from,to,topic,sourceEvent},{expectedRevision}={}){
  const w=this.#world;if(w.revision!==expectedRevision)throw Error("Stale economic report");
  this.#sync();const p=this.#reportPlan({from,to,topic,sourceEvent},w.time,this.#direct,this.#heard),people=[w.locate(from),w.locate(to)];
  if(people[0].region!==people[1].region||people.some(x=>x.template!=="human"||!eligible.has(x.state)))throw Error("Economic report requires eligible co-located participants");
  const e=w.commitInteraction({expectedRevision,region:people[0].region,interactionId:report,batches:1n,observation:true,roles:people.map((x,i)=>({id:i?"listener":"speaker",template:"human",state:x.state,count:1n,ranges:[{start:x.ordinal,end:x.ordinal+1n}]})),reason:"Individuals communicate observed exchange terms and outcome",causes:links([p.sourceEvent,p.priorHeardEvent]),evidence:p});this.#sync();return {event:e.id,...p};
 }
 estimate(actor,topic,amount){
  if(!pos(amount))throw Error("Invalid estimated tender amount");const t=this.#binding(actor,topic);this.#sync();
  const k=this.#key(actor,topic),asOf=this.#world.time,rows=[...(this.#direct.get(k)??[]),...(this.#heard.get(k)??[])].filter(x=>asOf-x.sourceAt<=this.#config.maxAgeTicks).sort((a,b)=>cmp(a.sourceEvent,b.sourceEvent));
  const weighted=rows.map(x=>{let weight=10000;for(let i=0;i<x.hops;i++)weight=Math.floor(weight*this.#config.reports.weightBps/10000);return {...x,weightBps:weight}}).filter(x=>x.weightBps>0);
  const exact=weighted.filter(x=>x.amount===amount);let a=BigInt(this.#config.priorSuccess)*10000n,b=BigInt(this.#config.priorFailure)*10000n;
  for(const x of exact)if(x.settled)a+=BigInt(x.weightBps);else b+=BigInt(x.weightBps);
  const prices=weighted.filter(x=>x.settled).sort((a,b)=>cmp(a.amount,b.amount)||cmp(a.sourceEvent,b.sourceEvent)),total=prices.reduce((n,x)=>n+x.weightBps,0);
  const quantile=p=>{let cumulative=0;for(const x of prices){cumulative+=x.weightBps;if(cumulative*100>=total*p)return x.amount}return null};
  return structuredClone({actor,topic:t,asOf,amount,probabilityBps:Number(10000n*a/(a+b)),directSamples:exact.filter(x=>!x.hops).length,reportSamples:exact.filter(x=>x.hops).length,prior:{success:this.#config.priorSuccess,failure:this.#config.priorFailure},policy:{samples:this.#config.samples,maxAgeTicks:this.#config.maxAgeTicks,...(this.#config.reports?{reports:this.#config.reports}:{})},price:{samples:prices.length,low:quantile(25),median:quantile(50),high:quantile(75),causes:links(prices.flatMap(x=>[x.sourceEvent,x.heardEvent]))},observations:weighted,causes:links(exact.flatMap(x=>[x.sourceEvent,x.heardEvent]))});
 }
}
// The use remains hypothetical. A checkout is allocation, not actual
// consumption; callers must supply projected effects and delay appropriate
// to their own expected delivery/access path.
function estimatedExchangeUse(experience,{actor,topic,amount,id,delay,effects}){
 if(!token(id)||typeof delay!=="bigint"||delay<0n||!effects||typeof effects!=="object"||Array.isArray(effects))throw Error("Invalid estimated exchange use");
 const estimate=experience.estimate(actor,topic,amount),p=estimate.probabilityBps;
 return {estimate,use:{id,costs:[{unit:estimate.topic.give,quantity:amount}],delay,outcomes:[...(p?[{probabilityBps:p,effects:structuredClone(effects)}]:[]),...(p<10000?[{probabilityBps:10000-p,effects:{}}]:[])],evidence:estimate.causes}};
}
export {normalizeEconomicExperience,EconomicExperience,estimatedExchangeUse};
