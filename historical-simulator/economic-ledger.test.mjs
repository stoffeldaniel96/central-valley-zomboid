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
