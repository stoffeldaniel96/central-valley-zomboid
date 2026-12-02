const cmp=(a,b)=>a.start<b.start?-1:a.start>b.start?1:0;
const min=(a,b)=>a<b?a:b;
function intervals(rs){
  if(!Array.isArray(rs)||!rs.length)throw Error("Labor claim requires ranges");
  const out=[];
  for(const r of [...rs].sort(cmp)){
    if(typeof r.start!=="bigint"||typeof r.end!=="bigint"||r.start<0n||r.end<=r.start||out.length&&r.start<out.at(-1).end)throw Error("Invalid labor ranges");
    if(out.length&&r.start===out.at(-1).end)out.at(-1).end=r.end;else out.push({start:r.start,end:r.end});
  }
  return out;
}
function overlap(a,b){
  let i=0,j=0;while(i<a.length&&j<b.length){if(a[i].end<=b[j].start)i++;else if(b[j].end<=a[i].start)j++;else return true}return false;
}
// Provider-side exclusive labor reservations. Half-open tick intervals.
// No person enumeration; claims follow identities regardless of location.
class LaborCalendar{
  #claims=new Map();#time=0n;#world;
  constructor(world){this.#world=world}
  #now(){const t=this.#world.time;if(t<this.#time)throw Error("Labor time reversal");this.#time=t;for(const [id,c] of this.#claims)if(c.end<=t)this.#claims.delete(id);return t}
  available(runs){
    const t=this.#now(),busy=[...this.#claims.values()].filter(c=>c.start<=t&&t<c.end).flatMap(c=>c.ranges).sort(cmp),out=[];let i=0;
    for(const r of [...runs].sort(cmp)){
      let start=r.start;
      while(i<busy.length&&busy[i].end<=start)i++;
      while(start<r.end){
        const b=busy[i];if(!b||b.start>=r.end){out.push({...r,start});break}
        if(b.start>start)out.push({...r,start,end:b.start});
        start=min(b.end,r.end);if(start===b.end)i++;
      }
    }return out;
  }
  claim({id,ranges,end}){
    const start=this.#now();if(typeof id!=="string"||!id||this.#claims.has(id)||typeof end!=="bigint"||end<=start)throw Error("Invalid labor claim");
    const rs=intervals(ranges);if(rs.some(r=>r.end>this.#world.total))throw Error("Unknown labor identity");
    for(const c of this.#claims.values())if(c.end>start&&overlap(rs,c.ranges))throw Error("Conflicting labor claim");
    this.#claims.set(id,{id,start,end,ranges:rs});
  }
  release(id){this.#now();return this.#claims.delete(id)}
  checkpoint(){this.#now();return {time:this.#time,claims:[...this.#claims.values()].map(c=>({...c,ranges:c.ranges.map(r=>({...r}))}))}}
  restore(s){
    if(!s||s.time!==this.#world.time||!Array.isArray(s.claims))throw Error("Invalid labor checkpoint");
    const next=new Map();
    for(const c of s.claims){
      if(typeof c.id!=="string"||!c.id||next.has(c.id)||typeof c.start!=="bigint"||typeof c.end!=="bigint"||c.start<0n||c.start>s.time||c.end<=s.time)throw Error("Invalid labor checkpoint claim");
      const ranges=intervals(c.ranges);if(ranges.some(r=>r.end>this.#world.total)||[...next.values()].some(p=>overlap(p.ranges,ranges)))throw Error("Conflicting restored labor claim");
      next.set(c.id,{id:c.id,start:c.start,end:c.end,ranges});
    }
    this.#time=s.time;this.#claims=next;
  }
}
export { LaborCalendar };
