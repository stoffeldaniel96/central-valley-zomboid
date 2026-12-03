import test from "node:test";
import assert from "node:assert/strict";
import {repaymentBase,repaymentTiming,liquidityBudget,projectLiquiditySpend} from "./temporal-liquidity.mjs";
const debt=(kind,due,remaining,extra={})=>({debtor:0n,unit:"cash",status:"outstanding",issuedAt:0n,origin:{kind,dueAt:due},remaining,...extra});
function fixture(){
 const world={revision:7,time:5n},records=new Map([["recurring:1:1",debt("recurring",2n,2n,{effectiveDueAt:9n})],["credit:1",debt("trade-credit",5n,3n)],["credit:2",debt("trade-credit",12n,4n)]]);
 const ledger={account:()=>({owner:{kind:"individual",id:"0"},unit:"cash",balance:8n}),recurringAgreement:()=>({id:1,debtor:0n,unit:"cash",recognized:1,firstDue:2n,every:4n,installments:3,amount:2n}),obligation:id=>{if(!records.has(id))throw Error("Unknown obligation");return records.get(id)}};
 const q={actor:0n,account:"cash",agreements:[1],creditObligations:["credit:1","credit:2"],through:8n,buffer:1n,expectedRevision:7};return {world,ledger,records,q};
}
test("extensions shift pressure without changing principal; unrecognized installments remain distinct",()=>{
 const f=fixture(),p=liquidityBudget(f,f.q);
 assert.deepEqual([p.recognizedOutstanding,p.recognizedNow,p.recognizedThrough,p.scheduledNow,p.scheduledThrough,p.deferredOutstanding,p.immediateReserve,p.reserve,p.free],[9n,3n,3n,0n,2n,6n,4n,6n,2n]);
 delete f.records.get("recurring:1:1").effectiveDueAt;const q=liquidityBudget(f,f.q);
 assert.equal(q.recognizedOutstanding,p.recognizedOutstanding);assert.equal(q.reserve,8n);assert.equal(q.free,0n);
 const r=liquidityBudget(f,{...f.q,through:20n});assert.equal(r.recognizedThrough,9n);assert.equal(r.scheduledThrough,4n);assert.equal(r.shortfall,6n);
});
test("alternative spending separates immediate survival from longer horizon exposure",()=>{
 const f=fixture(),p=liquidityBudget(f,f.q);
 assert.deepEqual(projectLiquiditySpend(p,4n),{feasible:true,amount:4n,balance:4n,immediateFree:0n,free:0n,immediateShortfall:0n,shortfall:2n});
 assert.deepEqual(projectLiquiditySpend(p,9n),{feasible:false,amount:9n});assert.equal(p.balance,8n);
});
test("foreign, wrong-unit, duplicate, stale and wrong-kind liabilities are rejected",()=>{
 const f=fixture();assert.throws(()=>liquidityBudget(f,{...f.q,expectedRevision:6}),/Stale/);
 assert.throws(()=>liquidityBudget(f,{...f.q,creditObligations:["credit:1","credit:1"]}),/Invalid liquidity/);
 assert.throws(()=>liquidityBudget(f,{...f.q,creditObligations:["recurring:1:1"]}),/kind mismatch/);
 f.records.get("credit:1").debtor=1n;assert.throws(()=>liquidityBudget(f,f.q),/owner/);
 f.records.get("credit:1").debtor=0n;f.records.get("credit:1").unit="other";assert.throws(()=>liquidityBudget(f,f.q),/unit/);
});
test("due-aware payment pauses without burning retries, including a second amendment",()=>{
 const o=debt("trade-credit",3n,2n,{effectiveDueAt:8n}),base=repaymentBase(o,1n,true),interval=2n;
 assert.equal(base,3n);assert.equal(repaymentBase(o,1n),1n);
 const step=(time,attempt,slot)=>repaymentTiming({obligation:o,base,interval,attempt,slot,time,dueAware:true});
 assert.deepEqual(step(3n,1),{deferAt:9n,deferSlot:3n,nextAt:5n,nextSlot:1n});
 o.effectiveDueAt=12n;assert.equal(step(9n,1,3n).deferAt,13n);
 const a=step(13n,1,5n);assert.equal(a.deferAt,null);assert.equal(a.nextSlot,6n);assert.equal(step(15n,2,6n).deferAt,null);
 assert.throws(()=>step(17n,1,7n),/Invalid repayment slot/);
 assert.throws(()=>step(14n,1,5n),/Invalid repayment boundary/);
});
test("legacy scheduling permits early repayment, and a cleared debt is not deferred",()=>{
 const o=debt("recurring",3n,2n,{effectiveDueAt:10n});
 const legacy=repaymentTiming({obligation:o,base:1n,interval:2n,time:3n,attempt:2});assert.equal(legacy.deferAt,null);assert.equal(legacy.nextSlot,undefined);
 o.status="cleared";assert.equal(repaymentTiming({obligation:o,base:3n,interval:2n,time:3n,attempt:1,dueAware:true}).deferAt,null);
});
