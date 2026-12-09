import test from "node:test";
import assert from "node:assert/strict";
import {AssetCustody} from "./asset-custody.mjs";
import {normalizePhysicalProduction,PhysicalProduction} from "./physical-production.mjs";
import {installPhysicalProduction} from "./production-activation.mjs";
import {ActivityCommitments} from "./activity-commitments.mjs";
function fixture(experience){
 const accounts=[{id:"raw",owner:{kind:"individual",id:"0"},unit:"raw",opening:3n,signers:[0n]},{id:"raw.boundary",owner:{kind:"boundary",id:"source"},unit:"raw",opening:-3n,signers:[]},{id:"goods",owner:{kind:"individual",id:"0"},unit:"goods",opening:0n,signers:[0n]},{id:"goods.boundary",owner:{kind:"boundary",id:"source"},unit:"goods",opening:0n,signers:[]}];
 const profile={units:[{unit:"raw",form:"physical"},{unit:"goods",form:"physical"}],credentials:[],custody:{sites:[],initial:[]}};
 const recipe={...(experience?{experience}:{}),id:"make",actor:0n,region:"market",duration:2n,group:"workers",requires:[{region:"market",id:"power",value:true}],inputs:[{account:"raw",boundary:"raw.boundary",quantity:1n}],outputs:[{account:"goods",boundary:"goods.boundary",quantity:2n}]};
 const recipes=normalizePhysicalProduction([recipe],accounts,profile),production=new PhysicalProduction(recipes),custody=new AssetCustody(profile),balances=new Map(accounts.map(a=>[a.id,{...a,balance:a.opening,lastEvent:null}]));
 const account=id=>balances.get(id),world={time:1n,eventCount:0,revision:0,conditionBefore:()=>({region:"market",id:"power",value:true,lastEvent:null}),groupMembershipBefore:()=>({member:true,lastEvent:null}),locate:()=>({template:"human",state:"susceptible",region:"market"}),summary:()=>({}),groupMembers:()=>[{start:0n,end:1n}],condition:()=>({value:true})};
 const request=(phase,start=null)=>({actor:0n,recipe:"make",phase,start,assent:true});
 const plan=q=>production.plan(q,{world,region:"market",at:world.time,before:world.eventCount+1,account,custody,source:"fixture"});
 const apply=q=>{const p=plan(q),id=++world.eventCount;world.revision++;for(const x of p.evidence.postings){const a=account(x.account);a.balance=x.after;a.lastEvent=id}custody.applyTrade(p.changes,id);production.apply(p,id);return {eventId:id,due:p.evidence.due,postings:p.evidence.postings,plan:p}};
 const ledger={configuration:{production:recipes},boundTo:w=>w===world,previewProduction:q=>plan(q).evidence,producePhysical:apply};
 return {accounts,profile,recipe,recipes,production,custody,account,world,request,plan,apply,ledger};
}
test("start consumes exact held input, completion credits output only at due time",()=>{
 const f=fixture(),start=f.apply(f.request("start"));
 assert.equal(f.account("raw").balance,2n);assert.equal(f.account("goods").balance,0n);assert.equal(start.due,3n);
 assert.equal(f.custody.state({kind:"account",id:"raw"},f.account).quantity,2n);
 assert.throws(()=>f.plan(f.request("start")),/timing/);assert.throws(()=>f.plan(f.request("finish",start.eventId)),/timing/);
 f.world.time=3n;const end=f.apply(f.request("finish",start.eventId));
 assert.equal(f.account("goods").balance,2n);assert.equal(f.account("goods.boundary").balance,-2n);
 assert.equal(f.custody.state({kind:"account",id:"goods"},f.account).lots[0].amount,2n);
 assert.ok(end.plan.causes.includes(start.eventId));assert.equal(f.production.state(0n,3n),null);
 assert.throws(()=>f.plan(f.request("finish",start.eventId)),/timing/);
});
test("condition or capability revision interrupts work; expired inputs are not refunded",()=>{
 const f=fixture(),start=f.apply(f.request("start"));f.world.time=3n;
 f.world.conditionBefore=()=>({region:"market",id:"power",value:true,lastEvent:2});
 assert.throws(()=>f.plan(f.request("finish",start.eventId)),/changed during work/);
 assert.equal(f.account("goods").balance,0n);f.world.time=4n;
 assert.equal(f.production.state(0n,4n).status,"expired");
 f.apply(f.request("start"));assert.equal(f.account("raw").balance,1n);
 const g=fixture(),a=g.apply(g.request("start"));g.world.time=3n;g.world.groupMembershipBefore=()=>({member:false,lastEvent:2});
 assert.throws(()=>g.plan(g.request("finish",a.eventId)),/capability/);
});
test("recipe authority, finite inputs, custody and preview purity",()=>{
 const f=fixture();const preview=f.plan(f.request("start"));
 assert.equal(f.account("raw").balance,3n);assert.equal(f.production.state(0n,1n),null);assert.equal(preview.evidence.postings.length,2);
 assert.throws(()=>f.plan({...f.request("start"),actor:1n}),/authority/);
 assert.throws(()=>normalizePhysicalProduction([{...f.recipe,inputs:[]}],f.accounts,f.profile),/finite inputs/);
 assert.throws(()=>normalizePhysicalProduction([{...f.recipe,outputs:[{account:"raw",boundary:"raw.boundary",quantity:1n}]}],f.accounts,f.profile),/distinct/);
 const state=f.custody.state({kind:"account",id:"raw"},f.account);
 f.custody.applyTrade([{asset:state.asset,lots:[{holder:{kind:"person",id:1n},amount:3n}]}],1);
 assert.throws(()=>f.plan(f.request("start")),/Insufficient physical custody/);
});
test("scheduled completion honors explicit decision and finite production cadence",()=>{
 const f=fixture(),queue=[],rules=new Map(),scheduler={world:f.world,register:r=>rules.set(r.id,r),schedule:(id,task)=>queue.push({id,task})};
 const installed=installPhysicalProduction(scheduler,{ledger:f.ledger,cycles:[{recipe:"make",firstAt:1n,every:3n}],decision:{configuration:()=>({version:1}),decide:({at})=>at!==4n}});
 const advance=t=>{while(queue.length){queue.sort((a,b)=>a.task.at<b.task.at?-1:a.task.at>b.task.at?1:a.task.priority-b.task.priority);const next=queue[0];if(next.task.at>t)break;queue.shift();f.world.time=next.task.at;rules.get(next.id).execute({world:f.world,time:f.world.time,activation:next.task,schedule:scheduler.schedule})}f.world.time=t};
 advance(1n);assert.equal(f.account("raw").balance,2n);assert.equal(f.account("goods").balance,0n);
 advance(3n);assert.equal(f.account("goods").balance,2n);
 advance(6n);assert.equal(f.account("raw").balance,2n);
 advance(9n);assert.equal(f.account("raw").balance,1n);assert.equal(f.account("goods").balance,4n);
 assert.deepEqual(rules.values().next().value.saveState(),installed.configuration());
 assert.throws(()=>rules.values().next().value.loadState({version:0}),/checkpoint/);
});

