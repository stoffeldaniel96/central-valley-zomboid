import test from "node:test";
import assert from "node:assert/strict";
import {attachAnticipation} from "./commitment-anticipation.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
const action=(id,ticks,food,requires=[])=>({id,ticks,minimum:{time:BigInt(ticks)},delta:{time:-BigInt(ticks),food:BigInt(food)},requires,successBps:10000});
const calendar={version:1,at:10n,windows:[{agreement:1,start:12n,due:15n}],fulfills:{work:1}};
function input(weight=1,cal=calendar){
 const graph=attachAnticipation({initial:{time:12n,food:0n},metrics:{food:{quantity:"food",unit:"ratio",scale:4n}},roots:{shop:"shop",quick:"quick",work:"work",later:"later"},
  actions:[action("shop",4,4),action("quick",2,1),action("work",5,0),action("later",1,0),action("later-buy",3,3,["later"])]},structuredClone(cal));
 return {actor:0n,subject:{template:"human",state:"susceptible",tags:[]},opening:{actor:0n,at:10n,revision:1,quantities:graph.initial},
  resources:["time"],motivation:{version:1,id:"appointment",forces:[{id:"food",metric:"food",channel:"food",unit:"ratio",lower:1,scale:1},{id:"duty",metric:"dutyOpportunity",channel:"duty",unit:"ratio",lower:1,scale:1}],
   activation:[{force:"food",above:0},{force:"duty",above:0}],tradeoff:{channelWeights:{food:1,duty:weight}}},
  graph,limits:{horizonTicks:12,discountTicks:12,maxDepth:2,maxNodes:16},choices:Object.keys(graph.roots).map(id=>({id,costs:{time:BigInt(graph.actions.find(a=>a.id===id).ticks)}}))};
}
test("calendar effects weigh conflicting time against anticipated fulfillment without admission or reservations",()=>{
 const high=input(4),low=input(0.01),a=rankIndividualChoices(high),b=rankIndividualChoices(low);
 assert.equal(a.selected,"work");assert.equal(b.selected,"shop");
 const candidate=(r,id)=>r.candidates.find(x=>x.id===id);
 assert.equal(candidate(a,"quick").after.dutyOpportunity,1n);
 assert.equal(candidate(a,"work").after.dutyOpportunity,2n);
 assert.equal(candidate(b,"shop").after.dutyOpportunity,0n);
 assert.equal(candidate(b,"later").after.dutyOpportunity,0n);
 assert.equal(high.graph.initial.dutyOpportunity,1n);
 assert.ok(!high.graph.actions.some(x=>Object.hasOwn(x.delta,"dutyOpportunity")));
});
test("overlapping obligations remain distinct and competing work cannot satisfy both",()=>{
 const f=input(1,{...calendar,windows:[...calendar.windows,{agreement:2,start:13n,due:16n}]});
 const r=rankIndividualChoices(f);
 assert.equal(f.graph.initial.dutyOpportunity,2n);assert.equal(f.graph.metrics.dutyOpportunity.scale,4n);
 // A work action covering the first appointment cannot grant the other.
 const c=r.candidates.find(x=>x.id==="work");
 assert.equal(c.eligible,false);assert.equal(c.reason,"no-demonstrated-delayed-improvement");
});
test("calendar validation rejects stale, duplicated and forged physical effects",()=>{
 const f=input();
 assert.throws(()=>rankIndividualChoices({...f,opening:{...f.opening,at:11n}}),/Stale/);
 const duplicate=input(1,{...calendar,windows:[...calendar.windows,...calendar.windows]});
 assert.throws(()=>rankIndividualChoices(duplicate),/window/);
 const arbitrary=input();arbitrary.graph.actions[0].delta.dutyOpportunity=2n;
 assert.throws(()=>rankIndividualChoices(arbitrary),/commitment anticipation metric/);
 const unknown=input(1,{...calendar,fulfills:{work:2}});
 assert.throws(()=>rankIndividualChoices(unknown),/fulfillment/);
});
