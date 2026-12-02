import { GROUPS,assignedCount,staffingThreshold } from "./district-livelihood.mjs";
import { stratifiedRanges,selectExact } from "./selection.mjs";
const HEALTHY=["susceptible","resistant"],q=BigInt,min=(...xs)=>xs.reduce((a,b)=>a<b?a:b),size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const TRAINING={food:"training.food",service:"training.service"};
const OCCUPATIONS=[...Object.values(GROUPS),...Object.values(TRAINING)];
const DEFAULTS={trainingTicks:3,trainingCap:2,trainingMaterial:32,trainingCost:1,traineesPerInstructor:2,trainingPeriod:2};
function workforceParameters(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid workforce parameters");
  const c={...DEFAULTS,...raw};
  for(const [k,v] of Object.entries(c))if(!Object.hasOwn(DEFAULTS,k)||!Number.isSafeInteger(v)||v<0||v>1000000000)throw Error("Invalid workforce parameter: "+k);
  for(const k of ["trainingTicks","trainingCost","traineesPerInstructor","trainingPeriod"])if(!c[k])throw Error("Zero workforce parameter: "+k);
  return c;
}
function initializeWorkforce(w,c,regions){
  for(const id of Object.values(TRAINING))w.defineGroup({id,kind:"occupation",members:[]});
  for(const region of regions)w.defineResource({region,id:"training-material",unit:"q",amount:c.trainingMaterial});
}
function healthy(w,region,group){
  const rs=w.groupMembers(group);
  return rs.length?w.identityRanges({ranges:rs,template:"human"}).filter(r=>r.region===region&&HEALTHY.includes(r.state)):[];
}
function unassigned(w,region){
  let rs=[...w.ranges(region)].filter(r=>r.template==="human"&&HEALTHY.includes(r.state)).sort((a,b)=>a.start<b.start?-1:1);
  const members=OCCUPATIONS.flatMap(id=>w.groupMembers(id)).sort((a,b)=>a.start<b.start?-1:1);
  let i=0;const out=[];
  for(const r of rs){
    let start=r.start;
    while(i<members.length&&members[i].end<=start)i++;
    while(start<r.end){
      const m=members[i];if(!m||m.start>=r.end){out.push({...r,start});break}
      if(m.start>start){out.push({...r,start,end:m.start});start=m.start}
      start=m.end<r.end?m.end:r.end;if(start===m.end)i++;
    }
  }
  return out;
}
function installWorkforce(scheduler,c,regions,resume,{labor=null}={}){
  const w=scheduler.world;
  const choose=(rs,n,seed)=>stratifiedRanges(rs,n,{seed});
  const change=(region,ranges,fromGroup,toGroup,reason,extra={})=>w.commitGroupChange({expectedRevision:w.revision,region,template:"human",states:[...new Set(ranges.map(r=>r.state))],ranges,kind:"occupation",fromGroup,toGroup,reason,...extra});
  // One outstanding course per public region; participants may leave or
  // become ill, and are only qualified at the recorded completion time.
  const active=new Map();
  scheduler.register({id:"workforce.recruit",saveState:()=>({active:[...active],...(labor?{labor:labor.checkpoint()}:{})}),loadState:s=>{
    if(labor)labor.restore(s.labor);
    if(!Array.isArray(s.active)||new Set(s.active.map(x=>x[0])).size!==s.active.length||s.active.some(([r,id])=>!regions.includes(r)||!Number.isSafeInteger(id)||id<1||id>w.eventCount||w.events(id-1,1)[0]?.evidence?.phase!=="enrollment"))throw Error("Invalid course state");
    active.clear();for(const [r,id] of s.active)active.set(r,id);
  },execute:({activation,time,schedule})=>{
    const region=activation.payload;
    if(!active.has(region)&&c.trainingCap){
      const targets={service:staffingThreshold(c,region),food:q(c[region])*q(c.foodWorkerPercent)/100n};
      for(const role of ["service","food"]){
        const assigned=assignedCount(w,role,region),target=targets[role];
        if(assigned>=target)continue;
        const teachers=labor?labor.available(healthy(w,region,GROUPS[role])):healthy(w,region,GROUPS[role]),available=labor?labor.available(unassigned(w,region)):unassigned(w,region);
        let fromGroup=null,candidates=available;
        // Reassignment only from a genuine surplus in the other role.
        const other=role==="service"?"food":"service",otherCount=assignedCount(w,other,region);
        if(!size(candidates)&&otherCount>targets[other]){
          fromGroup=GROUPS[other];const rawPool=healthy(w,region,fromGroup),pool=labor?labor.available(rawPool):rawPool;
          candidates=selectExact(pool,choose(pool,min(size(pool),otherCount-targets[other]),region+"surplus"+time)).selected;
        }
        const stock=w.resource(region,"training-material").amount,n=min(target-assigned,q(c.trainingCap),size(candidates),size(teachers)*q(c.traineesPerInstructor),stock/q(c.trainingCost));
        if(!n)continue;
        const pupils=selectExact(candidates,choose(candidates,n,region+role+time)).selected,teacher=choose(teachers,(n+q(c.traineesPerInstructor)-1n)/q(c.traineesPerInstructor),region+"instructor"+time);
        const due=time+q(c.trainingTicks);
        const e=change(region,pupils,fromGroup,TRAINING[role],"Resolved occupational training enrollment",{instructor:{group:GROUPS[role],ranges:teacher,states:HEALTHY},costs:[{region,id:"training-material",unit:"q",amount:n*q(c.trainingCost)}],evidence:{phase:"enrollment",role,origin:region,due,target,assigned,previousGroup:fromGroup}});
        active.set(region,e.id);
        if(labor)labor.claim({id:"course:"+e.id,ranges:[...e.instructor.ranges,...e.ranges],end:due+1n});
        schedule("workforce.complete",{key:region,at:due,priority:-1600,payload:{region,enrollment:e.id}});
        break;
      }
    }
    schedule("workforce.recruit",{key:region,at:time+q(c.trainingPeriod),priority:labor?-1550:-1450,payload:region});
  }});
  const finishCourse=({region,enrollment,time,interrupted=false})=>{
    const e=w.events(enrollment-1,1)[0],role=e?.evidence?.role;
    if(!e||e.kind!=="group-change"||e.evidence?.phase!=="enrollment"||e.region!==region||!Object.hasOwn(TRAINING,role)||e.toGroup!==TRAINING[role]||(!interrupted&&e.evidence.due!==time)||active.get(region)!==enrollment)throw Error("Invalid course completion");
    const current=w.identityRanges({ranges:e.ranges,template:"human"}),members=w.groupMembers(TRAINING[role]);
    // A course owns no independent citizen copy; only current members can
    // finish or be released. An explicit external reassignment is respected.
    const eligible=[];
    for(const r of current)for(const m of members){if(m.start>=r.end)break;if(m.end<=r.start)continue;eligible.push({...r,start:r.start>m.start?r.start:m.start,end:r.end<m.end?r.end:m.end})}
    const present=eligible.filter(r=>r.region===region&&HEALTHY.includes(r.state)),allTeachers=healthy(w,region,GROUPS[role]),teachers=labor?allTeachers.flatMap(r=>e.instructor.ranges.filter(m=>m.start<r.end&&r.start<m.end).map(m=>({...r,start:r.start>m.start?r.start:m.start,end:r.end<m.end?r.end:m.end}))):allTeachers,n=interrupted?0n:min(size(present),size(teachers)*q(c.traineesPerInstructor));
    const graduated=n?choose(present,n,region+"graduate"+time):[];
    if(n){
      const selected=selectExact(present,graduated).selected;
      change(region,selected,TRAINING[role],GROUPS[role],"Resolved occupational qualification",{causes:[e.id],instructor:{group:GROUPS[role],ranges:choose(teachers,(n+q(c.traineesPerInstructor)-1n)/q(c.traineesPerInstructor),region+"exam"+time),states:HEALTHY},evidence:{phase:"completion",role,enrollment:e.id,elapsed:time-e.at}});
    }
    const rest=selectExact(eligible,graduated).rest,byRegion=new Map();
    for(const r of rest){if(!byRegion.has(r.region))byRegion.set(r.region,[]);byRegion.get(r.region).push(r)}
    for(const [location,rs] of byRegion)change(location,rs,TRAINING[role],e.fromGroup,"Resolved occupational training interruption",{causes:[e.id],evidence:{phase:"interruption",role,enrollment:e.id,origin:region,reason:interrupted?"assigned instructor unavailable":"qualification prerequisites unmet"}});
    active.delete(region);
    // Scheduled completions keep their final tick reserved; a course
    // interrupted by the monitor releases its reservation immediately.
    if(labor&&interrupted){labor.release("course:"+enrollment);scheduler.cancel("workforce.complete",region);}
  };
  scheduler.register({id:"workforce.complete",execute:({activation,time})=>finishCourse({...activation.payload,time})});
  if(labor)scheduler.register({id:"workforce.monitor",execute:({activation,time,schedule})=>{
    const region=activation.payload,enrollment=active.get(region);
    if(enrollment!==undefined){
      const e=w.events(enrollment-1,1)[0],role=e.evidence.role;
      const available=healthy(w,region,GROUPS[role]);
      const count=available.reduce((n,r)=>n+e.instructor.ranges.reduce((s,m)=>{const a=r.start>m.start?r.start:m.start,b=r.end<m.end?r.end:m.end;return s+(a<b?b-a:0n)},0n),0n);
      if(count!==e.instructor.count)finishCourse({region,enrollment,time,interrupted:true});
    }
    schedule("workforce.monitor",{key:region,at:time+1n,priority:-1700,payload:region});
  }});
  if(!resume)for(const region of regions){scheduler.schedule("workforce.recruit",{key:region,at:1n,priority:labor?-1550:-1450,payload:region});if(labor)scheduler.schedule("workforce.monitor",{key:region,at:1n,priority:-1700,payload:region})}
}
export { workforceParameters,initializeWorkforce,installWorkforce,OCCUPATIONS,TRAINING };
