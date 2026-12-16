import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {installPhysicalProduction} from "./production-activation.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {createReferenceActionRuntime,installPinnedReferenceActions} from "./reference-shared-actions.mjs";
import {LocalSemanticExchange,installLocalSemanticExchange,perceptionCapability} from "./local-semantic-exchange.mjs";
import {observeAction,navigationObservationCapability} from "./reference-navigation-action.mjs";
import {NavigationDiscovery} from "./navigation-discovery.mjs";
import {NavigationGraph} from "./navigation.mjs";
import {commitRouteDecision,explainRouteDecision} from "./route-decision-history.mjs";
import {buildCoverageInventory} from "./semantic-coverage.mjs";
import {GuidedNavigation} from "./navigation-knowledge.mjs";
import {PerceivedNavigation} from "./perceived-navigation.mjs";
import {informationSchemas,reportMeaning,navigationReportSchema,navigationQuestionSchema,prepareNavigationQuestion,prepareNavigationReport,prepareNavigationRelay,navigationReportLineage,projectInformationPayload} from "./information-payload.mjs";
import {installNavigationRelay} from "./navigation-relay.mjs";
import {installNavigationInquiry} from "./navigation-inquiry.mjs";
import {createNavigationBeliefs,installNavigationBeliefs,navigationBeliefPredicate,firsthandNavigationBelief,reportedNavigationBelief,navigationBeliefSource} from "./navigation-beliefs.mjs";
import {chooseNavigationReportTrust,replayNavigationReportTrust} from "./navigation-trust-choice.mjs";
import {installNavigationConcerns} from "./navigation-concerns.mjs";
import {installNavigationIntake} from "./navigation-intake.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installNavigationCognition} from "./navigation-cognition.mjs";
import {createNavigationMemory,navigationReportMemory,recalledNavigationBelief} from "./navigation-memory.mjs";
import {createNavigationCredibility,navigationCredibilityComparison,navigationCredibilityDomain} from "./navigation-credibility.mjs";
import {routeAvailabilityAssessments} from "./navigation-property.mjs";
import {NavigationReports,installNavigationReports} from "./navigation-reports.mjs";
import {projectSharedAction,verifySharedActionRecognition} from "./shared-semantic-evidence.mjs";
import {createLocalExpressionChoice,replayLocalExpressionDecision} from "./local-expression-choice.mjs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8")),source=read("./corpus/cogr-source.v1.json"),lock=read("./corpus/cogr-lock.v1.json"),corpus=resolveCorpus(source);
const U=1000000n,speech="cogr.common-person/concept/speak-action",request="cogr.common-communication/concept/request",refusal="cogr.common-communication/concept/refusal",cap="communication.speak_local",concepts=informationSchemas()[0].concepts;
const nodes=["a","b","c"].map(id=>({id,region:id})),graph={version:1,id:"report-topology",scopes:[{id:"root",parent:null,kind:"region"}],nodes:nodes.map(n=>({id:n.id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["ac","a","c"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:3n,capacity:10n,modes:["walk"],requires:[]}))};
const candidates=graph.edges.map(e=>({edge:e.id,visible:true,pathKind:"established",effort:0n,risk:0n,confidence:U,condition:e.id==="ab"?{region:"a",id:"open"}:null,engineering:null}));
const profile=(understands=true)=>({id:"report.knowledge",capabilities:[cap,perceptionCapability],cohorts:[{id:"reporter",ranges:[{start:0n,end:1n}],knowledge:[speech,reportMeaning,request,refusal,...concepts],capabilities:[cap,perceptionCapability]},{id:"recipient",ranges:[{start:1n,end:2n}],knowledge:[speech,reportMeaning,request,refusal,...(understands?concepts:[])],capabilities:[cap,perceptionCapability]}]});
function makeWorld(){const world=new MacroWorld({id:"navigation-reports",count:3n,initialState:"susceptible"});world.partition("world",nodes.map(n=>({id:n.id,count:n.id==="a"?3n:0n})));world.defineCondition({region:"a",id:"open",value:true});return world}
function fixture({world=makeWorld(),understands=true,maximumAge=10n,minimumConfidence=500000n,informationReports=true,thirdActor=false,credentialed=false,credibilityProfile=null}={}){
 const base=profile(understands);
 if(thirdActor)base.cohorts.push({id:"third",ranges:[{start:2n,end:3n}],knowledge:[speech,reportMeaning,request,refusal,...concepts],capabilities:[cap,perceptionCapability]});
 if(credentialed){
  base.capabilities.push(navigationObservationCapability);
  base.cohorts[1].knowledge.push(observeAction);base.cohorts[1].capabilities.push(navigationObservationCapability);
 }
 const knowledge=new ActorSemanticKnowledge({world,corpus,...base}),discovery=new NavigationDiscovery({world,globalGraph:graph,topologyVersion:"v1",nodes,candidates});
 const {runtime}=createReferenceActionRuntime({world,corpus,actorKnowledge:knowledge,speechProjectionTicks:1,informationReports,...(credentialed?{discovery}:{})});
 const exchange=new LocalSemanticExchange({world,corpus,actorKnowledge:knowledge,informationReports:true});
 const reports=new NavigationReports({world,knowledge,exchange,topologyVersion:"v1",maximumAge,minimumConfidence,credibilityProfile});
 return {world,knowledge,discovery,runtime,exchange,reports};
}
const sync=f=>{for(const p of [f.knowledge,f.discovery,f.exchange,f.reports])while(!p.sync({budget:8}).complete){}};
const current=f=>({expectedRevision:f.world.revision});
const survey=(f,edge="ab",actor=0n)=>{sync(f);return f.discovery.observe({actor,node:"a",edge,mode:"walk",...current(f)})};
const prepare=(f,edge="ab",actor=0n)=>{sync(f);return prepareNavigationReport({world:f.world,knowledge:f.knowledge,discovery:f.discovery,actor,edge,mode:"walk",...current(f)})};
const req=(actor=0n,recipient=1n)=>({action:speech,inputs:{actor,recipient,meaning:reportMeaning},fidelity:"reference-exact-person",projectionTicks:1,perceived:true,permission:true});
const boundary=f=>({world:f.world,time:f.world.time,...current(f),selected:true,admitted:true});
const speak=(f,p)=>{sync(f);return f.runtime.dispatch(req(),{...boundary(f),contextEvents:[p.id]})};
const tx=(f,e)=>{sync(f);return f.exchange.transmit({expression:e.id,...current(f)})};
const expose=(f,e)=>{sync(f);return f.exchange.expose({expression:e.id,actor:1n,...current(f)})};
const perceive=(f,e,attentive=true)=>{sync(f);return f.exchange.perceive({expression:e.id,actor:1n,attentive,...current(f)})};
const interpret=(f,e)=>{sync(f);return f.exchange.interpret({expression:e.id,actor:1n,...current(f)})};
const deliver=(f,e)=>{tx(f,e);expose(f,e);perceive(f,e);return interpret(f,e)};
const appraise=(f,e,trust=U,selected=true,actor=1n)=>{sync(f);return f.reports.appraise({actor,expression:e.id,trust,selected,...current(f)})};
const guidance=(f,actor=1n)=>{sync(f);return f.reports.guidanceSources({actor,mode:"walk",...current(f)}).sources};
const choose=(f,actor=1n,known=[])=>new GuidedNavigation({navigation:new PerceivedNavigation({knownGraph:graph})}).choose({actor,at:f.world.time,revision:f.world.revision,from:"a",to:"b",mode:"walk",guidance:{seed:"report-seed",world:f.world.id,attempt:"trip",known,sources:guidance(f,actor),dependencies:[],abilities:{orientation:U,comprehension:U,localization:U,attention:U}}});
test("typed report preparation requires sender's actual observation and schema recognition",()=>{
 const f=fixture();assert.throws(()=>prepare(f),/No actor-owned/);const seen=survey(f);assert.throws(()=>prepare(f,"ab",1n),/No actor-owned/);
 const payload=prepare(f),p=projectInformationPayload(f.world,payload.id);assert.equal(p.schema,navigationReportSchema);assert.equal(p.sourceEvent,seen.id);assert.equal(p.values.available,true);assert.equal(p.values.observedAt,0n);
 assert.deepEqual(payload.causes,[seen.id]);sync(f);
 assert.equal(f.runtime.inspect(req()).status,"invalid-report-payload");
 assert.equal(f.runtime.inspect({...req(1n,0n),contextEvents:[payload.id]}).status,"invalid-report-payload");
 assert.throws(()=>f.runtime.dispatch(req(),boundary(f)),/invalid-report-payload/);
 assert.equal(f.runtime.inspect({...req(),contextEvents:[payload.id]}).status,"eligible");
 f.knowledge.change({actor:0n,kind:"concept",id:concepts[0],known:false,...current(f)});sync(f);
 assert.equal(f.runtime.inspect({...req(),contextEvents:[payload.id]}).status,"unknown-to-actor");assert.throws(()=>prepare(f),/Unrecognized information schema concept/);
 const g=fixture({informationReports:false});const observation=survey(g),p2=prepare(g);sync(g);
 assert.equal(g.runtime.inspect({...req(),contextEvents:[p2.id]}).status,"unsupported-concept");assert.ok(observation.id<p2.id);
 const configured=buildCoverageInventory({corpus,actionRuntime:f.runtime}),legacy=buildCoverageInventory({corpus,actionRuntime:g.runtime});assert.equal(configured.summary.informationSchemas,2);assert.equal(legacy.summary.informationSchemas,0);assert.ok(configured.informationSchemas.every(s=>s.witnessed===null));
});
test("report content is visible only to the successfully interpreting recipient, not to exposure or bystanders",()=>{
 const f=fixture(),seen=survey(f),p=prepare(f),e=speak(f,p);assert.ok(e.causes.includes(p.id));assert.equal(projectSharedAction(f.world,e.id).evidence.parameters.meaning,reportMeaning);
 sync(f);assert.equal(f.exchange.read(1n,e.id),null);tx(f,e);expose(f,e);sync(f);
 assert.equal(f.exchange.read(1n,e.id).information,undefined);assert.throws(()=>appraise(f,e),/not understood/);assert.equal(perceive(f,e,false),null);
 perceive(f,e);sync(f);assert.equal(f.exchange.read(1n,e.id).information,undefined);
 const i=interpret(f,e);sync(f);const view=f.exchange.read(1n,e.id);assert.equal(view.information.status,"understood");assert.equal(view.information.report.values.observedAt,seen.at);assert.equal(view.information.report.reporter,0n);assert.ok(i.causes.includes(p.id));assert.equal(f.exchange.read(2n,e.id),null);assert.deepEqual(guidance(f),[]);
 assert.throws(()=>appraise(f,e,U,true,2n),/not understood/);
 const g=fixture({understands:false});survey(g);const b=speak(g,prepare(g));deliver(g,b);sync(g);const x=g.exchange.read(1n,b.id);
 assert.equal(x.meaning,reportMeaning);assert.equal(x.information.status,"unrecognized-content");assert.equal(x.information.report,null);assert.throws(()=>appraise(g,b),/not understood/);
});
test("accepted report can guide a route but never creates firsthand discovery or freshens a stale observation",()=>{
 const f=fixture();survey(f);f.world.advanceLifecycle(1n);f.world.setCondition({region:"a",id:"open",value:false,reason:"Route closed after survey"});
 const p=prepare(f),e=speak(f,p);deliver(f,e);assert.equal(choose(f).status,"unreachable");
 const a=appraise(f,e);assert.equal(a.evidence.navigationReport.status,"accepted");assert.equal(a.evidence.navigationReport.age,1n);
 const route=choose(f);assert.equal(route.status,"found");assert.equal(route.knowledgeStatus,"assisted-route");assert.deepEqual(route.nodes,["a","b"]);assert.equal(route.guidance.observations[0].observedAt,0n);assert.ok(route.sourceEvents.includes(a.id));
 assert.equal(f.discovery.knownObservation(1n,{edge:"ab",mode:"walk"}),null);assert.deepEqual(guidance(f,2n),[]);
 const physical=new NavigationGraph(graph).plan({from:"a",to:"b",mode:"walk",snapshot:f.discovery.physicalSnapshot({expectedRevision:f.world.revision})});assert.equal(physical.status,"unreachable");
 assert.throws(()=>appraise(f,e),/already appraised/);
 f.world.advanceLifecycle(11n);assert.equal(choose(f).status,"unreachable");sync(f);assert.equal(f.reports.inspect(1n,e.id).status,"accepted");
});
test("recipient can decline, discount or reject stale reports; independent observations remain distinct",()=>{
 const f=fixture();survey(f);const e=speak(f,prepare(f));deliver(f,e);assert.equal(appraise(f,e,U,false).evidence.navigationReport.status,"declined");assert.deepEqual(guidance(f),[]);
 const a=speak(f,prepare(f));deliver(f,a);assert.equal(appraise(f,a,100000n).evidence.navigationReport.status,"insufficient-confidence");assert.deepEqual(guidance(f),[]);
 const b=speak(f,prepare(f));deliver(f,b);f.world.advanceLifecycle(11n);assert.equal(appraise(f,b).evidence.navigationReport.status,"stale");assert.deepEqual(guidance(f),[]);
 const self=survey(f,"ab",1n);assert.equal(choose(f,1n,f.discovery.knowledge(1n,{mode:"walk"})).knowledgeStatus,"independently-known-route");assert.ok(self.id>b.id);
});
test("new conflicting observations preserve original reports and planner selects by actual observation time",()=>{
 const f=fixture();survey(f);const e=speak(f,prepare(f));deliver(f,e);const old=appraise(f,e);
 f.world.advanceLifecycle(1n);f.world.setCondition({region:"a",id:"open",value:false,reason:"Road closure"});survey(f);const b=speak(f,prepare(f));deliver(f,b);const newer=appraise(f,b);
 const route=choose(f);assert.equal(route.status,"unreachable");assert.equal(route.guidance.selected[0].observation.sourceEvent,newer.id);assert.equal(route.guidance.selected[0].alternatives[0].observation.sourceEvent,old.id);assert.equal(f.reports.inspect(1n,e.id).values.available,true);
 assert.equal(f.reports.guidanceSources({actor:1n,mode:"walk",limit:1,...current(f)}).nextOffset,1);
 const copy=fixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});sync(copy);assert.deepEqual(guidance(copy),guidance(f));assert.deepEqual(copy.reports.inspect(1n,e.id),f.reports.inspect(1n,e.id));assert.deepEqual(copy.world.checkpoint(),f.world.checkpoint());
});
test("actual expression choice can select report against refusal with causal payload and replayable appraisal",()=>{
 const f=fixture();survey(f);const p=prepare(f);sync(f);
 const choice=createLocalExpressionChoice({world:f.world,runtime:f.runtime,observe:()=>({perceived:true,permission:true}),measure:true}),initial={information:0n},metrics={information:{quantity:"information",unit:"ratio",scale:2n}},motivation={version:1,id:"report-motive",forces:[{id:"information",metric:"information",unit:"ratio",channel:"information",lower:1,scale:1}],activation:[{force:"information",above:0}],tradeoff:{channelWeights:{information:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
 const result=choice.choose({actor:0n,topic:"route-report",phase:"response",...current(f),initial,metrics,resources:[],motivation,limits,causes:[p.id],candidates:[{id:"report",recipient:1n,meaning:reportMeaning,ticks:1,costs:{},delta:{information:2n}},{id:"refuse",recipient:1n,meaning:refusal,ticks:1,costs:{},delta:{information:1n}}]});
 assert.equal(result.decision.selected,"report");assert.ok(result.decision.candidates.every(c=>c.eligible));
 assert.equal(replayLocalExpressionDecision(f.world,result.record.id).expression,result.expression);
 const reconstruct=new ActorSemanticKnowledge({world:f.world,corpus,...profile()});while(!reconstruct.sync({budget:8,through:result.expression-1}).complete){}assert.equal(verifySharedActionRecognition(f.world,result.expression,reconstruct).recognitionVerification,"reconstructed-against-configured-profile");
 const e=f.world.events(result.expression-1,1)[0];deliver(f,e);assert.equal(appraise(f,e).evidence.navigationReport.status,"accepted");assert.equal(choose(f).status,"found");
});
test("pinned report schema, medium and appraisal configuration restore and reject altered profiles",async()=>{
 const w=makeWorld(),scheduler=new ActivationScheduler({world:w}),a=await installPinnedReferenceActions({scheduler,source,lock,knowledgeProfile:profile(),speechProjectionTicks:1,informationReports:true});
 const x=installLocalSemanticExchange(scheduler,{corpus:a.corpus,actorKnowledge:a.actorKnowledge,informationReports:true}),r=installNavigationReports(scheduler,{knowledge:a.actorKnowledge,exchange:x,topologyVersion:"v1",maximumAge:10n});
 assert.ok(a.profile().bindings.find(b=>b.id==="he.semantic.local-expression").configurationFingerprint.includes(navigationReportSchema));
 const cp=scheduler.checkpoint(),wp=w.checkpoint();
 async function restore({enabled=true,age=10n}={}){const world=MacroWorld.fromCheckpoint(wp),s=new ActivationScheduler({world}),p=await installPinnedReferenceActions({scheduler:s,source,lock,knowledgeProfile:profile(),speechProjectionTicks:1,informationReports:enabled}),e=installLocalSemanticExchange(s,{corpus:p.corpus,actorKnowledge:p.actorKnowledge,informationReports:true});installNavigationReports(s,{knowledge:p.actorKnowledge,exchange:e,topologyVersion:"v1",maximumAge:age});return s}
 const b=await restore();b.restoreCheckpoint(cp);assert.deepEqual(b.checkpoint(),cp);
 const c=await restore({enabled:false});assert.throws(()=>c.restoreCheckpoint(cp),/Incompatible shared semantic profile/);
 const d=await restore({age:11n});assert.throws(()=>d.restoreCheckpoint(cp),/Incompatible navigation report profile/);
});

test("typed questions identify perceived subjects without inventing observations and require recipient comprehension",()=>{
 const f=fixture(),q=()=>prepareNavigationQuestion({world:f.world,knowledge:f.knowledge,discovery:f.discovery,actor:1n,node:"a",edge:"ab",mode:"walk",perceived:true,...current(f)});
 sync(f);assert.throws(()=>prepareNavigationQuestion({world:f.world,knowledge:f.knowledge,discovery:f.discovery,actor:1n,node:"a",edge:"ab",mode:"walk",perceived:false,...current(f)}),/question boundary/);
 const p=q(),v=projectInformationPayload(f.world,p.id);assert.equal(v.schema,navigationQuestionSchema);assert.equal(v.sourceEvent,null);assert.equal(v.values.available,undefined);assert.equal(v.values.observedAt,undefined);sync(f);
 assert.equal(f.discovery.knownObservation(1n,{edge:"ab",mode:"walk"}),null);
 const e=f.runtime.dispatch({...req(1n,0n),inputs:{actor:1n,recipient:0n,meaning:request}},{...boundary(f),contextEvents:[p.id]});
 tx(f,e);sync(f);f.exchange.expose({expression:e.id,actor:0n,...current(f)});sync(f);f.exchange.perceive({expression:e.id,actor:0n,attentive:true,...current(f)});sync(f);f.exchange.interpret({expression:e.id,actor:0n,...current(f)});sync(f);
 const view=f.exchange.read(0n,e.id);assert.equal(view.information.status,"understood");assert.equal(view.information.question.values.edge,"ab");assert.equal(view.information.question.asker,1n);assert.equal(view.information.question.values.available,undefined);assert.equal(f.exchange.read(2n,e.id),null);
});
function inquiryFixture({world,seed=true,observed=true,policy="willing",attention=true,perceived=true,understands=true,beliefPolicy=null}={}){
 const f=fixture({...(world?{world}:{}),understands}),scheduler=new ActivationScheduler({world:f.world});
 if(beliefPolicy!==null)f.beliefs=installNavigationBeliefs(scheduler,{discovery:f.discovery,reports:f.reports,...beliefPolicy});
 if(!world&&observed)survey(f);
 const motivation={version:1,id:"inquiry-motive",forces:[{id:"information",metric:"information",unit:"ratio",channel:"information",lower:1,scale:1}],activation:[{force:"information",above:0}],tradeoff:{channelWeights:{information:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64},metrics={information:{quantity:"information",unit:"ratio",scale:2n}};
 const inquiry=installNavigationInquiry(scheduler,{...f,id:"route-inquiry",asker:1n,respondent:0n,node:"a",edge:"ab",mode:"walk",firstAt:0n,seed,appraisalProfile:policy,syncBudget:1,measure:true,observe:()=>({perceived:true,permission:true}),attend:()=>attention,perceiveSubject:()=>perceived,appraise:({phase,candidates,context})=>{
  if(phase==="request")assert.equal(context.subject.available,undefined);
  if(phase==="response")assert.equal(context.question.available,undefined);
  if(phase==="appraisal")assert.equal(context.report.reporter,0n);
  return {initial:{information:0n},metrics,resources:[],motivation,limits,candidates:candidates.map(c=>({id:c.id,costs:{},delta:{information:phase==="appraisal"&&policy==="decline"?0n:c.id==="refuse"?policy==="refuse"?2n:1n:policy==="refuse"&&phase==="response"?1n:2n}})),...(phase==="appraisal"?{trust:policy==="distrust"?0n:U}:{})};
 }});
 return {...f,scheduler,inquiry};
}
function runInquiry(f,target=2n,budget=7){while(!f.scheduler.advance(target,{budget}).complete){}return f.inquiry.state()}
test("scheduled typed inquiry independently selects request, report and acceptance; accepted source changes actual route planning",()=>{
 const f=inquiryFixture();assert.equal(choose(f).status,"unreachable");const s=runInquiry(f);
 assert.equal(s.reason,"accepted");assert.equal(choose(f).status,"found");
 const q=projectInformationPayload(f.world,s.question),p=projectInformationPayload(f.world,s.payload);
 assert.equal(q.actor,1n);assert.equal(p.actor,0n);assert.equal(p.values.edge,q.values.edge);
 assert.ok(f.world.events(s.response-1,1)[0].causes.includes(s.requestInterpretation));
 assert.ok(f.world.events(s.appraisal-1,1)[0].causes.includes(s.responseInterpretation));
 const record=f.world.events(s.lastDecision-1,1)[0].evidence.navigationInquiry;assert.equal(record.decision.selected,"accept-report");
 assert.equal(f.discovery.knownObservation(1n,{edge:"ab",mode:"walk"}),null);
});
test("inquiry with no responder observation, refusal, inattention, declined or distrusted report has no fabricated route",()=>{
 for(const [options,reason] of [[{observed:false},"refused"],[{policy:"refuse"},"refused"],[{attention:false},"question-not-understood"],[{perceived:false},"subject-not-perceived"],[{understands:false},"subject-unrecognized"],[{policy:"decline"},"declined"],[{policy:"distrust"},"insufficient-confidence"]]){
  const f=inquiryFixture(options);assert.equal(runInquiry(f).reason,reason);assert.equal(choose(f).status,"unreachable");
 }
});
test("mid-inquiry checkpoint restores exact response, appraisal and history independently of scheduler budget",()=>{
 const a=inquiryFixture();runInquiry(a,0n);const wp=a.world.checkpoint(),sp=a.scheduler.checkpoint(),b=inquiryFixture({world:MacroWorld.fromCheckpoint(wp),seed:false});
 b.scheduler.restoreCheckpoint(sp);assert.deepEqual(b.inquiry.state(),a.inquiry.state());runInquiry(a);runInquiry(b,2n,1);
 assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());assert.deepEqual(b.inquiry.state(),a.inquiry.state());assert.deepEqual(guidance(b),guidance(a));
});

test("accepted typed inquiry is a causal input to a committed route evaluation, not completed travel",()=>{
 const f=inquiryFixture(),s=runInquiry(f),sources=guidance(f);
 const navigation=new GuidedNavigation({navigation:new PerceivedNavigation({knownGraph:graph})}),before=f.world.locate(1n);
 const e=commitRouteDecision(f.world,{...current(f),navigation,topologyVersion:"v1",nodeRegions:new Map(nodes.map(n=>[n.id,n.region])),actor:1n,from:"a",to:"b",mode:"walk",guidance:{seed:"report-seed",world:f.world.id,attempt:"trip",known:[],sources,dependencies:[],abilities:{orientation:U,comprehension:U,localization:U,attention:U}}});
 assert.equal(e.evidence.routeDecision.decision.status,"found");assert.ok(e.causes.includes(s.appraisal));assert.deepEqual(f.world.locate(1n),before);
 const replay=explainRouteDecision(f.world,{actor:1n,eventId:e.id,navigation,topologyVersion:"v1"});assert.equal(replay.classification,"verified-route-model-replay");assert.deepEqual(replay.decision,e.evidence.routeDecision.decision);
});

const beliefSubject={topologyVersion:"v1",edge:"ab",mode:"walk"};
function beliefFixture(options={}){const f=fixture(options);f.beliefs=createNavigationBeliefs({...f,...options.beliefPolicy});return f}
function beliefSync(f){while(!f.beliefs.sync({budget:1}).complete){}}
const admit=(f,e,binding=reportedNavigationBelief,actor=1n)=>{beliefSync(f);return f.beliefs.ingest({actor,binding,sourceEvent:e.id,...current(f)})};
const inspectBelief=f=>{beliefSync(f);return f.beliefs.inspect({actor:1n,predicate:navigationBeliefPredicate,subject:beliefSubject,...current(f)})};
const evalBelief=f=>{beliefSync(f);return f.beliefs.evaluate({actor:1n,predicate:navigationBeliefPredicate,subject:beliefSubject,...current(f)})};
const beliefSource=(f,e,actor=1n)=>navigationBeliefSource(f.world,f.beliefs,{actor,evaluation:e.id,...current(f)});
test("repeated reports of one original observation contribute only one lineage; no private observation copying",()=>{
 const f=beliefFixture(),seen=survey(f),p=prepare(f),e=speak(f,p);deliver(f,e);const a=appraise(f,e);
 assert.throws(()=>admit(f,seen,firsthandNavigationBelief),/not actor-owned/);
 const first=admit(f,a).event;assert.equal(inspectBelief(f).evidence[0].origin,seen.id);assert.equal(inspectBelief(f).value,true);
 const b=speak(f,p);deliver(f,b);const repeated=appraise(f,b);assert.equal(admit(f,repeated).status,"duplicate-origin");assert.equal(inspectBelief(f).evidence.length,1);assert.equal(inspectBelief(f).evidence[0].eventId,first.id);
 assert.throws(()=>admit(f,a,reportedNavigationBelief,2n),/not actor-owned/);
 const evaluation=evalBelief(f),source=beliefSource(f,evaluation);assert.equal(source.kind,"reported");assert.equal(source.observation.sourceEvent,evaluation.id);assert.equal(source.observation.observedAt,seen.at);
 assert.throws(()=>beliefSource(f,evaluation,2n),/Invalid or stale/);
 const before=f.world.checkpoint(),inventory=buildCoverageInventory({corpus,actionRuntime:f.runtime,beliefProfiles:[f.beliefs]});assert.equal(inventory.summary.beliefPredicates,1);assert.equal(inventory.summary.beliefSources,2);assert.equal(inventory.beliefs[0].predicates[0].id,navigationBeliefPredicate);assert.equal(inventory.beliefs[0].policy.halfLife,"20");assert.equal(inventory.beliefs[0].sources[0].witnessed,null);assert.ok(JSON.stringify(inventory));assert.deepEqual(f.world.checkpoint(),before);
});
test("conflicting firsthand and reported evidence contest a route; explicit revision changes the real planner",()=>{
 const f=beliefFixture(),seen=survey(f),p=prepare(f),e=speak(f,p);deliver(f,e);const a=admit(f,appraise(f,e)).event;
 const open=evalBelief(f),o=beliefSource(f,open),navigation=new PerceivedNavigation({knownGraph:graph}),plan=observations=>navigation.choose({actor:1n,at:f.world.time,revision:f.world.revision,from:"a",to:"b",mode:"walk",observations});
 assert.equal(plan([o.observation]).status,"found");
 f.world.setCondition({region:"a",id:"open",value:false,reason:"Road closes"});const fresh=survey(f,"ab",1n),b=admit(f,fresh,firsthandNavigationBelief).event;
 assert.equal(inspectBelief(f).status,"contested");assert.throws(()=>beliefSource(f,open),/superseded/);assert.equal(beliefSource(f,evalBelief(f)),null);
 beliefSync(f);const revision=f.beliefs.revise({actor:1n,evidence:a.id,confidence:0n,retained:false,reason:"contrary-firsthand-observation",contextEvents:[b.id],...current(f)});assert.deepEqual(revision.causes,[a.id,b.id]);
 const closed=evalBelief(f),c=beliefSource(f,closed);assert.equal(c.observation.available,false);assert.equal(c.kind,"firsthand");assert.equal(plan([c.observation]).status,"unreachable");
 sync(f);assert.equal(f.discovery.knownObservation(1n,{edge:"ab",mode:"walk"}).observation.sourceEvent,fresh.id);
 const decision=commitRouteDecision(f.world,{...current(f),navigation,topologyVersion:"v1",nodeRegions:new Map(nodes.map(n=>[n.id,n.region])),actor:1n,from:"a",to:"b",mode:"walk",observations:[c.observation]});
 assert.ok(decision.causes.includes(closed.id));assert.equal(explainRouteDecision(f.world,{actor:1n,eventId:decision.id,navigation,topologyVersion:"v1"}).classification,"verified-route-model-replay");
 const copy=beliefFixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});assert.deepEqual(inspectBelief(copy),inspectBelief(f));assert.deepEqual(beliefSource(copy,closed),c);
});
test("accepted report belief decays independently of original appraisal and cannot be used via stale evaluation",()=>{
 const f=beliefFixture({beliefPolicy:{halfLife:2n,maximumAge:5n,minimumSupport:400000n}});survey(f);const e=speak(f,prepare(f));deliver(f,e);admit(f,appraise(f,e));const atZero=evalBelief(f);
 f.world.advanceLifecycle(4n);assert.equal(inspectBelief(f).status,"unknown");assert.throws(()=>beliefSource(f,atZero),/Invalid or stale/);assert.equal(beliefSource(f,evalBelief(f)),null);
 sync(f);assert.equal(f.reports.inspect(1n,e.id).status,"accepted");
});

test("opt-in inquiry retains actual accepted report and evaluates belief without compelling agreement",()=>{
 const f=inquiryFixture({beliefPolicy:{}}),s=runInquiry(f);
 assert.equal(s.reason,"accepted");assert.equal(s.beliefAdmission.status,"ingested");assert.ok(s.beliefEvaluation>s.appraisal);
 const result=beliefSource(f,{id:s.beliefEvaluation});assert.equal(result.observation.available,true);
 const plan=new PerceivedNavigation({knownGraph:graph}).choose({actor:1n,at:f.world.time,revision:f.world.revision,from:"a",to:"b",mode:"walk",observations:[result.observation]});assert.equal(plan.status,"found");
 const g=inquiryFixture({beliefPolicy:{}});g.world.setCondition({region:"a",id:"open",value:false,reason:"Road closes"});const own=survey(g,"ab",1n);admit(g,own,firsthandNavigationBelief);
 const t=runInquiry(g);assert.equal(t.reason,"accepted");assert.equal(t.beliefAdmission.status,"ingested");assert.equal(inspectBelief(g).status,"contested");assert.equal(beliefSource(g,{id:t.beliefEvaluation}),null);
 const a=inquiryFixture({beliefPolicy:{}});runInquiry(a,0n);const sp=a.scheduler.checkpoint(),wp=a.world.checkpoint(),b=inquiryFixture({world:MacroWorld.fromCheckpoint(wp),seed:false,beliefPolicy:{}});b.scheduler.restoreCheckpoint(sp);runInquiry(a);runInquiry(b,2n,1);assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.inquiry.state(),a.inquiry.state());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());assert.deepEqual(inspectBelief(b),inspectBelief(a));
});

