import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus,corpusHash,verifyCorpusPin} from "./shared-corpus.mjs";
import {compileActionContracts} from "./action-contracts.mjs";
import {createBindingRegistry} from "./model-bindings.mjs";
import {createOpportunityRegistry} from "./registered-opportunities.mjs";
import {buildCoverageInventory} from "./semantic-coverage.mjs";
import {createReferenceActionRuntime,referenceSpeechContract,installPinnedReferenceActions} from "./reference-shared-actions.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {compileModels} from "./model-execution.mjs";
import {compileSocietalDomains} from "./societal-domain.mjs";
import {projectSubjectiveFact,subjectiveSource} from "./subjective-history.mjs";

const read=()=>JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url),"utf8"));
const speech="cogr.common-person/concept/speak-action",meaning="cogr.common-communication/concept/request",open="cogr.common-person/concept/open-action",person="cogr.common-person/concept/person";
const request=(overrides={})=>({action:speech,inputs:{actor:0n,recipient:1n,meaning},fidelity:"reference-exact-person",knowledge:new Set([speech,meaning]),capabilities:new Set(["communication.speak_local"]),perceived:true,available:true,permission:true,...overrides});
const world=()=>new MacroWorld({id:"shared-actions",count:3n,initialState:"susceptible"});
const scope=w=>({world:w,expectedRevision:w.revision,time:w.time,selected:true,admitted:true});
const mutate=(s,id,fn)=>fn(s.packages.find(p=>p.document.packageId===id).document);
test("pinned non-harness upstream corpus resolves with reproducible package order, passive records and action mappings",async()=>{
 const s=read(),c=resolveCorpus(s),lock=JSON.parse(readFileSync(new URL("./corpus/cogr-lock.v1.json",import.meta.url),"utf8"));
 await verifyCorpusPin(c,lock);
 await assert.rejects(()=>verifyCorpusPin(c,{...lock,semanticSha256:"0".repeat(64)}),/Incompatible corpus pin/);
 const altered=structuredClone(s);altered.packages[0].document.artifacts[0].payload+=" ";await assert.rejects(()=>verifyCorpusPin(resolveCorpus(altered),lock),/Incompatible corpus pin/);
 assert.equal(c.order().length,21);assert.equal(c.artifacts().length,480);assert.equal(c.artifacts().filter(a=>a.kind==="concept").length,200);assert.equal(c.actions().length,26);
 assert.equal(c.action(speech).capabilityMappings[0].actionType,"communication.speak_local");
 assert.equal(c.action(person),null);assert.equal(c.recognizes(person),true);
 const reordered=structuredClone(s);reordered.packages.reverse();for(const p of reordered.packages){p.document.artifacts.reverse();p.document.features?.reverse();p.document.dependencies?.reverse()}
 assert.deepEqual(resolveCorpus(reordered).normalized(),c.normalized());assert.equal(await corpusHash(resolveCorpus(reordered)),await corpusHash(c));
 const partial=resolveCorpus(s,{selected:["cogr.common-communication"]});assert.deepEqual(partial.order(),["cogr.common-person","cogr.common-communication"]);assert.equal(partial.recognizes(open),true);assert.equal(partial.action(speech).capabilityMappings.length,0);
 const row=c.artifact(speech);row.id="fake";assert.equal(c.artifact(speech).id,speech);
});
test("registry, namespace, dependencies, schema and specialization drift fail closed",()=>{
 const missing=read();missing.packages=missing.packages.filter(p=>p.document.packageId!=="cogr.common-person");assert.throws(()=>resolveCorpus(missing),/Missing or incompatible/);
 const bad=read();mutate(bad,"cogr.common-actuation",p=>p.dependencies[0].requiredFeatures.push("invented"));assert.throws(()=>resolveCorpus(bad),/incompatible/);
 const cycle=read();mutate(cycle,"cogr.common-person",p=>{p.dependencies=[{packageId:"cogr.common-actuation",minimumVersion:"0.1.0",maximumExclusive:"1.0.0",requirement:"required"}]});assert.throws(()=>resolveCorpus(cycle),/cycle/);
 const invalid=read();mutate(invalid,"cogr.common-person",p=>{p.artifacts[0].id="foreign/concept/fake"});assert.throws(()=>resolveCorpus(invalid),/identity/);
 const broken=read();mutate(broken,"cogr.common-person",p=>{p.artifacts[0].dependencies=["missing/concept/one"]});assert.throws(()=>resolveCorpus(broken),/Unresolved/);
 const tier=read();mutate(tier,"cogr.common-person",p=>{p.tierACompatibility={}});assert.throws(()=>resolveCorpus(tier),/Unsupported package/);
 const duplicate=read();mutate(duplicate,"cogr.common-person",p=>p.artifacts.push(p.artifacts[0]));assert.throws(()=>resolveCorpus(duplicate),/Duplicate artifact/);
});
test("strict recognition separates enabled, bound, known, perceived and authoritative availability",()=>{
 const w=world(),c=resolveCorpus(read()),{runtime}=createReferenceActionRuntime({world:w,corpus:c,enabled:[speech,open]});
 const state=(o)=>runtime.inspect(request(o)).status;
 assert.equal(state({action:"foreign/concept/unknown"}),"unknown-action");assert.equal(state({action:person}),"not-action");
 assert.equal(state({action:open}),"unbound");assert.equal(state({action:"cogr.common-actuation/concept/acquisition"}),"disabled");
 assert.equal(state({knowledge:new Set()}),"unknown-to-actor");assert.equal(state({capabilities:new Set()}),"missing-capability");
 assert.equal(state({perceived:false}),"not-perceived");assert.equal(state({available:false}),"unavailable");assert.equal(state({available:undefined}),"availability-unexamined");
 assert.equal(state({permission:false}),"not-permitted");assert.equal(state({fidelity:"macro"}),"unsupported-fidelity");
 assert.equal(state({inputs:{actor:0n,recipient:1n,meaning:"missing"}}),"unknown-concept");assert.equal(state({inputs:{actor:0n,recipient:1n,meaning:person}}),"unsupported-concept");
 assert.equal(state({inputs:{actor:"0",recipient:1n,meaning}}),"invalid-parameters");assert.equal(state({}),"eligible");
 assert.throws(()=>runtime.dispatch(request({knowledge:new Set()}),scope(w)),/unknown-to-actor/);assert.equal(w.eventCount,0);
});
test("real reference expression uses existing authority; no automatic reception, no stale or foreign dispatch",()=>{
 const w=world(),c=resolveCorpus(read()),{runtime}=createReferenceActionRuntime({world:w,corpus:c});
 const old=scope(w);assert.throws(()=>runtime.dispatch(request(),{...old,selected:false}),/selected/);
 assert.throws(()=>runtime.dispatch(request(),{...old,world:world()}),/Stale/);
 assert.throws(()=>runtime.dispatch(request({inputs:{actor:0n,recipient:0n,meaning}}),old),/co-located/);
 assert.equal(w.eventCount,0);const event=runtime.dispatch(request(),old);assert.equal(event.id,1);
 assert.equal(projectSubjectiveFact(w,event,0n).frame.meaning,"request");assert.equal(subjectiveSource(w,event,1n),null);
 assert.equal(event.evidence.semanticContact.received,null);assert.throws(()=>runtime.dispatch(request(),old),/Stale/);
 const restored=MacroWorld.fromCheckpoint(w.checkpoint());assert.deepEqual(restored.checkpoint(),w.checkpoint());
 assert.deepEqual(projectSubjectiveFact(restored,restored.events(0,1)[0],0n),projectSubjectiveFact(w,event,0n));
});
test("coverage reflects actual configured registry, never claims reachability from a binding",()=>{
 const w=world(),c=resolveCorpus(read()),{runtime,registry}=createReferenceActionRuntime({world:w,corpus:c});
 const op=createOpportunityRegistry();op.register({id:"example",discover(){throw Error("Must not discover")},execute(){throw Error("Must not execute")}});
 const i=buildCoverageInventory({corpus:c,actionRuntime:runtime,bindingRegistry:registry,opportunityRegistries:[op]});
 assert.equal(i.summary.concepts,200);assert.equal(i.summary.actions,26);assert.equal(i.summary.executableActions,1);assert.equal(i.summary.unboundActions,25);
 assert.equal(i.summary.bindings,1);assert.equal(i.scope.runEvidence,"not-examined");assert.equal(i.scope.tierA,"not-resolved");
 assert.equal(i.actions.find(a=>a.id===speech).witnessed,null);assert.equal(i.actions.find(a=>a.id===open).status,"unbound");
 assert.equal(i.opportunities[0].id,"example");assert.equal(w.eventCount,0);
 const defs=registry.definitions();defs[0].id="mutated";assert.equal(registry.definitions()[0].id,"he.semantic.local-expression");
 const wrong=referenceSpeechContract();wrong.parameters.actor="id";
 assert.throws(()=>compileActionContracts({corpus:c,registry,world:w,contracts:[wrong]}),/parameter binding/);
 const unsealed=createBindingRegistry();assert.throws(()=>unsealed.definitions(),/Seal/);
});

