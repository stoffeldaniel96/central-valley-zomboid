import test from "node:test";
import assert from "node:assert/strict";
import {SimulatorInspector} from "./inspector.mjs";
import {syntheticGeography} from "./geographic-inputs.mjs";
function advance(i,branch,ticks){let n=0;while(n<ticks){const r=i.advance({branch,ticks:ticks-n,budget:2048});n+=r.completed;if(r.complete)break}}
function indexed(i,branch,id){const rows=[];let cursor,last;for(let k=0;k<10000;k++){last=i.citizenHistory({branch,id,cursor,limit:7,indexBudget:11,scan:13});rows.push(...last.page.rows);assert.ok(last.page.indexedThisPage<=11);assert.ok(last.page.candidatesExamined<=13);cursor=last.page.cursor;if(!cursor)return {rows,last}}throw Error("Unfinished indexed history")}
function legacy(i,branch,id){const rows=[];let after=0;for(let k=0;k<10000;k++){const p=i.citizen({branch,id,after,limit:7});rows.push(...p.events);after=p.next;if(p.complete)return rows}throw Error("Unfinished legacy history")}
test("geographic inspector indexed participation matches original on ordinary and Knox branches",()=>{
 const i=new SimulatorInspector(syntheticGeography(4,1000n),{horizon:24}),leaf=i.metadata().regions.find(r=>r.model).id;
 advance(i,"ordinary",6);const id=i.ranges({region:leaf,limit:1}).ranges[0].start,cp=i.export(),first=indexed(i,"ordinary",id);
 assert.equal(first.last.context,null);assert.equal(first.last.profile.identity.ordinal,id);
 assert.deepEqual(first.rows.map(r=>r.eventId),legacy(i,"ordinary",id).map(r=>r.eventId));assert.equal(i.export(),cp);
 i.fork({region:leaf,count:8});advance(i,"knox",6);advance(i,"ordinary",6);
 for(const branch of ["ordinary","knox"]){const r=indexed(i,branch,id);assert.deepEqual(r.rows.map(r=>r.eventId),legacy(i,branch,id).map(r=>r.eventId));assert.ok(r.rows.every(x=>i.occurrence({branch,eventId:x.eventId}).occurrence.eventId===x.eventId))}
});
test("large geographic cohort index remains proportional to event ranges, not citizen count",()=>{
 const i=new SimulatorInspector(syntheticGeography(4,1000000n),{horizon:12});advance(i,"ordinary",6);
 const leaf=i.metadata().regions.find(r=>r.model).id,id=i.ranges({region:leaf,limit:1}).ranges[0].start,first=i.citizenHistory({id,indexBudget:1,limit:1});
 assert.ok(first.page.cursor);const {rows,last}=indexed(i,"ordinary",id);assert.deepEqual(rows.map(r=>r.eventId),legacy(i,"ordinary",id).map(r=>r.eventId));
 assert.ok(last.index.postings<100000);assert.equal(i.regions().summary.total,4000000n);
 const saved=i.export();i.restore(saved);assert.throws(()=>i.citizenHistory({id,cursor:first.page.cursor}),/scope mismatch/);
 const again=indexed(i,"ordinary",id);assert.deepEqual(again.rows,rows);assert.equal(i.export(),saved);
});