const relay=(f,actor,expression,options={})=>{sync(f);return prepareNavigationRelay({world:f.world,knowledge:f.knowledge,reports:f.reports,actor,expression,...options,...current(f)})};
function sendTo(f,p,sender,recipient,trust=U,selected=true){
 sync(f);const e=f.runtime.dispatch(req(sender,recipient),{...boundary(f),contextEvents:[p.id]});
 sync(f);f.exchange.transmit({expression:e.id,...current(f)});sync(f);f.exchange.expose({expression:e.id,actor:recipient,...current(f)});sync(f);f.exchange.perceive({expression:e.id,actor:recipient,attentive:true,...current(f)});sync(f);f.exchange.interpret({expression:e.id,actor:recipient,...current(f)});sync(f);
 const a=f.reports.appraise({actor:recipient,expression:e.id,trust,selected,...current(f)});sync(f);return {e,a,view:f.exchange.read(recipient,e.id)};
}
test("multi-hop report preserves origin, observation time and nonincreasing confidence; loopback is not corroboration",()=>{
 const f=beliefFixture({thirdActor:true}),seen=survey(f),p=prepare(f),ab=sendTo(f,p,0n,1n,900000n),bcPayload=relay(f,1n,ab.e.id),bc=sendTo(f,bcPayload,1n,2n,900000n),caPayload=relay(f,2n,bc.e.id),ca=sendTo(f,caPayload,2n,0n,900000n);
 const b=projectInformationPayload(f.world,bcPayload.id),c=projectInformationPayload(f.world,caPayload.id);
 assert.deepEqual(navigationReportLineage(c),{origin:seen.id,observer:0n,hops:2,attribution:"named",fidelity:"faithful"});assert.equal(b.values.confidence,900000n);assert.equal(c.values.confidence,810000n);assert.equal(c.values.observedAt,seen.at);assert.equal(ca.a.evidence.navigationReport.confidence,729000n);assert.equal(bc.view.information.report.attributedObserver,0n);assert.equal(bc.view.information.report.origin,undefined);assert.equal(bc.view.information.report.fidelity,undefined);
 admit(f,seen,firsthandNavigationBelief,0n);assert.equal(admit(f,ca.a,reportedNavigationBelief,0n).status,"duplicate-origin");
 assert.equal(admit(f,bc.a,reportedNavigationBelief,2n).status,"ingested");
 const direct=sendTo(f,p,0n,2n);assert.equal(admit(f,direct.a,reportedNavigationBelief,2n).status,"duplicate-origin");
 const copy=beliefFixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint()),thirdActor:true});beliefSync(copy);assert.deepEqual(copy.beliefs.inspect({actor:2n,predicate:navigationBeliefPredicate,subject:beliefSubject,...current(copy)}),f.beliefs.inspect({actor:2n,predicate:navigationBeliefPredicate,subject:beliefSubject,...current(f)}));
});
test("altered relay changes asserted availability, not observation or physical condition; contradictory same-origin report is not independent evidence",()=>{
 const f=beliefFixture({thirdActor:true}),seen=survey(f),p=prepare(f),ab=sendTo(f,p,0n,1n),modified=relay(f,1n,ab.e.id,{available:false,expectedTicks:9n}),bc=sendTo(f,modified,1n,2n);
 const m=projectInformationPayload(f.world,modified.id);assert.equal(m.relay.fidelity,"altered");assert.equal(m.relay.origin,seen.id);assert.equal(bc.view.information.report.values.available,false);assert.equal(bc.view.information.report.values.expectedTicks,9n);
 assert.equal(admit(f,bc.a,reportedNavigationBelief,2n).status,"ingested");beliefSync(f);const result=f.beliefs.inspect({actor:2n,predicate:navigationBeliefPredicate,subject:beliefSubject,...current(f)});assert.equal(result.value,false);assert.equal(f.world.condition("a","open").value,true);
 const actual=sendTo(f,p,0n,2n);assert.equal(admit(f,actual.a,reportedNavigationBelief,2n).status,"conflicting-origin");beliefSync(f);assert.equal(f.beliefs.inspect({actor:2n,predicate:navigationBeliefPredicate,subject:beliefSubject,...current(f)}).evidence.length,1);
});
test("withheld attribution stays withheld across relays and never grants hidden origin knowledge to recipient belief fusion",()=>{
 const f=beliefFixture({thirdActor:true});survey(f);const ab=sendTo(f,prepare(f),0n,1n),p=relay(f,1n,ab.e.id,{attribution:"withheld"}),bc=sendTo(f,p,1n,2n);
 assert.equal(bc.view.information.report.attributedObserver,null);assert.equal(bc.view.information.report.reporter,1n);assert.equal(bc.view.information.report.origin,undefined);
 assert.throws(()=>admit(f,bc.a,reportedNavigationBelief,2n),/Unattributed report/);
 assert.throws(()=>relay(f,2n,bc.e.id,{attribution:"named"}),/Invalid relay lineage/);const next=relay(f,2n,bc.e.id);assert.equal(projectInformationPayload(f.world,next.id).relay.attribution,"withheld");
});
test("relay requires accepted owned source, bounds confidence, age and depth",()=>{
 const f=beliefFixture({thirdActor:true});survey(f);const p=prepare(f),ab=sendTo(f,p,0n,1n,800000n);
 assert.throws(()=>relay(f,2n,ab.e.id),/actor-owned accepted/);assert.throws(()=>relay(f,1n,ab.e.id,{confidence:900000n}),/Invalid relay lineage/);
 const declined=sendTo(f,p,0n,2n,U,false);assert.throws(()=>relay(f,2n,declined.e.id),/actor-owned accepted/);
 let currentReport=ab.e,actor=1n;
 for(let i=1;i<=8;i++){const q=relay(f,actor,currentReport.id),recipient=(actor+1n)%3n;assert.equal(projectInformationPayload(f.world,q.id).relay.hops,i);currentReport=sendTo(f,q,actor,recipient).e;actor=recipient}
 assert.throws(()=>relay(f,actor,currentReport.id),/Invalid relay lineage|depth limit/);
 f.world.advanceLifecycle(11n);assert.throws(()=>relay(f,1n,ab.e.id),/expired/);
});
test("alternative-specific report payloads compete through strict expression choice; only selected claim is transmitted",()=>{
 const f=beliefFixture({thirdActor:true});survey(f);const ab=sendTo(f,prepare(f),0n,1n),truth=relay(f,1n,ab.e.id),altered=relay(f,1n,ab.e.id,{available:false});sync(f);
 const chooser=createLocalExpressionChoice({world:f.world,runtime:f.runtime,observe:()=>({perceived:true,permission:true}),measure:true}),initial={goal:0n},metrics={goal:{quantity:"goal",unit:"ratio",scale:2n}},motivation={version:1,id:"relay-choice",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
 const result=chooser.choose({actor:1n,topic:"relay-choice",phase:"report",...current(f),initial,metrics,resources:[],motivation,limits,causes:[],candidates:[{id:"faithful",recipient:2n,meaning:reportMeaning,ticks:1,costs:{},delta:{goal:1n},contextEvents:[truth.id]},{id:"altered",recipient:2n,meaning:reportMeaning,ticks:1,costs:{},delta:{goal:2n},contextEvents:[altered.id]}]});
 assert.equal(result.decision.selected,"altered");assert.ok(result.decision.candidates.every(c=>c.eligible));const proof=projectSharedAction(f.world,result.expression);assert.deepEqual(proof.evidence.contextEvents,[altered.id]);assert.ok(result.record.causes.includes(truth.id));assert.equal(replayLocalExpressionDecision(f.world,result.record.id).expression,result.expression);
 const speechEvent=f.world.events(result.expression-1,1)[0];assert.ok(!speechEvent.causes.includes(truth.id));sync(f);assert.equal(f.exchange.read(2n,result.expression),null);
});

function relayFixture({world,sourceExpression,seed=true,policy="alter",attention=true,beliefPolicy={},firstAt=0n}={}){
 const f=fixture({...(world?{world}:{}),thirdActor:true}),scheduler=new ActivationScheduler({world:f.world});
 f.beliefs=installNavigationBeliefs(scheduler,{discovery:f.discovery,reports:f.reports,...beliefPolicy});
 if(!world){survey(f);const ab=sendTo(f,prepare(f),0n,1n);sourceExpression=ab.e.id}
 const metrics={goal:{quantity:"goal",unit:"ratio",scale:2n}},motivation={version:1,id:"relay-motive",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
 const relay=installNavigationRelay(scheduler,{...f,id:"rumor-episode",sender:1n,sourceExpression,recipients:[0n,2n],variants:[{id:"faithful"},{id:"altered",available:false},{id:"anonymous",attribution:"withheld"}],firstAt,seed,appraisalProfile:policy,syncBudget:1,measure:true,observe:()=>({perceived:true,permission:true}),attend:()=>attention,appraise:({phase,actor,candidates,context})=>{
  assert.equal(context.report.origin,undefined);assert.equal(context.report.fidelity,undefined);
  if(phase==="forward")assert.equal(actor,1n);
  const desired=policy==="anonymous"?"anonymous.2":policy==="faithful"?"faithful.2":"altered.2";
  return {initial:{goal:0n},metrics,resources:[],motivation,limits,candidates:candidates.map(c=>({id:c.id,costs:{},delta:policy==="silent"||phase==="receive"&&policy==="decline"?{}:{goal:phase==="receive"||c.id===desired?2n:1n}})),...(phase==="receive"?{trust:policy==="distrust"?0n:U}:{})};
 }});
 return {...f,scheduler,relay,sourceExpression};
}
function runRelay(f,target=1n,budget=7){let i=0;while(!f.scheduler.advance(target,{budget}).complete){if(++i>10000)throw Error("Relay scheduler failed to settle")}return f.relay.state()}
test("scheduled relay selects recipient and altered claim independently, then recipient appraises and admits actual report",()=>{
 const f=relayFixture(),s=runRelay(f);
 assert.equal(s.reason,"accepted");assert.equal(s.recipient,2n);assert.equal(s.beliefAdmission.status,"ingested");
 assert.equal(projectInformationPayload(f.world,s.payload).relay.fidelity,"altered");
 assert.equal(replayLocalExpressionDecision(f.world,s.decision).decision.selected,"altered.2");
 const source=navigationBeliefSource(f.world,f.beliefs,{actor:2n,evaluation:s.beliefEvaluation,...current(f)});assert.equal(source.observation.available,false);assert.equal(f.world.condition("a","open").value,true);
 sync(f);assert.equal(f.exchange.read(0n,s.expression),null);assert.equal(f.world.events(s.appraisalDecision-1,1)[0].evidence.navigationRelayAppraisal.decision.selected,"accept");
});
test("scheduled relay permits silence, inattention, declined or distrusted reports and explicit unattributed nonadmission",()=>{
 for(const [options,reason] of [[{policy:"silent"},"forward-not-selected"],[{attention:false},"not-perceived"],[{policy:"decline"},"declined"],[{policy:"distrust"},"insufficient-confidence"]]){
  const f=relayFixture(options),s=runRelay(f);assert.equal(s.reason,reason);assert.equal(s.beliefAdmission,null);assert.equal(s.beliefEvaluation,null);
 }
 const f=relayFixture({policy:"anonymous"}),s=runRelay(f);assert.equal(s.reason,"accepted");assert.equal(s.beliefAdmission.status,"unattributed");assert.equal(s.beliefEvaluation,null);assert.equal(projectInformationPayload(f.world,s.payload).relay.attribution,"withheld");
});
test("mid-relay checkpoint restores selected payload, recipient interpretation and independent acceptance",()=>{
 const a=relayFixture();runRelay(a,0n);const sp=a.scheduler.checkpoint(),wp=a.world.checkpoint(),b=relayFixture({world:MacroWorld.fromCheckpoint(wp),sourceExpression:a.sourceExpression,seed:false});b.scheduler.restoreCheckpoint(sp);assert.deepEqual(b.relay.state(),a.relay.state());
 runRelay(a);runRelay(b,1n,1);assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());assert.deepEqual(b.relay.state(),a.relay.state());assert.equal(b.relay.state().reason,"accepted");
 const c=relayFixture({world:MacroWorld.fromCheckpoint(wp),sourceExpression:a.sourceExpression,seed:false,policy:"faithful"});assert.throws(()=>c.scheduler.restoreCheckpoint(sp),/Incompatible relay episode profile/);
});

function memoryFixture(options={}){
 const f=fixture(options);f.memory=createNavigationMemory({...f,...options.memoryPolicy});f.beliefs=createNavigationBeliefs({...f,...options.beliefPolicy});return f;
}
const memorySync=f=>{while(!f.memory.sync({budget:1}).complete){}};
const encodeReport=(f,e,actor=1n)=>{memorySync(f);return f.memory.encode({actor,binding:navigationReportMemory,sourceEvent:e.id,...current(f)})};
const recallReport=(f,actor=1n,cue={edge:"ab",mode:"walk"})=>{memorySync(f);return f.memory.recall({actor,binding:navigationReportMemory,cue,...current(f)})};
test("recalled accepted navigation report can enter real belief and route planning without freshening its observation or duplicating its origin",()=>{
 const f=memoryFixture(),seen=survey(f),ab=sendTo(f,prepare(f),0n,1n,900000n),enc=encodeReport(f,ab.a);
 f.world.advanceLifecycle(5n);f.world.setCondition({region:"a",id:"open",value:false,reason:"Road closed after memory encoding"});
 const recalled=recallReport(f),v=f.memory.readRecall(1n,recalled.id);
 assert.equal(v.content.available,true);assert.equal(v.content.observedAt,seen.at);assert.equal(v.content.observer,0n);assert.equal(v.confidence,720000n);
 assert.deepEqual(recalled.causes,[enc.id]);const a=admit(f,recalled,recalledNavigationBelief).event;assert.equal(a.evidence.beliefEvidence.claim.origin,seen.id);
 assert.equal(admit(f,ab.a).status,"duplicate-origin");assert.equal(admit(f,recalled,recalledNavigationBelief).status,"duplicate-origin");
 assert.equal(inspectBelief(f).evidence.length,1);const source=beliefSource(f,evalBelief(f));assert.equal(source.observation.available,true);assert.equal(source.observation.observedAt,seen.at);
 const navigation=new PerceivedNavigation({knownGraph:graph});const route=navigation.choose({actor:1n,at:f.world.time,revision:f.world.revision,from:"a",to:"b",mode:"walk",observations:[source.observation]});assert.equal(route.status,"found");assert.equal(f.world.condition("a","open").value,false);
 sync(f);assert.equal(f.discovery.knownObservation(1n,{edge:"ab",mode:"walk"}),null);
 const copy=memoryFixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});memorySync(copy);assert.deepEqual(copy.memory.readRecall(1n,recalled.id),v);assert.deepEqual(inspectBelief(copy),inspectBelief(f));
});
test("remembered content survives attribution loss without admitting hidden correlation",()=>{
 const f=memoryFixture({memoryPolicy:{halfLife:10n}});survey(f);const ab=sendTo(f,prepare(f),0n,1n),enc=encodeReport(f,ab.a);f.world.advanceLifecycle(10n);
 const r=recallReport(f),v=f.memory.readRecall(1n,r.id);assert.equal(v.content.available,true);assert.equal(v.content.reporter,0n);assert.equal(v.content.observer,null);assert.equal(v.confidence,500000n);
 assert.throws(()=>admit(f,r,recalledNavigationBelief),/lacks named source correlation/);assert.equal(inspectBelief(f).status,"unknown");assert.equal(f.world.events(enc.id-1,1)[0].evidence.typedMemory.content.observer,0n);
});
test("unattributed altered relay memory never recovers hidden observer or physical truth; declined and foreign reports cannot encode",()=>{
 const f=memoryFixture({thirdActor:true});survey(f);const p=prepare(f),ab=sendTo(f,p,0n,1n),bc=sendTo(f,relay(f,1n,ab.e.id,{attribution:"withheld",available:false}),1n,2n);
 assert.throws(()=>encodeReport(f,bc.a,1n),/actor-owned/);const declined=sendTo(f,p,0n,2n,U,false);assert.throws(()=>encodeReport(f,declined.a,2n),/accepted navigation report/);
 encodeReport(f,bc.a,2n);const r=recallReport(f,2n),v=f.memory.readRecall(2n,r.id);
 assert.equal(v.content.observer,null);assert.equal(v.content.reporter,1n);assert.equal(v.content.available,false);assert.equal(f.world.condition("a","open").value,true);assert.throws(()=>admit(f,r,recalledNavigationBelief,2n),/lacks named source correlation/);
});

