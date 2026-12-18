import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {selectPurchase} from "./purchase-opportunities.mjs";
import {HouseholdIndex} from "./households.mjs";
import {planHouseholdPurchase} from "./household-provisioning.mjs";
import {deriveProvisionTarget} from "./provisioning-target.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {installEmployment} from "./employment.mjs";
import {DeferredPayments} from "./deferred-payment.mjs";
import {reconstructPayroll,payrollPhase} from "./payroll-reconstruction.mjs";
import {installRecurringExpenses} from "./recurring-expenses.mjs";
import {installProcurement} from "./procurement.mjs";
import {installActivityCommitments} from "./activity-commitments.mjs";
import {installActivityCompetition} from "./activity-competition.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
import {HouseholdConsumption,installHouseholdConsumption} from "./household-consumption.mjs";
import {installProvisioningJourneys} from "./household-journeys.mjs";
import {merchantCheckoutProvider} from "./merchant-encounter.mjs";
import {installSocietalDomains} from "./societal-domain.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {projectOccurrence} from "./history-model.mjs";
const unit=(unit,form,denomination,issuer)=>({unit,form,denomination,issuer});
const account=(id,owner,unit,opening)=>({id,owner:owner===null?{kind:"boundary",id:"opening"}:{kind:"individual",id:String(owner)},unit,opening,signers:owner===null?[]:[owner]});
function fixture(){
 const w=new MacroWorld({id:"tender-fixture",count:40000000n,initialState:"susceptible"});
 w.defineCondition({region:"world",id:"power",value:true});w.defineCondition({region:"world",id:"network",value:true});
 const units=[unit("note.5","physical","USD","issuer.us"),unit("deposit.cent","claim","USD","bank.ref"),unit("food.lot","physical","food","none"),unit("fuel.lot","physical","fuel","none")];
 const accounts=units.flatMap(u=>{const a=u.unit==="food.lot"?0n:u.unit==="deposit.cent"?2000n:4n,b=u.unit==="food.lot"?10n:0n;return [account(u.unit+".a",0n,u.unit,a),account(u.unit+".b",1n,u.unit,b),account(u.unit+".source",null,u.unit,-a-b)]});
 const config={version:1,source:"synthetic portable tender and claim fixture",accounts,settlement:{version:1,units,terminals:[{id:"terminal",region:"world",units:["deposit.cent"],requires:[{region:"world",id:"power",value:true},{region:"world",id:"network",value:true}]}],credentials:[{id:"card",account:"deposit.cent.a",holder:0n}],acceptance:[{actor:0n,minimum:5000},{actor:1n,minimum:6000}]}};
 return {w,config};
}
const offer=(unit,amount,value=9000)=>({buyer:0n,seller:1n,purpose:"reference purchase",legs:[{from:unit+".a",to:unit+".b",amount,...(unit==="deposit.cent"?{terminal:"terminal",credential:"card"}:{})},{from:"food.lot.b",to:"food.lot.a",amount:1n}],assessments:[{actor:1n,value,basis:"explicit individual outlook on offered tender"},{actor:0n,value:9000,basis:"explicit individual demand for food"}]});
test("physical tender, payment rail disruption, refusal and barter are independent and conserve accounts",()=>{
 const {w,config}=fixture(),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision});
 const electronic=cmd(offer("deposit.cent",250n));assert.equal(electronic.outcome,"settled");assert.equal(l.account("deposit.cent.a").balance,1750n);
 assert.equal(projectOccurrence(w.events(electronic.eventId-1,1)[0]).effects.filter(x=>x.kind==="account-posting").length,4);
 const cp=w.checkpoint(),child=MacroWorld.fromCheckpoint(cp),other=new EconomicLedger(child,config);
 const outage=w.setCondition({region:"world",id:"power",value:false,reason:"synthetic power interruption"});
 const rejected=cmd(offer("deposit.cent",250n));assert.equal(rejected.outcome,"infeasible");assert.equal(rejected.accepted,true);assert.equal(l.account("deposit.cent.a").balance,1750n);assert.ok(w.events(rejected.eventId-1,1)[0].causes.includes(outage.id));
 assert.equal(projectOccurrence(w.events(rejected.eventId-1,1)[0]).effects.length,0);
 const cash=cmd(offer("note.5",1n));assert.equal(cash.outcome,"settled");assert.equal(l.account("note.5.a").balance,3n);
 const refusal=cmd(offer("note.5",1n,1000));assert.equal(refusal.outcome,"refused");assert.equal(refusal.feasible,true);assert.equal(l.account("note.5.a").balance,3n);
 assert.equal(cmd(offer("fuel.lot",1n)).outcome,"settled");assert.equal(l.account("food.lot.a").balance,3n);
 assert.equal(l.stats().attempts,5);assert.equal(l.stats().refused,1);assert.equal(l.stats().infeasible,1);assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));
 assert.equal(other.settle(offer("deposit.cent",250n),{expectedRevision:child.revision}).outcome,"settled");assert.equal(other.account("deposit.cent.a").balance,1500n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 assert.throws(()=>l.commit({},{expectedRevision:w.revision,authorize:()=>true}),/requires a tender offer/);
 const before=w.eventCount;assert.throws(()=>cmd({...offer("deposit.cent",250n),legs:offer("deposit.cent",250n).legs.map((x,i)=>i===0?{...x,credential:"missing"}:x)}),/instrument binding/);assert.equal(w.eventCount,before);
 assert.equal(cmd(offer("note.5",100n)).outcome,"infeasible");assert.equal(l.account("note.5.a").balance,3n);
 assert.equal(w.summary("world").total,40000000n);
});
test("no global issuer switch: different actor thresholds and personal assessments",()=>{
 const {w,config}=fixture(),l=new EconomicLedger(w,config);
 const q=offer("note.5",1n,5500),r=l.settle(q,{expectedRevision:w.revision});assert.equal(r.outcome,"refused");assert.equal(r.decisions[0].actor,1n);assert.equal(r.decisions[0].accepted,false);assert.equal(r.decisions[1].accepted,true);
 assert.equal(l.settle(offer("note.5",1n,6500),{expectedRevision:w.revision}).outcome,"settled");
});

test("replay checks exact historical infrastructure instead of accepting stale evidence",()=>{
 const {w,config}=fixture(),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision});
 const before=cmd(offer("deposit.cent",100n)),outage=w.setCondition({region:"world",id:"power",value:false,reason:"power unavailable"}),during=cmd(offer("deposit.cent",100n));
 const recovery=w.setCondition({region:"world",id:"power",value:true,reason:"power restored"}),after=cmd(offer("deposit.cent",100n));
 assert.deepEqual(w.conditionBefore("world","power",before.eventId),{region:"world",id:"power",value:true,lastEvent:null});
 assert.deepEqual(w.conditionBefore("world","power",during.eventId),{region:"world",id:"power",value:false,lastEvent:outage.id});
 assert.deepEqual(w.conditionBefore("world","power",after.eventId),{region:"world",id:"power",value:true,lastEvent:recovery.id});
 const restored=MacroWorld.fromCheckpoint(w.checkpoint());assert.deepEqual(new EconomicLedger(restored,config).stats(),l.stats());
 const corrupted=w.checkpoint(),check=corrupted.events[during.eventId-1].evidence.checks.find(c=>c.id==="power");check.lastEvent=null;check.value=true;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupted),config).stats(),/infrastructure provenance/);
 w.setCondition({region:"world",id:"power",value:false,reason:"second interruption"});
 assert.equal(w.conditionBefore("world","power",after.eventId).value,true);
});
test("terminal location and both counterparties matter; no implicit note conversion",()=>{
 const {w,config}=fixture();config.settlement.terminals[0].region="remote-terminal";
 const l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision});
 const unavailable=cmd(offer("deposit.cent",100n));assert.equal(unavailable.outcome,"infeasible");assert.ok(unavailable.issues.some(x=>x.reason==="terminal-not-present"));
 const q=offer("note.5",1n);q.assessments[1].value=0;
 const refused=cmd(q);assert.equal(refused.outcome,"refused");assert.equal(refused.decisions[1].actor,0n);
 assert.equal(l.account("note.5.a").balance,4n);assert.equal(l.account("deposit.cent.a").balance,2000n);
 const invalid=offer("note.5",1n);invalid.legs[0].to="deposit.cent.b";const count=w.eventCount;
 assert.throws(()=>cmd(invalid),/exact tender leg/);assert.equal(w.eventCount,count);
});

test("whole-offer personal force projection can reject feasible currency and accept barter",()=>{
 const {w,config}=fixture();
 config.settlement.acceptance[1]={actor:1n,motivation:{version:1,id:"reference.tender.acceptance",forces:[
  {id:"exchange.utility",channel:"utility",metric:"expectedUse",unit:"ratio",lower:1,scale:1},
  {id:"exchange.risk",channel:"risk",metric:"settlementRisk",unit:"ratio",upper:0,scale:1}
 ],activation:[{force:"exchange.utility",above:0.1}],tradeoff:{channelWeights:{utility:1,risk:2},maxPressure:{"exchange.risk":0.5}}}};
 const l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision}),m=value=>({value,unit:"ratio"});
 const assess=(q,use,risk)=>{
  q.assessments[0]=null;
  q.bundleAssessments=[{actor:1n,basis:"trusted recipient projection including outgoing goods and expected reuse of tender",current:{expectedUse:m(0.2),settlementRisk:m(0)},after:{expectedUse:m(use),settlementRisk:m(risk)}}];
  return q;
 };
 const rejected=cmd(assess(offer("note.5",1n),0.3,0.9));
 assert.equal(rejected.outcome,"refused");assert.equal(rejected.feasible,true);
 assert.equal(rejected.decisions.find(d=>d.scope==="bundle").projection.eligible,false);assert.equal(l.account("note.5.a").balance,4n);
 const barter=cmd(assess(offer("fuel.lot",1n),0.8,0.1));assert.equal(barter.outcome,"settled");
 const basket=assess(offer("note.5",1n),0.9,0.1);
 basket.legs.splice(1,0,{from:"fuel.lot.a",to:"fuel.lot.b",amount:1n});basket.assessments.splice(1,0,null);
 const multi=cmd(basket);assert.equal(multi.outcome,"settled");assert.equal(multi.decisions.filter(d=>d.actor===1n).length,1);
 const invalid=assess(offer("note.5",1n),0.8,0.1);delete invalid.bundleAssessments[0].after.expectedUse;
 const events=w.eventCount;assert.throws(()=>cmd(invalid),/Unresolved personal acceptance force measurement/);assert.equal(w.eventCount,events);
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.stats(),l.stats());
 assert.equal(l.account("note.5.a").balance,3n);assert.equal(l.account("fuel.lot.a").balance,2n);assert.equal(l.account("food.lot.a").balance,2n);
});

function eraFixture(startDate="2003-01-01"){
 const {w,config}=fixture(),s=config.settlement;
 const method=(id,form,units,introduced,extra={})=>({id,form,units,introduced,deployment:"portable",senderAccess:"open",recipientAccess:"open",workflow:"immediate",...extra});
 s.era={version:1,source:"synthetic historical adoption fixture, not measured rates",calendar:{startDate,minutesPerTick:1440},methods:[
  method("cash","physical",["note.5"],"1900-01-01"),
  method("goods","physical",["food.lot","fuel.lot"],"1900-01-01"),
  method("card","claim",["deposit.cent"],"1950-01-01",{deployment:"local",senderAccess:"enrolled",recipientAccess:"enrolled"}),
  method("mobile","claim",["deposit.cent"],"2010-01-01",{deployment:"local",senderAccess:"enrolled",recipientAccess:"enrolled"}),
  method("paper-check","claim",["deposit.cent"],"1900-01-01",{workflow:"deferred"})
 ],deployments:[{method:"card",region:"world",from:"2003-01-02"}],enrollments:[
  {method:"card",actor:0n,role:"sender",from:"2003-01-01"},
  {method:"card",actor:1n,role:"recipient",from:"2003-01-03",until:"2003-01-05"}
 ]};
 s.terminals[0].methods=["card"];s.credentials[0].methods=["card"];
 return {w,config};
}
function eraOffer(unit,amount,value=9000,method=unit==="deposit.cent"?"card":unit==="note.5"?"cash":"goods"){
 const q=offer(unit,amount,value);q.legs[0].method=method;q.legs[1].method="goods";return q;
}
test("era calendar separates technical existence, local deployment, enrollment and acceptance",()=>{
 const {w,config}=eraFixture(),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision});
 const card=eraOffer("deposit.cent",100n),cash=eraOffer("note.5",1n);
 const a=cmd(card);assert.equal(a.outcome,"infeasible");assert.ok(a.issues.some(x=>x.reason==="method-not-deployed"));assert.ok(a.issues.some(x=>x.reason==="recipient-not-enrolled"));
 assert.equal(cmd(cash).outcome,"settled");
 w.advanceLifecycle(1n);const b=cmd(card);assert.equal(b.outcome,"infeasible");assert.equal(b.methodEvidence[0].deployed,true);assert.equal(b.methodEvidence[0].recipientEnrolled,false);
 w.advanceLifecycle(2n);const c=cmd(card);assert.equal(c.outcome,"settled");assert.equal(c.methodEvidence[0].date,"2003-01-03");
 assert.equal(cmd(eraOffer("deposit.cent",100n,1000)).outcome,"refused");
 w.advanceLifecycle(4n);const d=cmd(card);assert.equal(d.outcome,"infeasible");assert.equal(d.methodEvidence[0].recipientEnrolled,false);
 assert.equal(l.account("deposit.cent.a").balance,1900n);assert.equal(l.account("note.5.a").balance,3n);
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.stats(),l.stats());assert.deepEqual(restored.account("deposit.cent.a"),l.account("deposit.cent.a"));
 const corrupted=w.checkpoint();corrupted.events[c.eventId-1].evidence.methodEvidence[0].date="2003-01-01";
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupted),config).stats(),/Settlement replay mismatch/);
 assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));
});
test("period-inappropriate or deferred methods cannot generate completed or invented historical encounters",()=>{
 const {w,config}=eraFixture("1933-01-01"),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision});
 const initial=w.eventCount;
 assert.throws(()=>cmd(eraOffer("deposit.cent",100n)),/not yet introduced/);
 assert.throws(()=>cmd(eraOffer("deposit.cent",100n,9000,"mobile")),/not yet introduced/);
 assert.throws(()=>cmd(eraOffer("deposit.cent",100n,9000,"paper-check")),/requires a clearing contract/);
 assert.equal(w.eventCount,initial);assert.equal(cmd(eraOffer("note.5",1n)).outcome,"settled");
 assert.equal(cmd(eraOffer("fuel.lot",1n)).outcome,"settled");
 assert.equal(l.account("deposit.cent.a").balance,2000n);
});
test("an available later method still requires a compatible physical instrument and explicit access",()=>{
 const {w,config}=eraFixture("2020-01-01"),s=config.settlement;
 s.era.deployments.push({method:"mobile",region:"world",from:"2010-01-01"});
 s.era.enrollments.push({method:"mobile",actor:0n,role:"sender",from:"2010-01-01"},{method:"mobile",actor:1n,role:"recipient",from:"2010-01-01"});
 const q=eraOffer("deposit.cent",100n,9000,"mobile"),l=new EconomicLedger(w,config);
 assert.throws(()=>l.settle(q,{expectedRevision:w.revision}),/Instrument does not support/);
 s.terminals[0].methods.push("mobile");s.credentials[0].methods.push("mobile");
 const compatible=new EconomicLedger(w,config);assert.equal(compatible.settle(q,{expectedRevision:w.revision}).outcome,"settled");
 assert.equal(compatible.account("deposit.cent.a").balance,1900n);
});

function custodyFixture(){
 const {w,config}=fixture();
 config.settlement.custody={version:1,sites:[{id:"locker",region:"world",access:"restricted",actors:[0n]},{id:"ground",region:"world",access:"open",actors:[]}],initial:[]};
 return {w,config};
}
test("title, possession, site access and payment credentials are independent, with conserved partial lots",()=>{
 const {w,config}=custodyFixture(),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision}),move=q=>l.moveCustody(q,{expectedRevision:w.revision});
 const cash={kind:"account",id:"note.5.a"},card={kind:"credential",id:"card"};
 const store=move({action:"store",asset:cash,actor:0n,amount:3n,site:"locker"});
 assert.equal(l.account(cash.id).balance,4n);assert.equal(store.asset.titleOwner,0n);assert.equal(store.asset.lots.length,2);
 assert.throws(()=>move({action:"retrieve",asset:cash,actor:1n,amount:1n,site:"locker"}),/lacks storage access/);
 const noCash=cmd(offer("note.5",2n));assert.equal(noCash.outcome,"infeasible");assert.ok(noCash.issues.some(x=>x.reason==="physical-tender-not-held"));assert.ok(w.events(noCash.eventId-1,1)[0].causes.includes(store.eventId));
 assert.equal(l.account(cash.id).balance,4n);
 const one=cmd(offer("note.5",1n));assert.equal(one.outcome,"settled");assert.equal(l.account(cash.id).balance,3n);assert.equal(l.custodyState(cash).lots[0].amount,3n);
 const received=l.custodyState({kind:"account",id:"note.5.b"});assert.equal(received.titleOwner,1n);assert.equal(received.lots[0].holder.id,1n);
 move({action:"retrieve",asset:cash,actor:0n,amount:1n,site:"locker"});
 move({action:"store",asset:card,actor:0n,amount:1n,site:"ground"});
 const found=move({action:"retrieve",asset:card,actor:1n,amount:1n,site:"ground"});
 assert.equal(found.asset.titleOwner,0n);assert.equal(found.asset.lots[0].holder.id,1n);
 const blocked=cmd(offer("deposit.cent",250n));assert.equal(blocked.outcome,"infeasible");assert.ok(blocked.issues.some(x=>x.reason==="credential-not-held"));assert.equal(l.account("deposit.cent.a").balance,2000n);
 const hand=move({action:"handoff",asset:card,actor:1n,recipient:0n,amount:1n});
 assert.equal(hand.asset.titleOwner,0n);assert.equal(cmd(offer("deposit.cent",250n)).outcome,"settled");
 assert.equal(l.account("deposit.cent.a").balance,1750n);
 assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));assert.ok(l.stats().touchedCustodyAssets<10);
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);
 assert.deepEqual(restored.custodyState(cash),l.custodyState(cash));assert.deepEqual(restored.custodyState(card),l.custodyState(card));assert.deepEqual(restored.stats(),l.stats());
 const occurrence=projectOccurrence(w.events(hand.eventId-1,1)[0]);assert.ok(occurrence.effects.some(e=>e.kind==="custody"&&e.titleOwner===0n));
});
test("explicit baseline custody and unauthorized physical holding do not convey economic title",()=>{
 const {w,config}=custodyFixture(),cash={kind:"account",id:"note.5.a"};
 config.settlement.custody.initial=[{asset:cash,lots:[{holder:{kind:"person",id:1n},amount:2n},{holder:{kind:"person",id:0n},amount:2n}]}];
 const l=new EconomicLedger(w,config),before=w.eventCount;
 assert.equal(l.custodyState(cash).titleOwner,0n);
 assert.throws(()=>l.moveCustody({action:"store",asset:cash,actor:0n,amount:3n,site:"ground"},{expectedRevision:w.revision}),/Insufficient physical custody/);assert.equal(w.eventCount,before);
 const cmd=q=>l.settle(q,{expectedRevision:w.revision});
 assert.equal(cmd(offer("note.5",3n)).outcome,"infeasible");
 assert.equal(cmd(offer("note.5",2n)).outcome,"settled");assert.equal(l.account(cash.id).balance,2n);assert.equal(l.custodyState(cash).lots[0].holder.id,1n);
 const cp=w.checkpoint(),child=new EconomicLedger(MacroWorld.fromCheckpoint(cp),config);
 l.moveCustody({action:"handoff",asset:cash,actor:1n,recipient:0n,amount:2n},{expectedRevision:w.revision});
 assert.equal(child.custodyState(cash).lots[0].holder.id,1n);assert.equal(l.custodyState(cash).lots[0].holder.id,0n);
 const corrupted=w.checkpoint();corrupted.events.at(-1).evidence.plan.titleOwner=1n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupted),config).stats(),/Custody replay mismatch/);
});

