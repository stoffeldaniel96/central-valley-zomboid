import test from "node:test";
import assert from "node:assert/strict";
import {compileSubjectiveValuation} from "./subjective-valuation.mjs";
import {assessProduction,verifyProductionValuation} from "./production-valuation.mjs";
const lot=(unit,quantity=1n)=>({unit,quantity});
const subject={template:"human",state:"susceptible",tags:[]};
const definition={version:1,id:"terminal-service-test",minimumGain:0,temporal:{version:2},motivation:{version:1,id:"needs",forces:[{id:"food",metric:"food",unit:"lot",channel:"need",lower:1,scale:1}],activation:[{force:"food",above:0}],tradeoff:{channelWeights:{need:1}}}};
const model=compileSubjectiveValuation(definition);
const option=(id,give,p)=>({id,costs:[lot(give)],receive:[lot("food")],probabilityBps:p,evidence:[1]});
function context({raw=1n,note=1n,food=0n,uses=[],options=[option("raw","raw",5000),option("note","note",2500)]}={}){
 return {actor:0n,subject,at:10n,horizon:4n,holdings:[lot("raw",raw),lot("note",note),lot("food",food)],measurements:{food:{unit:"lot",value:1}},evidence:[1],uses,timeline:{checkpoints:[{delay:4n,weight:1,changes:{}}],reserves:[],terminalService:{version:1,contactDelay:4n,serviceDelay:5n,weight:1,requirements:[{metric:"food",holding:"food",quantity:1n,baseline:0,deltaPerLot:1,evidence:[1]}],options}}};
}
const evaluate=(c,plans=[])=>model.evaluate({...c,plans,offer:{give:[],receive:[]}});
const action=(o,kind)=>o.actions.find(a=>a.kind===kind);
const balance=(o,u)=>o.holdings.find(x=>x.unit===u).quantity;
test("residual inventory enables an evidenced uncertain later service, never a fixed material bonus",()=>{
 const c=context(),v=evaluate(c),p=v.current.selected;
 assert.equal(p.score,0.25);
 assert.equal(p.outcomes.length,2);
 for(const o of p.outcomes){
  assert.equal(action(o,"terminal-choice").selected,"raw");
  assert.equal(o.checkpoints.at(-1).delay,5n);
  assert.equal(balance(o,"note"),1n);assert.equal(balance(o,"food"),0n);
  const receipt=action(o,"terminal-exchange").status==="received";
  assert.equal(balance(o,"raw"),receipt?0n:1n);
  assert.equal(action(o,"terminal-consumption").service[0].quantity,receipt?1n:0n);
 }
 const unknown=evaluate(context({options:[]}));
 assert.equal(unknown.current.selected.score,0.5);
 const unvalued=evaluate(context({raw:0n,options:[]}));
 assert.equal(unvalued.current.selected.score,unknown.current.selected.score);
});
test("continuation chooses after observed earlier outcomes but before the later exchange outcome",()=>{
 const c=context({raw:0n,uses:[{id:"collect",delay:0n,completionDelay:1n,costs:[],outcomes:[{probabilityBps:5000,effects:{},receive:[lot("raw")]},{probabilityBps:5000,effects:{}}],evidence:[1]}]});
 const row=evaluate(c,[{id:"collect-plan",uses:["collect"]}]).current.plans.find(p=>p.id==="collect-plan");
 assert.equal(row.outcomes.length,4);
 assert.equal(row.outcomes.reduce((n,o)=>n+o.probability,0),1);
 for(const o of row.outcomes){
  const prior=action(o,"completion").outcome===0;
  assert.equal(action(o,"terminal-choice").selected,prior?"raw":"note");
 }
 assert.equal(row.score,0.3125);
});
test("the terminal episode cannot spend a lot already consumed, or select a busy exchange",()=>{
 const meal={id:"meal",delay:1n,costs:[lot("food")],outcomes:[{probabilityBps:10000,effects:{food:{unit:"lot",delta:1}}}],evidence:[1]};
 const c=context({raw:0n,note:0n,food:1n,uses:[meal],options:[]});
 const p=evaluate(c,[{id:"meal-plan",uses:["meal"]}]).current.plans.find(p=>p.id==="meal-plan");
 assert.equal(action(p.outcomes[0],"terminal-consumption").service[0].quantity,0n);
 const busy={id:"busy",delay:4n,exclusive:true,costs:[],outcomes:[{probabilityBps:10000,effects:{}}],evidence:[1]};
 const q=evaluate(context({uses:[busy]}),[{id:"busy-plan",uses:["busy"]}]).current.plans.find(p=>p.id==="busy-plan");
 assert.equal(action(q.outcomes[0],"terminal-choice").selected,"retain");
});
test("terminal evidence and timing are bounded and unknown inventory does not authorize work",()=>{
 const c=context();
 for(const patch of [{contactDelay:3n},{serviceDelay:4n},{serviceDelay:9n},{options:[{...option("raw","raw",5000),evidence:[2]}]},{requirements:[...c.timeline.terminalService.requirements,...c.timeline.terminalService.requirements]}]){
  assert.throws(()=>evaluate({...c,timeline:{...c.timeline,terminalService:{...c.timeline.terminalService,...patch}}}),/terminal service/i);
 }
 assert.equal(evaluate(context({raw:null})).current.complete,false);
});
test("instrumental production gain is replayable from residual service, without direct material utility",()=>{
 const c=context({raw:0n,note:0n});
 const args={definition,context:c,costs:[],receive:[lot("raw")],duration:1n,probabilityBps:10000,evidence:[1],exclusive:true};
 const proof=assessProduction(args);
 assert.equal(proof.eligible,true);assert.equal(proof.gain,0.25);
 assert.deepEqual(verifyProductionValuation({definition,proof,actor:0n,subject,at:10n,costs:[],receive:args.receive,duration:1n,before:2,exclusive:true}),[1]);
 const {terminalService,...timeline}=c.timeline;
 assert.equal(assessProduction({...args,context:{...c,timeline}}).gain,0);
});