const credibilityId="reference.source-credibility";
function credibilityFixture(options={}){const f=fixture({...options,credibilityProfile:credibilityId});f.credibility=createNavigationCredibility({...f,...options.credibilityPolicy});return f}
const credibilitySync=f=>{while(!f.credibility.sync({budget:1}).complete){}};
const learnSource=(f,a,c,actor=1n)=>{credibilitySync(f);return f.credibility.learn({actor,binding:navigationCredibilityComparison,report:a.id,check:c.id,...current(f)})};
const sourceScore=(f,actor=1n,source=0n)=>{credibilitySync(f);return f.credibility.inspect({actor,source,domain:navigationCredibilityDomain,...current(f)})};
const sourceEvaluation=(f,actor=1n,source=0n)=>{credibilitySync(f);return f.credibility.evaluate({actor,source,domain:navigationCredibilityDomain,...current(f)})};
test("owned comparable observations change directed source credibility; disagreement is not a global truth or deception label",()=>{
 const f=credibilityFixture();survey(f);const a=sendTo(f,prepare(f),0n,1n),c=survey(f,"ab",1n);
 assert.equal(learnSource(f,a.a,c).status,"learned");assert.equal(sourceScore(f).score,760000n);assert.equal(learnSource(f,a.a,c).status,"correlated-or-superseded");
 f.world.advanceLifecycle(1n);survey(f);const b=sendTo(f,prepare(f),0n,1n);
 f.world.setCondition({region:"a",id:"open",value:false,reason:"Road changes during observation tick"});const d=survey(f,"ab",1n),l=learnSource(f,b.a,d).event;
 assert.equal(l.evidence.sourceCredibility.agrees,false);assert.equal(sourceScore(f).score,494000n);assert.equal(sourceScore(f,0n,1n).score,700000n);
 assert.throws(()=>learnSource(f,b.a,d,2n),/actor-owned/);
 const copy=credibilityFixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});assert.deepEqual(sourceScore(copy),sourceScore(f));
});
test("stale and withheld comparisons do not manufacture credibility evidence",()=>{
 const f=credibilityFixture({thirdActor:true});survey(f);const a=sendTo(f,prepare(f),0n,1n),anon=sendTo(f,relay(f,1n,a.e.id,{attribution:"withheld"}),1n,2n);
 const d=survey(f,"ab",2n);assert.equal(learnSource(f,anon.a,d,2n).status,"incomparable");assert.equal(sourceScore(f,2n,1n).samples,0);
 f.world.advanceLifecycle(1n);const c=survey(f,"ab",1n);assert.equal(learnSource(f,a.a,c).status,"incomparable");assert.equal(sourceScore(f).samples,0);
});
test("committed learned credibility bounds independently selected report trust and is causal in the actual report appraisal",()=>{
 const f=credibilityFixture();survey(f);const a=sendTo(f,prepare(f),0n,1n),c=survey(f,"ab",1n);learnSource(f,a.a,c);
 const e=speak(f,prepare(f));deliver(f,e);const wrong=sourceEvaluation(f,2n),trust=sourceEvaluation(f);
 sync(f);const before=f.world.checkpoint();
 assert.throws(()=>f.reports.appraise({actor:1n,expression:e.id,trust:U,selected:true,trustEvidence:trust.id,...current(f)}),/exceeds committed/);
 assert.throws(()=>f.reports.appraise({actor:1n,expression:e.id,trust:700000n,selected:true,trustEvidence:wrong.id,...current(f)}),/actor-owned/);assert.deepEqual(f.world.checkpoint(),before);
 const a2=f.reports.appraise({actor:1n,expression:e.id,trust:700000n,selected:true,trustEvidence:trust.id,...current(f)});
 assert.equal(a2.evidence.navigationReport.trustEvidence,trust.id);assert.equal(a2.evidence.navigationReport.confidence,700000n);assert.ok(a2.causes.includes(trust.id));assert.ok(a2.causes.includes(a2.evidence.navigationReport.interpretation));
 const copy=credibilityFixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});sync(copy);assert.deepEqual(copy.reports.inspect(1n,e.id),f.reports.inspect(1n,e.id));assert.deepEqual(sourceScore(copy),sourceScore(f));
});

