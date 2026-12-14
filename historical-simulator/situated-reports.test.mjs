import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MacroWorld} from "./macro-world.mjs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {ActorSemanticKnowledge} from "./actor-semantic-knowledge.mjs";
import {SituatedDiscovery} from "./situated-discovery.mjs";
import {knownDestinations} from "./destination-journey.mjs";
import {SituatedReports} from "./situated-reports.mjs";
import {createReferenceActionRuntime} from "./reference-shared-actions.mjs";
import {LocalSemanticExchange,perceptionCapability} from "./local-semantic-exchange.mjs";
import {prepareSituatedReport,projectInformationPayload,situatedReportSchema,reportMeaning,informationSchemas} from "./information-payload.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const speech="cogr.common-person/concept/speak-action",location="cogr.common-spatial/concept/location",cap="communication.speak_local",site="public-rest.market";
function fixture(world=null){
 if(!world){world=new MacroWorld({id:"situated-reports",count:3n,initialState:"susceptible"});world.partition("world",[{id:"market",count:1n},{id:"home",count:2n}]);}
 const knowledge=new ActorSemanticKnowledge({world,corpus,id:"site.knowledge",capabilities:[cap,perceptionCapability],cohorts:[{id:"residents",ranges:[{start:0n,end:3n}],knowledge:[speech,location,reportMeaning],capabilities:[cap,perceptionCapability]}]});
 const discovery=new SituatedDiscovery({world,corpus,knowledge,id:"site.reference",sites:[{id:site,region:"market",kind:"rest",visible:true}],requirements:{knowledge:[location],capabilities:[perceptionCapability]}});
 const {runtime}=createReferenceActionRuntime({world,corpus,actorKnowledge:knowledge,speechProjectionTicks:1,informationReports:true,situatedReports:true});
 const exchange=new LocalSemanticExchange({world,corpus,actorKnowledge:knowledge,informationReports:true,situatedReports:true}),reports=new SituatedReports({world,exchange,knowledge});
 return {world,knowledge,discovery,runtime,exchange,reports};
}
const sync=f=>{for(const p of [f.knowledge,f.discovery,f.exchange,f.reports])while(!p.sync({budget:8}).complete){}};
const current=f=>({expectedRevision:f.world.revision});
const prepare=(f,actor=0n)=>{sync(f);return prepareSituatedReport({...f,actor,site,...current(f)})};
function report(f){
 const seen=f.discovery.observe({actor:0n,site,...current(f)});
 f.world.transferEntity({ordinal:0n,to:"home",reason:"Observer returns home",...current(f)});
 const payload=prepare(f);sync(f);
 const req={action:speech,inputs:{actor:0n,recipient:1n,meaning:reportMeaning},fidelity:"reference-exact-person",projectionTicks:1,perceived:true,permission:true};
 const expression=f.runtime.dispatch(req,{world:f.world,time:f.world.time,selected:true,admitted:true,contextEvents:[payload.id],...current(f)});
 return {seen,payload,expression};
}
function deliver(f,e){sync(f);f.exchange.transmit({expression:e.id,...current(f)});sync(f);f.exchange.expose({expression:e.id,actor:1n,...current(f)});sync(f);f.exchange.perceive({expression:e.id,actor:1n,attentive:true,...current(f)});sync(f);return f.exchange.interpret({expression:e.id,actor:1n,...current(f)});}
const accept=(f,e,trust=800000n,selected=true,actor=1n)=>{sync(f);return f.reports.appraise({actor,expression:e.id,trust,selected,...current(f)})};
test("typed site reports require firsthand source and remain distinct from recipient discovery",()=>{
 const f=fixture();assert.throws(()=>prepare(f,1n),/No actor-owned situated discovery/);
 const {seen,payload,expression}=report(f),p=projectInformationPayload(f.world,payload.id);
 assert.equal(p.schema,situatedReportSchema);assert.equal(p.sourceEvent,seen.id);assert.deepEqual(p.values,{profile:"site.reference",site,region:"market",kind:"rest",observedAt:seen.at});
 assert.throws(()=>accept(f,expression),/not understood/);const interpretation=deliver(f,expression);
 assert.deepEqual(f.reports.accepted(1n),[]);const accepted=accept(f,expression);
 const r=f.reports.accepted(1n)[0];assert.equal(r.eventId,accepted.id);assert.equal(r.sourceEvent,seen.id);assert.equal(r.trust,800000n);assert.equal(r.reporter,0n);
 assert.deepEqual(accepted.causes,[interpretation.id]);assert.equal(f.discovery.known(1n,site),null);assert.deepEqual(f.reports.accepted(2n),[]);
 assert.throws(()=>prepare(f,1n),/No actor-owned situated discovery/);
 const b=fixture(MacroWorld.fromCheckpoint(f.world.checkpoint()));sync(b);assert.deepEqual(b.reports.accepted(1n),[r]);assert.equal(b.discovery.known(1n,site),null);
});
test("understanding is not acceptance and low trust or declined appraisal grants no accepted report",()=>{
 for(const [trust,selected,status] of [[100000n,true,"insufficient-confidence"],[1000000n,false,"declined"]]){
  const f=fixture(),{expression}=report(f);deliver(f,expression);
  assert.throws(()=>accept(f,expression,trust,selected,2n),/not understood/);
  accept(f,expression,trust,selected);assert.equal(f.reports.inspect(1n,expression.id).status,status);assert.deepEqual(f.reports.accepted(1n),[]);
  assert.throws(()=>accept(f,expression),/already appraised/);
 }
});
test("site report schema is opt-in and existing navigation schema inventory stays stable",()=>{
 const f=fixture();assert.equal(informationSchemas().length,2);assert.equal(f.runtime.informationDefinitions().length,3);
 const legacy=createReferenceActionRuntime({world:f.world,corpus,actorKnowledge:f.knowledge,speechProjectionTicks:1,informationReports:true}).runtime;
 const {payload}=report(f);sync(f);
 const req={action:speech,inputs:{actor:0n,recipient:1n,meaning:reportMeaning},fidelity:"reference-exact-person",projectionTicks:1,perceived:true,permission:true,contextEvents:[payload.id]};
 assert.equal(legacy.inspect(req).status,"invalid-report-payload");assert.equal(legacy.informationDefinitions().length,2);
});

