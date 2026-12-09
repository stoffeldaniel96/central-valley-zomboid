import test from "node:test";
import assert from "node:assert/strict";
import {EconomicExperience} from "./economic-experience.mjs";
import {rankNegotiatedOffers} from "./exchange-search.mjs";
import {replayEncounterContext} from "./encounter-context.mjs";

// Focused projection harness. Real perception/contact replay, synthetic
// event storage and a minimal ledger; authoritative ledger integration
// is covered separately by exchange-search.test.mjs.
const U=1000000n,actors=[0n,1n,2n],lot=(unit,quantity)=>({unit,quantity});
function fixture(){
 const events=[],accounts=new Map(actors.flatMap(actor=>["note","water","beans"].map(unit=>[unit+"."+actor,{unit,owner:{kind:"individual",id:String(actor)}}])));
 const world={time:1n,total:3n,get eventCount(){return events.length},events:(after,limit)=>structuredClone(events.slice(after,after+limit)),locate:()=>({template:"human"}),mechanismEvents:(after,ids)=>({events:structuredClone(events.slice(after).filter(e=>ids.includes(e.activityId??e.interactionId))),next:events.length}),conditionBefore:()=>null};
 const ledger={boundTo:w=>w===world,verifyHistory(){},configuration:{settlement:{units:["note","water","beans"].map(unit=>({unit}))}},account:id=>accounts.get(id)};
 const settings={version:1,actors,topics:[{id:"water",region:"market",give:"note",receive:"water",quantity:1n,kind:"reciprocal"}],samples:16,maxAgeTicks:5n,priorSuccess:1,priorFailure:1};
 const append=e=>{e.id=events.length+1;events.push(e);return e.id};
 const contact=(buyer=0n,seller=1n)=>append({at:world.time,region:"market",kind:"interaction",interactionId:"reference.spatial-encounter.v1",observation:true,batches:1n,participants:[buyer,seller].map((actor,i)=>({id:i?"second":"first",template:"human",state:"susceptible",count:1n,ranges:[{start:actor,end:actor+1n}]})),evidence:{spatialEncounter:{version:1,pairing:"parallel-role-rank"}}});
 const input={site:{region:"market",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,sight:null,channels:[{id:"speech",strength:U,condition:null}]},actor:{attention:U,visibility:U,send:["speech"],receive:["speech"]},other:{attention:U,visibility:U,send:["speech"],receive:["speech"]},sight:null,channels:[null]};
 const proposal=(amount,buyer=0n,seller=1n,mixed=false)=>({buyer,seller,purpose:"water",legs:[{from:"note."+buyer,to:"note."+seller,side:"give",unit:"note",amount},...(mixed?[{from:"beans."+buyer,to:"beans."+seller,side:"give",unit:"beans",amount:1n}]:[]),{from:"water."+seller,to:"water."+buyer,side:"receive",unit:"water",amount:1n}]});
 const turn=(encounter,actor,action,previous,round,prop)=>{const {buyer,seller}=prop,other=actor===buyer?seller:buyer;return append({at:world.time,region:"market",kind:"activity",activityId:"economy.negotiation-turn.v1",template:"human",state:"susceptible",count:1n,ranges:[{start:actor,end:actor+1n}],causes:previous?[encounter,previous]:[encounter],evidence:{negotiation:{version:1,encounter,buyer,seller,actor,other,previous,round,action,proposal:structuredClone(prop),snapshot:action==="refuse"?null:{actor,at:world.time,uses:[]},perception:{eventId:encounter,actor,other,at:world.time,input,result:replayEncounterContext(input),causes:[]}}}})};
 const settle=(encounter,acceptEvent,prop,outcome)=>append({at:world.time,region:"market",kind:"interaction",interactionId:"economy.settlement.v1",causes:[encounter,acceptEvent],evidence:{negotiation:{encounter,acceptEvent},offer:{buyer:prop.buyer,seller:prop.seller,legs:prop.legs},outcome}});
 const query=(amount,counterpart=1n,mixed=false)=>({region:"market",counterpart,give:[lot("note",amount),...(mixed?[lot("beans",1n)]:[])],receive:[lot("water",1n)]});
 const experience=new EconomicExperience(world,ledger,settings);
 return {events,world,ledger,settings,experience,contact,proposal,turn,settle,query};
}
test("explicit refusal affects assent only; counteroffer is separate from both refusal and settlement",()=>{
 const f=fixture(),x=f.experience,p=f.proposal(1n),c=f.contact(),a=f.turn(c,0n,"propose",null,1,p),b=f.turn(c,1n,"counter",a,2,f.proposal(2n)),d=f.turn(c,0n,"refuse",b,3,f.proposal(2n));
 const low=x.estimateNegotiation(0n,f.query(1n)),high=x.estimateNegotiation(0n,f.query(2n));
 assert.equal(low.assent.countered,1);assert.equal(low.assent.refused,0);assert.equal(low.assent.probabilityBps,3333);assert.deepEqual(low.assent.causes,[a,b]);
 assert.equal(high.assent.probabilityBps,5000);assert.equal(high.quotes.observations[0].give[0].quantity,2n);assert.deepEqual(high.quotes.causes,[b]);
 assert.equal(high.settlement.probabilityBps,5000);assert.deepEqual(x.negotiatedOutcomes(0n),[]);
 assert.equal(x.estimateNegotiation(1n,{region:"market",counterpart:0n,give:[lot("water",1n)],receive:[lot("note",2n)]}).assent.refused,1);
 assert.equal(x.estimate(0n,"water",1n).directSamples,0);assert.ok(!high.assent.causes.includes(d));
});
test("assent and attempted settlement are independent observations; outcome classification and exact counterpart isolation",()=>{
 const f=fixture(),x=f.experience,p=f.proposal(2n);
 for(const outcome of ["infeasible","settled","refused","issued"]){
  const c=f.contact(),a=f.turn(c,0n,"propose",null,1,p),b=f.turn(c,1n,"accept",a,2,p);
  const before=x.estimateNegotiation(0n,f.query(2n));assert.equal(before.settlement.observations.length,x.negotiatedOutcomes(0n).length);
  f.settle(c,b,p,outcome);
 }
 const v=x.estimateNegotiation(0n,f.query(2n));
 assert.equal(v.assent.accepted,4);assert.equal(v.assent.probabilityBps,8333);
 assert.equal(v.settlement.settled,1);assert.equal(v.settlement.infeasible,1);assert.equal(v.settlement.refused,1);assert.equal(v.settlement.issued,1);assert.equal(v.settlement.probabilityBps,4000);
 assert.equal(x.estimateNegotiation(0n,f.query(2n,2n)).assent.probabilityBps,5000);assert.deepEqual(x.negotiatedOutcomes(2n),[]);
 const reverse=x.negotiatedOutcomes(1n);assert.deepEqual(reverse[0].give,[lot("water",1n)]);assert.deepEqual(reverse[0].receive,[lot("note",2n)]);
 assert.deepEqual(new EconomicExperience(f.world,f.ledger,f.settings).estimateNegotiation(0n,f.query(2n)),v);
 f.world.time=7n;assert.deepEqual(x.negotiatedOutcomes(0n),[]);assert.equal(x.estimateNegotiation(0n,f.query(2n)).assent.probabilityBps,5000);
});
test("mixed consideration is not substituted for a scalar quote and observations cannot be mutated",()=>{
 const f=fixture(),x=f.experience,p=f.proposal(2n,0n,1n,true),c=f.contact(),a=f.turn(c,0n,"propose",null,1,p),b=f.turn(c,1n,"accept",a,2,p);f.settle(c,b,p,"settled");
 assert.equal(x.estimateNegotiation(0n,f.query(2n)).settlement.settled,0);
 const v=x.estimateNegotiation(0n,f.query(2n,1n,true));assert.equal(v.settlement.settled,1);assert.equal(v.assent.accepted,1);
 v.settlement.observations[0].give[0].quantity=99n;assert.deepEqual(x.negotiatedOutcomes(0n)[0].give,[lot("beans",1n),lot("note",2n)]);
 assert.throws(()=>x.estimateNegotiation(0n,{...f.query(2n),give:[lot("note",1n),lot("note",2n)]}),/Duplicate/);
 assert.throws(()=>x.estimateNegotiation(0n,f.query(2n,0n)),/scope/);
});
test("outcome cannot attach to a different acceptance event, and a missing reply is not a rejection",()=>{
 const f=fixture(),x=f.experience,p=f.proposal(1n),c=f.contact(),a=f.turn(c,0n,"propose",null,1,p);
 assert.equal(x.estimateNegotiation(0n,f.query(1n)).assent.probabilityBps,5000);assert.equal(x.negotiatedOutcomes(0n).length,0);
 const b=f.turn(c,1n,"accept",a,2,p);f.settle(c,b+1,p,"settled");
 assert.throws(()=>x.negotiatedOutcomes(0n),/Negotiated outcome observation mismatch/);
});

