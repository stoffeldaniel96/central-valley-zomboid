// Read-only diagnostics of the reference market journal. This layer must
// never introduce targets, authority, decisions or stock changes.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const sum=(xs,fn)=>xs.reduce((n,x)=>n+fn(x),0n);
const goods=["beans","water"],rawUnits=["bean-input","water-input"];
const demandId="reference.market-demand.v1",tradeId="economy.settlement.v1",workStart="economy.production-start.v1",workFinish="economy.production-finish.v1",restId="activity.effort-rest.v1";
const mechanism=e=>e.activityId??e.interactionId??e.flowId;
const opening=(config,unit)=>sum(config.accounts.filter(a=>a.unit===unit&&a.owner.kind!=="boundary"),a=>a.opening);
function actorRows(config){
 return [...new Set(config.accounts.filter(a=>a.owner.kind==="individual").map(a=>BigInt(a.owner.id)))].sort(cmp).map(actor=>({actor,requirements:0,fulfilled:0,unmet:0,byGood:Object.fromEntries(goods.map(unit=>[unit,{fulfilled:0,unmet:0,currentMissRun:0,longestMissRun:0}])),workStarts:0,workCompletions:0,restStarts:0,restCompletions:0,effortSpent:0n,effortRecovered:0n,noteSent:0n,noteReceived:0n}));
}
// A missing completion is unresolved THROUGH its due tick. Historical
// summaries are cumulative; no attempt is inferred from mere inactivity.
function cycles(starts,ends,at){
 const byStart=new Map(starts.map(e=>[e.id,e])),done=new Set();
 for(const e of ends){
  const start=e.evidence.request.start;
  if(!byStart.has(start)||done.has(start))throw Error("Unmatched or duplicate activity completion");
  done.add(start);
 }
 let pending=0,missed=0,committedTicks=0n;
 for(const e of starts){
  const due=e.evidence.due??e.evidence.change.due;
  if(!done.has(e.id)){if(at>due)missed++;else pending++}
  // Scheduled elapsed commitment, not measured attendance or hours worked.
  committedTicks+=(at<due?at:due)-e.at;
 }
 return {started:starts.length,completed:ends.length,pending,missed,committedTicks};
}
function measureReferenceMarket({events,summary,config,openingSources={}}){
 const at=summary.at,actors=actorRows(config),byActor=new Map(actors.map(a=>[a.actor,a]));
 const get=id=>{const a=byActor.get(id);if(!a)throw Error("Unknown reference participant");return a};
 const work=[],finished=[],rest=[],rested=[],settlements={},tradedByUnit={},notes=[];
 const advanced=new Set(),returned=new Set(),defaulted=new Set();
 let turns=0,negotiationActions={},served=0,unmet=0;
 for(const e of events){
  if(e.at>at)throw Error("Future event in reference measurement");
  const id=mechanism(e),p=e.evidence;
  if(id===demandId){
   const a=get(p.actor);
   for(const unit of goods){
    if(typeof p.served[unit]!=="boolean")throw Error("Invalid demand observation");
    const row=a.byGood[unit];a.requirements++;
    if(p.served[unit]){served++;a.fulfilled++;row.fulfilled++;row.currentMissRun=0}
    else{unmet++;a.unmet++;row.unmet++;row.currentMissRun++;row.longestMissRun=Math.max(row.longestMissRun,row.currentMissRun)}
   }
  }else if(id===tradeId||id==="economy.arranged-transfer.v1"){
   if(id===tradeId)settlements[p.outcome]=(settlements[p.outcome]??0)+1;
   else if(p.stage==="advance"){if(advanced.has(p.arrangement))throw Error("Duplicate measured advance");advanced.add(p.arrangement)}
   else if(p.stage==="return"){if(!advanced.has(p.arrangement)||returned.has(p.arrangement))throw Error("Unmatched measured return");returned.add(p.arrangement)}
   else throw Error("Invalid measured arranged transfer");
   if(id!==tradeId||p.outcome==="settled"){
    let notesMoved=0n;
    for(const x of p.postings){
     if(x.delta<0n)tradedByUnit[x.unit]=(tradedByUnit[x.unit]??0n)-x.delta;
     if(x.unit==="note"){
      const a=get(x.signer);
      if(x.delta<0n){a.noteSent-=x.delta;notesMoved-=x.delta}
      else a.noteReceived+=x.delta;
     }
    }
    if(notesMoved)notes.push({event:e.id,at:e.at,quantity:notesMoved});
   }
  }else if(id==="agency.arrangement-resolution.v1"||id==="agency.arrangement-message.v1"){
   const t=p.arrangementTransition;if(advanced.has(t.id)&&!returned.has(t.id)&&["miss","cancel"].includes(t.action))defaulted.add(t.id);
  }else if(id==="economy.negotiation-turn.v1"){
   turns++;const action=p.negotiation.action;negotiationActions[action]=(negotiationActions[action]??0)+1;
  }else if(id===workStart){
   work.push(e);const a=get(p.request.actor);a.workStarts++;if(p.effort)a.effortSpent+=p.effort.before-p.effort.after;
  }else if(id===workFinish){finished.push(e);get(p.request.actor).workCompletions++}
  else if(id===restId){
   const a=get(p.request.actor);
   if(p.request.phase==="start"){rest.push(e);a.restStarts++}
   else if(p.request.phase==="finish"){rested.push(e);a.restCompletions++;a.effortRecovered+=p.change.after-p.change.before}
  }
 }
 const phase=(xs,extraction)=>xs.filter(e=>e.evidence.request.recipe.startsWith("extract-")===extraction);
 const extraction=cycles(phase(work,true),phase(finished,true),at),production=cycles(phase(work,false),phase(finished,false),at),recovery=cycles(rest,rested,at);
 const balances=summary.conservation.map(x=>({unit:x.unit,residual:x.held+x.boundary}));
 const notesHeld=summary.conservation.find(x=>x.unit==="note")?.held??0n,openingNotes=opening(config,"note");
 const monetary={opening:openingNotes,held:notesHeld,transferred:sum(notes,x=>x.quantity),transactions:notes.length};
 const materials=[];
 for(const unit of rawUnits){
  if(!summary.upstream)continue;
  const held=sum(summary.upstream.holdings,x=>x.assets[unit]),used=summary.upstream.consumed[unit],s=summary.sources?.[unit],start=opening(config,unit);
  if(s){
   if(typeof openingSources[unit]!=="bigint")throw Error("Missing opening environmental stock");
   materials.push({unit,kind:"environment",residual:openingSources[unit]+(s.renewed??0n)-s.reserve-s.accessible-s.committed});
   materials.push({unit,kind:"extraction",residual:s.committed-s.extracted-s.pendingOrLost});
  }
  materials.push({unit,kind:"raw-title",residual:start+(s?.extracted??0n)-held-used});
 }
 for(const unit of goods){
  const held=sum(summary.holdings,x=>x.assets[unit]);
  materials.push({unit,kind:"finished-title",residual:opening(config,unit)+(summary.production?.produced[unit]??0n)-held-summary.consumed[unit]});
 }
 const effort=(config.effort??[]).map(p=>{
  const a=get(p.actor),state=summary.effort?.find(x=>x.actor===p.actor);
  if(!state)throw Error("Missing effort measurement");
  return {actor:p.actor,initial:p.initial,available:state.available,capacity:state.capacity,spent:a.effortSpent,recovered:a.effortRecovered,residual:p.initial-a.effortSpent+a.effortRecovered-state.available,inBounds:state.available>=0n&&state.available<=state.capacity};
 });
 const fulfilledLots=goods.reduce((n,u)=>n+summary.consumed[u],0n);
 const arrangedSupply=config.settlement?.arrangedExchange?{advanced:advanced.size,returned:returned.size,unreturned:advanced.size-returned.size,defaulted:defaulted.size}:null;
 const arrangedResidual=arrangedSupply?Object.keys(arrangedSupply).reduce((n,k)=>n+Math.abs(arrangedSupply[k]-summary.arrangedSupply[k]),0):0;
 const checks={...(arrangedSupply?{arrangedResidual}:{}),balances,materials,effort,noteResidual:openingNotes-notesHeld,noteFlowResidual:sum(actors,a=>a.noteSent-a.noteReceived),demandResidual:BigInt(served)-fulfilledLots,unmetResidual:unmet-summary.unmet,settledResidual:(settlements.settled??0)-summary.settled};
 const reconciled=arrangedResidual===0&&balances.every(x=>x.residual===0n)&&materials.every(x=>x.residual===0n)&&effort.every(x=>x.residual===0n&&x.inBounds)&&checks.noteResidual===0n&&checks.noteFlowResidual===0n&&checks.demandResidual===0n&&checks.unmetResidual===0&&checks.settledResidual===0;
 return {at,eventCount:events.length,...(arrangedSupply?{arrangedSupply}:{}),requirements:{observed:served+unmet,fulfilled:served,unmet,fulfillmentRate:served+unmet?served/(served+unmet):null},actors,settlements,negotiation:{turns,actions:negotiationActions},tradedByUnit,monetary,production,extraction,recovery,checks,reconciled};
}
function intervalMeasurement(before,after){
 if(after.at<before.at||after.eventCount<before.eventCount)throw Error("Invalid measurement interval");
 const observed=after.requirements.observed-before.requirements.observed,fulfilled=after.requirements.fulfilled-before.requirements.fulfilled;
 return {from:before.at,to:after.at,events:after.eventCount-before.eventCount,requirements:{observed,fulfilled,unmet:observed-fulfilled,fulfillmentRate:observed?fulfilled/observed:null},settled:(after.settlements.settled??0)-(before.settlements.settled??0),noteTransferred:after.monetary.transferred-before.monetary.transferred,workCompleted:after.production.completed-before.production.completed,extractionCompleted:after.extraction.completed-before.extraction.completed,restCompleted:after.recovery.completed-before.recovery.completed};
}
export {measureReferenceMarket,intervalMeasurement};
