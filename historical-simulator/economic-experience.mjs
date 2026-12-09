import {encounterPeer} from "./spatial-encounter.mjs";
import {replayEncounterContext} from "./encounter-context.mjs";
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
 plain(raw,["version","actors","topics","samples","maxAgeTicks","priorSuccess","priorFailure","reports","generalization"]);
 if(raw.version!==1||!Array.isArray(raw.actors)||!raw.actors.length||raw.actors.length>4096||!Array.isArray(raw.topics)||!raw.topics.length||raw.topics.length>128||!int(raw.samples,1,16)||!pos(raw.maxAgeTicks)||!int(raw.priorSuccess,1,1000)||!int(raw.priorFailure,1,1000))throw Error("Invalid economic experience configuration");
 const actors=[...raw.actors].sort(cmp);if(actors.some((a,i)=>typeof a!=="bigint"||a<0n||i&&a===actors[i-1]))throw Error("Invalid economic experience actors");
 const ids=new Set(),keys=new Set(),topics=raw.topics.map(t=>{
  plain(t,["id","region","give","receive","quantity","kind"]);
  const key=JSON.stringify([t.region,t.give,t.receive,String(t.quantity),t.kind]);
  if(![t.id,t.region,t.give,t.receive].every(token)||t.give===t.receive||!pos(t.quantity)||!["reciprocal","merchant"].includes(t.kind)||ids.has(t.id)||keys.has(key))throw Error("Invalid or duplicate economic topic");
  ids.add(t.id);keys.add(key);return {...t};
 }).sort((a,b)=>cmp(a.id,b.id));
 let reports;if(raw.reports!==undefined){plain(raw.reports,["weightBps","maxHops"]);if(!int(raw.reports.weightBps,1,10000)||!int(raw.reports.maxHops,1,8))throw Error("Invalid economic report policy");reports={...raw.reports}}
 let generalization;if(raw.generalization!==undefined){
  const g=plain(raw.generalization,["quantityDistanceBps","nearbyWeightBps","otherCounterpartWeightBps"]);
  if(!int(g.quantityDistanceBps,1,9999)||!int(g.nearbyWeightBps,1,9999)||!int(g.otherCounterpartWeightBps,0,9999))throw Error("Invalid negotiation generalization policy");
  generalization={...g};
 }
 return {version:1,actors,topics,samples:raw.samples,maxAgeTicks:raw.maxAgeTicks,priorSuccess:raw.priorSuccess,priorFailure:raw.priorFailure,...(reports?{reports}:{}),...(generalization?{generalization}:{})};
}
// Public negotiation evidence is separate from executed exchange experience.
const turnActivity="economy.negotiation-turn.v1";
const samePublic=(a,b)=>JSON.stringify(a,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>typeof v==="bigint"?["bigint",String(v)]:v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function observedTurn(world,e,previous){
 const fail=()=>{throw Error("Negotiation observation replay mismatch")};
 const p=e.evidence?.negotiation,q=p?.perception,actor=p?.actor,other=p?.other;
 if(!p||p.version!==1||typeof actor!=="bigint"||typeof other!=="bigint"||actor===other||![p.buyer,p.seller].includes(actor)||![p.buyer,p.seller].includes(other)||e.kind!=="activity"||e.activityId!==turnActivity||e.template!=="human"||!eligible.has(e.state)||e.count!==1n||e.ranges?.length!==1||e.ranges[0].start!==actor||e.ranges[0].end!==actor+1n||!int(p.encounter,1,e.id-1)||!int(p.round,1,8)||!e.causes.includes(p.encounter))fail();
 const contact=encounterPeer(world,{eventId:p.encounter,actor});
 if(!contact||contact.other!==other||contact.at!==e.at||contact.region!==e.region)fail();
 if(p.previous===null){
  if(previous||p.round!==1||actor!==p.buyer||p.action!=="propose")fail();
 }else{
  if(!previous||!int(p.previous,p.encounter+1,e.id-1)||!e.causes.includes(p.previous)||previous.event!==p.previous||previous.actor!==other||previous.other!==actor||previous.encounter!==p.encounter||previous.buyer!==p.buyer||previous.seller!==p.seller||previous.at!==e.at||previous.round+1!==p.round||!["propose","counter"].includes(previous.action)||!["counter","accept","refuse"].includes(p.action))fail();
  if(["accept","refuse"].includes(p.action)&&!samePublic(p.proposal,previous.proposal))fail();
 }
 if(q?.eventId!==p.encounter||q.actor!==actor||q.other!==other||q.at!==e.at||q.input?.site?.region!==e.region||!samePublic(q.result,replayEncounterContext(q.input))||!q.result.outbound.received||p.previous===null&&!q.result.aware||!Array.isArray(q.causes)||q.causes.some(x=>!e.causes.includes(x)))fail();
 for(const [binding,seen] of [[q.input.site.sight,q.input.sight],...q.input.site.channels.map((c,i)=>[c.condition,q.input.channels[i]])]){
  if(binding===null){if(seen!==null)fail();continue}
  const actual=world.conditionBefore(binding.region,binding.id,e.id)??{...binding,value:null,lastEvent:null};
  if(!samePublic(actual,seen)||actual.lastEvent!==null&&!e.causes.includes(actual.lastEvent))fail();
 }
 if(p.proposal?.buyer!==p.buyer||p.proposal?.seller!==p.seller||!token(p.proposal.purpose)||!Array.isArray(p.proposal.legs)||p.proposal.legs.length<2||p.proposal.legs.length>8)fail();
 if(p.action!=="refuse"&&!p.snapshot)fail();
 if(p.snapshot&&(p.snapshot.actor!==actor||p.snapshot.at!==e.at||[...(p.snapshot.evidence??[]),...(p.snapshot.uses??[]).flatMap(u=>u.evidence??[])].some(x=>!e.causes.includes(x))))fail();
 return {event:e.id,at:e.at,region:e.region,encounter:p.encounter,actor,other,buyer:p.buyer,seller:p.seller,round:p.round,action:p.action,proposal:p.proposal,replyTo:p.previous,quoteEvent:["propose","counter"].includes(p.action)?e.id:p.previous};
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
 #negotiationCursor=0;#negotiationRows=new Map();#negotiationOutcomes=new Map();#negotiationTick=null;#negotiationChains=new Map();#learningVerified=0;#learningLegacy=0;#learningOtherPolicy=0;
 // Only exact participants learn public messages. Abandonment, a missed
 // message and mere proximity are not received market signals.
  #syncNegotiations(){
  this.#ledger.verifyHistory();
  const {events,next}=this.#world.mechanismEvents(this.#negotiationCursor,[turnActivity,trade]);
  const rows=new Map(this.#negotiationRows),outcomes=new Map(this.#negotiationOutcomes);let tick=this.#negotiationTick,chains=new Map(this.#negotiationChains),verified=this.#learningVerified,legacy=this.#learningLegacy,otherPolicy=this.#learningOtherPolicy;
  for(const e of events){
   if(e.at!==tick){tick=e.at;chains=new Map()}
   const p=e.evidence?.negotiation;
   if(e.interactionId===trade){
    if(!p)continue;
    const offer=e.evidence.offer,key=JSON.stringify([p.encounter,String(offer.buyer)]),turn=chains.get(key),outcome=e.evidence.outcome;
    // Ledger verification proves the offer, assent and actual postings.
    // Link it to the same independently projected public conversation.
    if(!turn||turn.action!=="accept"||turn.event!==p.acceptEvent||turn.seller!==offer.seller||turn.at!==e.at||turn.region!==e.region||!["settled","infeasible","refused","issued"].includes(outcome)||!e.causes.includes(turn.event))throw Error("Negotiated outcome observation mismatch");
    chains.delete(key);
    for(const person of [turn.buyer,turn.seller]){
     if(!this.#actors.has(person))continue;
     const {give,receive}=person===turn.buyer?turn.bundles:{give:turn.bundles.receive,receive:turn.bundles.give};
     this.#append(outcomes,String(person),{sourceEvent:e.id,sourceAt:e.at,region:e.region,encounter:p.encounter,acceptEvent:turn.event,quoteEvent:turn.quoteEvent,counterpart:person===turn.buyer?turn.seller:turn.buyer,outcome,give,receive});
    }
    continue;
   }
   const key=JSON.stringify([p?.encounter,String(p?.buyer)]);
   if(p?.action==="abandon"){chains.set(key,{action:"abandon"});continue}
   const turn=observedTurn(this.#world,e,chains.get(key));
   const accounts=new Set(),give=new Map(),receive=new Map();
   for(const l of turn.proposal.legs){
    const a=this.#account(l.from),b=this.#account(l.to),sender=l.side==="give"?turn.buyer:turn.seller,recipient=sender===turn.buyer?turn.seller:turn.buyer;
    if(!["give","receive"].includes(l.side)||!pos(l.amount)||a.owner.kind!=="individual"||b.owner.kind!=="individual"||a.owner.id!==String(sender)||b.owner.id!==String(recipient)||a.unit!==b.unit||l.unit!==a.unit||accounts.has(l.from)||accounts.has(l.to)||l.from===l.to)throw Error("Negotiation observation terms mismatch");
    accounts.add(l.from);accounts.add(l.to);const bundle=l.side==="give"?give:receive;bundle.set(a.unit,(bundle.get(a.unit)??0n)+l.amount);
   }
   if(!give.size||!receive.size)throw Error("Negotiation observation terms mismatch");
   const bundle=m=>[...m].sort(([a],[b])=>cmp(a,b)).map(([unit,quantity])=>({unit,quantity}));
   turn.bundles={give:bundle(give),receive:bundle(receive)};
   if(p.learning&&this.#actors.has(turn.actor)){
    if(p.learning.version===1)legacy++;
    else if(this.#verifyLearning(e,turn,p.learning,rows,outcomes))verified++;
    else otherPolicy++;
   }
   chains.set(key,turn);
   for(const person of [turn.actor,turn.other]){
    if(!this.#actors.has(person))continue;
    const counterpart=person===turn.actor?turn.other:turn.actor;
    this.#append(rows,String(person),{sourceEvent:turn.event,sourceAt:turn.at,region:turn.region,purpose:turn.proposal.purpose,encounter:turn.encounter,quoteEvent:turn.quoteEvent,replyTo:turn.replyTo,counterpart,direction:person===turn.actor?"sent":"received",action:turn.action,give:bundle(person===turn.buyer?give:receive),receive:bundle(person===turn.buyer?receive:give)});
   }
  }
  this.#negotiationRows=rows;this.#negotiationOutcomes=outcomes;this.#negotiationCursor=next;this.#negotiationTick=tick;this.#negotiationChains=chains;this.#learningVerified=verified;this.#learningLegacy=legacy;this.#learningOtherPolicy=otherPolicy;
 }
 #recentNegotiation(map,actor,at=this.#world.time){
  return structuredClone((map.get(String(actor))??[]).filter(x=>at>=x.sourceAt&&at-x.sourceAt<=this.#config.maxAgeTicks));
 }
 negotiationObservations(actor){
  if(!this.#actors.has(actor))throw Error("Unknown economic actor");
  this.#syncNegotiations();return this.#recentNegotiation(this.#negotiationRows,actor);
 }
 negotiatedOutcomes(actor){
  if(!this.#actors.has(actor))throw Error("Unknown economic actor");
  this.#syncNegotiations();return this.#recentNegotiation(this.#negotiationOutcomes,actor);
 }
 // Exact bundles, not a scalar exchange rate. Counterpart quotes and
 // explicit reactions have different meanings and different denominators.
 estimateNegotiation(actor,query){
  if(!this.#actors.has(actor))throw Error("Unknown economic actor");
  plain(query,["region","counterpart","give","receive"]);
  const {region,counterpart}=query;
  if(!token(region)||counterpart!==undefined&&(typeof counterpart!=="bigint"||counterpart<0n||counterpart===actor||counterpart>=this.#world.total))throw Error("Invalid negotiation estimate scope");
  const units=new Set(this.#ledger.configuration.settlement.units.map(x=>x.unit));
  const normalize=xs=>{
   if(!Array.isArray(xs)||!xs.length||xs.length>8)throw Error("Invalid negotiation estimate bundle");
   const out=xs.map(x=>{plain(x,["unit","quantity"]);if(!units.has(x.unit)||!pos(x.quantity))throw Error("Invalid negotiation estimate lot");return {...x}}).sort((a,b)=>cmp(a.unit,b.unit));
   if(new Set(out.map(x=>x.unit)).size!==out.length)throw Error("Duplicate negotiation estimate unit");return out;
  };
  const give=normalize(query.give),receive=normalize(query.receive);
  this.#syncNegotiations();
  return this.#estimateNegotiationAt(actor,{region,counterpart,give,receive},this.#world.time,this.#negotiationRows,this.#negotiationOutcomes);
 }
 negotiationLearningWindow(){
  const {samples,maxAgeTicks,priorSuccess,priorFailure}=this.#config;return {samples,maxAgeTicks,priorSuccess,priorFailure,...(this.#config.generalization?{generalization:structuredClone(this.#config.generalization)}:{})};
 }
 verifyNegotiationLearning(){
  this.#syncNegotiations();return {verified:this.#learningVerified,legacy:this.#learningLegacy,otherPolicy:this.#learningOtherPolicy};
 }
 // Verify the recorded alternatives at the pre-event observation boundary.
 // This checks the forecast and ordering, not completeness of the authored
 // opportunity menu or truth of the supplied intrinsic appraisals.
 #verifyLearning(e,turn,p,rows,outcomes){
  const fail=()=>{throw Error("Negotiation learning replay mismatch")};
  if(p.version!==2||p.policy!=="expected-immediate-exchange-gain"||!["propose","counter"].includes(turn.action)||!p.window||!int(p.window.samples,1,16)||!pos(p.window.maxAgeTicks)||!int(p.window.priorSuccess,1,1000)||!int(p.window.priorFailure,1,1000)||!Array.isArray(p.alternatives)||!int(p.candidateCount,1,128)||p.alternatives.length!==p.candidateCount||!Array.isArray(p.causes)||p.causes.some(id=>!e.causes.includes(id)))fail();
  // An independent consumer may intentionally use a different experience
  // window. It may read public observations, but cannot certify this policy.
  if(!samePublic(p.window,this.negotiationLearningWindow()))return false;
  const seen=new Set(),causes=new Set(),units=new Set(this.#ledger.configuration.settlement.units.map(u=>u.unit));
  const validBundle=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=8&&xs.every((x,i)=>x&&Object.keys(x).length===2&&units.has(x.unit)&&pos(x.quantity)&&(!i||cmp(xs[i-1].unit,x.unit)<0));
  const ranked=p.alternatives.map(c=>{
   if(!token(c.id)||seen.has(c.id)||!Number.isFinite(c.gain)||c.gain<=0||!int(c.legCount,2,8)||!validBundle(c.give)||!validBundle(c.receive))fail();
   seen.add(c.id);
   const estimate=this.#estimateNegotiationAt(turn.actor,{region:turn.region,counterpart:turn.other,give:c.give,receive:c.receive},turn.at,rows,outcomes);
   const a=estimate.assent.probabilityBps,b=estimate.settlement.probabilityBps;
   const forecast={assentBps:a,settlementBps:b,expectedScore:c.gain*(a/10000)*(b/10000)};
   if(!samePublic(c.forecast,forecast))fail();
   for(const id of [...estimate.assent.causes,...estimate.settlement.causes])causes.add(id);
   return c;
  }).sort((a,b)=>b.forecast.expectedScore-a.forecast.expectedScore||b.gain-a.gain||a.legCount-b.legCount||cmp(a.id,b.id));
  if(p.discovery!==undefined){
   if(!Array.isArray(p.discovery)||!p.discovery.length||p.discovery.length>16)fail();
   const known=new Map(this.#recentNegotiation(rows,turn.actor,turn.at).filter(q=>q.direction==="received"&&["propose","counter"].includes(q.action)&&q.counterpart===turn.other&&q.region===turn.region&&q.purpose===turn.proposal.purpose).map(q=>[q.sourceEvent,q]));
   const candidates=new Map(ranked.map(c=>[c.id,c])),used=new Set();
   for(const d of p.discovery){
    if(!d||Object.keys(d).length!==2||!token(d.id)||used.has(d.id)||!int(d.sourceEvent,1,e.id-1))fail();
    const c=candidates.get(d.id),q=known.get(d.sourceEvent);
    if(!c||!q||!samePublic(c.give,q.give)||!samePublic(c.receive,q.receive))fail();
    used.add(d.id);causes.add(d.sourceEvent);
   }
  }
  const selected=ranked[0],terms=turn.actor===turn.buyer?turn.bundles:{give:turn.bundles.receive,receive:turn.bundles.give};
  if(selected.id!==turn.proposal.id||selected.gain!==p.gain||selected.legCount!==turn.proposal.legs.length||!samePublic(selected.give,terms.give)||!samePublic(selected.receive,terms.receive)||!samePublic(selected.forecast,p.forecast)||!samePublic([...causes].sort(cmp),p.causes)||!samePublic(ranked,p.alternatives))fail();
  return true;
 }
 #estimateNegotiationAt(actor,{region,counterpart,give,receive},at,rows,history){
  const scope=x=>x.region===region&&(counterpart===undefined||x.counterpart===counterpart),exact=x=>samePublic(x.give,give)&&samePublic(x.receive,receive);
  const localMessages=this.#recentNegotiation(rows,actor,at).filter(x=>x.region===region),localOutcomes=this.#recentNegotiation(history,actor,at).filter(x=>x.region===region);
  const messages=localMessages.filter(scope),outcomes=localOutcomes.filter(scope).filter(exact);
  const quotes=messages.filter(x=>x.direction==="received"&&["propose","counter"].includes(x.action)&&samePublic(x.receive,receive)&&samePublic(x.give.map(y=>y.unit),give.map(y=>y.unit)));
  const sent=new Map(messages.filter(x=>x.direction==="sent"&&["propose","counter"].includes(x.action)).map(x=>[x.sourceEvent,x]));
  const replies=messages.filter(x=>x.direction==="received"&&(["accept","refuse"].includes(x.action)&&exact(x)||x.action==="counter"&&sent.has(x.replyTo)&&exact(sent.get(x.replyTo))));
  const accepted=replies.filter(x=>x.action==="accept"),refused=replies.filter(x=>x.action==="refuse"),countered=replies.filter(x=>x.action==="counter");
  const prior={success:this.#config.priorSuccess,failure:this.#config.priorFailure};
  const estimate=(yes,no)=>Number(10000n*BigInt(prior.success+yes)/BigInt(prior.success+prior.failure+yes+no));
  const count=action=>outcomes.filter(x=>x.outcome===action).length;
  const settled=count("settled"),infeasible=count("infeasible"),settlementRefused=count("refused"),issued=count("issued");
  // An alternative response is not an explicit refusal, but it is not
  // acceptance of the offered terms either. Silence is censored.
  const assentCauses=links(replies.flatMap(x=>[x.sourceEvent,x.replyTo]));
  const settlementCauses=links(outcomes.filter(x=>x.outcome!=="issued").flatMap(x=>[x.sourceEvent,x.acceptEvent,x.quoteEvent]));
  const base={actor,region,...(counterpart===undefined?{}:{counterpart}),give,receive,asOf:at,prior,
   quotes:{observations:quotes,causes:links(quotes.map(x=>x.sourceEvent))},
   assent:{accepted:accepted.length,refused:refused.length,countered:countered.length,probabilityBps:estimate(accepted.length,refused.length+countered.length),causes:assentCauses},
   settlement:{settled,infeasible,refused:settlementRefused,issued,probabilityBps:estimate(settled,infeasible+settlementRefused),causes:settlementCauses,observations:outcomes}};
  if(this.#config.generalization)this.#generalize(base,localMessages,localOutcomes);
  return structuredClone(base);
 }
 // Similarity is deliberately conservative: same direction and unit
 // composition, maximum relative quantity distance, no price conversion.
 // A different known counterpart is a separate discounted inference.
 #generalize(base,messages,outcomes){
  const g=this.#config.generalization;
  const distance=(a,b)=>{
   if(a.length!==b.length||a.some((x,i)=>x.unit!==b[i].unit))return null;
   let d=0n;
   for(let i=0;i<a.length;i++){
    const x=a[i].quantity,y=b[i].quantity,max=x>y?x:y,delta=x>y?x-y:y-x;
    // Round distance up, so distinct huge integer amounts never become exact.
    const r=(delta*10000n+max-1n)/max;if(r>d)d=r;
   }
   return Number(d);
  };
  const weight=x=>{
   const a=distance(base.give,x.give),b=distance(base.receive,x.receive);
   if(a===null||b===null)return null;
   const d=Math.max(a,b),other=base.counterpart!==undefined&&base.counterpart!==x.counterpart;
   if(d>g.quantityDistanceBps||other&&!g.otherCounterpartWeightBps)return null;
   // No monotonic willingness assumption; nearby success/failure is only
   // evidence of similar behavior, not proof about a better/worse offer.
   let w=d?Math.floor(g.nearbyWeightBps*(g.quantityDistanceBps+1-d)/(g.quantityDistanceBps+1)):10000;
   if(other)w=Math.floor(w*g.otherCounterpartWeightBps/10000);
   return w?{weightBps:w,distanceBps:d,otherCounterpart:other,classification:d||other?"inferred":"direct"}:null;
  };
  const sent=new Map(messages.filter(x=>x.direction==="sent"&&["propose","counter"].includes(x.action)).map(x=>[x.sourceEvent,x]));
  const responses=[];
  for(const x of messages){
   if(x.direction!=="received"||!["accept","refuse","counter"].includes(x.action))continue;
   const terms=x.action==="counter"?sent.get(x.replyTo):x;if(!terms)continue;
   const w=weight(terms);if(!w)continue;
   responses.push({sourceEvent:x.sourceEvent,quoteEvent:x.replyTo,counterpart:x.counterpart,sourceAt:x.sourceAt,action:x.action,give:terms.give,receive:terms.receive,...w,causes:links([x.sourceEvent,x.replyTo])});
  }
  const attempts=[];
  for(const x of outcomes){
   if(x.outcome==="issued")continue;
   const w=weight(x);if(!w)continue;
   attempts.push({sourceEvent:x.sourceEvent,quoteEvent:x.quoteEvent,counterpart:x.counterpart,sourceAt:x.sourceAt,outcome:x.outcome,give:x.give,receive:x.receive,...w,causes:links([x.sourceEvent,x.acceptEvent,x.quoteEvent])});
  }
  const apply=(target,observations,success)=>{
   let yes=0,no=0,directWeightBps=0,inferredWeightBps=0;
   for(const x of observations){
    if(success(x))yes+=x.weightBps;else no+=x.weightBps;
    if(x.classification==="direct")directWeightBps+=x.weightBps;else inferredWeightBps+=x.weightBps;
   }
   const a=BigInt(base.prior.success)*10000n+BigInt(yes),b=BigInt(base.prior.failure)*10000n+BigInt(no);
   target.exactProbabilityBps=target.probabilityBps;
   target.probabilityBps=Number(10000n*a/(a+b));
   target.support={directWeightBps,inferredWeightBps,successWeightBps:yes,failureWeightBps:no,priorWeightBps:(base.prior.success+base.prior.failure)*10000};
   target.inferences=observations.filter(x=>x.classification==="inferred");
   target.causes=links(observations.flatMap(x=>x.causes));
  };
  apply(base.assent,responses,x=>x.action==="accept");
  apply(base.settlement,attempts,x=>x.outcome==="settled");
  base.generalization=structuredClone(g);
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