test("real actor-local observations change eligible offer ranking without modifying intrinsic gain",()=>{
 const f=fixture(),x=f.experience,p=f.proposal(1n),c=f.contact(),a=f.turn(c,0n,"propose",null,1,p),b=f.turn(c,1n,"refuse",a,2,p);
 const candidates=[{proposal:{...p,id:"cheap"},appraisal:{eligible:true,score:1}},{proposal:{...f.proposal(2n),id:"alternative"},appraisal:{eligible:true,score:0.9}}];
 const rank=(experience,actor=0n,counterpart=1n)=>rankNegotiatedOffers({experience,actor,counterpart,region:"market",at:1n,candidates});
 const v=rank(x);assert.equal(v.ranked[0].proposal.id,"alternative");assert.equal(v.ranked[0].appraisal.score,0.9);assert.deepEqual(v.causes,[a,b]);
 assert.equal(v.ranked[1].forecast.assentBps,3333);assert.equal(v.ranked[0].forecast.assentBps,5000);
 const other=fixture();assert.equal(rank(other.experience).ranked[0].proposal.id,"cheap");
 assert.equal(candidates[0].proposal.id,"cheap");assert.throws(()=>rankNegotiatedOffers({experience:x,actor:0n,counterpart:1n,region:"market",at:2n,candidates}),/Stale/);
});

