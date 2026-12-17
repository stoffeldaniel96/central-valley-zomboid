import test from "node:test";
import assert from "node:assert/strict";
import {combineActivityChoices,departureChoices} from "./activity-choice.mjs";
import {rankIndividualChoices} from "./individual-decision.mjs";
import {attachAnticipation} from "./commitment-anticipation.mjs";

const limits={horizonTicks:6,discountTicks:6,maxDepth:2,maxNodes:32};
function projection(id,quantity){
 const initial={[quantity]:0n},root={id,ticks:1,requires:[],minimum:{},delta:{[quantity]:1n}};
 const graph={initial,metrics:{[quantity]:{quantity,unit:"ratio",scale:1n}},actions:[root],roots:{[id]:id}};
 const motivation={version:1,id,forces:[{id,metric:quantity,channel:quantity,unit:"ratio",lower:1,scale:1}],
  activation:[{force:id,above:0}],tradeoff:{channelWeights:{[quantity]:1}}};
 return {actor:1n,subject:{template:"human",state:"susceptible"},opening:{actor:1n,at:0n,revision:1,quantities:initial},
  resources:[],motivation,limits,graph,choices:[{id,costs:{}}]};
}
function work(){
 const p=projection("commute","cash");
 p.graph.initial.time=4n;p.resources=["time"];
 Object.assign(p.graph.actions[0],{ticks:2,minimum:{time:2n},delta:{time:-2n}});
 p.graph.actions.push({id:"income",ticks:1,requires:["commute"],minimum:{time:1n},delta:{cash:1n,time:-1n}});
 p.choices=departureChoices(p.graph,[{owner:"commute",duration:2n,weight:1}],p.resources);
 return p;
}
test("real occupation time changes a joint ranking and information never unlocks a wage",()=>{
 const p=work(),c=projection("read","knowledge");
 const quick=rankIndividualChoices(combineActivityChoices(p,c,1n));
 assert.equal(quick.selected,"read");
 assert.deepEqual(quick.candidates.find(x=>x.id==="read").path.map(a=>a.id),["read"]);
 const slow=rankIndividualChoices(combineActivityChoices(p,c,4n));
 assert.equal(slow.selected,"commute");
 assert.deepEqual(slow.candidates.find(x=>x.id==="commute").path.map(a=>a.id),["commute","income"]);
 const expensive=rankIndividualChoices(combineActivityChoices(p,c,5n));
 assert.equal(expensive.candidates.find(x=>x.id==="read").reason,"insufficient-opening-resource");
 assert.deepEqual(c.graph.initial,{knowledge:0n});
});
test("joint projection refuses conflicting resources, unearned continuation, hidden cash effects and unapproved tradeoffs",()=>{
 const p=work(),c=projection("read","knowledge");
 assert.throws(()=>combineActivityChoices(p,projection("read","time"),1n),/Conflicting/);
 assert.throws(()=>combineActivityChoices(p,c,7n),/Incompatible/);
 const extra=work();extra.graph.actions[1].requires=[];
 assert.throws(()=>combineActivityChoices(extra,c,1n),/Incompatible/);
 const invalid=structuredClone(c);invalid.graph.actions[0].delta.cash=1n;
 assert.throws(()=>combineActivityChoices(p,invalid,1n),/quantity effect/);
 delete c.motivation.tradeoff.channelWeights;
 assert.throws(()=>combineActivityChoices(p,c,1n),/explicit channel weights/);
});
test("no improvement leaves a joint choice open and an incomplete search cannot promote a runner-up",()=>{
 const p=work(),c=projection("read","knowledge");
 p.graph.initial.cash=1n;c.graph.initial.knowledge=1n;
 assert.equal(rankIndividualChoices(combineActivityChoices(p,c,1n)).selected,null);
 const input=combineActivityChoices(work(),projection("read","knowledge"),1n);
 input.limits={...limits,maxNodes:1};
 const result=rankIndividualChoices(input);
 assert.equal(result.complete,false);assert.equal(result.selected,null);
});

test("joint cognitive time preserves or conflicts with the same forthcoming duty window as physical activities",()=>{
 const p=work(),c=projection("read","knowledge");
 p.graph=attachAnticipation(p.graph,{version:1,at:0n,windows:[{agreement:1,start:2n,due:3n}],fulfills:{income:1}});
 p.opening.quantities=p.graph.initial;
 p.motivation.forces.push({id:"duty",metric:"dutyOpportunity",channel:"duty",unit:"ratio",lower:1,scale:1});
 p.motivation.activation.push({force:"duty",above:0});
 p.motivation.tradeoff.channelWeights.duty=0.1;
 const quick=rankIndividualChoices(combineActivityChoices(p,c,2n));
 const slow=rankIndividualChoices(combineActivityChoices(p,c,3n));
 const candidate=(r,id)=>r.candidates.find(x=>x.id===id);
 assert.equal(candidate(quick,"read").after.dutyOpportunity,1n);
 assert.equal(candidate(slow,"read").after.dutyOpportunity,0n);
 assert.equal(candidate(slow,"commute").after.dutyOpportunity,2n);
 assert.deepEqual(candidate(slow,"commute").path.map(a=>a.id),["commute","income"]);
 assert.equal(p.graph.initial.dutyOpportunity,1n);
 assert.deepEqual(c.graph.initial,{knowledge:0n});
});
