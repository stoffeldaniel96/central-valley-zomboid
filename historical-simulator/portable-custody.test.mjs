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