test("remote destination identities come from the actor's retained encounters or accepted reports, not the site inventory",()=>{
 const f=fixture();
 const read=(actor)=>knownDestinations({world:f.world,actor,discovery:f.discovery,reports:f.reports,kind:"rest"});
 assert.deepEqual(read(1n),[]);
 const {seen,expression}=report(f);deliver(f,expression);
 assert.deepEqual(read(1n),[]);
 const accepted=accept(f,expression),first=read(0n)[0],second=read(1n)[0];
 assert.equal(first.region,"market");assert.deepEqual(first.source,{kind:"firsthand",event:seen.id});
 assert.equal(second.site,site);assert.equal(second.source.kind,"report");assert.equal(second.source.event,accepted.id);
 assert.equal(second.source.firsthandEvent,seen.id);assert.deepEqual(read(2n),[]);
 const before=f.world.checkpoint();read(1n);assert.deepEqual(f.world.checkpoint(),before);
 const b=fixture(MacroWorld.fromCheckpoint(before));sync(b);
 assert.deepEqual(knownDestinations({world:b.world,actor:1n,discovery:b.discovery,reports:b.reports,kind:"rest"}),[second]);
 f.world.transferEntity({ordinal:1n,to:"market",reason:"External fixture encounter",...current(f)});
 const discovered=f.discovery.observe({actor:1n,site,...current(f)});
 assert.deepEqual(read(1n),[]);
 f.world.transferEntity({ordinal:1n,to:"home",reason:"External fixture return",...current(f)});
 assert.deepEqual(read(1n)[0].source,{kind:"firsthand",event:discovered.id});
});
