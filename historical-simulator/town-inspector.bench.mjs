// Local diagnostic, no CI or wall-clock acceptance threshold.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {TownInspector} from "./town-inspector.mjs";
const args=process.argv.slice(2);
if(args.some(a=>a!=="--max"))throw Error("Usage: node historical-simulator/town-inspector.bench.mjs [--max]");
const cases=[[8,7],[32,7],[128,4],...(args.includes("--max")?[[128,28]]:[])];
const rows=[];
for(const [households,days] of cases){
 const t0=performance.now(),town=new TownInspector({households,days}),t1=performance.now();
 let state,passes=0;
 do{state=town.advance({target:days*24,budget:100000});if(++passes>1000)throw Error("Town benchmark exceeded work passes")}while(!state.advance.complete);
 const t2=performance.now(),summary=state.summary;
 assert.ok(state.settled);assert.ok(Object.values(summary.checks).every(Boolean));
 assert.equal(summary.food.demand,summary.food.consumed+summary.food.shortfall);assert.equal(summary.food.consumed,summary.consumed);
 let t=performance.now();for(let i=0;i<25;i++){const s=town.status();assert.equal(s.revision,state.revision);assert.equal(s.summary.events,summary.events)}
 const status25Ms=performance.now()-t;t=performance.now();
 for(let i=0;i<25;i++){const h=town.household({id:"home-"+String(i%households).padStart(3,"0"),generation:state.generation,revision:state.revision});assert.equal(h.food.demand,h.food.consumed+h.food.shortfall)}
 const household25Ms=performance.now()-t;t=performance.now();
 const page=town.citizenHistory({id:"0",limit:30,scan:10000,indexBudget:10000});
 const historyMs=performance.now()-t;
 assert.equal(page.profile.identity.ordinal,0n);assert.ok(page.page.indexedThisPage<=10000);assert.ok(page.page.candidatesExamined<=10000);
 const after=town.status();assert.equal(after.revision,state.revision);assert.equal(after.summary.events,summary.events);
 rows.push({households,days,citizens:Number(summary.population),events:summary.events,passes,buildMs:Math.round(t1-t0),advanceAndSummaryMs:Math.round(t2-t1),status25Ms:Math.round(status25Ms),household25Ms:Math.round(household25Ms),coldHistoryMs:Math.round(historyMs),indexed:page.page.indexedThisPage,candidates:page.page.candidatesExamined,conserved:true,rssMiB:Math.round(process.memoryUsage().rss/1048576)});
}
console.table(rows);
