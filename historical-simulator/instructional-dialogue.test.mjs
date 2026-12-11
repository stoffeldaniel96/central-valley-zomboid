import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {createReferenceActionRuntime} from "./reference-shared-actions.mjs";
import {LocalSemanticExchange,perceptionCapability} from "./local-semantic-exchange.mjs";
import {installInstructionalDialogue} from "./instructional-dialogue.mjs";
import {replayLocalExpressionDecision} from "./local-expression-choice.mjs";
import {buildCoverageInventory} from "./semantic-coverage.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";

const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url),"utf8")));
const speech="cogr.common-person/concept/speak-action",prefix="cogr.common-communication/concept/",request=prefix+"request",accept=prefix+"accept",refusal=prefix+"refusal",concept=prefix+"acknowledge",cap="communication.speak_local";
const profile={id:"dialogue.knowledge",capabilities:[cap,perceptionCapability],cohorts:[{id:"learner",ranges:[{start:0n,end:1n}],knowledge:[speech,request,accept,refusal],capabilities:[cap,perceptionCapability]},{id:"instructor",ranges:[{start:1n,end:2n}],knowledge:[speech,request,accept,refusal,concept],capabilities:[cap,perceptionCapability]}]};
const lesson={learner:0n,instructor:1n,concept,minExamples:2};
const limits={horizonTicks:4,discountTicks:4,maxDepth:2,maxNodes:64};
function appraisal({phase,candidates,known},policy){
 const response=phase==="response",initial={goal:known&&phase==="request"?1n:0n,independence:0n},metrics={goal:{quantity:"goal",unit:"ratio",scale:1n},independence:{quantity:"independence",unit:"ratio",scale:1n}};
 const motivation={version:1,id:"dialogue-motive",forces:[{id:"goal",metric:"goal",unit:"ratio",channel:"goal",lower:1,scale:1},{id:"independence",metric:"independence",unit:"ratio",channel:"independence",lower:1,scale:1}],activation:[{force:"goal",above:0},{force:"independence",above:0}],tradeoff:{channelWeights:{goal:response&&policy==="refuse"?1:2,independence:response&&policy==="refuse"?2:1}}};
 const deny=policy==="no-request"&&phase==="request"||policy==="no-response"&&response||policy==="no-acquire"&&phase==="acquisition"||policy==="no-use"&&phase==="use";
 return {initial,metrics,motivation,resources:[],limits,candidates:candidates.map(c=>({id:c.id,costs:{},delta:deny?{}:c.id==="refuse"?{independence:1n}:{goal:1n},...(phase==="request"&&policy==="prefer-other"?{successBps:c.recipient===2n?10000:2500}:{})}))};
}
function fixture({world,seed=true,policy="willing",attention=true,syncBudget=1,measure=false,appraisalProfile=policy,multiple=false,otherKnows=true}={}){
 if(!world){world=new MacroWorld({id:"instructional-dialogue",count:3n,initialState:"susceptible"});world.partition("world",[{id:"a",count:3n},{id:"b",count:0n}])}
 const scheduler=new ActivationScheduler({world}),knowledge=new ActorSemanticKnowledge({world,corpus,...profile,cohorts:multiple?[...profile.cohorts,{id:"other-instructor",ranges:[{start:2n,end:3n}],knowledge:[speech,request,accept,refusal,...(otherKnows?[concept]:[])],capabilities:[cap,perceptionCapability]}]:profile.cohorts}),exchange=new LocalSemanticExchange({world,corpus,actorKnowledge:knowledge,lessons:multiple?[lesson,{...lesson,instructor:2n}]:[lesson]});
 const {runtime}=createReferenceActionRuntime({world,corpus,actorKnowledge:knowledge,speechProjectionTicks:1});
 const dialogue=installInstructionalDialogue(scheduler,{runtime,knowledge,exchange,topic:"acknowledgement-lesson",learner:0n,...(multiple?{instructors:[1n,2n]}:{instructor:1n}),concept,firstAt:0n,every:1n,seed,appraisalProfile,appraise:x=>appraisal(x,policy),observe:()=>({perceived:true,permission:true}),attend:x=>typeof attention==="function"?attention(x):attention,syncBudget,measure});
 return {world,scheduler,knowledge,exchange,runtime,dialogue};
}
const run=(f,t=5n)=>{while(!f.scheduler.advance(t,{budget:7}).complete){}return f.dialogue.state()};
const sync=f=>{while(!f.knowledge.sync({budget:16}).complete){}while(!f.exchange.sync({budget:16}).complete){}};
const decisions=f=>f.world.events().filter(e=>e.evidence?.localExpressionDecision);
const expressions=f=>f.world.events().filter(e=>e.evidence?.sharedAction?.action===speech);
const grants=f=>f.world.events().filter(e=>e.evidence?.semanticKnowledge?.version===2);
test("agent-selected request, independent acceptance, actual examples, acquisition and later shared concept use close the loop",()=>{
 const f=fixture({measure:true}),s=run(f);assert.equal(s.reason,"learned-and-used");assert.equal(s.examples.length,2);
 assert.deepEqual(expressions(f).map(e=>[e.at,e.evidence.sharedAction.actor,e.evidence.sharedAction.parameters.meaning]),[[0n,0n,request],[1n,1n,accept],[2n,0n,accept],[3n,1n,concept],[4n,1n,concept],[5n,0n,concept]]);
 assert.equal(grants(f).length,1);assert.equal(s.grant,grants(f)[0].id);assert.ok(expressions(f).at(-1).causes.includes(s.grant));
 sync(f);assert.equal(f.knowledge.inspect(0n,"concept",concept).known,true);assert.equal(f.knowledge.inspect(2n,"concept",concept).known,false);
 for(const x of s.examples)assert.equal(f.exchange.read(0n,x.expression).status,"unrecognized");
 assert.equal(f.exchange.read(1n,expressions(f).at(-1).id).meaning,concept);
 assert.deepEqual(decisions(f).map(e=>e.evidence.localExpressionDecision.decision.selected),["request","accept","ready","demonstrate","demonstrate","use"]);
 const response=decisions(f)[1];assert.ok(response.causes.includes(s.request.interpretation));assert.ok(expressions(f)[1].causes.includes(s.request.interpretation));
 const demonstrations=expressions(f).slice(3,5);assert.ok(demonstrations[0].causes.includes(s.readiness.interpretation));assert.ok(demonstrations[1].causes.includes(demonstrations[0].id));assert.ok(!demonstrations[1].causes.includes(s.examples[0].interpretation));assert.ok(response.evidence.localExpressionDecision.decision.candidates.some(c=>c.id==="refuse"&&c.eligible));
 assert.ok(decisions(f).at(-1).causes.includes(s.grant));
 for(const e of decisions(f)){const d=e.evidence.localExpressionDecision;assert.deepEqual(rankIndividualChoices({actor:d.actor,subject:d.subject,opening:d.opening,resources:d.resources,motivation:d.motivation,limits:d.limits,choices:d.choices,graph:d.graph}),d.decision)}
 const before=f.world.checkpoint();
 for(const e of decisions(f)){const replay=replayLocalExpressionDecision(f.world,e.id);assert.deepEqual(replay.decision,e.evidence.localExpressionDecision.decision);assert.equal(replay.expression,e.evidence.localExpressionDecision.expression)}
 assert.deepEqual(f.world.checkpoint(),before);
 const inventory=buildCoverageInventory({corpus,actionRuntime:f.runtime,opportunityRegistries:[f.dialogue]});assert.equal(inventory.opportunities[0].id,"local.expression");assert.equal(inventory.scope.runEvidence,"scoped-opportunity-assessments");
 assert.equal(f.dialogue.coverage().rows.find(x=>x.phase==="effect"&&x.status==="returned").count,6);
});
test("recipient chooses refusal or nonresponse based on its own appraisal; no invented lesson",()=>{
 const f=fixture({policy:"refuse"});assert.equal(run(f).reason,"refused");assert.deepEqual(expressions(f).map(e=>e.evidence.sharedAction.parameters.meaning),[request,refusal]);assert.equal(grants(f).length,0);
 const g=fixture({policy:"no-response"});assert.equal(run(g).reason,"response-not-selected");assert.equal(expressions(g).length,1);assert.equal(grants(g).length,0);
 const r=decisions(g).at(-1).evidence.localExpressionDecision;assert.equal(r.actor,1n);assert.equal(r.decision.selected,null);assert.equal(r.dispatchStatus,"not-selected");assert.equal(replayLocalExpressionDecision(g.world,decisions(g).at(-1).id).decision.selected,null);
 const h=fixture({policy:"no-request"});assert.equal(run(h).reason,"request-not-selected");assert.equal(expressions(h).length,0);
});
test("inattention blocks understood request; physical separation blocks later response",()=>{
 const f=fixture({attention:false});assert.equal(run(f).reason,"request-not-understood");assert.equal(expressions(f).length,1);assert.equal(grants(f).length,0);sync(f);assert.equal(f.exchange.read(1n,expressions(f)[0].id).status,"exposed-not-perceived");
 const g=fixture();run(g,0n);g.world.transferRanges({expectedRevision:g.world.revision,from:"a",to:"b",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],reason:"Instructor leaves"});
 assert.equal(run(g).reason,"participants-unavailable");assert.equal(expressions(g).length,1);assert.equal(grants(g).length,0);
});
test("perceived instruction does not compel acquisition or use",()=>{
 const f=fixture({policy:"no-acquire"});assert.equal(run(f).reason,"acquisition-declined");assert.equal(expressions(f).length,5);assert.equal(grants(f).length,0);sync(f);assert.equal(f.knowledge.inspect(0n,"concept",concept).known,false);
 const g=fixture({policy:"no-use"});assert.equal(run(g).reason,"learned-not-used");assert.equal(expressions(g).length,5);assert.equal(grants(g).length,1);sync(g);assert.equal(g.knowledge.inspect(0n,"concept",concept).known,true);
});
test("mid-dialogue checkpoint and bounded scheduling preserve history, decision evidence and final state",()=>{
 const a=fixture();run(a,2n);const wp=a.world.checkpoint(),sp=a.scheduler.checkpoint(),b=fixture({world:MacroWorld.fromCheckpoint(wp),seed:false});b.scheduler.restoreCheckpoint(sp);
 assert.deepEqual(b.dialogue.state(),a.dialogue.state());run(a);while(!b.scheduler.advance(5n,{budget:1}).complete){}
 assert.deepEqual(b.dialogue.state(),a.dialogue.state());assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
 const bad=fixture({world:MacroWorld.fromCheckpoint(wp),seed:false,appraisalProfile:"different"});assert.throws(()=>bad.scheduler.restoreCheckpoint(sp),/Incompatible instructional dialogue checkpoint/);
});
test("telemetry does not change authoritative history",()=>{
 const a=fixture({measure:false}),b=fixture({measure:true});run(a);run(b);
 assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.equal(a.dialogue.coverage().rows.length,0);assert.ok(b.dialogue.coverage().rows.length>0);
});

