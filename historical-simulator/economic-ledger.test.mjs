import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGeography} from "./geography.mjs";
import {refineWeeklyCity} from "./weekly-pilot.mjs";
import {SimulatorInspector} from "./inspector.mjs";
import {EconomicLedger,normalizeEconomy} from "./economic-ledger.mjs";
import {MacroWorld} from "./macro-world.mjs";
const account=(id,kind,owner,unit,opening,signers)=>({id,owner:{kind,id:owner},unit,opening,signers});
const cfg=(a,b)=>({version:1,source:"synthetic reference opening",accounts:[
 account("cash-a","individual",String(a),"USD.cent",1000n,[a]),account("cash-b","individual",String(b),"USD.cent",0n,[b]),
 account("cash-source","boundary","opening-currency","USD.cent",-1000n,[]),
 account("goods-a","individual",String(a),"reference.item",0n,[a]),account("goods-b","individual",String(b),"reference.item",4n,[b]),
 account("goods-source","boundary","opening-items","reference.item",-4n,[])
]});
const exchange=(a,b)=>({purpose:"explicit reference exchange",actors:[a,b],postings:[{account:"cash-a",delta:-250n,signer:a},{account:"cash-b",delta:250n,signer:b},{account:"goods-a",delta:1n,signer:a},{account:"goods-b",delta:-1n,signer:b}]});
test("exact balanced multi-unit trade, no implicit mint or stock, replay and rejected mutations",()=>{
 const w=new MacroWorld({id:"ledger-fixture",count:3n,initialState:"susceptible"}),config=cfg(0n,1n),l=new EconomicLedger(w,config),req=exchange(0n,1n),cmd=q=>l.commit(q,{expectedRevision:w.revision,authorize:()=>true});
 assert.throws(()=>normalizeEconomy({...config,accounts:config.accounts.slice(1)}),/balanced/);
 assert.throws(()=>cmd({...req,postings:req.postings.slice(1)}),/balance/);
 assert.throws(()=>cmd({...req,postings:req.postings.map((p,i)=>i===0?{...p,signer:1n}:p)}),/authorization/);
 assert.throws(()=>l.commit(req,{expectedRevision:w.revision,authorize:()=>false}),/current authority/);
 assert.equal(w.eventCount,0);const first=cmd(req);assert.equal(l.account("cash-a").balance,750n);assert.equal(l.account("goods-a").balance,1n);
 assert.ok(l.stats().units.every(u=>u.held+u.boundary===0n));
 const second=cmd(req);assert.ok(w.events(second.eventId-1,1)[0].causes.includes(first.eventId));
 const restored=new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),config);assert.deepEqual(restored.stats(),l.stats());assert.deepEqual(restored.account("cash-b"),l.account("cash-b"));
 cmd(req);cmd(req);const before=w.checkpoint();assert.throws(()=>cmd(req),/Insufficient/);assert.deepEqual(w.checkpoint(),before);
});
test("inspector economic profile binds checkpoint and separate household account authority",()=>{
 const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),data=refineWeeklyCity(raw),base=new SimulatorInspector(data,{horizon:48}),home=base.local({city:"turlock"}).homes[0].id,[a,b]=base.households({home,limit:2}).households,actor=a.members.find(m=>m.age==="adult").ordinal,other=b.members.find(m=>m.age==="adult").ordinal;
 const config=cfg(actor,other);config.accounts.push(account("pool","household",a.id,"USD.cent",0n,[actor]));
 const i=new SimulatorInspector(data,{horizon:48,economy:config}),cmd=request=>{const {generation,revision}=i.economicState();return i.authorizedEconomicAction({generation,revision,request})};
 const payment={purpose:"member deposits to explicit pooled account",actors:[actor],postings:[{account:"cash-a",delta:-100n,signer:actor},{account:"pool",delta:100n,signer:actor}]};
 const start=i.export(),first=cmd(payment);assert.equal(i.economicState({account:"pool"}).account.balance,100n);
 assert.ok(i.occurrence({eventId:first.eventId}).occurrence.effects.some(e=>e.kind==="account-posting"));
 const saved=i.export();i.restore(saved);assert.equal(i.economicState({account:"pool"}).account.balance,100n);
 assert.throws(()=>base.restore(saved),/profile mismatch/);
 const pin=i.economicState();i.authorizedHouseholdAction({generation:pin.generation,revision:pin.revision,request:{action:"leave",actor}});
 const invalid=i.export();assert.throws(()=>cmd(payment),/current authority/);assert.equal(i.export(),invalid);
 i.restore(start);assert.equal(cmd(payment).eventId,first.eventId);assert.equal(i.export(),saved);
 i.fork({region:"turlock",count:1});cmd(exchange(actor,other));assert.equal(i.economicState({branch:"knox",account:"cash-b"}).account.balance,0n);assert.equal(i.economicState({account:"cash-b"}).account.balance,250n);
});

