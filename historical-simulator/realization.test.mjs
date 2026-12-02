import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography} from "./geography.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
import {startGeographic} from "./geographic-world.mjs";
import {buildRealization,retainContinuity,PROFILE} from "./realization.mjs";
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),data=refineWeeklyCity(raw);
const advance=(i,target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch);i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
const artifact={format:"test-coggent-state",version:1,producer:"reference adapter fixture (not COGR)",payload:{affect:{sample:0.2},beliefs:[{subject:"test",confidence:0.4}],memory:[]}};
const req=(c,a=artifact)=>({identity:c.identity,snapshot:c.snapshot,artifact:a});
test("arbitrary statewide identity context is lazy, bounded and does not create a mind",()=>{
 const i=new SimulatorInspector(data,{horizon:12}),before=i.export();
 for(const id of [0n,39538222n,180124n]){
  const {context:c}=i.realization({id});
  assert.equal(c.identity.ordinal,String(id));assert.equal(c.identity.namespace,data.id);assert.equal(c.eligibility.living,true);
  assert.equal(c.cognitiveContinuity.status,"unrealized");assert.ok(c.initialization.unresolved.includes("five-factor-dispositions"));assert.ok(c.initialization.unresolved.includes("affective-state"));
  assert.deepEqual(c.evidence.records,[]);assert.equal(c.hostFacts.lifecycle,i.citizen({id}).entity.state);assert.doesNotThrow(()=>JSON.stringify(c));
 }
 assert.equal(i.export(),before);assert.throws(()=>i.realization({id:39538223n}),/Unknown entity/);
});
test("local realization exports persistent membership and bounded own participation, not omniscient history",()=>{
 const i=new SimulatorInspector(data,{horizon:24});advance(i,10);
 const school=i.local({city:"turlock"}).places.find(p=>p.purpose==="school"&&p.present>0n);
 const id=i.ranges({region:school.id,limit:1}).ranges[0].start;
 const citizen=i.citizen({id}),q=i.realization({id,limit:1}),c=q.context;
 assert.equal(c.hostFacts.location,school.id);assert.equal(c.hostFacts.local.home,citizen.local.home);
 assert.ok(c.hostFacts.local.assignments.some(a=>a.place===school.id));assert.equal(c.hostFacts.household.id,citizen.household.id);
 if(c.hostFacts.household.members)assert.ok(c.hostFacts.household.members.every(m=>!("state" in m)&&!("region" in m)));
 assert.equal(c.evidence.records.length,1);assert.ok(c.evidence.scanned<=2048);
 const r=c.evidence.records[0];assert.equal(r.epistemicStatus,"participation-evidence-only");assert.ok(!("causes" in r)&&!("reason" in r)&&!("evidence" in r)&&!("participants" in r));assert.ok(r.effects.every(e=>e.kind==="own-transfer"));
 assert.throws(()=>i.realization({id,before:c.evidence.nextBefore}),/pinned snapshot/);
 const p=i.realization({id,before:c.evidence.nextBefore,generation:q.generation,revision:q.revision,limit:5}).context;
 assert.ok(p.evidence.records.every(e=>e.eventId<r.eventId));assert.equal(p.initialization.seed.value,c.initialization.seed.value);
 advance(i,11);assert.throws(()=>i.realization({id,before:p.evidence.nextBefore,generation:q.generation,revision:q.revision}),/Stale/);
});
test("trusted continuity retention preserves world facts and survives fork and checkpoint, rejects stale and foreign writes",()=>{
 const i=new SimulatorInspector(data,{horizon:12});const id=0n,q=i.realization({id}),c=q.context,original=c.hostFacts;
 const changed=i.retainRealization({generation:q.generation,request:req(c)});assert.equal(changed.snapshot.detailVersion,1);
 const retained=i.realization({id}).context;assert.deepEqual(retained.hostFacts,original);assert.deepEqual(retained.cognitiveContinuity.artifact,artifact);assert.equal(retained.cognitiveContinuity.lastEvent,changed.eventId);
 assert.deepEqual(retained.evidence.records,[]);assert.equal(retained.initialization.seed.value,c.initialization.seed.value);
 assert.throws(()=>i.retainRealization({generation:q.generation,request:req(c)}),/Stale/);
 assert.throws(()=>i.retainRealization({generation:q.generation,request:{...req(retained),location:"foreign"}}),/Invalid continuity request/);
 assert.throws(()=>i.retainRealization({generation:q.generation,request:req(retained,{...artifact,payload:{x:"x".repeat(140000)}})}),/too large/);
 assert.throws(()=>i.retainRealization({generation:q.generation,request:req(retained,{...artifact,payload:JSON.parse('{"__proto__":1}')} )}),/Invalid continuity key/);
 const checkpoint=i.export();i.fork({region:"turlock",count:1});const k=i.realization({branch:"knox",id}).context;assert.deepEqual(k.identity,retained.identity);assert.equal(k.initialization.seed.value,retained.initialization.seed.value);assert.deepEqual(k.cognitiveContinuity.artifact,artifact);
 assert.throws(()=>i.retainRealization({branch:"knox",generation:i.status().generation,request:req(retained)}),/Stale or foreign/);
 const k2=i.realization({branch:"knox",id});i.retainRealization({branch:"knox",generation:k2.generation,request:req(k2.context,{...artifact,payload:{changed:true}})});
 assert.deepEqual(i.realization({id}).context.cognitiveContinuity.artifact,artifact);
 i.restore(checkpoint);assert.deepEqual(i.realization({id}).context.cognitiveContinuity.artifact,artifact);
 assert.throws(()=>i.retainRealization({generation:q.generation,request:req(retained)}),/generation/);
});
test("nonliving entity stays inspectable but cannot be realized as a living Coggent",()=>{
 const run=startGeographic(data),w=run.world,id=0n;
 // Use the actual lifecycle contract to introduce infection and advance.
 const e=w.locate(id),sus=[...w.ranges("world","susceptible","human")][0].start;
 w.transitionRanges({expectedRevision:w.revision,template:"human",from:"susceptible",to:"incubating",ranges:[{start:sus,end:sus+1n}],reason:"test infection"});
 while(w.time<12n){const r=run.advance({budget:100000});if(r.status.complete)break}
 const c=buildRealization(run,data,sus);assert.equal(c.eligibility.living,false);assert.ok(c.evidence.records.every(e=>e.kind!=="transition"&&e.kind!=="interaction"));
 assert.throws(()=>retainContinuity(run,req(c)),/not living/);
});
