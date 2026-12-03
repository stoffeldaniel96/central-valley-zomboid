import test from "node:test";
import assert from "node:assert/strict";
import {CitizenOccurrenceIndex,rangeBlocks} from "./citizen-index.mjs";
import {summarizeCitizen} from "./citizen-history.mjs";
import {elaborateCitizenContext} from "./citizen-context.mjs";
import {createTown} from "./heterogeneous-town.mjs";
const controls={households:8,days:7,connected:true,freight:true,financial:true};
function indexed(h,actor,through,limits={}){const ps=[];let cursor;for(let i=0;i<10000;i++){const p=h.indexedPage({actor,through,cursor,limit:7,scan:11,indexBudget:137,...limits});ps.push(p);if(p.complete)return ps;cursor=p.cursor}throw Error("Index did not finish")}
test("compressed role ranges cover billions of identities without enumerating them",()=>{
 const end=1n<<40n,events=[{id:1,at:0n,kind:"activity",activityId:"cohort",region:"home",ranges:[{start:0n,end}],reason:"cohort participation"},{id:2,at:1n,kind:"activity",activityId:"exact",region:"home",ranges:[{start:end-1n,end}],reason:"exact participant"}],world={eventCount:2,events:(a,l)=>events.slice(a,a+l)},x=new CitizenOccurrenceIndex({world});
 assert.deepEqual(rangeBlocks(0n,end),[{level:40,start:0n}]);x.sync();assert.equal(x.stats().postings,2);
 assert.deepEqual(x.candidates({actor:end-1n}).ids,[1,2]);assert.deepEqual(x.candidates({actor:123n}).ids,[1]);assert.deepEqual(x.candidates({actor:end}).ids,[]);
 const blocks=rangeBlocks(3n,19n);assert.equal(blocks.reduce((n,b)=>n+(1n<<BigInt(b.level)),0n),16n);
});
test("indexed pages match complete linear projection for every citizen, including remote obligations",()=>{
 const a=createTown({controls});a.scheduler.advance(168n);const h=a.citizenHistory,through=a.world.eventCount;let candidates=0;
 for(let actor=0n;actor<a.layout.population;actor++){
  const linear=h.page({actor,through,limit:1000,scan:10000}),ps=indexed(h,actor,through);
  assert.deepEqual(ps.flatMap(p=>p.rows),linear.rows);assert.deepEqual(summarizeCitizen(ps),summarizeCitizen([linear]));
  for(const p of ps){assert.ok(p.candidatesExamined<=11);assert.ok(p.indexedThisPage<=137);candidates+=p.candidatesExamined}
 }
 assert.ok(candidates<through*Number(a.layout.population)/2);assert.equal(h.indexStats().indexedThrough,through);
});
test("scoped pinned cursor survives append and rebuild and rejects another branch",()=>{
 const a=createTown({controls,branch:"ordinary"});a.scheduler.advance(35n);const h=a.citizenHistory,through=a.world.eventCount,p=h.indexedPage({actor:0n,through,indexBudget:3,scan:1,limit:1}),cp=a.checkpoint(),b=createTown({checkpoint:cp}),other=createTown({controls,branch:"counterfactual"});
 a.scheduler.advance(168n);b.scheduler.advance(168n);
 assert.deepEqual(indexed(h,0n,through).flatMap(p=>p.rows),indexed(b.citizenHistory,0n,through).flatMap(p=>p.rows));
 assert.throws(()=>other.citizenHistory.indexedPage({actor:0n,cursor:p.cursor}),/scope mismatch/);
 assert.throws(()=>h.indexedPage({actor:1n,cursor:p.cursor}),/scope mismatch/);
 const resumed=b.citizenHistory.indexedPage({actor:0n,cursor:p.cursor});assert.equal(resumed.after,p.next);
});
test("context is deterministic, age-consistent, shared household keyed and branch-stable without mutation",()=>{
 const a=createTown({controls,branch:"ordinary"}),b=createTown({controls,branch:"counterfactual"}),before=a.checkpoint(),h=a.citizenHistory,x=h.context(0n),y=h.context(1n);
 assert.equal(x.classification,"deterministic-contextual-elaboration");assert.ok(x.fields.ageAtReference>=18);assert.ok(y.fields.ageAtReference<=17);assert.equal(x.baselineHousehold.contextKey,y.baselineHousehold.contextKey);
 assert.deepEqual(x,b.citizenHistory.context(0n));assert.deepEqual(a.checkpoint(),before);
 a.scheduler.advance(168n);assert.deepEqual(x,h.context(0n));assert.deepEqual(x,createTown({checkpoint:a.checkpoint()}).citizenHistory.context(0n));
 for(let actor=0n;actor<a.layout.population;actor++){const c=h.context(actor);assert.ok(c.fields.birthDate<="2000-04-01");assert.equal(c.baselineAgeClass,h.profile(actor).baseline.household.age)}
});

test("canonical interval blocks exactly cover arbitrary small ranges without overlap",()=>{
 for(let start=0n;start<32n;start++)for(let end=start+1n;end<=64n;end++){
  const blocks=rangeBlocks(start,end);let next=start;
  for(const b of blocks){const size=1n<<BigInt(b.level);assert.equal(b.start,next);assert.equal(b.start%size,0n);next+=size}
  assert.equal(next,end);
 }
});
test("cold continuation can rebuild the index behind a pinned cursor without skipping results",()=>{
 const a=createTown({controls});a.scheduler.advance(168n);const h=a.citizenHistory,first=h.indexedPage({actor:0n,limit:40,indexBudget:10000}),b=createTown({checkpoint:a.checkpoint()}),cold=b.citizenHistory;
 assert.ok(first.next>3);
 const p=cold.indexedPage({actor:0n,cursor:first.cursor,indexBudget:3,scan:1,limit:1});
 assert.equal(p.next,first.next);assert.equal(p.rows.length,0);assert.equal(p.indexedThisPage,3);assert.equal(p.complete,false);
 const tail=[];let cursor=p.cursor;
 for(let i=0;i<1000;i++){const q=cold.indexedPage({actor:0n,cursor,indexBudget:137,scan:11,limit:7});tail.push(q);cursor=q.cursor;if(q.complete)break}
 assert.ok(tail.at(-1).complete);assert.deepEqual([...first.rows,...tail.flatMap(q=>q.rows)],h.page({actor:0n,limit:1000,scan:10000}).rows);
});
test("context respects single-age bands and leap-day reference dates, leaves unknown ages unresolved",()=>{
 const policy={id:"calendar-v1",source:"test",seed:"test",adult:[18,18],minor:[0,0],givenNames:["Alex"],familyNames:["Reed"]};
 for(const date of ["2000-02-29","2001-02-28","2004-02-29","0099-01-01"])for(const age of ["adult","minor"])for(let actor=0n;actor<32n;actor++){
  const c=elaborateCitizenContext({world:"test",actor,baseline:{age},referenceDate:date,policy});
  assert.equal(c.fields.ageAtReference,age==="adult"?18:0);assert.ok(c.fields.birthDate<=date)
 }
 const unresolved=elaborateCitizenContext({world:"test",actor:0n,baseline:null,referenceDate:"2000-01-01",policy});assert.equal(unresolved.classification,"unresolved-context");
});
