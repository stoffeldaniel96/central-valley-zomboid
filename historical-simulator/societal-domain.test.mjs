import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {createPersistentEncounterBindings} from "./encounter-persistent.mjs";
import {createEncounterContext} from "./encounter-context.mjs";
import {installSpatialEncounters} from "./spatial-encounter.mjs";
import {compileSocietalDomains,installSocietalDomains} from "./societal-domain.mjs";
import {merchantCheckoutProvider} from "./merchant-encounter.mjs";
const U=1000000n,range=actor=>[{start:actor,end:actor+1n}],owner=(kind,id)=>({kind,id});
const account=(id,who,opening,signers)=>({id,owner:who,unit:"note",opening,signers});
const projection=(need,relief=U,burdens)=>({need,relief,...(burdens?{burdens}:{})});
const model={version:1,id:"purchase-needs",template:"human",scope:[{start:0n,end:1n}],fields:[{id:"need",initial:"1000000",operator:{version:1,id:"need",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"linear",rate:"0"},feedback:[{id:"purchase",kind:"interaction",mechanism:"economy.merchant-checkout.v1",rolePrefix:"participant:party.0",operation:"impulse",amount:"-1000000"}]}]};
function fixture({world,seed=true,stock=3n,cash=4n,help=U,burden=0n,organization=false,feedback=true,extraOffer=false,dynamic=false,stored=false}={}){
 if(!world){
  world=new MacroWorld({id:"society-commerce",count:2n,initialState:"susceptible"});
  world.defineResource({region:"world",id:"shelf",unit:"lot",amount:stock});
  world.defineResource({region:"world",id:"collection",unit:"lot",amount:0n});
  world.defineCondition({region:"world",id:"open",value:true});
  world.defineGroup({id:"customers",members:range(0n)});world.defineGroup({id:"workers",members:range(1n)});
  if(organization)world.defineGroup({id:"sales",kind:"grant",members:range(1n)});
 }
 const seller=organization?owner("organization","shop-org"):owner("individual","1");
 const config={version:1,source:"synthetic merchant pilot",accounts:[account("cash.a",owner("individual","0"),cash,[0n]),account("cash.b",seller,0n,[1n]),account("cash.source",owner("boundary","opening"),-cash,[])],settlement:{version:1,units:[{unit:"note",form:organization?"claim":"physical",denomination:"USD",issuer:organization?"bank.ref":"issuer.us"}],terminals:organization?[{id:"terminal",region:"world",units:["note"],requires:[{region:"world",id:"open",value:true}]}]:[],credentials:organization?[{id:"card",account:"cash.a",holder:0n}]:[],acceptance:[{actor:1n,minimum:6000}],custody:{version:1,sites:stored?[{id:"storage",region:"world",access:"open",actors:[]}]:[],initial:stored?[{asset:organization?{kind:"credential",id:"card"}:{kind:"account",id:"cash.a"},lots:[{holder:{kind:"site",id:"storage"},amount:organization?1n:cash}]}]:[]},merchants:[{id:"shop",region:"world",stock:"shelf",unit:"lot",owner:seller,prices:[{unit:"note",perLot:1n}],collection:[{buyer:0n,stock:"collection"}]}],...(organization?{authority:[{id:"sale",organization:"shop-org",region:"world",group:"sales",staffGroup:"workers",permissions:["sale"],requires:[{region:"world",id:"open",value:true}]}]}:{})}};
 const ledger=new EconomicLedger(world,config);
 const offers=[{id:"one",merchant:"shop",buyer:0n,seller:1n,quantity:1n,from:"cash.a",to:"cash.b",amount:1n,assessment:9000,...(organization?{grant:"sale",terminal:"terminal",credential:"card"}:{})},...(extraOffer?[{id:"two",merchant:"shop",buyer:0n,seller:1n,quantity:2n,from:"cash.a",to:"cash.b",amount:2n,assessment:9000,...(organization?{grant:"sale",terminal:"terminal",credential:"card"}:{})}]:[])];
 const provider=merchantCheckoutProvider({world,ledger,...(dynamic?{templates:offers.map(({id,merchant,quantity,to,assessment,grant,terminal})=>({id,merchant,quantity,to,assessment,unit:"note",...(grant?{grant,terminal}:{})}))}:{offers})});
 const rolePairs=[{requester:"customer",responder:"merchant"}];
 const domains=[{version:1,id:"commerce",offers:[{id:"one",operator:provider.id,request:projection("need",U,{expense:burden}),response:projection("income"),payload:{offer:"one"},rolePairs},...(extraOffer?[{id:"two",operator:provider.id,request:projection("need",U,{expense:900000n}),response:projection("income"),payload:{offer:"two"},rolePairs}]:[])]}];
 const state=new PersistentModelState(world,model),persistent=createPersistentEncounterBindings(world,{state,actors:[{actor:0n,fields:{need:{field:"need"}}}],syncBudget:1});
 const context=createEncounterContext(world,{actors:[0n,1n].map(actor=>({actor,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:"world",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U}]}]});
 const scheduler=new ActivationScheduler({world}),agency=installSocietalDomains(scheduler,{domains,operators:[provider],encounterContext:context,...(feedback?{persistent}:{}),actors:[{actor:0n,requests:offers.map(o=>"commerce."+o.id),pressures:{expense:0n,...(feedback?{}:{need:U})},...(feedback?{pressureFields:["need"]}:{})},{actor:1n,requests:[],pressures:{income:help}}]});
 installSpatialEncounters(scheduler,{sites:[{id:"shop",region:"world",every:2n,ratePerTick:U,maxPairs:1n,roles:[{id:"customer",template:"human",state:"susceptible",group:"customers",activity:"shopping",mode:"walking"},{id:"merchant",template:"human",state:"susceptible",group:"workers",activity:"service",mode:"stationary"}],areaSquareMeters:1n,saturationDensity:U}],agency,seed});
 return {w:world,s:scheduler,l:ledger,config,provider,domains};
}
const events=f=>f.w.events(0,100);
const choices=(f,stage)=>events(f).filter(e=>e.evidence?.exchange?.stage===stage);
const sales=f=>events(f).filter(e=>e.interactionId==="economy.merchant-checkout.v1");
test("societal template drives actual merchant settlement, conservation and persistent feedback",()=>{
 const f=fixture();f.s.advance(4n);
 const [a,b]=choices(f,"request"),r=choices(f,"response")[0],sale=sales(f)[0];
 assert.equal(a.evidence.exchange.selected,"commerce.one");assert.equal(b.evidence.exchange.selected,null);assert.equal(sales(f).length,1);
 assert.equal(r.evidence.exchange.capabilityEvidence.outcome,"settled");assert.ok(sale.causes.includes(a.id));assert.ok(sale.causes.includes(r.id));assert.ok(sale.causes.includes(a.evidence.exchange.encounter));
 assert.equal(sale.evidence.request.encounterExchange.responseEvent,r.id);
 assert.equal(f.l.account("cash.a").balance,3n);assert.equal(f.l.account("cash.b").balance,1n);
 assert.equal(f.w.resource("world","shelf").amount,2n);assert.equal(f.w.resource("world","collection").amount,1n);
 assert.ok(f.l.stats().units.every(x=>x.held+x.boundary===0n));assert.equal(f.w.total,2n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(f.w.checkpoint()),f.config).stats(),f.l.stats());
 assert.throws(()=>f.l.checkout(sale.evidence.request,{expectedRevision:f.w.revision}),/exchange proof/);
});
test("empty shelf is only discovered at responder boundary and does not settle or reduce need",()=>{
 const f=fixture({stock:0n});f.s.advance(4n);
 const a=choices(f,"request")[0],b=choices(f,"response")[0];
 assert.equal(a.evidence.exchange.selected,"commerce.one");assert.equal(a.evidence.exchange.capabilityEvidence,undefined);
 assert.equal(b.evidence.exchange.capabilityEvidence.outcome,"infeasible");assert.ok(b.evidence.exchange.capabilityEvidence.issues.some(x=>x.reason==="insufficient-merchant-stock"));
 assert.equal(b.evidence.exchange.selected,null);assert.equal(sales(f).length,0);assert.equal(choices(f,"request")[1].evidence.exchange.selected,"commerce.one");
 assert.equal(f.l.account("cash.a").balance,4n);
});
test("independent unwilling seller, unaffordable buyer and costly candidate remain distinct",()=>{
 const a=fixture({help:0n});a.s.advance(2n);assert.equal(choices(a,"response")[0].evidence.exchange.capabilityStatus,"available");assert.equal(sales(a).length,0);
 const b=fixture({cash:0n});b.s.advance(2n);assert.equal(choices(b,"request")[0].evidence.exchange.selected,null);assert.equal(choices(b,"response").length,0);
 const c=fixture({burden:U});c.s.advance(2n);assert.equal(choices(c,"request")[0].evidence.exchange.selected,null);
 const d=fixture({extraOffer:true,burden:100000n});d.s.advance(2n);const q=choices(d,"request")[0].evidence.exchange;assert.equal(q.selected,"commerce.one");assert.equal(q.decision.candidates.length,2);assert.equal(sales(d).length,1);
});
test("organizational receipts belong to the organization, current human grant is required",()=>{
 const a=fixture({organization:true});a.s.advance(2n);assert.equal(sales(a)[0].evidence.authority.actor,1n);assert.equal(a.l.account("cash.b").owner.kind,"organization");assert.equal(a.l.account("cash.b").balance,1n);
 const b=fixture({organization:true});let n=0;while(!choices(b,"request").length){b.s.advance(2n,{budget:1});assert.ok(++n<40)}
 const resignation=b.w.commitGroupChange({expectedRevision:b.w.revision,region:"world",template:"human",states:["susceptible"],ranges:range(1n),kind:"grant",fromGroup:"sales",toGroup:null,reason:"Resignation"});
 b.s.advance(2n);assert.equal(choices(b,"response")[0].evidence.exchange.capabilityEvidence.outcome,"authority-unavailable");assert.ok(choices(b,"response")[0].causes.includes(resignation.id));assert.equal(sales(b).length,0);assert.equal(b.l.account("cash.b").balance,0n);
});
test("pending request checkpoint preserves transaction and cause chain under bounded scheduling",()=>{
 const a=fixture();let n=0;while(!choices(a,"request").length){a.s.advance(2n,{budget:1});assert.ok(++n<40)}
 const b=fixture({world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());
 a.s.advance(6n);while(!b.s.advance(6n,{budget:1}).complete){}
 assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());assert.deepEqual(a.l.stats(),b.l.stats());
 const bad=a.w.checkpoint(),e=bad.events.find(e=>e.interactionId==="economy.merchant-checkout.v1");e.causes=e.causes.filter(id=>id!==e.evidence.request.encounterExchange.responseEvent);
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),a.config).stats(),/replay mismatch/);
});
test("domain compilation rejects unknown payload, conflicting relief and burden, duplicate offers",()=>{
 const f=fixture(),d=f.domains[0],o=d.offers[0],compile=offers=>compileSocietalDomains({domains:[{...d,offers}],operators:[f.provider]});
 assert.throws(()=>compile([{...o,payload:{offer:"unknown"}}]),/Unknown merchant/);
 assert.throws(()=>compile([{...o,request:{need:"need",relief:U,burdens:{need:1n}}}]),/conflicts/);
 assert.throws(()=>compile([o,o]),/Invalid societal offer/);
});

