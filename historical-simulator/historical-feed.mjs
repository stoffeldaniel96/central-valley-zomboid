// Human-readable projections of actual committed activity. This is not a
// narrative generator: unresolved details are not silently filled in.
import {projectOccurrence} from "./history-model.mjs";
const count=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const fmt=n=>String(n);
function describe(o,names){
 const e=o.evidence??{},id=o.mechanism.id??"",name=x=>names.get(x)??x??"Unknown location",roleCount=prefix=>o.roles.filter(r=>r.key.startsWith(prefix)).reduce((n,r)=>n+count(r.ranges),0n);
 const actor=roleCount("actor"),site=name(e.place??o.anchors.find(a=>a.relation==="scope")?.region),home=name(e.home),quantity=e.amount;
 const resource=e.resourceLabel??"Groceries",units=e.resource??"food";
 let headline,summary,category;
 if(id==="economy.custody.v1"&&e.version===1){category="daily-life";headline="Physical custody changes";summary="Citizen #"+e.request.actor+" "+e.request.action+" moves "+e.plan.amount+" units of "+e.request.asset.id+". Title remains with citizen #"+e.plan.titleOwner+".";}
 else if(id==="economy.claim-collection.v1"&&e.version===1){category="commerce";headline="Standing claim collection";summary="Citizen #"+e.request.actor+" collects "+e.debit.total+" "+e.debit.unit+" from "+e.debit.count+" authorized accounts tied to occurrence #"+e.request.sourceEvent+".";}
 else if(id==="economy.claim-distribution.v1"&&e.version===1){category="commerce";headline="Funded claim distribution";summary="Citizen #"+e.request.actor+" authorizes "+e.credit.total+" "+e.credit.unit+" for "+e.credit.count+" exact recipients from occurrence #"+e.request.sourceEvent+".";}
 else if(id==="economy.service-agreement.v1"&&e.version===1){category="commerce";headline="Individuals agree service compensation";summary=(e.contract.representative===undefined?"Citizen #"+e.contract.debtor:"Citizen #"+e.contract.representative+" acts for "+e.contract.debtor.id)+" and agrees compensation for citizen #"+e.contract.worker+" under policy "+e.contract.policy+".";}
 else if(id==="economy.service-earned.v1"&&e.version===1){category="commerce";headline="Compensation earned through recorded service";summary="Citizen #"+e.obligation.creditor+" earns "+e.obligation.amount+" "+e.obligation.unit+" for occurrence #"+e.obligation.origin.event+". No funds transferred.";}
 else if(id==="economy.merchant-delivery.v1"&&e.version===1){category="commerce";headline="Purchased goods carried";summary="Citizen #"+e.request.buyer+" moves "+e.request.quantity+" "+e.sourceStock.unit+" from "+name(e.sourceStock.region)+" to "+name(e.targetStock.region)+".";}
 else if(id==="economy.merchant-checkout.v1"&&e.version===1){category="commerce";headline=e.outcome==="settled"?"Finite merchant purchase settled":"Merchant checkout unsuccessful";summary="Citizen #"+e.request.offer.buyer+" at "+e.request.merchant+": "+(e.outcome==="settled"?e.request.quantity+" "+e.stock.unit+" allocated to local collection; tender settled.":"No stock or tender transferred.");}
 else if(id==="economy.repayment.v1"&&e.version===1){category="commerce";headline=e.change.applied?"Outstanding debt reduced":"Proposed repayment unsuccessful";summary="Obligation #"+e.change.id+": "+(e.change.applied?"Agreed tender reduces debt by "+e.change.applied+" "+e.change.unit+". Remaining: "+e.change.after+".":"No debt or assets transferred.");}
 else if(id==="economy.clearing.v1"&&e.version===1){category="commerce";headline=e.plan.outcome==="cleared"?"Deferred payment cleared":"Deferred payment remains unpaid";summary="Citizen #"+e.request.actor+" presents payment obligation #"+e.request.id+". "+(e.plan.outcome==="cleared"?"Signed mandate settled.":"No funds transferred; obligation remains outstanding.");}
 else if(id==="economy.settlement.v1"&&e.version===1){
  category="commerce";headline=e.outcome==="settled"?"Tender exchange settled":e.outcome==="issued"?"Deferred payment issued":e.outcome==="refused"?"Offered tender refused":"Offered tender infeasible";summary="Citizens #"+e.offer.buyer+" and #"+e.offer.seller+" resolve reciprocal tender. "+(e.outcome==="settled"?"Exact portable lots or claims transferred.":e.outcome==="issued"?"Goods transferred for signed payment; funds remain uncleared.":"No balances transferred.")+" Purpose: "+e.purpose+".";
 }else if(id==="economy.exchange.v1"&&e.version===1){
  category="commerce";headline="Individuals authorize economic exchange";summary=e.actors.length+" exact signers authorize "+e.postings.length+" balanced account postings. Purpose: "+e.purpose+". No physical delivery is inferred.";
 }else if(id==="household.membership.v1"&&e.version===1){
  category="daily-life";headline=e.action==="leave"?"Household departure":e.action==="found"?"Household founded":"Household admission";summary="Citizen #"+e.actor+(e.action==="leave"?" left a household.":e.action==="found"?" established a new household.":" joined a household with explicit adult sponsor #"+e.sponsor+".")+" Membership is separate from dwelling, physical location and ownership.";
 }else if(o.kind==="group-change"&&id.startsWith("voluntary-association:")&&e.action){
  category="organizations";headline="Association "+(e.action==="found"?"founded":e.action==="join"?"admission":e.action==="leave"?"departure":"dissolved");summary="Citizen #"+e.actor+" and "+(e.participants.length-1)+" other explicit participants: "+e.action+" "+(e.name??e.association)+". Membership changes are committed; property rights and private beliefs are not inferred.";
 }else if(o.kind==="group-change"&&id.startsWith("delegated-authority:")&&e.action){
  category="organizations";headline="Delegated role membership changes";
  summary="Citizen #"+e.actor+" "+(e.action==="appoint"?"appoints citizen #"+e.subject:e.action==="revoke"?"revokes the delegated authority of citizen #"+e.subject:"resigns from their role")+" as "+e.role+" for "+e.organization+" at "+name(e.facility)+". Administrative membership change; private motivations and consent are not inferred."+(e.approvers?.length?" "+e.approvers.length+" individual approvers (required "+e.quorum+").":"")+(e.decision?" Independently evaluated affirmative role opportunities under "+e.decision.policy+".":"");
 }else if(id==="social.contact"){
  category="social";headline=e.report?"Information passes between individuals":"Interpersonal contact";
  const ids=o.roles.map(r=>String(r.ranges[0].start));
  summary="Citizens #"+ids[0]+" and #"+ids[1]+" have a resolved contact at "+site+".";
  if(e.report)summary+=" Citizen #"+e.report.from+" conveys a report to #"+e.report.to+" that "+e.report.topic+" was "+(e.report.value?"accepted":"not accepted")+" (source occurrence #"+e.report.sourceEvent+", transmission "+e.report.hops+"). This is a received report, not proof of current conditions or personal belief.";
 }else if(id==="organization.authorized-action"){
  category="organizations";headline="Individual exercises delegated authority";
  summary="Citizen #"+e.actor+" acts on behalf of "+e.organization+" as "+e.role+" at "+name(e.facility)+". "+e.permission+" · "+e.id+" → "+(e.active?"available":"unavailable")+"."+(e.decision?" Selected under policy "+e.decision.policy+"; projected score "+e.decision.rankedScore.toFixed(4)+". Permission does not guarantee fulfillment.":"");
  if(e.decision?.epistemic){const k=e.decision.epistemic;summary+=" Qualifying report received via occurrence #"+k.report.heardEvent+"; original source #"+k.report.sourceEvent+", source age "+k.sourceAge+" ticks. This is evidence of policy admissibility, not asserted belief.";}
 }else if(o.kind==="condition"&&e.organizationCondition){
  category="organizations";headline=e.organizationCondition==="facility"?"Facility access changes":e.customerAcceptance?"Customer supply acceptance changes":"Supply relationship changes";
  const effect=o.effects.find(x=>x.kind==="condition");summary=(e.organizationCondition==="facility"?name(e.place)+" · "+e.organization:e.supplier+" → "+e.customer+" · "+e.resource)+" becomes "+(effect.after?"available":"unavailable")+". "+(e.authority?"Authorized by citizen #"+e.authority.actor+" acting as "+e.authority.role+" for "+e.authority.organization+".":"Explicit scenario intervention.")+" Organization identity and physical stocks remain unchanged.";
 }else if(o.kind==="resource-flow"&&id.startsWith("institution.")&&id.endsWith(".adjust")){
  category="institutions";headline="Institutional service capacity changes";
  summary=site+": "+e.institution+" readiness changes from "+(Number(e.before)/10000).toFixed(2)+"% to "+(Number(e.after)/10000).toFixed(2)+"%. Deadline outcomes: "+e.outcomes.fulfilled+" fulfilled, "+e.outcomes.missed+" missed, "+e.outcomes.cancelled+" cancelled out of "+e.roster+" assigned people. Capacity points are an abstract operational accounting measure, not money or supplies.";
 }else if(o.assessment&&id.startsWith("obligation.")){
  category="obligations";headline="Obligation deadline: "+e.status;
  summary=fmt(roleCount("assessed"))+" assigned people were classified as "+e.status+" for "+e.obligation+" at "+site+" (opened tick "+e.openedAt+", deadline "+e.deadline+"). "+(e.status==="missed"?"No qualifying fulfillment was recorded; cause of absence and personal awareness are not inferred.":e.status==="cancelled"?"The assessed subjects were no longer living at the deadline.":"Qualifying committed attendance was recorded.");
 }else if(id==="local.intention"&&e.competition){
  category="daily-life";headline="Scheduled opportunity selected";summary=fmt(actor)+" assigned participants at "+home+" commit to "+e.role+" activity at "+name(e.destination)+". Projected force policy: "+e.motivation.template+".";
 }else if(id==="commerce.replenishment-intention"){
  category="commerce";headline="Residential "+units+" reserve prompts acquisition";
  summary=fmt(actor)+(e.customerGroup&&e.customerGroup!=="geography.adults"?" eligible residents at ":" adults at ")+home+" prepare to visit "+site+". Shared stock: "+fmt(e.stockBefore)+" units; target: "+fmt(e.target)+"."+(e.motivation?" Active force policy: "+e.motivation.template+"; projected improvement "+e.motivation.score.toFixed(4)+".":" Replenishment threshold: "+fmt(e.trigger)+".");
 }else if(id==="commerce.checkout-attempt"){
  category="commerce";headline="Customers attempt checkout";
  summary=fmt(actor)+" shoppers from "+home+" are present at "+site+". This cohort requested "+fmt(e.requested)+" "+units+" units; "+fmt(e.stockAvailable)+" were available above the store reserve, with "+fmt(e.staffCapacity)+" remaining checkout slots.";
 }else if(id==="commerce.checkout-completed"){
  category="commerce";headline=resource+" checkout succeeds";
  summary=fmt(actor)+" customers at "+site+" complete checkout for "+home+". The batch purchase is "+fmt(quantity)+" "+units+" units.";
 }else if(id==="commerce.checkout-unfulfilled"){
  category="commerce";headline="Shopping demand goes unfulfilled";
  summary=fmt(actor)+" customers at "+site+" return without a completed purchase in this checkout batch. Requested: "+fmt(e.requested)+"; fulfilled across the batch: "+fmt(e.fulfilled)+" units.";
 }else if(id==="commerce.purchase"){
  category="commerce";headline="Acquired "+resource.toLowerCase()+" packed for transit";summary=fmt(quantity)+" "+units+" units leave "+site+"'s available stock as carried cargo for "+home+".";
 }else if(id==="commerce.delivery"){
  category="commerce";headline=resource+" reach residential stock";summary=fmt(quantity)+" of "+fmt(e.purchased)+" acquired "+units+" units reach "+home+" following an actual return journey from "+site+".";
 }else if(id==="commerce.restock"){
  category="commerce";headline="Retail stock replenished";summary=name(e.supplier)+" supplies "+site+" with "+fmt(quantity)+" "+units+" units. Transport is abstracted; no particular vehicle is inferred.";
 }else if(o.kind==="condition"&&(id==="grocery-deliveries"||id===e.deliveryCondition)){
  category="commerce";headline=resource+" supply availability changes";const effect=o.effects.find(e=>e.kind==="condition");summary=name(effect?.region)+" supplier access becomes "+(effect?.after?"available":"unavailable")+". Explicit experimental intervention.";
 }else if(o.kind==="transfer"&&typeof e.purpose==="string"){
  category=(e.acquisitionTemplate||e.purpose==="grocery-replenishment")?"commerce":"movement";const effect=o.effects.find(e=>e.kind==="transfer");
  if(!effect)return null;headline=category==="commerce"?resource+" journey":"Purpose-driven movement";summary=fmt(count(effect.ranges))+" people move from "+name(effect.from)+" to "+name(effect.to)+". Purpose: "+e.purpose.replaceAll("-"," ")+".";
 }else if(o.kind==="activity"&&id.endsWith(".attendance")){
  category="daily-life";headline="Assigned staff attend";summary=fmt(actor)+" people participate in a recorded attendance batch at "+site+".";
 }else if(o.kind==="interaction"&&o.observation){
  category="daily-life";headline="Co-located service or social activity";summary=fmt(roleCount("participant:staff."))+" staff and "+fmt(roleCount("participant:visitor."))+" visitors participate at "+site+". No individual conversation or pairwise contact is inferred.";
 }else if(o.kind==="condition"){
  category="conditions";const effect=o.effects.find(e=>e.kind==="condition");headline="Local condition changes";summary=name(effect?.region)+": "+id+" changes to "+String(effect?.after)+".";
 }else return null;
 if(e.institution&&typeof e.institution==="object")summary+=" Persistent capacity factor "+(Number(e.institution.throughput)/10000).toFixed(2)+"% applies to "+e.institution.baseCapacity+" base service slots.";
 if(e.supplyRelationship)summary+=" Supply relationship: "+e.supplyRelationship.supplier+" → "+e.supplyRelationship.customer+" ("+e.supplyRelationship.id+").";
 const competition=e.competition&&(id==="local.intention"||id==="commerce.replenishment-intention")?e.competition:null;
 if(e.motivation?.temporal&&(id==="local.intention"||id==="commerce.replenishment-intention"))for(const [field,v] of Object.entries(e.motivation.temporal))summary+=" "+field+": available cohort mean "+v.current.toFixed(3)+"; projected relief to "+v.after.toFixed(3)+". Actual feedback depends on participation.";
 if(competition?.differentiation)summary+=" Exact temporal cohort: "+competition.differentiation.groups+" distinct value groups in the parent offer; this group shares "+Object.entries(competition.differentiation.values).map(([k,v])=>k+"="+v.toFixed(3)).join(", ")+".";
 if(competition)summary+=" Ranked score "+competition.rankedScore.toFixed(4)+". "+competition.alternatives.length+" other eligible cohort offers overlapped this allocation (not necessarily the same individuals in each offer).";
 return {eventId:o.eventId,at:o.at,category,headline,summary,...(competition?{competition:{rankedScore:competition.rankedScore,allocated:competition.allocated,alternatives:competition.alternatives}}:{}),classification:"committed-batch-projection",mechanism:o.mechanism,causes:o.causes,anchors:o.anchors};
}
function historicalFeed(world,data,{region="world",category="all",before=world.eventCount,limit=30,scanLimit=2048}={}){
 if(!["all","commerce","movement","daily-life","conditions","competition","obligations","institutions","organizations","social"].includes(category)||!Number.isSafeInteger(before)||before<0||before>world.eventCount||!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(scanLimit)||scanLimit<1||scanLimit>8192)throw Error("Invalid historical feed bounds");
 const scope=new Set(world.leafIds(region));scope.add(region);
 const names=new Map(data.regions.map(r=>[r.id,r.name])),rows=[];let cursor=before,scanned=0;
 while(cursor&&rows.length<limit&&scanned<scanLimit){
  const start=Math.max(0,cursor-Math.min(128,scanLimit-scanned)),events=world.events(start,cursor-start);
  for(let i=events.length-1;i>=0&&rows.length<limit;i--){cursor--;scanned++;const o=projectOccurrence(events[i]);if(!o.anchors.some(a=>scope.has(a.region)))continue;const row=describe(o,names);if(row&&(category==="all"||row.category===category||category==="competition"&&row.competition))rows.push(row)}
 }
 return {rows,before,nextBefore:cursor,complete:cursor===0,scanned,order:"newest-first",category,region};
}
export {historicalFeed};