function deferredFixture(){
 const {w,config}=eraFixture("1933-01-01"),s=config.settlement;
 s.custody={version:1,sites:[{id:"desk",region:"world",access:"open",actors:[]}],initial:[]};
 s.terminals.push({id:"clearing-desk",region:"world",units:["deposit.cent"],requires:[{region:"world",id:"network",value:true}],methods:["paper-check"]});
 for(const id of ["check-1","check-2","check-3"])s.credentials.push({id,account:"deposit.cent.a",holder:0n,methods:["paper-check"]});
 s.deferred={version:1,rules:[{method:"paper-check",minimumDelay:1n,presentationWindow:5n}]};
 return {w,config};
}
function paperOffer(amount,document="check-1",value=9000){
 const q=eraOffer("deposit.cent",amount,value,"paper-check");delete q.legs[0].terminal;q.legs[0].credential=document;return q;
}
test("physical deferred document issues goods without minting money, later clears under original mandate",()=>{
 const {w,config}=deferredFixture(),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision}),present=(id,actor=1n)=>l.presentPayment({id,actor,terminal:"clearing-desk"},{expectedRevision:w.revision});
 w.setCondition({region:"world",id:"network",value:false,reason:"clearing service interrupted"});
 const issued=cmd(paperOffer(500n));assert.equal(issued.outcome,"issued");assert.equal(l.account("deposit.cent.a").balance,2000n);assert.equal(l.account("deposit.cent.b").balance,0n);assert.equal(l.account("food.lot.a").balance,1n);
 assert.equal(issued.obligation.status,"outstanding");assert.equal(l.custodyState({kind:"credential",id:"check-1"}).lots[0].holder.id,1n);
 assert.deepEqual(l.stats().obligations.units,[{unit:"deposit.cent",payable:500n,receivable:500n}]);
 assert.throws(()=>present(issued.eventId),/before clearing delay/);
 assert.equal(cmd(paperOffer(500n)).outcome,"infeasible");assert.equal(l.account("food.lot.a").balance,1n);
 w.advanceLifecycle(1n);assert.throws(()=>present(issued.eventId,0n),/presentation authority/);
 const failed=present(issued.eventId);assert.equal(failed.outcome,"unpaid");assert.ok(failed.issues.includes("clearing-infrastructure-unavailable"));assert.equal(l.obligation(issued.eventId).status,"outstanding");
 const recovery=w.setCondition({region:"world",id:"network",value:true,reason:"clearing service restored"});
 const cp=w.checkpoint(),branch=new EconomicLedger(MacroWorld.fromCheckpoint(cp),config);
 const paid=present(issued.eventId);assert.equal(paid.outcome,"cleared");assert.equal(l.account("deposit.cent.a").balance,1500n);assert.equal(l.account("deposit.cent.b").balance,500n);assert.equal(l.account("food.lot.a").balance,1n);
 const e=w.events(paid.eventId-1,1)[0];assert.equal(e.kind,"activity");assert.equal(e.ranges[0].start,1n);assert.ok(e.causes.includes(issued.eventId));assert.ok(e.causes.includes(recovery.id));assert.ok(e.causes.includes(failed.eventId));
 assert.throws(()=>present(issued.eventId),/presentation authority/);assert.equal(branch.obligation(issued.eventId).status,"outstanding");
 assert.equal(l.stats().obligations.outstanding,0);assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.stats(),l.stats());assert.deepEqual(restored.obligation(issued.eventId),l.obligation(issued.eventId));
 const corrupted=w.checkpoint();corrupted.events[paid.eventId-1].evidence.postings[0].after=999n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupted),config).stats(),/Clearing posting mismatch/);
});
test("insufficient funds, lost paper and expired presentation leave the payable outstanding",()=>{
 const {w,config}=deferredFixture(),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision}),present=id=>l.presentPayment({id,actor:1n,terminal:"clearing-desk"},{expectedRevision:w.revision});
 const refused=cmd(paperOffer(100n,"check-3",0));assert.equal(refused.outcome,"refused");assert.equal(l.custodyState({kind:"credential",id:"check-3"}).lots[0].holder.id,0n);
 const a=cmd(paperOffer(3000n,"check-1")),b=cmd(paperOffer(100n,"check-2"));assert.equal(a.outcome,"issued");assert.equal(b.outcome,"issued");
 w.advanceLifecycle(1n);assert.ok(present(a.eventId).issues.includes("insufficient-funds"));
 l.moveCustody({action:"store",asset:{kind:"credential",id:"check-2"},actor:1n,amount:1n,site:"desk"},{expectedRevision:w.revision});
 assert.ok(present(b.eventId).issues.includes("document-not-held"));
 w.advanceLifecycle(6n);l.moveCustody({action:"retrieve",asset:{kind:"credential",id:"check-2"},actor:1n,amount:1n,site:"desk"},{expectedRevision:w.revision});
 assert.ok(present(b.eventId).issues.includes("presentation-expired"));
 assert.equal(l.account("deposit.cent.a").balance,2000n);assert.equal(l.account("food.lot.a").balance,2n);
 assert.deepEqual(l.stats().obligations.units,[{unit:"deposit.cent",payable:3100n,receivable:3100n}]);assert.equal(l.stats().obligations.outstanding,2);
});

function repayment(id,reduction,unit="note.5",amount=1n,value=9000){
 return {id,reduction,debtorAssent:true,offer:{buyer:0n,seller:1n,purpose:"agreed alternative repayment",legs:[{from:unit+".a",to:unit+".b",amount,method:unit==="note.5"?"cash":"goods"}],assessments:[{actor:1n,value,basis:"creditor assesses the offered tender and exact debt reduction"}]}};
}
test("partial alternate repayment preserves debt and supersedes original face-value mandate",()=>{
 const {w,config}=deferredFixture(),l=new EconomicLedger(w,config),cmd=q=>l.settle(q,{expectedRevision:w.revision}),pay=q=>l.repay(q,{expectedRevision:w.revision});
 const issue=cmd(paperOffer(1000n)),id=issue.eventId;
 assert.equal(l.obligation(id).remaining,1000n);
 const refused=pay(repayment(id,500n,"note.5",1n,0));assert.equal(refused.outcome,"refused");assert.equal(l.obligation(id).remaining,1000n);assert.equal(l.account("note.5.a").balance,4n);
 const unavailable=pay(repayment(id,500n,"note.5",10n));assert.equal(unavailable.outcome,"infeasible");assert.equal(l.obligation(id).remaining,1000n);
 assert.throws(()=>pay(repayment(id,1001n)),/Invalid obligation reduction/);
 assert.throws(()=>pay({...repayment(id,500n),debtorAssent:false}),/explicit debtor assent/);
 const partial=pay(repayment(id,500n));assert.equal(partial.change.after,500n);assert.equal(l.account("note.5.a").balance,3n);assert.equal(l.account("deposit.cent.a").balance,2000n);assert.equal(l.obligation(id).mandateSuperseded,true);
 assert.deepEqual(l.stats().obligations.units,[{unit:"deposit.cent",payable:500n,receivable:500n}]);
 w.advanceLifecycle(1n);assert.throws(()=>l.presentPayment({id,actor:1n,terminal:"clearing-desk"},{expectedRevision:w.revision}),/mandate superseded/);
 const child=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);
 const final=pay(repayment(id,500n,"fuel.lot",1n));assert.equal(final.obligation.remaining,0n);assert.equal(final.obligation.status,"cleared");assert.equal(l.account("fuel.lot.a").balance,3n);assert.equal(l.account("food.lot.a").balance,1n);
 assert.equal(child.obligation(id).remaining,500n);assert.equal(l.stats().obligations.outstanding,0);
 assert.throws(()=>pay(repayment(id,1n)),/Invalid obligation reduction/);
 assert.ok(w.events(final.eventId-1,1)[0].causes.includes(partial.eventId));
 assert.ok(projectOccurrence(w.events(final.eventId-1,1)[0]).effects.some(e=>e.kind==="payment-obligation"&&e.action==="repayment"));
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 const corrupt=w.checkpoint();corrupt.events[final.eventId-1].evidence.change.after=1n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupt),config).stats(),/Repayment replay mismatch/);
});
test("expired or lost paper debt remains repayable independently of the original document",()=>{
 const {w,config}=deferredFixture(),l=new EconomicLedger(w,config);
 const issue=l.settle(paperOffer(500n),{expectedRevision:w.revision}),id=issue.eventId;
 l.moveCustody({action:"store",asset:{kind:"credential",id:"check-1"},actor:1n,amount:1n,site:"desk"},{expectedRevision:w.revision});
 w.advanceLifecycle(6n);
 const paid=l.repay(repayment(id,500n),{expectedRevision:w.revision});assert.equal(paid.obligation.status,"cleared");
 assert.equal(l.account("deposit.cent.a").balance,2000n);assert.equal(l.account("note.5.b").balance,1n);
 assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
});

function serviceFixture(){
 const {w,config}=deferredFixture();
 config.settlement.deferred={version:1,rules:[],services:[{id:"repair",kind:"interaction",mechanism:"reference.repair",role:"worker",unit:"deposit.cent",rate:500n,maxTicks:5n},{id:"shift",kind:"activity",mechanism:"reference.completed-shift",unit:"deposit.cent",rate:250n,maxTicks:5n}]};
 return {w,config};
}
test("service agreement earns compensation only for actual exact qualifying participation",()=>{
 const {w,config}=serviceFixture(),l=new EconomicLedger(w,config);
 const agree=(policy="repair")=>l.agreeService({policy,debtor:0n,worker:1n,duration:3n,debtorAssent:true,workerAssent:true},{expectedRevision:w.revision});
 const earn=(contract,serviceEvent,worker=1n)=>l.recognizeService({contract,serviceEvent,worker},{expectedRevision:w.revision});
 const act=(id,worker,assessment=false)=>w[assessment?"recordAssessment":"recordParticipation"]({expectedRevision:w.revision,region:"world",activityId:id,template:"human",state:"susceptible",ranges:[{start:worker,end:worker+1n}],reason:"reference event"});
 const repair=(worker,client)=>w.commitInteraction({expectedRevision:w.revision,region:"world",interactionId:"reference.repair",batches:1n,observation:true,roles:[{id:"worker",template:"human",state:"susceptible",count:1n,ranges:[{start:worker,end:worker+1n}]},{id:"client",template:"human",state:"susceptible",count:1n,ranges:[{start:client,end:client+1n}]}],reason:"actual reference service"});
 const early=repair(1n,0n),agreement=agree(),id=agreement.eventId;
 assert.equal(l.stats().obligations.outstanding,0);assert.throws(()=>earn(id,early.id),/chronology/);
 const wrongRole=repair(0n,1n);assert.throws(()=>earn(id,wrongRole.id),/did not perform/);
 const real=repair(1n,0n),overlap=agree(),earned=earn(id,real.id);
 assert.equal(earned.obligation.amount,500n);assert.equal(earned.obligation.document,null);assert.equal(earned.obligation.creditor,1n);assert.equal(l.account("deposit.cent.a").balance,2000n);
 assert.throws(()=>earn(id,real.id),/already compensated/);assert.throws(()=>earn(overlap.eventId,real.id),/chronology/);
 const another=repair(1n,0n);earn(overlap.eventId,another.id);assert.throws(()=>earn(id,another.id),/already compensated/);
 const shift=agree("shift"),assessment=act("reference.completed-shift",1n,true),other=act("reference.completed-shift",2n);
 assert.throws(()=>earn(shift.eventId,assessment.id),/does not qualify/);assert.throws(()=>earn(shift.eventId,other.id),/did not perform/);
 const actual=act("reference.completed-shift",1n);
 w.advanceLifecycle(3n);const expired=act("reference.completed-shift",1n);
 assert.throws(()=>earn(shift.eventId,expired.id),/does not qualify/);
 const late=earn(shift.eventId,actual.id);assert.equal(late.obligation.amount,250n);
 assert.ok(w.events(late.eventId-1,1)[0].causes.includes(actual.id));
 assert.deepEqual(l.stats().obligations.units,[{unit:"deposit.cent",payable:1250n,receivable:1250n}]);
 const paid=l.repay(repayment(earned.eventId,500n),{expectedRevision:w.revision});assert.equal(paid.obligation.status,"cleared");assert.equal(l.account("note.5.a").balance,3n);
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.stats(),l.stats());assert.deepEqual(restored.serviceContract(id),l.serviceContract(id));
 const bad=w.checkpoint();bad.events[late.eventId-1].evidence.obligation.amount=999n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),config).stats(),/Earned obligation replay mismatch/);
});
test("compressed service range credits only the contracted worker; no eager wage expansion",()=>{
 const {w,config}=serviceFixture(),l=new EconomicLedger(w,config),c=l.agreeService({policy:"shift",debtor:0n,worker:1n,duration:2n,debtorAssent:true,workerAssent:true},{expectedRevision:w.revision});
 const e=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.completed-shift",template:"human",state:"susceptible",ranges:[{start:1n,end:30000000n}],reason:"compressed actual service cohort"});
 const o=l.recognizeService({contract:c.eventId,worker:1n,serviceEvent:e.id},{expectedRevision:w.revision});
 assert.equal(o.obligation.amount,250n);assert.equal(l.stats().services.creditedOccurrences,1);assert.equal(l.stats().obligations.issued,1);assert.equal(w.summary("world").total,40000000n);
 assert.throws(()=>l.recognizeService({contract:c.eventId,worker:2n,serviceEvent:e.id},{expectedRevision:w.revision}),/chronology or worker/);
});

test("organizational wage debt derives from actual production, and another authorized person can pay it",()=>{
 const {w,config}=serviceFixture(),s=config.settlement;
 const org="reference.workshop";
 w.defineGroup({id:"reference.staff",kind:"staff",members:[{start:0n,end:4n}]});
 w.defineGroup({id:"reference.payroll",kind:"payroll-authority",members:[{start:0n,end:1n},{start:2n,end:3n}]});
 w.defineCondition({region:"world",id:"workshop-open",value:true});
 w.defineResource({region:"world",id:"product",unit:"lot",amount:0n});
 config.accounts.push({id:"workshop-funds",owner:{kind:"organization",id:org},unit:"deposit.cent",opening:1000n,signers:[0n,2n]});
 config.accounts.find(a=>a.id==="deposit.cent.source").opening-=1000n;
 s.era.methods.push({id:"payroll-transfer",form:"claim",units:["deposit.cent"],introduced:"1900-01-01",deployment:"portable",senderAccess:"open",recipientAccess:"open",workflow:"immediate"});
 s.terminals.push({id:"payroll-desk",region:"world",units:["deposit.cent"],methods:["payroll-transfer"],requires:[{region:"world",id:"network",value:true}]});
 s.credentials.push({id:"workshop-credential",account:"workshop-funds",holder:2n,methods:["payroll-transfer"]});
 s.authority=[{id:"workshop-payroll",organization:org,region:"world",group:"reference.payroll",staffGroup:"reference.staff",permissions:["service-agreement","repayment"],requires:[{region:"world",id:"workshop-open",value:true}]}];
 s.deferred.services.push({id:"produce",kind:"resource-flow",mechanism:"reference.production",unit:"deposit.cent",rate:500n,maxTicks:5n});
 const l=new EconomicLedger(w,config);
 const agree=actor=>l.agreeService({policy:"produce",debtor:actor,worker:1n,duration:3n,debtorAssent:true,workerAssent:true,organization:org,grant:"workshop-payroll"},{expectedRevision:w.revision});
 assert.throws(()=>agree(3n),/lacks economic authority membership/);
 const c=agree(0n);assert.deepEqual(c.contract.debtor,{kind:"organization",id:org});assert.equal(c.contract.representative,0n);
 const flow=worker=>w.commitResourceFlow({expectedRevision:w.revision,flowId:"reference.production",kind:"production",boundary:"reference input",outputs:[{region:"world",id:"product",unit:"lot",amount:1n}],workers:{region:"world",template:"human",state:"susceptible",count:1n,ranges:[{start:worker,end:worker+1n}],group:"reference.staff"},reason:"Actual committed production"});
 const wrong=flow(3n);assert.throws(()=>l.recognizeService({contract:c.eventId,worker:1n,serviceEvent:wrong.id},{expectedRevision:w.revision}),/did not perform/);
 const actual=flow(1n),earned=l.recognizeService({contract:c.eventId,worker:1n,serviceEvent:actual.id},{expectedRevision:w.revision});
 assert.deepEqual(earned.obligation.debtor,{kind:"organization",id:org});assert.equal(earned.obligation.amount,500n);
 const pay=()=>l.repay({id:earned.eventId,reduction:500n,grant:"workshop-payroll",debtorAssent:true,offer:{buyer:2n,seller:1n,purpose:"pay actual earned compensation",legs:[{from:"workshop-funds",to:"deposit.cent.b",amount:500n,method:"payroll-transfer",terminal:"payroll-desk",credential:"workshop-credential"}],assessments:[{actor:1n,value:9000,basis:"worker accepts compensation"}]}},{expectedRevision:w.revision});
 w.setCondition({region:"world",id:"workshop-open",value:false,reason:"closed"});
 assert.throws(pay,/Economic authority unavailable/);
 w.setCondition({region:"world",id:"workshop-open",value:true,reason:"reopened"});
 const result=pay();assert.equal(result.obligation.status,"cleared");assert.equal(l.account("workshop-funds").balance,500n);assert.equal(l.account("deposit.cent.b").balance,500n);assert.equal(l.account("deposit.cent.a").balance,2000n);
 w.commitGroupChange({expectedRevision:w.revision,region:"world",template:"human",states:["susceptible"],ranges:[{start:2n,end:3n}],kind:"payroll-authority",fromGroup:"reference.payroll",toGroup:null,reason:"Representative resigns"});
 assert.equal(w.groupMembershipBefore("reference.payroll",2n,result.eventId).member,true);
 assert.equal(w.groupMembershipBefore("reference.payroll",2n).member,false);
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);
 assert.deepEqual(restored.stats(),l.stats());assert.deepEqual(restored.obligation(earned.eventId),l.obligation(earned.eventId));
 assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));assert.equal(w.resource("world","product").amount,2n);
});

