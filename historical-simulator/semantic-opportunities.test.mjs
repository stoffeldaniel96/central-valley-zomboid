import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createReferenceActionRuntime,installPinnedReferenceActions} from "./reference-shared-actions.mjs";
import {createSemanticOpportunityGate} from "./semantic-opportunities.mjs";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {rankIndividualChoices,installIndividualDecision} from "./individual-decision.mjs";
import {buildCoverageInventory} from "./semantic-coverage.mjs";
import {NavigationDiscovery} from "./navigation-discovery.mjs";
import {observeAction,navigationObservationCapability,referenceNavigationObservationContract} from "./reference-navigation-action.mjs";
import {createNavigationObservationProvider} from "./navigation-observation-opportunity.mjs";
import {projectSharedAction} from "./shared-semantic-evidence.mjs";
import {compileActionContracts} from "./action-contracts.mjs";
import {createBindingRegistry} from "./model-bindings.mjs";

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8")),source=read("./corpus/cogr-source.v1.json"),lock=read("./corpus/cogr-lock.v1.json"),corpus=resolveCorpus(source);
const speech="cogr.common-person/concept/speak-action",meaning="cogr.common-communication/concept/request",open="cogr.common-person/concept/open-action";
const say=(actor=0n)=>({action:speech,inputs:{actor,recipient:1n,meaning},fidelity:"reference-exact-person"});
const survey=(edge,node="a",actor=0n)=>({action:observeAction,inputs:{actor,node,edge,mode:"walk"},fidelity:"reference-exact-person"});
const known=()=>new Set([speech,meaning,observeAction]),caps=()=>new Set(["communication.speak_local",navigationObservationCapability]);
const evidence=()=>({knowledge:known(),capabilities:caps(),perceived:true,available:true,permission:true});
const metrics={information:{quantity:"information",unit:"ratio",scale:2n}},motivation={version:1,id:"survey-information",forces:[{id:"uncertainty",metric:"information",unit:"ratio",channel:"information",lower:1,scale:1}],activation:[{force:"uncertainty",above:0}],tradeoff:{channelWeights:{information:1}}};
const limits={horizonTicks:4,discountTicks:4,maxDepth:4,maxNodes:64},action=(id,requires=[],delta=1n,ticks=1)=>({id,requires,ticks,minimum:{},delta:{information:delta}});
const root=(id,descriptor)=>({choices:[{id,costs:{}}],roots:{[id]:id},actions:[action(id)],...(descriptor===undefined?{}:{semanticActions:{[id]:descriptor}})});
const never=()=>{throw Error("Legacy effect must never run")};
function register(registry,id,fragment){registry.register({id,discover:()=>fragment,execute:never})}
const input=(world,context={})=>({world,actor:0n,initial:{information:0n},metrics,context});
const rank=(world,composition)=>rankIndividualChoices({...composition,actor:0n,subject:{template:"human",state:"susceptible",tags:[]},opening:{actor:0n,quantities:{information:0n}},resources:[],motivation,limits});
const decision=(id)=>({actor:0n,selected:id,complete:true,candidates:[{id,eligible:true}]});
const makeWorld=()=>new MacroWorld({id:"strict-opportunities",count:2n,initialState:"susceptible"});
const status=(c,id)=>c.semanticAssessments.find(r=>r.id===id);
const count=(rows,phase,action,status)=>rows.find(r=>r.phase===phase&&r.action===action&&r.status===status)?.count??0;

test("strict composition prunes unmapped and unknown roots and dependent benefits; plans remain conditional",()=>{
 const world=makeWorld(),{runtime}=createReferenceActionRuntime({world,corpus,enabled:[speech,open]});let observations=0;
 const gate=createSemanticOpportunityGate({runtime,measure:true,observe:({phase})=>{observations++;return {...evidence(),...(phase==="plan"?{available:false,perceived:false,permission:false}:{})}}});
 const registry=createOpportunityRegistry({semanticGate:gate});
 register(registry,"a",root("request",say()));register(registry,"b",root("other",say()));
 register(registry,"c",root("unknown",{...say(),action:"unknown/concept/action"}));register(registry,"d",root("unmapped"));
 register(registry,"e",root("unbound",{...say(),action:open}));register(registry,"f",root("foreign",say(1n)));
 register(registry,"follow",{choices:[],roots:{},actions:[action("future",["request"]),action("blocked-child",["unknown"]),action("bad-future",["other"],100n),action("bad-descendant",["bad-future"],100n)],semanticActions:{future:say(),"blocked-child":say(),"bad-descendant":say()}});
 const c=registry.compose(input(world));
 assert.deepEqual(c.choices.map(x=>x.id),["request","other"]);assert.deepEqual(c.graph.actions.map(a=>a.id),["request","other","future"]);
 assert.equal(status(c,"unmapped").assessment.status,"unmapped");assert.equal(status(c,"unbound").assessment.status,"unbound");assert.equal(status(c,"foreign").assessment.status,"actor-mismatch");
 assert.equal(status(c,"unknown").assessment.status,"unknown-action");assert.equal(status(c,"blocked-child").projectionStatus,"prerequisite-blocked");assert.equal(status(c,"bad-descendant").projectionStatus,"prerequisite-blocked");
 assert.equal(status(c,"future").assessment.status,"recognized-action");assert.equal(observations,5);
 const d=rank(world,c);assert.equal(d.selected,"request");assert.deepEqual(d.candidates.find(x=>x.id==="request").path.map(x=>x.id),["request","future"]);
 assert.throws(()=>c.dispatch({decision:decision("unknown"),expectedRevision:world.revision}),/dispatch/);
 const result=c.dispatch({decision:d,expectedRevision:world.revision});assert.equal(result.status,"dispatched");assert.equal(world.eventCount,1);assert.equal(result.result.evidence.semanticContact.received,null);
 const rows=registry.semanticCoverage().rows;assert.equal(count(rows,"evaluation",speech,"selected"),1);assert.equal(count(rows,"evaluation",speech,"not-selected"),1);assert.equal(count(rows,"projection",speech,"prerequisite-blocked"),2);
 assert.equal(count(rows,"effect",speech,"returned"),1);
 assert.throws(()=>c.dispatch({decision:d,expectedRevision:world.revision}),/Stale|dispatch/);
});

