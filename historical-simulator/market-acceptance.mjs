// B6 reference acceptance evidence. No prosperity, price or trade target.
// This audits compact reports, not the original world journal. Native replay
// with the actual engine is a separate gate.
const goods=["beans","water"],raw=["bean-input","water-input"],units=[...raw,...goods,"note"];
const supplyKeys=["advanced","returned","unreturned","defaulted"];
const near=(a,b)=>typeof a==="number"&&typeof b==="number"&&Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-10;
function requireThat(v,msg){if(!v)throw Error("Market acceptance: "+msg)}
const integer=(v,label)=>{requireThat(typeof v==="number"&&Number.isSafeInteger(v)&&v>=0,label+" must be a nonnegative count");return v};
const exact=(v,label)=>{requireThat(typeof v==="bigint"||typeof v==="string"&&/^(0|-?[1-9][0-9]*)$/.test(v),label+" must be an exact quantity");return BigInt(v)};
const nat=(v,label)=>{const n=exact(v,label);requireThat(n>=0n,label+" must be nonnegative");return n};
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0n);
const canonical=v=>typeof v==="bigint"?v.toString():Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function keyed(rows,key,expected,label){
 requireThat(Array.isArray(rows),label+" rows missing");
 const m=new Map();for(const row of rows){const id=key(row);requireThat(!m.has(id),label+" duplicate "+id);m.set(id,row)}
 if(expected)requireThat(m.size===expected.length&&expected.every(id=>m.has(id)),label+" coverage mismatch");
 return m;
}
function requirement(r,label){
 const o=integer(r.observed,label+" observed"),f=integer(r.fulfilled,label+" fulfilled"),u=integer(r.unmet,label+" unmet");
 requireThat(o===f+u&&(o?near(r.fulfillmentRate,f/o):r.fulfillmentRate===null),label+" inconsistent requirements");
}
function activity(x,label){
 for(const k of ["started","completed","pending","missed"])integer(x[k],label+" "+k);
 requireThat(x.started===x.completed+x.pending+x.missed,label+" activity count mismatch");nat(x.committedTicks,label+" commitment");
}
function deltas(a,b){
 const x=a.measurement,y=b.measurement,delta=k=>y.requirements[k]-x.requirements[k];
 return {at:b.at,fulfilled:delta("fulfilled"),unmet:delta("unmet"),settled:(y.settlements.settled??0)-(x.settlements.settled??0),notesTransferred:exact(y.monetary.transferred,"notes")-exact(x.monetary.transferred,"notes"),productionCompleted:y.production.completed-x.production.completed,extractionCompleted:y.extraction.completed-x.extraction.completed,restCompleted:y.recovery.completed-x.recovery.completed,...(x.arrangedSupply||y.arrangedSupply?{arrangedSupply:Object.fromEntries(supplyKeys.map(k=>[k,(y.arrangedSupply?.[k]??0)-(x.arrangedSupply?.[k]??0)]))}:{})};
}
function auditMarketRun(run,{requireRecoveryTrace=true}={}){
 const id=run.spec.id,check=(v,msg)=>requireThat(v,id+": "+msg);
 check(run.version===1&&run.spec.version===1,"version");
 check(run.spec.market.sourcing===true&&run.spec.market.productive===true,"reference audit requires sourcing and production");
 const checkpoints=["0",...run.spec.checkpoints.map(String)];
 check(Array.isArray(run.samples)&&same(run.samples.map(s=>String(s.at)),checkpoints),"sample boundaries");
 const opening=run.samples[0].summary;
 const actors=["0","1","2","3"];
 const stock=(s,u)=>sum((raw.includes(u)?s.upstream:s).holdings,h=>nat(h.assets[u],id+" stock "+u));
 const openingStock=Object.fromEntries(units.map(u=>[u,stock(opening,u)]));
 for(const u of raw){const r=opening.sources[u];check(nat(run.openingSources[u],"opening source")===nat(r.reserve,"opening reserve")+nat(r.accessible,"opening accessible")&&nat(r.committed,"opening committed")===0n&&nat(r.extracted,"opening extracted")===0n&&nat(r.renewed??0n,"opening renewed")===0n,"opening environmental stock mismatch "+u)}
 let previous=null;
 for(const s of run.samples){
  const m=s.measurement,q=s.summary,at=nat(s.at,"sample tick"),label=id+" @ "+at;
  check(same(m.at,s.at)&&same(q.at,s.at)&&m.reconciled===true,"unreconciled or wrong sample tick");
  integer(m.eventCount,label+" events");
  requirement(m.requirements,label);
  const byActor=keyed(m.actors,a=>String(a.actor),actors,label+" participants");
  keyed(q.holdings,a=>String(a.actor),actors,label+" finished holdings");
  keyed(q.upstream.holdings,a=>String(a.actor),actors,label+" raw holdings");
  let observed=0,fulfilled=0,unmet=0;
  for(const a of byActor.values()){
   let f=0,u=0;
   check(same(Object.keys(a.byGood).sort(),goods),"missing actor service rows");
   for(const g of goods){
    const r=a.byGood[g];f+=integer(r.fulfilled,label+" fulfilled");u+=integer(r.unmet,label+" unmet");
    check(integer(r.currentMissRun,label+" current misses")<=integer(r.longestMissRun,label+" longest misses")&&r.longestMissRun<=r.unmet,"miss run mismatch");
   }
   check(a.fulfilled===f&&a.unmet===u&&a.requirements===f+u,"actor requirement mismatch");
   observed+=a.requirements;fulfilled+=f;unmet+=u;
  }
  check(observed===m.requirements.observed&&fulfilled===m.requirements.fulfilled&&unmet===m.requirements.unmet&&q.unmet===unmet,"aggregate requirement mismatch");
  check(sum(goods,g=>nat(q.consumed[g],label+" consumption"))===BigInt(fulfilled),"fulfilled physical lots mismatch");
  const balanceRows=keyed(q.conservation,r=>r.unit,units,label+" conservation");
  const checks=keyed(m.checks.balances,r=>r.unit,units,label+" balance residual");
  for(const [u,r] of balanceRows){
   const held=nat(r.held,label+" held"),boundary=exact(r.boundary,label+" boundary");
   check(held===stock(q,u)&&held+boundary===0n&&exact(checks.get(u).residual,label+" residual")===0n,"balance mismatch "+u);
  }
  const expectedMaterials=[...raw.flatMap(u=>["environment","extraction","raw-title"].map(k=>u+"@"+k)),...goods.map(u=>u+"@finished-title")];
  const material=keyed(m.checks.materials,r=>r.unit+"@"+r.kind,expectedMaterials,label+" material residual");
  for(const row of material.values())check(exact(row.residual,label+" material residual")===0n,"nonzero material residual");
  for(const u of raw){
   const r=q.sources[u],get=k=>nat(r[k]??0n,label+" source "+k);
   check(nat(run.openingSources[u],label+" opening source")+get("renewed")===get("reserve")+get("accessible")+get("committed"),"environment mismatch "+u);
   check(get("committed")===get("extracted")+get("pendingOrLost"),"extraction mismatch "+u);
   check(openingStock[u]+get("extracted")===stock(q,u)+nat(q.upstream.consumed[u],label+" raw consumption"),"raw title mismatch "+u);
  }
  for(const u of goods)check(openingStock[u]+nat(q.production.produced[u],label+" produced")===stock(q,u)+nat(q.consumed[u],label+" consumed"),"finished title mismatch "+u);
  const sent=sum(m.actors,a=>nat(a.noteSent,label+" sent")),received=sum(m.actors,a=>nat(a.noteReceived,label+" received"));
  check(nat(m.monetary.opening,label+" opening notes")===openingStock.note&&nat(m.monetary.held,label+" held notes")===openingStock.note&&stock(q,"note")===openingStock.note,"note stock mismatch");
  check(sent===received&&sent===nat(m.monetary.transferred,label+" transfers"),"note flow mismatch");
  for(const k of ["noteResidual","noteFlowResidual","demandResidual"])check(exact(m.checks[k],label+" "+k)===0n,"nonzero "+k);
  for(const k of ["unmetResidual","settledResidual"])check(m.checks[k]===0,"nonzero "+k);
  check(integer(m.settlements.settled??0,label+" settled")===q.settled,"settlement mismatch");
  for(const k of ["production","extraction","recovery"])activity(m[k],label+" "+k);
  check(m.production.started===q.production.started&&m.production.completed===q.production.completed,"production summary mismatch");
  check(m.actors.reduce((n,a)=>n+integer(a.workStarts,label+" starts"),0)===m.production.started+m.extraction.started&&m.actors.reduce((n,a)=>n+integer(a.workCompletions,label+" completions"),0)===m.production.completed+m.extraction.completed,"actor work mismatch");
  check(Array.isArray(m.checks.effort),"missing effort checks");
  for(const e of m.checks.effort)check(e.inBounds===true&&exact(e.residual,label+" effort residual")===0n&&nat(e.available,label+" effort")<=nat(e.capacity,label+" effort capacity")&&nat(e.initial,label+" initial effort")+nat(e.recovered,label+" recovered")===nat(e.available,label+" effort")+nat(e.spent,label+" effort spent"),"effort mismatch");
  if(run.spec.market.stagedSupply){
   const z=m.arrangedSupply;check(z&&same(z,q.arrangedSupply)&&m.checks.arrangedResidual===0,"arranged summary mismatch");
   for(const k of supplyKeys)integer(z[k],label+" "+k);
   check(z.advanced===z.returned+z.unreturned&&z.defaulted<=z.unreturned,"arranged supply count mismatch");
  }else check(m.arrangedSupply===undefined&&q.arrangedSupply===undefined,"unexpected arranged supply");
  if(previous){
   const d=deltas(previous,s),interval=s.interval,prior=previous.measurement;
   const req={observed:m.requirements.observed-prior.requirements.observed,fulfilled:d.fulfilled,unmet:d.unmet};
   check(interval&&same(interval.from,previous.at)&&same(interval.to,s.at)&&interval.events===m.eventCount-prior.eventCount&&interval.events>=0,"interval chronology mismatch");
   requirement(interval.requirements,label+" interval");
   check(Object.keys(req).every(k=>interval.requirements[k]===req[k])&&interval.settled===d.settled&&same(interval.noteTransferred,d.notesTransferred)&&interval.workCompleted===d.productionCompleted&&interval.extractionCompleted===d.extractionCompleted&&interval.restCompleted===d.restCompleted,"interval delta mismatch");
   check([d.settled,d.productionCompleted,d.extractionCompleted,d.restCompleted].every(n=>n>=0)&&d.notesTransferred>=0n,"cumulative quantity decreased");
  }else check(s.interval===null&&m.eventCount===0,"opening sample mismatch");
  previous=s;
 }
 const changes=run.spec.outages.flatMap(o=>[{at:o.from,condition:o.condition,value:false},{at:o.until,condition:o.condition,value:true}]).sort((a,b)=>exact(a.at,"outage")<exact(b.at,"outage")?-1:exact(a.at,"outage")>exact(b.at,"outage")?1:a.condition.localeCompare(b.condition));
 check(same(run.interventions.map(({event,...r})=>r),changes),"intervention coverage mismatch");
 for(const i of run.interventions)check(integer(i.event,id+" intervention event")>0&&i.event<=previous.measurement.eventCount,"intervention causal boundary");
 let terminalChoices=0,adaptiveChoices=0;
 if(requireRecoveryTrace)check(run.diagnostics?.mode==="recovery"&&Array.isArray(run.diagnostics.traces),"missing recovery diagnostics");
 if(run.spec.market.terminalServiceExtraction&&run.diagnostics?.mode==="recovery"){
  const traces=run.diagnostics.traces,key=t=>[t.actor,t.at,t.recipe].join("@");
  const forecasts=keyed(traces.filter(t=>t.kind==="extraction"&&t.stage==="terminal-service"),key,null,id+" terminal forecast");
  const reports=keyed(traces.filter(t=>t.kind==="extraction"&&t.stage==="alternatives"&&t.diagnostic.terminalService),key,[...forecasts.keys()],id+" terminal alternatives");
  const choices=keyed(traces.filter(t=>t.kind==="production"&&t.stage==="choice"&&t.recipe.startsWith("extract-")&&typeof t.choice==="object"),key,[...forecasts.keys()],id+" terminal decisions");
  check(forecasts.size>0,"missing terminal forecasts");
  for(const [k,t] of forecasts){
   const f=t.forecast,d=reports.get(k).diagnostic,c=choices.get(k).choice;
   check(d.complete===true&&typeof c.eligible==="boolean"&&typeof c.assent==="boolean"&&c.assent===c.eligible&&Number.isFinite(c.gain),"unresolved or inconsistent terminal production choice");
   check(c.retain&&c.work&&near(c.gain,c.retain.score-c.work.score),"terminal decision gain mismatch");
   check(actors.includes(String(t.actor))&&nat(t.at,"trace tick")<=nat(previous.at,"final tick")&&nat(t.at,"trace tick")>0n,"terminal trace outside reference actor/time scope");
   check(f.version===1&&f.weight===1&&same(f.contactDelay,"8")&&same(f.serviceDelay,"9")&&same(f.requirements.map(r=>[r.metric,r.holding,String(r.quantity)]),goods.map(g=>[g,g,"1"])),"invalid reference terminal contract");
   const opts=keyed(f.options,o=>o.id,null,id+" terminal options");
   for(const o of opts.values()){
    check(integer(o.probabilityBps,"terminal probability")<=10000&&Array.isArray(o.evidence)&&o.evidence.length>0&&o.evidence.length<=64&&new Set(o.evidence).size===o.evidence.length&&o.evidence.every(n=>Number.isSafeInteger(n)&&n>0&&n<=previous.measurement.eventCount),"invalid terminal option evidence");
    const rawUnit=t.recipe.slice("extract-".length),product=rawUnit==="bean-input"?"beans":"water";
    check(raw.includes(rawUnit)&&["tail-trade-note","tail-trade-raw"].includes(o.id)&&same(o.costs,[{unit:o.id==="tail-trade-note"?"note":rawUnit,quantity:"1"}])&&same(o.receive,[{unit:product,quantity:"1"}]),"invalid terminal exchange terms");
   }
   if(run.spec.outages.some(o=>o.condition==="speech"&&exact(t.at,"trace")>exact(o.from,"outage")&&exact(t.at,"trace")<=exact(o.until,"outage")))check(opts.size===0,"terminal forecast during speech outage");
   for(const name of ["retain","work"]){
    const p=d.terminalService[name];
    if(!p){check(c[name]===null,"missing selected terminal portfolio");continue}
    check(c[name]?.id===p.id&&near(c[name].score,p.score),"terminal portfolio does not match selected choice");
    const routes=keyed(p.routes,r=>r.id,null,id+" terminal routes");
    let mass=0;
    for(const r of routes.values()){
     check(Number.isFinite(r.selectionProbability)&&r.selectionProbability>=0&&r.selectionProbability<=1+1e-10&&Number.isFinite(r.receiptProbability)&&r.receiptProbability>=0,"invalid terminal route mass");
     const expected=r.id==="retain"?0:opts.get(r.id)?.probabilityBps;
     check(expected!==undefined&&near(r.receiptProbability,r.selectionProbability*expected/10000),"terminal receipt probability mismatch");
     mass+=r.selectionProbability;
    }
    check(near(mass,1),"terminal branch mass mismatch");
    const service=keyed(p.expectedService,s=>s.metric,goods,id+" terminal services");
    for(const s of service.values())check(Number.isFinite(s.quantity)&&s.quantity>=0&&s.quantity<=1+1e-10,"terminal service quantity out of bounds");
    if(routes.size>1)adaptiveChoices++;
   }
   terminalChoices++;
  }
 }
 return {id,samples:run.samples.length,terminalChoices,adaptiveChoices,final:{fulfilled:previous.measurement.requirements.fulfilled,observed:previous.measurement.requirements.observed,extracted:previous.measurement.extraction.completed,manufactured:previous.measurement.production.completed,arrangedSupply:previous.measurement.arrangedSupply??null}};
}
function auditProspectiveReport(report,matrix,{scenario=null,requireRecoveryTrace=true}={}){
 requireThat(report.version===1&&report.suite==="prospective-terminal","wrong report suite");
 requireThat(same(report.comparisonMatrix,matrix.comparisons),"matrix definition mismatch");
 const specs=matrix.specs.filter(s=>scenario===null||s.id===scenario);
 requireThat(specs.length>0,"unknown scenario");
 const runs=keyed(report.runs,r=>r.spec.id,specs.map(s=>s.id),"report runs");
 const results=specs.map(spec=>{
  const r=runs.get(spec.id);
  requireThat(same(r.spec,{version:1,...spec,outages:spec.outages??[]}),"scenario configuration mismatch "+spec.id);
  requireThat(same(report.checkpoints,spec.checkpoints)&&same(report.horizon,spec.checkpoints.at(-1)),"report horizon mismatch");
  return auditMarketRun(r,{requireRecoveryTrace});
 });
 const expected=matrix.comparisons.filter(p=>runs.has(p.control)&&runs.has(p.variant)).map(p=>({...p,rows:runs.get(p.control).samples.map((s,i)=>deltas(s,runs.get(p.variant).samples[i]))}));
 requireThat(same(report.comparisons,expected),"comparison delta mismatch");
 return {runs:results.length,samples:results.reduce((n,r)=>n+r.samples,0),comparisons:expected.length,terminalChoices:results.reduce((n,r)=>n+r.terminalChoices,0),adaptiveChoices:results.reduce((n,r)=>n+r.adaptiveChoices,0),results};
}
export {auditMarketRun,auditProspectiveReport};
