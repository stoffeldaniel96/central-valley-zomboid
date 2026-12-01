import { MacroWorld } from "./macro-world.mjs";

function runTests(){
  let passed=0;const assert=x=>{if(!x)throw new Error("Assertion failed")},eq=(a,b)=>assert(a===b),throws=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)},test=f=>{f();passed++};
  const fresh=()=>{const w=new MacroWorld({id:"test",count:"1000"});w.partition("world",[{id:"ca",count:800},{id:"other",count:200}]);w.partition("ca",[{id:"north",count:500},{id:"south",count:300}]);return w};
  test(()=>{const w=new MacroWorld({id:"vast",count:"1000000000000000000000000"});eq(w.summary().total,10n**24n);eq(w.summary().segments,1);eq(w.locate(10n**24n-1n).state,"living");throws(()=>new MacroWorld({id:"unsafe",count:1e18}))});
  test(()=>{const w=fresh();eq(w.summary().total,1000n);eq(w.summary("ca").total,800n);eq(w.locate(499).region,"north");eq(w.locate(500).region,"south");eq(w.locate(800).region,"other")});
  test(()=>{const w=fresh();const e=w.transition({region:"ca",from:"living",to:"infected",count:600,reason:"synthetic macro exposure"});eq(e.effects.length,2);eq(w.summary("north").counts.infected,500n);eq(w.summary("south").counts.infected,100n);eq(w.summary("other").counts.living,200n);eq(w.summary().total,1000n)});
  test(()=>{const w=fresh();w.transfer({from:"north",to:"other",state:"living",count:20,reason:"migration"});eq(w.locate(0).region,"other");eq(w.locate(20).region,"north");eq(w.summary("ca").total,780n);eq(w.summary("other").total,220n);eq(w.summary().total,1000n)});
  test(()=>{const w=fresh();w.transition({region:"north",from:"living",to:"infected",count:50,reason:"exposure"});w.partition("north",[{id:"city",count:30},{id:"rural",count:470}]);eq(w.locate(25).state,"infected");eq(w.locate(30).region,"rural");eq(w.summary("rural").counts.infected,20n);eq(w.summary("north").total,500n)});
  test(()=>{const w=fresh();throws(()=>w.transition({region:"ca",from:"living",to:"infected",count:801,reason:"too much"}));throws(()=>w.partition("south",[{id:"x",count:100},{id:"y",count:100}]));throws(()=>w.transfer({from:"north",to:"other",state:"living",count:501,reason:"too much"}));eq(w.summary().counts.living,1000n);eq(w.events().length,0);eq(w.summary("south").children.length,0)});
  test(()=>{const w=fresh();w.transition({region:"north",from:"living",to:"infected",count:20,reason:"exposure"});w.transition({region:"north",from:"living",to:"infected",count:20,reason:"more exposure"});eq(w.summary("north").segments,2);eq([...w.ranges("north","infected")][0].end,40n);const e=w.events();e[0].effects[0].ranges[0].start=99n;eq(w.events()[0].effects[0].ranges[0].start,0n)});
  test(()=>{const w=fresh();w.transfer({from:"north",to:"south",state:"living",count:30,reason:"trip"});w.transfer({from:"south",to:"north",state:"living",count:30,reason:"return"});eq(w.summary("north").segments,1);eq(w.summary("south").segments,1);eq(w.locate(0).region,"north");let total=0n;for(const r of w.ranges())total+=r.end-r.start;eq(total,1000n)});
  return passed;
}

console.log(runTests()+" macro-world tests passed");
