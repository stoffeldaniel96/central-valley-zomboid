import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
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
