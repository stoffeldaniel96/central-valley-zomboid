import test from "node:test";
import assert from "node:assert/strict";
import {createTown} from "./heterogeneous-town.mjs";
import {inspectCitizenHistory} from "./citizen-inspection.mjs";
const make=()=>createTown({controls:{households:8,days:7,connected:true,freight:true,financial:true},branch:"ordinary"});
const snapshot=(a,generation=2)=>({generation,branch:"ordinary",time:a.world.time,revision:a.world.revision});
const wire=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v));
test("inspector wire pages match direct evidence and preserve exact identities",()=>{
 const a=make();a.scheduler.advance(168n);const h=a.citizenHistory,t=snapshot(a),before=a.checkpoint(),rows=[];let cursor;
 for(let i=0;i<1000;i++){const p=wire(inspectCitizenHistory(h,t,{id:"0",cursor,limit:"7",scan:"11",indexBudget:"137"}));rows.push(...p.page.rows);assert.equal(p.profile.identity.ordinal,"0");assert.equal(p.context.classification,"deterministic-contextual-elaboration");assert.ok(p.page.candidatesExamined<=11);assert.ok(p.page.indexedThisPage<=137);cursor=p.page.cursor;if(p.page.complete)break}
 assert.equal(cursor,null);assert.deepEqual(rows,wire(h.page({actor:0n,limit:1000,scan:10000}).rows));assert.deepEqual(a.checkpoint(),before);
 assert.ok(rows.some(r=>r.classification==="recorded-relevance"));assert.ok(rows.some(r=>r.causes.length));
});
test("inspector cursor validates generation, branch, actor and cutoff",()=>{
 const a=make();a.scheduler.advance(35n);const h=a.citizenHistory,t=snapshot(a),p=inspectCitizenHistory(h,t,{id:0n,indexBudget:1,limit:1}),cursor=p.page.cursor;
 assert.ok(cursor);assert.throws(()=>inspectCitizenHistory(h,{...t,generation:3},{id:0n,cursor}),/scope mismatch/);
 assert.throws(()=>inspectCitizenHistory(h,t,{id:1n,cursor}),/scope mismatch/);
 assert.throws(()=>inspectCitizenHistory(h,t,{id:0n,cursor,through:p.page.through+1}),/cutoff mismatch/);
 assert.throws(()=>inspectCitizenHistory(h,t,{id:0n,cursor:"{"}),/Invalid citizen history cursor/);
 assert.throws(()=>inspectCitizenHistory(h,t,{id:0n,revision:t.revision+1}),/Stale/);
 const c=JSON.parse(cursor);c.branch="knox";assert.throws(()=>inspectCitizenHistory(h,t,{id:0n,cursor:JSON.stringify(c)}),/scope mismatch/);
});
test("pinned evidence can continue on an appended settled snapshot without claiming current profile is historical",()=>{
 const a=make();a.scheduler.advance(35n);const h=a.citizenHistory,t=snapshot(a),p=inspectCitizenHistory(h,t,{id:0n,indexBudget:1,limit:1});a.scheduler.advance(168n);
 const next=inspectCitizenHistory(h,snapshot(a),{id:0n,cursor:p.page.cursor,indexBudget:10000,scan:10000,limit:100});
 assert.equal(next.page.through,p.page.through);assert.equal(next.profile.at,168n);assert.ok(next.profile.through>next.page.through);
});