test("opt-in semantic scenario pin survives scheduler checkpoint and refuses altered enablement",async()=>{
 const w=world(),scheduler=new ActivationScheduler({world:w}),source=read(),lock=JSON.parse(readFileSync(new URL("./corpus/cogr-lock.v1.json",import.meta.url),"utf8"));
 const a=await installPinnedReferenceActions({scheduler,source,lock});
 const cp=scheduler.checkpoint(),wp=w.checkpoint();assert.equal(cp.explicit.length,0);assert.equal(w.eventCount,0);
 const bWorld=MacroWorld.fromCheckpoint(wp),bScheduler=new ActivationScheduler({world:bWorld});
 const b=await installPinnedReferenceActions({scheduler:bScheduler,source,lock});bScheduler.restoreCheckpoint(cp);
 assert.deepEqual(b.profile(),a.profile());assert.deepEqual(bScheduler.checkpoint(),cp);
 const cWorld=MacroWorld.fromCheckpoint(wp),cScheduler=new ActivationScheduler({world:cWorld});
 await installPinnedReferenceActions({scheduler:cScheduler,source,lock,enabled:[speech,open]});
 assert.throws(()=>cScheduler.restoreCheckpoint(cp),/Incompatible shared semantic profile/);
 const dScheduler=new ActivationScheduler({world:world()});
 await assert.rejects(()=>installPinnedReferenceActions({scheduler:dScheduler,source,lock:{...lock,semanticSha256:"0".repeat(64)}}),/Incompatible corpus pin/);
 assert.equal(dScheduler.checkpoint().rules.length,0);
});

