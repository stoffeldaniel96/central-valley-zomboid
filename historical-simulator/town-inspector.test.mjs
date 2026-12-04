import test from "node:test";
import assert from "node:assert/strict";
import {TownInspector} from "./town-inspector.mjs";
import {createTown,townSummary} from "./heterogeneous-town.mjs";
test("town inspector matches direct execution and bounded continuation",()=>{
 const a=new TownInspector(),b=createTown({controls:{households:8,days:7,connected:true,freight:true,financial:true}});
 let s=a.advance({target:168,budget:1});assert.equal(s.advance.complete,false);
 if(!s.settled)assert.throws(()=>a.household({id:"home-000"}),/Unsettled/);
 for(let i=0;!s.advance.complete&&i<10000;i++)s=a.advance({target:168,budget:17});
 assert.equal(s.advance.complete,true);b.scheduler.advance(168n);const {food,...summary}=s.summary;assert.deepEqual(summary,townSummary(b));assert.equal(food.consumed,summary.consumed);assert.equal(food.demand,food.consumed+food.shortfall);assert.ok(food.shortfall>0n);assert.equal(food.households.reduce((n,h)=>n+h.shortfall,0n),food.shortfall);
 assert.ok(Object.values(s.summary.checks).every(Boolean));assert.throws(()=>a.advance({target:169}),/Invalid target/);
});
test("town household and citizen evidence use actual identities and revision pins",()=>{
 const a=new TownInspector(),s=a.advance({target:168,budget:100000}),h=a.household({id:"home-000",revision:s.revision});
 assert.equal(h.household.members.length,2);assert.equal(h.economic.actor,0n);assert.equal(h.food.id,"home-000");assert.equal(h.food.demand,h.food.consumed+h.food.shortfall);
 const p=a.citizenHistory({id:"0",limit:1,indexBudget:10000,scan:10000});assert.equal(p.profile.identity.ordinal,0n);
 assert.equal(a.occurrence({eventId:p.page.rows[0].eventId}).occurrence.eventId,p.page.rows[0].eventId);
 assert.throws(()=>a.household({id:"home-000",revision:s.revision+1}),/Stale/);
 const cursor=p.page.cursor;assert.ok(cursor);a.reset();assert.throws(()=>a.citizenHistory({id:"0",cursor}),/scope mismatch/);
});
test("corridor intervention is an actual condition change and preserves conservation",()=>{
 const a=new TownInspector();a.advance({target:24,budget:100000});const s=a.corridor({open:false});
 assert.equal(s.corridorOpen,false);a.advance({target:72,budget:100000});assert.equal(a.corridor({open:true}).corridorOpen,true);
 const end=a.advance({target:168,budget:100000});assert.ok(Object.values(end.summary.checks).every(Boolean));
 assert.throws(()=>a.corridor({open:"false"}),/Invalid/);assert.throws(()=>a.reset({households:129}),/Invalid/);
});

test("town decision explanation reports occurrence context without inventing missing agency",()=>{
 const a=new TownInspector(),s=a.advance({target:48,budget:100000}),p=a.citizenHistory({id:"0",limit:100,indexBudget:10000,scan:10000});
 const row=p.page.rows.find(r=>r.roles.length);assert.ok(row);
 const q={id:"0",eventId:row.eventId,generation:s.generation,revision:s.revision},x=a.decisionExplanation(q);
 assert.equal(x.explanation.event.eventId,row.eventId);assert.equal(x.explanation.classification,"recorded-occurrence-context-only");
 assert.equal(x.explanation.selected,null);assert.equal(a.status().revision,s.revision);
 assert.throws(()=>a.decisionExplanation({...q,revision:s.revision+1}),/Stale/);
});
