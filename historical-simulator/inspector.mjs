import {associationSnapshot,commitAssociationAction} from "./associations.mjs";
import {assessReport} from "./epistemic-context.mjs";
import {SocialLedger} from "./social-ledger.mjs";
import {authoritySnapshot,commitAuthorizedAction,commitRoleChange} from "./organizational-authority.mjs";
import {organizationSnapshot,operator} from "./organizations.mjs";
import {readInstitution,sitePolicies} from "./institutional-capacity.mjs";
import {TemporalMeasurements} from "./temporal-measurements.mjs";
import {acquisitionSpec,isDestination} from "./acquisition-template.mjs";
import {historicalFeed} from "./historical-feed.mjs";
import {buildRealization,retainContinuity} from "./realization.mjs";
import {performance} from "node:perf_hooks";
import {geographyV1,geographyAudit} from "./geography.mjs";
import {makeGeographicRegistry,startGeographic} from "./geographic-world.mjs";
import {HistoricalRun} from "./scenario.mjs";
import {encodeCheckpoint,decodeCheckpoint} from "./checkpoint.mjs";
import {regionalCapacityAudit} from "./capacity-audit.mjs";
import {projectOccurrence} from "./history-model.mjs";
import {ActivityIndex} from "./inspector-activity.mjs";
import {localGroups,homeGroup,assignmentGroup} from "./local-activity.mjs";
import {HouseholdIndex} from "./households.mjs";
import {EconomicLedger,normalizeEconomy} from "./economic-ledger.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
import {normalizeContextPolicy} from "./citizen-context.mjs";
import {inspectCitizenHistory,inspectDecisionExplanation} from "./citizen-inspection.mjs";

