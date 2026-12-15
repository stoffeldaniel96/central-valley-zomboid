import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {HouseholdIndex} from "./households.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {HouseholdConsumption,installHouseholdConsumption,allocateConsumption,normalizeConsumption} from "./household-consumption.mjs";
const binding={id:"home-food",household:{home:"home",index:0n},delivery:{region:"home",stock:"pantry"},firstAt:2n,requirements:{version:1,source:"synthetic reference",unit:"lot",horizonPeriods:3n,periodTicks:2n,rates:[{age:"adult",state:"susceptible",perPeriod:2n},{age:"minor",state:"susceptible",perPeriod:1n}]}};
function fixture(amount=4n){
 const w=new MacroWorld({id:"consumption",count:4n,initialState:"susceptible"});
 w.partition("world",[{id:"home",count:4n},{id:"away",count:0n}]);
 w.defineGroup({id:"local.city.home.home",members:[{start:0n,end:4n}]});
 w.defineGroup({id:"geography.adults",members:[{start:0n,end:2n}]});
 w.defineGroup({id:"geography.minors",members:[{start:2n,end:4n}]});
 w.defineResource({region:"home",id:"pantry",unit:"lot",amount});
 const data={localActivity:[{version:2,city:"city",source:"synthetic",homes:["home"]}],regions:[{id:"home",demographics:{groupQuarters:0n,occupiedHousing:1n}}]};
 const provider=(world=w,trackNeeds=false)=>new HouseholdConsumption({world,households:new HouseholdIndex(world,data),bindings:[binding],trackNeeds});
 return {w,provider};
}
test("finite delivered stock, exact consumers, shortage and replay",()=>{
 const {w,provider}=fixture(),p=provider();
 w.advanceLifecycle(2n);const before=w.eventCount,preview=p.preview(binding.id,{expectedRevision:w.revision});
 assert.equal(preview.plan.demand,6n);assert.equal(preview.plan.consumed,4n);assert.deepEqual(preview.plan.rows.map(m=>m.allocated),[1n,1n,1n,1n]);assert.equal(w.eventCount,before);
 const result=p.consume(binding.id,{expectedRevision:w.revision});assert.equal(w.resource("home","pantry").amount,0n);assert.equal(result.events.length,2);
 const [meal,shortage]=w.events(before);assert.equal(meal.kind,"interaction");assert.equal(shortage.assessment,true);assert.equal(shortage.count,2n);
 assert.throws(()=>p.consume(binding.id,{expectedRevision:w.revision}),/Duplicate/);
 assert.deepEqual(provider(MacroWorld.fromCheckpoint(w.checkpoint())).verify(),p.verify());
 const bad=w.checkpoint();bad.events[before].evidence.plan.rows[0].allocated=99n;
 assert.throws(()=>provider(MacroWorld.fromCheckpoint(bad)).verify(),/Consumption plan replay mismatch/);
});
test("absent members do not consume household stock; unknown present rates fail closed",()=>{
 const {w,provider}=fixture(10n);
 w.transferRanges({expectedRevision:w.revision,from:"home",to:"away",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"leaves home"});
 w.advanceLifecycle(2n);const result=provider().consume(binding.id,{expectedRevision:w.revision});
 assert.equal(result.plan.demand,4n);assert.equal(result.plan.rows[0].allocated,0n);assert.equal(w.resource("home","pantry").amount,6n);
 const b=normalizeConsumption({...binding,requirements:{...binding.requirements,rates:binding.requirements.rates.slice(0,1)}});
 const unknown=allocateConsumption(b,[{ordinal:2n,age:"minor",state:"susceptible",region:"home"}],w.resourceBefore("home","pantry"));
 assert.equal(unknown.complete,false);assert.equal(unknown.consumed,0n);
});
test("recurring explicit activations survive bounded advances and checkpoint restore",()=>{
 const {w,provider}=fixture(6n),s=new ActivationScheduler({world:w}),p=provider();installHouseholdConsumption(s,p);
 while(!s.advance(2n,{budget:1}).complete){}
 assert.equal(w.resource("home","pantry").amount,0n);
 const wc=w.checkpoint(),sc=s.checkpoint(),child=MacroWorld.fromCheckpoint(wc),cs=new ActivationScheduler({world:child}),cp=provider(child);
 installHouseholdConsumption(cs,cp,{seed:false});cs.restoreCheckpoint(sc);
 s.advance(6n);while(!cs.advance(6n,{budget:1}).complete){}
 assert.deepEqual(child.checkpoint(),w.checkpoint());assert.deepEqual(cp.verify(),p.verify());
 assert.equal(w.events().filter(e=>e.activityId==="household.provisioning-shortfall.v1").length,2);
});

test("verified household food plans project persistent exact-person unmet needs without counting absence or duplicated batch steps",()=>{
 const {w,provider}=fixture(4n),p=provider(w,true);
 w.advanceLifecycle(2n);const first=p.consume(binding.id,{expectedRevision:w.revision}),end=first.events.at(-1);
 assert.deepEqual(p.needState(0n),{event:end,at:2n,observedPeriods:1n,required:2n,allocated:1n,shortfall:1n,shortfallStreak:1n,lastRequired:2n,lastAllocated:1n});
 assert.equal(p.needState(0n,{before:end}).observedPeriods,0n);
 assert.equal(p.needState(2n).shortfall,0n);
 w.transferRanges({expectedRevision:w.revision,from:"home",to:"away",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Absent for next meal"});
 w.advanceLifecycle(4n);p.consume(binding.id,{expectedRevision:w.revision});
 assert.equal(p.needState(0n).event,end);assert.equal(p.needState(0n).shortfallStreak,1n);
 assert.equal(p.needState(1n).shortfallStreak,2n);
 w.transferRanges({expectedRevision:w.revision,from:"away",to:"home",template:"human",state:"susceptible",ranges:[{start:0n,end:1n}],reason:"Returns for meal"});
 w.advanceLifecycle(6n);p.consume(binding.id,{expectedRevision:w.revision});
 const before=w.checkpoint(),restored=provider(MacroWorld.fromCheckpoint(before),true);
 assert.equal(p.needState(0n).observedPeriods,2n);assert.equal(p.needState(0n).shortfall,3n);
 assert.equal(p.needState(0n).shortfallStreak,2n);
 assert.deepEqual(restored.needState(0n),p.needState(0n));assert.deepEqual(restored.needState(1n),p.needState(1n));
 assert.deepEqual(w.checkpoint(),before);
});
