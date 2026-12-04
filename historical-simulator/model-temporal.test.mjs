import test from "node:test";
import assert from "node:assert/strict";
import {compileTemporal,linearValue,boundedAdd,reinforce,discrepancy,keyedVariation} from "./model-temporal.mjs";
import {TemporalMeasurements} from "./temporal-measurements.mjs";
const linear={version:1,id:"strain",unit:"micro-ratio",timeUnit:"hour",min:"0",max:"1000000",kind:"linear",rate:"120000"};
const relax={version:1,id:"affect",unit:"micro-ratio",timeUnit:"hour",min:"-1000000",max:"1000000",kind:"relax",baseline:"0",halfLife:"4"};
test("linear trajectory matches dense per-tick reference and clips even at enormous elapsed time",()=>{
 for(const rate of [-120000n,0n,120000n])for(const start of [0n,3n,500000n,1000000n]){
  let dense=start;
  for(let t=0n;t<=30n;t++){assert.equal(linearValue(start,t,rate,0n,1000000n),dense);dense=boundedAdd(dense,rate,0n,1000000n)}
 }
 assert.equal(linearValue(3n,10n**100n,1n,0n,1000000n),1000000n);
 assert.equal(linearValue(3n,10n**100n,-1n,0n,1000000n),0n);
 const p=compileTemporal(linear),a={value:0n,at:10n};assert.equal(p.at(a,17n),840000n);assert.equal(p.at(a,19n),1000000n);
});
test("signed dyadic relaxation halves at boundaries, interpolates, and never overshoots baseline",()=>{
 const p=compileTemporal(relax),a={value:800000n,at:10n},b={value:-800000n,at:10n};
 assert.equal(p.at(a,12n),600000n);assert.equal(p.at(a,14n),400000n);assert.equal(p.at(a,18n),200000n);
 assert.equal(p.at(b,12n),-600000n);assert.equal(p.at(b,18n),-200000n);
 assert.equal(p.at(a,10n**100n),0n);assert.equal(p.at(b,10n**100n),0n);
 const q=compileTemporal({...relax,baseline:"200000"});assert.equal(q.at({value:-200000n,at:0n},4n),0n);assert.equal(q.at({value:200000n,at:0n},100n),200000n);
});
test("exact strict and inclusive crossing times agree with brute force on both trajectory directions",()=>{
 const defs=[{...linear,min:"-100",max:"100",rate:"7"},{...linear,min:"-100",max:"100",rate:"-7"},{...linear,min:"-100",max:"100",rate:"0"},{...relax,min:"-100",max:"100",baseline:"13",halfLife:"5"}];
 for(const def of defs){const p=compileTemporal(def);for(const value of [-100n,-27n,13n,78n,100n])for(const threshold of [-101n,-100n,-30n,0n,13n,20n,100n,101n])for(const relation of ["gte","gt","lte","lt"]){
  const a={value,at:7n},from=9n,through=80n;let expected=null;
  for(let t=from;t<=through;t++){const v=p.at(a,t),m=relation==="gte"?v>=threshold:relation==="gt"?v>threshold:relation==="lte"?v<=threshold:v<threshold;if(m){expected=t;break}}
  assert.equal(p.firstCrossing(a,{threshold,relation,from,through}),expected);
 }}
 const p=compileTemporal(linear),a={value:0n,at:0n};assert.equal(p.firstCrossing(a,{threshold:600000n}),5n);assert.equal(p.firstCrossing(a,{threshold:600000n,relation:"gt"}),6n);assert.equal(p.firstCrossing(a,{threshold:600000n,through:4n}),null);assert.equal(p.firstCrossing(a,{threshold:1000001n}),null);
 const q=compileTemporal({...relax,halfLife:"1000000000000000000000000000000"});assert.equal(q.firstCrossing({value:800000n,at:0n},{threshold:400000n,relation:"lte"}),1000000000000000000000000000000n-1000000000000000000000000000000n/400000n+1n);
});
test("observation and no-op changes preserve original anchors, meaningful changes re-anchor",()=>{
 const p=compileTemporal(relax),a={value:800000n,at:0n},before={...a};for(let i=0n;i<20n;i++)p.at(a,i);
 assert.deepEqual(a,before);assert.deepEqual(p.impulse(a,3n,0n),a);assert.deepEqual(p.reinforcement(a,3n,0n),a);
 const b=p.impulse(a,4n,-100000n);assert.deepEqual(b,{value:300000n,at:4n});assert.equal(p.at(b,8n),150000n);
 const c=p.reinforcement(b,8n,500000n);assert.deepEqual(c,{value:575000n,at:8n});
 assert.equal(reinforce(600000n,-500000n,0n,1000000n),300000n);assert.equal(reinforce(600000n,1000000n,0n,1000000n),1000000n);assert.equal(discrepancy(-3n,2n),5n);
});
test("variation is stable per semantic key, independent of query order, and bounded",()=>{
 const key={seed:"reference",world:"turlock",model:"psychology",version:1,subject:"123456789012345678901",channel:"affect",magnitude:100000n};
 const base=keyedVariation(key),others=Array.from({length:100},(_,i)=>({...key,subject:String(i)})),a=others.map(keyedVariation),b=[...others].reverse().map(keyedVariation).reverse();assert.deepEqual(a,b);assert.ok(a.every(x=>x>=-100000n&&x<=100000n));assert.ok(new Set(a).size>95);
 assert.equal(keyedVariation(key),base);assert.equal(keyedVariation({...key,magnitude:0n}),0n);
 assert.ok(new Set([base,keyedVariation({...key,version:2}),keyedVariation({...key,channel:"stress"}),keyedVariation({...key,occurrence:"42"}),keyedVariation({...key,occurrence:"43"})]).size===5);
});
test("profiles are data-only, bounded and insulated from caller mutation",()=>{
 const raw={...relax},p=compileTemporal(raw),a={value:800000n,at:0n};raw.kind="linear";raw.halfLife="1";const d=p.definition();d.baseline="999999";assert.equal(p.at(a,4n),400000n);
 for(const q of [{...relax,halfLife:"0"},{...relax,baseline:"1000001"},{...relax,rate:"1"},{...linear,rate:"1.1"},{...linear,max:"0"},{...linear,extra:"code"},{...linear,version:2},{...linear,timeUnit:""}])assert.throws(()=>compileTemporal(q));
 assert.throws(()=>p.at(a,-1n));assert.throws(()=>p.at({value:1000001n,at:0n},0n));assert.throws(()=>p.firstCrossing(a,{threshold:1n,relation:"bad"}));assert.throws(()=>p.firstCrossing(a,{threshold:1n,from:5n,through:4n}));
 assert.throws(()=>keyedVariation({seed:"",world:"w",model:"m",version:1,subject:"0",channel:"a",magnitude:1n}));
});
test("legacy sparse measurement trajectories retain exact dense behavior and checkpoint structure",()=>{
 const config={version:1,fields:[{id:"satisfaction",initial:600000,driftPerTick:-100000,feedback:[{kind:"interaction",mechanism:"service",rolePrefix:"participant:recipient.",delta:500000}]}]};
 const n=64,l=new TemporalMeasurements(config,{identityLimit:BigInt(n)}),dense=Array(n).fill(600000);let time=0n,seed=19;
 const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed};
 for(let k=1;k<=100;k++){const dt=rand()%3;time+=BigInt(dt);for(let i=0;i<n;i++)dense[i]=Math.max(0,dense[i]-dt*100000);
  const start=rand()%n,end=Math.min(n,start+1+rand()%20),role=k%5===0?"participant:staff.a":"participant:recipient.a";
  l.consume({eventId:k,at:time,kind:"interaction",mechanism:{id:"service"},roles:[{key:role,ranges:[{start:BigInt(start),end:BigInt(end)}]}]});
  if(role.startsWith("participant:recipient"))for(let i=start;i<end;i++)dense[i]=Math.min(1000000,dense[i]+500000);
  for(let i=0;i<n;i++)assert.equal(l.measure("satisfaction",[{start:BigInt(i),end:BigInt(i+1)}],time).value,dense[i]/1000000);
  if(k%10===0){const cp=l.checkpoint(),restored=new TemporalMeasurements(config,{identityLimit:BigInt(n)}).restore(cp,{time,eventCount:k});assert.deepEqual(restored.checkpoint(),cp)}
 }
 const huge=new TemporalMeasurements(config,{identityLimit:10n**30n});assert.equal(huge.measure("satisfaction",[{start:0n,end:10n**30n}],10n**100n).value,0);assert.equal(huge.stats().fields[0].segments,0);
});

test("next threshold transition predicts both activation and deactivation without polling",()=>{
 const p=compileTemporal(relax),a={value:800000n,at:0n};
 assert.equal(p.nextTransition(a,{threshold:400000n,relation:"gte"}),5n);
 assert.equal(p.nextTransition(a,{threshold:400000n,relation:"lt"}),5n);
 assert.equal(p.nextTransition(a,{threshold:400000n,relation:"gte",from:5n}),null);
 assert.equal(p.nextTransition(a,{threshold:400000n,relation:"gte",through:4n}),null);
 assert.equal(p.nextTransition(a,{threshold:400000n,relation:"gte",through:0n}),null);
 const q=compileTemporal(linear),b={value:0n,at:0n};
 assert.equal(q.nextTransition(b,{threshold:600000n,relation:"gte"}),5n);
 assert.equal(q.nextTransition(b,{threshold:600000n,relation:"gte",from:6n}),null);
 assert.throws(()=>q.nextTransition(b,{threshold:1n,relation:"toString"}));
});
