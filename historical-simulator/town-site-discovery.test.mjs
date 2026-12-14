import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {perceptionCapability} from "./local-semantic-exchange.mjs";
import {situatedDiscoveryActivity} from "./situated-discovery.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const actor=0n,home="home-000",market="market",site="public-rest.market",options={initial:0n,siteDiscovery:true};
const town=(checkpoint=null,dailyLife=options)=>createAgencyTown({corpus,dailyLife,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
const rests=t=>t.world.entityHistory(actor).filter(e=>e.activityId==="activity.effort-rest.v1");
const discoveries=t=>t.world.entityHistory(actor).filter(e=>e.activityId===situatedDiscoveryActivity);
const known=t=>t.agency.siteKnowledge.known(actor,site);
function move(t,to){return t.world.transferEntity({ordinal:actor,to,expectedRevision:t.world.revision,reason:"External displacement"});}
function perceive(t,value){const k=t.agency.knowledge;while(!k.sync({budget:2048}).complete){}return k.change({actor,kind:"capability",id:perceptionCapability,known:value,expectedRevision:t.world.revision});}
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++)if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return;}assert.fail("Town did not settle");}
function displaced({blind=false}={}){
 const a=town();a.scheduler.advance(1n);assert.equal(a.ledger.effortState(actor).busy.kind,"rest");assert.equal(known(a),null);
 a.scheduler.advance(2n);if(blind)perceive(a,false);move(a,market);a.scheduler.advance(2n);
 assert.equal(a.ledger.effortState(actor).available,0n);return a;
}
test("public site knowledge requires actual local encounter and is retained across restore and departure",()=>{
 const a=town();
 assert.equal(known(a),null);assert.throws(()=>a.agency.siteKnowledge.observe({actor,site,expectedRevision:a.world.revision}),/new recognized local encounter/);
 const b=displaced(),record=known(b),e=discoveries(b)[0];assert.ok(record);assert.equal(record.event,e.id);assert.equal(e.region,market);
 assert.equal(b.agency.siteKnowledge.known(3n,site),null);
 const restored=town(b.checkpoint());assert.deepEqual(known(restored),record);
 move(b,home);move(restored,home);pair(b,restored,3n);
 assert.deepEqual(known(b),record);assert.equal(discoveries(b).length,1);
});
test("a resident without local perception cannot discover public rest even when category recognition remains",()=>{
 const a=displaced({blind:true}),b=town(a.checkpoint());pair(a,b,5n);
 assert.equal(known(a),null);assert.equal(a.ledger.effortState(actor).busy,null);assert.equal(a.ledger.effortState(actor).available,0n);
 const learned=perceive(a,true);perceive(b,true);pair(a,b,6n);
 const e=discoveries(a)[0];assert.ok(e.causes.includes(learned.id));assert.equal(known(a).event,e.id);
 pair(a,b,9n);
 const start=rests(a).find(e=>e.region===market&&e.evidence.change.kind==="rest-start");assert.ok(start);
 const d=a.world.events(start.evidence.request.decision-1,1)[0].evidence.cognitiveChoice;
 const o=d.offers.find(o=>o.id===d.decision.selected);assert.deepEqual(o.input.context.discovery,known(a));assert.ok(o.causes.includes(e.id));
 pair(a,b,12n);assert.equal(a.ledger.effortState(actor).available,2n);
});
test("recognizing a closed site records identity but cannot admit recovery until the actual reopening",()=>{
 const a=town();a.scheduler.advance(1n);a.scheduler.advance(2n);
 a.world.setCondition({region:market,id:"public-rest-open",value:false,reason:"Public rest closes"});
 move(a,market);a.scheduler.advance(2n);const memory=known(a);assert.ok(memory);
 const b=town(a.checkpoint());pair(a,b,5n);assert.equal(a.ledger.effortState(actor).busy,null);
 for(const t of [a,b])t.world.setCondition({region:market,id:"public-rest-open",value:true,reason:"Public rest reopens"});
 pair(a,b,9n);assert.equal(a.ledger.effortState(actor).busy.region,market);
 pair(a,b,12n);assert.equal(a.ledger.effortState(actor).available,2n);assert.deepEqual(known(a),memory);assert.equal(discoveries(a).length,1);
});