function cognitionFixture({world,seed=true,policy="learn",memoryPolicy={},firstAt=0n}={}){
 const f=memoryFixture({...(world?{world}:{}),memoryPolicy});
 if(!world){survey(f);const ab=sendTo(f,prepare(f),0n,1n);encodeReport(f,ab.a)}
 const scheduler=new ActivationScheduler({world:f.world}),metrics={goal:{quantity:"goal",unit:"ratio",scale:2n}},motivation={version:1,id:"cognition-motive",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}},limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
 const cognition=installNavigationCognition(scheduler,{...f,id:"cognition-episode",actor:1n,topics:[{id:"route",subject:beliefSubject}],firstAt,every:1n,seed,appraisalProfile:policy,syncBudget:1,appraise:({at,alternatives})=>{
  const r=alternatives.find(o=>o.id==="recall.route");assert.equal(r.view.recall,undefined);assert.equal(r.view.candidates,undefined);assert.equal(r.view.observer,undefined);
  const preferred=policy==="silent"?null:policy==="decline"&&at>firstAt?null:policy==="reconsider"?alternatives.find(o=>o.id.startsWith("revise.")&&o.view.after.value===false)?.id??"evaluate.route":at===firstAt?"recall.route":at===firstAt+1n?"admit.route":"evaluate.route";
  return {initial:{goal:0n},metrics,resources:[],motivation,limits,candidates:alternatives.map(o=>({id:o.id,costs:{},delta:o.id===preferred?{goal:2n}:{}}))};
 }});
 return {...f,scheduler,cognition};
}
function runCognition(f,target,budget=5){let i=0;while(!f.scheduler.advance(target,{budget}).complete)if(++i>10000)throw Error("Cognition did not settle");return f.cognition.state()}
const cognitionRecord=(f)=>f.world.events(f.cognition.state().lastDecision-1,1)[0].evidence.cognitiveChoice;
test("recurrent motivation separately selects actual recall, admission and committed route belief evaluation",()=>{
 const f=cognitionFixture();runCognition(f,0n,1);const r=cognitionRecord(f);assert.equal(r.decision.selected,"recall.route");assert.equal(r.result.status,"selected");assert.equal(inspectBelief(f).status,"unknown");
 runCognition(f,1n,1);const a=cognitionRecord(f);assert.equal(a.decision.selected,"admit.route");assert.equal(a.result.status,"ingested");assert.equal(inspectBelief(f).value,true);
 runCognition(f,2n,1);const e=cognitionRecord(f);assert.equal(e.decision.selected,"evaluate.route");
 // The cognitive choice explanation is committed after the evaluation. The
 // downstream consumer must catch up to that journal frontier, even though
 // the explanation does not modify the belief ledger itself.
 assert.throws(()=>beliefSource(f,{id:e.result.effect}),/Belief projection requires synchronization/);const before=f.world.checkpoint();beliefSync(f);assert.deepEqual(f.world.checkpoint(),before);
 const source=beliefSource(f,{id:e.result.effect});assert.equal(source.observation.available,true);assert.equal(source.observation.observedAt,0n);assert.equal(f.cognition.replay(f.cognition.state().lastDecision).decision.selected,"evaluate.route");
 assert.equal(f.cognition.state().nextAt,3n);
});
test("recurrent cognition permits inaction, declined admission and attribution loss without compelled belief",()=>{
 const silent=cognitionFixture({policy:"silent"});runCognition(silent,2n);assert.equal(inspectBelief(silent).status,"unknown");assert.equal(cognitionRecord(silent).decision.selected,null);
 const decline=cognitionFixture({policy:"decline"});runCognition(decline,1n);assert.equal(cognitionRecord(decline).decision.selected,null);assert.equal(inspectBelief(decline).status,"unknown");
 const forgotten=cognitionFixture({firstAt:10n,memoryPolicy:{halfLife:10n}});runCognition(forgotten,10n);assert.equal(cognitionRecord(forgotten).result.status,"selected");runCognition(forgotten,11n);assert.ok(!cognitionRecord(forgotten).offers.some(o=>o.id==="admit.route"));assert.equal(inspectBelief(forgotten).status,"unknown");
});
test("recurrent cognition can prefer a counterfactual reconsideration of contested evidence",()=>{
 const f=cognitionFixture({policy:"reconsider"});const a=recallReport(f);admit(f,a,recalledNavigationBelief);
 f.world.setCondition({region:"a",id:"open",value:false,reason:"Contrary observation"});const own=survey(f,"ab",1n);admit(f,own,firsthandNavigationBelief);assert.equal(inspectBelief(f).status,"contested");
 runCognition(f,0n,1);const d=cognitionRecord(f);assert.ok(d.decision.selected.startsWith("revise.route."));assert.equal(d.result.status,"revised");assert.equal(inspectBelief(f).value,false);
 runCognition(f,1n,1);assert.equal(cognitionRecord(f).decision.selected,"evaluate.route");beliefSync(f);assert.equal(beliefSource(f,{id:cognitionRecord(f).result.effect}).observation.available,false);
});
test("navigation cognition checkpoint carries a recalled witness across independently scheduled admission",()=>{
 const a=cognitionFixture();runCognition(a,0n,1);const sp=a.scheduler.checkpoint(),wp=a.world.checkpoint(),b=cognitionFixture({world:MacroWorld.fromCheckpoint(wp),seed:false});b.scheduler.restoreCheckpoint(sp);
 runCognition(a,3n,7);runCognition(b,3n,1);assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());assert.deepEqual(b.cognition.state(),a.cognition.state());
 const c=cognitionFixture({world:MacroWorld.fromCheckpoint(wp),seed:false,policy:"silent"});assert.throws(()=>c.scheduler.restoreCheckpoint(sp),/Incompatible cognitive cycle profile/);
});

