import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {productionUse,recoveryUse,assessProduction,assessRest,verifyProductionValuation,verifyRestValuation} from "./production-valuation.mjs";
const subject={template:"human",state:"susceptible",tags:[]},lot=(unit,quantity)=>({unit,quantity});
const definition={version:1,id:"effort-model",minimumGain:0,temporal:{version:2},motivation:{version:1,id:"effort-needs",forces:[{id:"food",metric:"food",unit:"meal",channel:"need",lower:1,scale:1},{id:"fatigue",metric:"effort",unit:"effort",channel:"fatigue",lower:3,scale:3}],activation:[{force:"food",above:0},{force:"fatigue",above:0}],tradeoff:{channelWeights:{need:1,fatigue:0.25}}}};
const context=(available=1n,food=0n)=>({actor:0n,subject,at:10n,horizon:4n,holdings:[lot("food",food),lot("raw",1n)],measurements:{food:{unit:"meal",value:0}},timeline:{checkpoints:[{delay:1n,weight:1,changes:{}},{delay:2n,weight:1,changes:{}},{delay:4n,weight:1,changes:{}}],reserves:[],effort:{capacity:3n,available,metric:"effort"}},uses:[],evidence:[1]});
const work=(delay=1n,p=10000,id="work")=>productionUse({id,delay,duration:1n,effortCost:2n,exclusive:true,costs:[lot("raw",1n)],receive:[lot("food",2n)],probabilityBps:p,evidence:[]});
const meal={id:"meal",delay:2n,costs:[lot("food",1n)],outcomes:[{probabilityBps:10000,effects:{food:{unit:"meal",delta:1}}}],evidence:[]};
const model=compileSubjectiveValuation(definition);
function evaluate(c,uses){return model.evaluate({...c,uses,plans:[{id:"all",uses:uses.map(u=>u.id)}],offer:{give:[],receive:[]}}).current.plans.find(p=>p.id==="all")}
test("branch-local recovery enables later effort-bound work only on successful completion",()=>{
 const c=context(),rest=recoveryUse({duration:1n,recovery:2n,probabilityBps:5000});
 const x=evaluate(c,[rest,work(),meal]);assert.equal(x.outcomes.length,2);
 const yes=x.outcomes.find(o=>o.actions.some(a=>a.id==="work"&&a.status==="attempted")),no=x.outcomes.find(o=>o.actions.some(a=>a.id==="work"&&a.status==="committed-elsewhere"));
 assert.ok(yes&&no);assert.equal(yes.probability,0.5);assert.equal(no.probability,0.5);
 assert.equal(yes.effort,1n);assert.equal(no.effort,1n);
 assert.equal(yes.checkpoints[0].effort,1n); // recovery then work debit
 assert.equal(yes.holdings.find(h=>h.unit==="raw").quantity,0n);assert.equal(no.holdings.find(h=>h.unit==="raw").quantity,1n);
 assert.equal(no.actions.find(a=>a.id==="meal").status,"unfunded");
 assert.equal(evaluate(c,[work(),meal]).outcomes[0].actions[0].status,"insufficient-effort");
 const after=evaluate(c,[rest,work(2n)]).outcomes;
 assert.ok(after.some(o=>o.actions.some(a=>a.id==="work"&&a.status==="insufficient-effort")));
 assert.ok(after.some(o=>o.actions.some(a=>a.id==="work"&&a.status==="attempted")));
 assert.equal(evaluate(context(null),[rest,work()]).status,"unknown");
 const forged=structuredClone(c);forged.timeline.checkpoints[0].changes.effort={unit:"effort",delta:5};
 assert.throws(()=>evaluate(forged,[rest]),/Invalid subjective valuation contract/);
});
test("failed work expends effort through due tick; later recovery caps at capacity",()=>{
 const c=context(3n),failed=work(0n,0),early=recoveryUse({id:"early-rest",delay:1n,duration:1n,recovery:3n}),later=recoveryUse({id:"later-rest",delay:2n,duration:1n,recovery:3n});
 const x=evaluate(c,[failed,early,later]).outcomes[0];
 assert.equal(x.actions.find(a=>a.id==="early-rest").status,"committed-elsewhere");
 assert.equal(x.checkpoints[0].effort,1n);assert.equal(x.effort,3n);
 assert.equal(x.holdings.find(h=>h.unit==="food").quantity,0n);
 assert.equal(evaluate(c,[later]).outcomes[0].actions[0].status,"no-recovery-needed");
 const invalid={...later,effortRest:false};assert.throws(()=>evaluate(c,[invalid]),/Invalid prospective rest activity/);
});
test("rest is preferable when it enables work or relieves fatigue, not when urgent feasible work is better",()=>{
 const c=context(),a={definition,context:{...c,uses:[work(),meal]},duration:1n,recovery:2n,evidence:[1]};
 const rest=assessRest(a);assert.equal(rest.eligible,true);
 const state={capacity:3n,available:1n,lastEvent:1};
 const verify=proof=>verifyRestValuation({definition,proof,actor:0n,subject,at:10n,duration:1n,recovery:2n,before:2,effortState:state});
 assert.deepEqual(verify(rest),[1]);
 const bad=structuredClone(rest);bad.snapshot.timeline.effort.available=2n;assert.throws(()=>verify(bad),/Rest effort observation mismatch/);
 const changed=structuredClone(rest);changed.snapshot.uses.find(u=>u.id==="recovery-rest").outcomes[0].effortRecovery=1n;assert.throws(()=>verify(changed),/Rest valuation terms mismatch/);
 const urgent=context(2n);urgent.uses=[work(0n),meal];
 const choose=assessRest({definition,context:urgent,duration:2n,recovery:2n});
 assert.equal(choose.eligible,false);
 const surplus=context(2n,1n);surplus.uses=[work(0n),meal];
 assert.equal(assessRest({definition,context:surplus,duration:2n,recovery:2n}).eligible,true);
});
test("productive appraisal pins current effort and exact recipe cost",()=>{
 const c=context(3n);c.uses=[meal,recoveryUse({duration:1n,recovery:2n})];
 const args={definition,context:c,costs:[lot("raw",1n)],receive:[lot("food",2n)],duration:1n,probabilityBps:10000,effortCost:2n,exclusive:true,evidence:[1]};
 const proof=assessProduction(args);assert.equal(proof.eligible,true);
 const verify=(p,effortState={capacity:3n,available:3n,lastEvent:1})=>verifyProductionValuation({...args,proof:p,actor:0n,subject,at:10n,before:2,effortState});
 assert.deepEqual(verify(proof),[1]);assert.throws(()=>verify(proof,{capacity:3n,available:2n,lastEvent:1}),/Productive effort observation mismatch/);
 const bad=structuredClone(proof);bad.snapshot.uses.find(u=>u.id==="productive-work").effortCost=1n;assert.throws(()=>verify(bad),/Productive valuation terms mismatch/);
});