test("coverage consumes real model compiler and exact societal domain identities without invoking effects",()=>{
 const c=resolveCorpus(read()),model=compileModels(JSON.parse(readFileSync(new URL("./model-execution.example.json",import.meta.url),"utf8")));
 const never=()=>{throw Error("Inventory must not execute an effect")};
 const operator={id:"reference.provider",normalizePayload:x=>x,configuration:()=>({version:1}),capability:never,fulfill:never};
 const domain=compileSocietalDomains({domains:[{id:"example.domain",version:1,offers:[{id:"nested.offer",operator:operator.id,request:{need:"water",relief:1000000n},response:{need:"income",relief:1000000n},payload:{}}]}],operators:[operator]});
 const i=buildCoverageInventory({corpus:c,modelProfiles:[model],societalProfiles:[domain]});
 assert.deepEqual(i.models.map(x=>x.id),["economy","health"]);assert.equal(i.capabilities.length,4);
 assert.deepEqual(i.domains.map(x=>x.id),["example.domain"]);assert.equal(i.offers[0].domain,"example.domain");
 assert.equal(i.offers[0].id,"example.domain.nested.offer");assert.equal(i.operators[0].id,operator.id);assert.equal(i.summary.executableActions,0);
 assert.equal(i.scope.modelProfiles,1);assert.equal(i.scope.societalProfiles,1);assert.equal(i.models[0].witnessed,null);
});


test("pinned speech timing preserves default compatibility and rejects changed configured timing",async()=>{
 const source=read(),lock=JSON.parse(readFileSync(new URL("./corpus/cogr-lock.v1.json",import.meta.url),"utf8"));
 const w=world(),scheduler=new ActivationScheduler({world:w});
 const a=await installPinnedReferenceActions({scheduler,source,lock,speechProjectionTicks:2});
 const contract=a.runtime.definitions().find(c=>c.action===speech);
 assert.equal(contract.version,2);
 assert.equal(contract.timing.projectionMinTicks,2);assert.equal(contract.timing.projectionMaxTicks,2);
 assert.equal(a.runtime.inspect(request({projectionTicks:2,available:undefined})).status,"eligible");
 assert.equal(a.runtime.inspect(request({projectionTicks:1})).status,"unsupported-projection-timing");
 const cp=scheduler.checkpoint(),wp=w.checkpoint();
 const bScheduler=new ActivationScheduler({world:MacroWorld.fromCheckpoint(wp)});
 const b=await installPinnedReferenceActions({scheduler:bScheduler,source,lock,speechProjectionTicks:2});
 bScheduler.restoreCheckpoint(cp);assert.deepEqual(b.profile(),a.profile());assert.deepEqual(bScheduler.checkpoint(),cp);
 for(const options of [{},{speechProjectionTicks:3}]){
  const other=new ActivationScheduler({world:MacroWorld.fromCheckpoint(wp)});
  await installPinnedReferenceActions({scheduler:other,source,lock,...options});
  assert.throws(()=>other.restoreCheckpoint(cp),/Incompatible shared semantic profile/);
 }
});