test("commit rechecks changed actor evidence without world change and never invokes legacy execution",()=>{
 const world=makeWorld(),{runtime}=createReferenceActionRuntime({world,corpus});let allowed=true;
 const gate=createSemanticOpportunityGate({runtime,measure:true,observe:()=>({...evidence(),permission:allowed})}),registry=createOpportunityRegistry({semanticGate:gate});
 register(registry,"a",root("request",say()));const c=registry.compose(input(world)),rev=world.revision;
 allowed=false;const result=c.dispatch({decision:decision("request"),expectedRevision:rev});
 assert.equal(result.status,"blocked");assert.equal(result.assessment.status,"not-permitted");assert.equal(world.eventCount,0);
 assert.equal(count(registry.semanticCoverage().rows,"commit",speech,"not-permitted"),1);assert.equal(count(registry.semanticCoverage().rows,"effect",speech,"returned"),0);
 assert.throws(()=>c.dispatch({decision:decision("request"),expectedRevision:rev}),/dispatch/);
 const other=registry.compose(input(world));assert.equal(other.graph,null);assert.equal(other.choices.length,0);
});

const nodes=["a","b","c","d"].map(id=>({id,region:id})),graph={version:1,id:"shared-survey",scopes:[{id:"root",parent:null,kind:"region"}],nodes:nodes.map(n=>({id:n.id,scope:"root",kind:"point"})),edges:[["ab","a","b"],["ac","a","c"],["ad","a","d"],["bc","b","c"]].map(([id,from,to])=>({id,from,to,kind:"link",ticks:3n,capacity:10n,modes:["walk"],requires:[]}))};
const candidate=(edge,extra={})=>({edge,visible:true,pathKind:"improvised",effort:0n,risk:0n,confidence:1000000n,condition:null,engineering:null,...extra});
const candidates=[candidate("ab"),candidate("ac",{condition:{region:"a",id:"shortcut"}}),candidate("ad",{visible:false}),candidate("bc")];
function navigation(world){
 if(!world){world=makeWorld();world.partition("world",nodes.map(n=>({id:n.id,count:n.id==="a"?2n:0n})));world.defineCondition({region:"a",id:"shortcut",value:false})}
 const discovery=new NavigationDiscovery({world,globalGraph:graph,topologyVersion:"survey-v1",nodes,candidates});return {world,discovery};
}
test("typed navigation affordance observes a closed edge but rejects invisible, remote and mistimed surveys",()=>{
 const {world,discovery}=navigation(),{runtime,registry}=createReferenceActionRuntime({world,corpus,discovery});
 const req=(descriptor,extra={})=>({...descriptor,...evidence(),...extra});
 assert.equal(runtime.inspect(req(survey("ac"))).status,"eligible");
 assert.equal(runtime.inspect(req(survey("ad"))).status,"unavailable");assert.equal(runtime.inspect(req(survey("bc","b"))).status,"unavailable");
 assert.equal(runtime.inspect(req(survey("ab"),{projectionTicks:2})).status,"unsupported-projection-timing");
 assert.equal(runtime.inspect(req(survey("ab"),{available:undefined})).status,"eligible");
 assert.equal(runtime.recognize(req(survey("bc","b"),{available:false})).status,"recognized-action");
 assert.equal(world.eventCount,0);
 const event=runtime.dispatch(req(survey("ac")),{world,expectedRevision:world.revision,time:world.time,selected:true,admitted:true});
 assert.equal(event.evidence.discovery.available,false);assert.equal(projectSharedAction(world,event.id).evidence.action,observeAction);assert.equal(discovery.knownObservation(0n,{edge:"ac",mode:"walk"}).observation.sourceEvent,event.id);
 assert.equal(discovery.knownObservation(1n,{edge:"ac",mode:"walk"}),null);assert.equal(world.locate(0n).region,"a");
 const inventory=buildCoverageInventory({corpus,actionRuntime:runtime,bindingRegistry:registry});
 assert.equal(inventory.summary.executableActions,2);assert.equal(inventory.summary.affordances,1);assert.equal(inventory.summary.bindings,3);
 assert.equal(inventory.affordances[0].action,observeAction);assert.equal(inventory.affordances[0].witnessed,null);
});

