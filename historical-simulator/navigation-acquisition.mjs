// A route cue names a question. It conveys no observer, answer or access.
// Only a selected root may inspect the connection or prepare a question.
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {observeAction,navigationObservationCapability} from "./reference-navigation-action.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
import {prepareNavigationQuestion,projectInformationPayload,requestMeaning,navigationQuestionSchema,informationSchema} from "./information-payload.mjs";
import {recalledNavigationBelief} from "./navigation-memory.mjs";
import {navigationBeliefPredicate,firsthandNavigationBelief,reportedNavigationBelief} from "./navigation-beliefs.mjs";
import {navigationCredibilityDomain,navigationCredibilityComparison} from "./navigation-credibility.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";
import {createScheduledNavigationTrust} from "./navigation-trust-choice.mjs";
import {replayLocalExpressionDecision} from "./local-expression-choice.mjs";
import {createNavigationInquiryEpisode} from "./navigation-inquiry.mjs";
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {createDestinationSurveyOptions} from "./destination-travel.mjs";

const inspect="he.navigation.inspect-connection",ask="he.navigation.prepare-inquiry",
 admit="he.cognition.admit-survey",learn="he.cognition.compare-survey",
 speech="cogr.common-person/concept/speak-action",fidelity="reference-exact-person";
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const event=(w,n)=>w.events(n-1,1)[0];
const matches=(x,y)=>x.topologyVersion===y.topologyVersion&&x.edge===y.edge&&x.mode===y.mode;
const scope=(world,actor)=>({world,actor,time:world.time,revision:world.revision,projectionTicks:1});
const survey=(actor,{node,edge,mode})=>({action:observeAction,inputs:{actor,node,edge,mode},fidelity});
const question=(actor,recipient)=>({action:speech,inputs:{actor,recipient,meaning:requestMeaning},fidelity});
function verifiedSurvey(w,actor,id,subject){
 const a=projectSharedAction(w,id)?.evidence,d=event(w,id).evidence.discovery;
 if(a?.action!==observeAction||a.actor!==actor||!a.recognition||!matches(d,subject)||d.node!==subject.node)throw Error("Invalid selected survey");
 return d;
}
function createNavigationAcquisition(scheduler,{id,memory,beliefs,commitments,channels,recallWindow,syncBudget,acquisition}){
 const w=scheduler.world;
 const {runtime,knowledge,exchange,reports,discovery,arrivals,observe,perceiveSubject,attend,appraise,rankedTrust,
  profile,limit=4,maximumPending=256,every=1n,responsePriority=4,destinationExploration=false,homeArrivals=null}=acquisition;
 if(typeof destinationExploration!=="boolean"||["constructor","prototype"].includes(profile)||!commitments?.boundTo(w)||!channels.includes("attention")||!knowledge?.boundTo(w)||!discovery?.boundTo(w)||
    !exchange?.boundTo(w,knowledge)||!reports?.boundTo(w,exchange)||!runtime?.boundTo(w)||
    !runtime.usesNavigationAuthorities?.(knowledge,discovery)||!rankedTrust||
    !Number.isSafeInteger(limit)||limit<1||limit>6||!Number.isSafeInteger(maximumPending)||maximumPending<1||maximumPending>4096||
    typeof every!=="bigint"||every<1n||!Number.isSafeInteger(responsePriority)||responsePriority<4||typeof profile!=="string"||!/^[a-zA-Z][a-zA-Z0-9._:-]{0,63}$/.test(profile)||
    [observe,perceiveSubject,attend,appraise].some(f=>typeof f!=="function"))throw Error("Invalid navigation acquisition binding");
 const rp=reports.configuration(),bp=beliefs.configuration(),topologyVersion=discovery.topologyVersion();
 const trust=createScheduledNavigationTrust({world:w,reports,exchange,rankedTrust}),credibility=rankedTrust.credibility;
 const contracts=runtime.definitions(),enabled=runtime.enabled(),concepts=informationSchema(navigationQuestionSchema,1).concepts;
 const kp=knowledge.configuration(),canSurvey=kp.capabilities.includes(navigationObservationCapability);
 const canAsk=runtime.informationDefinitions().some(d=>d.id===navigationQuestionSchema)&&enabled.includes(speech);
 const compare=trust.configuration.credibility.bindings.find(b=>b.id===navigationCredibilityComparison);
 const reported=bp.sources.find(s=>s.id===reportedNavigationBelief);
 if(encodeCheckpoint(reported?.configuration.reportProfile)!==encodeCheckpoint(rp)||
    rp.topologyVersion!==topologyVersion||!bp.sources.some(s=>s.id===firsthandNavigationBelief&&s.configuration.topologyVersion===topologyVersion)||
    !compare||encodeCheckpoint(compare.configuration.reportProfile)!==encodeCheckpoint(rp)||
    runtime.lifecycleDefinitions().some(x=>[speech,observeAction].includes(x.action)))throw Error("Incompatible navigation acquisition authorities");
 const surveyOptions=destinationExploration||homeArrivals?createDestinationSurveyOptions({world:w,navigation:discovery,homeArrivals}):null;
 const configuration={version:1,profile,...(destinationExploration?{destinationExploration:true}:{}),...(homeArrivals?{homeArrivals:structuredClone(homeArrivals)}:{}),...(arrivals?{arrivals:arrivals.profile}:{}),limit,maximumPending,every,...(responsePriority!==4?{responsePriority}:{}),contracts,enabled,knowledge:{id:kp.id,source:kp.source},trust:trust.configuration};
 const gate=createSemanticOpportunityGate({runtime,observe});
 function perceived(actor,target){
  const value=perceiveSubject({actor,...target,at:w.time,revision:w.revision,id});
  if(typeof value!=="boolean")throw Error("Invalid acquisition subject perception");
  return value;
 }
 const pending=new Map(),holds=new Map(),rule="shared.navigation-acquisition."+id;
 const operations=[
  {id:inspect,version:1,configuration,execute({actor,input}){
   const r=gate.commit(scope(w,actor),survey(actor,input));
   return r.status==="blocked"?{status:"blocked",effect:null}:{status:"observed",effect:r.result.id};
  },verify({actor,input,result}){
   if(result.effect===null)return result.status==="blocked";
   verifiedSurvey(w,actor,result.effect,input);return result.status==="observed";
  }},
  {id:ask,version:1,configuration,execute({actor,input,expectedRevision}){
   if(gate.assess(scope(w,actor),question(actor,input.person),"root").status!=="eligible")return {status:"blocked",effect:null};
   const e=prepareNavigationQuestion({world:w,knowledge,discovery,actor,node:input.node,edge:input.edge,mode:input.mode,perceived:true,expectedRevision});
   return {status:"prepared",effect:e.id};
  },verify({actor,input,result}){
   if(result.effect===null)return result.status==="blocked";
   const q=projectInformationPayload(w,result.effect);
   return result.status==="prepared"&&q.schema===navigationQuestionSchema&&q.actor===actor&&q.values.node===input.node&&matches(q.values,input)&&
    input.person!==actor&&input.witness<result.effect&&knownContact(actor,input,q.at);
  }},
  {id:admit,version:1,configuration,execute({actor,input,expectedRevision}){
   const r=beliefs.ingest({actor,binding:firsthandNavigationBelief,sourceEvent:input.check,expectedRevision});
   return {status:r.status,effect:r.event?.id??null};
  },verify({actor,input,result,at}){
   verifiedSurvey(w,actor,input.check,input);
   if(!recent(input.check,at))return false;
   if(result.effect===null)return ["duplicate-origin","conflicting-origin","superseded-observation","lineage-limit"].includes(result.status);
   const r=event(w,result.effect).evidence.beliefEvidence;
   return result.status==="ingested"&&r?.binding===firsthandNavigationBelief&&r.sourceEvent===input.check&&matches(beliefs.projectIngestion(actor,result.effect).subject,input);
  }},
  {id:learn,version:1,configuration,execute({actor,input,expectedRevision}){
   const r=credibility.learn({actor,binding:navigationCredibilityComparison,report:input.report,check:input.check,expectedRevision});
   return {status:r.status,effect:r.event?.id??null};
  },verify({actor,input,result,at}){
   const d=verifiedSurvey(w,actor,input.check,input),r=projectAcceptedNavigationReport(w,rp,input.report,actor);
   if(input.report>=input.check||!recent(input.check,at)||!comparable(actor,r,d,event(w,input.check).at))return false;
   if(result.effect===null)return result.status==="correlated-or-superseded";
   const e=event(w,result.effect),v=e.evidence.sourceCredibility;
   return result.status==="learned"&&e.activityId==="shared.source-credibility.v1"&&e.assessment&&v?.kind==="learn"&&v.profile===trust.configuration.credibility.id&&
    v.actor===actor&&v.binding===navigationCredibilityComparison&&v.report===input.report&&v.check===input.check&&v.source===r.reporter&&v.origin===r.origin&&
    v.agrees===(r.values.available===d.available)&&e.causes.includes(input.report)&&e.causes.includes(input.check);
  }}
 ];
 function recent(n,at){const t=event(w,n).at;return t<at&&at-t<=recallWindow}
 function comparable(actor,r,d,at){
  return r.attribution==="named"&&r.observer!==actor&&r.reporter!==actor&&r.values.observedAt===at&&matches(r.values,d)&&r.values.node===d.node;
 }
 // A lineage key is an administrative correlation device. Recover the
 // identity through the admitted named source, respecting recall loss.
 function attributed(actor,b){
  if(b.binding===recalledNavigationBelief)return memory.readRecall(actor,b.sourceEvent).content.observer;
  if(b.binding!==reportedNavigationBelief)return null;
  const r=projectAcceptedNavigationReport(w,rp,b.sourceEvent,actor);
  return r.attribution==="named"?r.observer:null;
 }
 function knownContact(actor,input,at){
  const e=event(w,input.witness),signal=e.evidence.localSignal;
  if(arrivals&&e.activityId===arrivals.profile.activity)return arrivals.contact(actor,e,at,input)===input.person;
  if(signal)return e.at===at&&e.activityId==="shared.local-signal.v1"&&signal.profile===exchange.configuration().id&&signal.phase==="interpretation"&&
   signal.information?.status==="understood"&&signal.recipient===actor&&signal.sender===input.person;
  if(e.evidence.typedMemory){
   const r=memory.readRecall(actor,e.id).content;
   return recent(e.id,at)&&matches(r,input)&&[r.reporter,r.observer].includes(input.person);
  }
  const b=e.evidence.beliefEvidence;
  return e.activityId==="shared.belief-evidence.v1"&&b?.profile===bp.id&&b.actor===actor&&b.retained&&
   b.claim.predicate===navigationBeliefPredicate&&matches(b.claim.subject,input)&&attributed(actor,b)===input.person;
 }
 function discover({actor,at,revision,concern,previous},view){
  const subject=concern.cue,offers=[];
  if(runtime.lifecycleDefinitions().some(x=>[speech,observeAction].includes(x.action)))throw Error("Changed navigation acquisition lifecycle");
  if(subject.topologyVersion!==topologyVersion)return offers;
  const belief=beliefs.inspect({actor,predicate:navigationBeliefPredicate,subject,expectedRevision:revision});
  const retained=belief.evidence.filter(e=>e.retained&&e.weight>0n);
  const known=new Map(),add=(person,witness)=>{if(person!==null&&person!==actor&&!known.has(person))known.set(person,witness)};
  // Only the immediately preceding selected survey is available for
  // deliberation. No historical search for unadmitted observations.
  // A survey of a different visible connection is a discovery, not an
  // admission about this concern's original edge.
  if(previous?.operation===inspect&&previous.result.status==="observed"&&recent(previous.result.effect,at)&&
     !(destinationExploration&&previous.selected.startsWith("inspect.alternate."))){
   const check=previous.result.effect,e=event(w,check),d=e.evidence.discovery;
   const input={...subject,node:d.node,check};
   verifiedSurvey(w,actor,check,input);
   const observation={available:d.available,confidence:d.confidence,observedAt:e.at};
   offers.push({id:"admit.survey",operation:admit,input,view:{...view,observation},causes:[check]});
   for(const b of retained){
    if(b.details.kind!=="reported"||b.details.recalled||b.observedAt!==e.at)continue;
    const r=projectAcceptedNavigationReport(w,rp,b.sourceEvent,actor);
    if(!comparable(actor,r,d,e.at))continue;
    offers.push({id:"compare.survey",operation:learn,input:{...input,report:b.sourceEvent},
     view:{...view,observation,reporter:r.reporter,reported:b.value},causes:[check,b.sourceEvent,b.eventId]});break;
   }
  }
  const local=discovery.localSubject({actor,edge:subject.edge,mode:subject.mode,expectedRevision:revision});
  if(!local||!perceived(actor,local)||!knowledge.evidence(actor,{knowledge:concepts}).rows.every(x=>x.known))return offers;
  const target={...subject,node:local.node},boundary=scope(w,actor);
  if(canSurvey&&gate.assess(boundary,survey(actor,target),"root").status==="eligible"){
   offers.push({id:"inspect.route",operation:inspect,input:target,view:{...view,source:{kind:"local",node:target.node}},causes:[]});
  }
  if(!canAsk||pending.has(actor)||pending.size>=maximumPending||!knowledge.inspect(actor,"concept",requestMeaning).known)return offers;
  if(arrivals)add(arrivals.contact(actor,event(w,concern.source),at,subject),concern.source);
  for(const c of reports.currentContacts({actor,expectedRevision:revision,limit:8}))add(c.person,c.witness);
  if(previous?.operation==="he.cognition.recall-navigation"&&previous.result.status==="selected"&&recent(previous.result.effect,at)){
   const r=memory.readRecall(actor,previous.result.effect).content;
   if(matches(r,subject)){add(r.reporter,previous.result.effect);add(r.observer,previous.result.effect)}
  }
  const named=new Set();
  for(const b of retained){
   if(b.details.kind!=="reported")continue;
   const observer=attributed(actor,event(w,b.eventId).evidence.beliefEvidence);
   if(observer!==null){named.add(observer);add(observer,b.eventId)}
  }
  let count=0;
  for(const [person,witness] of known){
   if(gate.assess(boundary,question(actor,person),"root").status!=="eligible")continue;
   const {score,samples,last}=credibility.inspect({actor,source:person,domain:navigationCredibilityDomain,expectedRevision:revision});
   const source={kind:"person",person,credibility:{score,samples},alreadyAttributed:named.has(person)};
   offers.push({id:"ask."+count++,operation:ask,input:{...target,person,witness},view:{...view,source},causes:last===null?[witness]:[witness,last]});
   if(count===limit)break;
  }
  return offers;
 }

 // A small extra set of candidate surveys can compete with ordinary
 // inspection, recall, inquiry, or physical work. No novel route is
 // projected as usable and no observation is performed here.
 function explore({actor,revision,concern},view,maximum){
  if(!surveyOptions||!canSurvey||maximum<1||!knowledge.evidence(actor,{knowledge:concepts}).rows.every(x=>x.known))return [];
  const targets=surveyOptions({actor,source:concern.source,subject:concern.cue,revision,limit:Math.min(2,maximum)}),offers=[];
  for(const target of targets){
   if(!perceived(actor,target)||gate.assess(scope(w,actor),survey(actor,target),"root").status!=="eligible")continue;
   const {node,...subject}=target,b=beliefs.inspect({actor,predicate:navigationBeliefPredicate,subject,expectedRevision:revision});
   offers.push({id:"inspect.alternate."+offers.length,operation:inspect,input:target,
    view:{...view,subject,belief:{status:b.status,value:b.value,scores:b.scores},source:{kind:"local-unknown",node}},
    causes:b.evidence.map(e=>e.eventId)});
  }
  return offers;
 }

 // One explicit continuation per asker. Reuse the scheduled inquiry
 // machine; registering a rule per encountered person would be unbounded.
 const key=actor=>"ask."+actor,release=actor=>"release."+actor;
 // Requests share their selected concern reservation. In a daily schedule,
 // a reply may be delivered after independently selected activities start.
 const phasePriority=phase=>phase==="response"?responsePriority:4;
 const schedule=(actor,at)=>scheduler.schedule(rule,{key:key(actor),at,priority:phasePriority(pending.get(actor).machine.api.state().phase),payload:{actor}});
 const reservation=actor=>commitments.channelCommitment(actor,rule);
 function reserve(actor){
  if(!commitments.acquireChannels(actor,rule,1n,["attention"]))return false;
  const due=w.time+1n;holds.set(actor,due);
  scheduler.schedule(rule,{key:release(actor),at:due,priority:0,payload:{actor}});
  return true;
 }
 const policy={...rankedTrust,trustFractions:trust.configuration.trustFractions};
 function episode(actor,decision){
  const e=event(w,decision),d=e.evidence?.cognitiveChoice;
  if(d?.profile!==id||d.actor!==actor||d.selectedOperation!==ask||d.result?.status!=="prepared")throw Error("Invalid inquiry selection");
  const o=d.offers.find(x=>x.id===d.decision.selected),{person,node,edge,mode,witness}=o.input;
  if(!o.causes.includes(witness)||o.operation!==ask)throw Error("Missing inquiry contact witness");
  const machine=createNavigationInquiryEpisode(scheduler,{runtime,knowledge,exchange,discovery,reports,
   id:id+".ask."+decision,asker:actor,respondent:person,node,edge,mode,firstAt:e.at,every,seed:false,syncBudget,
   appraisalProfile:profile,appraise,observe,perceiveSubject,rankedTrust:policy,
   attend:x=>{
    if(!commitments.canAcquireChannels(x.actor,rule,1n,["attention"]))return false;
    const attentive=attend(x);
    if(typeof attentive!=="boolean")throw Error("Invalid acquisition attention");
    return attentive&&reserve(x.actor);
   }},d.result.effect);
  return {actor,decision,person,machine};
 }
 function start({actor,decision,operation,result}){
  if(operation!==ask||result.status!=="prepared")return;
  if(pending.has(actor)||pending.size>=maximumPending)throw Error("Inquiry capacity changed");
  pending.set(actor,episode(actor,decision));schedule(actor,w.time);
 }
 function install(replay){
  const pin=encodeCheckpoint({configuration,knowledge:kp,discovery:discovery.configuration(),syncBudget,recallWindow});
  const rows=()=>[...pending.values()].sort((a,b)=>cmp(a.actor,b.actor)).map(({actor,decision,machine})=>({actor,decision,state:machine.api.state()}));
  const saveState=()=>({pin,rows:rows(),holds:[...holds].sort(([a],[b])=>cmp(a,b))});
  scheduler.register({id:rule,saveState,loadState:s=>{
   if(s?.pin!==pin||!Array.isArray(s.rows)||s.rows.length>maximumPending||!Array.isArray(s.holds))throw Error("Incompatible acquisition checkpoint");
   for(const [actor,due] of s.holds){
    const c=reservation(actor);
    if(!c||holds.has(actor)||c.expectedUntil!==due||due<w.time||c.startedAt+1n!==due||c.channels.length!==1||c.channels[0]!=="attention")throw Error("Invalid inquiry reservation");
    holds.set(actor,due);
   }
   for(const {actor,decision,state} of s.rows){
    replay(decision);
    const row=episode(actor,decision),first=event(w,decision).at,phase=["request","response","appraisal"].indexOf(state.phase);
    if(pending.has(actor)||phase<0||state.nextAt!==first+BigInt(phase)*every||state.appraisal!==null||
       (phase===0&&(state.request!==null||state.lastDecision!==null))||
       (phase<2&&(state.response!==null||state.responseInterpretation!==null||state.payload!==null))||
       (phase>0&&(!state.request||!state.requestInterpretation||!state.lastDecision)))throw Error("Invalid pending inquiry");
    row.machine.restore(state);
    if(phase===0){
     if(commitments.channelCommitment(actor,"shared.cognitive-concerns."+id)?.startedAt!==first)throw Error("Missing question commitment");
    }else{
     const last=replayLocalExpressionDecision(w,state.lastDecision);
     if(last.topic!==row.machine.id||last.expression!==(phase===1?state.request:state.response)||
        event(w,state.request).at!==first||state.request<=decision||
        event(w,state.requestInterpretation).evidence.localSignal.information?.status!=="understood"||
        phase===2&&(event(w,state.response).at!==first+every||
         !event(w,state.response).causes.includes(state.requestInterpretation)||
         event(w,state.responseInterpretation).evidence.localSignal.information?.status!=="understood"))throw Error("Invalid inquiry continuation history");
    }
    pending.set(actor,row);
   }
  },execute({activation,time}){
   const {actor}=activation.payload;
   if(activation.key===release(actor)){
    if(holds.get(actor)!==time||!commitments.releaseChannels(actor,rule))throw Error("Invalid inquiry release");
    holds.delete(actor);return;
   }
   const row=pending.get(actor),before=row?.machine.api.state();
   if(activation.key!==key(actor)||before?.nextAt!==time||activation.priority!==phasePriority(before.phase))throw Error("Invalid pending inquiry activation");
   if(!row.machine.ready()){schedule(actor,time);return}
   // The request uses the same attention reservation as its selected
   // preparation. Response and appraisal have their own actor boundaries.
   if(before.phase==="request"){
    if(commitments.channelCommitment(actor,"shared.cognitive-concerns."+id)?.startedAt!==time)throw Error("Missing question commitment");
   }else if(!reserve(before.phase==="response"?row.person:actor)){
    pending.delete(actor);return;
   }
   row.machine.advance();
   const next=row.machine.api.state();
   if(next.phase==="done")pending.delete(actor);
   else schedule(actor,next.nextAt);
  }});
  return rows;
 }
 function prepare(){
  return [knowledge,discovery,exchange,reports,credibility].every(p=>p.sync({budget:syncBudget}).complete);
 }
 return {operations,prepare,discover,explore,start,install};
}
export {createNavigationAcquisition};

