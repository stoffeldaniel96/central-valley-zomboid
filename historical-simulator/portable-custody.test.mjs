import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {EconomicLedger} from "./economic-ledger.mjs";
const asset={kind:"account",id:"goods"},owner=0n,carrier=1n;
const person=id=>({kind:"person",id}),site=id=>({kind:"site",id});
const cfg={version:1,source:"portable custody reference",accounts:[
 {id:"goods",owner:{kind:"individual",id:"0"},unit:"item",opening:5n,signers:[owner]},
 {id:"source",owner:{kind:"boundary",id:"opening"},unit:"item",opening:-5n,signers:[]}
],settlement:{version:1,units:[{unit:"item",form:"physical",denomination:"item",issuer:"none"}],terminals:[],credentials:[],acceptance:[],custody:{version:1,sites:[{id:"store",region:"home",access:"open",actors:[]}],initial:[{asset,lots:[{holder:person(owner),amount:3n},{holder:site("store"),amount:2n}]}]}}};
function fixture(){
 const world=new MacroWorld({id:"portable-custody-reference",count:2n,initialState:"susceptible"});
 world.partition("world",[{id:"home",count:2n},{id:"junction",count:0n},{id:"destination",count:0n}]);
 return {world,ledger:new EconomicLedger(world,cfg)};
}
const move=(w,actor,to)=>w.transferEntity({ordinal:actor,to,expectedRevision:w.revision,reason:"Authored arbitrary route leg"});
const command=(w,l,request)=>l.moveCustody({asset,...request},{expectedRevision:w.revision});
const lot=(view,holder)=>view.lots.find(x=>x.holder.kind===holder.kind&&x.holder.id===holder.id);
function check(w,l){
 const before=w.checkpoint(),view=l.custodyLocations(asset);
 assert.equal(view.at,w.time);assert.equal(view.revision,w.revision);assert.equal(view.titleOwner,owner);
 assert.equal(view.quantity,5n);assert.equal(view.lots.reduce((n,x)=>n+x.amount,0n),5n);
 assert.equal(l.account("goods").balance,5n);assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));
 assert.deepEqual(w.checkpoint(),before);return view;
}
test("physical custody follows actual carriers across arbitrary waypoints while stored and title-owned lots remain distinct",()=>{
 const {world:w,ledger:l}=fixture();
 const opening=check(w,l);assert.equal(lot(opening,site("store")).region,"home");
 const handoff=command(w,l,{action:"handoff",actor:owner,recipient:carrier,amount:2n});
 const before=l.custodyState(asset);
 move(w,carrier,"junction");let view=check(w,l);
 assert.equal(lot(view,person(carrier)).region,"junction");assert.equal(lot(view,person(carrier)).amount,2n);
 assert.equal(lot(view,person(owner)).region,"home");assert.equal(lot(view,person(owner)).amount,1n);
 assert.equal(lot(view,site("store")).region,"home");assert.equal(view.lastEvent,handoff.eventId);
 assert.deepEqual(l.custodyState(asset),before);
 const restored=MacroWorld.fromCheckpoint(w.checkpoint()),r=new EconomicLedger(restored,cfg);
 assert.deepEqual(r.custodyLocations(asset),view);
 for(const x of [w,restored])move(x,carrier,"destination");
 view=check(w,l);assert.equal(lot(view,person(carrier)).region,"destination");
 assert.deepEqual(r.custodyLocations(asset),view);assert.deepEqual(w.checkpoint(),restored.checkpoint());
 assert.equal(view.lastEvent,handoff.eventId);assert.deepEqual(l.custodyState(asset),before);
});
test("a physically stored lot stays at its site until actual local retrieval; read-only location cannot confer authority",()=>{
 const {world:w,ledger:l}=fixture();
 move(w,owner,"junction");let view=check(w,l);
 assert.equal(lot(view,person(owner)).region,"junction");assert.equal(lot(view,site("store")).region,"home");
 const before=w.checkpoint();
 assert.throws(()=>command(w,l,{action:"retrieve",actor:owner,site:"store",amount:2n}),/Storage site not present/);
 assert.deepEqual(w.checkpoint(),before);
 move(w,owner,"home");const retrieved=command(w,l,{action:"retrieve",actor:owner,site:"store",amount:2n});
 move(w,owner,"destination");view=check(w,l);
 assert.equal(view.lots.length,1);assert.equal(lot(view,person(owner)).amount,5n);
 assert.equal(lot(view,person(owner)).region,"destination");assert.equal(view.lastEvent,retrieved.eventId);
 assert.deepEqual(new EconomicLedger(MacroWorld.fromCheckpoint(w.checkpoint()),cfg).custodyLocations(asset),view);
});