test("instructor does not see private learner interpretation or stop teaching after missed perception",()=>{
 const f=fixture({attention:({phase,time})=>phase!=="demonstration"||time!==3n});const s=run(f);
 assert.equal(s.reason,"insufficient-perceived-examples");assert.equal(s.demonstrations.length,2);assert.equal(s.examples.length,1);assert.equal(grants(f).length,0);
 sync(f);assert.equal(f.exchange.read(0n,s.demonstrations[0]).status,"exposed-not-perceived");
 assert.equal(f.exchange.read(0n,s.demonstrations[1]).status,"unrecognized");
 assert.ok(expressions(f).at(-1).causes.includes(s.demonstrations[0]));
 assert.ok(!expressions(f).at(-1).causes.includes(f.exchange.read(0n,s.demonstrations[0]).exposure));
});
test("shared expression authority refuses another actor's private interpretation as causal context",()=>{
 const f=fixture();run(f,0n);sync(f);
 const id=f.dialogue.state().request.interpretation;
 const before=f.world.checkpoint();
 assert.throws(()=>f.runtime.dispatch({action:speech,inputs:{actor:0n,recipient:1n,meaning:request},fidelity:"reference-exact-person",projectionTicks:1,perceived:true,permission:true},{world:f.world,time:f.world.time,expectedRevision:f.world.revision,selected:true,admitted:true,contextEvents:[id]}),/not actor-owned/);
 assert.deepEqual(f.world.checkpoint(),before);
});

