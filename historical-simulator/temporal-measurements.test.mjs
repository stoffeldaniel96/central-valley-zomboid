import test from "node:test";
import assert from "node:assert/strict";
import {TemporalMeasurements} from "./temporal-measurements.mjs";
import {readFileSync} from "node:fs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const range=(start,end)=>({start:BigInt(start),end:BigInt(end)});
const config={version:1,fields:[{id:"satisfaction",initial:600000,driftPerTick:-100000,feedback:[{kind:"interaction",mechanism:"service",rolePrefix:"participant:recipient.",delta:500000}]}]};
const event=(eventId,at,ranges,role="participant:recipient.a")=>({eventId,at:BigInt(at),kind:"interaction",mechanism:{id:"service"},roles:[{key:role,ranges}]});
test("temporal state is lazy, range-exact, bounded and only relieved by committed matching roles",()=>{
 const l=new TemporalMeasurements(config,{identityLimit:40000000n}),all=[range(0,40000000)];
 assert.deepEqual(l.measure("satisfaction",all,2n),{count:40000000n,value:.4,min:.4,max:.4});assert.equal(l.stats().fields[0].segments,0);
 const cp=l.checkpoint();assert.deepEqual(l.project("satisfaction",[range(0,10)],2n,500000),{count:10n,current:.4,after:.9});assert.deepEqual(l.checkpoint(),cp);
 l.consume(event(1,2,[range(10,20)]));assert.equal(l.measure("satisfaction",[range(10,20)],2n).value,.9);assert.equal(l.measure("satisfaction",[range(0,10)],2n).value,.4);
 l.consume(event(2,3,[range(15,25)]));assert.equal(l.measure("satisfaction",[range(15,20)],3n).value,1);assert.equal(l.measure("satisfaction",[range(20,25)],3n).value,.8);
 l.consume(event(3,3,[range(0,5)],"participant:staff.a"));assert.equal(l.measure("satisfaction",[range(0,5)],3n).value,.3);
 const s=l.checkpoint(),other=new TemporalMeasurements(config,{identityLimit:40000000n}).restore(s,{time:3n,eventCount:3});
 assert.deepEqual(other.measure("satisfaction",all,8n),l.measure("satisfaction",all,8n));assert.throws(()=>other.consume(event(3,3,[range(1,2)])),/history order/);
 other.consume(event(4,20,[range(0,1)]));assert.equal(other.stats().fields[0].explicitIdentities,1n);
 assert.throws(()=>other.restore({...s,lastEvent:100},{time:3n,eventCount:3}),/checkpoint/);
});
test("increasing temporal measurements and negative feedback use the same state primitive",()=>{
 const c=structuredClone(config);c.fields[0].initial=0;c.fields[0].driftPerTick=200000;c.fields[0].feedback[0].delta=-700000;
 const l=new TemporalMeasurements(c,{identityLimit:100n});assert.equal(l.measure("satisfaction",[range(0,100)],10n).value,1);
 l.consume(event(1,10,[range(40,60)]));assert.equal(l.measure("satisfaction",[range(40,60)],10n).value,.3);assert.equal(l.measure("satisfaction",[range(0,40)],10n).value,1);
 assert.equal(l.measure("satisfaction",[range(40,60)],12n).value,.7);
});
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-temporal-forces.json",import.meta.url));
const advance=(i,target,branch="ordinary")=>{while(Number(i.status().branches.find(b=>b.branch===branch).time)<target||!i.status().branches.find(b=>b.branch===branch).settled){const s=i.status().branches.find(b=>b.branch===branch),a=i.advance({branch,ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096});if(a.complete&&Number(a.time)<target)throw Error("Horizon reached")}};
test("actual recreation participation creates persistent identity differentiation; intentions do not",()=>{
 const data=refineCompetitionCity(raw,city,policy),i=new SimulatorInspector(data,{horizon:48});assert.deepEqual(geographyV1(data),data);
 advance(i,18);const d=i.local({city});assert.equal(d.temporal.fields.find(f=>f.id==="affiliation-satisfaction").explicitIdentities,0n);assert.ok(d.temporal.fields.find(f=>f.id==="activity-strain").explicitIdentities>0n);
 assert.ok(d.places.some(p=>p.purpose==="recreation"&&p.lanePresent>0n));
 const cp=i.export();advance(i,19);const after=i.local({city});assert.ok(after.temporal.fields.find(f=>f.id==="affiliation-satisfaction").explicitIdentities>0n);
 assert.ok(after.temporal.groups.some(g=>g.field==="affiliation-satisfaction"&&g.max>g.min&&g.max===1));
 const feed=i.feed({region:city,category:"competition",limit:100});assert.ok(feed.rows.some(r=>r.summary.includes("affiliation-satisfaction")));
 const end=i.export();i.restore(cp);advance(i,19);assert.equal(i.export(),end);
 let found=null,cursor=0;
 while(true){const page=i.occurrences({region:city,kind:"interaction",after:cursor,limit:100});found=page.occurrences.find(o=>o.at===19n&&o.mechanism.id==="local.recreation.encounter");if(found||page.complete)break;cursor=page.next}
 assert.ok(found);const o=i.occurrence({eventId:found.eventId}).occurrence,participant=o.roles.find(r=>r.key.startsWith("participant:visitor.")).ranges[0].start;
 assert.equal(i.citizen({id:participant}).temporal.find(f=>f.id==="affiliation-satisfaction").value,1);assert.ok(i.citizen({id:participant}).temporal.find(f=>f.id==="activity-strain").value>=.15);
 advance(i,20);assert.equal(i.citizen({id:participant}).temporal.find(f=>f.id==="affiliation-satisfaction").value,.98);
 i.fork({region:city,count:1});assert.equal(i.citizen({branch:"knox",id:participant}).temporal.find(f=>f.id==="affiliation-satisfaction").value,.98);
 advance(i,23,"knox");assert.equal(i.citizen({id:participant}).temporal.find(f=>f.id==="affiliation-satisfaction").value,.98);assert.equal(i.citizen({branch:"knox",id:participant}).temporal.find(f=>f.id==="affiliation-satisfaction").value,.92);
 assert.equal(i.activity().worldTotal,39538223n);
});
test("unsupported feedback cannot be silently ignored",()=>{
 const bad=structuredClone(policy);bad.temporal.fields[0].feedback[0].mechanism="not-bound";assert.throws(()=>refineCompetitionCity(raw,city,bad),/Unsupported local temporal/);
});

