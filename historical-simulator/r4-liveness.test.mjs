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

test("recorded rejection counterfactual changes valuation alone, never authoritative effort or historical decisions",()=>{
 const input={actor:0n,subject:{template:"human",state:"susceptible",tags:[]},opening:{actor:0n,revision:1,at:1n,quantities:{cash:0n,effort:12n,time:4n}},resources:["effort","time"],
  motivation:{version:1,id:"reference",forces:[{id:"income",metric:"cash",unit:"ratio",channel:"income",lower:1,scale:1},{id:"recover",metric:"energy",unit:"ratio",channel:"energy",lower:1,scale:1}],activation:[{force:"income",above:0},{force:"recover",above:0}],tradeoff:{channelWeights:{income:1,energy:40}}},
  graph:{initial:{cash:0n,effort:12n,time:4n},metrics:{cash:{quantity:"cash",unit:"ratio",scale:2n},energy:{quantity:"effort",unit:"ratio",scale:12n}},roots:{work:"work-root"},actions:[{id:"work-root",ticks:1,requires:[],minimum:{effort:2n,time:1n},delta:{effort:-2n,time:-1n,cash:2n}}]},
  limits:{horizonTicks:4,discountTicks:4,maxDepth:1,maxNodes:8},choices:[{id:"work",costs:{effort:2n,time:1n}}]};
 const rows=[{id:1,evidence:{cognitiveChoice:{profile:"town.approach",actor:0n,input,decision:{complete:true,selected:null,candidates:[{id:"work",eligible:false,reason:"no-demonstrated-delayed-improvement"}]},offers:[{id:"work",input:{context:{kind:"employment"}}}]}}}];
 const before=structuredClone(rows),r=summarizeR4Liveness({rows,actors:[0n],produced:0n,consumed:0n,workFlows:0});
 const q=r.actors[0].opportunities.employment;
 assert.equal(q.reasons["no-demonstrated-delayed-improvement"],1);
 assert.equal(q.counterfactual.comparisonEligible,true);assert.equal(q.counterfactual.comparisonSelected,"work");
 assert.equal(q.counterfactual.originalWeight,40);assert.deepEqual(rows,before);
});
