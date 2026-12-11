import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {ActivityCommitments,installActivityCommitments} from "./activity-commitments.mjs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createReferenceActionRuntime} from "./reference-shared-actions.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {NavigationDiscovery} from "./navigation-discovery.mjs";
import {observeAction,navigationObservationCapability} from "./reference-navigation-action.mjs";
import {createNavigationObservationProvider} from "./navigation-observation-opportunity.mjs";
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {installSustainedActions} from "./sustained-actions.mjs";
import {buildCoverageInventory} from "./semantic-coverage.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";

const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url),"utf8")));
const speech="cogr.common-person/concept/speak-action",meaning="cogr.common-communication/concept/request",cap="communication.speak_local",navcap=navigationObservationCapability;
const nodes=["a","b","c"].map(id=>({id,region:id})),graph={version:1,id:"sustained-survey",scopes:[{id:"root",parent:null,kind:"region"}],nodes:nodes.map(n=>({id:n.id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["ac","a","c"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:3n,capacity:10n,modes:["walk"],requires:[]}))};
const candidates=graph.edges.map(e=>({edge:e.id,visible:true,pathKind:"established",effort:0n,risk:0n,confidence:1000000n,condition:null,engineering:null}));
const claim={region:"a",id:"instrument",unit:"item",quantity:1n};
const baseline={id:"sustained.knowledge",capabilities:[cap,navcap],cohorts:[{id:"trained",ranges:[{start:0n,end:3n}],knowledge:[speech,meaning,observeAction],capabilities:[cap,navcap]}]};
const say=(actor=0n,recipient=1n)=>({action:speech,inputs:{actor,recipient,meaning},fidelity:"reference-exact-person",projectionTicks:2,perceived:true,available:true,permission:true});
const survey=(actor=0n,edge="ab")=>({action:observeAction,inputs:{actor,node:"a",edge,mode:"walk"},fidelity:"reference-exact-person",projectionTicks:3,perceived:true,permission:true});
const scope=w=>({world:w,expectedRevision:w.revision,time:w.time,selected:true,admitted:true});
const sync=f=>{while(!f.knowledge.sync({budget:32}).complete){}while(!f.discovery.sync({budget:32}).complete){}};
function fixture({world,stock=1n,channels=["attention"],observerProfile="survey-observer-v1",permission=()=>true}={}){
 if(!world){world=new MacroWorld({id:"sustained",count:3n,initialState:"susceptible"});world.partition("world",nodes.map(n=>({id:n.id,count:n.id==="a"?3n:0n})));world.defineResource({region:"a",id:"instrument",unit:"item",amount:stock});world.defineResource({region:"b",id:"instrument",unit:"item",amount:0n})}
 const scheduler=new ActivationScheduler({world}),commitments=installActivityCommitments(scheduler),knowledge=new ActorSemanticKnowledge({world,corpus,...baseline});
 const discovery=new NavigationDiscovery({world,globalGraph:graph,topologyVersion:"sustained-survey-v1",nodes,candidates});
 const {runtime}=createReferenceActionRuntime({world,corpus,discovery,actorKnowledge:knowledge,observationProjectionTicks:3,speechProjectionTicks:2});
 const observe=({descriptor})=>({perceived:true,available:descriptor.action===speech?true:undefined,permission:permission()});
 const service=installSustainedActions(scheduler,{runtime,commitments,observerProfile,profiles:[{action:speech,duration:2,checkEvery:1,channels:["voice"],claims:[]},{action:observeAction,duration:3,checkEvery:2,channels,claims:[claim]}],observe,prepare:()=>knowledge.sync({budget:32}).complete&&discovery.sync({budget:32}).complete});
 return {world,scheduler,commitments,knowledge,discovery,runtime,service,observe};
}
function dispatch(f,r){sync(f);return f.runtime.dispatch(r,scope(f.world))}
const lifecycleEvents=f=>f.world.events().filter(e=>e.evidence?.actionLifecycle).map(e=>e.evidence.actionLifecycle);
const witnesses=f=>f.world.events().filter(e=>e.evidence?.sharedAction).map(e=>projectSharedAction(f.world,e.id));
test("channel commitments allow disjoint activities and reject legacy/exclusive or overlapping commitments",()=>{
 const w={time:0n,locate:()=>({})},c=new ActivityCommitments(w);
 assert.equal(c.acquireChannels(0n,"a",3n,["attention"]),true);assert.equal(c.acquireChannels(0n,"b",4n,["voice"]),true);
 assert.equal(c.acquireChannels(0n,"c",2n,["voice","hands"]),false);assert.equal(c.acquire(0n,"legacy",1n),false);
 assert.notEqual(c.owner(0n),null);assert.equal(c.release(0n,c.owner(0n)),false);
 const cp=c.checkpoint(),d=new ActivityCommitments(w);d.restore(cp);assert.deepEqual(d.checkpoint(),cp);
 assert.equal(d.releaseChannels(0n,"a"),true);assert.equal(d.acquireChannels(0n,"c",2n,["attention"]),true);
 d.releaseChannels(0n,"c");d.releaseChannels(0n,"b");assert.equal(d.acquire(0n,"legacy",1n),true);assert.equal(d.acquireChannels(0n,"a",1n,["attention"]),false);
 const e=new ActivityCommitments(w);e.protect({actor:0n,owner:"job",first:2n,every:10n,duration:2n,until:20n});assert.equal(e.canAcquireChannels(0n,"survey",3n,["attention"]),false);
});
test("strict sustained dispatch starts work, holds stock and disjoint channels, and commits effects only at due ticks",()=>{
 const f=fixture(),a=dispatch(f,survey()),b=dispatch(f,say());assert.equal(a.status,"started");assert.equal(a.due,3n);assert.equal(b.due,2n);
 sync(f);assert.equal(f.runtime.inspect(survey(1n)).status,"stock-claim-unavailable");assert.equal(f.runtime.inspect(say()).status,"activity-channel-unavailable");
 assert.equal(f.service.claimed("a","instrument"),1n);assert.equal(f.world.resource("a","instrument").amount,1n);assert.equal(witnesses(f).length,0);assert.deepEqual(f.discovery.knowledge(0n,{mode:"walk"}),[]);
 f.scheduler.advance(1n);assert.equal(witnesses(f).length,0);
 f.scheduler.advance(2n);assert.deepEqual(witnesses(f).map(x=>x.evidence.action),[speech]);assert.equal(f.service.active().length,1);
 f.scheduler.advance(3n);assert.deepEqual(witnesses(f).map(x=>x.evidence.action),[speech,observeAction]);sync(f);
 assert.equal(f.discovery.knownObservation(0n,{edge:"ab",mode:"walk"}).observation.available,true);assert.equal(f.discovery.knownObservation(1n,{edge:"ab",mode:"walk"}),null);
 assert.equal(f.service.claimed("a","instrument"),0n);assert.equal(f.commitments.owner(0n),null);assert.equal(f.world.resource("a","instrument").amount,1n);
 assert.deepEqual(lifecycleEvents(f).map(x=>x.phase),["started","started","completed","completed"]);
 assert.equal(witnesses(f)[0].evidence.lifecycleStart,b.startEvent);assert.equal(witnesses(f)[1].evidence.lifecycleStart,a.startEvent);
 assert.ok(f.world.events(witnesses(f)[1].eventId-1,1)[0].causes.includes(a.startEvent));
 const coverage=buildCoverageInventory({corpus,actionRuntime:f.runtime});assert.equal(coverage.summary.sustainedActions,2);assert.equal(coverage.actions.find(x=>x.id===observeAction).executionMode,"scheduled-sustained");assert.equal(coverage.lifecycles.find(x=>x.action===observeAction).claims[0].quantity,"1");
 const completed=f.world.events().filter(e=>e.evidence?.actionLifecycle?.phase==="completed");assert.deepEqual(completed[0].causes,[b.startEvent,witnesses(f)[0].eventId]);assert.deepEqual(completed[1].causes,[a.startEvent,witnesses(f)[1].eventId]);
});
test("revoked recognition and externally consumed reserved stock interrupt without fabricated effects or refunds",()=>{
 const f=fixture(),a=dispatch(f,survey()),b=dispatch(f,say());sync(f);
 const revocation=f.knowledge.change({actor:0n,kind:"capability",id:cap,known:false,expectedRevision:f.world.revision});
 const moved=f.world.commitResourceFlow({expectedRevision:f.world.revision,flowId:"external.transport",kind:"transport",inputs:[{region:"a",id:"instrument",unit:"item",amount:1n}],outputs:[{region:"b",id:"instrument",unit:"item",amount:1n}],reason:"External transport"});
 f.scheduler.advance(3n);assert.equal(witnesses(f).length,0);assert.equal(f.service.active().length,0);assert.equal(f.service.claimed("a","instrument"),0n);assert.equal(f.world.resource("a","instrument").amount,0n);assert.equal(f.world.resource("b","instrument").amount,1n);
 const rows=f.world.events().filter(e=>e.evidence?.actionLifecycle?.phase==="interrupted");assert.equal(rows[0].evidence.actionLifecycle.reason,"missing-capability");assert.equal(rows[0].evidence.actionLifecycle.startEvent,b.startEvent);assert.equal(rows[1].evidence.actionLifecycle.reason,"stock-claim-lost");assert.deepEqual(rows[1].causes,[a.startEvent,moved.id]);
 assert.deepEqual(rows[0].causes,[b.startEvent,revocation.id]);
});
test("loss of actual co-location interrupts sustained expression even when perception adapter reports availability",()=>{
 const f=fixture(),b=dispatch(f,say());
 f.world.transferRanges({expectedRevision:f.world.revision,from:"a",to:"b",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],reason:"Recipient leaves"});
 f.scheduler.advance(2n);assert.equal(witnesses(f).length,0);assert.equal(f.service.active().length,0);assert.equal(lifecycleEvents(f).find(x=>x.startEvent===b.startEvent).reason,"unavailable");
});
test("explicit interruption releases exact claims, cancels scheduled activation and cannot finish twice",()=>{
 const f=fixture(),a=dispatch(f,survey());
 const stop=f.service.interrupt({startEvent:a.startEvent,expectedRevision:f.world.revision,reason:"changed-intention"});
 assert.equal(stop.evidence.actionLifecycle.phase,"interrupted");assert.equal(f.service.interrupt({startEvent:a.startEvent,expectedRevision:f.world.revision,reason:"again"}),null);
 const b=dispatch(f,survey(1n,"ac"));f.scheduler.advance(3n);sync(f);
 assert.equal(witnesses(f).length,1);assert.equal(witnesses(f)[0].evidence.actor,1n);assert.equal(f.discovery.knownObservation(0n,{edge:"ab",mode:"walk"}),null);assert.equal(lifecycleEvents(f).find(x=>x.startEvent===b.startEvent).phase,"completed");
});
test("mid-action scheduler and world restore preserve claims, event order and exact final state",()=>{
 const a=fixture();dispatch(a,survey());dispatch(a,say());a.scheduler.advance(1n);
 const wp=a.world.checkpoint(),sp=a.scheduler.checkpoint(),b=fixture({world:MacroWorld.fromCheckpoint(wp)});b.scheduler.restoreCheckpoint(sp);
 assert.equal(b.service.claimed("a","instrument"),1n);assert.deepEqual(b.service.active(),a.service.active());assert.deepEqual(b.commitments.checkpoint(),a.commitments.checkpoint());
 a.scheduler.advance(3n);while(!b.scheduler.advance(3n,{budget:1}).complete){}
 assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
 const bad=fixture({world:MacroWorld.fromCheckpoint(wp),observerProfile:"changed"});assert.throws(()=>bad.scheduler.restoreCheckpoint(sp),/Incompatible sustained action checkpoint/);
});
test("actual discovery provider uses sustained projection timing and gate reports start not completed effect",()=>{
 const f=fixture();const registry=createOpportunityRegistry({semanticGate:createSemanticOpportunityGate({runtime:f.runtime,observe:f.observe,measure:true})});
 registry.register(createNavigationObservationProvider({discovery:f.discovery,projectionTicks:3}));
 const compose=()=>{sync(f);return registry.compose({world:f.world,actor:0n,initial:{information:0n},metrics:{information:{quantity:"information",unit:"ratio",scale:2n}},context:{navigation:{node:"a",mode:"walk"}}})};
 const c=compose(),selected=c.choices[0].id;assert.equal(c.graph.actions[0].ticks,3);
 const r=c.dispatch({expectedRevision:f.world.revision,decision:{actor:0n,selected,complete:true,candidates:[{id:selected,eligible:true}]}});
 assert.equal(r.status,"started");assert.equal(witnesses(f).length,0);assert.equal(compose().graph,null);
 assert.equal(registry.semanticCoverage().rows.find(x=>x.phase==="lifecycle").status,"started");assert.equal(registry.semanticCoverage().rows.some(x=>x.phase==="effect"),false);
 f.scheduler.advance(3n);assert.equal(witnesses(f).length,1);assert.equal(compose().choices.length,1);
});
