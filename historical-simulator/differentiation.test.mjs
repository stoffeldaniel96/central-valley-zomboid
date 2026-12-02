import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {TemporalMeasurements} from "./temporal-measurements.mjs";
import {allocateOpportunities,overlapCount} from "./opportunity-competition.mjs";
import {parseGeography,geographyV1} from "./geography.mjs";
import {refineCompetitionCity,readCoordinationTemplate} from "./competition-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
const r=(start,end,state="susceptible")=>({start:BigInt(start),end:BigInt(end),state});
const cfg={version:1,fields:[{id:"a",initial:0,driftPerTick:0,feedback:[{kind:"activity",mechanism:"a-service",rolePrefix:"actor",delta:1000000}]},{id:"b",initial:0,driftPerTick:0,feedback:[{kind:"activity",mechanism:"b-service",rolePrefix:"actor",delta:500000}]}]};
const event=(eventId,mechanism,rs)=>({eventId,at:1n,kind:"activity",mechanism:{id:mechanism},roles:[{key:"actor",ranges:rs}]});
test("joint temporal partitions conserve exact identity and metadata across disjoint ranges",()=>{
 const l=new TemporalMeasurements(cfg,{identityLimit:40000000n});
 l.consume(event(1,"a-service",[r(10,30),r(50,60)]));l.consume(event(2,"b-service",[r(20,40)]));
 const rs=[r(0,25),r(25,45,"resistant"),r(50,40000000)],cp=l.checkpoint(),groups=l.partition(["b","a"],rs,1n);
 assert.equal(groups.length,4);assert.equal(groups.reduce((n,g)=>n+g.count,0n),39999995n);
 assert.deepEqual(l.partition(["a","b"],rs,1n),groups);assert.deepEqual(l.checkpoint(),cp);
 for(let i=0;i<groups.length;i++){const g=groups[i];for(let j=0;j<i;j++)assert.equal(overlapCount(g.ranges,groups[j].ranges),0n);
  for(const f of ["a","b"]){const m=l.measure(f,g.ranges,1n);assert.equal(m.min,g.values[f]);assert.equal(m.max,g.values[f])}
  for(const x of g.ranges)assert.equal(x.state,x.start>=25n&&x.start<45n?"resistant":"susceptible");
 }
 assert.throws(()=>l.partition(["a","b"],rs,1n,{maxGroups:3}),/cohort limit/);
 const fresh=new TemporalMeasurements(cfg,{identityLimit:40000000n});assert.equal(fresh.partition(["a","b"],[r(0,40000000)],100n).length,1);
});
test("distinct temporal cohorts compete for the same capacity without averaging away eligibility",()=>{
 const l=new TemporalMeasurements(cfg,{identityLimit:100n});l.consume(event(1,"a-service",[r(0,50)]));
 const groups=l.partition(["a"],[r(0,100)],1n);
 const plan=allocateOpportunities({capacities:new Map([["site",25n]]),candidates:groups.map(g=>({id:g.key,ranges:g.ranges,maximum:g.count,weight:1,claims:[{key:"site",perEntity:1n}],project:()=>({eligible:g.values.a===0,score:1-g.values.a})}))});
 assert.equal(plan.allocations.length,1);assert.equal(plan.allocations[0].allocated,25n);assert.equal(overlapCount(plan.allocations[0].ranges,[r(0,50)]),0n);
});
const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),city="turlock",policy=readCoordinationTemplate(new URL("./templates/local-differentiated-forces.json",import.meta.url));
const advance=(i,target)=>{while(Number(i.status().branches[0].time)<target||!i.status().branches[0].settled){const s=i.status().branches[0];i.advance({ticks:Math.min(100,Math.max(1,target-Number(s.time))),budget:4096})}};
function events(i,kind,mechanism,tick){
 let after=0,out=[];while(true){const p=i.occurrences({region:city,kind,after,limit:100});for(const e of p.occurrences)if(e.at===BigInt(tick)&&e.mechanism.id===mechanism)out.push(i.occurrence({eventId:e.eventId}).occurrence);if(p.complete)break;after=p.next}return out;
}
test("yesterday's actual participants and unsatisfied residents make different decisions next day",()=>{
 const baseline=refineCompetitionCity(raw,city,policy);
 // Deliberately constrain resolved service so both satisfied and
 // unsatisfied residents remain available for the following day.
 const d=geographyV1({...baseline,id:baseline.id+"-limited-service-fixture",localActivity:baseline.localActivity.map(c=>({...c,places:c.places.map(p=>p.purpose==="recreation"?{...p,visitorsPerStaff:2}:p)}))}),i=new SimulatorInspector(d,{horizon:48});assert.deepEqual(geographyV1(d),d);
 advance(i,19);const first=events(i,"interaction","local.recreation.encounter",19).flatMap(o=>o.roles.filter(r=>r.key.startsWith("participant:visitor.")).flatMap(r=>r.ranges));assert.ok(first.length);
 advance(i,41);const cp=i.export();advance(i,42);
 const next=events(i,"activity","local.intention",42).filter(o=>o.evidence.purpose==="recreation"&&o.evidence.role==="visitor");
 assert.ok(next.length);assert.ok(next.some(o=>o.evidence.competition.differentiation.groups>1));
 const rs=next.flatMap(o=>o.roles.flatMap(r=>r.ranges));
 assert.equal(overlapCount(first,rs),0n);
 for(const o of next){const v=o.evidence.competition.differentiation.values;assert.ok(v["affiliation-satisfaction"]<.45);assert.equal(o.evidence.motivation.temporal["affiliation-satisfaction"].current,v["affiliation-satisfaction"])}
 assert.equal(i.activity().worldTotal,39538223n);assert.ok(i.activity({window:1}).summary.differentiatedBatches>0);const end=i.export();i.restore(cp);advance(i,42);assert.equal(i.export(),end);
 console.log("H6H-F differentiated next day "+JSON.stringify({first: first.reduce((n,r)=>n+r.end-r.start,0n),next:rs.reduce((n,r)=>n+r.end-r.start,0n),batches:next.length,returningParticipants:overlapCount(first,rs)},(_,v)=>typeof v==="bigint"?String(v):v));
});