test("inspector tender resolution pins profile, actual actors, causal attempts and fork state",()=>{
 const raw=parseGeography(readFileSync(new URL("./california-2020.geography.json",import.meta.url),"utf8")),data=refineWeeklyCity(raw),base=new SimulatorInspector(data,{horizon:48}),homes=base.local({city:"turlock"}).homes,home=homes[0].id,[a,b]=base.households({home,limit:2}).households,buyer=a.members.find(m=>m.age==="adult").ordinal,seller=b.members.find(m=>m.age==="adult").ordinal;
 const config=cfg(buyer,seller);
 for(const x of config.accounts)if(x.unit==="USD.cent"){x.unit="note.5";x.opening/=250n}
 config.accounts.push(account("claim-a","individual",String(buyer),"deposit.cent",1000n,[buyer]),account("claim-b","individual",String(seller),"deposit.cent",0n,[seller]),account("claim-source","boundary","opening-claims","deposit.cent",-1000n,[]));
 config.settlement={version:1,units:[{unit:"note.5",form:"physical",denomination:"USD",issuer:"issuer.us"},{unit:"reference.item",form:"physical",denomination:"item",issuer:"none"},{unit:"deposit.cent",form:"claim",denomination:"USD",issuer:"bank.reference"}],terminals:[{id:"local-terminal",region:home,units:["deposit.cent"],requires:[{region:home,id:"operational",value:true}]},{id:"remote-terminal",region:homes[1].id,units:["deposit.cent"],requires:[{region:homes[1].id,id:"operational",value:true}]}],credentials:[{id:"card",account:"claim-a",holder:buyer}],acceptance:[{actor:buyer,minimum:5000},{actor:seller,minimum:6000}]};
 const i=new SimulatorInspector(data,{horizon:48,economy:config}),cmd=(request,branch="ordinary",pin=i.economicState({branch}))=>i.resolveTender({branch,generation:pin.generation,revision:pin.revision,request});
 const request=(electronic=false,value=9000,terminal="local-terminal")=>({buyer,seller,purpose:"explicit reference tender",legs:[electronic?{from:"claim-a",to:"claim-b",amount:250n,terminal,credential:"card"}:{from:"cash-a",to:"cash-b",amount:1n},{from:"goods-b",to:"goods-a",amount:1n}],assessments:[{actor:seller,value,basis:"seller's explicit assessment"},{actor:buyer,value:9000,basis:"buyer's explicit assessment"}]});
 const initial=i.export(),pin=i.economicState(),first=cmd(request(true));
 assert.equal(first.outcome,"settled");assert.equal(i.economicState({account:"claim-a"}).account.balance,750n);
 assert.throws(()=>cmd(request(),"ordinary",pin),/Stale/);
 assert.ok(i.occurrence({eventId:first.eventId}).occurrence.effects.some(e=>e.kind==="account-posting"));
 const refused=cmd(request(false,1000));assert.equal(refused.outcome,"refused");assert.equal(i.occurrence({eventId:refused.eventId}).occurrence.effects.length,0);
 const unavailable=cmd(request(true,9000,"remote-terminal"));assert.equal(unavailable.outcome,"infeasible");assert.equal(i.economicState({account:"claim-a"}).account.balance,750n);
 const saved=i.export();i.restore(saved);assert.equal(i.economicState().attempts,3);assert.equal(i.export(),saved);
 assert.throws(()=>base.restore(saved),/profile mismatch/);
 const nextPin=i.economicState();assert.throws(()=>i.authorizedEconomicAction({generation:nextPin.generation,revision:nextPin.revision,request:exchange(buyer,seller)}),/requires a tender offer/);
 i.fork({region:"turlock",count:1});
 assert.equal(cmd(request()).outcome,"settled");assert.equal(i.economicState({account:"cash-b"}).account.balance,1n);assert.equal(i.economicState({branch:"knox",account:"cash-b"}).account.balance,0n);
 assert.equal(cmd(request(true),"knox").outcome,"settled");assert.equal(i.economicState({branch:"knox",account:"claim-a"}).account.balance,500n);assert.equal(i.economicState({account:"claim-a"}).account.balance,750n);
 i.restore(initial);assert.equal(cmd(request(true)).eventId,first.eventId);
});
