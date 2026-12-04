import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {CitizenHistory} from "./citizen-history.mjs";
import {referenceRelationshipProfile,compileRelationship,DirectedRelationshipState,commitSemanticContact} from "./relationship-reference.mjs";
const U=1000000n;
const neutral={openness:500000n,conscientiousness:500000n,extraversion:500000n,agreeableness:500000n,neuroticism:500000n};
const received=(meaning,signals={},disposition=neutral,intensity=U)=>({meaning,appraisal:{intensity,disposition:{...disposition},interpretation:{warmth:0n,reliability:0n,competence:0n,harm:0n,threat:0n,benefit:0n,...signals}}});
const positive=()=>received("support",{warmth:U,reliability:U,competence:500000n,benefit:U});
const negative=()=>received("criticism",{warmth:-U,harm:U,threat:U,reliability:-U});
const world=(n=3n)=>new MacroWorld({id:"relationship-fixture",count:n,initialState:"susceptible"});
const sync=(s,budget=100)=>{while(!s.sync({budget}).complete){}};
const say=(w,sender,recipient,r,intention="support",causes=[])=>commitSemanticContact(w,{sender,recipient,intention,received:r,causes});
test("intended support and received criticism produce asymmetric directed relationships, not mutual feelings",()=>{
 const w=world(),s=new DirectedRelationshipState(w);const e=say(w,0n,1n,negative());
 assert.throws(()=>s.measure(1n,0n),/synchronized/);sync(s);
 const a=s.measure(1n,0n);assert.ok(a.values.familiarity>0n);assert.ok(a.values.trust<0n);assert.ok(a.values.affection<0n);assert.ok(a.values.resentment>0n);assert.ok(a.values.fear>0n);assert.equal(s.measure(0n,1n),null);
 const h=s.history(1n).rows[0];assert.equal(h.event,e.id);assert.equal(h.interpretation.meaning,"criticism");assert.equal(h.priorEvent,null);assert.equal(s.history(0n).rows.length,0);
 assert.equal(s.stats().pairs,1);
 say(w,1n,0n,positive());sync(s);assert.ok(s.measure(0n,1n).values.trust>0n);assert.deepEqual(s.measure(1n,0n),a);
});
test("frequency, intensity and recipient dispositions influence distinct relationship dimensions",()=>{
 const w=world(),s=new DirectedRelationshipState(w);
 const e=say(w,0n,1n,positive());sync(s);const first=s.measure(1n,0n);
 const e2=say(w,0n,1n,positive(),"support",[e.id]);sync(s);const second=s.measure(1n,0n);
 assert.ok(second.values.familiarity>first.values.familiarity);assert.ok(second.values.trust>first.values.trust);assert.equal(second.contacts,2);assert.equal(s.history(1n).rows[1].priorEvent,e.id);
 const m=compileRelationship(referenceRelationshipProfile()),low=received("threat",{threat:U,harm:U},{...neutral,neuroticism:0n}),high=received("threat",{threat:U,harm:U},{...neutral,neuroticism:U});
 const a=m.evaluate(first.values,low.appraisal),b=m.evaluate(first.values,high.appraisal);assert.ok(b.after.fear>a.after.fear);assert.ok(b.after.resentment>a.after.resentment);
 const weak=positive();weak.appraisal.intensity=100000n;assert.ok(m.evaluate(first.values,weak.appraisal).after.trust<m.evaluate(first.values,positive().appraisal).after.trust);
 w.advanceLifecycle(1440n);assert.ok(s.measure(1n,0n).values.trust<second.values.trust);assert.equal(s.measure(1n,0n).lastEvent,e2.id);
});
test("unreceived expressions create no relationship or recipient interpretation; sparse namespace",()=>{
 const w=world(10n**24n),s=new DirectedRelationshipState(w);say(w,0n,1n,null);sync(s);assert.equal(s.stats().pairs,0);
 say(w,0n,10n**24n-1n,positive());sync(s);assert.equal(s.stats().pairs,1);assert.equal(s.person(0n).rows.length,0);assert.equal(s.person(10n**24n-1n).rows[0].other,0n);
 const h=new CitizenHistory({world:w});assert.equal(h.page({actor:1n}).rows.flatMap(r=>r.facts).filter(f=>f.kind==="semantic-reception").length,0);
});
test("replay, indexed actor pages, and divergent checkpoint detection preserve committed history",()=>{
 const w=world(),s=new DirectedRelationshipState(w);for(let i=0;i<5;i++){w.advanceLifecycle(BigInt(i));say(w,BigInt(i%2)*2n,1n,i%2?negative():positive())}
 assert.equal(s.sync({budget:2}).complete,false);sync(s,1);const before=w.checkpoint(),cp=s.checkpoint(),a=s.person(1n,{limit:1});assert.equal(a.rows.length,1);assert.equal(s.person(1n,{after:a.next,limit:1}).rows.length,1);
 const h=s.history(1n,{limit:2});assert.equal(h.rows.length,2);assert.equal(s.history(1n,{after:h.next,limit:3}).rows.length,3);
 const b=new DirectedRelationshipState(MacroWorld.fromCheckpoint(before));sync(b,3);b.verifyCheckpoint(cp);assert.deepEqual(b.person(1n),s.person(1n));assert.deepEqual(b.history(1n),s.history(1n));assert.deepEqual(w.checkpoint(),before);
 const changed=referenceRelationshipProfile();changed.strength="100000";const c=new DirectedRelationshipState(w,changed);sync(c);assert.throws(()=>c.verifyCheckpoint(cp),/Incompatible/);
});
test("history preserves perspective and does not disclose private interpretation as speaker knowledge",()=>{
 const w=world();say(w,0n,1n,negative());const h=new CitizenHistory({world:w});
 for(const actor of [0n,1n,2n]){
  const p=h.page({actor}),q=h.indexedPage({actor});assert.deepEqual(p.rows,q.rows);
  const facts=p.rows.flatMap(r=>r.facts);const expression=facts.find(f=>f.kind==="semantic-expression"),reception=facts.find(f=>f.kind==="semantic-reception");
  assert.equal(!!expression,actor===0n);assert.equal(!!reception,actor===1n);
  if(expression){assert.equal(expression.intention,"support");assert.equal(expression.meaning,undefined)}
  if(reception){assert.equal(reception.meaning,"criticism");assert.equal(reception.intention,undefined)}
 }
});
test("invalid contact evidence fails before mutation, and unrelated contacts do not update a pair",()=>{
 const w=world(),s=new DirectedRelationshipState(w);assert.throws(()=>say(w,0n,0n,positive()),/contact/);
 const bad=positive();bad.appraisal.interpretation.threat=U+1n;assert.throws(()=>say(w,0n,1n,bad),/ratio/);assert.equal(w.eventCount,0);
 say(w,0n,1n,positive());sync(s);const original=s.measure(1n,0n);say(w,0n,2n,negative());sync(s);assert.deepEqual(s.measure(1n,0n),original);
});