test("a bounded continuation honors force-specific downside sensitivity before its outcome",()=>{
 const d={...definition,motivation:{...definition.motivation,forces:[...definition.motivation.forces,{id:"water",metric:"water",unit:"lot",channel:"need",lower:1,scale:1,weight:0.5}]}};
 const c=context({options:[option("risky","raw",6000),{id:"certain",costs:[lot("note")],receive:[lot("water")],probabilityBps:10000,evidence:[1]}]});
 c.holdings.push(lot("water",0n));c.measurements.water={unit:"lot",value:1};
 c.timeline.terminalService.requirements.push({metric:"water",holding:"water",quantity:1n,baseline:0,deltaPerLot:1,evidence:[1]});
 const input={...c,plans:[],offer:{give:[],receive:[]}};
 const neutral=compileSubjectiveValuation(d).evaluate(input);
 const risk=compileSubjectiveValuation({...d,risk:{version:1,tailBps:2000,forceWeightsBps:{food:10000,water:0}}}).evaluate(input);
 assert.equal(action(neutral.current.selected.outcomes[0],"terminal-choice").selected,"risky");
 assert.equal(action(risk.current.selected.outcomes[0],"terminal-choice").selected,"certain");
});
test("satisfied subsequent demand does not imply a motive to buy or accumulate excess stock",()=>{
 const c=context({food:1n});
 const p=evaluate(c).current.selected;
 assert.equal(p.score,0);assert.equal(action(p.outcomes[0],"terminal-choice").selected,"retain");
 assert.equal(balance(p.outcomes[0],"raw"),1n);assert.equal(balance(p.outcomes[0],"note"),1n);
 assert.equal(evaluate(context({food:2n})).current.selected.score,p.score);
});
test("selected continuation diagnostics are optional and leave the authoritative production proof unchanged",()=>{
 const c=context({raw:0n,note:0n});
 const args={definition,context:c,costs:[],receive:[lot("raw")],duration:1n,probabilityBps:10000,evidence:[1],exclusive:true};
 let diagnostic;
 const proof=assessProduction({...args,observeAlternatives:d=>{diagnostic=d}});
 assert.deepEqual(proof,assessProduction(args));
 assert.deepEqual(diagnostic.terminalService.retain.routes,[{id:"retain",selectionProbability:1,receiptProbability:0}]);
 assert.deepEqual(diagnostic.terminalService.work.routes,[{id:"raw",selectionProbability:1,receiptProbability:0.5}]);
 assert.deepEqual(diagnostic.terminalService.work.expectedService,[{metric:"food",quantity:0.5}]);
});
