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

const geographic={...calendar,version:2,origin:"home",arrivals:{later:"workplace"},
 windows:[{...calendar.windows[0],workplace:"workplace",travel:{home:1n}}]};
test("route-aware calendar prices lost departure slack while preserving an early arrival and compatible work",()=>{
 const f=input(1,geographic);
 const quick=f.graph.actions.find(a=>a.id==="quick");quick.ticks=1;quick.minimum.time=1n;quick.delta.time=-1n;
 f.choices.find(c=>c.id==="quick").costs.time=1n;
 const r=rankIndividualChoices(f),candidate=id=>r.candidates.find(x=>x.id===id);
 // Finishing at t11 leaves no strictly early arrival at t12.
 assert.equal(candidate("quick").eligible,false);
 // An early physical arrival at t11 allows a local suffix, not another
 // automatic fulfillment merely from presence or from shopping.
 assert.equal(candidate("later").after.dutyOpportunity,0n);
 assert.equal(candidate("work").after.dutyOpportunity,2n);
 const unknown=input(1,{...geographic,windows:[{...geographic.windows[0],travel:{}}]});
 const q=unknown.graph.actions.find(a=>a.id==="quick");q.ticks=1;q.minimum.time=1n;q.delta.time=-1n;unknown.choices.find(c=>c.id==="quick").costs.time=1n;
 assert.equal(rankIndividualChoices(unknown).candidates.find(c=>c.id==="quick").after.dutyOpportunity,1n);
});
test("route-aware calendar preserves a just-in-time stationary release but not a just-in-time arrival",()=>{
 const a=input(0.01,{...geographic,origin:"workplace",arrivals:{quick:"workplace"}});
 const b=input(0.01,{...geographic,origin:"workplace",arrivals:{}});
 assert.equal(rankIndividualChoices(a).candidates.find(c=>c.id==="quick").after.dutyOpportunity,0n);
 assert.equal(rankIndividualChoices(b).candidates.find(c=>c.id==="quick").after.dutyOpportunity,1n);
});
test("route-aware calendar validates geographic data and resolves each window only once",()=>{
 const f=input(0.01,{...geographic,arrivals:{later:"home"}});
 assert.equal(rankIndividualChoices(f).candidates.find(c=>c.id==="later").after.dutyOpportunity,0n);
 assert.throws(()=>rankIndividualChoices(input(1,{...geographic,arrivals:{absent:"home"}})),/arrival binding/);
 assert.throws(()=>rankIndividualChoices(input(1,{...geographic,windows:[{...geographic.windows[0],travel:{home:0n}}]})),/route slack/);
});

test("geographic calendar permits a strictly earlier arrival followed by the matching shift",()=>{
 const c={...geographic,arrivals:{later:"workplace"},fulfills:{"later-buy":1}};
 const f=input(1,c);
 const work=f.graph.actions.find(a=>a.id==="later-buy");work.ticks=4;work.minimum.time=4n;work.delta.time=-4n;
 const result=rankIndividualChoices(f).candidates.find(c=>c.id==="later");
 assert.equal(result.eligible,true);assert.equal(result.after.dutyOpportunity,2n);
 assert.deepEqual(result.path.map(a=>a.id),["later","later-buy"]);
 // In a separate path, too-late arrival must not be resurrected by an
 // otherwise explicitly bound prospective labor suffix.
 const g=input(0.01,c);const travel=g.graph.actions.find(a=>a.id==="later");travel.ticks=2;travel.minimum.time=2n;travel.delta.time=-2n;
 g.choices.find(a=>a.id==="later").costs.time=2n;
 assert.equal(rankIndividualChoices(g).candidates.find(c=>c.id==="later").after.dutyOpportunity,0n);
});