test("production shares exclusive activity commitments and releases interrupted work at completion boundary",()=>{
 const f=fixture(),queue=[],rules=new Map(),scheduler={world:f.world,register:r=>rules.set(r.id,r),schedule:(id,task)=>queue.push({id,task})};
 const commitments=new ActivityCommitments(f.world);
 commitments.protect({actor:0n,owner:"other-work",first:1n,every:100n,duration:1n,until:2n});
 installPhysicalProduction(scheduler,{ledger:f.ledger,cycles:[{recipe:"make",firstAt:1n,every:3n}],decision:{configuration:()=>({version:1}),decide:()=>true},commitments});
 const advance=t=>{while(queue.length){queue.sort((a,b)=>a.task.at<b.task.at?-1:a.task.at>b.task.at?1:a.task.priority-b.task.priority);const next=queue[0];if(next.task.at>t)break;queue.shift();f.world.time=next.task.at;rules.get(next.id).execute({world:f.world,time:f.world.time,activation:next.task,schedule:scheduler.schedule})}f.world.time=t};
 advance(1n);assert.equal(f.account("raw").balance,3n);assert.equal(commitments.owner(0n),null);
 advance(4n);assert.equal(f.account("raw").balance,2n);assert.equal(commitments.owner(0n),"reference.physical-production:make");
 assert.equal(commitments.canAcquire(0n,"other-work",1n),false);
 f.world.conditionBefore=()=>({region:"market",id:"power",value:false,lastEvent:2});
 advance(6n);assert.equal(f.account("goods").balance,0n);assert.equal(commitments.owner(0n),null);
 f.world.conditionBefore=()=>({region:"market",id:"power",value:true,lastEvent:3});
 advance(7n);assert.equal(f.account("raw").balance,1n);assert.equal(commitments.owner(0n),"reference.physical-production:make");
 advance(9n);assert.equal(f.account("goods").balance,2n);assert.equal(commitments.owner(0n),null);
});