function installSurvey(scheduler,{discovery,runtime,measure,seed=true}){
 const gate=createSemanticOpportunityGate({runtime,measure,observe:()=>({...evidence(),available:undefined})}),registry=createOpportunityRegistry({semanticGate:gate});
 registry.register(createNavigationObservationProvider({discovery}));
 installIndividualDecision(scheduler,{actor:0n,firstAt:1n,every:1n,prepare:()=>discovery.sync({budget:32}).complete,checkpointProfile:"survey-fixture-v1",preview:({world,actor,time})=>{
  const quantities={information:BigInt(discovery.knowledge(actor,{mode:"walk"}).length)};
  const c=registry.compose({world,actor,initial:quantities,metrics,context:{navigation:{node:"a",mode:"walk"}}});
  return {...c,opening:{actor,at:time,revision:world.revision,quantities},resources:[],motivation,limits};
 }},{rule:"reference.shared-survey",seed});
 return registry;
}
test("autonomous bounded discovery uses actual opportunities, ranker, scheduler and authority; telemetry does not alter history",()=>{
 const run=measure=>{const f=navigation(),scheduler=new ActivationScheduler({world:f.world}),{runtime}=createReferenceActionRuntime({...f,corpus});const registry=installSurvey(scheduler,{discovery:f.discovery,runtime,measure});scheduler.advance(4n);return {...f,scheduler,registry}};
 const a=run(true),b=run(false);assert.equal(a.world.eventCount,2);assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());
 assert.deepEqual(a.discovery.knowledge(0n,{mode:"walk"}).map(x=>x.observation.edge),["ab","ac"]);assert.deepEqual(a.discovery.knowledge(1n,{mode:"walk"}),[]);
 const rows=a.registry.semanticCoverage().rows;assert.equal(count(rows,"root",observeAction,"eligible"),3);assert.equal(count(rows,"effect",observeAction,"returned"),2);assert.equal(count(rows,"evaluation",observeAction,"not-selected"),1);
 assert.deepEqual(b.registry.semanticCoverage().rows,[]);
 const i=buildCoverageInventory({corpus,opportunityRegistries:[a.registry]});assert.equal(i.scope.runEvidence,"scoped-opportunity-assessments");assert.equal(i.actions.find(x=>x.id===observeAction).witnessed,null);
});
test("pinned navigation profile and scheduled survey restore without rewriting knowledge",async()=>{
 const setup=async(world,seed=true)=>{const f=navigation(world),scheduler=new ActivationScheduler({world:f.world}),{runtime}=await installPinnedReferenceActions({scheduler,source,lock,discovery:f.discovery});const registry=installSurvey(scheduler,{discovery:f.discovery,runtime,measure:false,seed});return {...f,scheduler,registry}};
 const a=await setup();a.scheduler.advance(1n);const wp=a.world.checkpoint(),sp=a.scheduler.checkpoint(),b=await setup(MacroWorld.fromCheckpoint(wp),false);b.scheduler.restoreCheckpoint(sp);
 a.scheduler.advance(4n);b.scheduler.advance(4n);assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(a.scheduler.checkpoint(),b.scheduler.checkpoint());assert.deepEqual(a.discovery.knowledge(0n,{mode:"walk"}),b.discovery.knowledge(0n,{mode:"walk"}));
});
test("incompatible affordance schemas fail closed and reader mutation is detected",()=>{
 const world=makeWorld(),contract=referenceNavigationObservationContract(),r=createBindingRegistry(),inputs=contract.parameters;
 r.register({...contract.binding,kind:"effect",authority:"test",inputs,run:never});
 r.register({...contract.affordance.reader,kind:"reader",authority:"test",inputs,outputs:{available:"quantity"},run:never});r.seal();
 assert.throws(()=>compileActionContracts({world,corpus,registry:r,contracts:[contract],enabled:[observeAction]}),/Incompatible affordance reader/);
 const w={revision:0,time:0n},s=createBindingRegistry();
 s.register({...contract.binding,kind:"effect",authority:"test",inputs,run:never});
 s.register({...contract.affordance.reader,kind:"reader",authority:"test",inputs,outputs:{available:"boolean"},run:()=>{w.revision++;return {available:true}}});s.seal();
 const runtime=compileActionContracts({world:w,corpus,registry:s,contracts:[contract],enabled:[observeAction]});
 assert.throws(()=>runtime.inspect({...survey("ab"),...evidence()}),/mutated authoritative world/);
});