function clauseServiceFixture(){
 const {w,config}=serviceFixture();
 const clauses=[
  {type:"service.occurrence.v1",parameters:{kind:"resource-flow",mechanism:"reference.production"}},
  {type:"service.compensation.v1",parameters:{unit:"deposit.cent",rate:400n}},
  {type:"service.term.v1",parameters:{maxTicks:5n}},
  {type:"service.output-minimum.v1",parameters:{resource:"product",unit:"lot",minimum:2n}},
  {type:"service.credit-limit.v1",parameters:{maximum:2n}}
 ];
 config.settlement.deferred.services=[{id:"production-contract",clauses}];
 w.defineResource({region:"world",id:"product",unit:"lot",amount:0n});
 return {w,config,clauses};
}
test("registered service clauses are explicit immutable contract terms and constrain earned compensation",()=>{
 const {w,config,clauses}=clauseServiceFixture(),l=new EconomicLedger(w,config);
 const c=l.agreeService({policy:"production-contract",debtor:0n,worker:1n,duration:4n,debtorAssent:true,workerAssent:true},{expectedRevision:w.revision});
 assert.equal(c.contract.terms.version,1);assert.equal(c.contract.terms.clauses.length,5);
 const flow=(amount)=>w.commitResourceFlow({expectedRevision:w.revision,flowId:"reference.production",kind:"production",boundary:"reference input",outputs:[{region:"world",id:"product",unit:"lot",amount}],workers:{region:"world",template:"human",state:"susceptible",count:1n,ranges:[{start:1n,end:2n}]},reason:"Actual committed production"});
 const earn=e=>l.recognizeService({contract:c.eventId,worker:1n,serviceEvent:e.id},{expectedRevision:w.revision});
 assert.throws(()=>earn(flow(1n)),/violates clause service.output-minimum/);
 // Modifying caller-owned configuration or returned contract cannot alter the
 // accepted terms or compensation of an already created ledger.
 clauses.find(x=>x.type==="service.compensation.v1").parameters.rate=999n;
 c.contract.terms.clauses.find(x=>x.type==="service.compensation.v1").parameters.rate=888n;
 assert.equal(earn(flow(2n)).obligation.amount,400n);
 assert.equal(earn(flow(3n)).obligation.amount,400n);
 assert.throws(()=>earn(flow(2n)),/violates clause service.credit-limit/);
 assert.equal(l.serviceContract(c.eventId).credited,2);assert.equal(l.stats().obligations.units[0].payable,800n);
 const canonical=l.configuration;
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),canonical);
 assert.deepEqual(restored.serviceContract(c.eventId),l.serviceContract(c.eventId));assert.deepEqual(restored.stats(),l.stats());
 const corrupt=w.checkpoint();corrupt.events[c.eventId-1].evidence.contract.terms.clauses.find(x=>x.type==="service.compensation.v1").parameters.rate=123n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupt),canonical).stats(),/Service agreement replay mismatch/);
});
test("service clause registry rejects unknown types, duplicate clauses and incomplete templates",()=>{
 const {w,config,clauses}=clauseServiceFixture();
 const invalid=structuredClone(config),list=invalid.settlement.deferred.services[0].clauses;
 list[0].type="service.unknown.v1";assert.throws(()=>new EconomicLedger(w,invalid),/Unknown or duplicate service clause/);
 list[0]=structuredClone(list[1]);assert.throws(()=>new EconomicLedger(w,invalid),/Unknown or duplicate service clause/);
 invalid.settlement.deferred.services[0].clauses=structuredClone(clauses.slice(1));assert.throws(()=>new EconomicLedger(w,invalid),/Missing required service clause/);
});

test("automatic accrual is a causal projection of compressed service, not a new encounter",()=>{
 const {w,config}=serviceFixture();config.settlement.deferred.services.find(p=>p.id==="shift").accrual="automatic";
 const l=new EconomicLedger(w,config),agree=(debtor,worker,duration=3n)=>l.agreeService({policy:"shift",debtor,worker,duration,debtorAssent:true,workerAssent:true},{expectedRevision:w.revision});
 const a=agree(0n,1n),b=agree(0n,2n);
 assert.throws(()=>agree(3n,1n),/Ambiguous overlapping/);
 const act=(assessment=false)=>w[assessment?"recordAssessment":"recordParticipation"]({expectedRevision:w.revision,region:"world",activityId:"reference.completed-shift",template:"human",state:"susceptible",ranges:[{start:1n,end:30000000n}],reason:"compressed service cohort"});
 act(true);assert.equal(l.stats().obligations.issued,0);
 const e=act(),count=w.eventCount,rev=w.revision,aid="service:"+a.eventId+":"+e.id,bid="service:"+b.eventId+":"+e.id;
 assert.equal(l.obligation(aid).remaining,250n);assert.equal(l.obligation(bid).remaining,250n);
 assert.equal(l.obligation(aid).lastEvent,e.id);assert.equal(l.serviceContract(a.eventId).credited,1);
 assert.equal(l.stats().obligations.issued,2);assert.equal(w.eventCount,count);assert.equal(w.revision,rev);
 assert.throws(()=>l.recognizeService({contract:a.eventId,serviceEvent:e.id,worker:1n},{expectedRevision:w.revision}),/cannot be manually recognized/);
 const snapshot=w.checkpoint(),fork=new EconomicLedger(MacroWorld.fromCheckpoint(snapshot),config);assert.deepEqual(fork.stats(),l.stats());
 const paid=l.repay(repayment(aid,250n),{expectedRevision:w.revision});assert.equal(paid.obligation.status,"cleared");assert.equal(fork.obligation(aid).status,"outstanding");
 const event=w.events(paid.eventId-1,1)[0];assert.ok(event.causes.includes(a.eventId));assert.ok(event.causes.includes(e.id));
 assert.equal(l.obligation(bid).status,"outstanding");
 w.advanceLifecycle(3n);act();assert.equal(l.stats().obligations.issued,2);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
});
test("automatic clause-based production accrual respects output and credit limits without explicit recognition",()=>{
 const {w,config}=clauseServiceFixture();config.settlement.deferred.services[0].accrual="automatic";const l=new EconomicLedger(w,config);
 const c=l.agreeService({policy:"production-contract",debtor:0n,worker:1n,duration:4n,debtorAssent:true,workerAssent:true},{expectedRevision:w.revision});
 const flow=amount=>w.commitResourceFlow({expectedRevision:w.revision,flowId:"reference.production",kind:"production",boundary:"reference input",outputs:[{region:"world",id:"product",unit:"lot",amount}],workers:{region:"world",template:"human",state:"susceptible",count:1n,ranges:[{start:1n,end:2n}]},reason:"actual production"});
 const a=flow(1n),b=flow(2n),d=flow(3n),e=flow(4n);
 const id=e=>"service:"+c.eventId+":"+e.id;
 assert.throws(()=>l.obligation(id(a)),/Unknown payment obligation/);
 assert.equal(l.obligation(id(b)).amount,400n);assert.equal(l.obligation(id(d)).amount,400n);
 assert.throws(()=>l.obligation(id(e)),/Unknown payment obligation/);
 assert.equal(l.serviceContract(c.eventId).credited,2);assert.deepEqual(l.stats().obligations.units,[{unit:"deposit.cent",payable:800n,receivable:800n}]);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
});

function merchantFixture(){
 const {w,config}=custodyFixture(),s=config.settlement;
 w.defineResource({region:"world",id:"shelf",unit:"lot",amount:3n});
 w.defineResource({region:"world",id:"collection.0",unit:"lot",amount:0n});
 w.defineResource({region:"world",id:"supplier",unit:"lot",amount:4n});
 s.merchants=[{id:"shop",region:"world",stock:"shelf",unit:"lot",owner:{kind:"individual",id:"1"},prices:[{unit:"note.5",perLot:1n},{unit:"deposit.cent",perLot:500n}],collection:[{buyer:0n,stock:"collection.0"}]}];
 return {w,config};
}
function merchantOrder(quantity,unit="note.5",value=9000){
 return {merchant:"shop",quantity,buyerAssent:true,offer:{buyer:0n,seller:1n,purpose:"purchase for collection",legs:[{from:unit+".a",to:unit+".b",amount:quantity*(unit==="note.5"?1n:500n),...(unit==="deposit.cent"?{terminal:"terminal",credential:"card"}:{})}],assessments:[{actor:1n,value,basis:"seller accepts quoted tender"}]}};
}
test("merchant uses existing finite world stock and actual money in one atomic local occurrence",()=>{
 const {w,config}=merchantFixture(),l=new EconomicLedger(w,config),buy=q=>l.checkout(q,{expectedRevision:w.revision});
 const before=w.eventCount;assert.throws(()=>buy({...merchantOrder(1n),buyerAssent:false}),/buyer assent/);assert.equal(w.eventCount,before);
 assert.equal(buy(merchantOrder(4n)).outcome,"infeasible");assert.equal(w.resource("world","shelf").amount,3n);
 assert.equal(buy(merchantOrder(1n,"note.5",0)).outcome,"refused");assert.equal(l.account("note.5.a").balance,4n);
 const first=buy(merchantOrder(2n));assert.equal(first.outcome,"settled");assert.equal(w.resource("world","shelf").amount,1n);assert.equal(w.resource("world","collection.0").amount,2n);assert.equal(l.account("note.5.a").balance,2n);assert.equal(l.account("food.lot.a").balance,0n);
 assert.equal(projectOccurrence(w.events(first.eventId-1,1)[0]).effects.filter(x=>x.kind==="account-posting").length,2);
 w.setCondition({region:"world",id:"power",value:false,reason:"outage"});
 assert.equal(buy(merchantOrder(1n,"deposit.cent")).outcome,"infeasible");assert.equal(w.resource("world","shelf").amount,1n);
 const ref=w.commitResourceFlow({expectedRevision:w.revision,flowId:"reference.restock",kind:"production",inputs:[{region:"world",id:"supplier",unit:"lot",amount:2n}],outputs:[{region:"world",id:"shelf",unit:"lot",amount:2n}],reason:"finite stock replenishment"});
 const last=buy(merchantOrder(2n));assert.equal(last.outcome,"settled");assert.ok(w.events(last.eventId-1,1)[0].causes.includes(ref.id));
 assert.equal(l.account("note.5.a").balance,0n);assert.equal(w.resource("world","collection.0").amount,4n);
 assert.equal(buy(merchantOrder(1n)).outcome,"infeasible");assert.equal(w.resource("world","shelf").amount,1n);
 assert.equal(["shelf","collection.0","supplier"].reduce((n,id)=>n+w.resource("world",id).amount,0n),7n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 const corrupt=w.checkpoint();corrupt.events[first.eventId-1].evidence.stock.amount=999n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupt),config).stats(),/Merchant checkout replay mismatch/);
});
test("organizational merchant sale requires current delegated authority and pays organization not representative",()=>{
 const {w,config}=merchantFixture(),s=config.settlement,org="shop-org";
 w.defineGroup({id:"staff",kind:"staff",members:[{start:1n,end:3n}]});w.defineGroup({id:"sales",kind:"sales",members:[{start:1n,end:2n}]});
 config.accounts.push({id:"shop-deposit",owner:{kind:"organization",id:org},unit:"deposit.cent",opening:0n,signers:[1n]});
 s.authority=[{id:"sales-grant",organization:org,region:"world",group:"sales",staffGroup:"staff",permissions:["sale"],requires:[{region:"world",id:"power",value:true}]}];
 s.merchants[0].owner={kind:"organization",id:org};s.merchants[0].prices=[{unit:"deposit.cent",perLot:500n}];
 const l=new EconomicLedger(w,config),q=merchantOrder(1n,"deposit.cent");q.grant="sales-grant";q.offer.legs[0].to="shop-deposit";
 const buy=()=>l.checkout(q,{expectedRevision:w.revision});
 w.setCondition({region:"world",id:"power",value:false,reason:"closed"});assert.throws(buy,/Economic authority unavailable/);
 w.setCondition({region:"world",id:"power",value:true,reason:"reopened"});
 const sale=buy();assert.equal(sale.outcome,"settled");assert.equal(l.account("shop-deposit").balance,500n);assert.equal(l.account("deposit.cent.b").balance,0n);assert.equal(w.resource("world","shelf").amount,2n);
 w.commitGroupChange({expectedRevision:w.revision,region:"world",template:"human",states:["susceptible"],ranges:[{start:1n,end:2n}],kind:"sales",fromGroup:"sales",toGroup:null,reason:"resigns"});
 assert.throws(buy,/lacks economic authority membership/);assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
});

function deliveryFixture(){
 const {w,config}=custodyFixture(),s=config.settlement;
 w.partition("world",[{id:"shop-site",count:3n},{id:"road",count:0n},{id:"home-site",count:39999997n}]);
 w.defineCondition({region:"road",id:"passable",value:true});
 for(const [region,id,amount] of [["shop-site","shelf",3n],["shop-site","collection.0",0n],["road","cargo.0",0n],["home-site","pantry.0",0n]])w.defineResource({region,id,unit:"lot",amount});
 s.merchants=[{id:"shop",region:"shop-site",stock:"shelf",unit:"lot",owner:{kind:"individual",id:"1"},prices:[{unit:"note.5",perLot:1n}],collection:[{buyer:0n,stock:"collection.0",delivery:{carryLimit:2n,stops:[{region:"road",stock:"cargo.0",requires:[{region:"road",id:"passable",value:true}]},{region:"home-site",stock:"pantry.0",requires:[{region:"road",id:"passable",value:true}]}]}}]}];
 return {w,config};
}
test("exact buyer carries conserved purchased stock through real movement, partial trips and route interruption",()=>{
 const {w,config}=deliveryFixture(),l=new EconomicLedger(w,config),carry=(to,quantity,buyer=0n)=>l.carryPurchase({merchant:"shop",buyer,to,quantity},{expectedRevision:w.revision});
 const purchase=l.checkout(merchantOrder(3n),{expectedRevision:w.revision});
 assert.equal(purchase.outcome,"settled");assert.equal(l.deliveryState("shop",0n).stocks[0].amount,3n);
 const count=w.eventCount;assert.throws(()=>carry("home-site",1n),/Invalid delivery leg/);assert.throws(()=>carry("road",3n),/carrying capacity/);assert.throws(()=>carry("road",1n,2n),/No exact buyer/);assert.equal(w.eventCount,count);
 const a=carry("road",2n);assert.equal(w.locate(0n).region,"road");assert.equal(a.delivery.stocks[0].amount,1n);assert.equal(a.delivery.stocks[1].amount,2n);
 assert.ok(w.events(a.eventId-1,1)[0].causes.includes(purchase.eventId));
 assert.equal(projectOccurrence(w.events(a.eventId-1,1)[0]).mechanism.id,"economy.merchant-delivery.v1");
 w.setCondition({region:"road",id:"passable",value:false,reason:"route interrupted"});
 assert.throws(()=>carry("home-site",2n),/route unavailable/);assert.equal(w.locate(0n).region,"road");
 const cp=w.checkpoint(),forkWorld=MacroWorld.fromCheckpoint(cp),fork=new EconomicLedger(forkWorld,config);
 const reopen=w.setCondition({region:"road",id:"passable",value:true,reason:"route reopened"});
 const b=carry("home-site",2n);assert.ok(w.events(b.eventId-1,1)[0].causes.includes(reopen.id));assert.equal(b.delivery.stocks[2].amount,2n);assert.equal(fork.deliveryState("shop",0n).stocks[1].amount,2n);
 // Empty-handed travel uses the existing population movement; cargo does not follow magically.
 w.transferRanges({expectedRevision:w.revision,from:"home-site",to:"road",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"return without cargo"});
 w.transferRanges({expectedRevision:w.revision,from:"road",to:"shop-site",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"return for remaining goods"});
 assert.equal(l.deliveryState("shop",0n).stocks[2].amount,2n);
 carry("road",1n);const end=carry("home-site",1n);
 assert.deepEqual(end.delivery.stocks.map(s=>s.amount),[0n,0n,3n]);assert.equal(w.resource("shop-site","shelf").amount,0n);
 assert.equal(l.account("note.5.a").balance,1n);assert.equal(l.account("food.lot.a").balance,0n);assert.equal(w.summary().total,40000000n);
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.deliveryState("shop",0n),l.deliveryState("shop",0n));assert.deepEqual(restored.stats(),l.stats());
 const corrupt=w.checkpoint();corrupt.events[b.eventId-1].evidence.targetStock.amount=999n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(corrupt),config).stats(),/Purchased cargo replay mismatch/);
});
test("carried stock movement fails atomically if stock or actor is unavailable",()=>{
 const {w}=deliveryFixture(),before=w.eventCount,revision=w.revision;
 const q={expectedRevision:revision,from:"shop-site",to:"road",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],movementId:"reference.carry",cargo:[{from:"collection.0",to:"cargo.0",unit:"lot",amount:1n}],reason:"invalid movement"};
 assert.throws(()=>w.transferRanges(q),/insufficient carried stock/);assert.equal(w.eventCount,before);assert.equal(w.revision,revision);assert.equal(w.locate(0n).region,"shop-site");
 assert.throws(()=>w.transferRanges({...q,cargo:[],ranges:[{start:3n,end:4n}]}),/transfer|range|identity|selection not available/i);assert.equal(w.eventCount,before);assert.equal(w.revision,revision);assert.equal(w.locate(0n).region,"shop-site");
});

function poolFixture(){
 const {w,config}=merchantFixture();
 config.pools=[{id:"cash-cohort",unit:"note.5",start:0n,end:40000000n,total:400000000n,seed:"reference-2003",skew:3500,source:"synthetic conserved opening cash control"},{id:"small-deposits",unit:"deposit.cent",start:0n,end:17n,total:17013n,seed:"reference-2003",skew:5000,source:"synthetic deposit control"}];
 config.accounts.find(a=>a.id==="note.5.source").opening-=400000000n;
 config.accounts.find(a=>a.id==="deposit.cent.source").opening-=17013n;
 config.settlement.credentials.push({id:"pool-card",account:"pool:small-deposits:0",holder:0n});
 return {w,config};
}
test("deterministic conserved asset pools refine exact citizens without eager allocation or query-order effects",()=>{
 const {w,config}=poolFixture(),l=new EconomicLedger(w,config),reverse=new EconomicLedger(w,config),count=w.eventCount,rev=w.revision,initial=l.stats();
 const ids=[0n,17n,19999999n,39999999n],first=ids.map(id=>l.citizenAssets(id)),second=[...ids].reverse().map(id=>reverse.citizenAssets(id)).reverse();
 assert.deepEqual(first,second);assert.deepEqual(l.stats(),initial);assert.equal(w.eventCount,count);assert.equal(w.revision,rev);
 assert.equal(initial.pools[0].identities,40000000n);assert.equal(initial.pools[0].materialized,0);assert.equal(initial.pools[0].opening,400000000n);
 const full=l.poolRange("cash-cohort"),a=l.poolRange("cash-cohort",0n,1234567n),b=l.poolRange("cash-cohort",1234567n,40000000n);
 assert.equal(a.opening+b.opening,full.opening);
 let sum=0n;const values=[];for(let i=0n;i<17n;i++){const x=l.account("pool:small-deposits:"+i);sum+=x.opening;values.push(x.opening);assert.equal(x.balance,x.opening)}
 assert.equal(sum,17013n);assert.ok(new Set(values).size>1);assert.equal(l.stats().pools[1].materialized,0);
 assert.throws(()=>l.account("pool:cash-cohort:40000000"),/Unknown economic account/);assert.throws(()=>l.account("pool:cash-cohort:00"),/Unknown economic account/);
 assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
});
test("materialized pool balances support real tender, historical replay, and isolated forks",()=>{
 const {w,config}=poolFixture(),l=new EconomicLedger(w,config),id="pool:cash-cohort:0",opening=l.account(id).opening;
 const q=merchantOrder(1n);q.offer.legs[0].from=id;
 const result=l.checkout(q,{expectedRevision:w.revision});assert.equal(result.outcome,"settled");assert.equal(l.account(id).balance,opening-1n);
 assert.equal(l.stats().pools[0].materialized,1);assert.equal(l.poolRange("cash-cohort",0n,1n).balance,opening-1n);
 assert.equal(l.poolRange("cash-cohort").balance,400000000n-1n);
 const forkWorld=MacroWorld.fromCheckpoint(w.checkpoint()),fork=new EconomicLedger(forkWorld,config);
 const electronic=merchantOrder(1n,"deposit.cent"),bank="pool:small-deposits:0",bankOpening=l.account(bank).opening;
 electronic.offer.legs[0].from=bank;electronic.offer.legs[0].credential="pool-card";
 assert.ok(bankOpening>=500n);assert.equal(l.checkout(electronic,{expectedRevision:w.revision}).outcome,"settled");
 assert.equal(l.account(bank).balance,bankOpening-500n);assert.equal(fork.account(bank).balance,bankOpening);
 assert.equal(l.account(id).opening,opening);assert.equal(l.stats().pools[1].materialized,1);assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 const bad=w.checkpoint();bad.events[result.eventId-1].evidence.postings[0].after+=1n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),config).stats(),/Merchant checkout replay mismatch/);
});
test("asset pool configuration rejects duplicate identity namespaces, unbalanced totals and out-of-world ranges",()=>{
 const {w,config}=poolFixture(),bad=structuredClone(config);
 bad.pools.push(structuredClone(bad.pools[0]));assert.throws(()=>new EconomicLedger(w,bad),/Invalid asset pool allocation/);
 bad.pools.pop();bad.pools[0].total+=1n;assert.throws(()=>new EconomicLedger(w,bad),/Opening balances/);
 bad.pools[0].total-=1n;bad.pools[0].end=40000001n;assert.throws(()=>new EconomicLedger(w,bad),/existing human identities/);
});

