import test from "node:test";
import assert from "node:assert/strict";
import {assessProduction,verifyProductionValuation} from "./production-valuation.mjs";
const lot=(unit,quantity)=>({unit,quantity}),subject={template:"human",state:"susceptible",tags:[]};
const definition={version:1,id:"productive-needs",minimumGain:0.1,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
function fixture({stock=0n,raw=1n,p=10000,duration=2n}={}){
 const context={actor:0n,subject,at:10n,horizon:4n,holdings:[lot("raw",raw),lot("food",stock)],measurements:{food:{unit:"meal",value:0}},timeline:{checkpoints:[{delay:2n,weight:1,changes:{}},{delay:4n,weight:1,changes:{food:{unit:"meal",delta:-1}}}],reserves:[]},uses:[{id:"meal-one",delay:2n,costs:[lot("food",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]},{id:"meal-two",delay:4n,costs:[lot("food",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]}],evidence:[1]};
 const costs=[lot("raw",1n)],receive=[lot("food",2n)],args={definition,context,costs,receive,duration,probabilityBps:p,evidence:[2]};
 return {args,run:()=>assessProduction(args),verify:proof=>verifyProductionValuation({definition,proof,actor:0n,subject,at:10n,costs,receive,duration,before:3})};
}
test("production competes against retaining inputs and is not intrinsically valuable",()=>{
 const f=fixture(),p=f.run();
 assert.equal(p.gain,1);assert.equal(p.eligible,true);assert.deepEqual(f.verify(p),[1,2]);
 const stocked=fixture({stock:2n}).run();assert.equal(stocked.gain,0);assert.equal(stocked.eligible,false);
 const noRaw=fixture({raw:0n}).run();assert.equal(noRaw.work,null);assert.equal(noRaw.eligible,false);
 const failed=fixture({p:0}).run();assert.equal(failed.gain,0);assert.equal(failed.eligible,false);
});
test("completion probability and timing affect productive choice",()=>{
 assert.equal(fixture({p:5000}).run().gain,0.5);
 assert.equal(fixture({duration:4n}).run().gain,0);
 assert.equal(fixture({duration:5n}).run().work,null);
});
test("historical productive appraisal rejects changed terms, actor, score and causal boundary",()=>{
 const f=fixture(),proof=f.run();assert.deepEqual(f.verify(proof),[1,2]);
 for(const mutate of [
  p=>p.gain=2,
  p=>p.snapshot.actor=1n,
  p=>p.snapshot.uses.find(u=>u.id==="productive-work").outcomes[0].receive[0].quantity=3n,
  p=>p.snapshot.uses.find(u=>u.id==="productive-work").completionDelay=1n,
  p=>p.snapshot.evidence.push(3),
  p=>p.snapshot.plans.pop()
 ]){
  const bad=structuredClone(proof);mutate(bad);assert.throws(()=>f.verify(bad),/Productive valuation|productive valuation/);
 }
});
