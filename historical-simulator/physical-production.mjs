import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
// Personally titled physical production; plans are pure until a validated
// ledger activity applies them. Stock recipes in MacroWorld remain separate.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const token=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=200;
const pos=x=>typeof x==="bigint"&&x>0n;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid physical production contract")};
const links=xs=>[...new Set(xs.filter(Number.isSafeInteger))].sort(cmp);
const equal=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v);
const startActivity="economy.production-start.v1",finishActivity="economy.production-finish.v1";
function normalizePhysicalProduction(raw,accounts,settlement){
 if(!settlement?.custody||!Array.isArray(raw)||!raw.length||raw.length>4096)throw Error("Invalid physical production configuration");
 const byAccount=new Map(accounts.map(a=>[a.id,a])),units=new Set(settlement.units.filter(u=>u.form==="physical").map(u=>u.unit)),ids=new Set();
 return raw.map(r=>{
  plain(r,["id","actor","region","duration","group","requires","inputs","outputs","valuation","experience","sources","exclusive","effort"]);
  if(!token(r.id)||ids.has(r.id)||typeof r.actor!=="bigint"||r.actor<0n||!token(r.region)||!pos(r.duration)||r.group!==undefined&&!token(r.group)||!Array.isArray(r.requires)||r.requires.length>16)throw Error("Invalid physical production recipe");
  ids.add(r.id);
  const requirements=new Set(),requires=r.requires.map(q=>{
   plain(q,["region","id","value"]);const k=JSON.stringify([q.region,q.id]);
   if(!token(q.region)||!token(q.id)||typeof q.value!=="boolean"||requirements.has(k))throw Error("Invalid production condition");
   requirements.add(k);return {...q};
  }).sort((a,b)=>cmp(a.region,b.region)||cmp(a.id,b.id));
  const lines=(xs,allowEmpty=false)=>{
   if(!Array.isArray(xs)||!allowEmpty&&!xs.length||xs.length>16)throw Error("Production requires finite inputs and outputs");
   const seen=new Set();
   return xs.map(x=>{
    plain(x,["account","boundary","quantity"]);const a=byAccount.get(x.account),b=byAccount.get(x.boundary);
    if(!a||!b||a.owner.kind!=="individual"||a.owner.id!==String(r.actor)||!a.signers.includes(r.actor)||b.owner.kind!=="boundary"||a.unit!==b.unit||!units.has(a.unit)||!pos(x.quantity)||seen.has(a.unit))throw Error("Invalid physical production binding");
    seen.add(a.unit);return {account:a.id,boundary:b.id,quantity:x.quantity};
   }).sort((a,b)=>cmp(a.account,b.account));
  };
  const sources=r.sources===undefined?null:(()=>{
   if(!Array.isArray(r.sources)||!r.sources.length||r.sources.length>16)throw Error("Invalid extraction sources");
   const seen=new Set(),rows=r.sources.map(x=>{
    plain(x,["region","id","unit","amount"]);const key=JSON.stringify([x.region,x.id]);
    if(x.region!==r.region||!token(x.id)||!units.has(x.unit)||!pos(x.amount)||seen.has(key))throw Error("Invalid extraction source");
    seen.add(key);return {...x};
   }).sort((a,b)=>cmp(a.id,b.id));
   return rows;
  })();
  const inputs=lines(r.inputs,!!sources),outputs=lines(r.outputs);
  if(sources){
   const extracted=new Map();
   for(const x of sources)extracted.set(x.unit,(extracted.get(x.unit)??0n)+x.amount);
   if(extracted.size!==outputs.length||outputs.some(x=>extracted.get(byAccount.get(x.account).unit)!==x.quantity))throw Error("Extraction must conserve exact sourced output units");
  }
  if(inputs.some(i=>outputs.some(o=>byAccount.get(i.account).unit===byAccount.get(o.account).unit)))throw Error("Production requires distinct input and output units");
  if(r.effort!==undefined&&!pos(r.effort))throw Error("Invalid recipe effort");
  const valuation=r.valuation===undefined?null:compileSubjectiveValuation(r.valuation).definition;
  if(valuation&&valuation.temporal?.version!==2)throw Error("Productive valuation requires temporal v2");
  if(r.exclusive!==undefined&&(r.exclusive!==true||!valuation))throw Error("Exclusive productive appraisal requires valued recipe");
  let experience=null;
  if(r.experience!==undefined){
   const e=r.experience;plain(e,["version","samples","maxAgeTicks","priorSuccess","priorFailure"]);
   if(e.version!==1||!Number.isSafeInteger(e.samples)||e.samples<1||e.samples>16||!pos(e.maxAgeTicks)||[e.priorSuccess,e.priorFailure].some(n=>!Number.isSafeInteger(n)||n<1||n>1000))throw Error("Invalid production experience policy");
   experience={version:1,samples:e.samples,maxAgeTicks:e.maxAgeTicks,priorSuccess:e.priorSuccess,priorFailure:e.priorFailure};
  }
  return {id:r.id,actor:r.actor,region:r.region,duration:r.duration,...(r.effort===undefined?{}:{effort:r.effort}),...(experience?{experience}:{}),...(sources?{sources}:{}),...(r.exclusive?{exclusive:true}:{}),...(valuation?{valuation}:{}),...(r.group===undefined?{}:{group:r.group}),requires,inputs,outputs};
 }).sort((a,b)=>cmp(a.id,b.id));
}
class PhysicalProduction{
 #recipes;#active=new Map();#history=new Map();
 constructor(recipes){this.#recipes=new Map(recipes.map(r=>[r.id,r]))}
 #expired(p){return {startEvent:p.event,due:p.due,resolvedAt:p.due+1n,outcome:"missed-completion",completionEvent:null}}
 #remember(recipe,row){
  const policy=this.#recipes.get(recipe).experience;if(!policy)return;
  this.#history.set(recipe,[...(this.#history.get(recipe)??[]),row].slice(-policy.samples));
 }
 estimate(actor,recipe,at){
  const r=this.#recipes.get(recipe),policy=r?.experience;
  if(!policy||actor!==r.actor||typeof at!=="bigint"||at<0n)throw Error("Invalid production experience scope");
  const active=this.#active.get(actor);
  const observations=[...(this.#history.get(recipe)??[]),...(active?.recipe===recipe&&at>active.due?[this.#expired(active)]:[])].filter(o=>o.resolvedAt<=at&&at-o.resolvedAt<=policy.maxAgeTicks).slice(-policy.samples);
  const completed=observations.filter(o=>o.outcome==="completed").length,missed=observations.length-completed;
  return structuredClone({version:1,actor,recipe,asOf:at,policy,completed,missed,probabilityBps:Math.floor(10000*(policy.priorSuccess+completed)/(policy.priorSuccess+policy.priorFailure+completed+missed)),observations,causes:links(observations.flatMap(o=>[o.startEvent,o.completionEvent]))});
 }
 state(actor,at){const p=this.#active.get(actor);return p?structuredClone({...p,status:at>p.due?"expired":"active"}):null}
 plan(request,{world,region,at,before,account,custody,source}){
  plain(request,["actor","recipe","phase","start","assent","valuation"]);
  const r=this.#recipes.get(request.recipe),actor=request.actor,phase=request.phase;
  if(!r||actor!==r.actor||region!==r.region||request.assent!==true||!["start","finish"].includes(phase))throw Error("Invalid physical production authority");
  const prior=this.#active.get(actor);
  if(phase==="start"?(request.start!==null||prior&&at<=prior.due):(!prior||request.start!==prior.event||prior.recipe!==r.id||at!==prior.due))throw Error("Invalid physical production timing");
  const conditions=r.requires.map(q=>{
   const actual=world.conditionBefore(q.region,q.id,before);
   if(!actual||actual.value!==q.value)throw Error("Unsatisfied production condition");
   return actual;
  });
  const membership=r.group===undefined?null:world.groupMembershipBefore(r.group,actor,before);
  if(membership&&!membership.member)throw Error("Missing production capability membership");
  if(phase==="finish"&&(!equal(conditions,prior.conditions)||!equal(membership,prior.membership)))throw Error("Production dependency changed during work");
  const postings=[],changes=[],causes=links([...(phase==="finish"?[prior.event]:[]),...(phase==="start"&&prior?[prior.event]:[]),...conditions.map(q=>q.lastEvent),membership?.lastEvent]);
  const sign=phase==="start"?-1n:1n;
  for(const x of phase==="start"?r.inputs:r.outputs){
   const a=account(x.account),b=account(x.boundary),delta=sign*x.quantity;
   if(a.balance+delta<0n||b.balance-delta>0n)throw Error("Insufficient physical production inputs");
   const change=phase==="start"?custody.consume(a.id,actor,x.quantity,account):custody.produce(a.id,actor,x.quantity,account);
   changes.push(change);causes.push(...links([a.lastEvent,b.lastEvent,change.prior]));
   postings.push({account:a.id,unit:a.unit,signer:actor,delta,before:a.balance,after:a.balance+delta},{account:b.id,unit:b.unit,signer:actor,delta:-delta,before:b.balance,after:b.balance-delta});
  }
  const resources=[];
  if(phase==="start")for(const x of r.sources??[]){
   const stock=world.resourceBefore(x.region,x.id,before);
   if(!stock||stock.unit!==x.unit)throw Error("Invalid extraction stock");
   if(stock.amount<x.amount)throw Error("Insufficient extraction stock");
   resources.push({region:x.region,id:x.id,unit:x.unit,before:stock.amount,after:stock.amount-x.amount,debit:x.amount});
   causes.push(...links([stock.lastEvent]));
  }
  const due=phase==="start"?at+r.duration:prior.due;
  const experience=phase==="start"&&r.experience?this.estimate(actor,r.id,at):null;
  if(experience)causes.push(...experience.causes);
  return {resources,evidence:{version:1,source,request:{actor,recipe:r.id,phase,start:request.start,assent:true,...(request.valuation===undefined?{}:{valuation:structuredClone(request.valuation)})},due,conditions,membership,...(experience?{experience}:{}),...(resources.length?{extraction:resources}:{}),postings:postings.sort((a,b)=>cmp(a.account,b.account)),custody:changes},changes,causes:links(causes)};
 }
 apply(plan,event){
  const p=plan.evidence,q=p.request;
  const prior=this.#active.get(q.actor);
  if(q.phase==="start"){
   if(prior)this.#remember(prior.recipe,this.#expired(prior));
   this.#active.set(q.actor,{recipe:q.recipe,event,due:p.due,conditions:p.conditions,membership:p.membership});
  }else{
   this.#remember(q.recipe,{startEvent:prior.event,due:p.due,resolvedAt:p.due,outcome:"completed",completionEvent:event});
   this.#active.delete(q.actor);
  }
 }
}
export {normalizePhysicalProduction,PhysicalProduction,startActivity,finishActivity};