function correlatedFixture(){
 const {w,config}=merchantFixture();
 const layout={home:"reference-home",households:4n,adults:[{start:0n,end:3n},{start:6n,end:11n}],minors:[{start:12n,end:16n}],adultWeight:10n,minorWeight:1n,correlation:"opening-wealth"};
 config.pools=[{id:"family-cash",unit:"note.5",start:0n,end:4n,total:4000n,seed:"reference-2003",skew:5000,source:"synthetic household cash control",layout},{id:"family-deposit",unit:"deposit.cent",start:0n,end:4n,total:4000n,seed:"reference-2003",skew:5000,source:"synthetic household deposit control",layout:structuredClone(layout)}];
 config.accounts.find(a=>a.id==="note.5.source").opening-=4000n;config.accounts.find(a=>a.id==="deposit.cent.source").opening-=4000n;
 return {w,config};
}
test("correlated household pools conserve each unit and split immutable household allocations among actual baseline members",()=>{
 const {w,config}=correlatedFixture(),l=new EconomicLedger(w,config),other=new EconomicLedger(w,config);
 // Adult ranks 0..7 are split two per household despite gaps in identity
 // space; each of the four households receives one minor.
 const members=[[0n,1n,12n],[2n,6n,13n],[7n,8n,14n],[9n,10n,15n]];
 let sum=0n;const values=[];
 for(let i=0;i<members.length;i++){
  const index=BigInt(i),range=l.poolRange("family-cash",index,index+1n);
  const accounts=members[i].map(n=>l.account("pool:family-cash:"+n)),deposit=members[i].map(n=>l.account("pool:family-deposit:"+n));
  assert.equal(range.axis,"baseline-household");assert.equal(accounts.reduce((n,a)=>n+a.opening,0n),range.opening);
  assert.deepEqual(accounts.map(a=>a.opening),deposit.map(a=>a.opening));
  assert.ok(accounts[0].opening>accounts[2].opening);assert.equal(accounts[2].allocation.baselineAge,"minor");
  assert.ok(accounts.every(a=>a.allocation.baselineHousehold.index===index));
  assert.deepEqual([...members[i]].reverse().map(n=>other.account("pool:family-cash:"+n)).reverse(),accounts);
  sum+=range.opening;values.push(range.opening);
 }
 assert.equal(sum,4000n);assert.ok(new Set(values).size>1);
 assert.equal(l.stats().pools[0].identities,12n);assert.equal(l.stats().pools[0].households,4n);assert.equal(l.stats().pools[0].materialized,0);
 assert.throws(()=>l.account("pool:family-cash:3"),/Unknown economic account/);
 assert.equal(l.citizenAssets(6n).accounts.find(a=>a.allocation?.pool==="family-cash").allocation.baselineHousehold.index,1n);
 assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
 const initial=l.account("pool:family-cash:0"),sibling=l.account("pool:family-cash:1"),order=merchantOrder(1n);order.offer.legs[0].from=initial.id;
 assert.equal(l.checkout(order,{expectedRevision:w.revision}).outcome,"settled");
 assert.equal(l.account(initial.id).balance,initial.opening-1n);assert.deepEqual(l.account(sibling.id),sibling);assert.equal(l.poolRange("family-cash",0n,1n).balance,values[0]-1n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
});
test("household economic allocation is compressed at California scale and rejects mismatched layouts",()=>{
 const {w,config}=merchantFixture(),layout={home:"large-home",households:15000000n,adults:[{start:0n,end:30000000n}],minors:[{start:30000000n,end:40000000n}],adultWeight:10n,minorWeight:0n,correlation:"baseline"};
 config.pools=[{id:"household-scale",unit:"note.5",start:0n,end:layout.households,total:400000000n,seed:"large",skew:3000,source:"reference",layout}];
 config.accounts.find(a=>a.id==="note.5.source").opening-=400000000n;
 const l=new EconomicLedger(w,config),a=l.poolRange("household-scale",0n,12345n),b=l.poolRange("household-scale",12345n,layout.households);
 assert.equal(a.opening+b.opening,400000000n);assert.equal(l.account("pool:household-scale:39999999").opening,0n);
 assert.equal(l.stats().pools[0].identities,40000000n);assert.equal(l.stats().pools[0].materialized,0);
 const bad=structuredClone(config);bad.pools[0].layout.minors[0].start=29999999n;
 assert.throws(()=>new EconomicLedger(w,bad),/Overlapping household age ranges/);
 const c=correlatedFixture();c.config.pools[1].seed="incompatible";
 assert.throws(()=>new EconomicLedger(c.w,c.config),/Inconsistent correlated household asset layout/);
});

function distributionFixture(households=false){
 const {w,config}=merchantFixture(),s=config.settlement,n=40000000n;
 const layout={home:"reference-home",households:15000000n,adults:[{start:0n,end:30000000n}],minors:[{start:30000000n,end:n}],adultWeight:10n,minorWeight:0n,correlation:"reference"};
 config.pools=[{id:"deposits",unit:"deposit.cent",start:0n,end:households?layout.households:n,total:n*1000n,seed:"reference",skew:0,source:"reference deposits",...(households?{layout}:{})}];
 config.accounts.find(a=>a.id==="deposit.cent.source").opening-=n*1000n;
 const funding=config.accounts.find(a=>a.id==="deposit.cent.a");funding.opening+=n*20n;config.accounts.find(a=>a.id==="deposit.cent.source").opening-=n*20n;
 s.credentials.push({id:"recipient-card",account:"pool:deposits:1",holder:1n});
 config.distributions=[{id:"reference-credit",pool:"deposits",account:"deposit.cent.a",kind:"activity",mechanism:"reference.completed-service",region:"world",rate:10n,terminal:"terminal",credential:"card"}];
 return {w,config};
}
test("compressed funded credits compose with exact postings, preserve causality and replay without recipient expansion",()=>{
 const {w,config}=distributionFixture(),l=new EconomicLedger(w,config),id="pool:deposits:1";
 const act=(start,end,assessment=false)=>w[assessment?"recordAssessment":"recordParticipation"]({expectedRevision:w.revision,region:"world",activityId:"reference.completed-service",template:"human",state:"susceptible",ranges:[{start,end}],reason:"reference service"});
 const pay=e=>l.distributeClaims({policy:"reference-credit",sourceEvent:e.id,actor:0n,assent:true},{expectedRevision:w.revision});
 const opening=l.account(id).balance,funding=l.account("deposit.cent.a").balance;
 assert.throws(()=>pay(act(1n,30000001n,true)),/does not qualify/);
 const e=act(1n,30000001n);w.setCondition({region:"world",id:"network",value:false,reason:"outage"});
 const rev=w.revision;assert.throws(()=>pay(e),/rail unavailable/);assert.equal(w.revision,rev);assert.equal(l.account(id).balance,opening);
 w.setCondition({region:"world",id:"network",value:true,reason:"restored"});
 const first=pay(e);assert.equal(first.credit.count,30000000n);assert.equal(first.credit.total,300000000n);
 assert.equal(l.stats().pools[0].materialized,0);assert.equal(l.account(id).balance,opening+10n);assert.equal(l.account("pool:deposits:30000001").balance,1000n);
 assert.equal(l.poolRange("deposits",0n,2n).balance,2010n);assert.equal(l.account("deposit.cent.a").balance,funding-300000000n);
 assert.throws(()=>pay(e),/already credited/);
 // Exact credit recipient later spends from their own materialized balance.
 const order={merchant:"shop",quantity:1n,buyerAssent:true,offer:{buyer:0n,seller:1n,purpose:"exact personal transfer through sale",legs:[{from:"deposit.cent.a",to:id,amount:500n,terminal:"terminal",credential:"card"}],assessments:[{actor:1n,value:9000,basis:"accepts"}]}};
 const purchase=l.checkout(order,{expectedRevision:w.revision});assert.equal(purchase.outcome,"settled");assert.equal(l.account(id).balance,opening+510n);assert.equal(l.stats().pools[0].materialized,1);
 assert.ok(w.events(purchase.eventId-1,1)[0].causes.includes(first.eventId));
 const fork=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);
 const next=pay(act(0n,2n));assert.equal(l.account(id).balance,opening+520n);assert.equal(l.account(id).lastEvent,next.eventId);assert.equal(fork.account(id).balance,opening+510n);
 assert.equal(l.poolRange("deposits").balance,40000000000n+300000000n+500n+20n);
 assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));
 const occurrence=projectOccurrence(w.events(first.eventId-1,1)[0]);assert.equal(occurrence.roles.length,1);assert.ok(occurrence.effects.some(x=>x.kind==="pool-credit"&&x.count===30000000n));
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.stats(),l.stats());assert.deepEqual(restored.account(id),l.account(id));
 const bad=w.checkpoint();bad.events[first.eventId-1].evidence.credit.total+=1n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),config).stats(),/Claim distribution replay mismatch/);
});
test("household-axis credits use actual recipient identity not household rank and conserve zero-weight member credits",()=>{
 const {w,config}=distributionFixture(true),l=new EconomicLedger(w,config);
 const e=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.completed-service",template:"human",state:"susceptible",ranges:[{start:0n,end:2n},{start:30000000n,end:30000001n}],reason:"reference service"});
 const prior=l.poolRange("deposits",0n,1n).balance;
 assert.equal(l.account("pool:deposits:30000000").balance,0n);
 const paid=l.distributeClaims({policy:"reference-credit",sourceEvent:e.id,actor:0n,assent:true},{expectedRevision:w.revision});
 assert.equal(paid.credit.total,30n);assert.equal(l.account("pool:deposits:30000000").balance,10n);assert.equal(l.poolRange("deposits",0n,1n).balance,prior+30n);assert.equal(l.stats().pools[0].materialized,0);
 assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));
});
test("claim distribution requires actual funding and physical credential; no physical-cash shortcut",()=>{
 const {w,config}=distributionFixture(),l=new EconomicLedger(w,config);
 config.distributions[0].pool="missing";
 assert.throws(()=>new EconomicLedger(w,config),/Invalid claim distribution binding/);
 const e=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.completed-service",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],reason:"reference service"});
 l.moveCustody({action:"handoff",asset:{kind:"credential",id:"card"},actor:0n,recipient:1n,amount:1n},{expectedRevision:w.revision});
 assert.throws(()=>l.distributeClaims({policy:"reference-credit",sourceEvent:e.id,actor:0n,assent:true},{expectedRevision:w.revision}),/credential not held/);
 const bad=l.configuration;bad.distributions[0].rate=1000000000000n;
 const other=new EconomicLedger(w,bad);
 other.moveCustody({action:"handoff",asset:{kind:"credential",id:"card"},actor:1n,recipient:0n,amount:1n},{expectedRevision:w.revision});
 assert.throws(()=>other.distributeClaims({policy:"reference-credit",sourceEvent:e.id,actor:0n,assent:true},{expectedRevision:w.revision}),/Insufficient distribution funding/);
});

function verifyAffordable(l,pool,ranges,minimum,maxNodes=10000){
 const q=l.affordability({pool,minimum,ranges,maxNodes}),seen=new Map();
 for(const kind of ["affordable","unaffordable","unresolved"])for(const r of q[kind])for(let id=r.start;id<r.end;id++){
  assert.ok(!seen.has(id));seen.set(id,kind);
  if(kind!=="unresolved")assert.equal(l.account("pool:"+pool+":"+id).balance>=minimum,kind==="affordable");
 }
 for(const r of ranges)for(let id=r.start;id<r.end;id++)assert.ok(seen.has(id));
 assert.ok(q.visited<=maxNodes);assert.equal(BigInt(seen.size),q.count);return q;
}
test("affordability partitions skewed individual and household allocations exactly or explicitly unresolved",()=>{
 const {w,config}=poolFixture(),l=new EconomicLedger(w,config),before=l.stats(),revision=w.revision;
 const rs=[{start:0n,end:7n},{start:9n,end:17n}];
 for(const minimum of [0n,500n,800n,1000n,1200n,2000n,10000n])assert.equal(verifyAffordable(l,"small-deposits",rs,minimum).complete,true);
 const c=correlatedFixture(),h=new EconomicLedger(c.w,c.config),hr=[{start:0n,end:3n},{start:6n,end:11n},{start:12n,end:16n}];
 for(const minimum of [0n,1n,20n,50n,100n,500n,1000n])assert.equal(verifyAffordable(h,"family-cash",hr,minimum).complete,true);
 const limited=verifyAffordable(l,"small-deposits",rs,1000n,1);assert.equal(limited.complete,false);assert.ok(limited.counts.unresolved>0n);
 assert.deepEqual(l.stats(),before);assert.equal(w.revision,revision);
 assert.throws(()=>l.affordability({pool:"small-deposits",minimum:1n,ranges:[{start:0n,end:18n}]}),/leave asset pool/);
 assert.throws(()=>l.affordability({pool:"small-deposits",minimum:1n,ranges:[{start:0n,end:4n},{start:2n,end:5n}]}),/overlap/);
});
test("population-scale affordability uses compressed credits and sparse individual deviations without scanning people",()=>{
 const {w,config}=distributionFixture(),l=new EconomicLedger(w,config);
 const source=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.completed-service",template:"human",state:"susceptible",ranges:[{start:1n,end:30000001n}],reason:"reference service"});
 l.distributeClaims({policy:"reference-credit",sourceEvent:source.id,actor:0n,assent:true},{expectedRevision:w.revision});
 const initial=l.affordability({pool:"deposits",minimum:1005n,maxNodes:100});
 assert.equal(initial.complete,true);assert.equal(initial.counts.affordable,30000000n);assert.equal(initial.counts.unaffordable,10000000n);assert.deepEqual(initial.affordable,[{start:1n,end:30000001n}]);assert.ok(initial.visited<=3);
 const order={merchant:"shop",quantity:1n,buyerAssent:true,offer:{buyer:0n,seller:1n,purpose:"exact receipt",legs:[{from:"deposit.cent.a",to:"pool:deposits:1",amount:500n,terminal:"terminal",credential:"card"}],assessments:[{actor:1n,value:9000,basis:"accepts"}]}};
 assert.equal(l.checkout(order,{expectedRevision:w.revision}).outcome,"settled");
 const higher=l.affordability({pool:"deposits",minimum:1200n,maxNodes:100});
 assert.deepEqual(higher.affordable,[{start:1n,end:2n}]);assert.equal(higher.counts.unaffordable,39999999n);assert.equal(higher.complete,true);assert.equal(l.stats().pools[0].materialized,1);
 const snapshot=MacroWorld.fromCheckpoint(w.checkpoint()),restored=new EconomicLedger(snapshot,config);
 assert.deepEqual(restored.affordability({pool:"deposits",minimum:1200n,maxNodes:100}),higher);
});
test("household-axis affordability accounts for zero-weight minors, credits and individual rounding",()=>{
 const {w,config}=distributionFixture(true),l=new EconomicLedger(w,config);
 const source=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.completed-service",template:"human",state:"susceptible",ranges:[{start:30000000n,end:30000003n}],reason:"reference service"});
 l.distributeClaims({policy:"reference-credit",sourceEvent:source.id,actor:0n,assent:true},{expectedRevision:w.revision});
 const q=l.affordability({pool:"deposits",minimum:1n,maxNodes:100});
 assert.equal(q.complete,true);assert.equal(q.counts.affordable,30000003n);assert.equal(q.counts.unaffordable,9999997n);
 assert.deepEqual(q.affordable,[{start:0n,end:30000003n}]);assert.ok(q.visited<=10);
});
test("affordability never assumes negative sparse deviations are affordable",()=>{
 const {w,config}=poolFixture(),l=new EconomicLedger(w,config),id="pool:cash-cohort:0",opening=l.account(id).opening;
 const q=merchantOrder(1n);q.offer.legs[0].from=id;assert.equal(l.checkout(q,{expectedRevision:w.revision}).outcome,"settled");
 const result=verifyAffordable(l,"cash-cohort",[{start:0n,end:3n}],opening,1000);assert.ok(result.unaffordable.some(r=>r.start===0n));assert.equal(result.complete,true);
});

test("calibrated merchant quote is an explicit authored price and retained as replay evidence",()=>{
 const {w,config}=merchantFixture(),price={unit:"deposit.cent",perLot:260n,calibration:{dataset:"us-turlock-reference-1993-2023",item:"white-bread",referenceUnit:"pound",year:2003,month:1,observedCents:104n,quantityPerLot:2n,priceBasisPoints:12500,centsPerUnit:1n,source:"https://www.bls.gov/spotlight/2013/statistics/",rounding:"ceil"}};
 config.settlement.merchants[0].prices=[price];const l=new EconomicLedger(w,config),order=merchantOrder(1n,"deposit.cent");order.offer.legs[0].amount=260n;
 const result=l.checkout(order,{expectedRevision:w.revision});assert.equal(result.outcome,"settled");assert.equal(l.account("deposit.cent.a").balance,1740n);assert.equal(w.resource("world","shelf").amount,2n);
 assert.deepEqual(w.events(result.eventId-1,1)[0].evidence.quote,price);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 const bad=w.checkpoint();bad.events[result.eventId-1].evidence.quote.calibration.observedCents=105n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),config).stats(),/Merchant checkout replay mismatch/);
 const invalid=structuredClone(config);invalid.settlement.merchants[0].prices[0].perLot=261n;assert.throws(()=>new EconomicLedger(w,invalid),/calibration arithmetic mismatch/);
});

test("sparse fixed opening pools admit only actual holder identities and compose with checkout and credits",()=>{
 const {w,config}=merchantFixture(),p={id:"fitted",unit:"deposit.cent",start:0n,end:40000000n,total:3000n,seed:"reference",skew:0,source:"synthetic fitted fixture",members:[{start:0n,end:2n},{start:39999999n,end:40000000n}],fixedOpening:1000n};
 config.pools=[p];config.accounts.find(a=>a.id==="deposit.cent.source").opening-=p.total;
 config.settlement.credentials.push({id:"fitted-card",account:"pool:fitted:0",holder:0n});
 config.distributions=[{id:"credit",pool:"fitted",account:"deposit.cent.a",kind:"activity",mechanism:"reference.service",region:"world",rate:10n,terminal:"terminal",credential:"card"}];
 const l=new EconomicLedger(w,config),id="pool:fitted:0";
 assert.equal(l.stats().pools[0].identities,3n);assert.equal(l.stats().pools[0].materialized,0);assert.equal(l.poolRange("fitted",2n,39999999n).balance,0n);assert.equal(l.citizenAssets(2n).accounts.some(a=>a.allocation?.pool==="fitted"),false);
 assert.throws(()=>l.account("pool:fitted:2"),/Unknown economic account/);
 const initial=l.affordability({pool:"fitted",minimum:1000n,maxNodes:5});assert.equal(initial.counts.affordable,3n);assert.equal(initial.complete,true);
 const q=merchantOrder(1n,"deposit.cent");q.offer.legs[0].from=id;q.offer.legs[0].credential="fitted-card";assert.equal(l.checkout(q,{expectedRevision:w.revision}).outcome,"settled");assert.equal(l.account(id).balance,500n);
 const event=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.service",template:"human",state:"susceptible",ranges:[{start:0n,end:2n}],reason:"actual service"});l.distributeClaims({policy:"credit",sourceEvent:event.id,actor:0n,assent:true},{expectedRevision:w.revision});
 assert.equal(l.account(id).balance,510n);assert.equal(l.account("pool:fitted:1").balance,1010n);assert.equal(l.poolRange("fitted").balance,2520n);
 assert.equal(l.affordability({pool:"fitted",minimum:1000n,maxNodes:10}).counts.affordable,2n);assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 const bad=structuredClone(config);bad.pools[0].fixedOpening=1001n;assert.throws(()=>new EconomicLedger(w,bad),/Sparse asset pool total mismatch/);
});

