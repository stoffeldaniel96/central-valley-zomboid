import test from "node:test";
import assert from "node:assert/strict";
import {previewCreditChoice,executeCreditChoice} from "./credit-opportunities.mjs";
import {installRecurringExpenses} from "./recurring-expenses.mjs";
import {rankCapitalChoices} from "./capital-allocation.mjs";
const subject={template:"human",state:"susceptible",tags:[]};
const motivation={version:1,id:"creditor",forces:[{id:"receipt",metric:"receipt",unit:"ratio",channel:"receipt",lower:1,scale:1}],activation:[{force:"receipt",above:0}],tradeoff:{channelWeights:{receipt:1}}};
const measure=value=>({receipt:{unit:"ratio",value}});
function fixture(){
 const world={revision:4,time:10n},position={actor:1n,unit:"cash",revision:4,at:10n,through:20n,balance:2n},proposal={procurement:"wholesale",quantity:2n,buyer:1n,seller:2n,unit:"cash",delay:10n},terms={...proposal,principal:2n,dueAt:20n},calls=[];
 const ledger={previewCreditProcurement:(p,{expectedRevision})=>{assert.equal(expectedRevision,world.revision);return {feasible:true,terms:{...terms,...p},credit:{limit:4n,outstanding:0n,available:4n}}},creditProcure:p=>{calls.push(p);world.revision++;return {outcome:"issued"}}};
 const pref=(value,actor=2n)=>()=>({actor,subject,motivation,current:measure(0.25),after:measure(value)});
 return {world,ledger,position,proposal,terms,calls,pref};
}
test("credit is a zero-cash inventory gain with exact new principal, not income",()=>{
 const f=fixture(),x=previewCreditChoice({...f,id:"credit",creditorPreference:f.pref(0.75)});
 assert.deepEqual(x.action.delta,{cash:0n,stock:2n,due:2n});assert.equal(x.choice.spend,0n);assert.equal(f.calls.length,0);
 const deferred=previewCreditChoice({...f,position:{...f.position,through:19n},id:"credit",creditorPreference:f.pref(0.75)});
 assert.deepEqual(deferred.action.delta,{cash:0n,stock:2n,deferred:2n});
});
test("infeasible and refused credit never enter the actor's ranked alternatives",()=>{
 const f=fixture();assert.equal(previewCreditChoice({...f,id:"credit",creditorPreference:f.pref(0.1)}),null);
 assert.throws(()=>previewCreditChoice({...f,id:"credit",creditorPreference:f.pref(0.75,1n)}),/Wrong credit/);
 f.ledger.previewCreditProcurement=()=>({feasible:false});
 assert.equal(previewCreditChoice({...f,id:"credit",creditorPreference:()=>{throw Error("should not evaluate")}}),null);
});
test("cash and credit purchases compete on one shared opening balance",()=>{
 const f=fixture(),x=previewCreditChoice({...f,id:"credit",creditorPreference:f.pref(0.75)});
 const m=weight=>({version:1,id:"buyer",forces:[{id:"cash",metric:"cash",unit:"ratio",channel:"cash",lower:1,scale:1},{id:"stock",metric:"stock",unit:"ratio",channel:"stock",lower:1,scale:1},{id:"due",metric:"due",unit:"ratio",channel:"due",upper:0,scale:1}],activation:[{force:"stock",above:0}],tradeoff:{channelWeights:{cash:1,stock:3,due:weight}}});
 const graph={initial:{cash:2n,stock:0n,due:0n},metrics:{cash:{quantity:"cash",unit:"ratio",scale:2n},stock:{quantity:"stock",unit:"ratio",scale:2n},due:{quantity:"due",unit:"ratio",scale:2n}},roots:{credit:"credit",cash:"cash"},actions:[x.action,{id:"cash",ticks:1,requires:[],minimum:{cash:2n},delta:{cash:-2n,stock:2n}}]};
 const q={actor:1n,subject,position:f.position,graph,limits:{horizonTicks:4,discountTicks:4,maxDepth:1,maxNodes:8},choices:[x.choice,{id:"cash",spend:2n}]};
 assert.equal(rankCapitalChoices({...q,motivation:m(0.25)}).selected,"credit");assert.equal(rankCapitalChoices({...q,motivation:m(2)}).selected,"cash");
});
test("execution requires fresh unchanged terms and explicit decisions",()=>{
 const f=fixture(),x=previewCreditChoice({...f,id:"credit",creditorPreference:f.pref(0.75)}),q={...f,choice:x.choice,expectedRevision:4,buyerAssent:true,creditorAssent:false};
 assert.deepEqual(executeCreditChoice(q),{outcome:"declined"});assert.equal(f.calls.length,0);
 assert.throws(()=>executeCreditChoice({...q,creditorAssent:true,choice:{...x.choice,terms:{...x.choice.terms,principal:3n}}}),/terms changed/);
 assert.equal(executeCreditChoice({...q,creditorAssent:true}).outcome,"issued");assert.equal(f.calls.length,1);
 assert.throws(()=>executeCreditChoice({...q,creditorAssent:true}),/Stale/);
});
test("recognition-only recurring agreement accrues claims without creating payment activations",()=>{
 const world={revision:0,locate:()=>subject},queue=[],rules={},agreement={id:1,creditor:2n,debtor:1n,recognized:0,installments:2,firstDue:2n,every:3n};
 const ledger={recurringAgreement:()=>({...agreement}),recognizeRecurring:q=>{assert.equal(q.installment,agreement.recognized+1);agreement.recognized++;world.revision++}};
 const scheduler={time:0n,register:r=>rules[r.id]=r,schedule:(rule,t)=>queue.push({rule,...t})};
 const id=installRecurringExpenses(scheduler,{ledger,agreements:[{agreement:1,retryEvery:1n,payDelay:1n,maxPayAttempts:2,recognitionOnly:true}],payment:()=>{throw Error("Unexpected automatic payment")}});
 for(const time of [2n,5n]){const t=queue.shift();assert.equal(t.at,time);rules[id].execute({world,time,activation:t,schedule:scheduler.schedule})}
 assert.equal(agreement.recognized,2);assert.equal(queue.length,0);
});
