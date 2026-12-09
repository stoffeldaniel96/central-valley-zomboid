import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {buildTemporalProspectiveContext} from "./exchange-search.mjs";
import {assessProduction,projectKnownProductionUse} from "./production-valuation.mjs";
const goods=["beans","water"],lot=(unit,quantity)=>({unit,quantity});
const definition={version:1,id:"market-needs",minimumGain:0.1,temporal:{version:2},motivation:{version:1,id:"market-demand",forces:goods.map(unit=>({id:unit,metric:unit,unit:"lot",channel:"need",lower:2,scale:2})),activation:goods.map(force=>({force,above:0})),tradeoff:{channelWeights:{need:1}}}};
const model=compileSubjectiveValuation(definition);
function fixture(at,value){
 const next=2n-at%2n,base={actor:3n,subject:{template:"human",state:"susceptible",tags:[]},at,horizon:4n,holdings:[lot("note",1n),lot("beans",0n),lot("water",0n),lot("bean-input",0n)],measurements:Object.fromEntries(goods.map(unit=>[unit,{unit:"lot",value}])),evidence:[]};
 const directUses=goods.flatMap(unit=>[next,next+2n].map((delay,i)=>({id:"consume-"+unit+"-"+i,costs:[lot(unit,1n)],delay,outcomes:[{probabilityBps:10000,effects:{[unit]:{unit:"lot",delta:1}}}],evidence:[]})));
 const requirements=goods.map(unit=>({id:"need-"+unit,metric:unit,unit:"lot",nextAt:at+next,every:2n,delta:-1,evidence:[]}));
 const future=projectKnownProductionUse({actor:3n,at,horizon:4n,recipe:{id:"beans",actor:3n,duration:1n,costs:[lot("bean-input",1n)],receive:[lot("beans",2n)]},startAt:at+(at%2n===0n?1n:2n),probabilityBps:10000});
 const {context}=buildTemporalProspectiveContext({base,cashflow:true,directUses:[...directUses,future],requirements});
 const exchange=model.evaluate({...context,offer:{give:[lot("note",1n)],receive:[lot("bean-input",1n)]}});
 const {context:c}=buildTemporalProspectiveContext({base:{...base,holdings:base.holdings.map(h=>h.unit==="bean-input"?lot(h.unit,1n):h)},cashflow:true,directUses,requirements});const {plans,...menu}=c;
 const work=assessProduction({definition,context:menu,costs:[lot("bean-input",1n)],receive:[lot("beans",2n)],duration:1n,probabilityBps:10000});
 return {exchange,work};
}
test("future service accounting preserves marginal benefit of raw acquisition and production despite past shortfalls",()=>{
 for(const at of [10n,11n]){
  const old=fixture(at,0),future=fixture(at,2);
  assert.equal(old.exchange.eligible,false);assert.equal(old.exchange.comparison.channelScores.need,0);
  assert.equal(old.work.eligible,false);assert.equal(old.work.gain,0);
  assert.equal(future.exchange.eligible,true);assert.equal(future.work.eligible,true);
  assert.ok(Math.abs(future.exchange.comparison.channelScores.need-(at===10n?.75:1/3))<1e-12);
  assert.ok(Math.abs(future.work.gain-(at===10n?.75:5/6))<1e-12);
 }
});