test("sparse temporal range updates agree with dense reference across overlap, decay and checkpoint",()=>{
 const n=64,small=new TemporalMeasurements(config,{identityLimit:BigInt(n)}),dense=Array(n).fill(600000);
 let seed=19,rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed};let time=0n;
 for(let k=1;k<=100;k++){
  const dt=rand()%3;time+=BigInt(dt);for(let i=0;i<n;i++)dense[i]=Math.max(0,dense[i]-dt*100000);
  const start=rand()%n,end=Math.min(n,start+1+rand()%20),role=k%5===0?"participant:staff.a":"participant:recipient.a";
  small.consume(event(k,time,[range(start,end)],role));if(role.startsWith("participant:recipient"))for(let i=start;i<end;i++)dense[i]=Math.min(1000000,dense[i]+500000);
  for(let i=0;i<n;i++)assert.equal(small.measure("satisfaction",[range(i,i+1)],time).value,dense[i]/1000000);
  assert.equal(small.measure("satisfaction",[range(0,n)],time).value,Math.floor(dense.reduce((a,b)=>a+b,0)/n)/1000000);
  if(k%10===0){const restored=new TemporalMeasurements(config,{identityLimit:BigInt(n)}).restore(small.checkpoint(),{time,eventCount:k});assert.deepEqual(restored.checkpoint(),small.checkpoint())}
 }
});