const trustChoiceMotive={version:1,id:"trust-choice",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1}],activation:[{force:"goal",above:0}],tradeoff:{channelWeights:{goal:1}}};
const trustChoiceAppraisal=preferred=>({alternatives})=>({initial:{goal:0n},metrics:{goal:{quantity:"goal",unit:"ratio",scale:2n}},resources:[],motivation:trustChoiceMotive,limits:{horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64},candidates:alternatives.map(o=>({id:o.id,costs:{},delta:o.id===preferred?{goal:2n}:{}}))});
function trustChoiceFixture(){
 const f=credibilityFixture();survey(f);const a=sendTo(f,prepare(f),0n,1n),c=survey(f,"ab",1n);learnSource(f,a.a,c);const e=speak(f,prepare(f));deliver(f,e);const trust=sourceEvaluation(f);sync(f);return {f,e,trust};
}
const chooseTrust=(f,e,trust,preferred)=>chooseNavigationReportTrust({...f,actor:1n,expression:e.id,trustEvidence:trust.id,profile:"reference.trust-choice",appraise:trustChoiceAppraisal(preferred),...current(f)});
test("ranked trust choices compete within committed learned credibility and only selected appraisal changes report authority",()=>{
 const {f,e,trust}=trustChoiceFixture(),n=f.world.eventCount;
 const r=chooseNavigationReportTrust({...f,actor:1n,expression:e.id,trustEvidence:trust.id,profile:"reference.trust-choice",...current(f),appraise:x=>{
  assert.deepEqual(x.alternatives.map(o=>o.id),["decline","trust.0","trust.380000","trust.760000"]);assert.ok(x.alternatives.every(o=>o.view.report.origin===undefined&&o.view.report.hops===undefined&&o.view.credibility.score===760000n));return trustChoiceAppraisal("trust.380000")(x);
 }});
 assert.equal(r.decision.selected,"trust.380000");assert.equal(r.result.status,"insufficient-confidence");assert.equal(f.world.eventCount,n+2);
 sync(f);const a=f.reports.inspect(1n,e.id);assert.equal(a.trust,380000n);assert.equal(a.trustEvidence,trust.id);assert.ok(r.record.causes.includes(a.eventId));assert.ok(r.record.causes.includes(trust.id));
 assert.deepEqual(replayNavigationReportTrust(f.world,r.record.id,f.reports).result,r.result);
});
test("recipient can independently accept, explicitly decline, or leave a report unappraised",()=>{
 for(const [preferred,status] of [["trust.760000","accepted"],["decline","declined"],[null,null]]){
  const {f,e,trust}=trustChoiceFixture(),r=chooseTrust(f,e,trust,preferred);assert.equal(r.result?.status??null,status);sync(f);const a=f.reports.inspect(1n,e.id);
  assert.equal(a?.status??null,status);if(status==="accepted"){assert.equal(a.confidence,760000n);assert.ok(guidance(f).length>0)}
  assert.deepEqual(replayNavigationReportTrust(f.world,r.record.id,f.reports).result,r.result);
 }
});
test("ranked trust rejects stale and foreign credibility without mutating the actual report",()=>{
 const {f,e,trust}=trustChoiceFixture(),foreign=sourceEvaluation(f,2n);sync(f);const before=f.world.checkpoint();
 assert.throws(()=>chooseTrust(f,e,foreign,"trust.760000"),/actor-owned/);
 const other=credibilityFixture();assert.throws(()=>chooseNavigationReportTrust({...f,exchange:other.exchange,actor:1n,expression:e.id,trustEvidence:trust.id,profile:"reference.trust-choice",appraise:trustChoiceAppraisal("trust.760000"),...current(f)}),/Invalid navigation trust choice/);assert.deepEqual(f.world.checkpoint(),before);
 f.world.advanceLifecycle(1n);sync(f);const cp=f.world.checkpoint();assert.throws(()=>chooseTrust(f,e,trust,"trust.760000"),/actor-owned/);assert.deepEqual(f.world.checkpoint(),cp);
});

