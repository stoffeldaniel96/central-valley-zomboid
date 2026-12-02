function intersectMembers(runs,members){
  const out=[];
  for(const r of runs){
    let lo=0,hi=members.length;
    while(lo<hi){const m=(lo+hi)>>1;if(members[m].end<=r.start)lo=m+1;else hi=m}
    for(let i=lo;i<members.length&&members[i].start<r.end;i++){
      const m=members[i],start=m.start>r.start?m.start:r.start,end=m.end<r.end?m.end:r.end;
      if(start<end)out.push({...r,start,end});
    }
  }
  return out;
}
export { intersectMembers };
