import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ExperienceLedger} from "./experience-ledger.mjs";
import {compileMotivation} from "./motivation-template.mjs";
import {compileInstrumental} from "./instrumental-opportunities.mjs";
import {createReferenceEconomy,referenceSummary} from "./reference-economy.mjs";
function fixture(){
 const w=new MacroWorld({id:"experience",count:3n,initialState:"susceptible"});
 w.partition("world",[{id:"shop",count:2n},{id:"home",count:1n}]);
 w.defineResource({region:"shop",id:"shelf",unit:"lot",amount:0n});w.defineResource({region:"shop",id:"supply",unit:"lot",amount:4n});
 const config={version:1,actors:[0n,1n,2n],topics:[{id:"stock",region:"shop",stock:"shelf",unit:"lot",quantity:2n,source:"public display"}],samples:2,maxAgeTicks:3n,priorSuccess:1,priorFailure:1};
 return {w,config,l:new ExperienceLedger(w,config)};
}
test("local observations differentiate expectations; remote persons retain their own prior",()=>{
 const {w,l,config}=fixture(),observe=(id)=>l.observe(id,"stock",{expectedRevision:w.revision});
 assert.equal(l.expectation(2n,"stock").probabilityBps,5000);assert.throws(()=>observe(2n),/local presence/);
 const a=observe(0n);assert.equal(a.available,false);assert.equal(observe(0n).event,a.event);assert.equal(w.eventCount,a.event);
 w.advanceLifecycle(1n);observe(0n);assert.equal(l.expectation(0n,"stock").probabilityBps,2500);
 const stock=w.commitResourceFlow({expectedRevision:w.revision,flowId:"reference.restock",kind:"production",inputs:[{region:"shop",id:"supply",unit:"lot",amount:2n}],outputs:[{region:"shop",id:"shelf",unit:"lot",amount:2n}],reason:"actual visible restock"});
 w.advanceLifecycle(2n);const b=observe(1n);assert.equal(b.available,true);assert.ok(w.events(b.event-1,1)[0].causes.includes(stock.id));
 assert.equal(l.expectation(1n,"stock").probabilityBps,6666);assert.equal(l.expectation(0n,"stock").probabilityBps,2500);assert.equal(l.expectation(2n,"stock").probabilityBps,5000);
 const child=MacroWorld.fromCheckpoint(w.checkpoint()),replay=new ExperienceLedger(child,config);assert.deepEqual(replay.expectation(0n,"stock"),l.expectation(0n,"stock"));assert.deepEqual(replay.expectation(1n,"stock"),l.expectation(1n,"stock"));
 w.advanceLifecycle(5n);assert.equal(l.expectation(0n,"stock").probabilityBps,5000);assert.equal(l.expectation(1n,"stock").probabilityBps,6666);
});
test("observation journal rejects falsified availability on replay",()=>{
 const {w,l,config}=fixture(),o=l.observe(0n,"stock",{expectedRevision:w.revision}),cp=w.checkpoint();cp.events[o.event-1].evidence.available=true;
 assert.throws(()=>new ExperienceLedger(MacroWorld.fromCheckpoint(cp),config).verify(),/Experience observation replay mismatch/);
});
test("instrumental expected marginal relief scales by path success probability",()=>{
 const model=compileMotivation({version:1,id:"need",forces:[{id:"need",metric:"goods",unit:"ratio",channel:"need",lower:1,scale:1}],activation:[{force:"need",above:0}],tradeoff:{channelWeights:{need:1}}}),subject={template:"human",state:"susceptible",tags:[]};
 const graph={initial:{goods:0n,cash:0n},metrics:{goods:{quantity:"goods",unit:"ratio",scale:2n}},roots:{work:"work"},actions:[{id:"work",ticks:1,requires:[],minimum:{},delta:{cash:2n},successBps:5000},{id:"shop",ticks:1,requires:["work"],minimum:{cash:2n},delta:{cash:-2n,goods:2n},successBps:5000}]};
 const p=compileInstrumental(graph,{horizonTicks:10,discountTicks:2,maxDepth:2,maxNodes:10}).evaluate({owner:"work",model,subject});
 assert.equal(p.score,0.125);assert.equal(p.path[1].reachProbability,0.25);
});
test("experienced reference economy observations replay and expectations survive checkpoint",()=>{
 const a=createReferenceEconomy({competitive:"experienced"});a.scheduler.advance(168n);
 assert.ok(a.experience.verify().samples>0);const b=createReferenceEconomy({checkpoint:a.checkpoint()});
 assert.deepEqual(b.experience.expectation(0n,"retail-two-lots"),a.experience.expectation(0n,"retail-two-lots"));
 a.scheduler.advance(672n);while(!b.scheduler.advance(672n,{budget:7}).complete){}
 assert.deepEqual(b.checkpoint(),a.checkpoint());assert.deepEqual(referenceSummary(a),referenceSummary(b));
 assert.ok(Object.values(referenceSummary(a).checks).every(Boolean));
});
