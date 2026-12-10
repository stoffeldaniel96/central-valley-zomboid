import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {SpatialEncounterSampler} from "./spatial-encounter.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {IntentionState} from "./intention-state.mjs";
import {ArrangementState} from "./arrangement-state.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installPhysicalProduction} from "./production-activation.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {installSupplyAdvanceAgency} from "./supply-advance-agency.mjs";
import {assessSupplyAdvance,assessSupplyReturn} from "./supply-advance-valuation.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const U=1000000n,range=a=>[{start:a,end:a+1n}],lot=(unit,quantity=1n)=>({unit,quantity});
const definition={version:1,id:"supply-needs",minimumGain:0.1,temporal:{version:2},motivation:{version:1,id:"need",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
const terms={kind:"acquisition",target:"food",mechanism:"economy.arranged-transfer.v1",region:"world",from:4n,until:6n,exchange:{version:1,advance:lot("raw"),return:lot("food")}};
const config={version:1,source:"staged-supply-test",accounts:["raw","food"].flatMap(unit=>[...([0n,1n].map(actor=>({id:unit+"."+actor,unit,owner:{kind:"individual",id:String(actor)},opening:unit==="raw"&&actor===0n?1n:0n,signers:[actor]}))),{id:unit+".boundary",unit,owner:{kind:"boundary",id:"source"},opening:unit==="raw"?-1n:0n,signers:[]}]),settlement:{version:1,units:["raw","food"].map(unit=>({unit,form:"physical",denomination:unit,issuer:"reference"})),terminals:[],credentials:[],acceptance:[0n,1n].map(actor=>({actor,valuation:definition,negotiationRequired:true})),custody:{version:1,sites:[],initial:[]},arrangedExchange:true},production:[{id:"food",actor:1n,region:"world",duration:1n,group:"workers",requires:[{region:"world",id:"power",value:true}],inputs:[{account:"raw.1",boundary:"raw.boundary",quantity:1n}],outputs:[{account:"food.1",boundary:"food.boundary",quantity:2n}]}]};
function fixture(checkpoint=null){
 const w=checkpoint?MacroWorld.fromCheckpoint(checkpoint.world):new MacroWorld({id:"staged-supply",count:2n,initialState:"susceptible"});
 if(!checkpoint){w.defineCondition({region:"world",id:"power",value:true});w.defineCondition({region:"world",id:"speech",value:true});w.defineGroup({id:"workers",members:range(1n)})}
 const ledger=new EconomicLedger(w,config),intentions=new IntentionState(w),arrangements=new ArrangementState(w,{intentions});
 const sampler=new SpatialEncounterSampler({world:w,region:"world",ratePerTick:U,maxPairs:1n,minimumOverlap:1n});
 if(checkpoint)sampler.restore(checkpoint.sampler);
 const context=createEncounterContext(w,{actors:[0n,1n].map(actor=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:"world",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U,condition:{region:"world",id:"speech"}}]}]});
 const perceive=(actor,eventId)=>context.observe({actor,eventId,expectedRevision:w.revision});
 const contact=()=>sampler.sample({expectedRevision:w.revision}).eventId;
 function appraisal(actor,returnBps=10000){
  const ctx={actor,subject:{template:"human",state:"susceptible",tags:w.templates().find(t=>t.id==="human").tags},at:w.time,horizon:5n,holdings:["raw","food"].map(unit=>lot(unit,ledger.account(unit+"."+actor).balance)),measurements:{food:{unit:"meal",value:0}},uses:[{id:"meal",delay:4n,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]}],plans:[{id:"eat",uses:["meal"]}],evidence:[],timeline:{checkpoints:[{delay:5n,weight:1,changes:{}}]}};
  return assessSupplyAdvance({definition,context:ctx,terms,role:actor===0n?"advancer":"producer",returnDelay:3n,returnBps,...(actor===1n?{recipe:{id:"food",actor,input:lot("raw"),output:lot("food",2n),delay:1n,duration:1n,probabilityBps:returnBps}}:{})});
 }
 function agree(){
  w.advanceLifecycle(1n);const eventId=contact(),proof=appraisal(0n);
  assert.ok(proof.eligible);
  intentions.change({actor:0n,id:"supply",action:"form",reason:"future-food",goal:{kind:"acquisition",target:"food",counterpart:1n,region:"world"},motivation:"food",expiresAt:7n});
  const review=intentions.change({actor:0n,id:"supply",action:"review",reason:"advance-valued",reviewAt:1n,disposition:"pursuing"});
  arrangements.change({id:"supply",actor:0n,other:1n,action:"propose",intentionId:"supply",intentionEvent:review.event,terms,perception:perceive(0n,eventId),evidence:[review.event]});
  const p=appraisal(1n);assert.ok(p.eligible);
  const e=arrangements.appraise({id:"supply",actor:1n,decision:"accept",reason:"production-valued",basis:p});
  arrangements.change({id:"supply",actor:1n,other:0n,action:"accept",appraisalEvent:e.id,perception:perceive(1n,eventId),evidence:[e.id]});
  return eventId;
 }
 function transfer(stage,eventId,{decline=false}={}){
  const appraisals=[0n,1n].map(actor=>arrangements.appraiseTransfer({id:"supply",actor,stage,assent:!decline||actor===0n,reason:stage==="advance"?"advance-valued":"honor-agreement",perception:perceive(actor,eventId),basis:stage==="advance"?appraisal(actor):{policy:"controlled-honor-agreement"}}).id);
  const from=stage==="advance"?"raw.0":"food.1",to=stage==="advance"?"raw.1":"food.0";
  const request={arrangement:"supply",stage,appraisals,from,to};
  return {request,perform:()=>ledger.performArrangedTransfer(request,{expectedRevision:w.revision})};
 }
 function produce(){
  w.advanceLifecycle(2n);const start=ledger.producePhysical({actor:1n,recipe:"food",phase:"start",start:null,assent:true},{expectedRevision:w.revision});
  assert.equal(ledger.account("raw.1").balance,0n);assert.equal(ledger.account("food.1").balance,0n);
  w.advanceLifecycle(3n);return ledger.producePhysical({actor:1n,recipe:"food",phase:"finish",start:start.eventId,assent:true},{expectedRevision:w.revision});
 }
 return {w,ledger,intentions,arrangements,context,agree,transfer,contact,produce,appraisal,checkpoint:()=>({world:w.checkpoint(),sampler:sampler.checkpoint()})};
}
test("both perspectives evaluate exact future physical exchange without imaginary inventory",()=>{
 const f=fixture();f.w.advanceLifecycle(1n);
 const a=f.appraisal(0n,5000),b=f.appraisal(1n,5000);
 assert.equal(a.gain,0.5);assert.equal(b.gain,0.5);assert.ok(a.eligible&&b.eligible);
 const p=compileSubjectiveValuation(definition).evaluate(a.snapshot).current.plans.find(p=>p.id===a.pursue.id);
 assert.ok(p.outcomes.every(o=>o.holdings.find(h=>h.unit==="raw").quantity===0n));
 assert.equal(p.outcomes.find(o=>o.actions.some(x=>x.id==="meal"&&x.status==="attempted")).probability,0.5);
 const producer=compileSubjectiveValuation(definition).evaluate(b.snapshot).current.plans.find(p=>p.id===b.pursue.id);
 assert.ok(producer.outcomes.some(o=>o.actions.some(x=>x.id==="supply-payment"&&x.status==="attempted")));
 assert.equal(f.appraisal(0n,0).eligible,false);assert.equal(f.ledger.account("food.0").balance,0n);
});
test("actual advance enables actual manufacture; return transfers only existing physical output and replay preserves balances",()=>{
 const f=fixture(),eventId=f.agree();assert.equal(f.ledger.account("raw.0").balance,1n);assert.equal(f.ledger.account("raw.1").balance,0n);
 const advance=f.transfer("advance",eventId),e=advance.perform();
 assert.equal(f.ledger.account("raw.0").balance,0n);assert.equal(f.ledger.account("raw.1").balance,1n);
 assert.throws(()=>advance.perform(),/Duplicate/);
 f.arrangements.change({id:"supply",actor:0n,action:"advance",occurrence:e.eventId,evidence:[e.eventId]});
 const restored=fixture(f.checkpoint());assert.deepEqual(restored.ledger.arrangedTransferState("supply"),{advance:e.eventId});
 for(const r of [f,restored]){
  const completion=r.produce();assert.equal(r.ledger.account("food.1").balance,2n);
  r.w.advanceLifecycle(4n);const t=r.transfer("return",r.contact()),done=t.perform();
  assert.equal(r.ledger.account("food.0").balance,1n);assert.equal(r.ledger.account("food.1").balance,1n);
  assert.equal(r.ledger.account("food.boundary").balance,-2n);
  r.arrangements.change({id:"supply",actor:0n,action:"complete",occurrence:done.eventId,evidence:[done.eventId]});
  assert.equal(r.arrangements.get("supply").status,"completed");assert.ok(r.w.events(done.eventId-1,1)[0].causes.includes(e.eventId));assert.ok(r.w.events(done.eventId-1,1)[0].causes.includes(completion.eventId));
  assert.throws(()=>t.perform(),/stage/);
  assert.deepEqual(fixture(r.checkpoint()).ledger.arrangedTransferState("supply"),{advance:e.eventId,return:done.eventId});
 }
 assert.deepEqual(f.checkpoint(),restored.checkpoint());
});
test("declined or unavailable staged tender creates no transfer; missed repayment preserves funded exposure",()=>{
 const f=fixture(),contact=f.agree(),declined=f.transfer("advance",contact,{decline:true});let rev=f.w.revision;
 assert.throws(()=>declined.perform(),/independent arranged transfer appraisal/);assert.equal(f.w.revision,rev);
 const advance=f.transfer("advance",contact).perform();f.arrangements.change({id:"supply",actor:0n,action:"advance",occurrence:advance.eventId,evidence:[advance.eventId]});
 f.w.advanceLifecycle(4n);const ret=f.transfer("return",f.contact());rev=f.w.revision;
 assert.throws(()=>ret.perform(),/physical tender unavailable/);assert.equal(f.w.revision,rev);
 f.w.advanceLifecycle(6n);f.arrangements.change({id:"supply",actor:0n,action:"miss"});
 assert.equal(f.arrangements.get("supply").status,"missed");assert.equal(f.arrangements.get("supply").advanceEvent,advance.eventId);
 assert.deepEqual(f.ledger.arrangedTransferState("supply"),{advance:advance.eventId});
 assert.equal(f.ledger.account("raw.1").balance,1n);assert.equal(f.ledger.account("food.0").balance,0n);
});

