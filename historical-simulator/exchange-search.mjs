// Reference bounded search. This module has no authority over balances,
// counterpart private information, or effects. Known public offer bindings
// and actor-attributed opportunities are inputs, not omniscient discovery.
import {estimatedExchangeUse} from "./economic-experience.mjs";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid exchange search contract");return x};
const pos=x=>typeof x==="bigint"&&x>0n;
const sorted=xs=>[...xs].sort((a,b)=>cmp(a.id,b.id));
function buildProspectiveContext({experience,base,directUses=[],exchangeUses=[],maxUses=6}){
 if(!Number.isSafeInteger(maxUses)||maxUses<1||maxUses>6||!Array.isArray(directUses)||!Array.isArray(exchangeUses)||directUses.length+exchangeUses.length>maxUses)throw Error("Prospective search budget exceeded");
 plain(base,["actor","subject","at","horizon","holdings","measurements","evidence"]);
 const estimates=exchangeUses.map(x=>{
  plain(x,["id","topic","amount","delay","effects"]);
  if(!experience)throw Error("Missing economic experience");
  const row=estimatedExchangeUse(experience,{...x,actor:base.actor});if(row.estimate.asOf!==base.at)throw Error("Stale estimated exchange use");return row;
 });
 const uses=sorted([...structuredClone(directUses),...estimates.map(x=>x.use)]);
 if(uses.some(x=>!token(x.id))||new Set(uses.map(x=>x.id)).size!==uses.length)throw Error("Duplicate prospective search use");
 const plans=[];
 // Exhaustive within this small supplied opportunity menu; not a search
 // of the world. Joint outcome caps mirror the reference valuation operator.
 for(let mask=1;mask<2**uses.length;mask++){
  const selected=uses.filter((_,i)=>mask&(1<<i)),count=selected.reduce((n,u)=>n*(u.outcomes?.length??0),1);
  if(count>256)throw Error("Prospective joint outcome search budget exceeded");
  plans.push({id:"plan."+String(mask).padStart(2,"0"),uses:selected.map(u=>u.id)});
 }
 return {context:{...structuredClone(base),uses,plans},estimates};
}
function exchangeTerms(legs){
 const give=new Map(),receive=new Map();
 for(const {side,unit,amount} of legs){const target=side==="give"?give:receive;target.set(unit,(target.get(unit)??0n)+amount)}
 const rows=m=>[...m].sort(([a],[b])=>cmp(a,b)).map(([unit,quantity])=>({unit,quantity}));
 return {give:rows(give),receive:rows(receive)};
}
function evaluateProposal(model,context,proposal,actor){
 if(context.actor!==actor||![proposal.buyer,proposal.seller].includes(actor)||proposal.buyer===proposal.seller)throw Error("Invalid prospective exchange actor");
 const terms=exchangeTerms(proposal.legs),offer=actor===proposal.buyer?terms:{give:terms.receive,receive:terms.give};
 return model.evaluate({...structuredClone(context),offer});
}
// Each route is a declared known binding, with a bounded quantity lattice.
// No account lookup or seller valuation takes place during buyer search.
function constructExchangeOffers({model,context,buyer,seller,purpose,routes,maxCandidates=64}){
 if(typeof buyer!=="bigint"||buyer<0n||typeof seller!=="bigint"||seller<0n||buyer===seller||context.actor!==buyer||!token(purpose)||!Array.isArray(routes)||routes.length<2||routes.length>8||!Number.isSafeInteger(maxCandidates)||maxCandidates<1||maxCandidates>128)throw Error("Invalid exchange search");
 const ids=new Set(),rows=sorted(routes).map(r=>{
  plain(r,["id","side","unit","from","to","min","max","step","method","terminal","credential","optional"]);
  if(![r.id,r.unit,r.from,r.to].every(token)||ids.has(r.id)||r.from===r.to||!["give","receive"].includes(r.side)||!pos(r.min)||!pos(r.max)||!pos(r.step)||r.max<r.min||[r.method,r.terminal,r.credential].some(x=>x!==undefined&&!token(x))||r.optional!==undefined&&typeof r.optional!=="boolean")throw Error("Invalid exchange route");
  ids.add(r.id);const count=(r.max-r.min)/r.step+1n;
  if(count>BigInt(maxCandidates))throw Error("Exchange candidate budget exceeded");
  const amounts=r.optional?[0n]:[];for(let n=r.min;n<=r.max;n+=r.step)amounts.push(n);
  const {min,max,step,optional,...route}=r;return {route,amounts};
 });
 if(!rows.some(r=>r.route.side==="give")||!rows.some(r=>r.route.side==="receive"))throw Error("Exchange search requires both directions");
 if(rows.reduce((n,r)=>n*BigInt(r.amounts.length),1n)>BigInt(maxCandidates))throw Error("Exchange candidate budget exceeded");
 let choices=[[]];
 for(const r of rows)choices=choices.flatMap(c=>r.amounts.map(amount=>amount===0n?c:[...c,{...r.route,amount}]));
 const candidates=[];
 for(const legs of choices){
  if(!legs.some(l=>l.side==="give")||!legs.some(l=>l.side==="receive"))continue;
  if(new Set(legs.flatMap(l=>[l.from,l.to])).size!==legs.length*2)continue; // exact settlement disallows account reuse
  const proposal={id:"offer."+String(candidates.length+1).padStart(3,"0"),buyer,seller,purpose,legs};
  const appraisal=evaluateProposal(model,context,proposal,buyer);
  candidates.push({proposal,appraisal});
 }
 const ranked=candidates.filter(c=>c.appraisal.eligible).sort((a,b)=>b.appraisal.score-a.appraisal.score||cmp(a.proposal.id,b.proposal.id));
 return {candidates,selected:ranked[0]?.proposal.id??null};
}
// Explicit assent is not inferred from positive score. The authoritative
// ledger recomputes both appraisals against pinned policies and exact legs.
function composeValuedExchange({proposal,buyerModel,buyerContext,sellerModel,sellerContext,buyerAssent,sellerAssent}){
 if(typeof buyerAssent!=="boolean"||typeof sellerAssent!=="boolean")throw Error("Explicit bilateral assent required");
 const a=evaluateProposal(buyerModel,buyerContext,proposal,proposal.buyer),b=evaluateProposal(sellerModel,sellerContext,proposal,proposal.seller);
 const legs=proposal.legs.map(({id,side,unit,...leg})=>leg);
 return {request:{buyer:proposal.buyer,seller:proposal.seller,purpose:proposal.purpose,legs,assessments:legs.map(()=>null),valuationAssessments:[{actor:proposal.buyer,snapshot:a.snapshot,assent:buyerAssent},{actor:proposal.seller,snapshot:b.snapshot,assent:sellerAssent}]},buyer:a,seller:b};
}
// Reference learned ranking: only eligible, independently appraised
// alternatives enter. Response and immediate settlement are distinct
// empirical stages, with explicit priors for unseen terms.
function rankNegotiatedOffers({experience,actor,counterpart,region,at,candidates}){
 if(typeof experience?.estimateNegotiation!=="function"||!Array.isArray(candidates)||candidates.length>128||typeof actor!=="bigint"||typeof counterpart!=="bigint"||actor===counterpart||!token(region)||typeof at!=="bigint")throw Error("Invalid learned offer ranking");
 const causes=new Set(),ranked=candidates.map(c=>{
  if(!c.appraisal?.eligible||!Number.isFinite(c.appraisal.score)||c.appraisal.score<=0||![c.proposal.buyer,c.proposal.seller].includes(actor)||![c.proposal.buyer,c.proposal.seller].includes(counterpart))throw Error("Invalid learned offer candidate");
  const terms=exchangeTerms(c.proposal.legs),{give,receive}=actor===c.proposal.buyer?terms:{give:terms.receive,receive:terms.give};
  const e=experience.estimateNegotiation(actor,{counterpart,region,give,receive});
  if(e.actor!==actor||e.counterpart!==counterpart||e.region!==region||e.asOf!==at)throw Error("Stale or foreign negotiation estimate");
  const a=e.assent.probabilityBps,b=e.settlement.probabilityBps;
  if([a,b].some(x=>!Number.isSafeInteger(x)||x<0||x>10000))throw Error("Invalid negotiation probability");
  for(const id of [...e.assent.causes,...e.settlement.causes]){
   if(!Number.isSafeInteger(id)||id<1)throw Error("Invalid learned offer evidence");causes.add(id);
  }
  return {...c,forecast:{assentBps:a,settlementBps:b,expectedScore:c.appraisal.score*(a/10000)*(b/10000)}};
 }).sort((a,b)=>b.forecast.expectedScore-a.forecast.expectedScore||b.appraisal.score-a.appraisal.score||a.proposal.legs.length-b.proposal.legs.length||cmp(a.proposal.id,b.proposal.id));
 const alternatives=ranked.map(c=>{
  const terms=exchangeTerms(c.proposal.legs),{give,receive}=actor===c.proposal.buyer?terms:{give:terms.receive,receive:terms.give};
  return {id:c.proposal.id,gain:c.appraisal.score,legCount:c.proposal.legs.length,give,receive,forecast:c.forecast};
 });
 return {ranked,alternatives,causes:[...causes].sort(cmp)};
}

export {rankNegotiatedOffers,buildProspectiveContext,constructExchangeOffers,evaluateProposal,composeValuedExchange};
