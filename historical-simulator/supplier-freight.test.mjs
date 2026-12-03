import test from "node:test";
import assert from "node:assert/strict";
import {createTown,townSummary,runTown,townLayout} from "./heterogeneous-town.mjs";
import {supplierFreightMechanism} from "./supplier-freight.mjs";
const controls={households:8,days:7,connected:true,freight:true};
function setup(){const a=createTown({controls});a.world.setCondition({region:"market-west",id:"supply-packer",value:false,reason:"Test local wholesale unavailable"});return a}
const freight=e=>e.movementId===supplierFreightMechanism;
test("supplier owned cargo physically moves before any distant sale",()=>{
 const a=setup();a.scheduler.advance(35n);const moves=a.world.events().filter(freight);assert.equal(moves.length,1);assert.equal(moves[0].to,"crossing");assert.ok(moves[0].evidence.quantity>0n);assert.equal(townSummary(a).freight.sold,0n);assert.ok(townSummary(a).freight.cargo>0n);
 a.scheduler.advance(41n);const s=townSummary(a);assert.ok(s.freight.sold>0n);assert.equal(s.freight.cargo,0n);assert.ok(Object.values(s.checks).every(Boolean));
 const sale=a.world.events().find(e=>e.evidence?.request?.procurement==="grocer-packer-freight"&&e.evidence.outcome==="settled");assert.equal(sale.region,"market-east");assert.ok(sale.at>moves[0].at);
});
test("corridor closure strands titled cargo without sale and replay resumes after reopening",()=>{
 const a=setup();a.scheduler.advance(35n);a.world.setCondition({region:"crossing",id:"open",value:false,reason:"Test mid-transit closure"});const cp=a.checkpoint(),b=createTown({checkpoint:cp});
 a.scheduler.advance(39n);b.scheduler.advance(39n);assert.deepEqual(a.checkpoint(),b.checkpoint());assert.ok(townSummary(a).freight.cargo>0n);assert.equal(townSummary(a).freight.sold,0n);
 for(const p of [a,b])p.world.setCondition({region:"crossing",id:"open",value:true,reason:"Test corridor reopening"});a.scheduler.advance(72n);for(let i=0;i<1000&&b.scheduler.time<72n;i++)b.scheduler.advance(72n,{budget:7});b.scheduler.advance(72n);
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.ok(townSummary(a).freight.sold>0n);assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
test("freight mode is opt-in and conserves normal and corridor-disrupted town",()=>{
 assert.throws(()=>townLayout({freight:true}),/controls/);
 for(const corridorDisruption of [false,true]){const {final}=runTown({controls:{...controls,households:32},corridorDisruption});assert.ok(Object.values(final.checks).every(Boolean));assert.ok(final.freight.movements>0)}
});

test("unavailable destination sale returns the exact unsold stock to the same owner",()=>{
 const a=setup();a.scheduler.advance(35n);
 const carrier=a.layout.employers[1].actor,quantity=townSummary(a).freight.cargo,opening=a.ledger.account("cash."+carrier).balance;
 assert.ok(quantity>0n);
 a.world.setCondition({region:"market-east",id:"freight-sale-open",value:false,reason:"Test destination unavailable"});
 a.scheduler.advance(39n);
 const s=townSummary(a);
 assert.equal(s.freight.sold,0n);assert.equal(s.freight.cargo,0n);
 assert.equal(a.world.resource("market-west","supply.packer").amount,quantity);
 assert.equal(a.ledger.account("cash."+carrier).balance,opening);
 assert.equal(a.world.locate(carrier).region,"market-west");assert.equal(a.commitments.owner(carrier),null);assert.ok(Object.values(s.checks).every(Boolean));
});
