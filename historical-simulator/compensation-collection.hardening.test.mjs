import test from "node:test";
import assert from "node:assert/strict";
import {installCompensationCollection,verifyCollectionGraph,collectionActions,collectionWaitStart,collectionWaitFinish,collectionOutcome} from "./compensation-collection.mjs";
import {createR4Town,provisioningOpening,auditR4Town} from "./r4-autonomy.mjs";
import {reconstructPayroll} from "./payroll-reconstruction.mjs";

const clone=x=>structuredClone(x);

function harness(){
 const events=[],contracts=new Map(),obligations=new Map(),locations=new Map();
 const w={time:0n,revision:0};
 Object.defineProperty(w,"eventCount",{get:()=>events.length});
 const hasActor=(e,actor)=>[...(e.ranges??[]),...(e.participants?.ranges??[])].some(r=>actor>=r.start&&actor<r.end);
 w.events=(after=0,limit=Number.MAX_SAFE_INTEGER)=>clone(events.slice(after,after+limit));
 w.locate=actor=>locations.get(actor)??{template:"human",state:"susceptible",region:"market"};
 w.recordAssessment=(spec={})=>{
  const id=events.length+1,e={id,at:w.time,kind:"assessment",assessment:true,revision:w.revision,...clone(spec)};
  events.push(e);w.revision++;return clone(e);
 };
 w.entityHistory=(actor,after=0,options={})=>{
  const before=options.before??events.length+1,byKind=options.kinds?new Set(options.kinds):null,byMech=options.mechanisms?new Set(options.mechanisms):null;
  return clone(events.filter(e=>e.id>after&&e.id<before&&hasActor(e,actor)&&(!byKind||byKind.has(e.kind))&&
   (!byMech||byMech.has(e.activityId??e.interactionId??e.flowId??e.movementId??e.opportunity?.id))));
 };
 const rules=new Map(),explicit=new Map(),sources=new Map();
 let progress={tick:null,executed:new Set()};
 const executedKey=(rule,key,priority)=>JSON.stringify([priority,rule,key]);
 const scheduler={
  world:w,
  register(def){rules.set(def.id,def)},
  schedule(rule,raw){
   if(!rules.has(rule))throw Error("unknown rule");
   const k=JSON.stringify([rule,raw.key]);if(explicit.has(k))throw Error("Duplicate explicit activation");
   const t={rule,key:raw.key,at:raw.at,priority:raw.priority??0,payload:clone(raw.payload??null)};
   explicit.set(k,t);return clone(t);
  },
  hasExplicit(rule,key){return explicit.has(JSON.stringify([rule,key]))},
  hasRule(rule){return rules.has(rule)},
  getExplicit(rule,key){const t=explicit.get(JSON.stringify([rule,key]));return t?clone(t):null},
  pendingExplicit(rule){return [...explicit.values()].filter(t=>t.rule===rule).map(clone)},
  hasExecuted(rule,key,at,priority){return progress.tick===w.time&&at===w.time&&progress.executed.has(executedKey(rule,key,priority))},
  hasExecutionPassed(rule,key,at,priority){return this.hasExecuted(rule,key,at,priority)},
 };
 const competition={registerSource(id,fn,priority){sources.set(id,{fn,priority})},authorize(){return false},witness(){return null},verifyIntent(){return true}};
 const commitments={
  active:new Map(),owner(a){return this.active.get(a)??null},
  acquire(a,o){if(this.active.has(a)&&this.active.get(a)!==o)return false;if(!this.active.has(a))this.active.set(a,o);return true},
  release(a,o){if(this.active.get(a)!==o)return false;this.active.delete(a);return true},
 };
 const ledger={
  boundTo(x){return x===w},
  serviceContract(id){const c=contracts.get(id);if(!c)throw Error("Unknown service contract");return c},
  obligation(id){const o=obligations.get(id);if(!o)throw Error("Unknown payment obligation");return o},
  // Mirrors the authoritative ledger index: outstanding (incl. partially settled) service obligations of one contract.
  openServiceObligations(contract){this.openReads=(this.openReads??0)+1;return [...obligations.values()].filter(o=>o.status==="outstanding"&&o.origin?.kind==="service"&&o.origin.contract===contract).map(clone)},
 };
 function addContract({id=1,actor=0n,debtor=9n,region="market",rate=3n,until=100000n,openedAt=0n}={}){
  contracts.set(id,{id,worker:actor,debtor,region,unit:"cash.unit",rate,until,openedAt,accrual:"automatic"});return id;
 }
 function addWork({actor=0n,contract=1,jobId="job-0",workAt=0n,region="market"}={}){
  const id=events.length+1;
  events.push({id,at:workAt,kind:"resource-flow",flowKind:"production",participants:{region,template:"human",state:"susceptible",count:1n,ranges:[{start:actor,end:actor+1n}]},evidence:{employment:jobId,contract,workBoundary:workAt},causes:[contract]});
  return id;
 }
 function addObligation({actor=0n,contract=1,workEvent,workAt=0n,debtor=9n,rate=3n,remaining=rate}={}){
  const id="service:"+contract+":"+workEvent;
  obligations.set(id,{id,status:"outstanding",remaining,origin:{kind:"service",contract,event:workEvent,earnedAt:workAt},creditor:actor,debtor,unit:"cash.unit",amount:rate,issuedAt:workAt});
  return id;
 }
 function job({id="job-0",contract=1,firstAt=0n,workEvery=1n,payDelay=1n,retryEvery=1n,maxPayAttempts=1,localWork=false}={}){
  return {id,contract,firstAt,workEvery,payDelay,retryEvery,maxPayAttempts,...(localWork?{localWork:true}:{})};
 }
 function install({jobs,continuation=null,actor=0n,region="market"}={}){
  locations.set(actor,{template:"human",state:"susceptible",region});
  return installCompensationCollection(scheduler,{competition,commitments,ledger,jobs,seed:true,continuation});
 }
 function tasks(rule="employment.collection"){return [...explicit.values()].filter(t=>t.rule===rule)}
 function run(task){
  const k=JSON.stringify([task.rule,task.key]);if(!explicit.has(k))throw Error("Missing explicit task");
  explicit.delete(k);w.time=task.at;
  if(progress.tick!==w.time)progress={tick:w.time,executed:new Set()};
  rules.get(task.rule).execute({world:w,time:task.at,activation:clone(task),schedule:(id,raw)=>scheduler.schedule(id,raw),wake:()=>false});
  progress.executed.add(executedKey(task.rule,task.key,task.priority));
 }
 const resetProgress=(tick=null)=>progress={tick,executed:new Set()};
 return {w,events,contracts,obligations,locations,rules,explicit,sources,scheduler,competition,commitments,ledger,addContract,addWork,addObligation,job,install,tasks,run,resetProgress};
}