function collectionFixture(){
 const {w,config}=distributionFixture();
 w.defineGroup({id:"signed-standing-mandates",kind:"reference-mandates",members:[{start:1n,end:30000001n}]});
 w.defineResource({region:"world",id:"mandate-archive",unit:"signed-paper",amount:30000000n});
 config.collections=[{id:"reference-collection",pool:"deposits",account:"deposit.cent.a",mechanism:"reference.completed-service",region:"world",rate:600n,terminal:"terminal",credential:"card",mandateGroup:"signed-standing-mandates",mandateStock:"mandate-archive",mandateUnit:"signed-paper",mandateSource:"explicit prior signed standing mandates in reference archive"}];
 return {w,config};
}
test("compressed claim collection debits only mandated affordable participants and composes with credits and exact postings",()=>{
 const {w,config}=collectionFixture(),l=new EconomicLedger(w,config);
 const service=(start,end)=>w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.completed-service",template:"human",state:"susceptible",ranges:[{start,end}],reason:"actual reference service"});
 const collect=e=>l.collectClaims({policy:"reference-collection",sourceEvent:e.id,actor:0n,assent:true},{expectedRevision:w.revision});
 const source=service(1n,30000002n),before=l.account("deposit.cent.a").balance;
 const revocation=w.commitGroupChange({expectedRevision:w.revision,region:"world",template:"human",states:["susceptible"],ranges:[{start:2n,end:3n}],kind:"reference-mandates",fromGroup:"signed-standing-mandates",reason:"Individual revokes signed mandate"});
 assert.equal(w.groupMembersBefore("signed-standing-mandates",source.id).ranges[0].end,30000001n);
 w.setCondition({region:"world",id:"network",value:false,reason:"rail outage"});
 const rev=w.revision;assert.throws(()=>collect(source),/rail unavailable/);assert.equal(w.revision,rev);
 w.setCondition({region:"world",id:"network",value:true,reason:"rail restored"});
 const result=collect(source);assert.equal(result.debit.count,29999999n);assert.equal(result.debit.total,17999999400n);assert.equal(result.excludedCount,2n);assert.equal(l.account("deposit.cent.a").balance,before+result.debit.total);
 assert.equal(l.account("pool:deposits:1").balance,400n);assert.equal(l.account("pool:deposits:2").balance,1000n);assert.equal(l.account("pool:deposits:30000001").balance,1000n);assert.equal(l.stats().pools[0].materialized,0);
 assert.ok(w.events(result.eventId-1,1)[0].causes.includes(revocation.id));assert.ok(projectOccurrence(w.events(result.eventId-1,1)[0]).effects.some(x=>x.kind==="pool-debit"&&x.count===29999999n));
 assert.throws(()=>collect(source),/already collected/);
 const next=service(1n,3n);assert.throws(()=>collect(next),/No affordable/);
 const credit=l.distributeClaims({policy:"reference-credit",sourceEvent:next.id,actor:0n,assent:true},{expectedRevision:w.revision});assert.equal(l.account("pool:deposits:1").balance,410n);assert.equal(l.account("pool:deposits:1").lastEvent,credit.eventId);
 const order={merchant:"shop",quantity:1n,buyerAssent:true,offer:{buyer:0n,seller:1n,purpose:"exact receipt",legs:[{from:"deposit.cent.a",to:"pool:deposits:1",amount:500n,terminal:"terminal",credential:"card"}],assessments:[{actor:1n,value:9000,basis:"accepts"}]}};
 assert.equal(l.checkout(order,{expectedRevision:w.revision}).outcome,"settled");assert.equal(l.account("pool:deposits:1").balance,910n);
 const fork=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config),later=collect(next);assert.equal(later.debit.count,1n);assert.equal(l.account("pool:deposits:1").balance,310n);assert.equal(fork.account("pool:deposits:1").balance,910n);
 assert.equal(l.stats().pools[0].debited,result.debit.total+600n);assert.equal(l.stats().pools[0].credited,20n);assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.stats(),l.stats());assert.deepEqual(restored.account("pool:deposits:1"),l.account("pool:deposits:1"));
 const bad=w.checkpoint();bad.events[result.eventId-1].evidence.debit.total+=1n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),config).stats(),/Claim collection replay mismatch/);
});
test("claim collection fails closed for incomplete physical mandate archive or unavailable credential",()=>{
 const {w,config}=collectionFixture(),l=new EconomicLedger(w,config);
 const e=w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:"reference.completed-service",template:"human",state:"susceptible",ranges:[{start:1n,end:2n}],reason:"reference service"}),request={policy:"reference-collection",sourceEvent:e.id,actor:0n,assent:true};
 l.moveCustody({action:"handoff",asset:{kind:"credential",id:"card"},actor:0n,recipient:1n,amount:1n},{expectedRevision:w.revision});
 assert.throws(()=>l.collectClaims(request,{expectedRevision:w.revision}),/credential not held/);
 const bad=structuredClone(config);bad.collections[0].mandateStock="missing";const other=new EconomicLedger(w,bad);
 assert.throws(()=>other.collectClaims(request,{expectedRevision:w.revision}),/Physical mandate archive/);
});

const purchasePolicy={version:1,target:3n,tenderReserve:1n,bindings:{goods:"goodsReserve",money:"tenderReserve"},motivation:{version:1,id:"reference-purchase",forces:[
 {id:"provision",metric:"goods",unit:"ratio",channel:"need",lower:1,scale:1},
 {id:"retain-tender",metric:"money",unit:"ratio",channel:"budget",lower:1,scale:1}
],activation:[{force:"provision",above:0}],tradeoff:{channelWeights:{need:1,budget:1}}}};
test("bounded motivated purchase preview and selection conserve real stock and tender",()=>{
 const {w,config}=merchantFixture(),l=new EconomicLedger(w,config);
 const candidates=[1n,2n,3n].map(q=>({id:String(q),request:{...merchantOrder(q),intent:purchasePolicy}}));
 const revision=w.revision,events=w.eventCount,p=selectPurchase(l,{candidates,expectedRevision:revision});
 assert.equal(p.selected,"3");assert.equal(w.eventCount,events);assert.equal(w.revision,revision);assert.equal(l.account("note.5.a").balance,4n);
 const result=selectPurchase(l,{candidates,expectedRevision:revision,commit:true});
 assert.equal(result.checkout.outcome,"settled");assert.equal(w.resource("world","shelf").amount,0n);assert.equal(w.resource("world","collection.0").amount,3n);assert.equal(l.account("note.5.a").balance,1n);
 assert.throws(()=>selectPurchase(l,{candidates,expectedRevision:revision}),/Stale/);
 const next=selectPurchase(l,{candidates,expectedRevision:w.revision,commit:true});
 assert.equal(next.selected,null);assert.equal(next.checkout,null);assert.equal(w.eventCount,events+1);
 const e=w.events(result.checkout.eventId-1,1)[0];assert.equal(e.evidence.intention.available,0n);assert.equal(e.evidence.intention.cost,3n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 const cp=w.checkpoint();cp.events[result.checkout.eventId-1].evidence.intention.available=2n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(cp),config).stats(),/Merchant checkout replay mismatch/);
});
test("purchase opportunities cannot bypass actual custody, seller refusal or rail conditions",()=>{
 const {w,config}=merchantFixture(),l=new EconomicLedger(w,config);
 const preview=(request)=>selectPurchase(l,{candidates:[{id:"offer",request:{...request,intent:purchasePolicy}}],expectedRevision:w.revision,commit:true});
 const before=w.eventCount,refused=preview(merchantOrder(1n,"note.5",0));
 assert.equal(refused.selected,null);assert.equal(refused.candidates[0].outcome,"refused");assert.equal(w.eventCount,before);
 l.moveCustody({action:"store",asset:{kind:"account",id:"note.5.a"},actor:0n,amount:4n,site:"locker"},{expectedRevision:w.revision});
 w.setCondition({region:"world",id:"power",value:false,reason:"outage"});
 const checkpoint=w.eventCount,cash=preview(merchantOrder(1n)),card=preview(merchantOrder(1n,"deposit.cent"));
 assert.equal(cash.selected,null);assert.equal(card.selected,null);assert.equal(w.eventCount,checkpoint);
 assert.ok(cash.candidates[0].issues.some(x=>x.reason==="physical-tender-not-held"));
 assert.ok(card.candidates[0].issues.some(x=>x.reason==="infrastructure-unavailable"));
 assert.throws(()=>l.checkout({...merchantOrder(4n),intent:purchasePolicy},{expectedRevision:w.revision}),/Purchase intent does not authorize checkout/);
 assert.equal(w.resource("world","shelf").amount,3n);
});
test("outstanding purchased delivery stocks reduce replenishment need across route",()=>{
 const {w,config}=deliveryFixture(),l=new EconomicLedger(w,config);
 const first=l.checkout(merchantOrder(1n),{expectedRevision:w.revision});
 assert.equal(first.outcome,"settled");
 const p=l.previewCheckout({...merchantOrder(3n),intent:purchasePolicy},{expectedRevision:w.revision});
 assert.equal(p.intention.available,1n);assert.equal(p.intention.eligible,false);
});

function provisioningFixture(){
 const {w,config}=deliveryFixture();
 w.defineGroup({id:"local.city.home.home-site",members:[{start:0n,end:1n},{start:2n,end:3n}]});
 w.defineGroup({id:"geography.adults",members:[{start:0n,end:2n}]});
 w.defineGroup({id:"geography.minors",members:[{start:2n,end:3n}]});
 const data={localActivity:[{version:2,city:"city",source:"synthetic",homes:["home-site"]}],regions:[{id:"home-site",demographics:{groupQuarters:0n,occupiedHousing:1n}}]};
 const h=new HouseholdIndex(w,data),ledger=new EconomicLedger(w,config);
 const binding={household:{home:"home-site",index:0n},buyer:0n,merchant:"shop",delivery:{region:"home-site",stock:"pantry.0"}};
 const requirements={version:1,source:"illustrative household requirements",unit:"lot",horizonPeriods:1n,periodTicks:24n,rates:[{age:"adult",state:"susceptible",perPeriod:2n},{age:"minor",state:"susceptible",perPeriod:1n}]};
 const {motivation,bindings,tenderReserve}=purchasePolicy,policy={motivation,bindings,tenderReserve};
 const candidates=[1n,2n,3n].map(q=>({id:String(q),request:merchantOrder(q)}));
 const plan=(overrides={})=>planHouseholdPurchase({world:w,households:h,ledger},{binding,requirements,policy,candidates,expectedRevision:w.revision,...overrides});
 return {w,config,data,h,ledger,plan,binding,requirements};
}
test("current household requirements derive from actual members and explicit delivery stock",()=>{
 const {w,config,h,ledger,plan}=provisioningFixture();
 const before=w.eventCount,rev=w.revision,p=plan();
 assert.equal(p.target,3n);assert.equal(p.shortfall,3n);assert.equal(p.rows.filter(m=>m.present).length,0);
 assert.equal(p.selection.selected,"3");assert.equal(w.eventCount,before);assert.equal(w.revision,rev);
 const completed=plan({commit:true});
 assert.equal(completed.selection.checkout.outcome,"settled");
 assert.equal(plan().shortfall,0n);assert.equal(plan().outstanding,3n);assert.equal(plan().delivered,0n);
 const event=w.events(completed.selection.checkout.eventId-1,1)[0];assert.equal(event.evidence.intention.policy.provisioning.household.index,0n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),ledger.stats());
 h.commit({action:"leave",actor:0n},{expectedRevision:w.revision});
 assert.throws(()=>plan(),/current adult household member/);
});
test("household provisioning fails closed for unknown rates and wrong stock bindings",()=>{
 const {w,plan,binding,requirements}=provisioningFixture(),before=w.eventCount;
 const unknown=plan({requirements:{...requirements,rates:requirements.rates.slice(0,1)},commit:true});
 assert.equal(unknown.complete,false);assert.equal(unknown.target,null);assert.equal(unknown.knownTarget,2n);assert.deepEqual(unknown.unresolved,[2n]);assert.equal(unknown.selection,null);assert.equal(w.eventCount,before);
 assert.throws(()=>plan({binding:{...binding,delivery:{...binding.delivery,stock:"unrelated"}}}),/exact bound household delivery stock/);
 assert.throws(()=>plan({expectedRevision:w.revision+1}),/Stale/);
 const p=plan(),bad={...p.snapshot,requirements:{...requirements,rates:[...requirements.rates,requirements.rates[0]]}};
 assert.throws(()=>deriveProvisionTarget(bad),/Invalid household requirement rate/);
});
test("explicit buyer refusal is not overwritten by modeled motivation",()=>{
 const {w,ledger}=provisioningFixture(),before=w.eventCount;
 assert.throws(()=>selectPurchase(ledger,{candidates:[{id:"no",request:{...merchantOrder(1n),buyerAssent:false,intent:purchasePolicy}}],expectedRevision:w.revision,commit:true}),/Explicit buyer refusal/);
 assert.equal(w.eventCount,before);
});

