import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {createReferenceActionRuntime} from "./reference-shared-actions.mjs";
import {prepareSituatedReport,reportMeaning} from "./information-payload.mjs";
import {perceptionCapability} from "./local-semantic-exchange.mjs";
import {projectAcceptedSituatedReport} from "./situated-reports.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const actor=0n,sender=3n,home="home-000",market="market",site="public-rest.market",options={initial:0n,siteDiscovery:true,reportPlanning:true};
const town=(checkpoint=null)=>createAgencyTown({corpus,dailyLife:options,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
const effort=t=>t.ledger.effortState(actor);
const sync=p=>{while(!p.sync({budget:2048}).complete){}};
const current=t=>({expectedRevision:t.world.revision});
const move=(t,a,to)=>t.world.transferEntity({ordinal:a,to,reason:"External fixture displacement",...current(t)});
const close=(t,value)=>t.world.setCondition({region:market,id:"public-rest-open",value,reason:"External site availability change"});
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++)if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return;}assert.fail("Town did not settle");}
function setup({trust=800000n,closed=false}={}){
 const a=town(),{knowledge,exchange,siteKnowledge,siteReports}=a.agency;
 a.scheduler.advance(1n);assert.equal(effort(a).busy.kind,"rest");a.scheduler.advance(2n);
 move(a,sender,market);a.scheduler.advance(2n);assert.ok(siteKnowledge.known(sender,site));
 move(a,sender,home);sync(knowledge);
 const payload=prepareSituatedReport({world:a.world,knowledge,discovery:siteKnowledge,actor:sender,site,...current(a)});
 const {runtime}=createReferenceActionRuntime({world:a.world,corpus,actorKnowledge:knowledge,speechProjectionTicks:1,informationReports:true,situatedReports:true});
 sync(knowledge);
 const x=runtime.dispatch({action:"cogr.common-person/concept/speak-action",inputs:{actor:sender,recipient:actor,meaning:reportMeaning},fidelity:"reference-exact-person",projectionTicks:1,perceived:true,permission:true},{world:a.world,time:a.world.time,selected:true,admitted:true,contextEvents:[payload.id],...current(a)});
 const req={expression:x.id,actor};
 sync(exchange);exchange.transmit({expression:x.id,...current(a)});
 sync(exchange);exchange.expose({...req,...current(a)});
 sync(exchange);sync(knowledge);exchange.perceive({...req,attentive:true,...current(a)});
 sync(exchange);sync(knowledge);exchange.interpret({...req,...current(a)});
 const accepted=siteReports.appraise({...req,trust,selected:true,...current(a)});
 sync(knowledge);knowledge.change({actor,kind:"capability",id:perceptionCapability,known:false,...current(a)});
 if(closed)close(a,false);
 move(a,actor,market);a.scheduler.advance(2n);
 assert.equal(effort(a).available,0n);assert.equal(siteKnowledge.known(actor,site),null);
 return {a,accepted};
}
test("accepted remote site knowledge survives restore and enables independently ranked local recovery without firsthand discovery",()=>{
 const {a,accepted}=setup(),b=town(a.checkpoint());
 assert.equal(a.agency.siteReports.planningSources(actor)[0].eventId,accepted.id);
 pair(a,b,5n);assert.equal(effort(a).busy?.region,market);
 const e=a.world.events(effort(a).busy.event-1,1)[0],d=a.world.events(e.evidence.request.decision-1,1)[0].evidence.cognitiveChoice;
 const o=d.offers.find(o=>o.id===d.decision.selected);
 assert.equal(o.input.context.discovery,undefined);assert.equal(o.input.context.siteReport.event,accepted.id);assert.ok(o.causes.includes(accepted.id));
 assert.equal(o.input.context.siteReport.trust,800000n);
 pair(a,b,8n);assert.equal(effort(a).available,2n);assert.equal(a.agency.siteKnowledge.known(actor,site),null);
 const c=town(a.checkpoint());assert.deepEqual(c.checkpoint(),a.checkpoint());
});
test("accepted identity does not override actual availability and low trust cannot establish planning familiarity",()=>{
 const {a}=setup({closed:true}),b=town(a.checkpoint());pair(a,b,5n);
 assert.equal(effort(a).busy,null);assert.equal(effort(a).available,0n);assert.equal(a.agency.siteReports.planningSources(actor).length,1);
 close(a,true);close(b,true);pair(a,b,9n);assert.equal(effort(a).busy?.region,market);
 pair(a,b,12n);assert.equal(effort(a).available,2n);
 const {a:c}=setup({trust:100000n});c.scheduler.advance(5n);
 assert.equal(c.agency.siteReports.planningSources(actor).length,0);assert.equal(effort(c).busy,null);assert.equal(effort(c).available,0n);
});
test("historical report witness rejects foreign recipients, expiry and sources beyond the decision frontier",()=>{
 const {a,accepted}=setup(),policy=a.agency.siteReports.policy(),w=a.world;
 const r=projectAcceptedSituatedReport(w,policy,actor,accepted.id,{at:w.time,before:w.eventCount+1});
 assert.equal(r.eventId,accepted.id);assert.equal(r.values.site,site);
 assert.throws(()=>projectAcceptedSituatedReport(w,policy,sender,accepted.id),/Invalid accepted situated report witness/);
 assert.throws(()=>projectAcceptedSituatedReport(w,policy,actor,accepted.id,{at:w.time+101n}),/Expired situated report witness/);
 assert.throws(()=>projectAcceptedSituatedReport(w,policy,actor,accepted.id,{before:accepted.id}),/Invalid accepted situated report witness/);
});
