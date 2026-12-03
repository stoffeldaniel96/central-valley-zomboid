import test from "node:test";
import assert from "node:assert/strict";
import {previewExtensionChoice,executeExtensionChoice} from "./extension-opportunities.mjs";
import {rankCapitalChoices} from "./capital-allocation.mjs";
const subject={template:"human",state:"susceptible",tags:[]};
const motivation={version:1,id:"creditor",forces:[{id:"receipt",metric:"receipt",unit:"ratio",channel:"receipt",lower:1,scale:1}],activation:[{force:"receipt",above:0}],tradeoff:{channelWeights:{receipt:1}}};
const measurement=value=>({receipt:{unit:"ratio",value}});
function fixture(){
 const world={revision:4,time:10n},position={actor:1n,unit:"cash",revision:4,at:10n,through:20n,balance:2n,recognizedThrough:3n};
 const proposal={id:"recurring:1:1",debtor:1n,creditor:2n,dueAt:30n};
 const terms={...proposal,unit:"cash",principal:3n,originalDueAt:10n,priorDueAt:10n,amendments:1,prior:4};
 const calls=[];
 const ledger={previewObligationExtension:(p,{expectedRevision})=>{assert.equal(expectedRevision,world.revision);return {terms:{...terms,...p}}},extendObligation:(p)=>{calls.push(p);world.revision++;return {eventId:5,obligation:{remaining:3n,effectiveDueAt:p.dueAt}}}};
 const pref=(value,actor=2n)=>()=>({actor,subject,motivation,current:measurement(0.25),after:measurement(value)});
 return {world,ledger,position,proposal,terms,calls,pref};
}
test("extension is zero cash and shifts exact principal to a later bucket",()=>{
 const f=fixture(),x=previewExtensionChoice({...f,id:"extend",creditorPreference:f.pref(0.75)});
 assert.equal(x.choice.spend,0n);assert.deepEqual(x.action.delta,{cash:0n,due:-3n,deferred:3n});assert.equal(f.world.revision,4);assert.equal(f.calls.length,0);
});
test("creditor refusal and mismatched authority cannot generate an opportunity",()=>{
 const f=fixture();assert.equal(previewExtensionChoice({...f,id:"extend",creditorPreference:f.pref(0.1)}),null);
 assert.throws(()=>previewExtensionChoice({...f,id:"extend",creditorPreference:f.pref(0.75,1n)}),/Wrong creditor/);
 assert.throws(()=>previewExtensionChoice({...f,id:"extend",proposal:{...f.proposal,dueAt:19n},creditorPreference:f.pref(0.75)}),/beyond the horizon/);
});
test("debtor ranks extension against repayment without reducing principal",()=>{
 const f=fixture(),x=previewExtensionChoice({...f,id:"extend",creditorPreference:f.pref(0.75)});
 const m={version:1,id:"debtor",forces:[{id:"cash",metric:"cash",unit:"ratio",channel:"cash",lower:1,scale:1},{id:"due",metric:"due",unit:"ratio",channel:"due",upper:0,scale:1},{id:"deferred",metric:"deferred",unit:"ratio",channel:"deferred",upper:0,scale:1}],activation:[{force:"due",above:0}],tradeoff:{channelWeights:{cash:2,due:2,deferred:0.5}}};
 const graph={initial:{cash:2n,due:3n,deferred:0n},metrics:{cash:{quantity:"cash",unit:"ratio",scale:2n},due:{quantity:"due",unit:"ratio",scale:3n},deferred:{quantity:"deferred",unit:"ratio",scale:3n}},roots:{extend:"extend",repay:"repay"},actions:[x.action,{id:"repay",ticks:1,requires:[],minimum:{cash:2n,due:2n},delta:{cash:-2n,due:-2n}}]};
 const r=rankCapitalChoices({actor:1n,subject,position:f.position,motivation:m,graph,limits:{horizonTicks:4,discountTicks:4,maxDepth:1,maxNodes:8},choices:[x.choice,{id:"repay",spend:2n}]});
 assert.equal(r.selected,"extend");const after=r.candidates.find(c=>c.id==="extend").after;assert.equal(after.due+after.deferred,3n);assert.equal(after.cash,2n);
});
test("only fresh selected terms with both explicit assents may commit",()=>{
 const f=fixture(),x=previewExtensionChoice({...f,id:"extend",creditorPreference:f.pref(0.75)});
 const q={...f,choice:x.choice,expectedRevision:4,debtorAssent:true,creditorAssent:false};
 assert.deepEqual(executeExtensionChoice(q),{outcome:"declined"});assert.equal(f.calls.length,0);
 assert.throws(()=>executeExtensionChoice({...q,creditorAssent:true,choice:{...x.choice,terms:{...x.choice.terms,principal:1n}}}),/terms changed/);
 const r=executeExtensionChoice({...q,creditorAssent:true});assert.equal(r.outcome,"extended");assert.equal(r.obligation.remaining,3n);assert.equal(f.calls.length,1);
 assert.throws(()=>executeExtensionChoice({...q,creditorAssent:true}),/Stale/);
});
