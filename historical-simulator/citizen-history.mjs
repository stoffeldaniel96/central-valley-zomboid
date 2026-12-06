// Citizen-facing historical projection. No new events, inferred presence,
// population enumeration, or division of aggregate quantities.
import {explainDecision} from "./decision-explanation.mjs";
import {semanticContact,explainSemanticReception} from "./relationship-reference.mjs";
import {projectSubjectiveFact,elaborateSubjectiveThought} from "./subjective-history.mjs";
import {projectPsychologicalAppraisal} from "./psychological-evidence.mjs";
import {projectOccurrence} from "./history-model.mjs";
import {CitizenOccurrenceIndex} from "./citizen-index.mjs";
import {normalizeContextPolicy,elaborateCitizenContext} from "./citizen-context.mjs";
const nat=x=>typeof x==="bigint"&&x>=0n;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const inside=(rs,id)=>rs.some(r=>r.start<=id&&id<r.end);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
class CitizenHistory{
 #world;#ledger;#households;#branch;#accounts;#index;#context;
 constructor({world,ledger,households,branch="root",contextPolicy=null}){
  if(!world||typeof world.events!=="function"||typeof branch!=="string"||!branch.trim())throw Error("Invalid citizen history source");
  this.#world=world;this.#ledger=ledger;this.#households=households;this.#branch=branch;
  // Explicitly authored accounts only. Pooled balances require a separate
  // indexed projection, not fabricated individual allocations.
  const accounts=(ledger?.configuration.accounts??[]).filter(a=>a.owner.kind==="individual");
  this.#accounts=new Map();for(const a of accounts){const list=this.#accounts.get(a.owner.id)??[];list.push(a);this.#accounts.set(a.owner.id,list)}
  this.#index=new CitizenOccurrenceIndex({world,accounts});this.#context=contextPolicy===null?null:normalizeContextPolicy(contextPolicy);
 }
 #actor(actor){if(!nat(actor))throw Error("Invalid citizen ordinal");this.#world.locate(actor)}
 #owned(actor){return this.#accounts.get(String(actor))??[]}
 #event(id){return this.#world.events(id-1,1)[0]}
 #project(event,actor,accounts){
  const o=projectOccurrence(event),e=o.evidence??{},id=o.mechanism.id,roles=o.roles.filter(r=>inside(r.ranges,actor)).map(r=>({key:r.key,region:r.region,ranges:r.ranges.filter(q=>q.start<=actor&&actor<q.end).map(q=>({...q,start:actor,end:actor+1n}))}));
  const facts=[],relations=[];
  const relate=(kind,other,reference)=>{if(nat(other)&&other!==actor)relations.push({kind,other,reference})};
  const obligation=(ob,source)=>{
   if(ob?.debtor!==actor&&ob?.creditor!==actor)return;
   facts.push({kind:"claim-issued",classification:"derived-from-committed-evidence",id:ob.id,side:ob.debtor===actor?"payable":"receivable",amount:ob.amount,unit:ob.unit,debtor:ob.debtor,creditor:ob.creditor,origin:structuredClone(ob.origin),source});
   relate("financial-counterparty",ob.debtor===actor?ob.creditor:ob.debtor,ob.id);
  };
  // These typed facts are relevant to the person, but do not imply
  // they participated at the event's physical location.
  if(id==="economy.service-agreement.v1"&&e.contract){
   const c=e.contract;
   if(c.worker===actor||c.debtor===actor||c.representative===actor){facts.push({kind:"service-agreement",classification:"committed",contract:c.id,worker:c.worker,debtor:c.debtor,policy:c.policy,rate:c.rate,unit:c.unit,openedAt:c.openedAt,until:c.until,region:c.region});relate("contract-counterparty",c.worker===actor?c.debtor:c.worker,c.id)}
  }
  if(id==="economy.recurring-agreement.v1"&&e.agreement){
   const a=e.agreement;if(a.debtor===actor||a.creditor===actor){facts.push({kind:"recurring-agreement",classification:"committed",agreement:a.id,debtor:a.debtor,creditor:a.creditor,amount:a.amount,unit:a.unit,firstDue:a.firstDue,every:a.every,installments:a.installments,purpose:a.purpose});relate("contract-counterparty",a.debtor===actor?a.creditor:a.debtor,a.id)}
  }
  if(["economy.recurring-due.v1","economy.service-earned.v1","economy.credit-procurement.v1","economy.settlement.v1"].includes(id))obligation(e.obligation,"explicit-issuance");
  // Automatic service accrual is derived by the authoritative ledger
  // from the original qualifying event. Only immutable issuance fields
  // are used, never its present outstanding balance/status.
  if(this.#ledger&&o.kind==="resource-flow"&&Number.isSafeInteger(e.contract)&&e.contract>0&&e.contract<event.id){
   const c=this.#event(e.contract)?.evidence?.contract;
   if(c?.accrual==="automatic"&&(c.worker===actor||c.debtor===actor)){
    let ob;try{ob=this.#ledger.obligation("service:"+c.id+":"+event.id)}catch(err){if(err.message!=="Unknown payment obligation")throw err}
    if(ob){if(ob.origin?.event!==event.id||ob.origin.contract!==c.id||ob.issuedAt!==o.at)throw Error("Automatic accrual source mismatch");obligation(ob,"automatic-service-accrual")}
   }
  }
  for(const p of o.effects.filter(p=>p.kind==="account-posting"&&accounts.has(p.account))){
   facts.push({kind:"account-posting",classification:"committed",account:p.account,unit:p.unit,before:p.before,delta:p.delta,after:p.after});
  }
  if(id==="economy.repayment.v1"&&e.change?.applied>0n&&(e.request?.offer?.buyer===actor||e.request?.offer?.seller===actor)){
   const a=e.request.offer;facts.push({kind:"claim-payment",classification:"committed",id:e.change.id,side:a.buyer===actor?"payable":"receivable",amount:e.change.applied,unit:e.change.unit,remaining:e.change.after});relate("financial-counterparty",a.buyer===actor?a.seller:a.buyer,e.change.id);
  }
  if(id==="economy.obligation-extension.v1"&&(e.request?.debtor===actor||e.request?.creditor===actor))facts.push({kind:"claim-amendment",classification:"committed",id:e.request.id,terms:structuredClone(e.change)});
  if(["economy.merchant-checkout.v1","economy.procurement.v1","economy.credit-procurement.v1"].includes(id)){
   const r=e.request??{},buyer=r.offer?.buyer??r.buyer,seller=r.offer?.seller??r.seller;
   if(buyer===actor||seller===actor){facts.push({kind:"trade",classification:"committed",side:buyer===actor?"buyer":"seller",buyer,seller,quantity:r.quantity,merchant:r.merchant??null,procurement:r.procurement??null,outcome:e.outcome,unit:e.stock?.unit??null});relate("trade-counterparty",buyer===actor?seller:buyer,event.id)}
  }
  if(["household.consumption.v1","household.provisioning-shortfall.v1"].includes(id)&&e.firstEvent===event.id){
   const row=e.plan?.rows?.find(r=>r.ordinal===actor);
   if(row)facts.push({kind:"household-allocation",classification:"committed-plan-row",household:structuredClone(e.binding.household),period:e.period,present:row.present,unit:e.stock.unit,required:row.present?row.required:null,allocated:row.allocated,shortfall:row.present&&row.required!==null?row.required-row.allocated:null});
  }
  // Decisions are recorded at execution/evaluation, not reconstructed from
  // actions. Alternative projections remain hypothetical; no inferred beliefs.
  const contact=semanticContact(this.#world,event);
  if(contact&&roles.length){
   if(contact.sender===actor)facts.push({kind:"semantic-expression",classification:"committed-modeled-expression",recipient:contact.recipient,intention:contact.intention});
   if(contact.recipient===actor&&contact.received!==null)facts.push({kind:"semantic-reception",classification:"committed-modeled-interpretation",sender:contact.sender,meaning:contact.received.meaning,appraisal:structuredClone(contact.received.appraisal)});
  }
  const subjective=projectSubjectiveFact(this.#world,event,actor);if(subjective)facts.push(subjective);
  const appraisal=projectPsychologicalAppraisal(this.#world,event,actor);if(appraisal)facts.push(appraisal);
  const d=e.decision;
  if(d?.version===1&&d.actor===actor&&roles.length){
   if(d.at!==o.at||d.complete!==true||typeof d.policy!=="string"||!Array.isArray(d.candidates)||d.candidates.length>64||d.selected!==null&&!d.candidates.some(c=>c.id===d.selected&&c.eligible===true)||d.observation?.actor!==actor||d.observation.at!==o.at||d.observation.anchor?.event!==null&&!o.causes.includes(d.observation.anchor?.event))throw Error("Invalid committed decision evidence");
   facts.push({kind:"decision",classification:"committed-evaluation",policy:d.policy,selected:d.selected,outcome:d.selected===null?"no-eligible-selection":"executed",...(d.replay?{replayAvailable:true}:{}),observation:structuredClone(d.observation),alternatives:{classification:"hypothetical-at-decision-boundary",candidates:structuredClone(d.candidates)}});
  }
  if(roles.length){
   for(const p of o.effects){
    if(!p.role||!roles.some(r=>r.key===p.role))continue;
    if(p.kind==="transfer")facts.push({kind:"movement",classification:"committed",from:p.from,to:p.to});
    if(p.kind==="state")facts.push({kind:"state-change",classification:"committed",from:p.from,to:p.to});
    if(p.kind==="membership")facts.push({kind:"membership-change",classification:"committed",family:p.family,from:p.from,to:p.to});
   }
   if(o.kind==="resource-flow"&&roles.some(r=>r.key==="workers"))facts.push({kind:"work-participation",classification:"committed",mechanism:id,contract:e.contract??null});
  }
  if(!roles.length&&!facts.length)return null;
  // Participant focus never includes other roles' quantities or the full
  // household allocation plan. Unscoped resources remain in the source event.
  return {eventId:o.eventId,at:o.at,mechanism:o.mechanism,kind:o.kind,classification:roles.length?"direct-participation":"recorded-relevance",roles,assessment:o.assessment===true,facts,relations,causes:o.causes};
 }
 // Cursor is the last inspected event ID, not last matching ID. Pin through
 // on the first page to make later pagination independent of new history.
 page({actor,after=0,through=this.#world.eventCount,limit=100,scan=2048}={}){
  this.#actor(actor);
  if(!integer(after)||!integer(through)||after>through||through>this.#world.eventCount||!integer(limit)||limit<1||limit>1000||!integer(scan)||scan<1||scan>10000)throw Error("Invalid citizen history cursor");
  const accounts=new Set(this.#owned(actor).map(a=>a.id)),rows=[];let next=after,examined=0;
  while(next<through&&examined<scan&&rows.length<limit){
   const batch=this.#world.events(next,Math.min(256,through-next,scan-examined));
   if(!batch.length)throw Error("Missing historical event page");
   for(const event of batch){
    if(event.id!==next+1)throw Error("Noncontiguous citizen history");
    const row=this.#project(event,actor,accounts);next=event.id;examined++;
    if(row)rows.push(row);if(rows.length===limit)break;
   }
  }
  return {world:this.#world.id,branch:this.#branch,actor,through,after,next,examined,complete:next===through,rows};
 }
 // Explicit expensive query; ordinary history paging never reruns choices.
 explainDecision(query){this.#actor(query?.actor);return explainDecision(this.#world,query)}
 explainReception(query){this.#actor(query?.actor);return explainSemanticReception(this.#world,query)}
 elaborateThought(query){this.#actor(query?.actor);return elaborateSubjectiveThought(this.#world,query)}
 indexStats(){return this.#index.stats()}
 // Scoped continuation includes the pinned actor and branch. Indexing and
 // exact candidate projection each have their own bounded work budget.
 indexedPage({actor,cursor,through,limit=100,scan=2048,indexBudget=2048}={}){
  const world=this.#world;
  if(cursor!==undefined){
   if(cursor?.world!==world.id||cursor.branch!==this.#branch||cursor.actor!==actor||through!==undefined&&through!==cursor.through)throw Error("Citizen cursor scope mismatch");
   through=cursor.through;
  }
  through??=world.eventCount;const after=cursor?.after??0;
  this.#actor(actor);
  if(!integer(after)||!integer(through)||after>through||through>world.eventCount||!integer(limit)||limit<1||limit>1000||!integer(scan)||scan<1||scan>10000)throw Error("Invalid citizen indexed cursor");
  const sync=this.#index.sync({through,budget:indexBudget}),frontier=Math.min(through,sync.indexedThrough),rows=[];let next=after,candidatesExamined=0;
  const accounts=new Set(this.#owned(actor).map(a=>a.id));
  if(frontier>after){
   const candidates=this.#index.candidates({actor,after,through:frontier,limit:scan});
   for(const id of candidates.ids){
    const row=this.#project(this.#event(id),actor,accounts);next=id;candidatesExamined++;
    if(row)rows.push(row);
    if(rows.length===limit)break;
   }
   if(candidates.complete&&candidatesExamined===candidates.ids.length)next=frontier;
  }
  return {world:world.id,branch:this.#branch,actor,through,after,next,examined:next-after,complete:next===through,rows,candidatesExamined,indexedThisPage:sync.indexed,indexedThrough:sync.indexedThrough,cursor:{world:world.id,branch:this.#branch,actor,through,after:next}};
 }
 context(actor){
  this.#actor(actor);
  if(this.#context===null)return null;
  return elaborateCitizenContext({world:this.#world.id,actor,baseline:this.#households?.baselineMembership(actor)??null,referenceDate:this.#households?.referenceDate,policy:this.#context});
 }
 // Current profile explicitly has a different temporal boundary from
 // pinned historical pages. Baseline context is authored, not biography.
 profile(actor){
  this.#actor(actor);const world=this.#world,at=world.time,through=world.eventCount,revision=world.revision,baseline=this.#households?.baselineMembership(actor)??null,household=this.#households?.locate(actor)??null;
  const accounts=this.#owned(actor).map(a=>({id:a.id,unit:a.unit,opening:a.opening,balance:this.#ledger.account(a.id).balance}));
  if(world.revision!==revision)throw Error("Citizen profile mutated world");
  return {world:world.id,branch:this.#branch,actor,at,through,classification:"current-authoritative-view",identity:world.locate(actor),baseline:{classification:"authored-baseline-context",household:baseline},household,accounts,unresolved:["personal name","exact birth date","kinship beyond recorded membership","unrecorded activity","private beliefs"]};
 }
}
// Deterministic derived summary of a contiguous set of pages from the
// beginning of one pinned history. No interpolation of missing activity.
function summarizeCitizen(pages){
 if(!Array.isArray(pages)||!pages.length||pages.length>10000)throw Error("Invalid citizen history pages");
 const first=pages[0],rows=[];let next=0,examined=0;
 for(const p of pages){
  if(p.world!==first.world||p.branch!==first.branch||p.actor!==first.actor||p.through!==first.through||p.after!==next||p.next<p.after||p.next-p.after!==p.examined||p.complete!==(p.next===p.through)||!Array.isArray(p.rows)||p.rows.some((r,i)=>r.eventId<=p.after||r.eventId>p.next||i&&r.eventId<=p.rows[i-1].eventId))throw Error("Noncontiguous citizen history summary");
  next=p.next;examined+=p.examined;rows.push(...p.rows);
 }
 const facts=rows.flatMap(r=>r.facts.map(f=>({...f,eventId:r.eventId,at:r.at}))),allocations=facts.filter(f=>f.kind==="household-allocation"),accounts=new Map(),claims=new Map(),relationships=new Map();
 for(const f of facts){
  if(f.kind==="account-posting"){
   const prev=accounts.get(f.account);
   if(prev&&(prev.closing!==f.before||prev.unit!==f.unit))throw Error("Discontinuous personal account history");
   accounts.set(f.account,{account:f.account,unit:f.unit,opening:prev?.opening??f.before,closing:f.after,inflow:(prev?.inflow??0n)+(f.delta>0n?f.delta:0n),outflow:(prev?.outflow??0n)+(f.delta<0n?-f.delta:0n)});
  }
  if(f.kind==="claim-issued"){
   if(claims.has(f.id))throw Error("Duplicate citizen claim issuance");
   claims.set(f.id,{id:f.id,side:f.side,unit:f.unit,issued:f.amount,paid:0n,remaining:f.amount,sourceEvent:f.eventId});
  }else if(f.kind==="claim-payment"){
   const c=claims.get(f.id);
   if(c){if(c.side!==f.side||c.unit!==f.unit||c.remaining-f.amount!==f.remaining)throw Error("Discontinuous citizen claim history");c.paid+=f.amount;c.remaining=f.remaining}
   else claims.set(f.id,{id:f.id,side:f.side,unit:f.unit,issued:null,paid:f.amount,remaining:f.remaining,sourceEvent:null});
  }
 }
 for(const r of rows)for(const x of r.relations){
  const k=x.kind+":"+x.other,old=relationships.get(k)??{kind:x.kind,other:x.other,occurrences:[]};
  if(old.occurrences.at(-1)!==r.eventId)old.occurrences.push(r.eventId);relationships.set(k,old);
 }
 const nutrition=new Map();
 for(const a of allocations){const v=nutrition.get(a.unit)??{unit:a.unit,required:0n,allocated:0n,shortfall:0n,unmeasured:0};if(a.required===null)v.unmeasured++;else{v.required+=a.required;v.shortfall+=a.shortfall}v.allocated+=a.allocated;nutrition.set(a.unit,v)}
 return {world:first.world,branch:first.branch,actor:first.actor,through:first.through,next,complete:next===first.through,examined,classification:"derived-summary-of-recorded-history",occurrences:rows.length,direct:rows.filter(r=>r.classification==="direct-participation").length,work:facts.filter(f=>f.kind==="work-participation").length,movements:facts.filter(f=>f.kind==="movement").map(f=>({eventId:f.eventId,at:f.at,from:f.from,to:f.to})),accounts:[...accounts.values()],claims:[...claims.values()],nutrition:[...nutrition.values()],relationships:[...relationships.values()],unresolved:"No activities are inferred between recorded occurrences"};
}
export {CitizenHistory,summarizeCitizen};
