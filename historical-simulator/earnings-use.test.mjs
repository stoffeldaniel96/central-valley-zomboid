import test from "node:test";
import assert from "node:assert/strict";
import {earningsUseQuantity,earningsContinuation} from "./earnings-use.mjs";
test("prospective earnings fund only additional affordable bounded household provisioning",()=>{
 const q=over=>earningsUseQuantity({shortfall:2n,maximum:2n,carryLimit:2n,cash:3n,rate:3n,price:2n,...over});
 assert.equal(q({}),2n);
 assert.equal(q({cash:4n}),0n);
 assert.equal(q({rate:0n}),0n);
 assert.equal(q({cash:0n,rate:1n}),0n);
 assert.equal(q({cash:0n,rate:3n,carryLimit:1n}),1n);
 assert.equal(q({shortfall:0n}),0n);
});
test("the wage-funded checkout keeps pickup, travel effort and deposit conditional and distinct",()=>{
 const a=earningsContinuation({quantity:2n,price:3n,paidAt:31n,encounter:36n,stepTicks:1n,successBps:7500,
  storageRoute:{travelTicks:2n,travelEffort:2n,successBps:8500}});
 assert.deepEqual(a.map(x=>x.duration),[6n,1n,2n,1n]);
 assert.deepEqual(a[0],{duration:6n,minimum:{cash:6n},delta:{cash:-6n,cargo:2n},successBps:7500});
 assert.deepEqual(a[1].delta,{cargo:-2n,heldCargo:2n});
 assert.deepEqual(a[2].delta,{effort:-2n,atHome:1n});
 assert.deepEqual(a[3].delta,{heldCargo:-2n,food:2n});
});
