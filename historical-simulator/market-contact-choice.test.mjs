import test from "node:test";
import assert from "node:assert/strict";
import {projectMarketContactChoice} from "./market-contact-choice.mjs";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
const lot=(unit,quantity=1n)=>({unit,quantity});
const definition={version:1,id:"market-search-needs",minimumGain:0.1,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
function fixture({note=1n,food=0n,passiveBps=0,mealDelay=2n}={}){
 const meal={id:"eat",delay:mealDelay,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]};
 const passive={id:"exchange-food.0",delay:1n,costs:[lot("note")],outcomes:[...(passiveBps?[{probabilityBps:passiveBps,effects:{},receive:[lot("food")]}]:[]),...(passiveBps<10000?[{probabilityBps:10000-passiveBps,effects:{},costs:[]}]:[])],evidence:[]};
 return {definition,context:{actor:0n,subject:{template:"human",state:"susceptible",tags:[]},at:1n,horizon:4n,holdings:[lot("note",note),lot("food",food)],measurements:{food:{unit:"meal",value:0}},evidence:[1],timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}]},uses:[meal,passive],plans:[{id:"meal",uses:["eat"]},{id:"passive",uses:["exchange-food.0","eat"]}]},route:{counterpart:1n,product:"food",tender:"note"},duration:1n,searchBps:5000,exchangeBps:5000,evidence:[2]};
}
test("search has only downstream instrumental value; contact and settlement remain independent uncertain stages",()=>{
 const q=fixture(),p=projectMarketContactChoice(q);assert.equal(p.gain,0.25);assert.equal(p.eligible,true);
 const model=compileSubjectiveValuation(definition),v=model.evaluate(p.snapshot),row=v.current.plans.find(x=>x.id===p.pursue.id);
 assert.ok(row.uses.includes("directed-search"));assert.ok(!row.uses.includes("exchange-food.0"));
 assert.equal(row.outcomes.reduce((n,b)=>n+b.probability,0),1);
 const failed=row.outcomes.find(b=>b.actions.some(a=>a.id==="directed-exchange"&&a.status==="prerequisite-unsatisfied"));
 assert.equal(failed.holdings.find(h=>h.unit==="note").quantity,1n);
 const success=row.outcomes.find(b=>b.actions.some(a=>a.id==="eat"&&a.status==="attempted"));assert.equal(success.probability,0.25);
 assert.equal(success.holdings.find(h=>h.unit==="note").quantity,0n);
 assert.deepEqual(projectMarketContactChoice(q),p);
});
test("passive acquisition, owned stock, lack of tender and timing compete with directed search",()=>{
 assert.equal(projectMarketContactChoice(fixture({passiveBps:5000})).eligible,false);
 assert.equal(projectMarketContactChoice(fixture({food:1n})).gain,0);
 assert.equal(projectMarketContactChoice(fixture({note:0n})).gain,0);
 assert.equal(projectMarketContactChoice(fixture({mealDelay:1n})).gain,0);
 assert.equal(projectMarketContactChoice({...fixture(),searchBps:0}).eligible,false);
 assert.equal(projectMarketContactChoice({...fixture(),exchangeBps:0}).eligible,false);
});

test("active barter competes against passive barter on the same terms and cannot double-count a receipt",()=>{
 const q=fixture();q.context.holdings.push(lot("raw"));q.route.tender="raw";
 const passive={id:"exchange-food.0",delay:1n,costs:[lot("raw")],outcomes:[{probabilityBps:5000,effects:{},receive:[lot("food")]},{probabilityBps:5000,effects:{},costs:[],receive:[]}],evidence:[2]};
 const activeOnly=projectMarketContactChoice(q);assert.equal(activeOnly.eligible,true);
 const compared=projectMarketContactChoice({...q,passiveAlternatives:[passive]});
 assert.equal(compared.eligible,false);assert.equal(compared.gain,-0.25);
 assert.equal(compared.retain.source,"comparable-passive.0");
 assert.equal(compared.passiveComparisons.length,1);
 assert.throws(()=>projectMarketContactChoice({...q,passiveAlternatives:[{...passive,costs:[lot("note")]}]}),/terms/);
});