function scheduled({checkpoint=null,defaulted=false}={}){
 const f=fixture(checkpoint?.fixture??null),{w,ledger,intentions,arrangements,context}=f,scheduler=new ActivationScheduler({world:w}),commitments=installActivityCommitments(scheduler);
 const decide=(actor)=>{const basis=f.appraisal(actor);return {accept:basis.eligible,reason:"supply-valued",basis,evidence:[]}};
 const provider={configuration:()=>({version:1,defaulted}),account:({actor,unit})=>unit+"."+actor,propose({actor,at}){return at===1n?{terms,decision:decide(actor)}:null},appraise:({actor})=>decide(actor),returnDecision({actor,arrangement}){
  if(actor===0n)return {accept:true,reason:"receive-return",evidence:[arrangement.advanceEvent]};
  const context={actor,subject:{template:"human",state:"susceptible",tags:w.templates().find(t=>t.id==="human").tags},at:w.time,horizon:3n,holdings:[lot("food",ledger.account("food.1").balance)],measurements:{food:{unit:"meal",value:0}},uses:[{id:"meal",delay:1n,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]}],plans:[{id:"eat",uses:["meal"]}],evidence:[arrangement.advanceEvent],timeline:{checkpoints:[{delay:3n,weight:1,changes:{}}]}};
  const basis=assessSupplyReturn({definition,context,terms:arrangement.terms,commitmentWeight:defaulted?0.01:1});
  return {accept:basis.eligible,reason:basis.eligible?"promise-valued":"retention-preferred",basis,evidence:[arrangement.advanceEvent]};
 }};
 const agency=installSupplyAdvanceAgency(scheduler,{ledger,intentions,arrangements,encounterContext:context,commitments,customers:[0n],provider,seed:!checkpoint});
 installSpatialEncounters(scheduler,{sites:[{id:"world",region:"world",every:1n,ratePerTick:U,maxPairs:1n}],agency,seed:!checkpoint});
 installPhysicalProduction(scheduler,{ledger,cycles:[{recipe:"food",firstAt:2n,every:20n}],decision:{configuration:()=>({version:1}),decide:()=>true},commitments,seed:!checkpoint});
 if(checkpoint)scheduler.restoreCheckpoint(checkpoint.scheduler);
 return {...f,scheduler,checkpoint:()=>({fixture:f.checkpoint(),scheduler:scheduler.checkpoint()})};
}
test("scheduled appraisal, real funding, ordinary production activation and motivated return restore exactly",()=>{
 const a=scheduled();a.scheduler.advance(1n);
 const row=a.arrangements.active(0n)[0];assert.ok(row.advanceEvent);assert.equal(a.ledger.account("food.0").balance,0n);
 const b=scheduled({checkpoint:a.checkpoint()});a.scheduler.advance(6n);while(!b.scheduler.advance(6n,{budget:1}).complete){}
 assert.equal(a.arrangements.get(row.id).status,"completed");assert.equal(a.intentions.get(0n,row.intentionId).status,"fulfilled");
 assert.equal(a.ledger.account("food.0").balance,1n);assert.equal(a.ledger.account("food.1").balance,1n);
 assert.deepEqual(a.checkpoint(),b.checkpoint());
 const c=scheduled({defaulted:true});c.scheduler.advance(6n);
 const history=c.arrangements.recentProposals(0n,1n);assert.equal(history.length,1);assert.equal(history[0].status,"missed");
 assert.equal(c.ledger.account("food.0").balance,0n);assert.equal(c.ledger.account("food.1").balance,2n);
 assert.ok(c.w.events().some(e=>e.evidence?.arrangedTransferAppraisal?.stage==="return"&&e.evidence.arrangedTransferAppraisal.assent===false));
});
test("false prospective advance proof cannot authorize physical transfer",()=>{
 const f=fixture(),eventId=f.agree(),advance=f.transfer("advance",eventId);
 const forged=f.arrangements.appraiseTransfer({id:"supply",actor:0n,stage:"advance",assent:true,reason:"unsupported",perception:f.context.observe({actor:0n,eventId,expectedRevision:f.w.revision}),basis:{version:1}});
 const rev=f.w.revision;
 assert.throws(()=>f.ledger.performArrangedTransfer({...advance.request,appraisals:[forged.id,advance.request.appraisals[1]]},{expectedRevision:rev}),/proof attribution/);
 assert.equal(f.w.revision,rev);assert.equal(f.ledger.account("raw.0").balance,1n);
});
