import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";

function runScenarioTests(){
  let passed=0;const eq=(a,b)=>{if(a!==b)throw Error(`Expected ${b}, got ${a}`)},a=v=>{if(!v)throw Error("Assertion failed")},throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
  const same=(a,b)=>eq(encodeCheckpoint(a),encodeCheckpoint(b));
  const registry=makeScenarioRegistry(),start=()=>HistoricalRun.start({registry,scenario:"supply",branch:"baseline",stages:[{id:"ordinary-history",at:4},{id:"playable",at:12,playable:true}]});
  const finish=(r,budget=1000)=>{let i=0;while(!r.status().complete){r.advance({budget});a(++i<1000)}};
  test(()=>{const r=start();eq(r.status().playable,false);r.advance({budget:0});eq(r.world.time,0n);r.advance();eq(r.status().completed,1);eq(r.world.time,4n);eq(r.status().playable,false);finish(r);eq(r.status().playable,true);eq(r.world.summary().counts.living,4n)});
  test(()=>{const x=start(),y=start();finish(x);finish(y,1);same(x.world.checkpoint(),y.world.checkpoint());same(x.status(),y.status())});
  test(()=>{const x=start();x.advance({budget:3});const cp=decodeCheckpoint(encodeCheckpoint(x.checkpoint()));const y=HistoricalRun.restore({registry,checkpoint:cp});finish(x);finish(y,1);same(x.checkpoint(),y.checkpoint())});
  test(()=>{const parent=start();parent.advance();const before=parent.checkpoint(),child=parent.fork({branch:"outage",stages:[{id:"playable",at:12,playable:true}],signals:[{rule:"grid-signal",key:"outage",at:5,priority:-2000,payload:false}]});same(parent.checkpoint(),before);same(child.world.events(),parent.world.events());eq(child.status().parent.eventCount,parent.world.eventCount);finish(parent);finish(child);eq(parent.world.summary().counts.living,4n);eq(child.world.summary().counts.dead,4n);eq(child.world.events().filter(e=>e.via==="exhaustion")[0].at,9n);eq(child.status().branch,"outage");eq(child.status().playable,true)});
  test(()=>{const x=start();x.advance();const cp=x.checkpoint();cp.providerVersion="2";throws(()=>HistoricalRun.restore({registry,checkpoint:cp}));throws(()=>x.fork({branch:"baseline",stages:[{id:"a",at:6}]}));throws(()=>x.fork({branch:"bad",stages:[{id:"a",at:3}]}));throws(()=>x.fork({branch:"bad",stages:[{id:"a",at:6}],signals:[{rule:"unknown",key:"x",at:5}]}));eq(x.world.time,4n)});
  test(()=>{const x=start();x.advance({budget:1});eq(x.world.time,2n);throws(()=>x.fork({branch:"unsettled",stages:[{id:"p",at:5}]}));const y=HistoricalRun.restore({registry,checkpoint:x.checkpoint()});finish(y);eq(y.status().playable,true)});
  return passed;
}

console.log(runScenarioTests()+" scenario tests passed");
