import test from "node:test";
import assert from "node:assert/strict";
import {normalizeProductionAdvertisements,nextAdvertisedCycle,projectProductionReports,observeProductionAdvertisement} from "./production-knowledge.mjs";
import {replayEncounterContext} from "./encounter-context.mjs";
import {estimateObservedActivity} from "./contingent-experience.mjs";
const lot=(unit,quantity)=>({unit,quantity});
const ad=normalizeProductionAdvertisements([{actor:3n,mechanism:"beans",region:"market",first:1n,every:2n,duration:1n,input:[lot("raw",1n)],output:[lot("food",2n)]}])[0];
const delivery=(sourceEvent,sourceAt,extra={})=>({counterpart:3n,region:"market",outcome:"settled",sourceEvent,sourceAt,give:[lot("raw",1n)],receive:[lot("note",1n)],...extra});
function perception(inbound=true){
 const profile={attention:1000000n,visibility:1000000n,send:["speech"],receive:["speech"]};
 const input={site:{visibility:1000000n,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:1000000n}]},actor:{...profile,receive:inbound?["speech"]:[]},other:profile,sight:null,channels:[null]};
 return {actor:0n,other:3n,at:8n,eventId:20,input,result:replayEncounterContext(input),causes:[19]};
}
const outcomes=[delivery(1,1n),delivery(2,2n),delivery(3,4n),delivery(4,6n),delivery(5,6n,{counterpart:2n}),delivery(6,6n,{give:[lot("note",1n)]}),delivery(7,6n,{outcome:"refused"})];
const reports=[{actor:3n,mechanism:"beans",start:3n,due:4n,outcome:"completed",event:10},{actor:3n,mechanism:"beans",start:5n,due:6n,outcome:"failed",event:null}];
test("advertised cycle reports are conditional on own prior input delivery, not private output history",()=>{
 const args={ad,observer:0n,at:8n,encounter:20,outcomes,completionReports:reports};
 const r=projectProductionReports(args);
 assert.deepEqual(nextAdvertisedCycle(ad,2n),{start:3n,due:4n});
 assert.deepEqual(r.map(x=>[x.event,x.sourceAt,x.outcome]),[[1,4n,"completed"],[3,6n,"failed"],[4,8n,"unknown"]]);
 assert.deepEqual(r[0].causes,[1,10,20]);assert.deepEqual(r[1].causes,[3,20]);
 const estimated=estimateObservedActivity({actor:0n,counterpart:3n,mechanism:"beans",at:8n,maxAge:12n,observations:r});
 assert.equal(estimated.probabilityBps,5000);assert.equal(estimated.unknown,1);
 assert.deepEqual(estimated.causes,[1,3,4,10,20]);
 const expired=estimateObservedActivity({actor:0n,counterpart:3n,mechanism:"beans",at:13n,maxAge:6n,observations:r});
 assert.equal(expired.probabilityBps,null);assert.deepEqual(expired.causes,[4,20]);
 assert.throws(()=>projectProductionReports({...args,completionReports:[...reports,{actor:3n,mechanism:"beans",start:7n,due:8n,outcome:"failed",event:null}]}),/Invalid communicated production result/);
});
test("advertisement delivery requires inbound communication and a matching speaker and region",()=>{
 let calls=0;
 const args={advertisements:[ad],perception:perception(),actor:0n,counterpart:3n,region:"market",at:8n,experience:{negotiatedOutcomes:actor=>{assert.equal(actor,0n);calls++;return outcomes}},reportCycles:q=>{calls++;assert.equal(q.actor,3n);assert.deepEqual(q.cycles,[{start:3n,due:4n},{start:5n,due:6n},{start:7n,due:8n}]);return reports}};
 const [r]=observeProductionAdvertisement(args);
 assert.equal(r.capability.delay,2n);assert.equal(r.capability.event,20);assert.equal(r.capability.observer,0n);
 assert.deepEqual(r.evidence,[1,3,4,10,19,20]);assert.equal(calls,2);
 assert.deepEqual(observeProductionAdvertisement({...args,perception:perception(false)}),[]);assert.equal(calls,2);
 assert.deepEqual(observeProductionAdvertisement({...args,region:"elsewhere"}),[]);assert.equal(calls,2);
 const forged=perception(false);forged.result.inbound.received=true;
 assert.throws(()=>observeProductionAdvertisement({...args,perception:forged}),/Invalid production advertisement perception/);
});
test("newly received capability does not fabricate an activity estimate",()=>{
 const [r]=observeProductionAdvertisement({advertisements:[ad],perception:perception(),actor:0n,counterpart:3n,region:"market",at:8n,experience:{negotiatedOutcomes:()=>[]},reportCycles:q=>{assert.deepEqual(q.cycles,[]);return []}});
 assert.equal(r.capability.observedAt,8n);assert.deepEqual(r.observations,[]);
 assert.equal(estimateObservedActivity({actor:0n,counterpart:3n,mechanism:"beans",at:8n,maxAge:12n,observations:r.observations}).probabilityBps,null);
});
