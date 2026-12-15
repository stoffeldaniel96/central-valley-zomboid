import test from "node:test";
import assert from "node:assert/strict";
import {summarizeR4Liveness} from "./r4-liveness.mjs";
const plan={complete:true,demand:3n,consumed:1n,shortfall:2n},binding={id:"home-000"};
const food=[{id:1,interactionId:"household.consumption.v1",evidence:{firstEvent:1,sequence:0,binding,plan}},
 {id:2,activityId:"household.provisioning-shortfall.v1",evidence:{firstEvent:1,sequence:1,binding,plan}}];
test("liveness counts shared household plans once and distinguishes food shortfall from observed economic activity",()=>{
 const d=summarizeR4Liveness({rows:food,actors:[0n],produced:2n,consumed:1n,workFlows:1});
 assert.equal(d.classification,"economic-activity-observed");
 assert.deepEqual(d.warnings,["present-household-food-shortfall"]);
 assert.equal(d.food.periods,1);assert.equal(d.food.presentDemand,3n);assert.equal(d.food.consumed,1n);assert.equal(d.food.shortfall,2n);
 assert.throws(()=>summarizeR4Liveness({rows:food,actors:[0n],produced:2n,consumed:2n,workFlows:1}),/authoritative consumption/);
});
test("liveness distinguishes unavailable opening resources from rejected and selected offers in a stagnant town",()=>{
 const rows=[{evidence:{cognitiveChoice:{profile:"town.approach",actor:0n,decision:{complete:true,selected:"rest",candidates:[
  {id:"work",eligible:false,reason:"insufficient-opening-resource"},{id:"shop",eligible:false,reason:"no-positive-projection"},{id:"rest",eligible:true}]},
  offers:[{id:"work",input:{context:{kind:"employment"}}},{id:"shop",input:{context:{kind:"provisioning"}}},{id:"rest",input:{context:{kind:"rest"}}}]}}},
  {activityId:"activity.effort-rest.v1",evidence:{change:{kind:"rest-finish",actor:0n}}}];
 const d=summarizeR4Liveness({rows,actors:[0n,2n],produced:0n,consumed:0n,workFlows:0});
 assert.equal(d.classification,"economic-liveness-not-demonstrated");
 assert.ok(d.warnings.includes("no-production")&&d.warnings.includes("no-consumption"));
 const a=d.actors[0];assert.equal(a.opportunities.employment.insufficientOpening,1);assert.equal(a.opportunities.provisioning.otherRejected,1);
 assert.equal(a.opportunities.rest.selected,1);assert.equal(a.restCompletions,1);
 assert.equal(d.actors[1].decisions,0);
});
