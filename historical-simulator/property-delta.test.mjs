import test from "node:test";
import assert from "node:assert/strict";
import {describeDelta,resolveProperty,informationSources} from "./property-delta.mjs";

const sample = (value,observedAt,extra={}) =>
  ({source:"observed",observedAt,value,confidence:900000n,precision:"exact",...extra});
const pair = (type,a,b,policy={}) =>
  resolveProperty({type,...policy},[sample(a,1n),sample(b,2n)]).delta;

test("delta vocabulary keeps symbols, certainty, size and desirability separate",()=>{
  const codes = {unknown:"?",unchanged:"=",approximate:"≈",suspected:"Δ?",changed:"Δ",
    "maybe-up":"↑?","maybe-down":"↓?",up:"↑",down:"↓",fluctuating:"↕",
    replaced:"↔",added:"+",removed:"−",conflicting:"≠"};
  for (const [code,symbol] of Object.entries(codes)) assert.equal(describeDelta(code).symbol,symbol);
  assert.equal(describeDelta("up",{magnitude:"substantial"}).symbol,"↑↑");
  assert.equal(describeDelta("down",{magnitude:"extreme"}).symbol,"↓↓");
  assert.equal(describeDelta("up").interpretation,null);
  assert.equal(describeDelta("up",{interpretation:"worsening"}).interpretation,"worsening");
  for (const code of ["toString","sideways",null]) assert.throws(()=>describeDelta(code));
  assert.throws(()=>describeDelta("down",{amount:5n}));
  assert.throws(()=>describeDelta("unknown",{magnitude:"substantial"}));
});

test("a noticeable change may be suspected without direction, interval or either endpoint",()=>{
  const cue = {source:"sensed",observedAt:5n,confidence:840000n,
    change:{code:"suspected",magnitude:"noticeable"}};
  const r = resolveProperty({type:"measurement",unit:"kg"},[cue]);
  assert.equal(r.current,null);assert.equal(r.previous,null);
  assert.deepEqual(r.delta,{code:"suspected",symbol:"Δ?",detection:"suspected",direction:"unknown",
    magnitude:"noticeable",amount:null,quantification:"unknown",interpretation:null,
    source:"sensed",observedAt:5n,since:null,confidence:840000n});
  assert.equal(resolveProperty({type:"numeric"},[]).delta.code,"unknown");
  assert.equal(resolveProperty({type:"numeric"},[sample(0n,2n)]).delta.code,"unknown");
});

test("newer subjective change does not acquire the sign of older measurements",()=>{
  const rows=[sample(100n,0n),sample(200n,1n),{source:"estimated",observedAt:2n,
    confidence:950000n,since:0n,change:{code:"changed",magnitude:"substantial"}}];
  const view=resolveProperty({type:"numeric"},rows);
  assert.equal(view.current.value,200n);
  assert.equal(view.delta.symbol,"Δ");assert.equal(view.delta.amount,null);
  assert.equal(view.delta.direction,"unknown");assert.equal(view.delta.since,0n);
  assert.equal(resolveProperty({type:"numeric"},[...rows,sample(50n,4n)]).delta.symbol,"↓");
});

test("observation time wins over access order and repeated checks can use a comparison interval",()=>{
  const rows=[sample(5n,10n),sample(8n,25n),sample(8n,26n,{source:"estimated",precision:"approximate"}),
    sample(4n,1n,{source:"memorized",confidence:100000n})];
  const r=resolveProperty({type:"numeric",interval:5n},rows);
  assert.equal(r.current.source,"estimated");assert.equal(r.previous.observedAt,10n);
  assert.equal(r.delta.amount,3n);assert.equal(r.delta.quantification,"approximate");
  assert.equal(r.delta.since,10n);assert.equal(r.delta.observedAt,26n);
  assert.equal(resolveProperty({type:"numeric"},rows).delta.symbol,"=");
  assert.equal(resolveProperty({type:"numeric",interval:30n},rows).previous,null);
  for (const source of informationSources)
    assert.equal(resolveProperty({type:"numeric"},[sample(5n,10n,{source})]).current.source,source);
});

test("conflicting reports of one instant cannot imply that a person changed their name",()=>{
  const rows=[sample("Jane",0n),sample("Jo",1n),sample("Jan",1n,{source:"reported"})];
  const r=resolveProperty({type:"text"},rows);
  assert.equal(r.delta.symbol,"≠");assert.equal(r.current.source,"reported");
  assert.equal(r.previous.value,"Jane");
  const next=resolveProperty({type:"text"},[...rows,sample("Jane",3n)]);
  assert.equal(next.previous,null);assert.equal(next.delta.symbol,"?");
  assert.equal(pair("text","Jane","Jan").symbol,"↔");
});

test("fixed point comparisons respect units, precision, thresholds and confidence",()=>{
  const p={type:"measurement",unit:"grams",tolerance:1n,substantial:10n};
  const row=(v,t,opt)=>sample(v,t,{unit:"grams",...opt});
  const d=resolveProperty(p,[row(50n,1n),row(40n,2n,{confidence:500000n})]).delta;
  assert.equal(d.amount,-10n);assert.equal(d.symbol,"↓↓");assert.equal(d.confidence,500000n);
  assert.equal(resolveProperty(p,[row(50n,1n),row(51n,2n)]).delta.symbol,"≈");
  assert.equal(resolveProperty(p,[row(1n,1n),row(5n,2n,{precision:"unknown"})]).delta.amount,null);
  assert.throws(()=>resolveProperty(p,[row(1n,0n,{unit:"kg"})]),/unit/);
  assert.equal(pair("temporal",100n,99n).amount,-1n);
});

test("qualitative transitions avoid invented quantities and collection order artifacts",()=>{
  assert.equal(pair("ordinal","poor","good",{order:["poor","fair","good"]}).symbol,"↑");
  assert.equal(pair("boolean",false,true).symbol,"↔");
  assert.equal(pair("entity","owner.1","owner.2").symbol,"↔");
  assert.equal(pair("categorical","blue","blue").symbol,"=");
  assert.equal(pair("spatial","home","market").symbol,"Δ");
  assert.equal(pair("composite","report.a","report.b").symbol,"Δ");
  assert.equal(pair("collection",["a"],["a","b"]).symbol,"+");
  assert.equal(pair("collection",["b","a"],["a"]).symbol,"−");
  assert.equal(pair("collection",["a","b"],["b","a"]).symbol,"=");
  assert.equal(pair("collection",["a"],["b"]).symbol,"↔");
});

test("malformed sources, mixed observation kinds and unbounded projections fail closed",()=>{
  for (const extra of [{confidence:1000001n},{source:"world"},{observedAt:-1n},
    {precision:"certain"},{change:{code:"up"}}])
    assert.throws(()=>resolveProperty({type:"numeric"},[sample(1n,0n,extra)]));
  assert.throws(()=>resolveProperty({type:"ordinal",order:["a","a"]},[]));
  assert.throws(()=>resolveProperty({type:"numeric"},Array(65).fill(sample(1n,0n))));
  assert.throws(()=>pair("collection",["a","a"],[]));
});