const LIVING=["susceptible","resistant","incubating","ill"];
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const sum=(counts,states)=>states.reduce((n,s)=>n+(counts[s]??0n),0n);
const integer=(v,k,min=0,max=Number.MAX_SAFE_INTEGER)=>{if(typeof v==="string"&&/^\d+$/.test(v))v=Number(v);if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid "+k);return v};
const ordinal=v=>{if(typeof v==="bigint"&&v>=0n)return v;if(typeof v==="string"&&/^(0|[1-9]\d*)$/.test(v))return BigInt(v);if(Number.isSafeInteger(v)&&v>=0)return BigInt(v);throw Error("Invalid ordinal")};
const plan=(from,horizon)=>Array.from({length:horizon-from},(_,i)=>({id:"tick-"+(from+i+1),at:BigInt(from+i+1),playable:from+i+1===horizon}));
const perf=()=>({calls:0,units:0,activations:0,commits:0,clockJumps:0,exhaustions:0,elapsedMs:0});
const settled=r=>{const n=r.scheduler.next();return !n||n.at>r.world.time};
const brief=e=>({eventId:e.eventId,at:e.at,kind:e.kind,reason:e.reason,mechanism:e.mechanism,anchors:e.anchors,causes:e.causes});
const kinds=new Set(["transition","transfer","activity","interaction","resource-flow","condition","detail","residue-change","group-change"]);
const contains=(r,id)=>r.start<=id&&id<r.end;
class SimulatorInspector{
 #data;#registry;#audit;#regions;#runs=new Map();#metrics=new Map();#marks=new Map();#horizon;#generation=0;#capacity;#activity=new Map();#household=new WeakMap();#economyConfig=null;#economy=new WeakMap();#citizenHistory=new WeakMap();#contextPolicy=null;
 constructor(raw,{horizon=120,economy=null,contextPolicy=null}={}){
  this.#contextPolicy=contextPolicy===null?null:normalizeContextPolicy(contextPolicy);
  this.#economyConfig=economy===null?null:normalizeEconomy(economy);
  this.#data=geographyV1(raw);this.#audit=geographyAudit(this.#data);this.#registry=makeGeographicRegistry(this.#data);this.#regions=new Map(this.#data.regions.map(r=>[r.id,r]));this.#horizon=integer(horizon,"horizon",1,10000);
  this.#capacity=this.#data.regions.filter(r=>r.model).map(r=>({region:r.id,capacity:r.model.livingCapacity}));
  this.reset({horizon:this.#horizon});this.#generation=0;
 }
 #run(branch){const r=this.#runs.get(branch);if(!r)throw Error("Unknown branch");return r}
 #read(branch){const r=this.#run(branch);if(!settled(r))throw Error("Unsettled boundary; advance to finish current tick before inspection");return r}
 #token(r){return {generation:this.#generation,branch:r.branch,time:r.world.time,revision:r.world.revision}}
 #pin(r,q){if(q.generation!==undefined&&integer(q.generation,"generation")!==this.#generation||q.revision!==undefined&&integer(q.revision,"revision")!==r.world.revision)throw Error("Stale inspector observation; reload the page")}
 #page(q){return {after:integer(q.after??0,"cursor"),limit:integer(q.limit??30,"limit",1,100)}}
 #ledger(w){if(!this.#economyConfig)throw Error("Economic profile not enabled");let l=this.#economy.get(w);if(!l){for(const p of this.#economyConfig.pools??[])if(p.layout){const actual=this.#households(w).baselineAssetLayout(p.layout.home),{home,households,adults,minors}=p.layout;if(encodeCheckpoint(actual)!==encodeCheckpoint({home,households,adults,minors}))throw Error("Household asset pool layout differs from authoritative baseline")}l=new EconomicLedger(w,this.#economyConfig);this.#economy.set(w,l)}return l}
 #households(w){let h=this.#household.get(w);if(!h){h=new HouseholdIndex(w,this.#data);this.#household.set(w,h)}return h}
 #social(r,c){
  if(!c?.coordination?.social)return null;
  const state=r.scheduler.ruleState("local.day")?.social?.find(x=>x.city===c.city)?.state;
  if(!state)throw Error("Missing local social state");
  return new SocialLedger(c.coordination.social).restore(state,{world:r.world});
 }
 #temporal(r,c){
  if(!c?.coordination?.temporal)return null;
  const state=r.scheduler.ruleState("local.day")?.cities.find(x=>x.city===c.city)?.state;
  if(!state)throw Error("Missing local temporal state");
  return new TemporalMeasurements(c.coordination.temporal,{identityLimit:r.world.summary("world").total}).restore(state,{time:r.world.time,eventCount:r.world.eventCount});
 }
 #groups(){return ["geography.food-workers","geography.service-workers",...(this.#audit.demographicPopulation?["geography.adults","geography.minors"]:[]),...(this.#data.localActivity??[]).flatMap(localGroups)]}
 metadata(){return {dataset:this.#data.id,referenceDate:this.#data.referenceDate,audit:this.#audit,regions:structuredClone(this.#data.regions),connections:structuredClone(this.#data.connections),sources:structuredClone(this.#data.sources),policy:structuredClone(this.#data.policy),localActivity:structuredClone(this.#data.localActivity??[]),horizon:this.#horizon,generation:this.#generation}}
 status(){
  const branches=[...this.#runs].map(([branch,r])=>{const ready=settled(r),m=this.#metrics.get(branch);return {...r.status(),settled:ready,revision:r.world.revision,events:r.world.eventCount,metrics:{...m,unitsPerSecond:m.elapsedMs?m.units*1000/m.elapsedMs:0},...(ready?{summary:r.world.summary("world"),archive:r.history.stats(),lifecycle:r.world.lifecycleStats()}:{}),nextActivation:r.scheduler.next()}});
  return {generation:this.#generation,horizon:this.#horizon,branches,marks:[...this.#marks].map(([name,m])=>({name,branches:m.branches})),memory:{rssMiB:process.memoryUsage().rss/1048576,heapMiB:process.memoryUsage().heapUsed/1048576,peakRssMiB:process.resourceUsage().maxRSS/1024}};
 }
 reset({horizon=this.#horizon}={}){
  const h=integer(horizon,"horizon",1,10000),run=startGeographic(this.#data,{registry:this.#registry,stages:plan(0,h)});
  this.#horizon=h;this.#runs=new Map([["ordinary",run]]);this.#metrics=new Map([["ordinary",perf()]]);this.#activity.clear();this.#marks.clear();this.#generation++;
  return {generation:this.#generation,horizon:h};
 }
 extend({ticks=120}={}){
  const n=integer(ticks,"extension",1,10000),h=integer(this.#horizon+n,"horizon",1,10000);
  for(const id of this.#runs.keys())this.#read(id);
  for(const r of this.#runs.values())r.extendStages(plan(this.#horizon,h));
  this.#horizon=h;this.#generation++;return {horizon:h,generation:this.#generation};
 }
 activity({branch="ordinary",window=12,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const n=integer(window,"activity window",1,1000);
  let index=this.#activity.get(branch);if(!index){index=new ActivityIndex(this.#data);this.#activity.set(branch,index)}
  return {...this.#token(r),...index.observe(r.world,n)};
 }
 local({branch="ordinary",city,window=24,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const w=r.world,c=(this.#data.localActivity??[]).find(c=>c.city===city);if(!c)throw Error("Unknown detailed city");
  const a=this.activity({branch,window,...q}),rows=new Map(a.rows.map(x=>[x.id,x])),assigned=id=>size(w.groupMembers(id));
  const at=(group,region)=>size(w.groupRanges(group,{region}));
  const acquisition=acquisitionSpec(c),households=this.#households(w),homes=c.homes.map(id=>({...rows.get(id),assigned:assigned(homeGroup(c,id)),atHome:at(homeGroup(c,id),id),households:households.controls(id),...(acquisition?{stock:w.resource(id,acquisition.stock).amount,stockTarget:acquisition.version===2?this.#regions.get(id).population*BigInt(acquisition.targetPerResident):this.#regions.get(id).model.foodTarget,...(acquisition.stock==="food"?{food:w.resource(id,"food").amount,foodTarget:acquisition.version===2?this.#regions.get(id).population*BigInt(acquisition.targetPerResident):this.#regions.get(id).model.foodTarget}:{})}:{} )}));
  const places=c.places.map(p=>({...p,...rows.get(p.id),lane:p.lane,staffAssigned:assigned(assignmentGroup(c,p,"staff")),staffPresent:at(assignmentGroup(c,p,"staff"),p.id),visitorAssigned:p.visitorStart===null?0n:assigned(assignmentGroup(c,p,"visitor")),visitorPresent:isDestination(c,p)?rows.get(p.id).present-at(assignmentGroup(c,p,"staff"),p.id):p.visitorStart===null?0n:at(assignmentGroup(c,p,"visitor"),p.id),capacity:this.#regions.get(p.id).model.livingCapacity,alert:w.condition(p.id,"alert").value,lanePresent:rows.get(p.lane).present,laneActivity:rows.get(p.lane).activity,...(isDestination(c,p)?{stock:w.resource(p.id,acquisition.stock).amount,stockTarget:acquisition.initial?this.#regions.get(c.city).population*BigInt(acquisition.initial.destinationTargetPerCity):this.#regions.get(p.id).model.foodTarget,...(acquisition.stock==="food"?{food:w.resource(p.id,"food").amount,foodTarget:this.#regions.get(p.id).model.foodTarget}:{}),deliveryOpen:w.condition(p.id,acquisition.deliveryCondition).value,cargo:w.resource(p.lane,acquisition.cargo).amount}:{} )}));
  const ledger=this.#temporal(r,c),temporal=ledger?{...ledger.stats(),groups:c.coordination.policies.flatMap(policy=>Object.keys(policy.temporalProjection??{}).flatMap(field=>c.places.filter(p=>p.purpose===policy.purpose).map(p=>({field,place:p.id,role:policy.role,...ledger.measure(field,w.groupMembers(assignmentGroup(c,p,policy.role)),w.time)}))))}:null;
  const obligationCycles=c.coordination?.obligations?(r.scheduler.ruleState("local.day")?.obligations?.find(x=>x.city===city)?.cycles??[]).map(p=>({id:p.id,place:p.place,openedAt:p.at,due:p.due,roster:size(p.roster),credited:size(p.fulfilled)})):null;
  const institutions=c.coordination?.institutions?c.places.flatMap(p=>sitePolicies(c,p).map(policy=>readInstitution(w,p,policy))):null;
  const organizations=organizationSnapshot(w,c,assignmentGroup);
  const authority=authoritySnapshot(w,c,assignmentGroup);
  const socialLedger=this.#social(r,c),social=socialLedger?.stats()??null;
  // Read-only information diagnostics, distinct from the full opportunity
  // projection and execution checks. No rejected decision is fabricated.
  const epistemic=socialLedger?(c.coordination.representatives?.policies??[]).filter(p=>p.requiresReport).flatMap(p=>authority.filter(a=>a.organization===p.organization&&a.role===p.role).flatMap(a=>a.holders.map(h=>{
   const report=socialLedger.report(h.id,p.requiresReport.topic);
   return {policy:p.id,actor:h.id,facility:a.facility,available:h.available,assessment:assessReport(p.requiresReport,report,{time:w.time,sourceTime:report?w.events(report.sourceEvent-1,1)[0].at:undefined})};
  }))):null;
  const associations=associationSnapshot(w,c);
  return {...this.#token(r),city,version:c.version,temporal,obligationCycles,institutions,organizations,authority,social,epistemic,associations,commerce:c.commerce??null,coordination:c.coordination??null,acquisition:acquisition?{id:acquisition.id,label:acquisition.label,stock:acquisition.stock,unit:acquisition.unit,destinationPurpose:acquisition.destinationPurpose}:null,weekday:Number(w.time/BigInt(c.dayTicks)%7n),day:Number(w.time/BigInt(c.dayTicks))+1,phase:Number(w.time%BigInt(c.dayTicks)),dayTicks:c.dayTicks,source:c.source,citySummary:w.summary(city),homes,places,lanes:c.places.map(p=>rows.get(p.lane)),window:a.window,from:a.from,through:a.through};
 }
 feed({branch="ordinary",region="world",category="all",before,limit=30,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);
  if(before!==undefined&&(q.generation===undefined||q.revision===undefined))throw Error("Feed continuation requires a pinned snapshot");
  return {...this.#token(r),...historicalFeed(r.world,this.#data,{region,category,before:before===undefined?undefined:integer(before,"feed cursor"),limit:integer(limit,"feed limit",1,100)})};
 }
 // Explicit trusted adapter command, not a browser or scenario signal.
 // It supplies the acting individual; it never chooses an actor for an institution.
 authorizedOrganizationAction({branch="ordinary",city,generation,revision,request}={}){
  const r=this.#read(branch),c=(this.#data.localActivity??[]).find(c=>c.city===city);
  if(!c?.coordination?.authority||generation===undefined||revision===undefined||!settled(r)||r.status().complete)throw Error("Authorized action requires a pinned settled snapshot");
  this.#pin(r,{generation,revision});
  const result=commitAuthorizedAction(r.world,c,{...request,actor:ordinal(request?.actor)},assignmentGroup,{expectedRevision:r.world.revision});
  return {...this.#token(r),...result};
 }
 // Trusted, explicit individual request; never an organization-level decision.
 authorizedRoleChange({branch="ordinary",city,generation,revision,request}={}){
  const r=this.#read(branch),c=(this.#data.localActivity??[]).find(c=>c.city===city);
  if(!c?.coordination?.authority||generation===undefined||revision===undefined||!settled(r)||r.status().complete)throw Error("Role change requires a pinned settled snapshot");
  this.#pin(r,{generation,revision});
  const result=commitRoleChange(r.world,c,{...request,actor:ordinal(request?.actor),subject:ordinal(request?.subject),...(request?.approvers===undefined?{}:{approvers:request.approvers.map(ordinal)})},assignmentGroup,{expectedRevision:r.world.revision});
  return {...this.#token(r),...result};
 }
 authorizedAssociationAction({branch="ordinary",city,generation,revision,request}={}){
  const r=this.#read(branch),c=(this.#data.localActivity??[]).find(c=>c.city===city);
  if(!c?.coordination?.associations||generation===undefined||revision===undefined||!settled(r)||r.status().complete)throw Error("Association action requires a pinned settled snapshot");
  this.#pin(r,{generation,revision});
  const result=commitAssociationAction(r.world,c,{...request,actor:ordinal(request?.actor),participants:request?.participants?.map(ordinal)},{expectedRevision:r.world.revision});
  return {...this.#token(r),...result};
 }
 organizationSignal({branch="ordinary",city,kind,id,active}={}){
  const r=this.#read(branch),c=(this.#data.localActivity??[]).find(c=>c.city===city),config=c?.coordination?.organizations;
  if(!config||typeof active!=="boolean"||r.status().complete||!(kind==="facility"?config.organizations.some(o=>o.facilities.includes(id)):kind==="supply"?config.supplies.some(x=>x.id===id):false))throw Error("Invalid organization intervention");
  const at=r.world.time+1n;r.scheduler.schedule("organization.signal",{key:JSON.stringify([city,kind,id]),at,priority:-2000,payload:{city,kind,id,active}});
  return {...this.#token(r),scheduledAt:at,city,kind,id,active};
 }
 commerceSupply({branch="ordinary",place,open}={}){
  const r=this.#read(branch),w=r.world,c=(this.#data.localActivity??[]).find(c=>c.commerce&&c.places.some(p=>p.id===place&&isDestination(c,p)));
  if(!c||typeof open!=="boolean"||r.status().complete)throw Error("Invalid commerce supply intervention");
  const at=w.time+1n;
  r.scheduler.schedule("commerce.delivery-signal",{key:place,at,priority:-2000,payload:{city:c.city,place,open}});
  return {...this.#token(r),scheduledAt:at,place,open};
 }
 // Trusted explicit household membership command; no browser mutation endpoint.
 authorizedHouseholdAction({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Household action requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  const result=this.#households(r.world).commit({...request,actor:ordinal(request?.actor),...(request?.sponsor===undefined?{}:{sponsor:ordinal(request.sponsor)}),...(request?.destination===undefined?{}:{destination:{home:request.destination.home,index:ordinal(request.destination.index)}})},{expectedRevision:r.world.revision});
  return {...this.#token(r),...result};
 }
 economicState({branch="ordinary",account,...q}={}){const r=this.#read(branch);this.#pin(r,q);const l=this.#ledger(r.world);return {...this.#token(r),...(account===undefined?l.stats():{account:l.account(account)})}}
 authorizedEconomicAction({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Economic action requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  const l=this.#ledger(r.world),h=this.#households(r.world);
  const result=l.commit(request,{expectedRevision:r.world.revision,authorize:({account,signer})=>account.owner.kind==="individual"?account.owner.id===String(signer):account.owner.kind==="household"?h.locate(signer)?.id===account.owner.id:false});
  return {...this.#token(r),...result};
 }
 householdAssetLayout({branch="ordinary",home,...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),layout:this.#households(r.world).baselineAssetLayout(home)}}
 authorizedClaimCollection({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Claim collection requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  const result=this.#ledger(r.world).collectClaims(request,{expectedRevision:r.world.revision});return {...this.#token(r),...result};
 }
 authorizedClaimDistribution({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Claim distribution requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  const result=this.#ledger(r.world).distributeClaims(request,{expectedRevision:r.world.revision});return {...this.#token(r),...result};
 }
 economicAffordability({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);this.#pin(r,{generation,revision});return {...this.#token(r),affordability:this.#ledger(r.world).affordability(request)};
 }
 economicPool({branch="ordinary",pool,start,end,...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),pool:this.#ledger(r.world).poolRange(pool,start,end)}}
 citizenEconomicAssets({branch="ordinary",id,...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),assets:this.#ledger(r.world).citizenAssets(ordinal(id))}}
 householdEconomicAssets({branch="ordinary",id,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const l=this.#ledger(r.world),h=this.#households(r.world).locate(ordinal(id));
  if(h?.kind!=="household")throw Error("Household asset view requires current household membership");
  const members=h.members.map(m=>l.citizenAssets(m.ordinal)),totals=new Map();
  for(const member of members)for(const x of member.units)totals.set(x.unit,(totals.get(x.unit)??0n)+x.amount);
  return {...this.#token(r),household:h.id,members,memberOwnedTotals:[...totals].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([unit,amount])=>({unit,amount}))};
 }
 assetCustody({branch="ordinary",asset,...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),asset:this.#ledger(r.world).custodyState(asset)}}
 authorizedCustodyAction({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Custody action requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  return {...this.#token(r),...this.#ledger(r.world).moveCustody(request,{expectedRevision:r.world.revision})};
 }
 serviceAgreement({branch="ordinary",id,...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),contract:this.#ledger(r.world).serviceContract(integer(id,"contract id",1,Number.MAX_SAFE_INTEGER))}}
 authorizedServiceAgreement({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Service agreement requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  return {...this.#token(r),...this.#ledger(r.world).agreeService(request,{expectedRevision:r.world.revision})};
 }
 recognizeEarnedService({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Service recognition requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  return {...this.#token(r),...this.#ledger(r.world).recognizeService(request,{expectedRevision:r.world.revision})};
 }
 paymentObligation({branch="ordinary",id,...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),obligation:this.#ledger(r.world).obligation(typeof id==="string"&&/^service:[1-9][0-9]*:[1-9][0-9]*$/.test(id)?id:integer(id,"obligation id",1,Number.MAX_SAFE_INTEGER))}}
 authorizedObligationRepayment({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Obligation repayment requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  return {...this.#token(r),...this.#ledger(r.world).repay(request,{expectedRevision:r.world.revision})};
 }
 authorizedPaymentPresentation({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Payment presentation requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  return {...this.#token(r),...this.#ledger(r.world).presentPayment(request,{expectedRevision:r.world.revision})};
 }
 purchasedDelivery({branch="ordinary",merchant,buyer,...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),delivery:this.#ledger(r.world).deliveryState(merchant,ordinal(buyer))}}
 authorizedPurchaseCarry({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Purchased cargo requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  return {...this.#token(r),...this.#ledger(r.world).carryPurchase(request,{expectedRevision:r.world.revision})};
 }
 authorizedMerchantCheckout({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Merchant checkout requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  const result=this.#ledger(r.world).checkout(request,{expectedRevision:r.world.revision});return {...this.#token(r),...result};
 }
 resolveTender({branch="ordinary",generation,revision,request}={}){
  const r=this.#read(branch);if(generation===undefined||revision===undefined||r.status().complete)throw Error("Tender resolution requires a pinned settled snapshot");this.#pin(r,{generation,revision});
  const result=this.#ledger(r.world).settle(request,{expectedRevision:r.world.revision});return {...this.#token(r),...result};
 }
 foundedHouseholds({branch="ordinary",home,after=0,limit=20,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),...this.#households(r.world).foundedPage(home,ordinal(after),integer(limit,"limit",1,100))};
 }
 households({branch="ordinary",home,after=0,limit=20,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),...this.#households(r.world).page(home,ordinal(after),integer(limit,"limit",1,100))};
 }
 advance({branch="ordinary",ticks=1,budget=2048}={}){
  const r=this.#run(branch),n=integer(ticks,"ticks",1,100),cap=integer(budget,"budget",1,100000),m=this.#metrics.get(branch);
  let remaining=cap,completed=0;const begin=performance.now();
  while(completed<n&&remaining>0&&!r.status().complete){const result=r.advance({budget:remaining}),w=result.work;remaining-=w.units;for(const k of ["units","activations","commits","clockJumps","exhaustions"])m[k]+=w[k];if(w.complete)completed++;else break}
  m.calls++;m.elapsedMs+=performance.now()-begin;return {branch,completed,used:cap-remaining,settled:settled(r),time:r.world.time,complete:r.status().complete};
 }
 fork({region,count=8}={}){
  if(this.#runs.has("knox"))throw Error("Knox branch already exists");const r=this.#read("ordinary"),at=Number(r.world.time),n=ordinal(count);
  if(at>=this.#horizon||(!this.#regions.get(region)?.model&&!(this.#data.localActivity??[]).some(c=>c.city===region))||!n||n>(r.world.summary(region).counts.susceptible??0n))throw Error("Invalid outbreak seed or horizon");
  const child=r.fork({branch:"knox",stages:plan(at,this.#horizon),signals:[{rule:"geo.introduce",key:"outbreak",at:BigInt(at+1),priority:-2000,payload:{region,count:n}}]});
  this.#runs.set("knox",child);this.#metrics.set("knox",perf());this.#generation++;return {branch:"knox",parent:child.status().parent};
 }
 regions({branch="ordinary",region="world",...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const w=r.world,s=w.summary(region),authored=this.#regions.get(region)??null,groups=Object.fromEntries(this.#groups().map(id=>[id,size(w.groupRanges(id,{region}))]));
  const children=s.children.map(id=>({id,kind:w.summary(id).kind,name:this.#regions.get(id)?.name??id,summary:w.summary(id)}));
  return {...this.#token(r),summary:s,authored:structuredClone(authored),groups,children,resources:["food","service-material","spent-service"].map(id=>w.resource(region,id)).filter(Boolean).map(x=>({...x,lastEvent:w.resourceLastEvent(region,x.id)})),conditions:["staffed","alert","operational","outbreak"].map(id=>w.condition(region,id)).filter(Boolean),capacity:authored?.model?{limit:authored.model.livingCapacity,living:sum(s.counts,LIVING),excess:sum(s.counts,LIVING)>authored.model.livingCapacity?sum(s.counts,LIVING)-authored.model.livingCapacity:0n}:null};
 }
 capacity({branch="ordinary",...q}={}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),audit:regionalCapacityAudit(r.world,{zones:this.#capacity})}}
 routes({branch="ordinary",region,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const w=r.world,selected=region?new Set(w.leafIds(region)):null;
  const routes=this.#data.connections.filter(e=>!selected||selected.has(e.from)||selected.has(e.to)).map(e=>{
   const lanes=[...(e.people?[{id:"travel.people."+e.id,mode:"people"}]:[]),...(e.horde?[{id:"travel.horde."+e.id,mode:"horde"}]:[]),...(e.food?[{id:"cargo."+e.id,mode:"cargo"}]:[])].map(l=>({...l,summary:w.summary(l.id),food:w.resource(l.id,"food")?.amount??0n}));
   return {...e,condition:w.condition(e.from,"road."+e.id),lanes};
  });return {...this.#token(r),routes};
 }
 ranges({branch="ordinary",region="world",state,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const {after,limit}=this.#page(q),ranges=[];let i=0,more=false;
  for(const x of r.world.ranges(region,state||undefined,"human")){if(i++<after)continue;if(ranges.length===limit){more=true;break}ranges.push(x)}
  return {...this.#token(r),ranges,next:after+ranges.length,complete:!more};
 }
 occurrences({branch="ordinary",region,kind,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const {after,limit}=this.#page(q),w=r.world;if(after>w.eventCount||kind&&!kinds.has(kind))throw Error("Invalid event filter");
  const areas=region?new Set([region,...w.leafIds(region)]):null,occurrences=[];let next=after;
  // Limit work as well as output. Cursor may advance through a sparse page.
  const scan=Math.min(w.eventCount,after+2000);
  for(let i=after;i<scan&&occurrences.length<limit;){const batch=w.events(i,Math.min(128,scan-i));for(const e of batch){i++;next=i;if(kind&&e.kind!==kind)continue;const o=projectOccurrence(e);if(areas&&!o.anchors.some(a=>areas.has(a.region)))continue;occurrences.push(brief(o));if(occurrences.length===limit)break}}
  return {...this.#token(r),occurrences,next,complete:next===w.eventCount};
 }
 occurrence({branch="ordinary",eventId,...q}){const r=this.#read(branch);this.#pin(r,q);const id=integer(eventId,"event",1);return {...this.#token(r),occurrence:r.history.occurrence(id),causal:r.history.causalTrace({eventId:id,limit:30}).nodes.map(brief)}}
 realization({branch="ordinary",id,before,limit=32,...q}={}){
  const r=this.#read(branch);this.#pin(r,q);
  if(before!==undefined&&(q.generation===undefined||q.revision===undefined))throw Error("Realization history continuation requires a pinned snapshot");
  return {...this.#token(r),context:buildRealization(r,this.#data,ordinal(id),{before:before===undefined?undefined:integer(before,"history cursor"),limit:integer(limit,"history limit",1,100),households:this.#households(r.world)})};
 }
 // Trusted in-process adapter boundary only; deliberately not a browser
 // mutation endpoint. Inspector generations must match after reset/restore.
 retainRealization({branch="ordinary",generation,request}={}){
  const r=this.#read(branch);if(generation===undefined||integer(generation,"generation")!==this.#generation)throw Error("Stale realization generation");
  return retainContinuity(r,request);
 }
 citizenHistory({branch="ordinary",...q}={}){
  const r=this.#read(branch);this.#pin(r,q);
  let h=this.#citizenHistory.get(r.world);
  if(!h){h=new CitizenHistory({world:r.world,ledger:this.#economyConfig?this.#ledger(r.world):null,households:this.#households(r.world),branch,contextPolicy:this.#contextPolicy});this.#citizenHistory.set(r.world,h)}
  return inspectCitizenHistory(h,this.#token(r),q);
 }
 decisionExplanation({branch="ordinary",...q}={}){
  const r=this.#read(branch);this.#pin(r,q);
  let h=this.#citizenHistory.get(r.world);
  if(!h){h=new CitizenHistory({world:r.world,ledger:this.#economyConfig?this.#ledger(r.world):null,households:this.#households(r.world),branch,contextPolicy:this.#contextPolicy});this.#citizenHistory.set(r.world,h)}
  return inspectDecisionExplanation(h,this.#token(r),q);
 }
 citizen({branch="ordinary",id,...q}){
  const r=this.#read(branch);this.#pin(r,q);const n=ordinal(id),entity=r.world.locate(n),{after,limit}=this.#page(q);if(after>r.world.eventCount)throw Error("Invalid citizen cursor");
  const events=[];let next=after;const scan=Math.min(r.world.eventCount,after+2000);
  for(let i=after;i<scan&&events.length<limit;){for(const e of r.world.events(i,Math.min(128,scan-i))){i++;next=i;const o=projectOccurrence(e),roles=o.roles.filter(role=>role.ranges.some(x=>contains(x,n)));if(!roles.length)continue;events.push({...brief(o),roles:roles.map(x=>({key:x.key,region:x.region}))});if(events.length===limit)break}}
  const groups=this.#groups().filter(g=>r.world.groupRanges(g,{region:entity.region}).some(x=>contains(x,n)));
  // Bounded newest-first lookup, independent of the forward history page.
  let recent=null;const floor=Math.max(0,r.world.eventCount-2000);
  for(let end=r.world.eventCount;end>floor&&!recent;){const start=Math.max(floor,end-128),batch=r.world.events(start,end-start);end=start;
   for(let i=batch.length-1;i>=0;i--){const o=projectOccurrence(batch[i]),roles=o.roles.filter(role=>role.ranges.some(x=>contains(x,n)));if(roles.length){recent={...brief(o),roles:roles.map(x=>({key:x.key,region:x.region}))};break}}
  }
  const local=(this.#data.localActivity??[]).map(c=>({city:c.city,home:c.homes.find(h=>groups.includes(homeGroup(c,h)))??null,assignments:c.places.flatMap(p=>["staff","visitor"].filter(role=>groups.includes(assignmentGroup(c,p,role))).map(role=>({place:p.id,purpose:p.purpose,role}))),place:c.places.find(p=>p.id===entity.region||p.lane===entity.region)??null})).find(x=>x.home||x.assignments.length||x.place)??null;
  const transit=this.#data.connections.find(x=>["travel.people."+x.id,"travel.horde."+x.id].includes(entity.region));
  const config=(this.#data.localActivity??[]).find(c=>c.city===local?.city),ledger=this.#temporal(r,config),temporal=ledger?config.coordination.temporal.fields.map(f=>({id:f.id,...ledger.measure(f.id,[{start:n,end:n+1n}],r.world.time)})):null;
  const affiliations=config?.coordination?.organizations?config.places.filter(p=>r.world.groupMembers(assignmentGroup(config,p,"staff")).some(x=>contains(x,n))).map(p=>({facility:p.id,organization:operator(config,p)?.id??null})).filter(x=>x.organization):null;
  const authority=authoritySnapshot(r.world,config,assignmentGroup)?.flatMap(x=>x.holders.filter(h=>h.id===n).map(h=>({organization:x.organization,role:x.role,facility:x.facility,permissions:x.permissions,available:h.available})))??null;
  const social=(this.#data.localActivity??[]).filter(c=>c.coordination?.social).map(c=>({city:c.city,...this.#social(r,c).person(n)})).filter(x=>x.contacts.length||x.reports.length);
  const associations=(this.#data.localActivity??[]).flatMap(c=>associationSnapshot(r.world,c)??[]).filter(g=>g.members.some(x=>contains(x,n))).map(({id,name,purpose,status,foundingEvent,lastEvent})=>({id,name,purpose,status,foundingEvent,lastEvent}));
  return {...this.#token(r),entity,groups,local,temporal,affiliations,authority,social,associations,household:this.#households(r.world).locate(n),events,next,complete:next===r.world.eventCount,recent,recentSearchComplete:!!recent||floor===0,transit:transit?{id:transit.id,from:transit.from,to:transit.to}:null};
 }
 residue({branch="ordinary",region,site,kind,mode="available",...q}={}){
  const r=this.#read(branch);this.#pin(r,q);const {after,limit}=this.#page(q);if(!["available","historical"].includes(mode)||after>0&&q.revision===undefined)throw Error("Invalid or unpinned residue page");
  const args={region:region||undefined,site:site||undefined,kind:kind||undefined,after,limit};
  return {...this.#token(r),...(mode==="available"?r.history.available({...args,expectedRevision:q.revision===undefined?undefined:integer(q.revision,"revision")}):r.history.discover(args))};
 }
 trace({branch="ordinary",region,site,id,...q}){const r=this.#read(branch);this.#pin(r,q);return {...this.#token(r),...r.history.trace({region:region||undefined,site:site||undefined,id})}}
 compare({region="world"}={}){
  const a=this.#read("ordinary"),b=this.#read("knox"),x=a.world.summary(region),y=b.world.summary(region),states=[...new Set([...Object.keys(x.counts),...Object.keys(y.counts)])];
  return {generation:this.#generation,region,aligned:a.world.time===b.world.time,ordinary:{time:a.world.time,summary:x},knox:{time:b.world.time,summary:y},delta:Object.fromEntries(states.map(s=>[s,(y.counts[s]??0n)-(x.counts[s]??0n)])),prefix:b.status().parent};
 }
 #capture(){return {format:"simulator-inspector",version:1,dataset:this.#data.id,horizon:this.#horizon,...(this.#economyConfig?{economy:this.#economyConfig}:{}),...(this.#contextPolicy?{contextPolicy:this.#contextPolicy}:{}),runs:[...this.#runs].map(([id,r])=>{this.#read(id);return [id,r.checkpoint()]})}}
 export(){return encodeCheckpoint(this.#capture())}
 restore(encoded){
  const cp=decodeCheckpoint(encoded);if(cp.format!=="simulator-inspector"||cp.version!==1||cp.dataset!==this.#data.id||!Array.isArray(cp.runs)||cp.runs.length<1||cp.runs.length>2)throw Error("Invalid inspector checkpoint");
  if(encodeCheckpoint(cp.economy??null)!==encodeCheckpoint(this.#economyConfig))throw Error("Economic checkpoint profile mismatch");
  if(encodeCheckpoint(cp.contextPolicy??null)!==encodeCheckpoint(this.#contextPolicy))throw Error("Citizen context checkpoint policy mismatch");
  const h=integer(cp.horizon,"checkpoint horizon",1,10000);const runs=new Map();for(const [id,c] of cp.runs){if(!["ordinary","knox"].includes(id)||runs.has(id)||c.branch!==id)throw Error("Invalid checkpoint branch");const r=HistoricalRun.restore({registry:this.#registry,checkpoint:c});if(!settled(r)||r.world.time>BigInt(h)||c.stages.at(-1).at!==BigInt(h))throw Error("Invalid checkpoint boundary");runs.set(id,r)}
  if(!runs.has("ordinary")||runs.has("knox")&&runs.get("knox").status().parent?.branch!=="ordinary")throw Error("Invalid checkpoint lineage");
  if(this.#economyConfig)for(const r of runs.values())this.#ledger(r.world).stats();
  this.#horizon=h;this.#activity.clear();this.#runs=runs;this.#metrics=new Map([...runs.keys()].map(id=>[id,perf()]));this.#generation++;return this.status();
 }
 mark(name){if(typeof name!=="string"||!name.trim()||name.length>80||this.#marks.has(name)||this.#marks.size>=8)throw Error("Invalid or duplicate mark (maximum eight)");const encoded=this.export();this.#marks.set(name,{encoded,branches:[...this.#runs].map(([branch,r])=>({branch,time:r.world.time}))});return this.status()}
 rewind(name){const m=this.#marks.get(name);if(!m)throw Error("Unknown mark");return this.restore(m.encoded)}
}
export {SimulatorInspector};