const learning={version:1,samples:2,maxAgeTicks:5n,priorSuccess:1,priorFailure:1};
test("production learns only resolved own work, with exact due boundary and no double counting",()=>{
 const f=fixture(learning),estimate=()=>f.production.estimate(0n,"make",f.world.time);
 assert.equal(estimate().probabilityBps,5000);
 const a=f.apply(f.request("start"));assert.equal(a.plan.evidence.experience.probabilityBps,5000);
 f.world.time=3n;assert.equal(estimate().observations.length,0);
 f.world.time=4n;assert.equal(estimate().probabilityBps,3333);
 assert.deepEqual(estimate().observations,[{startEvent:a.eventId,due:3n,resolvedAt:4n,outcome:"missed-completion",completionEvent:null}]);
 const b=f.apply(f.request("start"));assert.equal(b.plan.evidence.experience.probabilityBps,3333);
 assert.deepEqual(b.plan.evidence.experience.causes,[a.eventId]);assert.equal(estimate().missed,1);
 f.world.time=6n;const done=f.apply(f.request("finish",b.eventId));
 assert.equal(estimate().probabilityBps,5000);assert.deepEqual(estimate().causes,[a.eventId,b.eventId,done.eventId]);
 const copy=estimate();copy.observations.pop();assert.equal(estimate().observations.length,2);
 assert.throws(()=>f.production.estimate(1n,"make",6n),/experience scope/);
 f.world.time=10n;assert.equal(estimate().probabilityBps,6666);
 f.world.time=12n;assert.equal(estimate().probabilityBps,5000);
});
test("production experience samples remain bounded and failed previews create no work history",()=>{
 const f=fixture({...learning,samples:1,maxAgeTicks:100n}),estimate=()=>f.production.estimate(0n,"make",f.world.time);
 const a=f.apply(f.request("start"));f.world.time=3n;f.apply(f.request("finish",a.eventId));
 f.world.time=4n;const b=f.apply(f.request("start"));f.world.time=7n;
 assert.equal(estimate().missed,1);assert.equal(estimate().completed,0);
 const c=f.apply(f.request("start"));f.world.time=9n;f.apply(f.request("finish",c.eventId));
 assert.equal(estimate().probabilityBps,6666);assert.equal(estimate().observations.length,1);
 f.world.time=10n;assert.throws(()=>f.plan(f.request("start")),/Insufficient physical production inputs/);
 f.world.time=20n;assert.equal(estimate().completed,1);assert.equal(estimate().missed,0);
 assert.throws(()=>fixture({...learning,samples:17}),/experience policy/);
});

