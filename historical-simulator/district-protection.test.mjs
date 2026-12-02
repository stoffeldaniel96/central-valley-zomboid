import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { protectionParameters } from "./district-protection.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";

function runProtectionTests(){
  let passed=0;
  const a=(x,message="Assertion failed")=>{if(!x)throw Error(message)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
  const registry=makeDistrictRegistry();
  const start=(configuration=null)=>startDistrict({registry,protective:true,configuration});
  const finish=(r,budget=10000)=>{let i=0;while(!r.status().complete){r.advance({budget});a(++i<10000)}return r};
  const pair=(configuration=null,opts={})=>{const ordinary=start(configuration);ordinary.advance();return {ordinary,knox:forkKnox(ordinary,opts)}};
  const snap=(r,opts)=>districtSnapshot(r.world,opts);
  const conserved=r=>{const s=snap(r);eq(Object.values(s.totals).reduce((n,x)=>n+x,0n),s.total);let end=0n;for(const range of r.world.ownershipRanges()){eq(range.start,end);end=range.end}eq(end,s.total)};
  const off={farmShelter:0,townShelter:0,refugeShelter:0,isolationCapacity:0,defenseCap:0};
  test(()=>{
    throws(()=>protectionParameters({unknown:1}));throws(()=>protectionParameters({careCap:1}));throws(()=>protectionParameters({shelterStaff:0}));throws(()=>protectionParameters({isolationCapacity:-1}));
    const r=finish(start()),s=snap(r);
    eq(s.living,200n);eq(s.reanimated,0n);eq(s.facilities.length,6);
    a(s.facilities.every(f=>f.living===0n));a(r.world.events().every(e=>!e.interactionId?.startsWith("response.")&&!e.reason.startsWith("Resolved shelter")));
    conserved(r);
  });
  test(()=>{
    const {ordinary,knox}=pair(),prefix=ordinary.world.events();same(knox.world.events(),prefix);
    finish(knox);finish(ordinary);same(knox.world.events(0,prefix.length),prefix);
    eq(snap(ordinary).living,200n);eq(snap(knox).living,188n);eq(snap(knox).reanimated,12n);
    eq(snap(knox).facilities.find(f=>f.region==="shelter.town").living,36n);
    eq(snap(knox).facilities.find(f=>f.region==="isolation.town").reanimated,12n);conserved(knox);
    const events=knox.world.events();
    for(const e of events.filter(e=>e.reason==="Resolved shelter admission"||e.reason==="Resolved symptomatic isolation")){
      a(e.evidence.occupancyBefore+e.count<=e.evidence.capacity);
      a(e.causes.some(id=>events[id-1].kind==="condition"));
      a(e.reason!=="Resolved symptomatic isolation"||e.state==="ill");
    }
    const admission=events.find(e=>e.reason==="Resolved shelter admission");
    const residue=knox.history.available({site:"shelter.town.records",kind:"movement-record"}).residue;
    a(residue.some(x=>x.eventId===admission.id));
    a(events.some(e=>e.flowId==="shelter.supply.town"));
  });
  test(()=>{
    const {knox}=pair({protection:off});finish(knox);
    const mobile=startDistrict({registry,mobile:true});mobile.advance();const baseline=finish(forkKnox(mobile));
    const s=snap(knox),b=snap(baseline);
    same(s.totals,b.totals);same(s.regions,b.regions);same(s.transit,b.transit);eq(s.living,0n);eq(s.reanimated,200n);conserved(knox);
  });
  test(()=>{
    const {knox}=pair(null,{playableAt:120n});finish(knox);eq(snap(knox).living,188n);conserved(knox);
    const before=encodeCheckpoint(knox.checkpoint());const low=snap(knox,{maxLiving:20}),high=snap(knox,{maxLiving:200});
    eq(low.convergence.met,false);eq(low.convergence.excess,168n);eq(high.convergence.met,true);eq(encodeCheckpoint(knox.checkpoint()),before);
  });
  test(()=>{
    const {knox}=pair({protection:{isolationCapacity:0,defenseCap:0}});finish(knox);
    const ev=knox.world.events();eq(snap(knox).living,0n);a(ev.some(e=>e.reason==="Modeled shelter security failure"));a(ev.some(e=>e.reason==="Resolved shelter ingress"));
    a(ev.some(e=>e.interactionId?.startsWith("knox.")&&e.region.startsWith("shelter.")));conserved(knox);
    for(const e of ev.filter(e=>e.reason==="Resolved shelter ingress"))a(e.causes.some(id=>ev[id-1].condition==="secured"&&ev[id-1].after===false));
  });
  test(()=>{
    const {knox}=pair({contactCap:1,townStaff:1,protection:{...off,responseStock:3,defenseCap:2}});finish(knox);
    const ev=knox.world.events(),defenses=ev.filter(e=>e.interactionId==="response.defense");
    a(defenses.length>0);eq(snap(knox).totals.destroyed,9n);
    for(const e of defenses){eq(e.resources[0].debit,e.batches);a(e.resources[0].after>=0n);eq(e.effects[0].to,"destroyed");eq(e.participants.length,2);a(e.participants.every(p=>p.count===e.batches));a(e.causes.some(id=>ev[id-1].condition==="response-active"))}
    for(const r of ["farm","town","refuge"])eq(knox.world.resource(r,"response").amount,0n);
    conserved(knox);
  });
  test(()=>{
    const {knox}=pair({protection:{careCap:4,careStock:24}});finish(knox);eq(snap(knox).living,196n);
    const e=knox.world.events().find(e=>e.interactionId==="response.care");a(e);eq(e.effects[0].from,"ill");eq(e.effects[0].to,"resistant");eq(e.resources[0].debit,e.batches);a(e.participants.some(p=>p.id==="responder"));conserved(knox);
  });
  test(()=>{
    const {knox}=pair({protection:{shelterFoodPerSlot:4,shelterSupplyCap:0}},{playableAt:72n});finish(knox);
    const ev=knox.world.events();a(ev.some(e=>e.reason==="Resolved shelter departure"));eq(snap(knox).facilities.find(f=>f.region==="shelter.town").living,0n);
    eq(knox.world.resource("shelter.town","food").amount,0n);conserved(knox);
  });
  test(()=>{
    const {knox}=pair({contactCap:1,townStaff:1,protection:{isolationCapacity:0,defenseCap:0}},{signals:[{rule:"protection.security",key:"fail",at:17n,priority:-2100,payload:{region:"town",secured:false}}]});finish(knox);
    const ev=knox.world.events(),signal=ev.find(e=>e.reason==="Explicit shelter security signal");
    a(signal&&ev.some(e=>e.reason==="Resolved shelter ingress"&&e.to==="shelter.town"&&e.causes.includes(signal.id)));
    a(!ev.some(e=>e.reason==="Resolved shelter admission"&&e.to==="shelter.town"&&e.at>=17n));conserved(knox);
  });
  test(()=>{
    const {knox:x}=pair(),{knox:y}=pair();finish(x);finish(y,1);same(x.checkpoint(),y.checkpoint());same(x.history.occurrences({limit:50}),y.history.occurrences({limit:50}));
  });
  test(()=>{
    const {knox}=pair();knox.advance({budget:50});const cp=decodeCheckpoint(encodeCheckpoint(knox.checkpoint())),r=HistoricalRun.restore({registry,checkpoint:cp});
    finish(knox);finish(r,3);same(knox.checkpoint(),r.checkpoint());same(knox.history.available({site:"shelter.town.records"}),r.history.available({site:"shelter.town.records"}));
  });
  return passed;
}
console.log(runProtectionTests()+" H5 protective-response tests passed");
