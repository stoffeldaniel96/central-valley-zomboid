// Reference bounded search. This module has no authority over balances,
// counterpart private information, or effects. Known public offer bindings
// and actor-attributed opportunities are inputs, not omniscient discovery.
import {estimatedExchangeUse} from "./economic-experience.mjs";
const token=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const plain=(x,keys)=>{if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error("Invalid exchange search contract");return x};
const pos=x=>typeof x==="bigint"&&x>0n;
const sorted=xs=>[...xs].sort((a,b)=>cmp(a.id,b.id));
function buildProspectiveContext({experience,base,directUses=[],exchangeUses=[],maxUses=6,expandedCashflow=false}){
 if(typeof expandedCashflow!=="boolean"||!Number.isSafeInteger(maxUses)||maxUses<1||maxUses>(expandedCashflow?8:6)||!Array.isArray(directUses)||!Array.isArray(exchangeUses)||directUses.length+exchangeUses.length>maxUses)throw Error("Prospective search budget exceeded");
 plain(base,["actor","subject","at","horizon","holdings","measurements","evidence","riskContext","importanceContext"]);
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
// Actor-attributed schedule of recurring service requirements. Dates are
// absolute ticks; a deadline at the current tick must be explicitly pending.
// These are prospective metric debits, not authoritative resource events.
function buildRecurringTimeline({at,horizon,requirements=[],reserves=[]}){
 if(typeof at!=="bigint"||at<0n||!pos(horizon)||!Array.isArray(requirements)||requirements.length>16||!Array.isArray(reserves)||reserves.length>16)throw Error("Invalid recurring timeline");
 const points=new Map([[horizon,{delay:horizon,weight:1,changes:{}}]]),evidence=new Set(),ids=new Set();
 for(const r of sorted(requirements)){
  plain(r,["id","metric","unit","nextAt","every","delta","evidence"]);
  if(![r.id,r.metric,r.unit].every(token)||ids.has(r.id)||["__proto__","constructor","prototype"].includes(r.metric)||typeof r.nextAt!=="bigint"||r.nextAt<at||!pos(r.every)||typeof r.delta!=="number"||!Number.isFinite(r.delta)||r.delta===0||!Array.isArray(r.evidence??[])||(r.evidence??[]).length>64||(r.evidence??[]).some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid recurring requirement");
  ids.add(r.id);
  for(let due=r.nextAt;due<=at+horizon;due+=r.every){
   const delay=due-at,p=points.get(delay)??{delay,weight:1,changes:{}},old=p.changes[r.metric];
   if(old&&old.unit!==r.unit)throw Error("Conflicting recurring requirement units");
   const delta=(old?.delta??0)+r.delta;if(!Number.isFinite(delta))throw Error("Invalid recurring requirement delta");
   p.changes[r.metric]={unit:r.unit,delta};points.set(delay,p);
   if(points.size>8)throw Error("Recurring timeline checkpoint budget exceeded");
   for(const id of r.evidence??[])evidence.add(id);
  }
 }
 if(evidence.size>64)throw Error("Recurring timeline evidence budget exceeded");
 return {timeline:{checkpoints:[...points.values()].sort((a,b)=>cmp(a.delay,b.delay)),reserves:structuredClone(reserves)},evidence:[...evidence].sort(cmp)};
}
// Each future opportunity occurrence is a distinct bounded use. Arrival
// probability is conditional on the actor's authored/observed schedule;
// the existing exchange estimate is conditional on attempting the exchange.
// Costs are conservatively reserved even in a failed outcome, as in v1.
function buildTemporalProspectiveContext({experience,base,requirements=[],reserves=[],directUses=[],opportunities=[],maxUses=6,cashflow=false,inflows=[]}){
 if(typeof cashflow!=="boolean"||!Array.isArray(inflows)||inflows.length>8||!cashflow&&inflows.length||!Number.isSafeInteger(maxUses)||maxUses<1||maxUses>(cashflow?8:6)||!Array.isArray(directUses)||!Array.isArray(opportunities)||opportunities.length>6)throw Error("Temporal prospective search budget exceeded");
 const {timeline,evidence}=buildRecurringTimeline({at:base.at,horizon:base.horizon,requirements,reserves});
 const uses=structuredClone(directUses),estimates=[],ids=new Set();
 for(const o of sorted(opportunities)){
  plain(o,["id","topic","amount","firstDelay","every","count","arrivalBps","effects","evidence",...(cashflow?["receive"]:[])]);
  if(!token(o.id)||ids.has(o.id)||!token(o.topic)||!pos(o.amount)||typeof o.firstDelay!=="bigint"||o.firstDelay<0n||!pos(o.every)||!Number.isSafeInteger(o.count)||o.count<1||o.count>6||!Number.isSafeInteger(o.arrivalBps)||o.arrivalBps<0||o.arrivalBps>10000||!Array.isArray(o.evidence??[])||(o.evidence??[]).length>64||(o.evidence??[]).some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid temporal opportunity schedule");
  ids.add(o.id);
  for(let i=0;i<o.count;i++){
   const delay=o.firstDelay+BigInt(i)*o.every;if(delay>base.horizon)break;
   if(uses.length>=maxUses)throw Error("Temporal prospective search budget exceeded");
   if(!experience)throw Error("Missing economic experience");
   const row=estimatedExchangeUse(experience,{actor:base.actor,topic:o.topic,amount:o.amount,id:o.id+"."+i,delay,effects:o.effects});
   if(row.estimate.asOf!==base.at)throw Error("Stale estimated exchange use");
   const conditionalBps=row.estimate.probabilityBps,p=Math.floor(o.arrivalBps*conditionalBps/10000);
   const anchors=[...new Set([...row.use.evidence,...(o.evidence??[])])].sort(cmp);
   if(anchors.length>64)throw Error("Temporal opportunity evidence budget exceeded");
   uses.push({...row.use,outcomes:[...(p?[{probabilityBps:p,effects:structuredClone(o.effects),...(cashflow?{receive:structuredClone(o.receive??[])}:{})}]:[]),...(p<10000?[{probabilityBps:10000-p,effects:{},...(cashflow?{costs:[],receive:[]}:{})}]:[])],evidence:anchors,forecast:{version:1,arrivalBps:o.arrivalBps,conditionalBps,topic:o.topic}});
   estimates.push({id:row.use.id,delay,arrivalBps:o.arrivalBps,conditionalBps,probabilityBps:p,estimate:row.estimate,evidence:anchors});
  }
 }
 const inflowEvidence=[];
 for(const i of inflows){
  if(!Array.isArray(i?.evidence??[])||(i.evidence??[]).length>64||(i.evidence??[]).some(n=>!Number.isSafeInteger(n)||n<1))throw Error("Invalid prospective inflow evidence");
  inflowEvidence.push(...(i.evidence??[]));
 }
 const anchors=[...new Set([...(base.evidence??[]),...evidence,...inflowEvidence])].sort(cmp);
 if(anchors.length>64)throw Error("Temporal timeline evidence budget exceeded");
 const result=buildProspectiveContext({base:{...base,evidence:anchors},directUses:uses,maxUses,expandedCashflow:cashflow});
 return {context:{...result.context,timeline:{...timeline,...(cashflow?{inflows:structuredClone(inflows)}:{})}},estimates};
}
// Receivable forecasts are scoped to explicit actor-known claim revisions.
// No enumeration of other people's obligations or debtor balance inspection.
// An outstanding title is evidence of a claim, not evidence of future cash.
function projectKnownObligationReceipts({world,ledger,actor,at,horizon,claims}){
 if(!ledger?.boundTo?.(world)||typeof ledger.obligation!=="function"||typeof actor!=="bigint"||actor<0n||world.time!==at||typeof at!=="bigint"||at<0n||!pos(horizon)||!Array.isArray(claims)||claims.length>8)throw Error("Invalid prospective receivable scope");
 const ids=new Set(),references=new Set(),inflows=[],forecasts=[];
 for(const c of sorted(claims)){
  plain(c,["id","claim","knownEvent","expectedAt","amount","probabilityBps","evidence"]);
  if(!token(c.id)||ids.has(c.id)||!(token(c.claim)||Number.isSafeInteger(c.claim)&&c.claim>0)||references.has(c.claim)||!Number.isSafeInteger(c.knownEvent)||c.knownEvent<1||typeof c.expectedAt!=="bigint"||c.expectedAt<at||!pos(c.amount)||!Number.isSafeInteger(c.probabilityBps)||c.probabilityBps<0||c.probabilityBps>10000||!Array.isArray(c.evidence??[])||(c.evidence??[]).some(n=>!Number.isSafeInteger(n)||n<1||n>world.eventCount))throw Error("Invalid prospective receivable forecast");
  ids.add(c.id);references.add(c.claim);
  const o=ledger.obligation(c.claim);
  if(o.id!==c.claim||o.creditor!==actor||o.status!=="outstanding"||o.lastEvent!==c.knownEvent||o.lastEvent>world.eventCount||!pos(o.remaining)||c.amount>o.remaining||!token(o.unit))throw Error("Unknown, stale or unavailable receivable");
  // Respect contractual eligibility without predicting timely settlement.
  const earliest=o.effectiveDueAt??o.origin?.dueAt??o.earliestAt??o.issuedAt;
  if(typeof earliest!=="bigint"||c.expectedAt<earliest||o.expiresAt!=null&&c.expectedAt>o.expiresAt)throw Error("Prospective receipt outside claim timing");
  if(c.expectedAt>at+horizon)continue;
  const evidence=[...new Set([o.lastEvent,...(c.evidence??[])])].sort(cmp);
  if(evidence.length>64)throw Error("Prospective receivable evidence budget exceeded");
  const delay=c.expectedAt-at,p=c.probabilityBps;
  inflows.push({id:c.id,delay,outcomes:[...(p?[{probabilityBps:p,receive:[{unit:o.unit,quantity:c.amount}]}]:[]),...(p<10000?[{probabilityBps:10000-p,receive:[]}]:[])],evidence});
  forecasts.push({id:c.id,claim:o.id,actor,unit:o.unit,amount:c.amount,remaining:o.remaining,knownEvent:o.lastEvent,earliestAt:earliest,expectedAt:c.expectedAt,probabilityBps:p,evidence});
 }
 return {inflows,forecasts};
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
 if(context.timeline?.externalActivities?.some(s=>s.offer?.counterpart!==undefined))offer.counterpart=actor===proposal.buyer?proposal.seller:proposal.buyer;
 return model.evaluate({...structuredClone(context),offer});
}
// Each route is a declared known binding, with a bounded quantity lattice.
// No account lookup or seller valuation takes place during buyer search.
function constructExchangeOffers({model,context,buyer,seller,purpose,routes,maxCandidates=64,quotes=[],region}){
 if(typeof buyer!=="bigint"||buyer<0n||typeof seller!=="bigint"||seller<0n||buyer===seller||context.actor!==buyer||!token(purpose)||!Array.isArray(routes)||routes.length<2||routes.length>8||!Number.isSafeInteger(maxCandidates)||maxCandidates<1||maxCandidates>128)throw Error("Invalid exchange search");
 if(!Array.isArray(quotes)||quotes.length>16||quotes.length&&!token(region))throw Error("Invalid discovered quote budget or region");
 const ids=new Set(),rows=sorted(routes).map(r=>{
  plain(r,["id","side","unit","from","to","min","max","step","method","terminal","credential","optional","discovery"]);
  if(![r.id,r.unit,r.from,r.to].every(token)||ids.has(r.id)||r.from===r.to||!["give","receive"].includes(r.side)||!pos(r.min)||!pos(r.max)||!pos(r.step)||r.max<r.min||[r.method,r.terminal,r.credential].some(x=>x!==undefined&&!token(x))||r.optional!==undefined&&typeof r.optional!=="boolean")throw Error("Invalid exchange route");
  let discovery=null;
  if(r.discovery!==undefined){
   const d=plain(r.discovery,["min","max","step"]);
   if(!pos(d.min)||!pos(d.max)||!pos(d.step)||d.min>r.min||d.max<r.max||(r.min-d.min)%d.step!==0n||r.step%d.step!==0n)throw Error("Invalid exchange discovery envelope");
   discovery={...d};
  }
  ids.add(r.id);const count=(r.max-r.min)/r.step+1n;
  if(count>BigInt(maxCandidates))throw Error("Exchange candidate budget exceeded");
  const amounts=r.optional?[0n]:[];for(let n=r.min;n<=r.max;n+=r.step)amounts.push(n);
  const {min,max,step,optional,discovery:ignored,...route}=r;return {route,amounts,optional:optional===true,discovery};
 });
 if(!rows.some(r=>r.route.side==="give")||!rows.some(r=>r.route.side==="receive"))throw Error("Exchange search requires both directions");
 const baseWork=rows.reduce((n,r)=>n*BigInt(r.amounts.length),1n);
 if(baseWork>BigInt(maxCandidates))throw Error("Exchange candidate budget exceeded");
 let choices=[[]];
 for(const r of rows)choices=choices.flatMap(c=>r.amounts.map(amount=>amount===0n?c:[...c,{...r.route,amount}]));
 const candidates=[],keys=new Set();
 const key=legs=>JSON.stringify(legs.map(l=>[l.id,String(l.amount)]));
 function add(legs,sourceEvent=null){
  if(!legs.some(l=>l.side==="give")||!legs.some(l=>l.side==="receive"))return false;
  if(new Set(legs.flatMap(l=>[l.from,l.to])).size!==legs.length*2||keys.has(key(legs)))return false; // exact settlement disallows account reuse
  const proposal={id:"offer."+String(candidates.length+1).padStart(3,"0"),buyer,seller,purpose,legs};
  const appraisal=evaluateProposal(model,context,proposal,buyer);
  candidates.push({proposal,appraisal,...(sourceEvent===null?{}:{sourceEvent})});keys.add(key(legs));return true;
 }
 for(const legs of choices)add(legs);
 // A received bundle is a complete additional alternative, not permission
 // to extend the Cartesian lattice or to invent routes, rails or holdings.
 // The authored base search retains its entire work budget and ordering.
 let remaining=maxCandidates-Number(baseWork);
 const usedSources=new Set();
 for(const q of [...quotes].sort((a,b)=>cmp(b.sourceEvent,a.sourceEvent))){
  if(!remaining)break;
  if(!q||!Number.isSafeInteger(q.sourceEvent)||q.sourceEvent<1||usedSources.has(q.sourceEvent)||q.direction!=="received"||!["propose","counter"].includes(q.action)||q.counterpart!==seller||q.region!==region||q.purpose!==purpose||typeof q.sourceAt!=="bigint"||q.sourceAt>context.at)continue;
  usedSources.add(q.sourceEvent);
  const picked=new Map();let valid=true;
  for(const side of ["give","receive"]){
   const bundle=q[side];
   if(!Array.isArray(bundle)||!bundle.length||bundle.length>8||new Set(bundle.map(x=>x?.unit)).size!==bundle.length){valid=false;break}
   for(const lot of bundle){
    if(!token(lot?.unit)||!pos(lot?.quantity)){valid=false;break}
    const n=lot.quantity,matches=rows.filter(r=>{
     if(r.route.side!==side||r.route.unit!==lot.unit)return false;
     const d=r.discovery;
     return r.amounts.includes(n)||d&&n>=d.min&&n<=d.max&&(n-d.min)%d.step===0n;
    });
    if(matches.length!==1||picked.has(matches[0].route.id)){valid=false;break}
    picked.set(matches[0].route.id,n);
   }
   if(!valid)break;
  }
  if(!valid||rows.some(r=>!r.optional&&!picked.has(r.route.id)))continue;
  const legs=rows.filter(r=>picked.has(r.route.id)).map(r=>({...r.route,amount:picked.get(r.route.id)}));
  if(add(legs,q.sourceEvent))remaining--;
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

function knownExchangeQuotes(experience,{actor,counterpart,region,purpose,at}){
 if(typeof experience?.negotiationObservations!=="function"||typeof actor!=="bigint"||typeof counterpart!=="bigint"||actor===counterpart||!token(region)||!token(purpose)||typeof at!=="bigint")throw Error("Invalid known exchange quote scope");
 return experience.negotiationObservations(actor).filter(q=>q.direction==="received"&&["propose","counter"].includes(q.action)&&q.counterpart===counterpart&&q.region===region&&q.purpose===purpose&&q.sourceAt<=at);
}

export {projectKnownObligationReceipts,buildRecurringTimeline,buildTemporalProspectiveContext,knownExchangeQuotes,rankNegotiatedOffers,buildProspectiveContext,constructExchangeOffers,evaluateProposal,composeValuedExchange};
