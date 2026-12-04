import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {PersistentModelState} from "./persistent-model-state.mjs";
import {compileTemporal} from "./model-temporal.mjs";
const range=(start,end)=>({start:BigInt(start),end:BigInt(end)});
const operator={version:1,id:"stress.recovery",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"4"};
const effect=(id,mechanism,amount,rolePrefix="actor",operation="impulse",kind="activity")=>({id,kind,mechanism,rolePrefix,operation,amount:String(amount)});
function profile(n){return {version:1,id:"reference-appraisal",template:"human",scope:[range(0,n)],fields:[{id:"stress",operator,initial:"0",feedback:[effect("load","reference.load",400000),effect("relief","reference.relief",-200000),effect("support","reference.support",-500000,"participant:recipient","reinforcement","interaction")]}]}}
function world(n=8n){return new MacroWorld({id:"persistent-fixture",count:n})}
function act(w,at,mechanism,rs){w.advanceLifecycle(BigInt(at));return w.recordParticipation({expectedRevision:w.revision,region:"world",activityId:mechanism,template:"human",state:"living",ranges:rs,reason:"Explicit synthetic reference experience"})}
function sync(s,budget=100){let r;do{r=s.sync({budget})}while(!r.complete);return r}
const read=(s,a)=>s.measure("stress",[range(a,a+1)]).segments[0];
test("persistent stress accumulates through committed experiences, preserving unrelated anchors and exact causality",()=>{
 const w=world(),s=new PersistentModelState(w,profile(8));
 const a=act(w,0,"reference.load",[range(0,4)]);assert.throws(()=>read(s,0),/synchronized/);sync(s);
 const b=act(w,2,"reference.load",[range(2,6)]);sync(s);
 assert.equal(read(s,0).value,300000n);assert.equal(read(s,2).value,700000n);assert.equal(read(s,4).value,400000n);
 assert.deepEqual(read(s,0).anchor,{value:400000n,at:0n,event:a.id});
 const c=act(w,4,"reference.relief",[range(2,3)]);sync(s);
 assert.equal(read(s,2).value,325000n);assert.equal(read(s,3).value,525000n);assert.equal(read(s,0).value,200000n);
 assert.deepEqual(s.history(2n).rows.map(x=>x.event),[a.id,b.id,c.id]);assert.deepEqual(s.history(2n).rows.map(x=>x.changes[0].previousEvent),[null,a.id,b.id]);
 const cp=s.checkpoint(),stats=s.stats(),rev=w.revision;read(s,0);s.partition(["stress"],[range(0,8)]);s.history(2n);s.nextTransition("stress",[range(0,8)],{threshold:100000n});
 assert.deepEqual(s.stats(),stats);assert.deepEqual(s.checkpoint(),cp);assert.equal(w.revision,rev);
});
test("exact large cohorts, explicit scope, signed state, and analytical transitions",()=>{
 const n=10n**24n,w=world(n),p=profile(n);
 p.fields.push({id:"affect",operator:{...operator,id:"affect",min:"-1000000"},initial:"0",feedback:[effect("negative","reference.load",-400000)]});
 const s=new PersistentModelState(w,p);assert.equal(s.stats().fields[0].segments,0);
 act(w,0,"reference.load",[range(10,20)]);sync(s);
 const g=s.partition(["stress","affect"],[range(0,n)]);assert.equal(g.length,2);assert.equal(g.reduce((x,y)=>x+y.count,0n),n);
 assert.deepEqual(g.find(x=>x.count===10n).values,{affect:-400000n,stress:400000n});
 assert.deepEqual(s.nextTransition("stress",[range(0,n)],{threshold:200000n}),{at:5n,ranges:[range(10,20)]});
 assert.throws(()=>s.partition(["stress"],[range(0,n)],{maxGroups:1}),/cohort limit/);
 assert.throws(()=>s.measure("stress",[range(n,n+1n)]),/baseline scope/);
 w.advanceLifecycle(10n**12n);assert.equal(read(s,10).value,0n);assert.equal(s.stats().fields[0].explicitIdentities,10n);
});
test("interaction feedback distinguishes directed participant roles and never infers reciprocity",()=>{
 const w=world(),s=new PersistentModelState(w,profile(8));act(w,0,"reference.load",[range(0,2)]);sync(s);
 w.advanceLifecycle(2n);const e=w.commitInteraction({expectedRevision:w.revision,region:"world",interactionId:"reference.support",batches:1n,observation:true,roles:[{id:"speaker",template:"human",state:"living",count:1n,ranges:[range(0,1)]},{id:"recipient",template:"human",state:"living",count:1n,ranges:[range(1,2)]}],reason:"Explicit reference support interaction"});
 sync(s);assert.equal(read(s,0).value,300000n);assert.equal(read(s,1).value,150000n);assert.equal(read(s,1).anchor.event,e.id);assert.equal(s.history(0n).rows.length,1);
});
test("bounded replay produces identical anchors, history and future projections; configuration mismatch rejects",()=>{
 const w=world(),p=profile(8),s=new PersistentModelState(w,p);
 for(let i=0;i<20;i++)act(w,i,i%3===0?"reference.relief":"reference.load",[range(i%6,i%6+2)]);
 let r=s.sync({budget:3});assert.equal(r.cursor,3);assert.equal(r.complete,false);assert.throws(()=>s.checkpoint(),/synchronized/);sync(s,3);
 const restored=MacroWorld.fromCheckpoint(w.checkpoint()),b=new PersistentModelState(restored,p);sync(b,1);b.verifyCheckpoint(s.checkpoint());
 assert.deepEqual(b.measure("stress",[range(0,8)]),s.measure("stress",[range(0,8)]));assert.deepEqual(b.stats(),s.stats());
 let cursor=0,events=[];for(let i=0;i<100;i++){const page=b.history(2n,{after:cursor,limit:1,scan:2});events.push(...page.rows);if(page.complete)break;cursor=page.next}
 assert.deepEqual(events,s.history(2n).rows);
 const changed=structuredClone(p);changed.fields[0].operator.halfLife="8";const c=new PersistentModelState(restored,changed);sync(c);assert.throws(()=>c.verifyCheckpoint(s.checkpoint()),/Incompatible/);
});
test("sparse persistent trajectories match a dense anchor reference across overlaps and no-op updates",()=>{
 const w=world(64n),s=new PersistentModelState(w,profile(64)),op=compileTemporal(operator),dense=Array.from({length:64},()=>({value:0n,at:0n}));let seed=42,t=0n;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed};
 for(let k=0;k<120;k++){
  t+=BigInt(rand()%4);const start=rand()%64,end=Math.min(64,start+1+rand()%20),positive=k%3!==0,delta=positive?400000n:-200000n;
  act(w,t,positive?"reference.load":"reference.relief",[range(start,end)]);sync(s);
  for(let i=start;i<end;i++)dense[i]=op.impulse(dense[i],t,delta);
  for(let i=0;i<64;i++){const a=read(s,i);assert.equal(a.value,op.at(dense[i],t));assert.equal(a.anchor.at,dense[i].at);assert.equal(a.anchor.value,dense[i].value)}
 }
});
test("profile rejects overlapping scope, unsupported types and invalid feedback; unmatched experiences do not mutate anchors",()=>{
 const w=world(),p=profile(8);
 for(const change of [q=>q.scope.push(range(1,2)),q=>q.fields[0].operator.timeUnit="hour",q=>q.fields[0].feedback[0].operation="arbitrary",q=>q.fields[0].feedback[0].amount="0.1"]){const q=structuredClone(p);change(q);assert.throws(()=>new PersistentModelState(w,q))}
 const s=new PersistentModelState(w,p);act(w,0,"reference.unmatched",[range(0,8)]);sync(s);assert.equal(s.stats().traceEvents,0);assert.equal(s.stats().fields[0].segments,0);
});

test("same world id, time and occurrence count with divergent projected histories rejects checkpoint comparison",()=>{
 const a=world(),b=world(),x=new PersistentModelState(a,profile(8)),y=new PersistentModelState(b,profile(8));
 act(a,2,"reference.load",[range(0,2)]);act(b,2,"reference.load",[range(1,3)]);sync(x);sync(y);
 assert.equal(a.id,b.id);assert.equal(a.time,b.time);assert.equal(a.eventCount,b.eventCount);
 assert.throws(()=>y.verifyCheckpoint(x.checkpoint()),/Incompatible/);
 const c=new PersistentModelState(MacroWorld.fromCheckpoint(a.checkpoint()),profile(8));sync(c);c.verifyCheckpoint(x.checkpoint());
 a.advanceLifecycle(3n);assert.throws(()=>x.verifyCheckpoint(c.checkpoint()),/Incompatible/);
});