test("learner chooses between perceived candidate instructors using projected utility rather than private competence",()=>{
 const f=fixture({multiple:true,policy:"prefer-other"});const s=run(f);
 assert.equal(s.instructor,2n);assert.equal(s.reason,"learned-and-used");
 const d=decisions(f)[0].evidence.localExpressionDecision.decision;
 assert.equal(d.selected,"request.2");assert.ok(d.candidates.some(c=>c.id==="request.1"&&c.eligible));
 assert.ok(expressions(f).every(e=>e.evidence.sharedAction.actor!==1n&&e.evidence.sharedAction.parameters.recipient!==1n));
 const g=fixture({multiple:true,policy:"prefer-other",otherKnows:false});const t=run(g);
 assert.equal(t.instructor,2n);assert.equal(t.reason,"demonstration-not-selected");assert.equal(grants(g).length,0);
 assert.equal(decisions(g)[0].evidence.localExpressionDecision.decision.selected,"request.2");
 assert.ok(decisions(g).at(-1).evidence.localExpressionDecision.semanticAssessments.some(x=>x.assessment.status==="unknown-to-actor"));
});
test("candidate with greater projected value but no actual co-location cannot be selected",()=>{
 const f=fixture({multiple:true,policy:"prefer-other"});
 f.world.transferRanges({expectedRevision:f.world.revision,from:"a",to:"b",template:"human",state:"susceptible",ranges:[{start:2n,end:3n}],reason:"Other instructor leaves"});
 const s=run(f);assert.equal(s.instructor,1n);assert.equal(s.reason,"learned-and-used");
 assert.equal(decisions(f)[0].evidence.localExpressionDecision.decision.selected,"request.1");
 assert.ok(decisions(f)[0].evidence.localExpressionDecision.semanticAssessments.some(x=>x.id==="request.2"&&x.assessment.status==="unavailable"));
});
