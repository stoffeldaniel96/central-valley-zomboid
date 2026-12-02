import { MacroWorld } from "./macro-world.mjs";
import { HistoricalArchive, historicalHooks } from "./history.mjs";
import { HistoricalRun, ScenarioRegistry } from "./scenario.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

function runHistoryTests(){
  let passed=0;
  const a=x=>{if(!x)throw Error("Assertion failed")},eq=(x,y)=>{if(x!==y)throw Error("Expected "+y+", got "+x)},same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
  const hooks=[
    {id:"stock",kind:"stock-record",facet:"resource"},
    {id:"participants",kind:"participant-trace",facet:"participant"},
    {id:"grid",kind:"condition-record",facet:"effect",match:{kind:"condition",rule:"grid",effect:"condition"}},
    {id:"move",kind:"arrival-record",facet:"occurrence",match:{kind:"transfer",relation:"destination"}}
  ];
  const world=()=>{const w=new MacroWorld({id:"history",count:10n});w.partition("world",[{id:"a",count:5n},{id:"b",count:5n}]);return w};
  const move=w=>w.transfer({from:"a",to:"b",state:"living",count:2n,reason:"actual transfer"});
  test(()=>{const w=world(),h=new HistoricalArchive({world:w,hooks});eq(h.sync().events,0);eq(h.discover({region:"a"}).residue.length,0);eq(h.discover({region:"b"}).residue.length,0);eq(w.eventCount,0)});
  test(()=>{const w=world(),h=new HistoricalArchive({world:w,hooks});const e=move(w),o=h.occurrence(e.id);eq(o.kind,"transfer");eq(o.roles[0].region,"a");eq(o.effects[0].to,"b");eq(o.roles[0].ranges[0].end,2n);eq(w.locate(0n).region,"b");const r=h.discover({region:"a",kind:"participant-trace"}).residue[0];eq(r.eventId,e.id);eq(r.fact.ranges[0].start,0n);eq(h.discover({region:"b",kind:"participant-trace"}).residue.length,0);eq(h.discover({region:"b",kind:"arrival-record"}).residue.length,1);same(h.trace({region:"a",id:r.id}).occurrence,o.world?Object.fromEntries(Object.entries(o).filter(([k])=>k!=="world"&&k!=="branch")):o)});
  test(()=>{const w=world(),h=new HistoricalArchive({world:w,hooks});move(w);const before=w.checkpoint(),focus=h.elaborate({eventId:1,role:"moved",ordinal:1n});eq(focus.range.start,1n);eq(focus.range.end,2n);eq(focus.region,"a");eq(focus.classification,"participant-focus");throws(()=>h.elaborate({eventId:1,role:"moved",ordinal:2n}));throws(()=>h.elaborate({eventId:1,role:"moved",ordinal:1n,count:2n}));throws(()=>h.elaborate({eventId:1,role:"invented",ordinal:0n}));throws(()=>h.elaborate({eventId:1,role:"moved",ordinal:0n,count:0n}));same(w.checkpoint(),before)});
  test(()=>{const w=world(),h=new HistoricalArchive({world:w,hooks});move(w);w.advanceLifecycle(1);move(w);const r=h.discover({region:"a",limit:1});eq(r.residue.length,1);eq(r.complete,false);const q=h.discover({region:"a",after:r.next,limit:1});eq(q.complete,true);eq(q.residue[0].eventId,2);eq(h.discover({region:"a",through:0n}).residue.length,1);eq(h.occurrences({limit:1}).complete,false);eq(h.occurrences({after:1}).occurrences[0].eventId,2);throws(()=>h.trace({region:"b",id:r.residue[0].id}));eq(h.sync().residue,4)});
  test(()=>{const w=world(),h=new HistoricalArchive({world:w,hooks:[]});move(w);eq(h.sync().events,1);eq(h.sync().residue,0);eq(h.discover({region:"a"}).residue.length,0);throws(()=>historicalHooks([hooks[0],hooks[0]]));throws(()=>historicalHooks([{id:"bad",kind:"bad",facet:"participant",match:{relation:"source"}}]));throws(()=>historicalHooks([{id:"bad",kind:"bad",facet:"random-scene"}]))});
  test(()=>{const f=createSupplyFixture({outage:true});f.scheduler.advance(12);const h=new HistoricalArchive({world:f.w,hooks});const os=h.occurrences().occurrences;eq(os.length,f.w.eventCount);a(os.some(o=>o.kind==="condition"));a(os.some(o=>o.kind==="transition"&&o.mechanism.kind==="lifecycle"));const flow=os.find(o=>o.kind==="resource-flow"&&o.mechanism.id==="farm-town");a(flow.effects.some(e=>e.region==="farm"&&e.debit===8n));a(flow.effects.some(e=>e.region==="town"&&e.credit===8n));const activity=os.find(o=>o.kind==="activity");eq(activity.mechanism.id,"eat");a(activity.effects.some(e=>e.kind==="reserve"));a(activity.causes.length>0);const grid=h.discover({region:"world",kind:"condition-record"}).residue;eq(grid.length,1);eq(grid[0].at,5n);eq(grid[0].fact.after,false);a(os.every(o=>o.causes.every(c=>c<o.eventId)))});
  test(()=>{const w=world(),h=new HistoricalArchive({world:w,hooks});move(w);const r=h.discover({region:"a"});r.residue[0].fact.ranges[0].end=999n;eq(h.discover({region:"a"}).residue[0].fact.ranges[0].end,2n);const o=h.occurrence(1);o.roles[0].ranges[0].start=9n;eq(h.occurrence(1).roles[0].ranges[0].start,0n)});
  test(()=>{const w=new MacroWorld({id:"large",count:10n**24n}),h=new HistoricalArchive({world:w,hooks});w.transition({region:"world",from:"living",to:"dead",count:10n**24n,reason:"cohort fixture"});const o=h.occurrence(1);eq(o.roles[0].ranges.length,1);eq(h.elaborate({eventId:1,role:"affected:0",ordinal:10n**24n-1n}).range.end,10n**24n)});
  test(()=>{const registry=new ScenarioRegistry();registry.register({id:"history-supply",version:"1",historicalHooks:hooks,initialize:()=>createSupplyFixture().w,bind:({world,resume})=>createSupplyFixture({restoredWorld:resume?world:world}).scheduler});
    const start=()=>HistoricalRun.start({registry,scenario:"history-supply",branch:"base",stages:[{id:"history",at:4},{id:"playable",at:12,playable:true}]});
    const r=start();r.advance();eq(r.history.cursor,r.world.eventCount);const cp=decodeCheckpoint(encodeCheckpoint(r.checkpoint())),restored=HistoricalRun.restore({registry,checkpoint:cp});
    same(restored.history.occurrences(),r.history.occurrences());same(restored.history.discover({region:"farm"}),r.history.discover({region:"farm"}));
    const fork=r.fork({branch:"fork",stages:[{id:"playable",at:12,playable:true}]});eq(fork.history.occurrences().branch,"fork");same(fork.history.occurrences().occurrences,r.history.occurrences().occurrences);
    r.advance();while(!restored.status().complete)restored.advance({budget:1});same(restored.history.occurrences(),r.history.occurrences());same(restored.history.discover({region:"farm"}),r.history.discover({region:"farm"}));
  });
  test(()=>{const w=world();let settled=false;const h=new HistoricalArchive({world:w,hooks,isSettled:()=>settled});move(w);throws(()=>h.occurrences());throws(()=>h.discover({region:"a"}));eq(h.cursor,0);settled=true;eq(h.sync().events,1)});
  return passed;
}
console.log(runHistoryTests()+" historical occurrence tests passed");