function intakeFixture({world,from,policy="encode.1000000",thirdActor=false,commit=true}={}){
 const f=memoryFixture({...(world?{world}:{}),thirdActor}),scheduler=new ActivationScheduler({world:f.world}),commitments=commit?installActivityCommitments(scheduler):null;
 from??=f.world.eventCount;
 const intake=installNavigationIntake(scheduler,{...f,id:"intake-episode",from,commitments,channels:["attention"],appraisalProfile:policy,syncBudget:1,pageSize:2,appraise:x=>{
  assert.ok(x.alternatives.every(o=>o.view.report.origin===undefined&&o.view.report.hops===undefined&&o.view.report.fidelity===undefined));return trustChoiceAppraisal(policy)(x);
 }});
 return {...f,scheduler,commitments,intake,from};
}
function runIntake(f,target=f.world.time,budget=1){let i=0;while(!f.scheduler.advance(target,{budget}).complete)if(++i>10000)throw Error("Intake did not settle");return f.intake.state()}
const intakeRecord=f=>f.world.events(f.intake.state().lastDecision-1,1)[0].evidence.cognitiveChoice;
test("new accepted report awakens exact recipient's motivated memory encoding without automatic belief formation",()=>{
 const f=intakeFixture();survey(f);const ab=sendTo(f,prepare(f),0n,1n);const s=runIntake(f);assert.equal(s.choices,1);const d=intakeRecord(f);
 assert.equal(d.decision.selected,"encode.1000000");assert.equal(d.result.status,"encoded");assert.ok(d.offers.some(o=>o.id==="admit"));assert.equal(f.intake.replay(s.lastDecision).result.effect,d.result.effect);
 memorySync(f);const m=f.memory.projectEncoding(1n,d.result.effect);assert.equal(m.sourceEvent,ab.a.id);assert.equal(m.strength,U);assert.equal(inspectBelief(f).status,"unknown");
 assert.equal(f.commitments.canAcquireChannels(1n,"other-attention",1n,["attention"]),false);assert.equal(f.commitments.canAcquireChannels(1n,"movement",1n,["locomotion"]),true);
 runIntake(f,1n);assert.equal(f.commitments.owner(1n),null);
});
test("same received report supports independently chosen direct belief admission, weaker encoding or inaction",()=>{
 for(const policy of ["admit","encode.500000","none"]){
  const f=intakeFixture({policy});survey(f);sendTo(f,prepare(f),0n,1n);runIntake(f);const d=intakeRecord(f);
  assert.equal(d.decision.selected,policy==="none"?null:policy);assert.equal(inspectBelief(f).status,policy==="admit"?"supported":"unknown");
  memorySync(f);assert.equal(f.memory.stats().activeEncodings,policy==="encode.500000"?1:0);
  if(policy==="encode.500000")assert.equal(f.memory.projectEncoding(1n,d.result.effect).strength,500000n);
  if(policy==="none")assert.equal(f.commitments.owner(1n),null);
 }
});
test("withheld report can motivate encoding but not named belief intake; busy or declined reports do not create memories",()=>{
 const f=intakeFixture({thirdActor:true,commit:false});survey(f);const a=sendTo(f,prepare(f),0n,1n),b=sendTo(f,relay(f,1n,a.e.id,{attribution:"withheld",available:false}),1n,2n);runIntake(f);const d=intakeRecord(f);
 assert.equal(d.actor,2n);assert.ok(!d.offers.some(o=>o.id==="admit"));const r=f.memory.projectEncoding(2n,d.result.effect);assert.equal(r.sourceEvent,b.a.id);assert.equal(r.content.observer,null);assert.equal(r.content.available,false);
 const g=intakeFixture();assert.equal(g.commitments.acquire(1n,"work",10n),true);survey(g);sendTo(g,prepare(g),0n,1n);sendTo(g,prepare(g),0n,1n,U,false);const s=runIntake(g);assert.equal(s.choices,0);assert.equal(s.blocked,1);memorySync(g);assert.equal(g.memory.stats().activeEncodings,0);
});
test("event-driven report intake restores committed memory and channel release at the same journal frontier",()=>{
 const a=intakeFixture();survey(a);sendTo(a,prepare(a),0n,1n);runIntake(a);const sp=a.scheduler.checkpoint(),wp=a.world.checkpoint(),b=intakeFixture({world:MacroWorld.fromCheckpoint(wp),from:a.from});b.scheduler.restoreCheckpoint(sp);
 runIntake(a,2n,7);runIntake(b,2n,1);assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.deepEqual(a.intake.state(),b.intake.state());memorySync(a);memorySync(b);assert.deepEqual(a.memory.stats(),b.memory.stats());
});

test("intake respects an already encoded source and does not create a second memory",()=>{
 const f=intakeFixture({policy:"admit"});survey(f);const a=sendTo(f,prepare(f),0n,1n),existing=encodeReport(f,a.a);
 runIntake(f);const d=intakeRecord(f);assert.deepEqual(d.offers.map(o=>o.id),["admit"]);assert.equal(d.result.status,"ingested");assert.equal(inspectBelief(f).status,"supported");
 memorySync(f);assert.equal(f.memory.stats().activeEncodings,1);assert.equal(f.memory.projectEncoding(1n,existing.id).sourceEvent,a.a.id);
});

function concernFixture({world,from,policy="resolve",memoryPolicy={},commit=true,...options}={}){
 const f=memoryFixture({...(world?{world}:{}),memoryPolicy}),scheduler=new ActivationScheduler({world:f.world}),commitments=commit?installActivityCommitments(scheduler):null;
 from??=f.world.eventCount;
 const concerns=installNavigationConcerns(scheduler,{...f,id:"route-concerns",from,commitments,appraisalProfile:policy,pageSize:2,syncBudget:1,...options,appraise:x=>{
  const alternatives=x.alternatives;let preferred;
  if(policy==="silent")preferred=null;
  else if(policy==="reconsider"||policy==="reconsider-open")preferred=alternatives.find(o=>o.id.includes(".revise.")&&o.view.alternative.after.status==="supported"&&o.view.alternative.after.value===(policy==="reconsider-open"))??alternatives.find(o=>o.id.includes(".evaluate."));
  else preferred=alternatives.find(o=>o.id.endsWith(".admit.route"))??alternatives.find(o=>o.id.endsWith(".evaluate.route"))??alternatives.find(o=>o.id.endsWith(".recall.route"));
  assert.ok(alternatives.every(o=>o.view.concern.cue.available===undefined&&o.view.concern.cue.observer===undefined&&o.view.concern.cue.origin===undefined));
  return trustChoiceAppraisal(preferred?.id??"none")(x);
 }});
 return {...f,scheduler,commitments,concerns,from};
}
function runConcerns(f,t=f.world.time,budget=1){let n=0;while(!f.scheduler.advance(t,{budget}).complete)if(++n>10000)throw Error("Route concerns stalled");return f.concerns.state()}
const concernRecord=f=>f.world.events(f.concerns.state().state.lastDecision-1,1)[0].evidence.cognitiveChoice;
test("actor-owned memory discovers a route concern without configured topics; recall, admission and evaluation are independently selected",()=>{
 const f=concernFixture();survey(f);const r=sendTo(f,prepare(f),0n,1n);runConcerns(f);assert.equal(f.concerns.state().state.opened,0);
 const e=encodeReport(f,r.a);runConcerns(f);const d=concernRecord(f);assert.equal(d.decision.selected,"c"+e.id+".recall.route");assert.equal(d.result.status,"selected");assert.equal(inspectBelief(f).status,"unknown");
 runConcerns(f,1n);assert.equal(concernRecord(f).decision.selected,"c"+e.id+".admit.route");assert.equal(inspectBelief(f).status,"supported");
 runConcerns(f,3n);const evalRecord=concernRecord(f);assert.equal(evalRecord.decision.selected,"c"+e.id+".evaluate.route");assert.equal(f.concerns.state().state.resolved,1);assert.equal(f.concerns.state().state.opened,1);assert.equal(f.concerns.state().state.renewed,0);
 beliefSync(f);assert.equal(beliefSource(f,{id:evalRecord.result.effect}).observation.available,true);
});
test("a busy actor can later recall a retained cue, without resurrecting a forgotten memory",()=>{
 const f=concernFixture({memoryPolicy:{maximumAge:1n}});assert.equal(f.commitments.acquire(1n,"work",10n),true);survey(f);const r=sendTo(f,prepare(f),0n,1n);encodeReport(f,r.a);
 runConcerns(f);runConcerns(f,1n);assert.equal(f.concerns.state().state.blocked,2);assert.equal(f.concerns.state().state.choices,0);f.commitments.release(1n,"work");
 runConcerns(f,3n);assert.equal(concernRecord(f).result.status,"below-threshold");assert.equal(inspectBelief(f).status,"unknown");assert.ok(f.concerns.concerns(1n).length);
});
test("admitted contrary evidence renews a cue and motivates revision before supported evaluation",()=>{
 const f=concernFixture({policy:"reconsider"});survey(f);const r=sendTo(f,prepare(f),0n,1n);const a=admit(f,r.a).event;
 f.world.setCondition({region:"a",id:"open",value:false,reason:"Contrary observation"});const own=survey(f,"ab",1n),b=admit(f,own,firsthandNavigationBelief).event;
 assert.equal(inspectBelief(f).status,"contested");runConcerns(f);const revision=concernRecord(f);assert.equal(revision.decision.selected,"c"+b.id+".revise.route."+a.id);assert.equal(revision.result.status,"revised");assert.equal(inspectBelief(f).value,false);assert.equal(f.concerns.state().state.renewed,1);
 runConcerns(f,1n);const d=concernRecord(f);assert.equal(d.decision.selected,"c"+b.id+".evaluate.route");assert.equal(f.concerns.state().state.resolved,1);beliefSync(f);assert.equal(beliefSource(f,{id:d.result.effect}).observation.available,false);
 assert.equal(f.beliefs.projectIngestion(1n,a.id).subject.edge,"ab");assert.throws(()=>f.beliefs.projectIngestion(0n,b.id),/Invalid belief ingestion witness/);
});
test("the same contested route can instead motivate retaining the reported open belief without changing physical truth",()=>{
 const f=concernFixture({policy:"reconsider-open"});survey(f);const r=sendTo(f,prepare(f),0n,1n),a=admit(f,r.a).event;
 f.world.setCondition({region:"a",id:"open",value:false,reason:"Contrary observation"});const own=survey(f,"ab",1n),b=admit(f,own,firsthandNavigationBelief).event;
 assert.equal(inspectBelief(f).status,"contested");runConcerns(f);const revision=concernRecord(f);
 assert.equal(revision.decision.selected,"c"+b.id+".revise.route."+b.id);assert.equal(revision.result.status,"revised");assert.equal(inspectBelief(f).value,true);
 assert.equal(revision.offers.find(o=>o.id==="c"+b.id+".revise.route."+a.id).view.alternative.after.value,false);
 runConcerns(f,1n);const d=concernRecord(f);assert.equal(d.decision.selected,"c"+b.id+".evaluate.route");assert.equal(f.concerns.state().state.resolved,1);
 beliefSync(f);assert.equal(beliefSource(f,{id:d.result.effect}).observation.available,true);assert.equal(f.world.condition("a","open").value,false);
});
test("sparse navigation concern checkpoint preserves actual recall witness and releases attention",()=>{
 const a=concernFixture();survey(a);const r=sendTo(a,prepare(a),0n,1n);encodeReport(a,r.a);runConcerns(a);
 const sp=a.scheduler.checkpoint(),wp=a.world.checkpoint(),b=concernFixture({world:MacroWorld.fromCheckpoint(wp),from:a.from});b.scheduler.restoreCheckpoint(sp);
 runConcerns(a,4n,7);runConcerns(b,4n);assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.deepEqual(a.concerns.state(),b.concerns.state());assert.equal(a.concerns.state().state.resolved,1);assert.equal(b.commitments.owner(1n),null);
});