const purchaseAsset={kind:"purchase",id:"grocer-buyer-0"};
function purchaseFixture(checkpoint=null){
 const config={version:1,source:"portable merchant reference",accounts:[
  {id:"buyer-cash",owner:{kind:"individual",id:"0"},unit:"cash",opening:10n,signers:[0n]},
  {id:"seller-cash",owner:{kind:"individual",id:"1"},unit:"cash",opening:0n,signers:[1n]},
  {id:"cash-boundary",owner:{kind:"boundary",id:"opening"},unit:"cash",opening:-10n,signers:[]}
 ],settlement:{version:1,units:[{unit:"cash",form:"physical",denomination:"USD",issuer:"reference"}],terminals:[],credentials:[],acceptance:[{actor:0n,minimum:5000},{actor:1n,minimum:5000}],custody:{version:1,sites:[{id:"waypoint-store",region:"junction",access:"open",actors:[]}],initial:[]},merchants:[{id:"grocer",region:"market",stock:"shelf",unit:"lot",owner:{kind:"individual",id:"1"},prices:[{unit:"cash",perLot:2n}],collection:[{buyer:0n,stock:"collection",delivery:{carryLimit:2n,sharedFinal:true,portableAsset:purchaseAsset.id,stops:[{region:"home",stock:"pantry",requires:[{region:"home",id:"road-open",value:true}]}]}}]}]}};
 const world=checkpoint?MacroWorld.fromCheckpoint(checkpoint):new MacroWorld({id:"portable-purchase-reference",count:2n,initialState:"susceptible"});
 if(!checkpoint){
  world.partition("world",[{id:"market",count:2n},{id:"junction",count:0n},{id:"home",count:0n}]);
  for(const [region,id,amount] of [["market","shelf",5n],["market","collection",0n],["home","pantry",0n]])world.defineResource({region,id,unit:"lot",amount});
  world.defineCondition({region:"home",id:"road-open",value:false});
 }
 return {world,ledger:new EconomicLedger(world,config)};
}
const checkout=(w,l,quantity=2n)=>l.checkout({merchant:"grocer",quantity,buyerAssent:true,offer:{buyer:0n,seller:1n,purpose:"local owned food",legs:[{from:"buyer-cash",to:"seller-cash",amount:quantity*2n}],assessments:[{actor:1n,value:9000,basis:"seller accepts"}]}},{expectedRevision:w.revision});
const convert=(w,l,phase,quantity=2n,expectedRevision=w.revision)=>l.movePortablePurchase({merchant:"grocer",buyer:0n,phase,quantity,assent:true},{expectedRevision});
function purchaseCheck(w,l,expected){
 const view=l.deliveryState("grocer",0n),s=l.custodyLocations(purchaseAsset),shelf=w.resource("market","shelf").amount,collection=w.resource("market","collection").amount,pantry=w.resource("home","pantry").amount;
 assert.equal(shelf+collection+pantry+s.quantity,5n);
 assert.equal(view.reserveStocks.reduce((n,x)=>n+x.amount,0n),expected);
 assert.equal(view.reserveStocks.at(-1).id,"pantry");assert.equal(view.portable.quantity,s.quantity);
 assert.equal(s.lots.reduce((n,x)=>n+x.amount,0n),s.quantity);
 assert.ok(l.stats().units.every(x=>x.held+x.boundary===0n));return s;
}
test("settled collection is converted exactly once to held custody and deposited after arbitrary travel",()=>{
 const {world:w,ledger:l}=purchaseFixture();
 const sale=checkout(w,l);assert.equal(sale.outcome,"settled");assert.equal(purchaseCheck(w,l,2n).quantity,0n);
 const opening=w.revision,pickup=convert(w,l,"pickup");let v=purchaseCheck(w,l,2n);
 assert.equal(v.quantity,2n);assert.equal(lot(v,person(0n)).region,"market");
 assert.equal(w.resource("market","collection").amount,0n);assert.equal(w.resource("home","pantry").amount,0n);
 const pe=w.events(pickup.eventId-1,1)[0];assert.equal(pe.flowKind,"custody");assert.deepEqual(pe.causes,[sale.eventId]);
 const cp=w.checkpoint();assert.throws(()=>convert(w,l,"pickup",2n,opening),/Stale/);assert.throws(()=>convert(w,l,"pickup"),/Insufficient/);assert.deepEqual(w.checkpoint(),cp);
 const {world:r,ledger:rl}=purchaseFixture(cp);
 for(const x of [w,r])move(x,0n,"junction");v=purchaseCheck(w,l,2n);assert.equal(lot(v,person(0n)).region,"junction");
 assert.deepEqual(rl.custodyLocations(purchaseAsset),v);
 assert.throws(()=>convert(w,l,"deposit"),/local collection or deposit/);
 for(const x of [w,r])move(x,0n,"home");v=purchaseCheck(w,l,2n);assert.equal(lot(v,person(0n)).region,"home");assert.equal(w.resource("home","pantry").amount,0n);
 const deposit=convert(w,l,"deposit"),other=convert(r,rl,"deposit");assert.equal(deposit.eventId,other.eventId);
 assert.equal(purchaseCheck(w,l,2n).quantity,0n);assert.equal(w.resource("home","pantry").amount,2n);
 assert.ok(w.events(deposit.eventId-1,1)[0].causes.includes(pickup.eventId));assert.deepEqual(w.checkpoint(),r.checkpoint());
 assert.deepEqual(purchaseFixture(w.checkpoint()).ledger.custodyLocations(purchaseAsset),l.custodyLocations(purchaseAsset));
 assert.equal(l.account("buyer-cash").balance,6n);assert.throws(()=>convert(w,l,"deposit"),/quantity/);
});
test("portable purchased goods remain owned but cannot be deposited from another custodian or remote storage",()=>{
 const {world:w,ledger:l}=purchaseFixture();checkout(w,l);convert(w,l,"pickup");
 for(const actor of [0n,1n])move(w,actor,"junction");
 const cmd=request=>l.moveCustody({asset:purchaseAsset,...request},{expectedRevision:w.revision});
 cmd({action:"store",actor:0n,site:"waypoint-store",amount:1n});
 cmd({action:"handoff",actor:0n,recipient:1n,amount:1n});
 move(w,0n,"home");let v=purchaseCheck(w,l,2n);
 assert.equal(v.titleOwner,0n);assert.equal(lot(v,person(1n)).region,"junction");assert.equal(lot(v,site("waypoint-store")).region,"junction");
 const cp=w.checkpoint();assert.throws(()=>convert(w,l,"deposit",1n),/Insufficient physical custody/);assert.deepEqual(w.checkpoint(),cp);
 move(w,0n,"junction");cmd({action:"retrieve",actor:0n,site:"waypoint-store",amount:1n});cmd({action:"handoff",actor:1n,recipient:0n,amount:1n});
 move(w,0n,"home");convert(w,l,"deposit");assert.equal(purchaseCheck(w,l,2n).quantity,0n);
 assert.deepEqual(purchaseFixture(w.checkpoint()).ledger.custodyLocations(purchaseAsset),l.custodyLocations(purchaseAsset));
});
test("held purchase quantity counts against the existing reference carry limit and purchase reserve",()=>{
 const {world:w,ledger:l}=purchaseFixture();checkout(w,l);convert(w,l,"pickup");
 checkout(w,l,1n);assert.equal(purchaseCheck(w,l,3n).quantity,2n);
 const cp=w.checkpoint();assert.throws(()=>convert(w,l,"pickup",1n),/carrying limit/);assert.deepEqual(w.checkpoint(),cp);
 assert.equal(w.resource("market","collection").amount,1n);
 const p=l.deliveryState("grocer",0n);assert.equal(p.reserveStocks.find(x=>x.kind==="portablePurchase").amount,2n);
});
