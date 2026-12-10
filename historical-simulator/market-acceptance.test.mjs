import test from "node:test";
import assert from "node:assert/strict";
import {auditMarketRun,auditProspectiveReport} from "./market-acceptance.mjs";
const raw=["bean-input","water-input"],goods=["beans","water"],units=[...raw,...goods,"note"];
const req={observed:0,fulfilled:0,unmet:0,fulfillmentRate:null};
const act={started:0,completed:0,pending:0,missed:0,committedTicks:"0"};
const supply={advanced:0,returned:0,unreturned:0,defaulted:0};
function fixture(){
 const spec={version:1,id:"test-terminal",market:{sourcing:true,productive:true,stagedSupply:true,terminalServiceExtraction:true},checkpoints:["1"],outages:[]};
 const holdings=["0","1","2","3"].map(actor=>({actor,assets:{beans:"0",water:"0",note:actor==="0"?"12":"0"}}));
 const upstream={holdings:holdings.map(({actor})=>({actor,assets:{"bean-input":"0","water-input":"0"}})),consumed:{"bean-input":"0","water-input":"0"}};
 const conservation=units.map(unit=>({unit,held:unit==="note"?"12":"0",boundary:unit==="note"?"-12":"0"}));
 const material=[...raw.flatMap(unit=>["environment","extraction","raw-title"].map(kind=>({unit,kind,residual:"0"}))),...goods.map(unit=>({unit,kind:"finished-title",residual:"0"}))];
 const summary={arrangedSupply:supply,sources:Object.fromEntries(raw.map(unit=>[unit,{reserve:"12",accessible:"0",committed:"0",extracted:"0",pendingOrLost:"0",renewed:"0"}])),upstream,settled:0,unmet:0,holdings,conservation,consumed:{beans:"0",water:"0"},production:{started:0,completed:0,produced:{beans:"0",water:"0"}}};
 const measurement={eventCount:0,arrangedSupply:supply,requirements:req,actors:holdings.map(({actor})=>({actor,requirements:0,fulfilled:0,unmet:0,byGood:Object.fromEntries(goods.map(g=>[g,{fulfilled:0,unmet:0,currentMissRun:0,longestMissRun:0}])),workStarts:0,workCompletions:0,noteSent:"0",noteReceived:"0"})),settlements:{},monetary:{opening:"12",held:"12",transferred:"0"},production:act,extraction:act,recovery:act,checks:{arrangedResidual:0,balances:units.map(unit=>({unit,residual:"0"})),materials:material,effort:[],noteResidual:"0",noteFlowResidual:"0",demandResidual:"0",unmetResidual:0,settledResidual:0},reconciled:true};
 const samples=["0","1"].map((at,i)=>({at,summary:structuredClone({...summary,at}),measurement:structuredClone({...measurement,at,eventCount:i}),interval:i?{from:"0",to:"1",events:1,requirements:{...req},settled:0,noteTransferred:"0",workCompleted:0,extractionCompleted:0,restCompleted:0}:null}));
 const route={id:"tail-trade-raw",selectionProbability:1,receiptProbability:.25};
 const p={id:"plan-a",score:1,routes:[route],expectedService:goods.map(metric=>({metric,quantity:0}))};
 const t={actor:"0",at:"1",recipe:"extract-bean-input"};
 return {version:1,spec,openingSources:{"bean-input":"12","water-input":"12"},interventions:[],samples,diagnostics:{mode:"recovery",traces:[
 {...t,kind:"extraction",stage:"terminal-service",forecast:{version:1,weight:1,contactDelay:"8",serviceDelay:"9",requirements:goods.map(metric=>({metric,holding:metric,quantity:"1"})),options:[{id:route.id,costs:[{unit:"bean-input",quantity:"1"}],receive:[{unit:"beans",quantity:"1"}],probabilityBps:2500,evidence:[1]}]}},
 {...t,kind:"extraction",stage:"alternatives",diagnostic:{complete:true,terminalService:{retain:structuredClone(p),work:structuredClone(p)}}},
 {...t,kind:"production",stage:"choice",choice:{eligible:false,assent:false,gain:0,retain:{id:p.id,score:1},work:{id:p.id,score:1}}}
 ]}};
}
test("audit accepts exact reconciliation without requiring consumption or trade",()=>{
 const r=fixture(),result=auditMarketRun(r);
 assert.equal(result.samples,2);assert.equal(result.terminalChoices,1);assert.equal(result.final.fulfilled,0);
});
test("audit rejects reported reconciliation with independently inconsistent material or currency",()=>{
 for(const edit of [
  r=>r.samples[1].summary.sources["bean-input"].reserve="11",
  r=>r.samples[1].summary.holdings[0].assets.note="13",
  r=>r.samples[1].measurement.checks.materials.pop(),
  r=>r.samples[1].measurement.checks.materials[0].residual="1",
  r=>r.samples[1].measurement.actors[0].fulfilled=1,
  r=>r.samples[1].measurement.arrangedSupply.defaulted=1,
  r=>r.samples[1].interval.events=9,
  r=>r.samples[1].measurement.extraction.started=1
 ]){
  const r=fixture();edit(r);assert.throws(()=>auditMarketRun(r),/Market acceptance/);
 }
});
test("audit rejects malformed, unmatched or impossible continuation diagnostics",()=>{
 for(const edit of [
  r=>r.diagnostics.traces.pop(),
  r=>r.diagnostics.traces[1].diagnostic.terminalService.work.routes[0].receiptProbability=.5,
  r=>r.diagnostics.traces[1].diagnostic.terminalService.work.routes[0].selectionProbability=.5,
  r=>r.diagnostics.traces[0].forecast.options[0].evidence=[2],
  r=>r.diagnostics.traces[0].forecast.options[0].receive[0].quantity="2",
  r=>r.diagnostics.traces[2].choice.gain=.1,
  r=>r.diagnostics.traces[1].diagnostic.terminalService.work.expectedService[0].quantity=2,
  r=>r.diagnostics.traces[2].choice.retain.id="wrong"
 ]){
  const r=fixture();edit(r);assert.throws(()=>auditMarketRun(r),/Market acceptance/);
 }
});
test("report audit pins independent matrix coverage and recomputes exact comparison deltas",()=>{
 const a=fixture(),b=fixture();b.spec.id="test-other";
 const pair={control:a.spec.id,variant:b.spec.id,policy:"contrast"};
 const {version:av,...as}=a.spec,{version:bv,...bs}=b.spec;
 const matrix={specs:[as,bs],comparisons:[pair]};
 const rows=["0","1"].map(at=>({at,fulfilled:0,unmet:0,settled:0,notesTransferred:"0",productionCompleted:0,extractionCompleted:0,restCompleted:0,arrangedSupply:{...supply}}));
 const report={version:1,suite:"prospective-terminal",checkpoints:["1"],horizon:"1",runs:[a,b],comparisonMatrix:[pair],comparisons:[{...pair,rows}]};
 assert.equal(auditProspectiveReport(report,matrix).comparisons,1);
 assert.throws(()=>auditProspectiveReport({...report,runs:[a]},matrix),/coverage/);
 assert.throws(()=>auditProspectiveReport({...report,comparisons:[]},matrix),/comparison delta/);
 assert.throws(()=>auditProspectiveReport({...report,runs:[a,{...b,spec:{...b.spec,market:{...b.spec.market,terminalServiceExtraction:false}}}]},matrix),/configuration mismatch/);
 rows[1].notesTransferred="1";assert.throws(()=>auditProspectiveReport(report,matrix),/comparison delta/);
});
