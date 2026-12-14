import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveCorpus} from "./shared-corpus.mjs";
import {createAgencyTown} from "./town-agency.mjs";
import {townSummary} from "./heterogeneous-town.mjs";
const corpus=resolveCorpus(JSON.parse(readFileSync(new URL("./corpus/cogr-source.v1.json",import.meta.url))));
const options={restEvery:24n};
const town=(checkpoint=null)=>createAgencyTown({corpus,dailyLife:options,checkpoint,controls:{households:4,days:4},informationValuation:{inspection:650000n}});
function pair(a,b,at){a.scheduler.advance(at);for(let n=0;n<50000;n++){if(b.scheduler.advance(at,{budget:1}).complete){assert.deepEqual(b.checkpoint(),a.checkpoint());return}}assert.fail("Town did not settle");}
function fixture(){
 const t=town();
 for(let at=1n;at<24n;at++){
  t.scheduler.advance(at);
  for(const task of t.scheduler.pendingExplicit("household.provision")){
   if(task.payload.mode!=="back")continue;
   const {buyer,merchant,delivery}=task.payload.config.binding,s=t.ledger.deliveryState(merchant,buyer);
   if(s.stocks.length!==2||s.stocks[0].amount===0n||s.location!==s.stocks[0].region)continue;
   const checkout=t.world.events().find(e=>e.id===s.stocks[0].lastEvent);
   assert.equal(checkout.interactionId,"economy.merchant-checkout.v1");
   return {t,actor:buyer,merchant,home:delivery.region,task,checkout,amount:s.stocks[0].amount};
  }
 }
 assert.fail("Expected ordinary purchased stock awaiting delivery");
}
function closure(t,f,value){return t.world.setCondition({region:f.home,id:"route-open",value,reason:"External approach change"});}
const state=(t,f)=>t.ledger.deliveryState(f.merchant,f.actor);
const effort=(t,f)=>t.ledger.effortState(f.actor).available;
const pending=(t,f)=>t.scheduler.pendingExplicit("household.provision").find(x=>x.key===f.task.key);
const blocked=(t,f)=>t.world.entityHistory(f.actor).filter(e=>e.activityId==="household.return-blocked.v1"&&e.evidence.merchant===f.merchant);
const deliveries=(t,f)=>t.world.entityHistory(f.actor).filter(e=>e.movementId==="economy.merchant-delivery.v1"&&e.evidence.request.merchant===f.merchant);
function strand(){
 const f=fixture(),a=f.t,initial=state(a,f),balance=a.ledger.account("cash."+f.actor).balance,energy=effort(a,f),closed=closure(a,f,false);
 const b=town(a.checkpoint());pair(a,b,f.task.at);
 assert.equal(blocked(a,f).length,1);const e=blocked(a,f)[0];assert.ok(e.causes.includes(closed.id));assert.ok(e.causes.includes(f.checkout.id));
 assert.equal(a.commitments.owner(f.actor),null);assert.equal(effort(a,f),energy);
 assert.deepEqual(state(a,f),initial);assert.equal(a.ledger.account("cash."+f.actor).balance,balance);
 assert.equal(pending(a,f).payload.mode,"recover");assert.equal(pending(a,f).payload.last,e.id);
 assert.equal(pending(a,f).at,e.at+4n);
 return {...f,b,balance,energy};
}

test("stranded provisioning preserves paid cargo and releases the buyer without a phantom delivery",()=>{
 const f=strand(),a=f.t,b=f.b;
 assert.ok(a.agency.concerns.concerns(f.actor).some(r=>r.cue.edge==="return."+f.home&&r.source===blocked(a,f)[0].id));
 assert.equal(a.agency.routeExpectation(f.actor,"return"),5000);
 pair(a,b,a.world.time+1n);
 assert.equal(state(a,f).stocks[0].amount,f.amount);
 assert.equal(deliveries(a,f).length,0);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("a reopened road allows ranked delivery of the original purchase with one actual leg and causal decision",()=>{
 const f=strand(),a=f.t,b=f.b,prior=a.agency.routeExpectation(f.actor,"return"),start=a.world.time;
 closure(a,f,true);closure(b,f,true);assert.equal(a.agency.routeExpectation(f.actor,"return"),prior);
 let delivered,energy;
 for(let at=start+1n;at<=start+32n;at++){
  energy=effort(a,f);pair(a,b,at);delivered=deliveries(a,f)[0];if(delivered)break;
 }
 assert.ok(delivered,"expected ranked cargo recovery");assert.equal(delivered.to,f.home);
 const r=delivered.evidence.request,context=r.returnContext;
 assert.equal(r.quantity,f.amount);assert.ok(context);
 assert.ok(delivered.causes.includes(context.blocked));assert.ok(delivered.causes.includes(context.decision));assert.ok(delivered.causes.includes(f.checkout.id));
 const d=a.world.events(context.decision-1,1)[0].evidence.cognitiveChoice;
 assert.equal(d.actor,f.actor);assert.equal(d.decision.selected,"household.provision:"+f.task.key+":recover");
 assert.equal(d.decision.candidates.find(c=>c.id===d.decision.selected).costs.effort,1n);
 assert.equal(effort(a,f),energy-1n);assert.equal(state(a,f).stocks[0].amount,0n);
 assert.equal(a.ledger.account("cash."+f.actor).balance,f.balance);
 assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});

test("a forged cargo recovery witness cannot move paid stock",()=>{
 const f=strand(),a=f.t,cp=a.checkpoint();
 cp.scheduler.explicit.find(x=>x.rule==="household.provision"&&x.key===f.task.key).payload.last=f.checkout.id;
 const b=town(cp);
 assert.throws(()=>b.scheduler.advance(pending(a,f).at),/provisioning return witness/);
 assert.equal(state(b,f).stocks[0].amount,f.amount);assert.equal(deliveries(b,f).length,0);
});

test("an otherwise valid cargo transfer cannot be attributed to an unrelated decision",()=>{
 const f=strand(),a=f.t;
 closure(a,f,true);
 const block=blocked(a,f)[0],opening=a.ledger.deliveryState(f.merchant,f.actor);
 assert.throws(()=>a.ledger.carryPurchase({merchant:f.merchant,buyer:f.actor,to:f.home,quantity:f.amount,returnContext:{blocked:block.id,decision:a.world.eventCount}},{expectedRevision:a.world.revision}),/ranked cargo return/);
 assert.deepEqual(state(a,f),opening);assert.equal(deliveries(a,f).length,0);
});