test("historical relationship reads honor same-tick order and retain independent dimension provenance",()=>{
 const w=world();const first=say(w,0n,1n,positive());const second=say(w,0n,1n,received("competent",{competence:U}));const third=say(w,0n,1n,negative());
 const s=new DirectedRelationshipState(w);
 assert.throws(()=>s.measureBefore(1n,0n,second.id),/frontier/);
 assert.equal(s.measureBefore(1n,0n,first.id).relationship,null);
 s.sync({through:first.id});const a=s.measureBefore(1n,0n,second.id).relationship;
 s.sync({through:second.id});const b=s.measureBefore(1n,0n,third.id).relationship;
 assert.equal(a.asOf,b.asOf);assert.equal(b.anchors.trust.event,first.id);assert.deepEqual(a.anchors.trust,b.anchors.trust);assert.equal(b.anchors.respect.event,second.id);
 assert.throws(()=>s.measure(1n,0n),/synchronized/);assert.throws(()=>s.sync({through:first.id}),/frontier/);
 sync(s);assert.equal(s.measure(1n,0n).anchors.trust.event,third.id);
 const other=world();say(other,0n,1n,negative());say(other,0n,1n,received("competent",{competence:U}));say(other,0n,1n,negative());const different=new DirectedRelationshipState(other);sync(different);
 assert.throws(()=>different.verifyCheckpoint(s.checkpoint()),/Incompatible/);
});
