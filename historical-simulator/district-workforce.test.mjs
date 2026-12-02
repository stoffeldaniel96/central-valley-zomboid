import { MacroWorld } from "./macro-world.mjs";
import { projectOccurrence } from "./history-model.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { GROUPS,assignedCount } from "./district-livelihood.mjs";
import { TRAINING,OCCUPATIONS } from "./district-workforce.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
let passed=0;const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
test(()=>{
  const w=new MacroWorld({id:"groups",count:20});w.partition("world",[{id:"a",count:10},{id:"b",count:10}]);w.defineGroup({id:"job",kind:"role",members:[{start:0n,end:2n}]});w.defineGroup({id:"training",kind:"role",members:[]});w.defineGroup({id:"other",kind:"role",members:[{start:5n,end:7n}]});w.defineResource({region:"a",id:"supplies",unit:"q",amount:4});
  const args={expectedRevision:w.revision,region:"a",template:"human",states:["living"],kind:"role",toGroup:"training",reason:"Fixture enrollment",ranges:[{start:2n,end:4n}],instructor:{group:"job",states:["living"],ranges:[{start:0n,end:1n}]},costs:[{region:"a",id:"supplies",unit:"q",amount:2}]};
  const cp=w.checkpoint();throws(()=>w.commitGroupChange({...args,ranges:[{start:5n,end:6n}]}));throws(()=>w.commitGroupChange({...args,ranges:[{start:10n,end:11n}]}));throws(()=>w.commitGroupChange({...args,costs:[{region:"a",id:"supplies",unit:"q",amount:5}]}));throws(()=>w.commitGroupChange({...args,instructor:{...args.instructor,ranges:[{start:2n,end:3n}]}}));same(w.checkpoint(),cp);
  const e=w.commitGroupChange(args);eq(e.count,2n);eq(w.resource("a","supplies").amount,2n);eq(size(w.groupMembers("training")),2n);eq(w.entityHistory(0n).at(-1).id,e.id);eq(projectOccurrence(e).effects[0].kind,"membership");eq(projectOccurrence(e).roles.length,2);
  const f=w.commitGroupChange({...args,expectedRevision:w.revision,fromGroup:"training",toGroup:"job",costs:[],causes:[e.id]});eq(size(w.groupMembers("training")),0n);eq(size(w.groupMembers("job")),4n);eq(f.causes[0],e.id);
  same(MacroWorld.fromCheckpoint(w.checkpoint()).checkpoint(),w.checkpoint());const bad=w.checkpoint();bad.groups.find(g=>g.id==="job").ranges=[{start:0n,end:5n}];throws(()=>MacroWorld.fromCheckpoint(bad));eq(w.total,20n);
});
const registry=makeDistrictRegistry();
const start=(configuration=null)=>startDistrict({registry,workforce:true,configuration,stages:[{id:"prefix",at:6n},{id:"playable",at:36n,playable:true}]});
const finish=(r,budget=1000)=>{let i=0;while(!r.status().complete){r.advance({budget});a(++i<100000)}return r};
function prepare(configuration=null){
  const r=start({...configuration,regional:{...configuration?.regional,boundaryCap:0}}),w=r.world;r.advance();
  // Remove enough town service workers from the public container to create
  // an observable vacancy while keeping eligible instructors and trainees.
  const available=w.identityRanges({ranges:w.groupMembers(GROUPS.service),template:"human"}).filter(x=>x.region==="town"&&["susceptible","resistant"].includes(x.state));
  const excess=size(available)-5n;a(excess>0n);
  let left=excess;
  for(const s of available){const n=left<s.end-s.start?left:s.end-s.start;if(n){w.transferRanges({from:"town",to:"shelter.town",template:"human",state:s.state,ranges:[{start:s.start,end:s.start+n}],expectedRevision:w.revision,reason:"Fixture workforce relocation"});left-=n}}
  return r;
}
test(()=>{
  const r=prepare(),w=r.world;
  r.scheduler.advance(7n);const e=w.events().find(e=>e.region==="town"&&e.evidence?.phase==="enrollment"&&e.evidence.role==="service");a(e,"Expected town enrollment");eq(e.at,7n);eq(e.evidence.due,10n);eq(e.count,2n);eq(w.resource("town","training-material").amount,30n);
  const before=assignedCount(w,"service","town");r.scheduler.advance(9n);eq(assignedCount(w,"service","town"),before);
  r.scheduler.advance(10n);const completed=w.events().find(x=>x.evidence?.phase==="completion"&&x.evidence.enrollment===e.id);a(completed);eq(completed.count,2n);eq(completed.at,10n);eq(assignedCount(w,"service","town"),before+2n);a(completed.causes.includes(e.id));
  finish(r);a(r.history.available({site:"town.records",kind:"occupation-record"}).residue.some(x=>x.eventId===completed.id));eq(districtSnapshot(w).total,260n);
});
test(()=>{
  const r=prepare(),w=r.world;r.scheduler.advance(7n);const e=w.events().find(e=>e.region==="town"&&e.evidence?.phase==="enrollment"&&e.evidence.role==="service");a(e);
  const id=e.ranges[0].start;w.transferEntity({ordinal:id,expectedRevision:w.revision,to:"neighbor",reason:"Fixture trainee departure"});
  r.scheduler.advance(10n);const interrupted=w.events().find(x=>x.evidence?.phase==="interruption"&&x.evidence.enrollment===e.id&&x.region==="neighbor");a(interrupted);a(interrupted.ranges.some(x=>x.start<=id&&x.end>id));a(!w.groupMembers(TRAINING.service).some(x=>x.start<=id&&x.end>id));a(!w.groupMembers(GROUPS.service).some(x=>x.start<=id&&x.end>id));eq(w.locate(id).region,"neighbor");
});
test(()=>{
  const r=prepare({workforce:{trainingMaterial:0}});finish(r);a(!r.world.events().some(e=>e.evidence?.phase==="enrollment"));eq(r.world.resource("town","training-material").amount,0n);
});
test(()=>{
  const r=prepare();r.scheduler.advance(7n);const cp=decodeCheckpoint(encodeCheckpoint(r.checkpoint())),restored=HistoricalRun.restore({registry,checkpoint:cp});
  finish(r);finish(restored,1);same(r.checkpoint(),restored.checkpoint());same(r.history.available({site:"town.records",kind:"occupation-record"}),restored.history.available({site:"town.records",kind:"occupation-record"}));
});
test(()=>{
  const o=start(),prefix=o.advance();const k=forkKnox(o,{playableAt:120n});finish(k);finish(o);eq(districtSnapshot(o.world).living,260n);const s=districtSnapshot(k.world);eq(s.total,260n);eq(Object.values(s.totals).reduce((n,v)=>n+v,0n),260n);
  const groups=OCCUPATIONS.flatMap(id=>k.world.groupMembers(id)).sort((a,b)=>a.start<b.start?-1:1);for(let i=1;i<groups.length;i++)a(groups[i-1].end<=groups[i].start);
});
console.log(passed+" occupational evolution tests passed");