test("compensation collection rolls schedules lazily and has no per-job or total recognition cap",()=>{
 const h=harness();
 h.addContract({id:1,actor:0n,until:1000000n});
 const jobs=[h.job({contract:1,firstAt:0n,workEvery:1n,payDelay:1n,retryEvery:1n,maxPayAttempts:64})];
 const api=h.install({jobs});
 assert.equal(h.tasks().length,0,"install must not expand the full contract horizon");
 const work=h.addWork({contract:1,workAt:0n});h.addObligation({contract:1,workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 assert.equal(h.tasks().length,1,"one credit schedules only its first boundary");
 for(let i=1;i<=5000;i++){
  const id=h.addWork({contract:1,workAt:0n});h.addObligation({contract:1,workEvent:id,workAt:0n});
  api.credited({worker:0n,contract:1,jobId:"job-0",event:id,workAt:0n,witness:null});
 }
 const state=h.rules.get("employment.collection").saveState();
 assert.equal(state.credits.length,5001);
 assert.doesNotThrow(()=>h.rules.get("employment.collection").loadState(state),"checkpoint must not impose a 4096 total cap");
 assert.equal(h.rules.get("employment.collection").saveState().credits.length,5001);
});

test("recognition lifecycle retires settled and exhausted credits while preserving authoritative obligations",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 const jobs=[h.job({retryEvery:1n,maxPayAttempts:2})];
 const api=h.install({jobs});
 const work=h.addWork();const oid=h.addObligation({workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 let task=h.tasks().find(t=>t.at===0n);assert.ok(task);
 h.run(task);
 assert.equal(h.tasks().filter(t=>t.at===1n).length,1,"next retry boundary is scheduled only after the first boundary runs");
 h.obligations.get(oid).status="settled";h.obligations.get(oid).remaining=0n;
 h.run(h.tasks().find(t=>t.at===1n));
 assert.equal(h.rules.get("employment.collection").saveState().credits.length,0,"settled credit retires");
 assert.ok(h.obligations.has(oid),"authoritative obligation is independent of recognition retention");
 // Outstanding obligation reaching its final attempt retires on the cleanup boundary.
 const h2=harness();h2.addContract({id:1,until:100n});
 const api2=h2.install({jobs:[h2.job({retryEvery:1n,maxPayAttempts:1})]});
 const w2=h2.addWork(),o2=h2.addObligation({workEvent:w2,workAt:0n});
 api2.credited({worker:0n,contract:1,jobId:"job-0",event:w2,workAt:0n,witness:null});
 h2.run(h2.tasks().find(t=>t.at===0n));
 assert.ok(h2.tasks().some(t=>t.at===1n),"cleanup boundary after last attempt is scheduled");
 h2.run(h2.tasks().find(t=>t.at===1n));
 assert.equal(h2.rules.get("employment.collection").saveState().credits.length,0);
 assert.equal(h2.obligations.get(o2).status,"outstanding","expired recognition does not settle or discard the debt");
});

test("more than 32 aligned obligations aggregate and verify without arbitration failure",()=>{
 const h=harness();const jobs=[],contracts=[];
 for(let i=0;i<40;i++){
  const contract=1+i;h.addContract({id:contract,actor:0n,until:1000n,rate:3n});
  const j=h.job({id:"job-"+i,contract,firstAt:0n,workEvery:1n,payDelay:1n,retryEvery:1n,maxPayAttempts:1});
  jobs.push(j);
  const work=h.addWork({contract,jobId:"job-"+i,workAt:0n});h.addObligation({contract,workEvent:work,workAt:0n,rate:3n});
  contracts.push({contract,work});
 }
 const api=h.install({jobs});
 for(let i=0;i<40;i++)api.credited({worker:0n,contract:contracts[i].contract,jobId:"job-"+i,event:contracts[i].work,workAt:0n,witness:null});
 const task=h.tasks().find(t=>t.at===0n);assert.ok(task);
 const source=h.sources.get("employment.collection").fn;
 const offer=source(clone(task),0n,false);
 assert.ok(offer,"arbitration must not throw above 32 aligned obligations");
 assert.equal(offer.context.collection.obligations.length,40);
 assert.equal(offer.context.collection.amount,120n);
 const offerObj={id:"choice-0",causes:clone(offer.context.collection.causes),input:{duration:1n,context:{kind:"compensationCollection",collection:offer.context.collection}}};
 const d={actor:0n,at:0n,openingEventCount:h.events.length,offers:[offerObj],decision:{selected:"choice-0"},
  input:{graph:{roots:{"choice-0":"choice-0"},initial:{},actions:collectionActions("choice-0",1n,offer.context.collection)}}};
 h.events.push({id:h.events.length+1,at:0n,kind:"activity",activityId:"shared.cognitive-choice.v1",assessment:true,region:"market",template:"human",state:"susceptible",count:1n,ranges:[{start:0n,end:1n}],causes:[],evidence:{cognitiveChoice:d}});
 assert.equal(verifyCollectionGraph(h.w,{d,offer:offerObj,collection:offer.context.collection,ledger:h.ledger,jobForContract:id=>jobs.find(j=>j.contract===id),home:"home-0",leg:1n}),true);
});

test("malformed optional home continuation is omitted without suppressing collection",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 const jobs=[h.job({retryEvery:1n,maxPayAttempts:2})];
 const api=h.install({jobs,continuation:()=>({homeRoute:{origin:"elsewhere",region:"market"}})});
 const work=h.addWork();h.addObligation({workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 const offer=h.sources.get("employment.collection").fn(clone(h.tasks()[0]),0n,false);
 assert.ok(offer);assert.equal(offer.context.collection.homeRoute,undefined);
});
test("throwing optional home forecast is omitted without suppressing collection",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 const api=h.install({jobs:[h.job({retryEvery:1n,maxPayAttempts:2})],continuation:()=>{throw Error("forecast unavailable")}});
 const work=h.addWork();h.addObligation({workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 const offer=h.sources.get("employment.collection").fn(clone(h.tasks()[0]),0n,false);
 assert.ok(offer);assert.equal(offer.context.collection.homeRoute,undefined);
});

test("finish validation failure releases the owned commitment",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 h.install({jobs:[h.job()]});
 h.commitments.active.set(0n,"employment.collection:0");
 const rule=h.rules.get("employment.collection");
 assert.throws(()=>rule.execute({world:h.w,time:1n,activation:{key:"finish:0",at:1n,priority:7,payload:{actor:0n,start:999,decision:999}},schedule:()=>{},wake:()=>false}),/Invalid pending compensation collection wait/);
 assert.equal(h.commitments.owner(0n),null,"commitment is released even when finish validation throws");
});

test("paymentCollection validates the strandedReturns dependency and collection graphs do not require an atHome metric without a home route",()=>{
 const scenario="payment-collection-enabled";
 // A configuration valid for every earlier policy field still fails on the
 // explicit paymentCollection/strandedReturns dependency, not an unrelated one.
 assert.throws(()=>createR4Town({scenario,dailyOverrides:{awayRecovery:true,strandedReturns:false}}),/Invalid compensation collection policy/);
 // Direct graph verification still accepts a collection decision with no
 // atHome metric when no optional home continuation is present.
 const h=harness();h.addContract({id:1,until:100n});
 const jobs=[h.job({retryEvery:1n,maxPayAttempts:2})];
 const api=h.install({jobs,continuation:()=>null});
 const work=h.addWork();const oid=h.addObligation({workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 const task=h.tasks().find(t=>t.at===0n);assert.ok(task);
 const offer=clone(h.sources.get("employment.collection").fn(task,0n,false));
 assert.ok(offer);assert.equal(offer.context.collection.homeRoute,undefined);
 const offerObj={id:"choice-0",causes:clone(offer.context.collection.causes),input:{duration:1n,context:{kind:"compensationCollection",collection:offer.context.collection}}};
 const d={actor:0n,at:0n,openingEventCount:h.events.length,offers:[offerObj],decision:{selected:"choice-0"},
  input:{graph:{roots:{"choice-0":"choice-0"},initial:{},actions:collectionActions("choice-0",1n,offer.context.collection)}}};
 h.events.push({id:h.events.length+1,at:0n,kind:"activity",activityId:"shared.cognitive-choice.v1",assessment:true,region:"market",template:"human",state:"susceptible",count:1n,ranges:[{start:0n,end:1n}],causes:[],evidence:{cognitiveChoice:d}});
 assert.equal(verifyCollectionGraph(h.w,{d,offer:offerObj,collection:offer.context.collection,ledger:h.ledger,jobForContract:id=>jobs.find(j=>j.contract===id),home:"home-0",leg:null}),true);
 assert.ok(oid);
});

test("restored collection simulation continues exactly beyond the original eight-day horizon",()=>{
 const scenario="payment-collection-enabled";
 const t=createR4Town({scenario,days:8,households:4});provisioningOpening(t,{recognizeHome:true});
 t.scheduler.advance(180n);
 const restored=createR4Town({scenario,days:8,households:4,checkpoint:t.checkpoint()});
 t.scheduler.advance(240n);while(!restored.scheduler.advance(240n,{budget:31}).complete){}
 assert.deepEqual(restored.checkpoint(),t.checkpoint());
 assert.ok(t.world.eventCount>0);
});

test("wait presence holds through the payment attempt and external displacement still permits failed settlement",()=>{
 const scenario="payment-collection-enabled";
 const t=createR4Town({scenario});provisioningOpening(t,{recognizeHome:true});
 let startEvent=null,boundary=null;
 for(let tick=1n;tick<=78n;tick++){
  t.scheduler.advance(tick);
  const found=t.world.events().find(e=>e.at===tick&&e.activityId===collectionWaitStart);
  if(found){startEvent=found;boundary=tick;break;}
 }
 assert.ok(startEvent,"expected a selected collection wait in the reference fixture");
 const cp=t.checkpoint();
 const tampered=clone(cp),rules=tampered.scheduler.rules.find(r=>r.id==="employment.collection");
 assert.ok(rules&&Array.isArray(rules.state?.credits)&&rules.state.credits.length>0);
 const collectTask=tampered.scheduler.explicit.find(e=>e.rule==="employment.collection"&&e.key.startsWith("collect:"));
 assert.ok(collectTask,"checkpoint should retain a pending collection boundary task");
 tampered.scheduler.explicit=tampered.scheduler.explicit.filter(e=>e!==collectTask);
 assert.throws(()=>createR4Town({scenario,checkpoint:tampered}),/Invalid compensation recognition checkpoint tasks/);
 const settle=createR4Town({scenario,checkpoint:cp});
 const displace=createR4Town({scenario,checkpoint:cp});
 const d=startEvent.evidence.collection,actor=d.actor,obligation=d.obligations[0].obligation;
 const otherHome=t.layout.homes.find(h=>h.actor!==actor).home;
 displace.world.transferEntity({ordinal:actor,to:otherHome,reason:"Authored external displacement during wait",expectedRevision:displace.world.revision});
 settle.scheduler.advance(boundary+1n);displace.scheduler.advance(boundary+1n);
 const settledRows=settle.world.events();
 const finish=settledRows.find(e=>e.at===boundary+1n&&e.activityId===collectionWaitFinish&&e.evidence.collection.start===startEvent.id);
 assert.ok(finish,"voluntary wait completes when presence is continuous");
 const repayment=settledRows.find(e=>e.at===boundary+1n&&e.interactionId==="economy.repayment.v1"&&e.evidence.request.id===obligation&&e.evidence.outcome==="settled");
 if(repayment)assert.ok(finish.id>repayment.id,"wait finish must release after priority-6 payroll");
 const displacedRows=displace.world.events();
 assert.ok(!displacedRows.some(e=>e.at===boundary+1n&&e.activityId===collectionWaitFinish&&e.evidence.collection.start===startEvent.id),"displaced actor does not record a completed voluntary presence interval");
 const displacedOutcome=displacedRows.find(e=>e.at===boundary+1n&&e.activityId==="employment.compensation-outcome.v1"&&e.evidence?.collectionOutcome?.outcome==="external-displacement"&&e.evidence.collectionOutcome.wait===startEvent.id);
 assert.ok(displacedOutcome,"external displacement is explicitly recorded rather than inferred from a missing finish");
 assert.equal(displace.ledger.obligation(obligation).status,"outstanding");
 assert.ok(displace.ledger.obligation(obligation).remaining>0n);
 assert.ok(!displacedRows.some(e=>e.interactionId==="economy.repayment.v1"&&e.evidence.request.id===obligation));
});

test("late recognition schedules an aligned future boundary or drops exhausted recognition",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 const api=h.install({jobs:[h.job({retryEvery:2n,maxPayAttempts:2})]});
 const work=h.addWork({workAt:0n});h.addObligation({workEvent:work,workAt:0n});
 h.w.time=1n;
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 assert.deepEqual(h.tasks().map(t=>t.at),[2n],"past first boundary rolls to the next aligned attempt");
 const rr=h.rules.get("employment.collection").saveState();assert.equal(rr.credits.length,1);
 const h2=harness();h2.addContract({id:1,until:100n});
 const api2=h2.install({jobs:[h2.job({retryEvery:2n,maxPayAttempts:1})]});
 const w2=h2.addWork({workAt:0n});h2.addObligation({workEvent:w2,workAt:0n});
 h2.w.time=1n;
 api2.credited({worker:0n,contract:1,jobId:"job-0",event:w2,workAt:0n,witness:null});
 assert.equal(h2.tasks().length,0);
 assert.equal(h2.rules.get("employment.collection").saveState().credits.length,0,"no future attempt means recognition is not retained");
});

test("partial settlement is reconstructed from historical repayment evidence and verified",()=>{
 const h=harness();h.addContract({id:1,until:100n,rate:3n});
 const jobs=[h.job({retryEvery:2n,maxPayAttempts:2})];
 const api=h.install({jobs});h.w.time=0n;
 const work=h.addWork({workAt:0n});const oid=h.addObligation({workEvent:work,workAt:0n,rate:3n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 h.events.push({id:h.events.length+1,at:0n,kind:"interaction",interactionId:"economy.repayment.v1",region:"market",ranges:[{start:0n,end:1n}],causes:[work],evidence:{request:{id:oid,reduction:1n},outcome:"settled",change:{applied:1n,requested:1n,before:3n,after:2n},postings:[]}});
 h.obligations.get(oid).remaining=2n;
 h.w.time=2n;
 const task={key:"collect:0:2",at:2n,priority:10,payload:{actor:0n}};
 const offer=h.sources.get("employment.collection").fn(clone(task),0n,false);
 assert.ok(offer);assert.equal(offer.context.collection.amount,2n);assert.equal(offer.context.collection.obligations[0].amount,2n);
 const offerObj={id:"choice-0",causes:clone(offer.context.collection.causes),input:{duration:1n,context:{kind:"compensationCollection",collection:offer.context.collection}}};
 const d={actor:0n,at:2n,openingEventCount:h.events.length,offers:[offerObj],decision:{selected:"choice-0"},
  input:{graph:{roots:{"choice-0":"choice-0"},initial:{},actions:collectionActions("choice-0",1n,offer.context.collection)}}};
 h.events.push({id:h.events.length+1,at:2n,kind:"activity",activityId:"shared.cognitive-choice.v1",assessment:true,region:"market",template:"human",state:"susceptible",count:1n,ranges:[{start:0n,end:1n}],causes:[],evidence:{cognitiveChoice:d}});
 assert.equal(verifyCollectionGraph(h.w,{d,offer:offerObj,collection:offer.context.collection,ledger:h.ledger,jobForContract:id=>jobs.find(j=>j.contract===id),home:"home-0",leg:1n}),true);
 const bad=clone(offerObj);bad.input.context.collection.amount=3n;
 assert.throws(()=>verifyCollectionGraph(h.w,{d,offer:bad,collection:bad.input.context.collection,ledger:h.ledger,jobForContract:id=>jobs.find(j=>j.contract===id),home:"home-0",leg:1n}),/Invalid ranked compensation collection/);
});

test("all malformed optional home-route fields are omitted without suppressing collection",()=>{
 const base={version:1,profile:"p",site:"residence.home-0",origin:"market",region:"home-0",travelTicks:2n,travelEffort:1n,successBps:5000,siteEvent:1,nodes:["market","home-0"],edges:[{edge:"edge-0",ticks:2n,sourceEvent:1}],causes:[1]};
 for(const bad of [{...base,travelTicks:2},{...base,travelEffort:1},{...base,successBps:10001},{...base,causes:"bad"},{...base,nodes:"market"},{...base,edges:[{edge:"edge-0",ticks:2}]}]){
  const h=harness();h.addContract({id:1,until:100n});
  const api=h.install({jobs:[h.job({retryEvery:1n,maxPayAttempts:2})],continuation:()=>({homeRoute:bad})});
  const work=h.addWork();h.addObligation({workEvent:work,workAt:0n});
  api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
  const offer=h.sources.get("employment.collection").fn(clone(h.tasks()[0]),0n,false);
  assert.ok(offer);assert.equal(offer.context.collection.homeRoute,undefined);
 }
});

test("verifier rejects a decision recorded outside the payment location",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 const jobs=[h.job({retryEvery:1n,maxPayAttempts:2})];
 const api=h.install({jobs});const work=h.addWork();h.addObligation({workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 const offer=h.sources.get("employment.collection").fn(clone(h.tasks()[0]),0n,false);
 const offerObj={id:"choice-0",causes:clone(offer.context.collection.causes),input:{duration:1n,context:{kind:"compensationCollection",collection:offer.context.collection}}};
 const d={actor:0n,at:0n,openingEventCount:h.events.length,offers:[offerObj],decision:{selected:"choice-0"},
  input:{graph:{roots:{"choice-0":"choice-0"},initial:{},actions:collectionActions("choice-0",1n,offer.context.collection)}}};
 h.events.push({id:h.events.length+1,at:0n,kind:"activity",activityId:"shared.cognitive-choice.v1",assessment:true,region:"elsewhere",template:"human",state:"susceptible",count:1n,ranges:[{start:0n,end:1n}],causes:[],evidence:{cognitiveChoice:d}});
 assert.throws(()=>verifyCollectionGraph(h.w,{d,offer:offerObj,collection:offer.context.collection,ledger:h.ledger,jobForContract:id=>jobs.find(j=>j.contract===id),home:"home-0",leg:1n}),/Invalid ranked compensation collection/);
});

test("incompatible commitment is recorded as a distinct opportunity outcome without starting a wait",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 const api=h.install({jobs:[h.job({retryEvery:1n,maxPayAttempts:2})]});
 const work=h.addWork();h.addObligation({workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 h.commitments.active.set(0n,"other.commitment");
 h.run(h.tasks().find(t=>t.at===0n));
 assert.ok(!h.events.some(e=>e.activityId===collectionWaitStart));
 const outcome=h.events.find(e=>e.activityId==="employment.compensation-outcome.v1");
 assert.ok(outcome);assert.equal(outcome.evidence.collectionOutcome.stage,"opportunity");
 assert.equal(outcome.evidence.collectionOutcome.outcome,"incompatible-commitment");
 assert.equal(h.commitments.owner(0n),"other.commitment");
});

// ---- Acceptance-assessment corrections: completeness, observability, discovery, lifecycle ----
const outcomesOf=h=>h.events.filter(e=>e.activityId==="employment.compensation-outcome.v1").map(e=>e.evidence.collectionOutcome);
function credited(h,{retryEvery=1n,maxPayAttempts=2}={}){
 h.addContract({id:1,until:100n});
 const api=h.install({jobs:[h.job({retryEvery,maxPayAttempts,payDelay:3n})]});
 const work=h.addWork(),oid=h.addObligation({workEvent:work,workAt:0n});
 api.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 return {api,work,oid};
}
test("coordinated omission of a recognition credit and its pending task is rejected against authoritative payroll",()=>{
 const h=harness();h.rules.set("employment",{id:"employment",execute(){}});
 const {work}=credited(h);
 h.scheduler.schedule("employment",{key:"pay:job-0:"+work,at:3n,payload:{kind:"pay",config:{id:"job-0",contract:1},event:work,attempt:1}});
 const rule=h.rules.get("employment.collection"),saved=rule.saveState();
 assert.equal(saved.credits.length,1);
 assert.doesNotThrow(()=>{rule.loadState(saved);rule.loaded()},"intact checkpoint restores");
 // Single omission (credit only) leaves an orphaned task; both omissions are internally consistent.
 const dropCredit={...saved,credits:[]};
 rule.loadState(dropCredit);assert.throws(()=>rule.loaded(),/Invalid compensation recognition checkpoint tasks/);
 for(const t of h.tasks())h.explicit.delete(JSON.stringify([t.rule,t.key]));
 rule.loadState(dropCredit);
 assert.throws(()=>rule.loaded(),/Incomplete compensation recognition checkpoint/,"credit and pending collection task both omitted");
 // A settled obligation with a still-pending payroll task does not require recognition.
 h.obligations.get("service:1:"+work).status="settled";h.obligations.get("service:1:"+work).remaining=0n;
 rule.loadState(dropCredit);assert.doesNotThrow(()=>rule.loaded());
});
test("coordinated omission is rejected when restoring a real town checkpoint and getExplicit is a keyed copy",()=>{
 const scenario="payment-collection-enabled";
 const t=createR4Town({scenario});provisioningOpening(t,{recognizeHome:true});
 for(let tick=1n;tick<=64n;tick++)t.scheduler.advance(tick);
 const cp=t.checkpoint();
 const rules=cp.scheduler.rules.find(r=>r.id==="employment.collection");
 assert.ok(rules.state.credits.length>1,"fixture has several recognized credits");
 const victim=rules.state.credits[0].actor;
 const bad=clone(cp),brule=bad.scheduler.rules.find(r=>r.id==="employment.collection");
 brule.state.credits=brule.state.credits.filter(c=>c.actor!==victim);
 bad.scheduler.explicit=bad.scheduler.explicit.filter(e=>!(e.rule==="employment.collection"&&e.key.startsWith("collect:"+victim+":")));
 assert.throws(()=>createR4Town({scenario,checkpoint:bad}),/Incomplete compensation recognition checkpoint/);
 const ok=createR4Town({scenario,checkpoint:cp});assert.deepEqual(ok.checkpoint(),cp);
 const pending=cp.scheduler.explicit.find(e=>e.rule==="employment.collection"&&e.key.startsWith("collect:"));
 const got=ok.scheduler.getExplicit("employment.collection",pending.key);
 assert.equal(got.key,pending.key);got.payload.actor=-1n;
 assert.notEqual(ok.scheduler.getExplicit("employment.collection",pending.key).payload.actor,-1n,"copy, not live reference");
 assert.equal(ok.scheduler.getExplicit("employment.collection","collect:none"),null);
 assert.equal(ok.scheduler.getExplicit("unknown.rule",pending.key),null);
});
test("outcome assessments expose only observable facts; employer liquidity is an attributed statement, never an objective cause",()=>{
 const base={version:1,actor:0n,contract:1,jobId:"job-0",obligation:"service:1:1",workEvent:1,attempt:1,at:1n,debtor:9n,workerEligible:true,debtorEligible:true};
 const run=attempt=>{
  const h=harness();const {api}=credited(h);
  h.w.time=1n;api.paymentAttempt({...base,...attempt});
  const out=outcomesOf(h);assert.equal(out.length,1);return out[0];
 };
 // Remote worker: the employer's refusal, balance and location are unobservable.
 const away=run({workerAtLocation:false,debtorAtLocation:true,outcome:"tender-declined",declaredReason:"insufficient-liquidity"});
 assert.equal(away.outcome,"absent-from-payment-location");assert.equal(away.employerStatement,undefined);
 assert.ok(!JSON.stringify(away,(_,v)=>typeof v==="bigint"?String(v):v).includes("liquidity"));
 const awayEmployerAbsent=run({workerAtLocation:false,debtorAtLocation:false,outcome:"tender-declined",declaredReason:"insufficient-liquidity"});
 assert.equal(awayEmployerAbsent.outcome,away.outcome,"remote employer presence must not change the worker's own record");
 assert.deepEqual({...awayEmployerAbsent},{...away});
 // Present worker, absent employer: no statement can have been made.
 const absent=run({workerAtLocation:true,debtorAtLocation:false,outcome:"tender-declined",declaredReason:"insufficient-liquidity"});
 assert.equal(absent.outcome,"counterparty-absent");assert.equal(absent.employerStatement,undefined);
 // Present employer who declines with a stated reason: claim attributed to the employer, no objective cause.
 const declined=run({workerAtLocation:true,debtorAtLocation:true,outcome:"tender-declined",declaredReason:"insufficient-liquidity"});
 assert.equal(declined.outcome,"payment-not-received");
 assert.deepEqual(declined.employerStatement,{by:9n,reason:"insufficient-liquidity",asserted:true});
 // Settlement refusal details (ledger issues, event id, balances) never enter the worker's record.
 const failed=run({workerAtLocation:true,debtorAtLocation:true,outcome:"failed-economic-settlement",issues:["debtor balance 0"],ledgerEvent:77,applied:0n,remaining:3n});
 assert.equal(failed.outcome,"payment-not-received");
 for(const k of ["issues","ledgerEvent","employerStatement","applied","remaining"])assert.equal(failed[k],undefined,k);
 // An actual receipt is observable (the amount), but the ledger's remaining balance and internal event
 // identifier are not copied into the evidence: the repayment event is only a causal (provenance) link.
 const h=harness();const {api}=credited(h);h.w.time=1n;
 api.paymentAttempt({...base,workerAtLocation:true,debtorAtLocation:true,outcome:"partial-settlement",ledgerEvent:5,applied:2n,remaining:1n});
 const record=h.events.find(e=>e.activityId===collectionOutcome),paid=record.evidence.collectionOutcome;
 assert.equal(paid.outcome,"partial-settlement");assert.equal(paid.applied,2n);
 for(const k of ["remaining","ledgerEvent"])assert.equal(paid[k],undefined,k);
 assert.ok(record.causes.includes(5),"repayment event remains provenance");
});
test("integrated outcome journal never records unobserved employer liquidity or ledger refusal details",()=>{
 const t=createR4Town({scenario:"payment-collection-enabled"});provisioningOpening(t,{recognizeHome:true});
 for(let tick=1n;tick<=96n;tick++)t.scheduler.advance(tick);
 const rows=t.world.events().filter(e=>e.activityId===collectionOutcome).map(e=>e.evidence.collectionOutcome);
 assert.ok(rows.length>0);
 const allowed=new Set(["settled","partial-settlement","payment-not-received","counterparty-absent","counterparty-ineligible","worker-ineligible","external-displacement","absent-from-payment-location","incompatible-commitment"]);
 for(const r of rows){assert.ok(allowed.has(r.outcome),r.outcome);assert.equal(r.issues,undefined);if(r.outcome!=="settled"&&r.outcome!=="partial-settlement")assert.equal(r.ledgerEvent,undefined);}
});
test("payment attempts read the pending wait by key and never enumerate pending tasks",()=>{
 const h=harness();const {api}=credited(h);
 h.w.time=1n;
 // Many unrelated simultaneous waits.
 for(let a=1n;a<=300n;a++)h.scheduler.schedule("employment.collection",{key:"finish:"+a,at:5n,payload:{actor:a,start:10+Number(a),decision:1}});
 h.scheduler.schedule("employment.collection",{key:"finish:0",at:5n,payload:{actor:0n,start:4,decision:1}});
 let lookups=0;const get=h.scheduler.getExplicit;
 h.scheduler.getExplicit=(...a)=>{lookups++;return get(...a)};
 h.scheduler.pendingExplicit=()=>{throw Error("paymentAttempt must not enumerate pending tasks")};
 api.paymentAttempt({version:1,actor:0n,contract:1,jobId:"job-0",obligation:"service:1:1",workEvent:1,attempt:1,at:1n,workerEligible:true,debtorEligible:true,workerAtLocation:false,debtorAtLocation:true,outcome:"tender-declined"});
 assert.equal(lookups,1);
 const out=outcomesOf(h);assert.equal(out.length,1);assert.equal(out[0].outcome,"external-displacement");assert.equal(out[0].wait,4);
});
test("expired registrations without credits are released by expiry, not retained or scanned",()=>{
 const h=harness();
 const jobs=[];for(let i=1;i<=500;i++){h.addContract({id:i,until:BigInt(10+i),actor:BigInt(i)});jobs.push(h.job({id:"job-"+i,contract:i}));}
 const api=h.install({jobs,actor:1n});
 assert.equal(api.stats().jobs,500);assert.equal(api.stats().credits,0);
 h.w.time=260n;
 api.paymentAttempt({actor:1n,contract:1,workEvent:1});
 assert.equal(api.stats().jobs,250,"exactly the registrations whose contract ended by now are released");
 h.w.time=1000n;api.paymentAttempt({actor:1n,contract:1,workEvent:1});
 assert.deepEqual(api.stats(),{jobs:0,credits:0,expiryQueue:0});
 // An expired registration backing an outstanding credit is retained until the credit retires.
 const g=harness();g.addContract({id:1,until:3n});
 const gapi=g.install({jobs:[g.job({retryEvery:5n,payDelay:5n,maxPayAttempts:3})]});
 const work=g.addWork({workAt:0n}),oid=g.addObligation({workEvent:work,workAt:0n});
 gapi.credited({worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null});
 g.w.time=6n;gapi.paymentAttempt({actor:1n,contract:1,workEvent:1});
 assert.deepEqual(gapi.stats(),{jobs:1,credits:1,expiryQueue:0},"expired contract keeps the registration while payment recognition is live");
 g.obligations.get(oid).status="settled";g.obligations.get(oid).remaining=0n;
 g.run(g.tasks().find(t=>t.key.startsWith("collect:")));
 assert.deepEqual(gapi.stats(),{jobs:0,credits:0,expiryQueue:0},"released once the last credit retires");
 // Restoration releases expired credit-free registrations as well.
 const r=harness();r.rules.set("employment",{id:"employment",execute(){}});r.addContract({id:1,until:5n});r.w.time=50n;
 const rapi=r.install({jobs:[r.job()]});
 const rr=r.rules.get("employment.collection");rr.loadState(rr.saveState());rr.loaded();
 assert.deepEqual(rapi.stats(),{jobs:0,credits:0,expiryQueue:0});
});
test("completeness validation requires authoritative open-obligation evidence and consults it on restore",()=>{
 const h=harness();h.addContract({id:1,until:100n});
 const noIndex={...h.ledger,openServiceObligations:undefined};
 assert.throws(()=>installCompensationCollection(h.scheduler,{competition:h.competition,commitments:h.commitments,ledger:{...noIndex,boundTo:()=>true},jobs:[h.job()],seed:true}),/Invalid compensation collection provider/);
 const {api}=credited(h);void api;
 const rule=h.rules.get("employment.collection");h.ledger.openReads=0;
 rule.loadState(rule.saveState());rule.loaded();
 assert.equal(h.ledger.openReads,1,"one authoritative index read per registered job, independent of any saved or scheduled component");
});

// ---- Authoritative payroll reconstruction: checkpoint completeness, legitimate states, scaling ----
function loadedAt(h,time,saved,patch={}){
 const rule=h.rules.get("employment.collection");h.w.time=time;
 rule.loadState({...saved,...patch});return ()=>rule.loaded();
}
test("coordinated omission of credit, collection task and payroll task is detected from ledger evidence alone",()=>{
 const h=harness();credited(h);// deliberately no employment rule and no pay task
 const rule=h.rules.get("employment.collection"),saved=rule.saveState();
 for(const t of h.tasks())h.explicit.delete(JSON.stringify([t.rule,t.key]));
 for(const time of [0n,2n,3n]){ // scheduled, scheduled, boundary-with-next
  assert.throws(loadedAt(h,time,saved,{credits:[]}),/Incomplete compensation recognition checkpoint/,"omitted at "+time);
 }
 const oid="service:1:"+saved.credits[0].workEvent;
 h.obligations.get(oid).status="settled";h.obligations.get(oid).remaining=0n;
 assert.doesNotThrow(loadedAt(h,0n,saved,{credits:[]}),"a settled obligation needs no recognition");
});
test("legitimate outstanding obligations without a pending attempt or recognition restore cleanly",()=>{
 const h=harness();const {work,oid}=credited(h);// attempts at 3 and 4
 const rule=h.rules.get("employment.collection"),saved=rule.saveState();
 for(const t of h.tasks())h.explicit.delete(JSON.stringify([t.rule,t.key]));
 // Before the final attempt executes at its own tick, both the attempt and its
 // recognition credit are still required; an omitted final attempt is no longer ambiguous.
 assert.throws(loadedAt(h,4n,saved,{credits:[]}),/Incomplete compensation recognition checkpoint/,"final attempt not yet executed requires recognition");
 // After that attempt actually executed, the outstanding obligation is exhausted
 // and legitimately needs neither pending attempt nor recognition credit.
 h.rules.set("employment",{id:"employment",execute(){}});
 h.scheduler.schedule("employment",{key:"pay:job-0:"+work,at:4n,priority:6,payload:{}});
 h.run(h.tasks().length?h.tasks()[0]:{rule:"employment",key:"pay:job-0:"+work,at:4n,priority:6,payload:{}});
 assert.doesNotThrow(loadedAt(h,4n,saved,{credits:[]}),"final attempt executed at the boundary needs no credit");
 for(const time of [5n,50n])assert.doesNotThrow(loadedAt(h,time,saved,{credits:[]}),"exhausted at "+time);
 assert.equal(h.obligations.get(oid).status,"outstanding");
 // An obligation accrued by other (non-provider) work has no payroll expectation at all.
 const o=harness();credited(o);const other=o.addWork({jobId:"someone-else"});o.addObligation({workEvent:other,workAt:0n});
 const orule=o.rules.get("employment.collection");assert.equal(orule.saveState().credits.length,1);
 assert.doesNotThrow(()=>orule.loaded(),"other-accrual obligation requires no credit");
 void work;
 // A partially settled obligation with an attempt ahead remains outstanding and still requires its credit.
 const p=harness();const c=credited(p);p.obligations.get(c.oid).remaining=1n;
 const prule=p.rules.get("employment.collection"),psaved=prule.saveState();
 assert.doesNotThrow(loadedAt(p,0n,psaved));
 for(const t of p.tasks())p.explicit.delete(JSON.stringify([t.rule,t.key]));
 assert.throws(loadedAt(p,0n,psaved,{credits:[]}),/Incomplete compensation recognition checkpoint/);
});
test("restoration accepts a budget-limited mid-tick boundary and rejects only a genuinely stale credit",()=>{
 const h=harness();const {work}=credited(h);// collect boundaries at 2,3 then retirement tick 4
 const rule=h.rules.get("employment.collection"),saved=rule.saveState();
 const first=h.tasks()[0];assert.equal(first.at,2n);
 assert.doesNotThrow(loadedAt(h,2n,saved),"task at the restoration tick not yet executed");
 h.run(first);// executes boundary 2 and schedules 3
 assert.doesNotThrow(()=>{h.w.time=2n;rule.loaded()},"same tick after the task ran");
 h.run(h.tasks().find(t=>t.at===3n));// schedules the retirement tick 4
 assert.deepEqual(h.tasks().map(t=>Number(t.at)).sort(),[4]);
 assert.doesNotThrow(()=>{h.w.time=3n;rule.loaded()},"retirement tick pending, last attempt boundary before it");
 assert.doesNotThrow(()=>{h.w.time=4n;rule.loaded()},"retirement tick pending but not yet executed");
 const stale=rule.saveState();assert.equal(stale.credits[0].workEvent,work);
 assert.throws(loadedAt(h,6n,stale),/Invalid compensation recognition checkpoint tasks/,"credit that should have retired by now");
});
test("a collection task whose boundary disagrees with its key is rejected at restoration, not at execution",()=>{
 const h=harness();credited(h);
 const rule=h.rules.get("employment.collection"),saved=rule.saveState();
 assert.doesNotThrow(loadedAt(h,0n,saved));
 const task=h.tasks()[0];assert.equal(task.key,"collect:0:"+task.at);
 const live=[...h.explicit.values()].find(x=>x.key===task.key);live.at=task.at+1n;
 assert.throws(loadedAt(h,0n,saved),/Invalid compensation recognition checkpoint tasks/);
});
test("duplicate recognition and scheduling are idempotent and a forged duplicate is rejected",()=>{
 const h=harness();const {api,work}=credited(h);
 const payload={worker:0n,contract:1,jobId:"job-0",event:work,workAt:0n,witness:null};
 api.credited(payload);api.credited(payload);
 assert.equal(api.stats().credits,1);assert.equal(h.tasks().length,1,"one pending boundary, not two");
 const rule=h.rules.get("employment.collection"),saved=rule.saveState();
 assert.throws(()=>rule.loadState({...saved,credits:[saved.credits[0],{...saved.credits[0]}]}),/Duplicate compensation recognition/);
 assert.throws(()=>h.scheduler.schedule("employment.collection",{key:h.tasks()[0].key,at:2n,payload:{actor:0n}}),/Duplicate explicit/);
});
test("restoration validation reads only the open obligations, independent of settled history, and mutates nothing",()=>{
 const measure=n=>{
  const h=harness();h.addContract({id:1,until:10_000_000n});
  const api=h.install({jobs:[h.job({payDelay:3n,retryEvery:1n,maxPayAttempts:2,workEvery:1n})]});
  for(let i=0;i<n;i++){const wk=h.addWork({workAt:BigInt(i)}),oid=h.addObligation({workEvent:wk,workAt:BigInt(i)});h.obligations.get(oid).status="settled";h.obligations.get(oid).remaining=0n}
  for(let i=n;i<n+3;i++){const wk=h.addWork({workAt:BigInt(i)});h.addObligation({workEvent:wk,workAt:BigInt(i)});h.w.time=BigInt(i);api.credited({worker:0n,contract:1,jobId:"job-0",event:wk,workAt:BigInt(i),witness:null})}
  const rule=h.rules.get("employment.collection"),saved=rule.saveState();rule.loadState(saved);
  let reads=0;const ev=h.w.events;h.w.events=(...a)=>{reads++;return ev(...a)};
  const before=[h.events.length,h.w.revision];
  rule.loaded();h.w.events=ev;
  assert.deepEqual([h.events.length,h.w.revision],before,"validation is read-only");
  return reads;
 };
 const small=measure(20),large=measure(20000);
 assert.equal(small,3,"one journal read per open provider obligation");
 assert.equal(large,small,"journal reads do not grow with 20,000 settled obligations");
});
test("execution progress resolves same-tick collection boundaries without repeated or omitted opportunities",()=>{
 {const h=harness();credited(h);const rule=h.rules.get("employment.collection"),saved=rule.saveState(),t2=h.tasks().find(t=>t.at===2n);
  assert.ok(t2);assert.doesNotThrow(loadedAt(h,2n,saved),"unexecuted boundary pending at restoration tick");
  h.explicit.delete(JSON.stringify([t2.rule,t2.key]));
  assert.throws(loadedAt(h,2n,saved),/Invalid compensation recognition checkpoint tasks/,"omitted unexecuted collection boundary is rejected");}
 {const h=harness();credited(h);const rule=h.rules.get("employment.collection"),t2=h.tasks().find(t=>t.at===2n);
  h.run(t2);assert.ok(h.tasks().some(t=>t.at===3n),"executed boundary schedules only the next boundary");
  assert.doesNotThrow(loadedAt(h,2n,rule.saveState()),"executed boundary restores with its next boundary");
  h.scheduler.schedule("employment.collection",{key:t2.key,at:2n,priority:10,payload:{actor:0n}});
  assert.throws(loadedAt(h,2n,rule.saveState()),/Invalid compensation recognition checkpoint tasks/,"repeated executed boundary is rejected");}
 {const h=harness();const {work}=credited(h);h.rules.set("employment",{id:"employment",execute(){}});const rule=h.rules.get("employment.collection");
  h.run(h.tasks().find(t=>t.at===2n));h.run(h.tasks().find(t=>t.at===3n));
  const cleanup=h.tasks().find(t=>t.at===4n);assert.ok(cleanup,"final boundary schedules cleanup at retirement tick");
  h.scheduler.schedule("employment",{key:"pay:job-0:"+work,at:4n,priority:6,payload:{}});
  h.w.time=4n;const withCredit=rule.saveState(),withCleanup=rule.saveState();
  assert.doesNotThrow(()=>{h.w.time=4n;rule.loadState(withCredit);rule.loaded()},"unexecuted cleanup with final attempt still pending restores");
  h.explicit.delete(JSON.stringify([cleanup.rule,cleanup.key]));
  assert.throws(()=>{h.w.time=4n;rule.loadState(withCredit);rule.loaded()},/Invalid compensation recognition checkpoint tasks/,"omitted cleanup boundary is rejected");
  h.scheduler.schedule("employment.collection",{key:cleanup.key,at:4n,priority:10,payload:cleanup.payload});void withCleanup;
  h.run({rule:"employment",key:"pay:job-0:"+work,at:4n,priority:6,payload:{}});
  assert.doesNotThrow(()=>{h.w.time=4n;rule.loadState(withCredit);rule.loaded()},"executed final attempt before cleanup restores");
  const savedAfterPay=rule.saveState();h.run(cleanup);
  const retiredState=rule.saveState();assert.equal(retiredState.credits.length,0,"executed cleanup retires recognition");
  assert.doesNotThrow(()=>{h.w.time=4n;rule.loadState(retiredState);rule.loaded()},"retired state restores");
  rule.loadState(withCredit);
  h.scheduler.schedule("employment.collection",{key:cleanup.key,at:4n,priority:10,payload:cleanup.payload});
  assert.throws(()=>{h.w.time=4n;rule.loaded()},/Invalid compensation recognition checkpoint tasks/,"executed cleanup cannot remain pending or retain a stale credit");
  assert.throws(()=>rule.loadState({...withCredit,payrollRule:"other"}),/Incompatible compensation collection profile/);}
});

const clone2=x=>structuredClone(x);
function enabledTown(ticks){
 const t=createR4Town({scenario:"payment-collection-enabled"});provisioningOpening(t,{recognizeHome:true});
 for(let k=1n;k<=BigInt(ticks);k++)t.scheduler.advance(k);
 return t;
}
test("real town: coordinated omission of credit, collection tasks and payroll tasks is rejected; payroll-only omission is rejected by the payroll provider",()=>{
 const scenario="payment-collection-enabled",t=enabledTown(64),cp=t.checkpoint();
 const col=cp.scheduler.rules.find(r=>r.id==="employment.collection").state;
 const victim=col.credits[0].actor,events=new Set(col.credits.filter(c=>c.actor===victim).map(c=>c.workEvent));
 const isVictimPay=e=>e.rule==="employment"&&e.payload?.kind==="pay"&&events.has(e.payload.event);
 assert.ok(cp.scheduler.explicit.some(isVictimPay),"victim has pending authoritative payroll attempts");
 const all=clone2(cp);
 all.scheduler.rules.find(r=>r.id==="employment.collection").state.credits=col.credits.filter(c=>c.actor!==victim);
 all.scheduler.explicit=all.scheduler.explicit.filter(e=>!(e.rule==="employment.collection"&&e.key.startsWith("collect:"+victim+":"))&&!isVictimPay(e));
 assert.throws(()=>createR4Town({scenario,checkpoint:all}),/Incomplete compensation recognition checkpoint/,"credit + collection task + payroll task all omitted");
 const payOnly=clone2(cp);payOnly.scheduler.explicit=payOnly.scheduler.explicit.filter(e=>!isVictimPay(e));
 assert.throws(()=>createR4Town({scenario,checkpoint:payOnly}),/Incomplete payroll checkpoint/,"payroll task omitted alone");
 const ok=createR4Town({scenario,checkpoint:cp});assert.deepEqual(ok.checkpoint(),cp);
});
test("real town: restoring mid-tick with an unexecuted collection boundary continues exactly and employment never copies pending tasks",()=>{
 const scenario="payment-collection-enabled",t=createR4Town({scenario});provisioningOpening(t,{recognizeHome:true});
 const frames=[],original=t.scheduler.pendingExplicit.bind(t.scheduler);
 t.scheduler.pendingExplicit=rule=>{if(/[\\/]employment\.mjs/.test(new Error().stack.split("\n")[2]??""))frames.push(rule);return original(rule)};
 assert.notEqual(t.scheduler.ruleState("employment.interruption"),null,"immediate-interruption guard is installed");
 for(let k=1n;k<=64n;k++)t.scheduler.advance(k);
 const at=t.scheduler.pendingExplicit("employment.collection").filter(x=>x.key.startsWith("collect:")).map(x=>x.at).sort((a,b)=>a<b?-1:a>b?1:0)[0];
 t.scheduler.advance(at-1n);
 let pending=null;
 for(let i=0;i<20000&&pending===null;i++){
  const r=t.scheduler.advance(at,{budget:1});
  const now=t.scheduler.time;
  if(now===at&&t.scheduler.pendingExplicit("employment.collection").some(x=>x.key.startsWith("collect:")&&x.at===now))pending=true;
  if(r.complete)break;
 }
 assert.equal(pending,true,"reached a mid-tick state with an unexecuted collection boundary");
 assert.deepEqual(frames,[],"employment guard uses keyed lookups, never pendingExplicit");
 t.scheduler.pendingExplicit=original;
 const cp=t.checkpoint(),r=createR4Town({scenario,checkpoint:cp});
 assert.deepEqual(r.checkpoint(),cp,"restoration reproduces the in-flight state exactly");
 const horizon=at+30n;
 t.scheduler.advance(horizon);r.scheduler.advance(horizon);
 assert.deepEqual(r.checkpoint(),t.checkpoint(),"restored continuation equals uninterrupted continuation");
});
test("real town: a history with many exhausted-but-outstanding obligations restores without any pending attempt for them",()=>{
 const scenario="payment-collection-control",t=createR4Town({scenario});provisioningOpening(t,{recognizeHome:true});
 for(let k=1n;k<=112n;k++)t.scheduler.advance(k);
 const jobs=new Map();for(const x of t.scheduler.pendingExplicit("employment"))if(x.payload?.config?.id)jobs.set(x.payload.config.id,x.payload.config);
 const rows=[...jobs.values()].flatMap(job=>reconstructPayroll({ledger:t.ledger,world:t.world,job,time:t.scheduler.time}));
 const phases=rows.reduce((m,r)=>(m[r.phase]=(m[r.phase]??0)+1,m),{});
 assert.ok(phases.exhausted>=1&&phases.scheduled>=1,JSON.stringify(phases));
 assert.equal(rows.length,t.ledger.stats().obligations.outstanding,"every authoritative outstanding obligation is classified exactly once");
 assert.equal(t.ledger.openObligationIndexSize(),rows.length);
 const pendingPay=t.scheduler.pendingExplicit("employment").filter(x=>x.payload.kind==="pay").length;
 assert.ok(pendingPay<rows.length,"outstanding obligations exceed pending payment attempts: exhausted ones legitimately have none");
 const cp=t.checkpoint(),r=createR4Town({scenario,checkpoint:cp});assert.deepEqual(r.checkpoint(),cp);
});
test("real town: internal ledger identifiers stay provenance and validation never writes to the journal",()=>{
 const t=enabledTown(96),rows=t.world.events().filter(e=>e.activityId===collectionOutcome);
 assert.ok(rows.length>0);
 const involves=(e,a)=>[...(e.ranges??[]),...(e.participants?.ranges??[]),...(Array.isArray(e.participants)?e.participants.flatMap(p=>p.ranges??[]):[])].some(r=>r.start<=a&&a<r.end);
 for(const e of rows){
  const actor=e.ranges[0].start,out=e.evidence.collectionOutcome;
  for(const k of ["ledgerEvent","remaining","issues"])assert.equal(out[k],undefined,k);
  for(const id of e.causes){const c=t.world.events(id-1,1)[0];assert.ok(c&&involves(c,actor),"cause "+id+" is an event the actor took part in")}
 }
 const cp=t.checkpoint(),events=t.world.eventCount,revision=t.world.revision;
 const r=createR4Town({scenario:"payment-collection-enabled",checkpoint:cp});
 assert.equal(r.world.eventCount,events);assert.equal(r.world.revision,revision);
});