function extractionFixture(){
 const f=fixture(),accounts=[...f.accounts,{id:"goods.1",owner:{kind:"individual",id:"1"},unit:"goods",opening:0n,signers:[1n]}];
 const source={region:"market",id:"deposit",unit:"goods",amount:2n};
 const recipe={...f.recipe,id:"dig",inputs:[],sources:[source]},other={...recipe,id:"dig-other",actor:1n,outputs:[{account:"goods.1",boundary:"goods.boundary",quantity:2n}]};
 const production=new PhysicalProduction(normalizePhysicalProduction([recipe,other],accounts,f.profile));
 const balances=new Map(accounts.map(a=>[a.id,{...a,balance:a.opening,lastEvent:null}])),account=id=>balances.get(id),stock={...source,lastEvent:null};
 const custody=new AssetCustody(f.profile),w=f.world;
 w.resourceBefore=(region,id)=>region===stock.region&&id===stock.id?{...stock}:null;
 const request=(phase,start=null,actor=0n)=>({actor,recipe:actor===0n?"dig":"dig-other",phase,start,assent:true});
 const plan=q=>production.plan(q,{world:w,region:"market",at:w.time,before:w.eventCount+1,account,custody,source:"fixture"});
 const apply=q=>{const p=plan(q),id=++w.eventCount;for(const x of p.resources){stock.amount=x.after;stock.lastEvent=id}for(const x of p.evidence.postings){const a=account(x.account);a.balance=x.after;a.lastEvent=id}custody.applyTrade(p.changes,id);production.apply(p,id);return {id,plan:p}};
 return {accounts,recipe,source,production,stock,account,request,plan,apply,custody,w,profile:f.profile};
}
test("extraction commits finite environmental stock once, shared by competing workers, and credits only completed work",()=>{
 const f=extractionFixture(),preview=f.plan(f.request("start"));
 assert.deepEqual(preview.resources,[{region:"market",id:"deposit",unit:"goods",before:2n,after:0n,debit:2n}]);
 assert.equal(f.stock.amount,2n);assert.deepEqual(preview.evidence.postings,[]);
 const a=f.apply(f.request("start"));assert.equal(f.stock.amount,0n);assert.equal(f.account("goods").balance,0n);
 assert.throws(()=>f.plan(f.request("start",null,1n)),/Insufficient extraction stock/);
 f.w.time=3n;const end=f.apply(f.request("finish",a.id));
 assert.equal(f.account("goods").balance,2n);assert.equal(f.account("goods.boundary").balance,-2n);assert.equal(f.stock.amount,0n);
 assert.deepEqual(end.plan.resources,[]);assert.ok(end.plan.causes.includes(a.id));
 assert.equal(f.custody.state({kind:"account",id:"goods"},f.account).quantity,2n);
 assert.throws(()=>f.plan(f.request("finish",a.id)),/timing/);
});
test("extraction rejects unsourced output, foreign stock and interrupted work without refund",()=>{
 const f=extractionFixture(),normalize=r=>normalizePhysicalProduction([r],f.accounts,f.profile);
 assert.throws(()=>normalize({...f.recipe,sources:[{...f.source,amount:1n}]}),/conserve exact sourced output/);
 assert.throws(()=>normalize({...f.recipe,sources:[{...f.source,region:"elsewhere"}]}),/Invalid extraction source/);
 assert.throws(()=>normalize({...f.recipe,sources:[f.source,f.source]}),/Invalid extraction source/);
 const a=f.apply(f.request("start"));f.w.time=3n;
 f.w.conditionBefore=()=>({region:"market",id:"power",value:false,lastEvent:2});
 assert.throws(()=>f.plan(f.request("finish",a.id)),/Unsatisfied production condition/);
 assert.equal(f.stock.amount,0n);assert.equal(f.account("goods").balance,0n);
 f.w.time=4n;assert.equal(f.production.state(0n,4n).status,"expired");
 f.w.conditionBefore=()=>({region:"market",id:"power",value:true,lastEvent:3});
 assert.throws(()=>f.plan(f.request("start")),/Insufficient extraction stock/);
});
