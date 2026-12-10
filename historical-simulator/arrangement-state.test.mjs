import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {SpatialEncounterSampler} from "./spatial-encounter.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {IntentionState} from "./intention-state.mjs";
import {ArrangementState} from "./arrangement-state.mjs";
const range=a=>[{start:a,end:a+1n}];
const profile={attention:1000000n,visibility:1000000n,send:["speech"],receive:["speech"]};
function fixture(){
 const w=new MacroWorld({id:"arrangement-test",count:2n,initialState:"susceptible"});
 w.defineCondition({region:"world",id:"speech",value:true});
 const i=new IntentionState(w),a=new ArrangementState(w,{intentions:i}),s=new SpatialEncounterSampler({world:w,region:"world",ratePerTick:1000000n,maxPairs:1n,minimumOverlap:1n});
 const c=createEncounterContext(w,{actors:[0n,1n].map(actor=>({actor,...profile})),sites:[{region:"world",visibility:1000000n,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:1000000n,condition:{region:"world",id:"speech"}}]}]});
 const formation=i.change({actor:0n,id:"meet",action:"form",reason:"social-need",goal:{kind:"contact",target:"conversation",counterpart:1n,region:"world"},motivation:"social",expiresAt:12n});
 const review=i.change({actor:0n,id:"meet",action:"review",reason:"worth-pursuing",reviewAt:0n,disposition:"pursuing"});
 w.advanceLifecycle(1n);const encounter=s.sample({expectedRevision:w.revision}).eventId;
 const perceive=actor=>c.observe({eventId:encounter,actor,expectedRevision:w.revision});
 const proposal=()=>({id:"meeting",actor:0n,other:1n,action:"propose",intentionId:"meet",intentionEvent:review.event,terms:{kind:"contact",target:"conversation",mechanism:"reference.conversation",region:"world",from:4n,until:6n},perception:perceive(0n),evidence:[review.event]});
 const respond=(decision="accept")=>{const e=a.appraise({id:"meeting",actor:1n,decision,reason:"own-priority"});return a.change({id:"meeting",actor:1n,other:0n,action:decision,appraisalEvent:e.id,perception:perceive(1n),evidence:[e.id]})};
 const occurrence=()=>w.commitInteraction({expectedRevision:w.revision,region:"world",interactionId:"reference.conversation",batches:1n,roles:[0n,1n].map(actor=>({id:"person."+actor,template:"human",state:"susceptible",count:1n,ranges:range(actor)})),observation:true,reason:"Actual joint conversation",causes:[a.get("meeting").agreementEvent],evidence:{arrangement:"meeting"}});
 return {w,i,a,formation,review,proposal,respond,occurrence,perceive};
}
test("proposal, independently appraised assent and actual performance are separate historical events",()=>{
 const {w,i,a,proposal,respond,occurrence,review}=fixture();
 const p=a.change(proposal());assert.equal(p.arrangement.status,"proposed");
 assert.equal(a.active(1n).length,1);assert.equal(i.get(0n,"meet").status,"pursuing");
 const agreed=respond();assert.equal(agreed.arrangement.status,"agreed");
 assert.equal(i.get(0n,"meet").status,"pursuing");assert.equal(w.events().filter(e=>e.interactionId==="reference.conversation").length,0);
 w.advanceLifecycle(4n);const actual=occurrence();
 const done=a.change({id:"meeting",actor:0n,action:"complete",occurrence:actual.id,evidence:[actual.id]});
 assert.equal(done.arrangement.status,"completed");assert.equal(a.active(0n).length,0);assert.equal(a.active(1n).length,0);
 i.change({actor:0n,id:"meet",action:"fulfill",reason:"conversation-achieved",actionEvent:actual.id,evidence:[actual.id]});
 const restored=MacroWorld.fromCheckpoint(w.checkpoint()),ri=new IntentionState(restored),ra=new ArrangementState(restored,{intentions:ri});
 assert.deepEqual(ra.get("meeting"),done.arrangement);assert.equal(ri.get(0n,"meet").status,"fulfilled");
 assert.equal(ri.lastEventBefore(0n,"meet",p.event),review.event);
});
test("unreceived message, stale perception and self-assent are rejected before world mutation",()=>{
 const {w,a,proposal,perceive}=fixture(),q=proposal();
 const bad=structuredClone(q);bad.perception.result.outbound.received=false;
 let revision=w.revision;assert.throws(()=>a.change(bad),/not received/);assert.equal(w.revision,revision);
 a.change(q);revision=w.revision;
 assert.throws(()=>a.appraise({id:"meeting",actor:0n,decision:"accept",reason:"self-assent"}),/scope/);
 assert.throws(()=>a.change({id:"meeting",actor:1n,other:0n,action:"accept",appraisalEvent:q.intentionEvent,perception:perceive(1n),evidence:[q.intentionEvent]}),/independent recipient appraisal/);
 assert.equal(w.revision,revision);
 const e=a.appraise({id:"meeting",actor:1n,decision:"decline",reason:"competing-need"});
 assert.throws(()=>a.change({id:"meeting",actor:1n,other:0n,action:"accept",appraisalEvent:e.id,perception:perceive(1n),evidence:[e.id]}),/independent recipient appraisal/);
 assert.throws(()=>a.change({...q,id:"other"}),/Stale arrangement perception/);
});
test("decline, delivered cancellation, unanswered expiration and missed arrangement do not create performance",()=>{
 for(const status of ["declined","cancelled","expired","missed"]){
  const {w,a,proposal,respond,perceive}=fixture();a.change(proposal());
  if(status==="declined")respond("decline");
  if(status==="cancelled"){respond();a.change({id:"meeting",actor:1n,other:0n,action:"cancel",reason:"changed-priority",perception:perceive(1n)})}
  if(status==="expired"){assert.throws(()=>a.change({id:"meeting",actor:0n,action:"expire"}),/Premature/);w.advanceLifecycle(4n);a.change({id:"meeting",actor:0n,action:"expire"})}
  if(status==="missed"){respond();assert.throws(()=>a.change({id:"meeting",actor:0n,action:"complete",occurrence:1,evidence:[1]}),/Invalid arrangement occurrence/);w.advanceLifecycle(6n);a.change({id:"meeting",actor:0n,action:"miss"})}
  assert.equal(a.get("meeting").status,status);assert.equal(a.active(0n).length,0);
  assert.equal(w.events().filter(e=>e.interactionId==="reference.conversation").length,0);
  const restore=new ArrangementState(w,{intentions:new IntentionState(w)});assert.deepEqual(restore.get("meeting"),a.get("meeting"));
 }
});
