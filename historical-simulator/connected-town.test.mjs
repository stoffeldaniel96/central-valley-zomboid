import test from "node:test";
import assert from "node:assert/strict";
import {townLayout,createTown,townSummary,runTown} from "./heterogeneous-town.mjs";
const controls={households:8,days:7,connected:true};
test("two market areas and operator households reuse exact titled identities",()=>{
 const a=createTown({controls}),l=a.layout;assert.equal(l.population,15n);assert.equal(l.residences.length,12);assert.equal(l.operators.length,4);
 for(const h of l.operators){const roster=a.households.household(h.home,h.index);assert.deepEqual(roster.members.map(m=>m.ordinal),[h.actor]);assert.equal(a.world.locate(h.actor).region,h.home)}
 assert.equal(l.totalCash,townLayout({households:8,days:7}).totalCash);
});
test("connected area runs conserve resources and feed operators as well as workers",()=>{
 const {final}=runTown({controls});assert.ok(Object.values(final.checks).every(Boolean));assert.ok(final.households.filter(h=>h.operator).every(h=>h.consumed>0n));assert.ok(final.merchants.every(m=>m.sold>0n));assert.ok(final.employers.every(e=>e.earned>0n));
});
test("corridor disruption changes actual outcomes and preserves identities and assets",()=>{
 const normal=runTown({controls}).final,blocked=runTown({controls,corridorDisruption:true}).final;assert.ok(Object.values(blocked.checks).every(Boolean));assert.ok(blocked.events!==normal.events);assert.ok(blocked.consumed!==normal.consumed||blocked.paid!==normal.paid);
});
test("connected active journeys restore exactly and bounded continuation matches",()=>{
 const a=createTown({controls:{households:4,days:4,connected:true}});a.scheduler.advance(2n);const b=createTown({checkpoint:a.checkpoint()});a.scheduler.advance(96n);for(let i=0;i<10000&&b.scheduler.time<96n;i++)b.scheduler.advance(96n,{budget:7});b.scheduler.advance(96n);assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(townSummary(a),townSummary(b));
});

test("cross-area cargo follows actual corridor edges and closure blocks crossing",()=>{
 const a=createTown({controls}),crosses=e=>e.kind==="transfer"&&(e.from==="crossing"||e.to==="crossing");
 a.scheduler.advance(24n);
 const first=a.world.events().filter(crosses);assert.ok(first.length>0);assert.ok(first.some(e=>e.resources?.some(r=>r.debit>0n)));
 a.world.setCondition({region:"crossing",id:"open",value:false,reason:"Test corridor closed"});
 const boundary=a.world.eventCount;a.scheduler.advance(72n);
 assert.equal(a.world.events(boundary,a.world.eventCount-boundary).filter(crosses).length,0);
 a.world.setCondition({region:"crossing",id:"open",value:true,reason:"Test corridor reopened"});
 const opened=a.world.eventCount;a.scheduler.advance(120n);
 assert.ok(a.world.events(opened,a.world.eventCount-opened).some(crosses));assert.ok(Object.values(townSummary(a).checks).every(Boolean));
});