function journeyFixture({encounter=false}={}){
 const {w,config}=deliveryFixture(),s=config.settlement;
 // Buyer and seller begin at the shop; move buyer and minor home
 // before the first scheduled trip. Opening cash and stock are finite.
 s.merchants[0].collection[0].delivery.carryLimit=2n;
 w.defineGroup({id:"local.city.home.home-site",members:[{start:0n,end:1n},{start:2n,end:3n}]});
 w.defineGroup({id:"geography.adults",members:[{start:0n,end:2n}]});
 w.defineGroup({id:"geography.minors",members:[{start:2n,end:3n}]});
 w.transferRanges({expectedRevision:w.revision,from:"shop-site",to:"home-site",template:"human",state:"susceptible",ranges:[{start:0n,end:1n},{start:2n,end:3n}],reason:"fixture initial household location"});
 const data={localActivity:[{version:2,city:"city",source:"synthetic",homes:["home-site"]}],regions:[{id:"home-site",demographics:{groupQuarters:0n,occupiedHousing:1n}}]};
 const binding={household:{home:"home-site",index:0n},buyer:0n,merchant:"shop",delivery:{region:"home-site",stock:"pantry.0"}};
 const requirements={version:1,source:"synthetic recurring resource needs",unit:"lot",horizonPeriods:1n,periodTicks:8n,rates:[{age:"adult",state:"susceptible",perPeriod:1n},{age:"minor",state:"susceptible",perPeriod:1n}]};
 const {motivation,bindings,tenderReserve}=purchasePolicy,policy={motivation,bindings,tenderReserve};
 const journey={id:"food",binding,requirements,policy,tenderAccount:"note.5.a",firstAt:1n,idleTicks:4n,stepTicks:1n,maxQuantity:2n,...(encounter?{encounterWaitTicks:1n}:{})};
 if(encounter){w.defineGroup({id:"buyers",members:[{start:0n,end:1n}]});w.defineGroup({id:"sellers",members:[{start:1n,end:2n}]});}
 const make=(world=w,seed=true)=>{
  const households=new HouseholdIndex(world,data),ledger=new EconomicLedger(world,config),scheduler=new ActivationScheduler({world});
  const consumption=new HouseholdConsumption({world,households,bindings:[{id:"food",household:binding.household,delivery:binding.delivery,requirements,firstAt:8n}]});
  installHouseholdConsumption(scheduler,consumption,{seed});
  if(encounter){
   const U=1000000n,provider=merchantCheckoutProvider({world,ledger,households,householdDestinations:[{household:binding.household,delivery:binding.delivery,unit:"lot"}],templates:[1n,2n].map(quantity=>({id:"lot"+quantity,merchant:"shop",quantity,unit:"note.5",to:"note.5.b",assessment:9000,provisioning:{requirements,policy}}))});
   const rolePairs=[{requester:"buyer",responder:"seller"}],agency=installSocietalDomains(scheduler,{domains:[{version:1,id:"food",offers:[1n,2n].map(quantity=>({id:"lot"+quantity,operator:provider.id,payload:{offer:"lot"+quantity},request:{need:"food",relief:quantity*500000n},response:{need:"income",relief:U},rolePairs}))}],operators:[provider],actors:[{actor:0n,aware:true,requests:["food.lot1","food.lot2"],pressures:{food:U}},{actor:1n,aware:true,requests:[],pressures:{income:U}}]});
   installSpatialEncounters(scheduler,{sites:[{id:"shop",region:"shop-site",every:1n,ratePerTick:U,maxPairs:1n,roles:[{id:"buyer",template:"human",state:"susceptible",group:"buyers",activity:"shopping",mode:"walking"},{id:"seller",template:"human",state:"susceptible",group:"sellers",activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}],agency,seed});
  }
  installProvisioningJourneys(scheduler,{households,ledger,journeys:[journey],...(encounter?{}:{offers:({maximum})=>Array.from({length:Number(maximum)},(_,i)=>({id:String(i+1),request:merchantOrder(BigInt(i+1))}))})},{seed});
  return {ledger,scheduler,consumption,households};
 };
 return {w,config,make};
}
test("scheduled household purchase, delivery and consumption conserve finite resources over multiple periods",()=>{
 const {w,make}=journeyFixture(),a=make();
 a.scheduler.advance(8n);
 assert.equal(w.resource("home-site","pantry.0").amount,0n);assert.equal(a.ledger.account("note.5.a").balance,2n);
 const cp=w.checkpoint(),sc=a.scheduler.checkpoint(),child=MacroWorld.fromCheckpoint(cp),b=make(child,false);b.scheduler.restoreCheckpoint(sc);
 a.scheduler.advance(24n);while(!b.scheduler.advance(24n,{budget:2}).complete){}
 assert.deepEqual(child.checkpoint(),w.checkpoint());assert.deepEqual(b.ledger.stats(),a.ledger.stats());assert.deepEqual(b.consumption.verify(),a.consumption.verify());
 assert.equal(w.resource("shop-site","shelf").amount,0n);assert.equal(a.ledger.account("note.5.a").balance,1n);assert.equal(a.ledger.account("note.5.b").balance,3n);
 const sales=w.events().filter(e=>e.interactionId==="economy.merchant-checkout.v1");assert.equal(sales.length,2);
 for(const e of sales)assert.ok(e.causes.includes(e.evidence.request.journeyEvent));
 const consumed=w.events().filter(e=>e.interactionId==="household.consumption.v1").reduce((n,e)=>n+e.resources[0].debit,0n);
 assert.equal(consumed,3n);assert.ok(w.events().some(e=>e.activityId==="household.provisioning-shortfall.v1"));
});
test("blocked configured edge defers travel without creating a sale",()=>{
 const {w,make}=journeyFixture(),a=make();
 w.setCondition({region:"road",id:"passable",value:false,reason:"blocked route"});
 a.scheduler.advance(5n);assert.equal(w.locate(0n).region,"home-site");assert.equal(a.ledger.account("note.5.a").balance,4n);
 w.setCondition({region:"road",id:"passable",value:true,reason:"reopened route"});
 a.scheduler.advance(13n);assert.ok(w.events().some(e=>e.interactionId==="economy.merchant-checkout.v1"));
});

function employmentFixture(){
 const {w,config}=serviceFixture();
 w.defineResource({region:"world",id:"raw",unit:"lot",amount:3n});
 w.defineResource({region:"world",id:"product",unit:"lot",amount:0n});
 w.defineCondition({region:"world",id:"work-open",value:true});
 config.settlement.deferred.services.push({id:"paid-production",kind:"resource-flow",mechanism:"reference.paid-production",unit:"deposit.cent",rate:250n,maxTicks:12n,accrual:"automatic"});
 const l=new EconomicLedger(w,config),contract=l.agreeService({policy:"paid-production",debtor:0n,worker:1n,duration:10n,debtorAssent:true,workerAssent:true},{expectedRevision:w.revision}).eventId;
 const job={id:"work",contract,firstAt:1n,workEvery:2n,inputs:[{region:"world",id:"raw",unit:"lot",amount:1n}],outputs:[{region:"world",id:"product",unit:"lot",amount:1n}],requires:[{region:"world",id:"work-open",value:true}],payDelay:1n,retryEvery:2n,maxPayAttempts:2};
 const make=(world=w,seed=true,payment=({obligation})=>repayment(obligation.id,obligation.remaining),beforeCredited=null,onCredited=null,onPaymentAttempt=null)=>{
  const ledger=new EconomicLedger(world,config),scheduler=new ActivationScheduler({world});
  installEmployment(scheduler,{ledger,jobs:[job],payment,beforeCredited,onCredited,onPaymentAttempt},{seed});return {ledger,scheduler};
 };
 return {w,config,contract,job,make};
}
test("recurring productive work earns debt before actual wage payment and stops at finite inputs",()=>{
 const {w,contract,make}=employmentFixture(),a=make();
 a.scheduler.advance(1n);assert.equal(w.resource("world","product").amount,1n);assert.equal(a.ledger.serviceContract(contract).credited,1);assert.equal(a.ledger.account("note.5.b").balance,0n);assert.equal(a.ledger.stats().obligations.units[0].payable,250n);
 const child=MacroWorld.fromCheckpoint(w.checkpoint()),b=make(child,false);b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());
 a.scheduler.advance(12n);while(!b.scheduler.advance(12n,{budget:1}).complete){}
 assert.deepEqual(child.checkpoint(),w.checkpoint());assert.deepEqual(b.ledger.stats(),a.ledger.stats());
 assert.equal(w.resource("world","raw").amount,0n);assert.equal(w.resource("world","product").amount,3n);
 assert.equal(a.ledger.serviceContract(contract).credited,3);assert.equal(a.ledger.account("note.5.b").balance,3n);assert.equal(a.ledger.account("note.5.a").balance,1n);assert.equal(a.ledger.stats().obligations.outstanding,0);
 for(const e of w.events().filter(e=>e.interactionId==="economy.repayment.v1"))assert.ok(e.causes.includes(contract));
});
test("blocked work and declined payroll create neither fictional work nor money",()=>{
 const {w,contract,make}=employmentFixture(),a=make(w,true,()=>null);
 w.setCondition({region:"world",id:"work-open",value:false,reason:"closed workplace"});a.scheduler.advance(2n);assert.equal(a.ledger.serviceContract(contract).credited,0);
 w.setCondition({region:"world",id:"work-open",value:true,reason:"opened workplace"});a.scheduler.advance(12n);
 assert.equal(a.ledger.serviceContract(contract).credited,3);assert.equal(a.ledger.account("note.5.b").balance,0n);assert.equal(a.ledger.stats().obligations.units[0].payable,750n);
 assert.ok(!w.events().some(e=>e.interactionId==="economy.repayment.v1"));
});
test("actual insufficient wage tender leaves debt outstanding after bounded retries",()=>{
 const {w,make}=employmentFixture(),a=make(w,true,({obligation})=>repayment(obligation.id,obligation.remaining,"note.5",5n));
 a.scheduler.advance(12n);assert.equal(a.ledger.stats().obligations.outstanding,3);assert.equal(a.ledger.account("note.5.a").balance,4n);assert.equal(a.ledger.account("note.5.b").balance,0n);
 assert.equal(w.events().filter(e=>e.interactionId==="economy.repayment.v1").length,6);
});
test("recognition preflight failure leaves production uncommitted and creates no obligation",()=>{
 const {w,make,contract}=employmentFixture();
 const beforeProducts=w.events().filter(e=>e.flowId==="reference.paid-production").length;
 const raw=w.resource("world","raw").amount,product=w.resource("world","product").amount;
 const a=make(w,true,undefined,()=>{throw Error("recognition rejected before commit")});
 assert.throws(()=>a.scheduler.advance(1n),/recognition rejected before commit/);
 assert.equal(w.events().filter(e=>e.flowId==="reference.paid-production").length,beforeProducts);
 assert.equal(w.resource("world","raw").amount,raw);assert.equal(w.resource("world","product").amount,product);
 assert.equal(a.ledger.serviceContract(contract).credited,0);
 assert.equal(a.ledger.stats().obligations.outstanding,0);
});
test("post-commit credit observer failure keeps authoritative work, pay and continuation state intact",()=>{
 const {w,make,contract}=employmentFixture();
 const a=make(w,true,undefined,null,()=>{throw Error("recognition observer failed after commit")});
 assert.throws(()=>a.scheduler.advance(1n),/recognition observer failed after commit/);
 const flow=w.events().find(e=>e.flowId==="reference.paid-production");
 assert.ok(flow);assert.equal(a.ledger.serviceContract(contract).credited,1);
 assert.equal(a.ledger.stats().obligations.outstanding,1);
 const pending=a.scheduler.pendingExplicit("employment").map(t=>t.key);
 assert.ok(pending.includes("pay:work:"+flow.id));
 assert.ok(pending.some(k=>k.startsWith("work:")));
});
test("payroll refusal reasons and authoritative payment attempts are observable without changing authority",()=>{
 const {w,make,contract}=employmentFixture();
 const seen=[],a=make(w,true,()=>({debtorAssent:false,reason:"insufficient-liquidity"}),null,null,x=>seen.push(x));
 a.scheduler.advance(2n);
 assert.ok(seen.length>=1);
 assert.ok(seen.every(x=>x.outcome==="tender-declined"&&x.declaredReason==="insufficient-liquidity"&&x.actor===1n&&x.contract===contract));
 assert.equal(a.ledger.stats().obligations.outstanding,1);
 assert.equal(w.events().filter(e=>e.interactionId==="economy.repayment.v1").length,0);
 const {w:w2,make:make2}=employmentFixture();
 const attempts=[],b=make2(w2,true,undefined,null,null,x=>attempts.push(x));
 b.scheduler.advance(2n);
 assert.equal(attempts.length,1);assert.ok(["settled","partial-settlement"].includes(attempts[0].outcome));
 assert.equal(b.ledger.stats().obligations.outstanding,0);
});

function procurementFixture(){
 const {w,config}=merchantFixture(),s=config.settlement;
 w.defineCondition({region:"world",id:"supplier-open",value:true});
 s.procurement=[{id:"wholesale",merchant:"shop",supplier:{stock:"supplier",owner:{kind:"individual",id:"0"}},prices:[{unit:"note.5",perLot:1n}],requires:[{region:"world",id:"supplier-open",value:true}]}];
 const request=(q,value=9000)=>({procurement:"wholesale",quantity:q,buyerAssent:true,offer:{buyer:1n,seller:0n,purpose:"finite wholesale stock",legs:[{from:"note.5.b",to:"note.5.a",amount:q}],assessments:[{actor:0n,value,basis:"supplier evaluates offered tender"}]}});
 return {w,config,request};
}
test("actual merchant revenue funds finite wholesale inventory; no phantom stock",()=>{
 const {w,config,request}=procurementFixture(),l=new EconomicLedger(w,config),cmd=q=>l.procure(q,{expectedRevision:w.revision});
 assert.equal(cmd(request(1n)).outcome,"infeasible");assert.equal(w.resource("world","shelf").amount,3n);
 const sale=l.checkout(merchantOrder(2n),{expectedRevision:w.revision});
 assert.equal(cmd(request(2n,0)).outcome,"refused");assert.equal(w.resource("world","supplier").amount,4n);
 w.setCondition({region:"world",id:"supplier-open",value:false,reason:"closed supplier"});
 assert.equal(cmd(request(2n)).outcome,"infeasible");
 const reopen=w.setCondition({region:"world",id:"supplier-open",value:true,reason:"reopened supplier"});
 const p=cmd(request(2n));assert.equal(p.outcome,"settled");assert.equal(w.resource("world","shelf").amount,3n);assert.equal(w.resource("world","supplier").amount,2n);
 assert.equal(l.account("note.5.b").balance,0n);assert.equal(l.account("note.5.a").balance,4n);
 const event=w.events(p.eventId-1,1)[0];assert.ok(event.causes.includes(sale.eventId));assert.ok(event.causes.includes(reopen.id));assert.ok(projectOccurrence(event).effects.some(e=>e.kind==="account-posting"));
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 const bad=w.checkpoint();bad.events[p.eventId-1].evidence.supplier.amount=99n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),config).stats(),/Procurement replay mismatch/);
});
test("recurring procurement uses exact reserve, available revenue and finite supply across checkpoints",()=>{
 const {w,config,request}=procurementFixture();
 const make=(world,seed=true)=>{const ledger=new EconomicLedger(world,config),scheduler=new ActivationScheduler({world});installProcurement(scheduler,{ledger,policies:[{id:"restock",procurement:"wholesale",buyer:1n,seller:0n,account:"note.5.b",target:3n,maxQuantity:2n,firstAt:1n,every:2n}],offer:({quantity})=>request(quantity)},{seed});return {ledger,scheduler}};
 const a=make(w);a.ledger.checkout(merchantOrder(2n),{expectedRevision:w.revision});a.scheduler.advance(1n);assert.equal(w.resource("world","shelf").amount,3n);
 const child=MacroWorld.fromCheckpoint(w.checkpoint()),b=make(child,false);b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());
 for(const [world,z] of [[w,a],[child,b]]){z.ledger.checkout(merchantOrder(3n),{expectedRevision:world.revision});z.scheduler.advance(7n)}
 assert.deepEqual(child.checkpoint(),w.checkpoint());assert.equal(w.resource("world","supplier").amount,0n);assert.equal(w.resource("world","shelf").amount,2n);assert.equal(a.ledger.account("note.5.b").balance,1n);
});
test("procurement rejects overlapping inventory and wrong buyer authority",()=>{
 const {w,config,request}=procurementFixture(),l=new EconomicLedger(w,config);
 assert.throws(()=>l.procure({...request(1n),offer:{...request(1n).offer,buyer:2n}},{expectedRevision:w.revision}),/individual procurement authority/);
 config.settlement.procurement[0].supplier.stock="shelf";
 assert.throws(()=>new EconomicLedger(w,config),/Conflicting supplier inventory/);
});

function competingMerchantFixture(){
 const {w,config}=deliveryFixture(),m=config.settlement.merchants[0];
 m.collection[0].delivery.sharedFinal=true;
 const alt=structuredClone(m);alt.id="alternative";alt.stock="shelf.alt";alt.owner={kind:"individual",id:"1"};alt.collection[0].stock="collection.alt";alt.collection[0].delivery.stops[0].stock="cargo.alt";
 config.settlement.merchants.push(alt);
 for(const [region,id,amount] of [["shop-site","shelf.alt",3n],["shop-site","collection.alt",0n],["road","cargo.alt",0n]])w.defineResource({region,id,unit:"lot",amount});
 w.defineGroup({id:"local.city.home.home-site",members:[{start:0n,end:1n},{start:2n,end:3n}]});w.defineGroup({id:"geography.adults",members:[{start:0n,end:2n}]});w.defineGroup({id:"geography.minors",members:[{start:2n,end:3n}]});
 const data={localActivity:[{version:2,city:"city",source:"synthetic",homes:["home-site"]}],regions:[{id:"home-site",demographics:{groupQuarters:0n,occupiedHousing:1n}}]};
 const binding={household:{home:"home-site",index:0n},buyer:0n,merchant:"shop",delivery:{region:"home-site",stock:"pantry.0"}};
 const requirements={version:1,source:"synthetic",unit:"lot",horizonPeriods:1n,periodTicks:8n,rates:[{age:"adult",state:"susceptible",perPeriod:1n},{age:"minor",state:"susceptible",perPeriod:1n}]};
 const {motivation,bindings,tenderReserve}=purchasePolicy,policy={motivation,bindings,tenderReserve};
 return {w,config,data,binding,requirements,policy};
}
test("shared final pantry counts other merchant cargo before checkout and prevents duplicate provisioning",()=>{
 const {w,config,data,binding,requirements,policy}=competingMerchantFixture(),l=new EconomicLedger(w,config),h=new HouseholdIndex(w,data);
 l.checkout(merchantOrder(2n),{expectedRevision:w.revision});
 const q=planHouseholdPurchase({world:w,households:h,ledger:l},{binding:{...binding,merchant:"alternative"},requirements,expectedRevision:w.revision});
 assert.equal(q.available,2n);assert.equal(q.outstanding,2n);assert.equal(q.routeOutstanding,0n);assert.equal(q.shortfall,0n);
 const alternate={...merchantOrder(1n),merchant:"alternative",intent:{...purchasePolicy,target:2n}};
 assert.equal(l.previewCheckout(alternate,{expectedRevision:w.revision}).intention.eligible,false);
 assert.throws(()=>l.checkout(alternate,{expectedRevision:w.revision}),/intent does not authorize/);
 l.carryPurchase({merchant:"shop",buyer:0n,to:"road",quantity:2n},{expectedRevision:w.revision});l.carryPurchase({merchant:"shop",buyer:0n,to:"home-site",quantity:2n},{expectedRevision:w.revision});
 assert.equal(l.deliveryState("alternative",0n).reserveStocks.reduce((n,s)=>n+s.amount,0n),2n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
 config.settlement.merchants[1].collection[0].delivery.sharedFinal=false;assert.throws(()=>new EconomicLedger(w,config),/Invalid delivery stop/);
});
test("sourced stock report changes actual competing merchant departure and settlement",()=>{
 const {w,config,data,binding,requirements,policy}=competingMerchantFixture();
 // Seller reports the alternative shelf to the buyer during a real local encounter before departure.
 const experienceConfig={version:1,actors:[0n,1n],topics:[{id:"shop",region:"shop-site",stock:"shelf",unit:"lot",quantity:2n,source:"public shelf"},{id:"alternative",region:"shop-site",stock:"shelf.alt",unit:"lot",quantity:2n,source:"public shelf"}],samples:4,maxAgeTicks:40n,priorSuccess:1,priorFailure:1,reports:{weightBps:5000,maxHops:2}};
 const experience=new ExperienceLedger(w,experienceConfig),observed=experience.observe(1n,"alternative",{expectedRevision:w.revision});experience.share({from:1n,to:0n,topic:"alternative",sourceEvent:observed.event},{expectedRevision:w.revision});
 w.transferRanges({expectedRevision:w.revision,from:"shop-site",to:"home-site",template:"human",state:"susceptible",ranges:[{start:0n,end:1n},{start:2n,end:3n}],reason:"return to home"});
 const ledger=new EconomicLedger(w,config),households=new HouseholdIndex(w,data),scheduler=new ActivationScheduler({world:w}),commitments=installActivityCommitments(scheduler);
 const competition=installActivityCompetition(scheduler,{commitments,motivation:{version:1,id:"expected-availability",forces:[{id:"goods",metric:"goods",unit:"ratio",channel:"need",lower:1,scale:1}],activation:[{force:"goods",above:0}],tradeoff:{channelWeights:{need:1}}},measure:({opportunity})=>({current:{goods:{unit:"ratio",value:0}},after:{goods:{unit:"ratio",value:experience.expectation(0n,opportunity.context.merchant).probabilityBps/10000}}})});
 installProvisioningJourneys(scheduler,{ledger,households,commitments,competition,journeys:["shop","alternative"].map((merchant,i)=>({id:i?"z-alternative":"a-shop",binding:{...binding,merchant},requirements,policy,tenderAccount:"note.5.a",firstAt:1n,idleTicks:8n,stepTicks:1n,maxQuantity:2n})),offers:({journey,maximum})=>Array.from({length:Number(maximum)},(_,i)=>({id:String(i+1),request:{...merchantOrder(BigInt(i+1)),merchant:journey.binding.merchant}}))});
 scheduler.advance(1n);assert.equal(competition.decision(0n).selected,"household.provision:z-alternative");
 scheduler.advance(8n);assert.equal(w.resource("home-site","pantry.0").amount,2n);assert.equal(w.resource("shop-site","shelf.alt").amount,1n);assert.equal(w.resource("shop-site","shelf").amount,3n);assert.equal(w.events().filter(e=>e.interactionId==="economy.merchant-checkout.v1").length,1);
});

function recurringFixture(){
 const {w,config}=merchantFixture(),era=eraFixture().config.settlement;
 config.settlement.era=era.era;config.settlement.terminals=era.terminals;config.settlement.credentials=era.credentials;config.settlement.deferred={version:1,rules:[],recurring:true};
 return {w,config};
}
const recurringTerms={debtor:0n,creditor:1n,unit:"note.5",amount:2n,firstDelay:2n,every:3n,installments:3,purpose:"reference fixed expense",debtorAssent:true,creditorAssent:true};
test("recurring agreement forecasts scheduled commitments without issuing phantom debt; late claim retains original due date",()=>{
 const {w,config}=recurringFixture(),l=new EconomicLedger(w,config),agree=q=>l.agreeRecurring(q,{expectedRevision:w.revision});
 assert.throws(()=>agree({...recurringTerms,debtorAssent:false}),/agreement or assent/);
 const id=agree(recurringTerms).eventId,claim=i=>l.recognizeRecurring({agreement:id,installment:i,creditor:1n},{expectedRevision:w.revision});
 assert.equal(l.recurringExposure(id,8n).exposure,6n);assert.equal(l.stats().obligations.outstanding,0);assert.throws(()=>claim(1),/not due/);
 w.advanceLifecycle(6n);assert.throws(()=>claim(2),/next recurring installment/);
 const a=claim(1);assert.equal(a.obligation.origin.dueAt,2n);assert.equal(a.obligation.issuedAt,6n);assert.throws(()=>claim(1),/next recurring installment/);
 const b=claim(2);assert.equal(b.obligation.origin.dueAt,5n);
 const pay=l.repay(repayment(a.obligation.id,1n),{expectedRevision:w.revision});assert.equal(pay.change.applied,1n);
 assert.deepEqual(l.recurringExposure(id,8n),{agreement:id,unit:"note.5",through:8n,recognized:2,accrued:4n,outstanding:3n,unrecognizedDue:2n,scheduledThrough:6n,exposure:5n});
 assert.ok(projectOccurrence(w.events(a.eventId-1,1)[0]).effects.some(x=>x.kind==="payment-obligation"));
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).recurringExposure(id,8n),l.recurringExposure(id,8n));
 const cp=w.checkpoint();cp.events[a.eventId-1].evidence.obligation.origin.dueAt=3n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(cp),config).stats(),/Recurring installment replay mismatch/);
});
test("recurring expenses draw actual cash and leave unpaid installments; checkpoint replay preserves debts",()=>{
 const {w,config}=recurringFixture(),l=new EconomicLedger(w,config),id=l.agreeRecurring(recurringTerms,{expectedRevision:w.revision}).eventId;
 const make=(world,seed)=>{const ledger=new EconomicLedger(world,config),scheduler=new ActivationScheduler({world});installRecurringExpenses(scheduler,{ledger,agreements:[{agreement:id,retryEvery:1n,payDelay:1n,maxPayAttempts:2}],payment:({obligation})=>repayment(obligation.id,obligation.remaining,"note.5",obligation.remaining)},{seed});return {ledger,scheduler}};
 const a=make(w,true);a.scheduler.advance(5n);const child=MacroWorld.fromCheckpoint(w.checkpoint()),b=make(child,false);b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());
 a.scheduler.advance(12n);while(!b.scheduler.advance(12n,{budget:1}).complete){}
 assert.deepEqual(child.checkpoint(),w.checkpoint());assert.deepEqual(a.ledger.stats(),b.ledger.stats());assert.equal(a.ledger.account("note.5.a").balance,0n);assert.equal(a.ledger.account("note.5.b").balance,4n);assert.equal(a.ledger.recurringExposure(id,12n).outstanding,2n);assert.equal(a.ledger.obligation("recurring:"+id+":3").status,"outstanding");
});
test("retailer revenue can fund a genuine fixed expense without treating an unpaid claim as cash",()=>{
 const {w,config}=recurringFixture(),l=new EconomicLedger(w,config),id=l.agreeRecurring({...recurringTerms,debtor:1n,creditor:0n,installments:1},{expectedRevision:w.revision}).eventId;
 w.advanceLifecycle(2n);const o=l.recognizeRecurring({agreement:id,installment:1,creditor:0n},{expectedRevision:w.revision}).obligation;
 const payment={id:o.id,reduction:2n,debtorAssent:true,offer:{buyer:1n,seller:0n,purpose:"fixed expense",legs:[{from:"note.5.b",to:"note.5.a",amount:2n,method:"cash"}],assessments:[{actor:0n,value:9000,basis:"creditor accepts payment"}]}};
 assert.equal(l.repay(payment,{expectedRevision:w.revision}).outcome,"infeasible");assert.equal(l.account("note.5.b").balance,0n);
 const purchase=merchantOrder(2n);purchase.offer.legs[0].method="cash";l.checkout(purchase,{expectedRevision:w.revision});assert.equal(l.account("note.5.b").balance,2n);assert.equal(l.repay(payment,{expectedRevision:w.revision}).outcome,"settled");
 assert.equal(l.account("note.5.b").balance,0n);assert.equal(l.recurringExposure(id,8n).exposure,0n);assert.equal(w.resource("world","shelf").amount,1n);
});

