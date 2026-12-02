import { runBenchmark, runDeadlineBurst } from "./heterogeneous.mjs";

function runBenchmarkTests(){
  let passed=0;const a=x=>{if(!x)throw Error("Assertion failed")},eq=(x,y)=>{if(x!==y)throw Error("Expected "+y+", got "+x)},test=f=>{f();passed++};
  test(()=>{const r=runBenchmark({regions:20,pairs:2,ticks:12,scale:10,budget:32});eq(r.leaves,20);a(r.commits>0);a(r.kinds.activity>0);a(r.kinds.transfer>0);a(r.kinds.interaction>0);a(r.kinds["resource-flow"]>0);eq(r.kinds.condition,4);eq(r.lifecycle.dueLeaves,4);eq(r.stockDebits,r.stockCredits)});
  test(()=>{const c={regions:20,pairs:2,scale:10,ticks:12},x=runBenchmark({...c,budget:1}),y=runBenchmark({...c,budget:1000});eq(x.historyHash,y.historyHash);eq(x.commits,y.commits);eq(x.represented,y.represented);eq(x.units,y.units)});
  test(()=>{const x=runBenchmark({regions:1001,pairs:1,scale:10,ticks:1});eq(x.leaves,1001);eq(x.initialEncounterChecks,1001);eq(x.commits,0)});
  test(()=>{const r=runDeadlineBurst({regions:100,scale:1000,budget:1});eq(r.represented,"100000");eq(r.units,1);eq(r.commits,100);eq(r.dueLeaves,100)});
  return passed;
}

console.log(runBenchmarkTests()+" heterogeneous benchmark tests passed");
