import test from "node:test";
import assert from "node:assert/strict";
import {projectContactTimedExchange} from "./contact-timed-exchange.mjs";
import {assessProduction,verifyProductionValuation} from "./production-valuation.mjs";
const lot=(unit,quantity=1n)=>({unit,quantity});
const subject={template:"human",state:"susceptible",tags:[]};
const definition={version:1,id:"contact-timing-test",minimumGain:0,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"lot",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
const scope={actor:0n,counterpart:1n,region:"market",at:10n,horizon:4n,delay:1n};
const contact={actor:0n,counterpart:1n,region:"market",asOf:8n,delay:3n,probabilityBps:5000,causes:[1,2]};
const exchange={actor:0n,counterpart:1n,region:"market",asOf:10n,probabilityBps:5000,causes:[3]};
function project(id,give,patch={}){return projectContactTimedExchange({...scope,id,give,receive:"food",contact,exchange,knownEvidence:[1,4],...patch})}
test("future note and barter exchanges share one contact time and conditional probability",()=>{
 const note=project("trade-note","note"),raw=project("trade-raw","raw");
 for(const u of [note,raw]){
  assert.equal(u.delay,1n);assert.equal(u.exclusive,true);
  assert.equal(u.forecast.arrivalBps,5000);assert.equal(u.forecast.conditionalBps,5000);
  assert.deepEqual(u.outcomes,[{probabilityBps:2500,effects:{},receive:[lot("food")]},{probabilityBps:7500,effects:{},costs:[]}]);
  assert.deepEqual(u.evidence,[1,2,3,4]);
 }
 assert.deepEqual(note.costs,[lot("note")]);assert.deepEqual(raw.costs,[lot("raw")]);
 const absent=project("trade-note","note",{contact:{...contact,probabilityBps:0}});
 assert.deepEqual(absent.outcomes,[{probabilityBps:10000,effects:{},costs:[]}]);
});
test("contact-timed exchanges reject fictitious current, foreign and stale contact",()=>{
 for(const patch of [{delay:0n},{delay:2n},{contact:{...contact,actor:2n}},{contact:{...contact,asOf:11n}},{exchange:{...exchange,asOf:9n}},{exchange:{...exchange,counterpart:2n}},{knownEvidence:[0]}]){
  assert.throws(()=>project("trade-note","note",patch),/Invalid contact-timed/);
 }
});
test("route diagnostics distinguish actual attempts from merely listed opportunities and preserve proof replay",()=>{
 const note=project("trade-note","note"),raw=project("trade-raw","raw",{exchange:{...exchange,probabilityBps:10000}});
 const context={actor:0n,subject,at:10n,horizon:4n,holdings:[lot("raw",0n),lot("food",0n),lot("note")],measurements:{food:{unit:"lot",value:1}},evidence:[1,2,3,4],uses:[note,raw,{id:"meal",delay:2n,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"lot",delta:1}}}],evidence:[]}],timeline:{checkpoints:[{delay:2n,weight:1,changes:{food:{unit:"lot",delta:-1}}},{delay:4n,weight:1,changes:{}}],reserves:[]}};
 const args={definition,context,costs:[],receive:[lot("raw")],duration:1n,probabilityBps:10000,exclusive:true,evidence:[1]};
 let report;
 const proof=assessProduction({...args,observeAlternatives:x=>{report=x}});
 assert.deepEqual(proof,assessProduction(args));assert.equal(proof.eligible,true);
 const routes=Object.fromEntries(report.alternatives.map(x=>[x.use,x]));
 assert.equal(routes["trade-raw"].retain,null);
 assert.equal(routes["trade-raw"].work.attemptProbability,1);
 assert.equal(routes["trade-raw"].work.receiptProbability,0.5);
 assert.equal(routes["trade-note"].retain.receiptProbability,0.25);
 assert.equal(routes["trade-note"].work.receiptProbability,0.25);
 assert.ok(routes["trade-raw"].work.gainVsBestRetention>0);
 assert.deepEqual(verifyProductionValuation({definition,proof,actor:0n,subject,at:10n,costs:[],receive:args.receive,duration:1n,before:5,exclusive:true}),[1,2,3,4]);
});