function creditProcurementFixture(){
 const {w,config}=procurementFixture(),era=eraFixture().config.settlement,s=config.settlement;
 s.era=era.era;s.terminals=era.terminals;s.credentials=era.credentials;s.deferred={version:1,rules:[],recurring:true};
 s.procurement[0].credit={unit:"note.5",limit:2n,maxDelay:3n};
 const request=(quantity,creditorAssent=true)=>({procurement:"wholesale",quantity,buyer:1n,seller:0n,unit:"note.5",delay:3n,buyerAssent:true,creditorAssent});
 const repay=(id,reduction,amount=reduction)=>({id,reduction,debtorAssent:true,offer:{buyer:1n,seller:0n,purpose:"credit payment",legs:[{from:"note.5.b",to:"note.5.a",amount,method:"cash"}],assessments:[{actor:0n,value:9000,basis:"creditor accepts exact payment"}]}});
 return {w,config,request,repay};
}
test("trade credit transfers finite stock with bilateral assent and no cash creation; exposure limits reuse",()=>{
 const {w,config,request,repay}=creditProcurementFixture(),l=new EconomicLedger(w,config),issue=q=>l.creditProcure(q,{expectedRevision:w.revision});
 assert.equal(issue(request(1n,false)).outcome,"refused");assert.equal(w.resource("world","shelf").amount,3n);
 const a=issue(request(2n));assert.equal(a.outcome,"issued");assert.equal(a.obligation.origin.dueAt,3n);assert.equal(l.account("note.5.b").balance,0n);assert.equal(l.creditPosition("wholesale").outstanding,2n);assert.equal(w.resource("world","supplier").amount,2n);
 assert.equal(issue(request(1n)).outcome,"infeasible");assert.equal(w.resource("world","shelf").amount,5n);
 const sale=merchantOrder(2n);sale.offer.legs[0].method="cash";l.checkout(sale,{expectedRevision:w.revision});
 assert.throws(()=>l.repay(repay(a.obligation.id,2n,1n),{expectedRevision:w.revision}),/exact same-unit/);
 assert.equal(l.repay(repay(a.obligation.id,1n),{expectedRevision:w.revision}).change.applied,1n);
 const b=issue(request(1n));assert.equal(b.outcome,"issued");assert.equal(l.creditPosition("wholesale").outstanding,2n);assert.equal(l.account("note.5.b").balance,1n);
 assert.ok(projectOccurrence(w.events(a.eventId-1,1)[0]).effects.some(x=>x.kind==="payment-obligation"));
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.creditPosition("wholesale"),l.creditPosition("wholesale"));
 const cp=w.checkpoint();cp.events[a.eventId-1].evidence.obligation.origin.dueAt=9n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(cp),config).stats(),/Trade credit replay mismatch/);
});

test("bilateral extensions preserve original terms, remaining principal and credit capacity",()=>{
 const {w,config,request,repay}=creditProcurementFixture();config.settlement.deferred.extensions={maxExtraTicks:6n,maxAmendments:2};
 const l=new EconomicLedger(w,config),a=l.creditProcure(request(2n),{expectedRevision:w.revision}),id=a.obligation.id;
 const amend=(dueAt,creditorAssent=true)=>l.extendObligation({id,debtor:1n,creditor:0n,dueAt,debtorAssent:true,creditorAssent},{expectedRevision:w.revision});
 assert.throws(()=>amend(6n,false),/extension terms or assent/);assert.throws(()=>amend(10n),/extension terms or assent/);
 const b=amend(6n);assert.equal(b.obligation.origin.dueAt,3n);assert.equal(b.obligation.effectiveDueAt,6n);assert.equal(b.obligation.remaining,2n);assert.equal(l.creditPosition("wholesale").available,0n);
 assert.ok(projectOccurrence(w.events(b.eventId-1,1)[0]).effects.some(x=>x.action==="extension"));
 const sale=merchantOrder(2n);sale.offer.legs[0].method="cash";l.checkout(sale,{expectedRevision:w.revision});l.repay(repay(id,1n),{expectedRevision:w.revision});
 const c=amend(9n);assert.equal(c.obligation.remaining,1n);assert.equal(c.obligation.amendments,2);assert.throws(()=>amend(9n),/extension terms or assent/);
 const replay=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(replay.obligation(id),l.obligation(id));assert.deepEqual(replay.stats(),l.stats());
 const cp=w.checkpoint();cp.events[c.eventId-1].evidence.change.principal=2n;assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(cp),config).stats(),/Obligation extension replay mismatch/);
});

test("encounter-only provisioning journeys purchase, carry, consume and replenish without a direct sale",()=>{
 const {w,config,make}=journeyFixture({encounter:true}),a=make();
 a.scheduler.advance(8n);
 assert.equal(w.resource("home-site","pantry.0").amount,0n);
 assert.equal(a.ledger.account("note.5.a").balance,2n);
 const cp=w.checkpoint(),child=MacroWorld.fromCheckpoint(cp),b=make(child,false);b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());
 a.scheduler.advance(24n);while(!b.scheduler.advance(24n,{budget:2}).complete){}
 assert.deepEqual(child.checkpoint(),w.checkpoint());assert.deepEqual(b.ledger.stats(),a.ledger.stats());assert.deepEqual(b.consumption.verify(),a.consumption.verify());
 const sales=w.events().filter(e=>e.interactionId==="economy.merchant-checkout.v1"),consumed=w.events().filter(e=>e.interactionId==="household.consumption.v1");
 assert.equal(sales.reduce((n,e)=>n+e.evidence.request.quantity,0n),3n);
 assert.equal(consumed.reduce((n,e)=>n+e.resources[0].debit,0n),3n);
 assert.equal(w.resource("shop-site","shelf").amount,0n);assert.equal(a.ledger.account("note.5.a").balance,1n);
 for(const e of sales){const link=e.evidence.request.encounterExchange;assert.ok(link);assert.deepEqual(link.payload.terms.intent,e.evidence.request.intent);assert.ok(e.causes.includes(link.responseEvent));}
 assert.ok(w.events().some(e=>e.activityId==="household.provisioning-shortfall.v1"));
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),a.ledger.stats());
});
test("membership loss after encounter request blocks household acquisition before settlement",()=>{
 const {w,make}=journeyFixture({encounter:true}),a=make();let i=0;
 while(!w.events().some(e=>e.evidence?.exchange?.stage==="request"&&e.evidence.exchange.selected)){a.scheduler.advance(5n,{budget:1});assert.ok(++i<100)}
 a.households.commit({action:"leave",actor:0n},{expectedRevision:w.revision});
 a.scheduler.advance(5n);
 assert.equal(w.events().filter(e=>e.interactionId==="economy.merchant-checkout.v1").length,0);
 assert.ok(w.events().some(e=>e.evidence?.exchange?.capabilityEvidence?.outcome==="household-binding-unavailable"));
 assert.equal(a.ledger.account("note.5.a").balance,4n);
});

test("encounter purchase remains in transit during a road outage and only actual arrival enables consumption",()=>{
 const {w,config,make}=journeyFixture({encounter:true}),a=make();let i=0;
 while(!w.events().some(e=>e.interactionId==="economy.merchant-checkout.v1")){a.scheduler.advance(5n,{budget:1});assert.ok(++i<100)}
 const purchase=w.events().find(e=>e.interactionId==="economy.merchant-checkout.v1");
 w.setCondition({region:"road",id:"passable",value:false,reason:"Road blocked after purchase"});
 a.scheduler.advance(8n);
 assert.equal(w.resource("shop-site","collection.0").amount,2n);assert.equal(w.resource("home-site","pantry.0").amount,0n);
 assert.equal(w.events().filter(e=>e.interactionId==="household.consumption.v1").length,0);
 assert.ok(w.events().some(e=>e.activityId==="household.provisioning-shortfall.v1"));
 const child=MacroWorld.fromCheckpoint(w.checkpoint()),b=make(child,false);b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());
 const reopen=w.setCondition({region:"road",id:"passable",value:true,reason:"Road reopened"});child.setCondition({region:"road",id:"passable",value:true,reason:"Road reopened"});
 a.scheduler.advance(16n);while(!b.scheduler.advance(16n,{budget:1}).complete){}
 const deliveries=w.events().filter(e=>e.movementId==="economy.merchant-delivery.v1"),first=deliveries[0],last=deliveries[1];
 assert.ok(first.causes.includes(purchase.id));assert.ok(first.causes.includes(reopen.id));assert.ok(last.causes.includes(first.id));
 const consumption=w.events().find(e=>e.interactionId==="household.consumption.v1");assert.ok(consumption.causes.includes(last.id));
 assert.deepEqual(child.checkpoint(),w.checkpoint());assert.deepEqual(b.ledger.stats(),a.ledger.stats());
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),a.ledger.stats());
});
test("historical checkout rejects substituted household purchase policy even if quantity and price are unchanged",()=>{
 const {w,config,make}=journeyFixture({encounter:true}),a=make();a.scheduler.advance(8n);
 const bad=w.checkpoint(),sale=bad.events.find(e=>e.interactionId==="economy.merchant-checkout.v1");
 sale.evidence.request.intent.tenderReserve+=1n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),config).stats(),/Merchant exchange terms mismatch/);
});

function sharedAdultFixture({world,seed=true,config:existing,journeys=false}={}){
 const hh={home:"home-site",index:0n},delivery={region:"home-site",stock:"pantry"},requirements={version:1,source:"reference two adult household",unit:"lot",horizonPeriods:1n,periodTicks:8n,rates:[{age:"adult",state:"susceptible",perPeriod:1n}]};
 const {motivation,bindings,tenderReserve}=purchasePolicy,policy={motivation,bindings,tenderReserve},range=n=>[{start:n,end:n+1n}],U=1000000n;
 const w=world??new MacroWorld({id:"shared-adult-reserve",count:4n,initialState:"susceptible"});
 if(!world){
  w.partition("world",[{id:"shop-site",count:4n},{id:"road",count:0n},{id:"home-site",count:0n}]);
  w.defineGroup({id:"local.city.home.home-site",members:[{start:0n,end:2n}]});
  w.defineGroup({id:"geography.adults",members:[{start:0n,end:4n}]});
  w.defineGroup({id:"geography.minors",members:[]});
  w.defineGroup({id:"buyers",members:[{start:0n,end:2n}]});
  w.defineGroup({id:"workers",members:[{start:2n,end:4n}]});
  w.defineGroup({id:"sale-grant",members:[{start:2n,end:4n}]});
  w.defineCondition({region:"shop-site",id:"power",value:true});w.defineCondition({region:"road",id:"passable",value:true});
  for(const [region,id,amount] of [["shop-site","shelf",4n],["shop-site","collection.0",0n],["shop-site","collection.1",0n],["road","cargo.0",0n],["road","cargo.1",0n],["home-site","pantry",0n],["home-site","other-pantry",0n]])w.defineResource({region,id,unit:"lot",amount});
  if(journeys)w.transferRanges({expectedRevision:w.revision,from:"shop-site",to:"home-site",template:"human",state:"susceptible",ranges:[{start:0n,end:2n}],reason:"start at home"});
 }
 const org={kind:"organization",id:"shop-org"},unit="deposit.cent";
 const config=existing??{version:1,source:"shared adult reserve fixture",accounts:[account("a",0n,unit,4n),account("b",1n,unit,4n),{id:"receipt",owner:org,unit,opening:0n,signers:[2n,3n]},account("opening",null,unit,-8n)],settlement:{version:1,units:[{unit,form:"claim",denomination:"USD",issuer:"bank"}],terminals:[{id:"terminal",region:"shop-site",units:[unit],requires:[{region:"shop-site",id:"power",value:true}]}],credentials:[{id:"card.a",account:"a",holder:0n},{id:"card.b",account:"b",holder:1n}],acceptance:[{actor:2n,minimum:6000},{actor:3n,minimum:6000}],custody:{version:1,sites:[],initial:[]},authority:[{id:"sale",organization:"shop-org",region:"shop-site",group:"sale-grant",staffGroup:"workers",permissions:["sale"],requires:[]}],merchants:[{id:"shop",region:"shop-site",stock:"shelf",unit:"lot",owner:org,prices:[{unit,perLot:1n}],collection:[0n,1n].map(buyer=>({buyer,stock:"collection."+buyer,delivery:{carryLimit:2n,sharedFinal:true,household:hh,stops:[{region:"road",stock:"cargo."+buyer,requires:[{region:"road",id:"passable",value:true}]},{region:"home-site",stock:"pantry",requires:[{region:"road",id:"passable",value:true}]}]}}))}]}};
 const data={localActivity:[{version:2,city:"city",source:"synthetic",homes:["home-site"]}],regions:[{id:"home-site",demographics:{groupQuarters:0n,occupiedHousing:1n}}]};
 const households=new HouseholdIndex(w,data),ledger=new EconomicLedger(w,config),scheduler=new ActivationScheduler({world:w});
 const provider=merchantCheckoutProvider({world:w,ledger,households,householdDestinations:[{household:hh,delivery,unit:"lot"}],templates:[{id:"food",merchant:"shop",quantity:2n,unit,to:"receipt",assessment:9000,grant:"sale",terminal:"terminal",provisioning:{requirements,policy}}]});
 const rolePairs=[{requester:"buyer",responder:"seller"}],agency=installSocietalDomains(scheduler,{domains:[{version:1,id:"food",offers:[{id:"buy",operator:provider.id,payload:{offer:"food"},request:{need:"food",relief:U},response:{need:"income",relief:U},rolePairs}]}],operators:[provider],actors:[],cohorts:[{role:"buyer",group:"buyers",aware:true,requests:["food.buy"],pressures:{food:U}},{role:"seller",group:"workers",aware:true,requests:[],pressures:{income:U}}],cohortBudget:2});
 installSpatialEncounters(scheduler,{sites:[{id:"shop",region:"shop-site",every:1n,ratePerTick:U,maxPairs:2n,roles:[{id:"buyer",template:"human",state:"susceptible",group:"buyers",activity:"shopping",mode:"walking"},{id:"seller",template:"human",state:"susceptible",group:"workers",activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}],agency,seed});
 const binding=buyer=>({household:hh,buyer,merchant:"shop",delivery}),plan=buyer=>planHouseholdPurchase({world:w,households,ledger},{binding:binding(buyer),requirements,expectedRevision:w.revision});
 if(journeys)installProvisioningJourneys(scheduler,{households,ledger,journeys:[0n,1n].map(buyer=>({id:"food"+buyer,binding:binding(buyer),requirements,policy,tenderAccount:buyer===0n?"a":"b",firstAt:1n,idleTicks:4n,stepTicks:1n,maxQuantity:2n,encounterWaitTicks:1n}))},{seed});
 return {w,ledger,scheduler,households,config,plan,binding,requirements,policy};
}
test("two adult cohort shoppers compete for one household shortage, not for independently duplicated targets",()=>{
 const f=sharedAdultFixture(),{w,ledger:l,scheduler:s}=f;s.advance(1n);
 const requests=w.events().filter(e=>e.evidence?.exchange?.stage==="request"),responses=w.events().filter(e=>e.evidence?.exchange?.stage==="response"),sales=w.events().filter(e=>e.interactionId==="economy.merchant-checkout.v1");
 assert.equal(requests.length,2);assert.equal(requests.filter(e=>e.evidence.exchange.selected).length,2);assert.equal(responses.length,2);assert.equal(sales.length,1);
 const sale=sales[0],winner=sale.evidence.request.offer.buyer,loser=1n-winner,blocked=responses.find(e=>!e.evidence.exchange.selected);
 assert.equal(blocked.evidence.exchange.capabilityEvidence.outcome,"household-reserve-sufficient-or-unresolved");assert.ok(blocked.causes.includes(sale.id));
 assert.equal(l.account(winner===0n?"a":"b").balance,2n);assert.equal(l.account(loser===0n?"a":"b").balance,4n);assert.equal(l.account("receipt").balance,2n);
 assert.equal(f.plan(loser).shortfall,0n);assert.equal(f.plan(loser).routeOutstanding,0n);assert.equal(f.plan(winner).routeOutstanding,2n);
 assert.equal(l.deliveryState("shop",loser).reserveStocks.length,5);
 const restore=()=>new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),f.config);
 assert.deepEqual(restore().stats(),l.stats());
 assert.throws(()=>l.carryPurchase({merchant:"shop",buyer:loser,to:"road",quantity:1n},{expectedRevision:w.revision}),/insufficient purchased stock/);
 l.carryPurchase({merchant:"shop",buyer:winner,to:"road",quantity:2n},{expectedRevision:w.revision});assert.equal(f.plan(loser).available,2n);
 l.carryPurchase({merchant:"shop",buyer:winner,to:"home-site",quantity:2n},{expectedRevision:w.revision});assert.equal(f.plan(loser).available,2n);assert.equal(f.plan(loser).delivered,2n);assert.equal(f.plan(winner).routeOutstanding,0n);
 assert.deepEqual(restore().stats(),l.stats());assert.equal(w.resource("home-site","pantry").amount,2n);
 const bad=w.checkpoint();bad.events[sale.id-1].evidence.intention.stocks.pop();assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),f.config).stats(),/Merchant checkout replay mismatch/);
});
test("shared household reserve rejects conflicting pantry identities and unbound checkout",()=>{
 const f=sharedAdultFixture(),{w,config,ledger:l}=f;
 const req={merchant:"shop",quantity:1n,buyerAssent:true,grant:"sale",offer:{buyer:0n,seller:2n,purpose:"unbound purchase",legs:[{from:"a",to:"receipt",amount:1n,terminal:"terminal",credential:"card.a"}],assessments:[{actor:2n,value:9000,basis:"reference"}]}};
 assert.throws(()=>l.checkout(req,{expectedRevision:w.revision}),/matching provisioning intent/);
 const c=structuredClone(config);c.settlement.merchants[0].collection[1].delivery.stops[1].stock="other-pantry";assert.throws(()=>new EconomicLedger(w,c),/Conflicting or oversized shared household reserve/);
 // structuredClone preserves shared object identity: replace the binding
 // rather than mutating the aliased household used by both shoppers.
 const d=structuredClone(config),routes=d.settlement.merchants[0].collection;
 routes[1].delivery.household={...routes[1].delivery.household,index:1n};
 assert.equal(routes[0].delivery.household.index,0n);assert.equal(routes[1].delivery.household.index,1n);
 assert.throws(()=>new EconomicLedger(w,d),/Invalid delivery stop/);
 routes.reverse();assert.throws(()=>new EconomicLedger(w,d),/Invalid delivery stop/);
 const e=structuredClone(config);delete e.settlement.merchants[0].collection[1].delivery.household;assert.throws(()=>new EconomicLedger(w,e),/Invalid delivery stop/);
});
test("multiple household shoppers can travel independently and restore mid-journey without duplicate fulfillment",()=>{
 const f=sharedAdultFixture({journeys:true});f.scheduler.advance(2n);
 const b=sharedAdultFixture({world:MacroWorld.fromCheckpoint(f.w.checkpoint()),config:f.config,seed:false,journeys:true});b.scheduler.restoreCheckpoint(f.scheduler.checkpoint());
 f.scheduler.advance(12n);while(!b.scheduler.advance(12n,{budget:1}).complete){}
 assert.deepEqual(f.w.checkpoint(),b.w.checkpoint());assert.deepEqual(f.ledger.stats(),b.ledger.stats());
 assert.equal(f.w.resource("home-site","pantry").amount,2n);assert.equal(f.w.resource("shop-site","shelf").amount,2n);
 assert.equal(f.w.locate(0n).region,"home-site");assert.equal(f.w.locate(1n).region,"home-site");
 assert.equal(f.w.events().filter(e=>e.interactionId==="economy.merchant-checkout.v1").length,1);
});