function rankedEpisode({world,sourceExpression,kind="inquiry",prefer="trust.700000",fractions,beliefs=false}={}){
 const f=credibilityFixture({world,thirdActor:true}),scheduler=new ActivationScheduler({world:f.world});
 if(!world){
  survey(f);
  if(kind==="relay")sourceExpression=sendTo(f,prepare(f),0n,1n).e.id;
 }
 const config={...f,id:"ranked."+kind,seed:!world,firstAt:0n,appraisalProfile:"expression",syncBudget:1,
  rankedTrust:{credibility:f.credibility,profile:"ranked.receive",appraise:trustChoiceAppraisal(prefer),trustFractions:fractions},
  observe:()=>({perceived:true,permission:true}),attend:()=>true,perceiveSubject:()=>true,
  appraise:({phase,candidates})=>{
   assert.ok(["request","response","forward"].includes(phase));
   return trustChoiceAppraisal(phase==="response"?"report":candidates[0].id)({alternatives:candidates});
  }};
 if(beliefs)config.beliefs=createNavigationBeliefs(f);
 const episode=kind==="relay"?installNavigationRelay(scheduler,{...config,sender:1n,sourceExpression,recipients:[2n],variants:[{id:"faithful"}]}):
  installNavigationInquiry(scheduler,{...config,asker:1n,respondent:0n,node:"a",edge:"ab",mode:"walk"});
 return {...f,scheduler,sourceExpression,episode};
}
for(const kind of ["inquiry","relay"]){
 test("scheduled "+kind+" ranks receiver trust independently and restores before and after appraisal",()=>{
  const a=rankedEpisode({kind}),tick=kind==="inquiry"?2n:1n;
  const run=(f,t,budget)=>{while(!f.scheduler.advance(t,{budget}).complete){}};
  run(a,tick-1n,20);
  const restore=options=>{
   const b=rankedEpisode({kind,world:MacroWorld.fromCheckpoint(a.world.checkpoint()),sourceExpression:a.sourceExpression,...options});
   b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());return b;
  };
  const b=restore();assert.throws(()=>restore({fractions:[U]}),/Incompatible/);
  run(a,tick,20);run(b,tick,1);
  assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());
  assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
  const s=a.episode.state(),d=s.appraisalDecision??s.lastDecision;
  assert.equal(s.reason,"accepted");assert.equal(s.beliefAdmission??null,null);
  assert.equal(replayNavigationReportTrust(a.world,d,a.reports).decision.selected,"trust.700000");
  const r=a.world.events(s.appraisal-1,1)[0].evidence.navigationReport;
  assert.equal(r.trust,700000n);assert.equal(r.reporter,kind==="relay"?1n:0n);
  assert.equal(a.world.events(r.trustEvidence-1,1)[0].at,tick);
  assert.deepEqual(restore().episode.state(),s);
 });
 test("scheduled "+kind+" distinguishes nonselection, explicit refusal and discounted trust",()=>{
  for(const [prefer,reason] of [["none","appraisal-not-selected"],["decline","declined"],["trust.350000","insufficient-confidence"]]){
   const a=rankedEpisode({kind,prefer});
   while(!a.scheduler.advance(2n,{budget:1}).complete){}
   const s=a.episode.state();assert.equal(s.reason,reason);assert.equal(s.appraisal===null,prefer==="none");
   const b=rankedEpisode({kind,prefer,world:MacroWorld.fromCheckpoint(a.world.checkpoint()),sourceExpression:a.sourceExpression});
   b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());assert.deepEqual(b.episode.state(),s);
  }
  assert.throws(()=>rankedEpisode({kind,beliefs:true}),/separate motivated belief intake/);
 });
}

function acquisitionFixture({world,from,policy="survey",perceived=true,permission=true,attention=true,limit=4,access=()=>true,
 memoryPolicy={},intake=false,appraisal=null,effort=null,informationValuation=null,recallWindow=4n}={}){
 const f=memoryFixture({world,thirdActor:true,credentialed:true,credibilityProfile:credibilityId,memoryPolicy});
 const scheduler=new ActivationScheduler({world:f.world}),commitments=installActivityCommitments(scheduler);
 f.credibility=createNavigationCredibility(f);from??=f.world.eventCount;
 const views=[];
 const ledger=effort&&workLedger(f.world,effort.initial);
 if(effort?.work)installPhysicalProduction(scheduler,{ledger,commitments,seed:!world,cycles:[{recipe:"bake",firstAt:1n,every:8n}],
  decision:{configuration:()=>({version:1}),decide:()=>true}});
 const budget=ledger?{ledger,defaultCost:1n,costs:{"he.navigation.inspect-connection":effort.survey??3n,"he.navigation.prepare-inquiry":2n}}:null;
 const acquisition={...f,profile:"source.model",limit,perceiveSubject:()=>perceived,attend:()=>attention,
  observe:({descriptor,phase})=>({perceived:access(descriptor,phase),permission}),
  rankedTrust:{credibility:f.credibility,profile:"trust.model",appraise:trustChoiceAppraisal("trust.700000")},
  appraise:({phase,candidates})=>trustChoiceAppraisal(phase==="request"?"request":candidates.some(x=>x.id==="report")?"report":"refuse")({alternatives:candidates})};
 if(intake)installNavigationIntake(scheduler,{...f,from,id:"new-report",commitments,channels:["encoding"],appraisalProfile:"choose-encoding",appraise:trustChoiceAppraisal("encode.1000000")});
 const concerns=installNavigationConcerns(scheduler,{...f,acquisition,id:"find",from,commitments,syncBudget:1,pageSize:2,effort:budget,informationValuation,recallWindow,appraisalProfile:policy,appraise:informationValuation?undefined:x=>{
  const a=x.alternatives;views.push(a);
  if(appraisal)return appraisal(x);
  const order=policy==="survey"?["admit.survey","inspect.route"]:policy==="compare"?["compare.survey","inspect.route"]:
   policy==="ask"?["ask.0"]:policy==="recall"?["ask.0","recall.route"]:[];
  const selected=order.map(s=>a.find(o=>o.id.endsWith("."+s))).find(Boolean);
  return trustChoiceAppraisal(selected?.id??"none")(x);
 }});
 return {...f,from,commitments,concerns,scheduler,views,ledger};
}
function seedReport(f,{encode=false,actor=0n,edge="ab"}={}){
 survey(f,edge,actor);const r=sendTo(f,prepare(f,edge,actor),actor,1n);
 if(encode)encodeReport(f,r.a);else admit(f,r.a);
 return r;
}
const restoreAcquisition=(a,options={})=>{
 const b=acquisitionFixture({world:MacroWorld.fromCheckpoint(a.world.checkpoint()),from:a.from,...options});
 b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());return b;
};
const offeredSources=f=>f.views[0].map(o=>o.view.alternative.source).filter(Boolean);
test("one concern ranks recall, known contact and recognized local inspection without forecasting the answer",()=>{
 const open=acquisitionFixture(),closed=acquisitionFixture();
 for(const f of [open,closed]){
  seedReport(f);
  if(f===closed)f.world.setCondition({region:"a",id:"open",value:false,reason:"Physical change outside reported knowledge"});
  runConcerns(f);
  const d=concernRecord(f);assert.equal(d.result.status,"observed");
  assert.ok(d.offers.some(o=>o.id.endsWith("recall.route")));
  assert.deepEqual(offeredSources(f).map(s=>s.kind),["person","local"]);
  assert.equal(f.concerns.pendingInquiries().length,0);
  const proof=projectSharedAction(f.world,d.result.effect);
  assert.equal(proof.evidence.action,observeAction);assert.equal(proof.evidence.actor,1n);
  assert.equal(inspectBelief(f).value,true);
  assert.equal(f.concerns.replay(f.concerns.state().state.lastDecision).result.effect,d.result.effect);
  sync(f);assert.equal(f.discovery.knownObservation(1n,beliefSubject).observation.available,f===open);
 }
 assert.deepEqual(open.views,closed.views);
 const b=restoreAcquisition(closed);runConcerns(b,1n);runConcerns(closed,1n,40);
 assert.equal(concernRecord(b).result.status,"ingested");
 assert.equal(inspectBelief(b).status,"contested");
 assert.deepEqual(b.world.checkpoint(),closed.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),closed.scheduler.checkpoint());
});
test("survey can motivate directed learning instead of admission and never silently compares an older observation",()=>{
 const f=acquisitionFixture({policy:"compare"});seedReport(f);
 f.world.setCondition({region:"a",id:"open",value:false,reason:"Contradiction"});runConcerns(f,1n);
 assert.equal(concernRecord(f).result.status,"learned");assert.equal(sourceScore(f).score,455000n);
 assert.equal(inspectBelief(f).evidence.length,1);assert.equal(sourceScore(f,0n,1n).samples,0);
 const g=acquisitionFixture({policy:"compare"});survey(g);g.world.advanceLifecycle(1n);
 const report=sendTo(g,prepare(g),0n,1n);admit(g,report.a);runConcerns(g,2n);
 assert.ok(!g.views.flat().some(o=>o.id.endsWith(".compare.survey")));assert.equal(sourceScore(g).samples,0);
});
test("a prepared question resumes through real inquiry, ranked trust and independent encoding with exact restore",()=>{
 const options={policy:"ask",intake:true},a=acquisitionFixture(options);seedReport(a);
 runConcerns(a);const [row]=a.concerns.pendingInquiries();
 assert.equal(row.state.phase,"response");assert.equal(row.state.question,concernRecord(a).result.effect);
 assert.equal(projectSharedAction(a.world,row.state.request).evidence.parameters.recipient,0n);
 const b=restoreAcquisition(a,options);assert.throws(()=>restoreAcquisition(a,{...options,limit:2}),/Incompatible/);
 runConcerns(a,1n,30);runConcerns(b,1n);const [responded]=b.concerns.pendingInquiries();
 assert.equal(responded.state.phase,"appraisal");
 const c=restoreAcquisition(b,options);
 for(const f of [a,b,c]){
  runConcerns(f,2n,f===a?100:1);sync(f);
  const r=f.reports.inspect(1n,responded.state.response);
  assert.equal(r.status,"accepted");assert.equal(r.trust,700000n);
  assert.equal(inspectBelief(f).evidence.length,1);
  memorySync(f);assert.equal(f.memory.stats().activeEncodings,2);assert.ok(f.world.events(0,f.world.eventCount).some(e=>e.evidence?.typedMemory?.sourceEvent===r.eventId));
  assert.deepEqual(f.world.checkpoint(),a.world.checkpoint());assert.deepEqual(f.scheduler.checkpoint(),a.scheduler.checkpoint());
 }
});
test("unperceived, unauthorized, unavailable or unrecognized inspection cannot create physical evidence",()=>{
 for(const options of [{perceived:false},{permission:false},{access:(_,phase)=>phase!=="commit"},{revoke:true},{busy:true},{policy:"none"}]){
  const f=acquisitionFixture(options);seedReport(f);
  if(options.revoke){sync(f);f.knowledge.change({actor:1n,kind:"capability",id:navigationObservationCapability,known:false,...current(f)})}
  if(options.busy)assert.ok(f.commitments.acquire(1n,"work",2n));
  runConcerns(f);sync(f);
  assert.equal(f.discovery.knownObservation(1n,beliefSubject),null);
  assert.equal(f.concerns.pendingInquiries().length,0);
  if(options.busy)assert.equal(f.views.length,0);
  else if(options.access)assert.equal(concernRecord(f).result.status,"blocked");
  else if(options.policy)assert.equal(concernRecord(f).decision.selected,null);
  else assert.ok(!offeredSources(f).some(s=>s.kind==="local"));
 }
});

test("only a current contact or a remembered identity can supply a respondent, including after attribution loss",()=>{
 for(const forget of [true,false]){
  const f=acquisitionFixture({policy:"recall",memoryPolicy:{halfLife:1n,attributionPolicy:{observerThreshold:600000n,reporterThreshold:forget?600000n:400000n}}});
  survey(f);const a=sendTo(f,prepare(f),0n,2n);
  const r=sendTo(f,relay(f,2n,a.e.id,{attribution:"withheld"}),2n,1n);
  encodeReport(f,r.a);
  assert.ok(f.commitments.acquire(1n,"work",1n));runConcerns(f,0n);
  f.commitments.release(1n,"work");runConcerns(f,1n);
  assert.ok(!offeredSources(f).some(s=>s.kind==="person"));
  assert.equal(concernRecord(f).result.status,"selected");
  runConcerns(f,3n);
  const people=f.views.at(-1).map(o=>o.view.alternative.source?.person).filter(x=>x!==undefined);
  assert.deepEqual(people,forget?[]:[2n]);
 }
});

