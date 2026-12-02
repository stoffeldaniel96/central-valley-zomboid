const text=(v,k)=>{if(typeof v!=="string"||!v.trim())throw Error("Invalid "+k);return v};
const sum=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);

// Opt-in semantics: the domain provider explicitly declares that independent
// batches can be consistently paired in ordinal order, without any missing
// compatibility constraint. The engine never assumes this for all interactions.
function normalizeElaborations(definitions=[]){
  if(!Array.isArray(definitions))throw Error("Invalid historical elaboration rules");
  const ids=new Set(),interactions=new Set();
  return definitions.map(d=>{
    if(!d||typeof d!=="object")throw Error("Invalid historical elaboration rule");
    const id=text(d.id,"elaboration id"),interaction=text(d.interaction,"interaction id");
    if(ids.has(id)||interactions.has(interaction)||d.mode!=="ordered-batches-v1")throw Error("Invalid or duplicate historical elaboration rule");
    ids.add(id);interactions.add(interaction);
    return {id,interaction,mode:d.mode};
  });
}

// Keep creation streams separate by template/state so every independent
// batch has the same declared composition, not merely the same total.
function streamsFor(o){
  const streams=[];
  for(const role of o.roles){
    const groups=new Map();
    for(const r of role.ranges){
      const key=JSON.stringify([r.template??null,r.state??null]);
      if(!groups.has(key))groups.set(key,{role:role.key,region:role.region,template:r.template??null,state:r.state??null,ranges:[]});
      groups.get(key).ranges.push(r);
    }
    streams.push(...groups.values());
  }
  return streams;
}
function planBatches(o,rule){
  const bad=reason=>({rule:rule.id,mode:rule.mode,status:"blocked",reason});
  if(o.kind!=="interaction"||o.mechanism.id!==rule.interaction)return bad("not matching interaction");
  const n=o.batches;
  if(typeof n!=="bigint"||n<=0n)return bad("invalid batch count");
  const streams=streamsFor(o);
  if(!streams.length||streams.some(s=>sum(s.ranges)%n!==0n||sum(s.ranges)===0n))return bad("nondivisible participant or creation stream");
  // All role ranges must be disjoint across participant and creation streams.
  const ranges=streams.flatMap(s=>s.ranges).sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
  for(let i=1;i<ranges.length;i++)if(ranges[i-1].end>ranges[i].start)return bad("overlapping participant streams");
  const stocks=[];
  for(const e of o.effects){
    if(e.kind==="resource"){
      const debit=e.debit??0n,credit=e.credit??0n;
      if(typeof debit!=="bigint"||typeof credit!=="bigint"||debit<0n||credit<0n||debit%n!==0n||credit%n!==0n||e.after!==e.before-debit+credit)return bad("nondivisible or inconsistent stock effect");
      stocks.push({region:e.region,id:e.id,unit:e.unit,debitPerBatch:debit/n,creditPerBatch:credit/n});
    }else if(e.kind==="state"||e.kind==="creation"){
      const role=o.roles.find(r=>r.key===e.role);
      if(!role||sum(e.ranges)!==sum(role.ranges)||role.ranges.some(r=>!e.ranges.some(q=>q.start<=r.start&&r.end<=q.end)))return bad("effect does not cover its role");
    }else return bad("unsupported interaction effect");
  }
  return {rule:rule.id,mode:rule.mode,status:"ready",batches:n,
    streams:streams.map(({ranges,...s})=>({...s,perBatch:sum(ranges)/n})),stocks};
}

// Slice by ordinal position across compressed ranges. O(fragmentation), never
// O(population); the plan is fixed for every query, replay, branch and host.
function sliceRanges(ranges,offset,count){
  const selected=[];let remaining=count;
  for(const r of ranges){
    const size=r.end-r.start;
    if(offset>=size){offset-=size;continue}
    const start=r.start+offset,take=remaining<r.end-start?remaining:r.end-start;
    selected.push({...r,start,end:start+take});remaining-=take;offset=0n;
    if(!remaining)break;
  }
  if(remaining)throw Error("Elaboration exceeds committed stream");
  return selected;
}
function realizeBatch(o,index){
  const p=o.elaboration;
  if(!p||p.status!=="ready")throw Error("No consistent batch elaboration");
  if(typeof index!=="bigint"||index<0n||index>=p.batches)throw Error("Invalid batch index");
  const streams=streamsFor(o),roles=[];
  for(let i=0;i<streams.length;i++){
    const s=streams[i],quota=p.streams[i].perBatch,ranges=sliceRanges(s.ranges,index*quota,quota);
    let role=roles.find(r=>r.key===s.role);
    if(!role){role={key:s.role,region:s.region,ranges:[]};roles.push(role)}
    role.ranges.push(...ranges);
  }
  const effects=o.effects.filter(e=>e.kind!=="resource").map(e=>({...e,ranges:roles.find(r=>r.key===e.role).ranges}));
  const resources=p.stocks.map(s=>({region:s.region,id:s.id,unit:s.unit,debit:s.debitPerBatch,credit:s.creditPerBatch}));
  return {id:JSON.stringify([o.eventId,p.rule,String(index)]),eventId:o.eventId,index,at:o.at,region:o.anchors.find(a=>a.relation==="scope").region,
    rule:p.rule,mode:p.mode,classification:"consistent-elaboration",roles,effects,resources,aggregateCauses:o.causes};
}
export { normalizeElaborations, planBatches, realizeBatch };