test("shared household reserves aggregate separate merchants without counting the shared pantry twice",()=>{
 const f=sharedAdultFixture(),{w,config,households,requirements,policy}=f;
 const c=structuredClone(config),first=c.settlement.merchants[0],other=structuredClone(first);
 other.id="other-shop";other.stock="other-shelf";other.collection=[first.collection.pop()];c.settlement.merchants.push(other);
 w.defineResource({region:"shop-site",id:"other-shelf",unit:"lot",amount:4n});
 const ledger=new EconomicLedger(w,c),plan=(buyer,merchant,quantity,commit=false)=>{
  const binding={...f.binding(buyer),merchant},request={merchant,quantity,buyerAssent:true,grant:"sale",offer:{buyer,seller:2n,purpose:"reference household purchase",legs:[{from:buyer===0n?"a":"b",to:"receipt",amount:quantity,terminal:"terminal",credential:buyer===0n?"card.a":"card.b"}],assessments:[{actor:2n,value:9000,basis:"reference"}]}};
  return planHouseholdPurchase({world:w,households,ledger},{binding,requirements,policy,candidates:[{id:"buy",request}],expectedRevision:w.revision,commit});
 };
 const a=plan(0n,"shop",1n,true);assert.equal(a.selection.checkout.outcome,"settled");
 const b=plan(1n,"other-shop",2n);assert.equal(b.available,1n);assert.equal(b.shortfall,1n);assert.equal(b.selection.selected,null);
 const second=plan(1n,"other-shop",1n,true);assert.equal(second.selection.checkout.outcome,"settled");
 const event=w.events(second.selection.checkout.eventId-1,1)[0];assert.ok(event.causes.includes(a.selection.checkout.eventId));
 assert.equal(ledger.deliveryState("shop",0n).reserveStocks.length,5);
 for(const [buyer,merchant] of [[0n,"shop"],[1n,"other-shop"]])for(const to of ["road","home-site"])ledger.carryPurchase({merchant,buyer,to,quantity:1n},{expectedRevision:w.revision});
 for(const [buyer,merchant] of [[0n,"shop"],[1n,"other-shop"]]){
  const x=plan(buyer,merchant,1n);assert.equal(x.available,2n);assert.equal(x.delivered,2n);assert.equal(x.shortfall,0n);assert.equal(x.selection,null);
 }
 assert.equal(ledger.account("receipt").balance,2n);assert.equal(w.resource("home-site","pantry").amount,2n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),c).stats(),ledger.stats());
});

// ---- Authoritative payroll reconstruction (open service-obligation index) ----
const clonePlain=x=>structuredClone(x);
function runEmployment(payment,until=12n){
 const f=employmentFixture(),a=f.make(f.w,true,payment);a.scheduler.advance(until);return {...f,a};
}
const earnedAtPayment=plan=>({obligation})=>{const q=plan[String(obligation.origin.earnedAt)];return q===undefined||q===null?null:repayment(obligation.id,q)};
test("open service-obligation index is exactly the earned and unsettled set, survives replay and never scans cleared history",()=>{
 // work at 1 is paid in full, work at 3 only partially (two attempts), work at 5 never.
 const {w,config,contract,a}=runEmployment(earnedAtPayment({1:250n,3:100n,5:null}));
 const open=a.ledger.openServiceObligations(contract);
 assert.deepEqual(open.map(o=>o.origin.earnedAt),[3n,5n]);
 assert.deepEqual(open.map(o=>o.remaining),[50n,250n],"partially settled keeps its true remainder; unpaid keeps its full amount");
 assert.ok(open.every(o=>o.status==="outstanding"));
 assert.equal(a.ledger.stats().obligations.outstanding,2,"index size equals the ledger's own outstanding count");
 assert.equal(a.ledger.openObligationIndexSize(),2);
 const replay=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);
 assert.deepEqual(replay.openServiceObligations(contract),open,"the index is rebuilt exactly by journal replay");
 assert.throws(()=>a.ledger.openServiceObligations(contract+999),/Unknown service contract/);
});
test("deferred-payment open index retains only unsettled obligations regardless of cleared history",()=>{
 const d=new DeferredPayments({deferred:{extensions:null,rules:[]},terminals:[]});
 const rec=(contract,event)=>({id:"service:"+contract+":"+event,method:null,document:null,debtor:9n,creditor:1n,from:null,to:null,unit:"cent",amount:5n,issuedAt:BigInt(event),earliestAt:null,expiresAt:null,status:"outstanding",lastEvent:event,presentations:0,origin:{kind:"service",contract,event,earnedAt:BigInt(event)}});
 const N=20000;
 for(let i=1;i<=N;i++){const r=rec(7,i);d.applyIssue(r);if(i%5000!==0)d.applyRepayment({id:r.id,applied:5n,after:0n,mandateSuperseded:true},N+i)}
 d.applyIssue(rec(8,N+1));
 assert.equal(d.stats().outstanding,5,"four partial-history survivors in contract 7 plus one in contract 8");
 assert.equal(d.openIndexSize(),5,"retained index is proportional to unsettled obligations, not to the 20,000 issued");
 assert.deepEqual(d.open("service:7").map(o=>o.origin.event),[5000,10000,15000,20000]);
 assert.deepEqual(d.open("service:8").map(o=>o.origin.event),[N+1]);
 assert.deepEqual(d.open("service:9"),[]);
 d.applyRepayment({id:"service:7:5000",applied:2n,after:3n,mandateSuperseded:true},N+9);
 assert.equal(d.open("service:7")[0].remaining,3n,"partial settlement stays open with its remainder");
 d.applyRepayment({id:"service:7:5000",applied:3n,after:0n,mandateSuperseded:true},N+10);
 assert.equal(d.openIndexSize(),4);
});
test("restoration accepts legitimate outstanding obligations that have no pending payment attempt",()=>{
 const {w,contract,job,make,a}=runEmployment(earnedAtPayment({1:250n,3:100n,5:null}));
 assert.equal(a.scheduler.pendingExplicit("employment").filter(t=>t.payload.kind==="pay").length,0,"every bounded attempt has passed");
 const rows=reconstructPayroll({ledger:a.ledger,world:w,job,time:w.time});
 assert.deepEqual(rows.map(r=>[r.ledger,r.authorship,r.phase,r.required]),[["partially-settled","provider","exhausted",false],["outstanding","provider","exhausted",false]]);
 const child=MacroWorld.fromCheckpoint(w.checkpoint()),b=make(child,false);
 assert.doesNotThrow(()=>b.scheduler.restoreCheckpoint(a.scheduler.checkpoint()));
 assert.equal(b.ledger.openServiceObligations(contract).length,2);
});
test("obligations accrued by non-provider work have no payroll expectation and restore without a pending attempt",()=>{
 const {w,contract,job,make}=employmentFixture(),a=make(w,true,()=>null);
 const person=w.locate(1n);
 const manual=w.commitResourceFlow({expectedRevision:w.revision,flowId:"reference.paid-production",kind:"production",inputs:[{region:"world",id:"raw",unit:"lot",amount:1n}],outputs:[{region:"world",id:"product",unit:"lot",amount:1n}],requirements:[],
  workers:{region:"world",template:"human",state:person.state,count:1n,ranges:[{start:1n,end:2n}]},reason:"Unscheduled manual work that happens to qualify",causes:[contract],evidence:{version:1}});
 assert.equal(a.ledger.openServiceObligations(contract).length,1);
 const [row]=reconstructPayroll({ledger:a.ledger,world:w,job,time:w.time});
 assert.deepEqual([row.authorship,row.phase,row.required,row.creditRequired,row.workEvent],["other-accrual","unscheduled",false,false,manual.id]);
 assert.equal(a.scheduler.pendingExplicit("employment").filter(t=>t.payload.kind==="pay").length,0);
 const b=make(MacroWorld.fromCheckpoint(w.checkpoint()),false);
 assert.doesNotThrow(()=>b.scheduler.restoreCheckpoint(a.scheduler.checkpoint()));
});
test("coordinated and single payroll checkpoint omissions or tampering are rejected against ledger evidence",()=>{
 const {w,make}=employmentFixture(),a=make(w,true,()=>null);a.scheduler.advance(5n);
 const cp=a.scheduler.checkpoint(),pays=cp.explicit.filter(t=>t.rule==="employment"&&t.payload?.kind==="pay");
 assert.equal(pays.length,2,"work-3 second attempt and work-5 first attempt are pending");
 const restore=mutate=>{const bad=clonePlain(cp);mutate(bad);return make(MacroWorld.fromCheckpoint(w.checkpoint()),false).scheduler.restoreCheckpoint(bad)};
 assert.doesNotThrow(()=>restore(()=>{}));
 for(const victim of pays)assert.throws(()=>restore(c=>{c.explicit=c.explicit.filter(t=>t.key!==victim.key)}),/Incomplete payroll checkpoint/,"single omission of "+victim.key);
 assert.throws(()=>restore(c=>{c.explicit=c.explicit.filter(t=>!pays.some(p=>p.key===t.key))}),/Incomplete payroll checkpoint/,"all payroll attempts omitted while earned debt is outstanding");
 const wrongAttempt=pays.find(t=>t.payload.attempt===1);
 assert.throws(()=>restore(c=>{c.explicit.find(t=>t.key===wrongAttempt.key).payload.attempt=2}),/Invalid payroll checkpoint/,"attempt number inconsistent with its boundary");
 assert.throws(()=>restore(c=>{c.explicit.find(t=>t.key===wrongAttempt.key).at+=1n}),/Invalid payroll checkpoint/,"attempt time shifted off its boundary");
 assert.throws(()=>restore(c=>{c.explicit.push({...clonePlain(wrongAttempt),key:"pay:work:9999",payload:{...clonePlain(wrongAttempt.payload),event:9999}})}),/Invalid payroll checkpoint/,"payroll attempt for a nonexistent obligation");
});
test("a pending payroll attempt for a settled obligation is benign but duplicate scheduling is impossible",()=>{
 const {w,make}=employmentFixture(),a=make(w,true);a.scheduler.advance(1n);
 const cp=a.scheduler.checkpoint(),pay=cp.explicit.find(t=>t.payload?.kind==="pay");
 assert.ok(pay);assert.throws(()=>a.scheduler.schedule("employment",{key:pay.key,at:pay.at,priority:pay.priority,payload:clonePlain(pay.payload)}),/[Dd]uplicate/);
 const dup=clonePlain(cp);dup.explicit.push(clonePlain(pay));
 assert.throws(()=>make(MacroWorld.fromCheckpoint(w.checkpoint()),false).scheduler.restoreCheckpoint(dup),/Duplicate saved task/);
});
test("restoring at every budget-limited step, including mid-tick payroll boundaries, equals uninterrupted continuation",()=>{
 const ref=employmentFixture(),r=ref.make(ref.w,true,()=>null);r.scheduler.advance(12n);const final=ref.w.checkpoint();
 const {w,make}=employmentFixture(),a=make(w,true,()=>null);
 let steps=0,mid=0;
 for(;;){
  const done=a.scheduler.advance(12n,{budget:1}).complete;steps++;
  const next=a.scheduler.next();if(next&&next.kind==="activation"&&next.at===w.time&&next.rule==="employment"&&next.payload?.kind==="pay")mid++;
  const child=MacroWorld.fromCheckpoint(w.checkpoint()),b=make(child,false,()=>null);
  b.scheduler.restoreCheckpoint(a.scheduler.checkpoint());
  if(steps%4===0||done||next?.at===w.time){while(!b.scheduler.advance(12n,{budget:3}).complete){}assert.deepEqual(child.checkpoint(),final,"restored continuation at step "+steps)}
  if(done)break;
 }
 assert.ok(steps>20&&mid>0,"exercised "+steps+" restoration points including "+mid+" unexecuted payroll boundaries");
});
test("payroll phase reconstruction classifies scheduled, boundary and exhausted attempts exactly",()=>{
 const job={payDelay:2n,retryEvery:3n,maxPayAttempts:3};// attempts at 12, 15, 18 for issuedAt 10
 const p=(t,ran)=>payrollPhase(job,10n,t,ran===undefined?null:()=>ran);
 assert.throws(()=>payrollPhase(job,10n,12n),/requires execution progress at a payment boundary/,"ambiguous boundary must not be guessed");
 assert.deepEqual(p(5n),{phase:"scheduled",pending:[{attempt:1,at:12n}],required:true,creditRequired:true});
 assert.deepEqual(p(12n,false),{phase:"boundary",pending:[{attempt:1,at:12n}],required:true,creditRequired:true});
 assert.deepEqual(p(12n,true),{phase:"scheduled",pending:[{attempt:2,at:15n}],required:true,creditRequired:true});
 assert.deepEqual(p(13n),{phase:"scheduled",pending:[{attempt:2,at:15n}],required:true,creditRequired:true});
 assert.deepEqual(p(15n,false),{phase:"boundary",pending:[{attempt:2,at:15n}],required:true,creditRequired:true});
 assert.deepEqual(p(15n,true),{phase:"scheduled",pending:[{attempt:3,at:18n}],required:true,creditRequired:true});
 assert.deepEqual(p(18n,false),{phase:"boundary",pending:[{attempt:3,at:18n}],required:true,creditRequired:true},"unexecuted final attempt is required, not ambiguous");
 assert.deepEqual(p(18n,true),{phase:"exhausted",pending:[],required:false,creditRequired:false},"executed final attempt needs neither task nor credit");
 assert.deepEqual(p(19n),{phase:"exhausted",pending:[],required:false,creditRequired:false});
});
test("scheduler execution progress makes same-tick payroll attempt omission and duplication unrepresentable",()=>{
 const {w,make}=employmentFixture(),a=make(w,true,()=>null);
 let pendingFinal=null,executedFinal=null,multiTick=false,dueFinalCount=0,ranFinalCount=0;
 for(let step=0;step<200;step++){
  const time=a.scheduler.time;
  const duePay=a.scheduler.pendingExplicit("employment").filter(t=>t.payload?.kind==="pay"&&t.at===time);
  if(duePay.length>=2){
   const cp=a.scheduler.checkpoint(),worldCp=w.checkpoint(),child=MacroWorld.fromCheckpoint(worldCp),b=make(child,false,()=>null);
   b.scheduler.restoreCheckpoint(cp);assert.deepEqual(b.scheduler.checkpoint(),cp);multiTick=true;
  }
  const finals=duePay.filter(t=>t.payload.attempt===t.payload.config.maxPayAttempts);
  dueFinalCount+=finals.length;
  for(const t of finals)if(!pendingFinal&&!a.scheduler.hasExecuted(t.rule,t.key,t.at,t.priority)&&a.scheduler.pendingExplicit("employment").some(x=>x.key===t.key&&x.at===t.at))
   pendingFinal={world:w.checkpoint(),scheduler:a.scheduler.checkpoint(),task:clonePlain(t)};
  const r=a.scheduler.advance(12n,{budget:1});
  const progress=a.scheduler.executionProgress();
  for(const t of finals){
   const ran=progress.executed.some(e=>e.rule===t.rule&&e.key===t.key&&e.priority===t.priority&&e.at===t.at);
   if(ran)ranFinalCount++;
   if(!pendingFinal&&!ran&&a.scheduler.pendingExplicit("employment").some(x=>x.key===t.key&&x.at===t.at))
    pendingFinal={world:w.checkpoint(),scheduler:a.scheduler.checkpoint(),task:clonePlain(t)};
   if(!executedFinal&&ran)
    executedFinal={world:w.checkpoint(),scheduler:a.scheduler.checkpoint(),task:clonePlain(t)};
  }
  if(r.complete)break;
 }
 assert.ok(pendingFinal&&executedFinal,"fixture exercised unexecuted and executed final attempts: due="+dueFinalCount+" ran="+ranFinalCount+" pending="+!!pendingFinal+" executed="+!!executedFinal);
 assert.ok(multiTick,"fixture included multiple same-tick payroll attempts");
 const restore=which=>{
  const child=MacroWorld.fromCheckpoint(which.world),b=make(child,false,()=>null);
  b.scheduler.restoreCheckpoint(which.scheduler);return {child,b};
 };
 const legitPending=restore(pendingFinal);assert.deepEqual(legitPending.b.scheduler.checkpoint(),pendingFinal.scheduler);
 const omitted=clonePlain(pendingFinal);omitted.scheduler.explicit=omitted.scheduler.explicit.filter(t=>!(t.rule==="employment"&&t.key===pendingFinal.task.key&&t.at===pendingFinal.task.at));
 assert.throws(()=>make(MacroWorld.fromCheckpoint(pendingFinal.world),false,()=>null).scheduler.restoreCheckpoint(omitted.scheduler),/Incomplete payroll checkpoint/,"omitted unexecuted final attempt is rejected");
 const legitDone=restore(executedFinal);assert.deepEqual(legitDone.b.scheduler.checkpoint(),executedFinal.scheduler);
 const repeated=clonePlain(executedFinal);repeated.scheduler.explicit.push(clonePlain(executedFinal.task));
 assert.throws(()=>make(MacroWorld.fromCheckpoint(executedFinal.world),false,()=>null).scheduler.restoreCheckpoint(repeated.scheduler),/Invalid payroll checkpoint/,"repeated executed final attempt is rejected");
 // Repeated restoration across successive mid-run checkpoints continues exactly.
 const ref=employmentFixture(),refRun=ref.make(ref.w,true,()=>null);refRun.scheduler.advance(12n);
 let current=legitPending.b,child=legitPending.child;
 for(let i=0;i<4;i++){
  const r=current.scheduler.advance(12n,{budget:2});
  const nextWorld=child.checkpoint(),nextChild=MacroWorld.fromCheckpoint(nextWorld),next=make(nextChild,false,()=>null);
  next.scheduler.restoreCheckpoint(current.scheduler.checkpoint());
  assert.deepEqual(next.scheduler.checkpoint(),current.scheduler.checkpoint(),"restored checkpoint "+i);
  current=next;child=nextChild;
  if(r.complete)break;
 }
 while(!current.scheduler.advance(12n,{budget:3}).complete){}
 assert.deepEqual(child.checkpoint(),ref.w.checkpoint(),"restored continuation equals uninterrupted");
});