test("ledger rejects a different otherwise affordable order against recorded encounter terms",()=>{
 const f=fixture();f.s.advance(2n);
 const saved=f.w.checkpoint(),sale=saved.events.at(-1);assert.equal(sale.interactionId,"economy.merchant-checkout.v1");
 // Reconstruct a clean pre-effect checkpoint by interrupting at the response.
 // The original checkout plan is admitted before the effect and replayed at that boundary.
 const request=structuredClone(sale.evidence.request);
 assert.equal(request.encounterExchange.payload.terms.quantity,1n);
 const altered=structuredClone(saved);
 const bad=altered.events.at(-1);bad.evidence.request.quantity=2n;bad.evidence.request.offer.legs[0].amount=2n;
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(altered),f.config).stats(),/exchange terms mismatch/);
});

test("public merchant template resolves exact tender and collection without an explicit pair offer",()=>{
 for(const organization of [false,true]){
  const f=fixture({dynamic:true,organization});f.s.advance(2n);
  const sale=sales(f)[0],terms=sale.evidence.request.encounterExchange.payload.terms;
  assert.equal(terms.buyer,0n);assert.equal(terms.seller,1n);assert.equal(terms.from,"cash.a");assert.equal(terms.collection,"collection");assert.equal(terms.amount,1n);
  assert.equal(terms.credential,organization?"card":undefined);
  assert.equal(f.provider.configuration().offers.length,0);
  assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(f.w.checkpoint()),f.config).stats(),f.l.stats());
 }
});
test("dynamic public terms do not expose stock or current seller authority",()=>{
 const f=fixture({dynamic:true,stock:0n});f.s.advance(2n);
 assert.equal(choices(f,"request")[0].evidence.exchange.selected,"commerce.one");
 assert.ok(choices(f,"response")[0].evidence.exchange.capabilityEvidence.issues.some(x=>x.reason==="insufficient-merchant-stock"));
 assert.equal(sales(f).length,0);
 const b=fixture({dynamic:true,organization:true});let n=0;while(!choices(b,"request").length){b.s.advance(2n,{budget:1});assert.ok(++n<40)}
 const resignation=b.w.commitGroupChange({expectedRevision:b.w.revision,region:"world",template:"human",states:["susceptible"],ranges:range(1n),kind:"grant",fromGroup:"sales",toGroup:null,reason:"Resignation"});
 b.s.advance(2n);assert.equal(choices(b,"response")[0].evidence.exchange.capabilityEvidence.outcome,"authority-unavailable");assert.ok(choices(b,"response")[0].causes.includes(resignation.id));
});
test("dynamic pending request survives checkpoint and pins collection",()=>{
 const a=fixture({dynamic:true});let n=0;while(!choices(a,"request").length){a.s.advance(2n,{budget:1});assert.ok(++n<40)}
 const b=fixture({dynamic:true,world:MacroWorld.fromCheckpoint(a.w.checkpoint()),seed:false});b.s.restoreCheckpoint(a.s.checkpoint());a.s.advance(4n);while(!b.s.advance(4n,{budget:1}).complete){}
 assert.deepEqual(a.w.checkpoint(),b.w.checkpoint());assert.deepEqual(a.s.checkpoint(),b.s.checkpoint());
 const bad=a.w.checkpoint(),sale=bad.events.find(e=>e.interactionId==="economy.merchant-checkout.v1");sale.evidence.request.encounterExchange.payload.terms.collection="other";
 for(const e of bad.events)if(e.evidence?.exchange?.binding?.payload?.terms)e.evidence.exchange.binding.payload.terms.collection="other";
 assert.throws(()=>new EconomicLedger(MacroWorld.fromCheckpoint(bad),a.config).stats(),/exchange terms mismatch/);
});

