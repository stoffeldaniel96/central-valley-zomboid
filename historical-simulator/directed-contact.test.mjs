import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {IntentionState} from "./intention-state.mjs";
import {installDirectedContactSearch,contactSearchDraw} from "./directed-contact.mjs";
import {encounterPeer} from "./spatial-encounter.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
const range=a=>[{start:a,end:a+1n}];
function fixture({absent=false,coverageBps=10000,checkpoint=null}={}){
 const w=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"directed-search",count:2n,initialState:"susceptible"});
 if(!checkpoint){w.partition("world",[{id:"venue",count:absent?1n:2n},{id:"elsewhere",count:absent?1n:0n}]);w.defineCondition({region:"venue",id:"speech",value:false})}
 const scheduler=new ActivationScheduler({world:w}),intentions=new IntentionState(w),commitments=installActivityCommitments(scheduler),dispatched=[];
 const search=installDirectedContactSearch(scheduler,{intentions,commitments,sites:[{region:"venue",duration:2n,coverageBps}],agency:{configuration:()=>({version:1}),dispatch:({eventId})=>dispatched.push(eventId)}});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 else{
  intentions.change({actor:0n,id:"find-peer",action:"form",reason:"known-peer",goal:{kind:"contact",target:"conversation",counterpart:1n,region:"venue"},motivation:"social",expiresAt:10n});
  intentions.change({actor:0n,id:"find-peer",action:"review",reason:"worth-pursuing",reviewAt:0n,disposition:"pursuing"});
 }
 return {w,scheduler,intentions,commitments,search,dispatched,checkpoint:()=>({world:w.checkpoint(),scheduler:scheduler.checkpoint()})};
}
test("directed search costs time and produces a real contact without asserting awareness or cooperation",()=>{
 const f=fixture(),r=f.search.start({actor:0n,intentionId:"find-peer"});
 assert.equal(r.status,"started");assert.equal(r.due,2n);assert.ok(f.commitments.owner(0n));assert.equal(f.commitments.owner(1n),null);
 assert.equal(f.search.start({actor:0n,intentionId:"find-peer"}).status,"blocked");
 f.scheduler.advance(1n);assert.equal(f.dispatched.length,0);
 f.scheduler.advance(2n);assert.equal(f.dispatched.length,1);assert.equal(f.commitments.owner(0n),null);
 const eventId=f.dispatched[0],a=encounterPeer(f.w,{eventId,actor:0n}),b=encounterPeer(f.w,{eventId,actor:1n});
 assert.equal(a.other,1n);assert.equal(b.other,0n);assert.equal(a.classification,"modeled-directed-contact-peer");
 const profile={attention:1000000n,visibility:1000000n,send:["speech"],receive:["speech"]};
 const context=createEncounterContext(f.w,{actors:[0n,1n].map(actor=>({actor,...profile})),sites:[{region:"venue",visibility:1000000n,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:1000000n,condition:{region:"venue",id:"speech"}}]}]});
 const p=context.observe({eventId,actor:0n,expectedRevision:f.w.revision});assert.equal(p.result.aware,true);assert.equal(p.result.outbound.received,false);
 assert.equal(f.intentions.get(0n,"find-peer").status,"pursuing");
});
test("absence and incomplete search coverage are censored to the same actor-local failure",()=>{
 const results=[];
 for(const options of [{absent:true},{coverageBps:0}]){
  const f=fixture(options);f.search.start({actor:0n,intentionId:"find-peer"});f.scheduler.advance(2n);
  assert.equal(f.dispatched.length,0);assert.equal(f.commitments.owner(0n),null);
  const e=f.w.events().find(e=>e.activityId==="agency.contact-search-result.v1");
  results.push(e.evidence.contactSearchResult);
  assert.equal(f.intentions.get(0n,"find-peer").lastAttempt.outcome,"failed");assert.equal(f.intentions.get(0n,"find-peer").status,"formed");
  assert.equal(e.evidence.contactSearchResult.reason,"no-contact-established");
 }
 assert.deepEqual(results[0],results[1]);
});
test("in-flight directed search restores with commitment, deterministic draw and exact history",()=>{
 const a=fixture(),b=fixture();for(const f of [a,b])f.search.start({actor:0n,intentionId:"find-peer"});
 // Compare identical external clock boundaries; an extra explicit clock
 // jump increments the MacroWorld revision independently of search.
 a.scheduler.advance(1n);a.scheduler.advance(2n);b.scheduler.advance(1n);
 const c=fixture({checkpoint:b.checkpoint()});assert.ok(c.commitments.owner(0n));while(!c.scheduler.advance(2n,{budget:1}).complete){}
 assert.deepEqual(c.checkpoint(),a.checkpoint());assert.equal(c.dispatched.length,1);
 const args={world:a.w.id,actor:0n,counterpart:1n,intention:"find-peer",at:0n};assert.equal(contactSearchDraw(args),contactSearchDraw(args));
});
test("abandoning the intention while a search is in flight prevents contact and releases resources",()=>{
 const f=fixture();f.search.start({actor:0n,intentionId:"find-peer"});f.scheduler.advance(1n);
 f.intentions.change({actor:0n,id:"find-peer",action:"abandon",reason:"changed-priority"});f.scheduler.advance(2n);
 assert.equal(f.dispatched.length,0);assert.equal(f.commitments.owner(0n),null);
 assert.equal(f.w.events().find(e=>e.activityId==="agency.contact-search-result.v1").evidence.contactSearchResult.outcome,"interrupted");
 assert.equal(f.intentions.get(0n,"find-peer").status,"abandoned");
});
