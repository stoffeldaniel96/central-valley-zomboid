// Compressed interval selection, without per-citizen expansion.
const order=(a,b)=>a.start<b.start?-1:a.start>b.start?1:0;
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
function checked(ranges){
  if(!Array.isArray(ranges))throw Error("Invalid interval list");
  const rs=[...ranges].sort(order);let end=0n;
  for(const r of rs){if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<end||r.end<=r.start)throw Error("Invalid or overlapping selection intervals");end=r.end}
  return rs;
}
function selectExact(runs,ranges){
  const wanted=checked(ranges),selected=[],rest=[];let i=0;
  for(const run of checked(runs)){
    let start=run.start;
    while(i<wanted.length&&wanted[i].start<run.end){
      const r=wanted[i];if(r.start<start)throw Error("Selection not available");
      if(start<r.start)rest.push({...run,start,end:r.start});
      const end=r.end<run.end?r.end:run.end;
      selected.push({...run,start:r.start,end});start=end;
      if(end===r.end)i++;else wanted[i]={...r,start:end};
    }
    if(start<run.end)rest.push({...run,start});
  }
  if(i!==wanted.length)throw Error("Selection not available");
  return {selected,rest,count:size(selected)};
}
function hash(seed){
  let h=0x6c62272e07bb014262b821756295c58dn;
  for(const c of String(seed))h=BigInt.asUintN(128,(h^BigInt(c.codePointAt(0)))*0x1000000000000000000013bn);
  return h;
}
// Disjoint named strata and their complement. Largest remainder quotas,
// hashed tie breaks and circular rank windows. Not IID random sampling.
function stratifiedRanges(runs,count,{strata=[],seed=""}={}){
  if(typeof count!=="bigint"||count<0n||!Array.isArray(strata))throw Error("Invalid selection count or strata");
  const eligible=checked(runs),total=size(eligible);
  if(count>total)throw Error("Insufficient eligible population");
  const ids=new Set(),marked=[];
  for(const group of strata){
    if(typeof group.id!=="string"||!group.id||ids.has(group.id))throw Error("Invalid stratum");
    ids.add(group.id);for(const r of checked(group.ranges))marked.push({start:r.start,end:r.end,id:group.id});
  }
  const memberships=checked(marked),buckets=new Map([...ids].sort().map(id=>[id,[]]));buckets.set(null,[]);
  let i=0;
  for(const r of eligible){
    let start=r.start;
    while(i<memberships.length&&memberships[i].end<=start)i++;
    while(start<r.end){
      const g=memberships[i];
      if(!g||g.start>=r.end){buckets.get(null).push({...r,start});break}
      if(g.start>start){buckets.get(null).push({...r,start,end:g.start});start=g.start}
      const end=g.end<r.end?g.end:r.end;
      buckets.get(g.id).push({...r,start,end});start=end;
      if(start===g.end)i++;
    }
  }
  if(!count)return [];
  const quotas=[...buckets].map(([id,rs],index)=>{const n=size(rs);return {id,index,rs,n,take:n*count/total,remainder:n*count%total,tie:hash(JSON.stringify([String(seed),"tie",id]))}});
  let left=count-quotas.reduce((s,g)=>s+g.take,0n);
  for(const g of [...quotas].sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:a.tie<b.tie?-1:a.tie>b.tie?1:a.index-b.index)){
    if(!left)break;if(g.take<g.n){g.take++;left--}
  }
  if(left)throw Error("Unresolved stratum quota");
  const selected=[];
  for(const g of quotas){
    if(!g.take)continue;
    const offset=hash(JSON.stringify([String(seed),"window",g.id]))%g.n,end=offset+g.take;
    const windows=end<=g.n?[[offset,end]]:[[0n,end-g.n],[offset,g.n]];
    let rank=0n;
    for(const r of g.rs){
      const next=rank+r.end-r.start;
      for(const [lo,hi] of windows){const a=lo>rank?lo:rank,b=hi<next?hi:next;if(a<b)selected.push({start:r.start+a-rank,end:r.start+b-rank})}
      rank=next;
    }
  }
  return selected.sort(order);
}
function groupSelection(world,groups,runs,count,seed){
  return stratifiedRanges(runs,count,{strata:groups.map(id=>({id,ranges:world.groupMembers(id)})),seed});
}
function selectedTransfer(world,request,selectRanges){
  if(!selectRanges)return world.transfer(request);
  const {from,template,state,count,opportunity,...rest}=request;
  if(opportunity!==undefined)throw Error("Exact selection does not support opportunity metadata");
  const revision=world.revision,ranges=selectRanges([...world.ranges(from,state,template)],BigInt(count),JSON.stringify([String(world.time),world.eventCount,from,request.to,request.reason,state]));
  if(size(ranges)!==BigInt(count))throw Error("Selection count mismatch");
  return world.transferRanges({...rest,from,template,state,ranges,expectedRevision:revision});
}
export { selectExact, stratifiedRanges, groupSelection, selectedTransfer };
