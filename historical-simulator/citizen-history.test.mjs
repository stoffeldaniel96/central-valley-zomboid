import test from "node:test";
import assert from "node:assert/strict";
import {createTown,townSummary} from "./heterogeneous-town.mjs";
import {CitizenHistory,summarizeCitizen} from "./citizen-history.mjs";
const controls={households:8,days:7,connected:true,freight:true,financial:true};
function setup(){const a=createTown({controls});a.scheduler.advance(168n);return a}
const history=a=>a.citizenHistory;
function pages(h,actor,through,scan=137,limit=7){const out=[];let after=0;do{const p=h.page({actor,through,after,scan,limit});out.push(p);after=p.next;if(p.complete)return out}while(out.length<10000);throw Error("History page limit")}
test("bounded citizen history pages match a single complete scan and never create events",()=>{
 const a=setup(),h=history(a),before=a.checkpoint(),through=a.world.eventCount,actor=0n;
 const paged=pages(h,actor,through),single=pages(h,actor,through,10000,1000);
 assert.deepEqual(paged.flatMap(p=>p.rows),single.flatMap(p=>p.rows));assert.deepEqual(summarizeCitizen(paged),summarizeCitizen(single));assert.deepEqual(a.checkpoint(),before);
 assert.ok(paged.every(p=>p.examined<=137&&p.rows.length<=7));
});
test("personal cash reconciles exactly, automatic earnings match source work, and minors receive only own allocations",()=>{
 const a=setup(),h=history(a),through=a.world.eventCount,actor=0n,rows=pages(h,actor,through),s=summarizeCitizen(rows),profile=h.profile(actor);
 assert.equal(s.accounts[0].closing,profile.accounts[0].balance);assert.equal(s.accounts[0].opening,profile.accounts[0].opening);
 const wages=s.claims.filter(c=>c.id.startsWith("service:"));assert.ok(wages.length>0);assert.equal(wages.length,s.work);
 for(const c of wages)assert.equal(c.issued,a.ledger.obligation(c.id).amount);
 const minor=summarizeCitizen(pages(h,1n,through));assert.equal(minor.accounts.length,0);assert.equal(minor.work,0);
 assert.ok(minor.nutrition[0].allocated>0n);assert.ok(minor.nutrition[0].required>=minor.nutrition[0].allocated);
 const household=townSummary(a).households[0];assert.equal(s.nutrition[0].allocated+minor.nutrition[0].allocated,household.consumed);
});
test("remote debtor relevance does not invent physical participation and matching counterpart claims agree",()=>{
 const a=setup(),h=history(a),through=a.world.eventCount,actor=0n,worker=pages(h,actor,through).flatMap(p=>p.rows);
 const due=worker.find(r=>r.mechanism.id==="economy.recurring-due.v1");assert.equal(due.classification,"recorded-relevance");assert.deepEqual(due.roles,[]);
 const claim=due.facts.find(f=>f.kind==="claim-issued"),other=pages(h,claim.creditor,through).flatMap(p=>p.rows).find(r=>r.eventId===due.eventId),counter=other.facts.find(f=>f.kind==="claim-issued");
 assert.equal(counter.id,claim.id);assert.equal(counter.amount,claim.amount);assert.equal(counter.side,"receivable");assert.equal(claim.side,"payable");
});
test("pinned histories survive append and checkpoint restoration with no future leakage",()=>{
 const a=createTown({controls});a.scheduler.advance(35n);const h=history(a),through=a.world.eventCount,before=pages(h,0n,through),b=createTown({checkpoint:a.checkpoint()});
 a.scheduler.advance(168n);b.scheduler.advance(168n);assert.deepEqual(pages(h,0n,through),before);assert.deepEqual(pages(history(b),0n,through),before);
 assert.deepEqual(h.profile(0n),history(b).profile(0n));assert.ok(h.profile(0n).through>through);
});
test("partial scan exposes frontier and invalid summary boundaries fail closed",()=>{
 const a=setup(),h=history(a),p=h.page({actor:0n,scan:1,limit:1});assert.equal(p.next,1);assert.equal(p.complete,false);assert.equal(summarizeCitizen([p]).complete,false);
 assert.throws(()=>summarizeCitizen([h.page({actor:0n,after:2})]),/Noncontiguous/);
 assert.throws(()=>h.page({actor:0n,through:a.world.eventCount+1}),/cursor/);
});

test("every citizen in the bounded town reconciles to household consumption and paired economic claims",()=>{
 const a=setup(),h=history(a),through=a.world.eventCount,claims=new Map();let consumed=0n,work=0;
 for(let actor=0n;actor<a.layout.population;actor++){
  const s=summarizeCitizen(pages(h,actor,through)),profile=h.profile(actor);
  assert.equal(profile.identity.ordinal,actor);work+=s.work;
  for(const n of s.nutrition)consumed+=n.allocated;
  for(const account of s.accounts)assert.equal(account.closing,profile.accounts.find(x=>x.id===account.account).balance);
  for(const c of s.claims){const list=claims.get(c.id)??[];list.push(c);claims.set(c.id,list);assert.equal(c.remaining,a.ledger.obligation(c.id).remaining)}
 }
 const summary=townSummary(a);assert.equal(consumed,summary.consumed);assert.equal(BigInt(work)*2n,summary.produced);
 for(const [id,cs] of claims){assert.equal(cs.length,2);const [a,b]=cs;assert.ok(a.side!==b.side);assert.equal(a.issued,b.issued);assert.equal(a.paid,b.paid);assert.equal(a.remaining,b.remaining)}
});
