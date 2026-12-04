import test from "node:test";
import assert from "node:assert/strict";
import {createTown,townSummary} from "./heterogeneous-town.mjs";
import {createProvisioningStrain} from "./provisioning-strain-reference.mjs";
import {compileTemporal} from "./model-temporal.mjs";
import {projectOccurrence} from "./history-model.mjs";
function sync(s,budget=128){let r;do{r=s.sync({budget})}while(!r.complete)}
test("actual town provisioning occurrences drive persistent state without adding invented events",()=>{
 const town=createTown({controls:{households:8,days:4,connected:true,freight:true,financial:true},consumptionExecution:"compiled"});
 const {world:w,scheduler}=town,state=createProvisioningStrain(w);
 scheduler.advance(48n);sync(state,37);
 const first=state.checkpoint();
 scheduler.advance(96n);const worldBefore=w.checkpoint();sync(state,17);
 const n=Number(w.total),dense=Array.from({length:n},()=>({value:0n,at:0n,event:null})),op=compileTemporal({version:1,id:"reference.strain-recovery",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"48"});
 let shortfalls=0,consumption=0;
 for(const e of w.events()){
  const isShort=e.activityId==="household.provisioning-shortfall.v1",isConsumption=e.interactionId==="household.consumption.v1";
  if(!isShort&&!isConsumption)continue;if(isShort)shortfalls++;else consumption++;
  for(const role of projectOccurrence(e).roles.filter(r=>r.key.startsWith(isShort?"assessed":"participant:consumer.")))for(const r of role.ranges)for(let a=r.start;a<r.end;a++){
   const prior=dense[Number(a)],anchor={value:prior.value,at:prior.at},next=isShort?op.impulse(anchor,e.at,250000n):op.reinforcement(anchor,e.at,-200000n);
   if(next.at!==anchor.at||next.value!==anchor.value)dense[Number(a)]={...next,event:e.id};
  }
 }
 assert.ok(shortfalls>0&&consumption>0);assert.ok(state.stats().traceEvents>0);
 for(let a=0;a<n;a++){
  const r=state.measure("strain",[{start:BigInt(a),end:BigInt(a+1)}]).segments[0],expected=dense[a];
  assert.equal(r.value,op.at({value:expected.value,at:expected.at},w.time));assert.deepEqual(r.anchor,expected);
  for(const h of state.history(BigInt(a)).rows)assert.ok(["household.provisioning-shortfall.v1","household.consumption.v1"].includes(h.mechanism));
 }
 assert.deepEqual(w.checkpoint(),worldBefore);assert.ok(Object.values(townSummary(town).checks).every(Boolean));
 const restore=createTown({checkpoint:town.checkpoint()}),replay=createProvisioningStrain(restore.world);sync(replay,11);replay.verifyCheckpoint(state.checkpoint());
 assert.deepEqual(replay.measure("strain",[{start:0n,end:w.total}]),state.measure("strain",[{start:0n,end:w.total}]));
 assert.throws(()=>replay.verifyCheckpoint(first),/Incompatible/);
});