test("one merchant template serves distinct compressed-cohort buyers competing for finite stock",()=>{
 const w=new MacroWorld({id:"multi-merchant",count:4n,initialState:"susceptible"});
 w.defineCondition({region:"world",id:"payment",value:true});
 const ranges=(start,end)=>[{start,end}];
 for(const [id,start,end] of [["buyers",0n,2n],["workers",2n,4n],["sales",2n,4n]])w.defineGroup({id,members:ranges(start,end)});
 for(const [id,amount] of [["shelf",1n],["collection.0",0n],["collection.1",0n]])w.defineResource({region:"world",id,unit:"lot",amount});
 const org=owner("organization","shop"),config={version:1,source:"cohort merchant",accounts:[account("cash.0",owner("individual","0"),2n,[0n]),account("cash.1",owner("individual","1"),2n,[1n]),account("receipt",org,0n,[2n,3n]),account("boundary",owner("boundary","opening"),-4n,[])],settlement:{version:1,units:[{unit:"note",form:"claim",denomination:"USD",issuer:"bank"}],terminals:[{id:"terminal",region:"world",units:["note"],requires:[{region:"world",id:"payment",value:true}]}],credentials:[{id:"card.0",account:"cash.0",holder:0n},{id:"card.1",account:"cash.1",holder:1n}],acceptance:[{actor:2n,minimum:6000},{actor:3n,minimum:6000}],custody:{version:1,sites:[],initial:[]},authority:[{id:"sale",organization:"shop",region:"world",group:"sales",staffGroup:"workers",permissions:["sale"],requires:[]}],merchants:[{id:"shop",region:"world",stock:"shelf",unit:"lot",owner:org,prices:[{unit:"note",perLot:1n}],collection:[{buyer:0n,stock:"collection.0"},{buyer:1n,stock:"collection.1"}]}]}};
 const l=new EconomicLedger(w,config),provider=merchantCheckoutProvider({world:w,ledger:l,templates:[{id:"buy",merchant:"shop",quantity:1n,unit:"note",to:"receipt",assessment:9000,grant:"sale",terminal:"terminal"}]});
 const s=new ActivationScheduler({world:w}),cohorts=[{role:"buyer",group:"buyers",requests:["commerce.buy"],pressures:{need:U}},{role:"seller",group:"workers",requests:[],pressures:{income:U}}];
 const context=createEncounterContext(w,{actors:[],cohorts:cohorts.map(({role,group})=>({role,group,attention:U,visibility:U,send:["speech"],receive:["speech"]})),sites:[{region:"world",visibility:U,awarenessThreshold:1n,receptionThreshold:1n,channels:[{id:"speech",strength:U}]}]});
 const rolePairs=[{requester:"buyer",responder:"seller"}],agency=installSocietalDomains(s,{domains:[{version:1,id:"commerce",offers:[{id:"buy",operator:provider.id,payload:{offer:"buy"},request:projection("need"),response:projection("income"),rolePairs}]}],operators:[provider],actors:[],cohorts,cohortBudget:2,encounterContext:context});
 installSpatialEncounters(s,{sites:[{id:"shop",region:"world",every:1n,ratePerTick:U,maxPairs:2n,roles:cohorts.map(({role,group})=>({id:role,group,template:"human",state:"susceptible",activity:role,mode:"walking"})),areaSquareMeters:1n,saturationDensity:U}],agency});
 s.advance(1n);
 const requests=choices({w},"request"),responses=choices({w},"response");
 assert.equal(requests.length,2);assert.equal(responses.length,2);assert.equal(sales({w}).length,1);
 for(const e of requests){const a=e.evidence.exchange,terms=a.binding.payload.terms;assert.equal(terms.from,"cash."+a.actor);assert.equal(terms.credential,"card."+a.actor);assert.equal(terms.collection,"collection."+a.actor);assert.equal(terms.seller,a.other)}
 assert.ok(responses.some(e=>e.evidence.exchange.capabilityEvidence.issues.some(i=>i.reason==="insufficient-merchant-stock")));
 assert.equal(l.account("receipt").balance,1n);assert.equal(l.account("cash.0").balance+l.account("cash.1").balance,3n);
 assert.equal(w.resource("world","shelf").amount,0n);assert.equal(w.resource("world","collection.0").amount+w.resource("world","collection.1").amount,1n);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config).stats(),l.stats());
});

test("dynamic tender discovery distinguishes title and balance from possession",()=>{
 for(const organization of [false,true]){
  const f=fixture({dynamic:true,organization,stored:true});f.s.advance(2n);
  assert.equal(f.l.account("cash.a").balance,4n);
  assert.equal(choices(f,"request")[0].evidence.exchange.selected,null);
  assert.equal(choices(f,"response").length,0);assert.equal(sales(f).length,0);
 }
});