function learnedFixture(){
 const f=fixture(),x=f.experience,p=f.proposal(1n),c=f.contact(),a=f.turn(c,0n,"propose",null,1,p),b=f.turn(c,1n,"refuse",a,2,p);
 const candidates=[{proposal:{...p,id:"cheap"},appraisal:{eligible:true,score:1}},{proposal:{...f.proposal(2n),id:"alternative"},appraisal:{eligible:true,score:0.9}}];
 const rank=rankNegotiatedOffers({experience:x,actor:0n,counterpart:1n,region:"market",at:1n,candidates}),selected=rank.ranked[0];
 const c2=f.contact(),q=f.turn(c2,0n,"propose",null,1,selected.proposal),event=f.events[q-1],proof={version:2,policy:"expected-immediate-exchange-gain",window:x.negotiationLearningWindow(),candidateCount:candidates.length,gain:selected.appraisal.score,forecast:selected.forecast,alternatives:rank.alternatives,causes:rank.causes};
 event.evidence.negotiation.learning=structuredClone(proof);event.causes.push(...proof.causes);
 return {...f,proof,event,q,c2,selected,a,b};
}
test("learning replay uses the exact pre-event history even within the same tick",()=>{
 const f=learnedFixture(),x=f.experience;
 assert.deepEqual(x.verifyNegotiationLearning(),{verified:1,legacy:0,otherPolicy:0});
 const accept=f.turn(f.c2,1n,"accept",f.q,2,f.selected.proposal);f.settle(f.c2,accept,f.selected.proposal,"settled");
 assert.equal(x.estimateNegotiation(0n,f.query(2n)).assent.probabilityBps,6666);
 assert.deepEqual(x.verifyNegotiationLearning(),{verified:1,legacy:0,otherPolicy:0});
 const rebuilt=new EconomicExperience(f.world,f.ledger,f.settings);
 assert.deepEqual(rebuilt.verifyNegotiationLearning(),{verified:1,legacy:0,otherPolicy:0});
 assert.deepEqual(new EconomicExperience(f.world,f.ledger,{...f.settings,samples:4}).verifyNegotiationLearning(),{verified:0,legacy:0,otherPolicy:1});
});
test("historical learning replay rejects changed forecasts, ordering, selected terms and causal evidence",()=>{
 for(const mutate of [
  p=>p.alternatives[1].forecast.assentBps=5000,
  p=>p.alternatives.reverse(),
  p=>p.alternatives[0].give[0].quantity=3n,
  p=>p.causes=[],
  p=>p.forecast.expectedScore=9,
  p=>p.alternatives[1].id=p.alternatives[0].id
 ]){
  const f=learnedFixture();mutate(f.event.evidence.negotiation.learning);
  assert.throws(()=>new EconomicExperience(f.world,f.ledger,f.settings).verifyNegotiationLearning(),/Negotiation learning replay mismatch/);
 }
});
