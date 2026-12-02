import { MacroWorld } from "./macro-world.mjs";
import { LaborCalendar } from "./labor-calendar.mjs";
import { projectOccurrence } from "./history-model.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { GROUPS,assignedCount } from "./district-livelihood.mjs";
import { TRAINING } from "./district-workforce.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
let passed=0;const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const contains=(rs,id)=>rs.some(r=>r.start<=id&&id<r.end);
const intersect=(a,b)=>a.some(x=>b.some(y=>x.start<y.end&&y.start<x.end));
test(()=>{
  const n=10n**24n,w=new MacroWorld({id:"labor",count:n}),l=new LaborCalendar(w);
  l.claim({id:"course",ranges:[{start:10n,end:n-10n}],end:4n});
  eq(size(l.available([...w.ranges()])),20n);
  throws(()=>l.claim({id:"overlap",ranges:[{start:9n,end:11n}],end:1n}));throws(()=>l.claim({id:"unknown",ranges:[{start:n,end:n+1n}],end:1n}));
  l.claim({id:"task",ranges:[{start:0n,end:5n}],end:1n});
  const cp=l.checkpoint(),r=new LaborCalendar(w);r.restore(cp);same(r.checkpoint(),cp);eq(size(r.available([...w.ranges()])),15n);
  throws(()=>r.restore({...cp,claims:[...cp.claims,{id:"duplicate",start:0n,end:3n,ranges:[{start:11n,end:12n}]}]}));same(r.checkpoint(),cp);
  a(r.release("course"));eq(size(r.available([...w.ranges()])),n-5n);
});
test(()=>{
  const w=new MacroWorld({id:"support",count:10});w.defineGroup({id:"staff",members:[{start:0n,end:5n}]});w.defineResource({region:"world",id:"stock",unit:"q",amount:0});
  const args={expectedRevision:w.revision,flowId:"fixture",kind:"production",boundary:"fixture",outputs:[{region:"world",id:"stock",unit:"q",amount:1}],reason:"Fixture support",workers:{region:"world",template:"human",state:"living",count:1,ranges:[{start:0n,end:1n}],group:"staff"}};
  const support={region:"world",template:"human",states:["living"],group:"staff",ranges:[{start:1n,end:4n}]};
  const cp=w.checkpoint();throws(()=>w.commitResourceFlow({...args,supportingWorkers:[{...support,ranges:[{start:0n,end:2n}]}]}));throws(()=>w.commitResourceFlow({...args,supportingWorkers:[{...support,ranges:[{start:4n,end:6n}]}]}));same(w.checkpoint(),cp);
  const e=w.commitResourceFlow({...args,supportingWorkers:[support]});eq(e.supportingWorkers[0].count,3n);eq(projectOccurrence(e).roles.length,2);eq(w.entityHistory(3n).at(-1).id,e.id);
});
const registry=makeDistrictRegistry(),start=(configuration=null)=>startDistrict({registry,laborConstrained:true,configuration,stages:[{id:"prefix",at:6n},{id:"playable",at:36n,playable:true}]}),finish=(r,budget=1000)=>{let i=0;while(!r.status().complete){r.advance({budget});a(++i<100000)}return r};
function prepare({surplus=false,...configuration}={}){
  const r=start({...configuration,regional:{...configuration.regional,boundaryCap:0}}),w=r.world;r.advance();
  const workers=w.identityRanges({ranges:w.groupMembers(GROUPS.service),template:"human"}).filter(x=>x.region==="town"&&["susceptible","resistant"].includes(x.state));
  let left=size(workers)-5n;
  for(const s of workers){const n=left<s.end-s.start?left:s.end-s.start;if(n){w.transferRanges({from:"town",to:"shelter.town",template:"human",state:s.state,ranges:[{start:s.start,end:s.start+n}],expectedRevision:w.revision,reason:"Fixture workforce relocation"});left-=n}}
  if(surplus){
    const existing=[...w.groupMembers(GROUPS.food),...w.groupMembers(GROUPS.service)];
    const eligible=[];
    for(const run of w.ranges("town"))for(let id=run.start;id<run.end;id++)if(!contains(existing,id))eligible.push({start:id,end:id+1n});
    a(eligible.length>0);w.commitGroupChange({expectedRevision:w.revision,region:"town",template:"human",states:["susceptible","resistant"],kind:"occupation",toGroup:GROUPS.food,ranges:eligible,reason:"Fixture surplus food workers"});
  }
  return r;
}
const enrollment=w=>w.events().find(e=>e.region==="town"&&e.evidence?.phase==="enrollment"&&e.evidence.role==="service");
test(()=>{
  const r=prepare(),w=r.world;r.scheduler.advance(7n);const e=enrollment(w);a(e);
  const c=r.scheduler.checkpoint().rules.find(x=>x.id==="workforce.recruit").state.labor.claims.find(x=>x.id==="course:"+e.id);
  a(c);eq(c.end,11n);eq(size(c.ranges),size(e.ranges)+e.instructor.count);
  // Exact instructor loss cancels the course at the next observation,
  // even though other qualified instructors still remain.
  const teacher=e.instructor.ranges[0].start;w.transferEntity({ordinal:teacher,expectedRevision:w.revision,to:"neighbor",reason:"Fixture instructor relocation"});
  r.scheduler.advance(8n);
  const interrupted=w.events().find(x=>x.evidence?.phase==="interruption"&&x.evidence.enrollment===e.id);a(interrupted);eq(interrupted.at,8n);eq(interrupted.count,e.count);eq(interrupted.evidence.reason,"assigned instructor unavailable");
  a(!w.events().some(x=>x.evidence?.phase==="completion"&&x.evidence.enrollment===e.id));a(assignedCount(w,"service","town")>0n);
  a(!r.scheduler.checkpoint().rules.find(x=>x.id==="workforce.recruit").state.labor.claims.some(x=>x.id==="course:"+e.id));
  finish(r);eq(districtSnapshot(w).total,260n);
});
test(()=>{
  const r=prepare({surplus:true}),w=r.world,foodBefore=assignedCount(w,"food","town");
  r.scheduler.advance(7n);const e=enrollment(w);a(e);eq(e.fromGroup,GROUPS.food);eq(e.toGroup,TRAINING.service);eq(assignedCount(w,"food","town"),foodBefore-e.count);a(assignedCount(w,"food","town")>=30n);
  r.scheduler.advance(10n);const q=w.events().find(x=>x.evidence?.phase==="completion"&&x.evidence.enrollment===e.id);a(q);eq(q.count,e.count);eq(q.toGroup,GROUPS.service);
  const occupied=[...e.ranges,...e.instructor.ranges];
  for(const f of w.events().filter(x=>x.kind==="resource-flow"&&x.at>=e.at&&x.at<=q.at)){
    const participants=[...(f.participants?.ranges??[]),...(f.supportingWorkers??[]).flatMap(p=>p.ranges)];
    a(!intersect(occupied,participants),"Course participant worked simultaneously");
  }
});
test(()=>{
  const r=start({regional:{boundaryCap:0}}),w=r.world;r.advance();
  const off=w.setCondition({region:"isolation.town",id:"secured",value:false,reason:"Fixture repair"});
  r.scheduler.advance(7n);
  const repair=w.events().find(e=>e.flowId==="livelihood.repair.town");a(repair);eq(repair.participants.count+repair.supportingWorkers.reduce((n,p)=>n+p.count,0n),8n);a(repair.causes.includes(off.id));
  const id=repair.supportingWorkers[0].ranges[0].start;a(w.entityHistory(id).some(e=>e.id===repair.id));
  const claims=r.scheduler.checkpoint().rules.find(x=>x.id==="workforce.recruit").state.labor.claims;eq(size(claims.find(c=>c.id==="work:"+repair.id).ranges),8n);
});
test(()=>{
  const r=prepare();r.scheduler.advance(7n);const cp=decodeCheckpoint(encodeCheckpoint(r.checkpoint())),restored=HistoricalRun.restore({registry,checkpoint:cp});finish(r);finish(restored,1);same(r.checkpoint(),restored.checkpoint());
});
test(()=>{
  const o=start();o.advance();const k=forkKnox(o,{playableAt:120n});finish(k);finish(o);eq(districtSnapshot(o.world).living,260n);const s=districtSnapshot(k.world);eq(s.total,260n);eq(Object.values(s.totals).reduce((n,v)=>n+v,0n),260n);
  const perTick=new Map();
  for(const e of k.world.events().filter(e=>e.kind==="resource-flow"&&e.participants?.group)){
    const ranges=[...e.participants.ranges,...(e.supportingWorkers??[]).flatMap(p=>p.ranges)];
    const prev=perTick.get(e.at)??[];a(!intersect(prev,ranges),"Duplicate same-tick worker");perTick.set(e.at,[...prev,...ranges]);
  }
});
console.log(passed+" labor exclusivity and instructor continuity tests passed");