test("shared effort makes a costly survey lose to recall, with real expenditure and completed rest recovery",()=>{
 const options={effort:{initial:1n},informationValuation:{},recallWindow:2n},f=acquisitionFixture(options);
 seedReport(f,{encode:true});runConcerns(f);
 const d=concernRecord(f),decision=f.concerns.state().state.lastDecision;
 assert.equal(d.result.status,"selected");
 assert.equal(d.decision.candidates.find(c=>c.id.endsWith("inspect.route")).reason,"insufficient-opening-resource");
 assert.equal(f.ledger.effortState(1n).available,0n);
 assert.throws(()=>f.ledger.chargeChoiceEffort({actor:1n,decision,...current(f)}),/frontier/);
 runConcerns(f,1n);assert.equal(f.concerns.state().state.choices,1);
 const b=restoreAcquisition(f,options);
 assert.deepEqual(b.ledger.effortState(1n),f.ledger.effortState(1n));
 assert.throws(()=>restoreAcquisition(f,{...options,effort:{initial:1n,survey:2n}}),/Incompatible/);
 for(const a of [f,b]){
  const start=a.ledger.rest({actor:1n,phase:"start",start:null,assent:true},current(a));
  assert.equal(a.ledger.effortState(1n).available,0n);
  runConcerns(a,2n);
  a.ledger.rest({actor:1n,phase:"finish",start:start.eventId,assent:true},current(a));
  assert.equal(a.ledger.effortState(1n).available,3n);
  runConcerns(a,3n);
  assert.equal(concernRecord(a).result.status,"observed");assert.equal(a.ledger.effortState(1n).available,0n);
 }
 assert.deepEqual(b.world.checkpoint(),f.world.checkpoint());
 assert.deepEqual(restoreAcquisition(f,options).ledger.effortState(1n),f.ledger.effortState(1n));
});
test("information valuation responds to uncertainty, credibility, independence and cost without a preferred candidate",()=>{
 for(const [initial,inspection,expected] of [[5n,950000n,"observed"],[5n,400000n,"prepared"],[1n,400000n,"selected"]]){
  const f=acquisitionFixture({effort:{initial},informationValuation:{inspection}});
  seedReport(f,{encode:true});runConcerns(f);
  assert.equal(concernRecord(f).result.status,expected);
  assert.equal(f.ledger.effortState(1n).available,initial-({observed:3n,prepared:2n,selected:1n})[expected]);
 }
 const g=acquisitionFixture({effort:{initial:5n},informationValuation:{evaluation:0n}});
 seedReport(g);runConcerns(g);assert.equal(concernRecord(g).decision.selected,null);assert.equal(g.ledger.effortState(1n).available,5n);
});

test("a contact known through another topic competes on learned credibility without exposing private knowledge",()=>{
 for(const knows of [false,true]){
  const f=acquisitionFixture({informationValuation:{inspection:400000n}});
  // Two contacts, one independent comparison. Recipient has seen only
  // the side road personally. Hearing about it does not imply an answer.
  if(knows)survey(f,"ab",2n);
  survey(f,"ac",2n);const side=sendTo(f,prepare(f,"ac",2n),2n,1n);
  const learned=learnSource(f,side.a,survey(f,"ac",1n));
  seedReport(f,{encode:true});runConcerns(f);
  const d=concernRecord(f),chosen=d.offers.find(o=>o.id===d.decision.selected);
  assert.equal(chosen.view.alternative.source.person,2n);
  assert.equal(chosen.view.alternative.source.credibility.score,760000n);
  assert.ok(chosen.causes.includes(learned.event.id));
  assert.equal(d.offers.filter(o=>o.view.alternative.source?.kind==="person").length,2);
  const [{state}]=f.concerns.pendingInquiries();assert.equal(projectSharedAction(f.world,state.request).evidence.parameters.recipient,2n);
  runConcerns(f,1n);
  const response=f.world.events(0,f.world.eventCount).find(e=>e.evidence?.sharedAction?.actor===2n&&e.causes.includes(state.requestInterpretation));
  assert.equal(response.evidence.sharedAction.parameters.meaning,knows?reportMeaning:refusal);
  assert.equal(f.concerns.pendingInquiries().length,knows?1:0);
  assert.equal(inspectBelief(f).status,"unknown");
 }
});
test("a selected survey feeds separately motivated belief evaluation and causal route planning in both physical states",()=>{
 for(const open of [true,false]){
  const f=acquisitionFixture({informationValuation:{}});seedReport(f,{encode:true});
  if(!open)f.world.setCondition({region:"a",id:"open",value:false,reason:"Route disruption"});
  runConcerns(f,3n);
  const d=concernRecord(f);assert.equal(d.result.status,"supported");beliefSync(f);
  const source=beliefSource(f,{id:d.result.effect});
  assert.equal(source.kind,"firsthand");assert.equal(source.observation.available,open);
  const navigation=new PerceivedNavigation({knownGraph:graph});
  const e=commitRouteDecision(f.world,{...current(f),navigation,topologyVersion:"v1",nodeRegions:new Map(nodes.map(n=>[n.id,n.region])),
   actor:1n,from:"a",to:"b",mode:"walk",observations:[source.observation]});
  assert.equal(e.evidence.routeDecision.decision.status,open?"found":"unreachable");assert.ok(e.causes.includes(d.result.effect));
  assert.equal(explainRouteDecision(f.world,{actor:1n,eventId:e.id,navigation,topologyVersion:"v1"}).classification,"verified-route-model-replay");
  assert.equal(f.world.locate(1n).region,"a");
 }
});
test("busy or inattentive recipients do not hear a question or fabricate a response",()=>{
 for(const attention of [true,false]){
  const f=acquisitionFixture({policy:"ask",attention});seedReport(f);
  if(attention)f.commitments.acquire(0n,"work",2n);
  runConcerns(f);
  assert.equal(concernRecord(f).result.status,"prepared");
  assert.equal(f.concerns.pendingInquiries().length,0);
  assert.ok(!f.world.events(0,f.world.eventCount).some(e=>e.evidence?.localSignal?.recipient===0n&&e.evidence.localSignal.phase==="interpretation"));
 }
});

function workLedger(world,initial){
 const units=["flour","bread"];
 return new EconomicLedger(world,{version:1,source:"ordinary-day",
  accounts:units.flatMap(unit=>{
   const opening=unit==="flour"?1n:0n;
   return [{id:unit,unit,owner:{kind:"individual",id:"1"},opening,signers:[1n]},
    {id:unit+".boundary",unit,owner:{kind:"boundary",id:"opening"},opening:-opening,signers:[]}];
  }),
  settlement:{version:1,units:units.map(unit=>({unit,form:"physical",denomination:"lot",issuer:"local"})),credentials:[],terminals:[],acceptance:[],custody:{version:1,sites:[],initial:[]}},
  production:[{actor:1n,region:"a",id:"bake",requires:[],duration:1n,effort:3n,inputs:[{account:"flour",boundary:"flour.boundary",quantity:1n}],outputs:[{account:"bread",boundary:"bread.boundary",quantity:1n}]}],
  effort:[{actor:1n,capacity:5n,initial,restDuration:1n,restRecovery:3n}]});
}
test("ordinary production and information acquisition draw on the same finite balance across cooperative restore",()=>{
 for(const recall of [300000n,950000n]){
  const options={informationValuation:{recall},effort:{initial:5n,work:true}},a=acquisitionFixture(options);
  seedReport(a,{encode:true});runConcerns(a);
  const inspected=recall===300000n;
  assert.equal(concernRecord(a).result.status,inspected?"observed":"selected");
  const debit=a.ledger.effortState(1n).lastEvent;
  const b=restoreAcquisition(a,options);
  runConcerns(a,2n,100);
  let n=0;while(!b.scheduler.advanceCooperative(2n,{workBudget:1,reconcileBatch:1,planBatch:1}).complete)if(++n>10000)throw Error("Work stalled");
  assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
  assert.equal(b.ledger.account("flour").balance,inspected?1n:0n);
  assert.equal(b.ledger.account("bread").balance,inspected?0n:1n);
  const start=b.world.events(0,b.world.eventCount).find(e=>e.activityId==="economy.production-start.v1");
  if(inspected)assert.equal(start,undefined);else assert.ok(start.causes.includes(debit));
  assert.deepEqual(restoreAcquisition(b,options).ledger.effortState(1n),b.ledger.effortState(1n));
 }
});

test("pending acquisition rejects a substituted choice, changed question and invalid response cadence",()=>{
 const options={policy:"ask"},a=acquisitionFixture(options);
 seedReport(a);runConcerns(a,1n);
 for(const change of [r=>r.decision--,r=>r.state.question=r.state.payload,r=>r.state.nextAt++,r=>r.state.lastDecision=r.decision]){
  const b=acquisitionFixture({...options,world:MacroWorld.fromCheckpoint(a.world.checkpoint()),from:a.from});
  const saved=a.scheduler.checkpoint(),row=saved.rules.find(r=>r.id==="shared.navigation-acquisition.find").state.rows[0];
  change(row);assert.throws(()=>b.scheduler.restoreCheckpoint(saved),/cognitive choice history|prepared inquiry question|pending inquiry|scheduled trust decision/);
 }
});
test("a model cannot grant effort to itself or bypass a missing actor profile",()=>{
 const f=acquisitionFixture({effort:{initial:1n},appraisal:x=>{
  const a=trustChoiceAppraisal(x.alternatives[0].id)(x);a.initial.effort=100n;return a;
 }});
 seedReport(f);const count=f.world.eventCount;
 assert.throws(()=>runConcerns(f),/belongs to ledger/);
 assert.equal(f.world.eventCount,count);assert.equal(f.ledger.effortState(1n).available,1n);assert.equal(f.commitments.owner(1n),null);
 const g=acquisitionFixture({effort:{initial:5n}});survey(g);
 const report=sendTo(g,prepare(g),0n,2n);encodeReport(g,report.a,2n);runConcerns(g);
 assert.equal(g.views.length,0);assert.equal(g.concerns.state().state.blocked,1);
});

test("actor delta compares an explicitly recalled route with a new report without reading live availability",()=>{
 const f=memoryFixture(),first=survey(f),ab=sendTo(f,prepare(f),0n,1n);
 encodeReport(f,ab.a);
 f.world.advanceLifecycle(5n);
 f.world.setCondition({region:"a",id:"open",value:false,reason:"Closure"});
 const next=survey(f),updated=sendTo(f,prepare(f),0n,1n),remembered=recallReport(f);
 f.world.setCondition({region:"a",id:"open",value:true,reason:"Unobserved reopening"});
 const bind=g=>routeAvailabilityAssessments({...g,topologyVersion:"v1",mode:"walk"});
 const assessment=bind(f),actor=1n;
 assert.throws(()=>assessment.evaluate({actor,sources:[ab.a.id],...current(f)}),/contemporaneous/);
 const e=assessment.evaluate({actor,sources:[remembered.id,updated.a.id],...current(f)});
 const {result}=assessment.replay(actor,e.id);
 assert.equal(result.current.source,"reported");assert.equal(result.current.observedAt,next.at);
 assert.equal(result.current.value,false);assert.equal(result.previous.value,true);
 assert.equal(result.previous.source,"memorized");assert.equal(result.previous.observedAt,first.at);
 assert.equal(result.delta.symbol,"↔");assert.equal(f.world.condition("a","open").value,true);
 const restored=memoryFixture({world:MacroWorld.fromCheckpoint(f.world.checkpoint())});
 memorySync(restored);
 assert.deepEqual(bind(restored).replay(actor,e.id).result,result);
});

test("incompatible retellings of the same route observation establish conflict, not a reopening",()=>{
 const f=memoryFixture({thirdActor:true});survey(f);
 const ab=sendTo(f,prepare(f),0n,1n);
 const correct=sendTo(f,relay(f,1n,ab.e.id),1n,2n);
 const altered=sendTo(f,relay(f,1n,ab.e.id,{attribution:"withheld",available:false}),1n,2n);
 const assessment=routeAvailabilityAssessments({...f,topologyVersion:"v1",mode:"walk"});
 const e=assessment.evaluate({actor:2n,sources:[correct.a.id,altered.a.id],...current(f)});
 const {result}=assessment.replay(2n,e.id);
 assert.equal(result.delta.symbol,"≠");assert.equal(result.current.value,false);
 assert.equal(result.previous,null);assert.equal(result.current.source,"reported");
 assert.ok(!Object.hasOwn(result.current,"observer"));
});
