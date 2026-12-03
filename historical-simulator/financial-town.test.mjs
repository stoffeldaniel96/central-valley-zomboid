import test from "node:test";
import assert from "node:assert/strict";
import {createTown,townSummary,runTown,townLayout} from "./heterogeneous-town.mjs";
const controls={households:8,days:7,connected:true,freight:true,financial:true};
test("financial town adds actual accepted household and operating claims without creating currency",()=>{
 const a=createTown({controls});assert.equal(a.expenses.length,12);assert.equal(a.layout.totalCash,townLayout({...controls,financial:false}).totalCash);
 a.scheduler.advance(24n);const f=townSummary(a);assert.equal(f.finance.recognized,14n);assert.ok(f.finance.paid>0n);assert.ok(Object.values(f.checks).every(Boolean));
});
test("merchant capital replaces automatic procurement and installment payment schedules",()=>{
 const a=createTown({controls});const cp=a.scheduler.checkpoint();const text=JSON.stringify(cp,(_,v)=>typeof v==="bigint"?String(v):v);assert.ok(text.includes("town.capital.grocer.10"));assert.ok(!text.includes("merchant.competing-procure"));assert.ok(text.includes("recognitionOnly"));
 a.scheduler.advance(168n);const f=townSummary(a);assert.ok(f.wholesale>0n);assert.ok(f.finance.agreements.filter(x=>x.kind==="retail").some(x=>x.recognized>x.outstanding));assert.ok(Object.values(f.checks).every(Boolean));
});
test("financial town normal and disrupted runs preserve recognized claims, wages and cash",()=>{
 for(const corridorDisruption of [false,true]){const f=runTown({controls,corridorDisruption}).final;assert.ok(f.consumed>0n);assert.ok(f.paid>0n);assert.equal(f.finance.recognized,98n);assert.ok(Object.values(f.checks).every(Boolean))}
});
test("financial town checkpoint continues identically with active travel and due claims",()=>{
 const a=createTown({controls:{...controls,households:4,days:4}});a.scheduler.advance(35n);const b=createTown({checkpoint:a.checkpoint()});a.scheduler.advance(96n);for(let i=0;i<10000&&b.scheduler.time<96n;i++)b.scheduler.advance(96n,{budget:7});b.scheduler.advance(96n);assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(townSummary(a),townSummary(b));
});

test("household repayments occur at actual creditor encounters and preserve food reserve",()=>{
 const a=createTown({controls});a.scheduler.advance(168n);const es=a.world.events(),repays=es.filter(e=>e.interactionId==="economy.repayment.v1"&&e.evidence.request.offer.purpose==="household claim at actual workplace encounter");
 assert.ok(repays.length>0);
 for(const e of repays){const req=e.evidence.request,agreement=a.expenses.find(x=>req.id.startsWith("recurring:"+x.agreement+":"));assert.equal(agreement.kind,"household");assert.equal(req.offer.buyer,agreement.debtor);assert.equal(req.offer.seller,a.ledger.recurringAgreement(agreement.agreement).creditor)}
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
