import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {ResourceRenewal,installResourceRenewal,renewalAmount} from "./resource-renewal.mjs";
const policy={id:"growth",stock:{region:"world",id:"reserve",unit:"lot"},boundary:"fixture.external-input",capacity:12n,growthNumerator:2n,growthDenominator:1n,maxPerStep:2n,budget:null,first:1n,period:2n,priority:-2,requirements:[{region:"world",id:"favorable",value:true}]};
function fixture({amount=6n,overrides={},world=null,seed=true}={}){
 const w=world??new MacroWorld({id:"renewal-fixture",count:1n});
 if(!world){
  w.defineResource({region:"world",id:"reserve",unit:"lot",amount});
  w.defineResource({region:"world",id:"sink",unit:"lot",amount:0n});
  w.defineCondition({region:"world",id:"favorable",value:true});
 }
 const p={...policy,...overrides},scheduler=new ActivationScheduler({world:w}),renewal=installResourceRenewal(scheduler,{policies:[p],seed});
 const harvest=quantity=>w.commitResourceFlow({expectedRevision:w.revision,flowId:"harvest",kind:"production",inputs:[{region:"world",id:"reserve",unit:"lot",amount:quantity}],outputs:[{region:"world",id:"sink",unit:"lot",amount:quantity}],reason:"fixture extraction"});
 return {w,p,scheduler,renewal,harvest};
}
const advance=(f,t,budget)=>{while(!f.scheduler.advance(t,budget===undefined?{}:{budget}).complete){}};
test("renewal is stock-dependent, quantized and capped without hidden resurrection",()=>{
 const p=policy;
 assert.equal(renewalAmount(p,0n,0n),0n);assert.equal(renewalAmount(p,12n,0n),0n);assert.equal(renewalAmount(p,13n,0n),0n);
 assert.equal(renewalAmount(p,1n,0n),1n);assert.equal(renewalAmount(p,6n,0n),2n);assert.equal(renewalAmount(p,11n,0n),1n);
 assert.equal(renewalAmount({...p,budget:3n},6n,2n),1n);assert.equal(renewalAmount({...p,budget:3n},6n,3n),0n);
 const f=fixture({amount:0n});advance(f,9n);assert.equal(f.w.resource("world","reserve").amount,0n);assert.equal(f.w.eventCount,0);
 assert.throws(()=>fixture({overrides:{growthDenominator:0n}}),/Invalid renewal policy/);
});
test("environmental budget is cumulative across depletion, outage and checkpoint restore",()=>{
 const overrides={budget:3n},f=fixture({overrides});
 advance(f,1n);assert.equal(f.w.resource("world","reserve").amount,8n);assert.equal(f.renewal.state("growth").issued,2n);
 const first=f.w.events()[0];assert.equal(first.boundary,policy.boundary);assert.equal(first.evidence.issuedBefore,0n);
 assert.equal(f.renewal.execute("growth").event,null); // no duplicate same tick
 const h=f.harvest(4n);
 f.w.setCondition({region:"world",id:"favorable",value:false,reason:"fixture drought"});advance(f,3n);
 assert.equal(f.renewal.state("growth").issued,2n);
 f.w.setCondition({region:"world",id:"favorable",value:true,reason:"fixture recovery"});
 const copy=fixture({overrides,world:MacroWorld.fromCheckpoint(f.w.checkpoint()),seed:false});copy.scheduler.restoreCheckpoint(f.scheduler.checkpoint());
 advance(f,5n);advance(copy,5n,1);
 const growth=f.w.events().filter(e=>e.flowId==="growth");
 assert.deepEqual(growth.map(e=>e.at),[1n,5n]);assert.ok(growth[1].causes.includes(first.id)&&growth[1].causes.includes(h.id));
 assert.equal(f.renewal.state("growth").issued,3n);assert.equal(f.w.resource("world","reserve").amount,5n);
 advance(f,11n);advance(copy,11n,1);
 assert.equal(f.renewal.state("growth").issued,3n);assert.deepEqual(f.w.checkpoint(),copy.w.checkpoint());assert.deepEqual(f.scheduler.checkpoint(),copy.scheduler.checkpoint());
 assert.equal(f.w.resource("world","reserve").amount+f.w.resource("world","sink").amount,9n);
 const incompatible=fixture({overrides:{budget:4n},world:MacroWorld.fromCheckpoint(f.w.checkpoint()),seed:false});
 assert.throws(()=>incompatible.scheduler.restoreCheckpoint(f.scheduler.checkpoint()),/Incompatible renewal checkpoint/);
 const forged=f.w.checkpoint();forged.events[growth[1].id-1].evidence.issuedBefore=0n;
 const restored=MacroWorld.fromCheckpoint(forged);
 assert.throws(()=>new ResourceRenewal(restored,[{...policy,...overrides}]).state("growth"),/Renewal replay mismatch/);
});
test("unlimited cumulative boundary still respects each rate, carrying capacity and independent stock history",()=>{
 const f=fixture({amount:11n});
 advance(f,1n);assert.equal(f.w.resource("world","reserve").amount,12n);assert.equal(f.renewal.state("growth").issued,1n);
 advance(f,3n);assert.equal(f.renewal.state("growth").issued,1n);
 f.harvest(12n);advance(f,9n);assert.equal(f.w.resource("world","reserve").amount,0n);
 assert.equal(f.renewal.state("growth").issued,1n);
 assert.throws(()=>new ResourceRenewal(f.w,[policy,{...policy,id:"duplicate"}]),/Duplicate renewal flow or stock/);
});