// Optional reference appraisal. All quantities are hypotheses on a million
// point scale. No engine condition, memory contents or answer probability
// from another person is available here. The individual ranker adjudicates.
function navigationInformationAppraisal({inspection=850000n,recall=300000n,repeatSource=300000n,
 evaluation=150000n,comparison=250000n,effortWeight=0.25,repeatInspection=1000000n,exploration=0n,objectiveDeferral=0n,objectiveAbandonment=0n,objectiveReliefWeight=1,objectiveReadoption=0n,objectiveOpportunityWeight=1}={}){
 const U=1000000n;
 if([inspection,recall,repeatSource,evaluation,comparison,repeatInspection,exploration,objectiveDeferral,objectiveAbandonment,objectiveReadoption].some(v=>typeof v!=="bigint"||v<0n||v>U)||
    !Number.isFinite(effortWeight)||effortWeight<0||effortWeight>1||!Number.isFinite(objectiveReliefWeight)||objectiveReliefWeight<0||!Number.isFinite(objectiveOpportunityWeight)||objectiveOpportunityWeight<0)throw Error("Invalid information valuation");
 const configuration={version:1,inspection,recall,repeatSource,evaluation,comparison,effortWeight,...(repeatInspection!==U?{repeatInspection}:{}),...(exploration!==0n?{exploration}:{}),...(objectiveDeferral!==0n||objectiveAbandonment!==0n?{objectiveDeferral,objectiveAbandonment,objectiveReliefWeight}:{}),...(objectiveReadoption!==0n?{objectiveReadoption,objectiveOpportunityWeight}:{})};
 function appraise({alternatives,effort,sharedReserve=false}){
  const forces=[{id:"uncertainty",metric:"information",unit:"ratio",channel:"information",lower:1,scale:1}];
  const metrics={information:{quantity:"information",unit:"ratio",scale:U}},channelWeights={information:1};
  if(effort&&!sharedReserve&&effortWeight>0){
   metrics.reserve={quantity:"effort",unit:"ratio",scale:effort.capacity};
   forces.push({id:"conserve",metric:"reserve",unit:"ratio",channel:"reserve",lower:1,scale:1});
   channelWeights.reserve=effortWeight;
  }
  const objective=objectiveDeferral>0n||objectiveAbandonment>0n;
  if(objective){metrics.objectiveRelief={quantity:"objectiveRelief",unit:"ratio",scale:U};forces.push({id:"objective-relief",metric:"objectiveRelief",unit:"ratio",channel:"objective-relief",lower:1,scale:1});channelWeights["objective-relief"]=objectiveReliefWeight;}
  const opportunity=objectiveReadoption>0n;
  if(opportunity){metrics.objectiveOpportunity={quantity:"objectiveOpportunity",unit:"ratio",scale:U};forces.push({id:"objective-opportunity",metric:"objectiveOpportunity",unit:"ratio",channel:"objective-opportunity",lower:1,scale:1});channelWeights["objective-opportunity"]=objectiveOpportunityWeight;}
  const motivation={version:1,id:"navigation.information",forces,activation:[{force:"uncertainty",above:0},...(objective?[{force:"objective-relief",above:0}]:[]),...(opportunity?[{force:"objective-opportunity",above:0}]:[])],tradeoff:{channelWeights}};
  // A still available observation reduces the expected value of checking
  // exactly the same approach again. This never admits an observation.
  const recent=alternatives.filter(o=>o.operation===admit).map(o=>o.view.alternative.subject);
  const candidates=alternatives.map(({id,operation,view})=>{
   const {belief,source,observation,recall:remembered}=view.alternative;
   const margin=belief.scores[0].support-belief.scores[1].support;
   const gap=U-margin;
   let benefit=0n;
   if(operation===inspect&&source?.kind==="local-unknown")benefit=gap*exploration/U;
   else if(operation===inspect)benefit=gap*inspection/U*(recent.some(s=>matches(s,view.alternative.subject))?repeatInspection:U)/U;
   else if(operation===ask)benefit=gap*source.credibility.score/U*(source.alreadyAttributed?repeatSource:U)/U;
   else if(operation===admit)benefit=gap*observation.confidence/U;
   else if(operation===learn)benefit=comparison;
   else if(remembered)benefit=gap*remembered.confidence/U;
   else if(operation==="he.cognition.recall-navigation")benefit=gap*recall/U;
   else if(operation==="he.cognition.evaluate-navigation")benefit=margin*evaluation/U;
   const relief=operation==="he.cognition.defer-destination"?objectiveDeferral:operation==="he.cognition.abandon-destination"?objectiveAbandonment:0n;
   return {id,costs:{},delta:{information:benefit,...(objective?{objectiveRelief:relief}:{}),...(opportunity?{objectiveOpportunity:operation==="he.cognition.readopt-destination"?objectiveReadoption:0n}:{})}};
  });
  return {initial:{information:0n,...(objective?{objectiveRelief:0n}:{}),...(opportunity?{objectiveOpportunity:0n}:{})},metrics,resources:[],motivation,limits:{horizonTicks:1,discountTicks:1,maxDepth:1,maxNodes:64},candidates};
 }
 return {appraise,configuration};
}
export {navigationInformationAppraisal};
