import { MacroWorld } from "./macro-world.mjs";
import { InteractionRegistry,InteractionEngine } from "./interactions.mjs";
import { selectExact,stratifiedRanges,groupSelection } from "./selection.mjs";
import { startDistrict,forkKnox,districtSnapshot,makeDistrictRegistry } from "./district.mjs";
import { GROUPS } from "./district-livelihood.mjs";
import { HistoricalRun } from "./scenario.mjs";
import { encodeCheckpoint,decodeCheckpoint } from "./checkpoint.mjs";
let passed=0;const a=(v,msg="Assertion failed")=>{if(!v)throw Error(msg)},eq=(x,y)=>a(x===y,"Expected "+y+", got "+x),same=(x,y)=>eq(encodeCheckpoint(x),encodeCheckpoint(y)),throws=f=>{let ok=false;try{f()}catch{ok=true}a(ok)},test=f=>{f();passed++};
const size=rs=>rs.reduce((n,r)=>n+r.end-r.start,0n);
const intersection=(rs,ms)=>rs.reduce((n,r)=>n+ms.reduce((v,m)=>{const x=r.start>m.start?r.start:m.start,y=r.end<m.end?r.end:m.end;return v+(x<y?y-x:0n)},0n),0n);
test(()=>{
  const runs=[{start:0n,end:5n,state:"a"},{start:5n,end:10n,state:"b"},{start:20n,end:30n,state:"c"}];
  const p=selectExact(runs,[{start:3n,end:8n},{start:22n,end:24n}]);eq(p.count,7n);eq(size(p.rest),13n);eq(p.selected.length,3);eq(p.selected[1].state,"b");
  throws(()=>selectExact(runs,[{start:9n,end:21n}]));throws(()=>selectExact(runs,[{start:1n,end:4n},{start:3n,end:5n}]));throws(()=>selectExact(runs,[{start:10n,end:11n}]));
});
test(()=>{
  const n=10n**24n,runs=[{start:0n,end:n}],strata=[{id:"food",ranges:[{start:0n,end:n/4n}]},{id:"service",ranges:[{start:n/4n,end:n/2n}]}],count=n/10n;
  const pick=stratifiedRanges(runs,count,{strata,seed:"first"});eq(size(pick),count);a(pick.length<=6);eq(intersection(pick,strata[0].ranges),count/4n);eq(intersection(pick,strata[1].ranges),count/4n);same(pick,stratifiedRanges(runs,count,{strata:[...strata].reverse(),seed:"first"}));
  a(encodeCheckpoint(pick)!==encodeCheckpoint(stratifiedRanges(runs,count,{strata,seed:"second"})));
  throws(()=>stratifiedRanges(runs,1n,{strata:[...strata,{id:"overlap",ranges:[{start:0n,end:1n}]}]}));throws(()=>stratifiedRanges(runs,n+1n,{strata}));
  same(stratifiedRanges([],0n),[]);
});
test(()=>{
  const runs=[{start:3n,end:8n},{start:15n,end:27n},{start:30n,end:41n}],strata=[{id:"A",ranges:[{start:0n,end:5n},{start:10n,end:20n}]},{id:"B",ranges:[{start:21n,end:34n}]}];
  for(let k=0n;k<=28n;k++){
    const p=stratifiedRanges(runs,k,{strata,seed:String(k)});eq(size(p),k);eq(selectExact(runs,p).count,k);
    for(const s of strata){const available=intersection(runs,s.ranges),chosen=intersection(p,s.ranges),floor=available*k/28n;a(chosen===floor||chosen===floor+1n)}
  }
});
test(()=>{
  const w=new MacroWorld({id:"exact",count:20});w.partition("world",[{id:"a",count:10},{id:"b",count:10}]);const cp=w.checkpoint();
  const args={from:"a",to:"b",template:"human",state:"living",expectedRevision:w.revision,reason:"Fixture exact movement"};
  throws(()=>w.transferRanges({...args,ranges:[{start:9n,end:11n}]}));throws(()=>w.transferRanges({...args,state:"dead",ranges:[{start:1n,end:2n}]}));throws(()=>w.transferRanges({...args,expectedRevision:w.revision-1,ranges:[{start:1n,end:2n}]}));same(w.checkpoint(),cp);
  const e=w.transferRanges({...args,ranges:[{start:2n,end:4n},{start:7n,end:8n}]});eq(e.count,3n);eq(w.locate(2n).region,"b");eq(w.locate(4n).region,"a");eq(w.locate(7n).region,"b");eq(w.total,20n);same(MacroWorld.fromCheckpoint(w.checkpoint()).checkpoint(),w.checkpoint());
});
test(()=>{
  const w=new MacroWorld({id:"contacts",count:40});w.defineGroup({id:"food",members:[{start:0n,end:10n}]});w.defineGroup({id:"service",members:[{start:10n,end:20n}]});
  const reg=new InteractionRegistry();reg.register({id:"contact",roles:[{id:"one",selector:{all:["human"],states:["living"]}},{id:"two",selector:{all:["human"],states:["living"]},to:"dead"}],maxBatches:8,period:1});
  const engine=new InteractionEngine({world:w,registry:reg,selectRanges:(rs,n,seed)=>groupSelection(w,["food","service"],rs,n,seed)});
  const preview=engine.preview("contact","world"),cp=w.checkpoint(),args={expectedRevision:w.revision,region:"world",interactionId:"bad",batches:8,reason:"Bad duplicate",roles:preview.roles.map(r=>({...r,ranges:[{start:0n,end:8n}]}))};
  throws(()=>w.commitInteraction(args));same(w.checkpoint(),cp);
  const e=engine.execute("contact","world").event;eq(e.batches,8n);eq(intersection(e.participants[0].ranges,e.participants[1].ranges),0n);
  for(const p of e.participants){eq(size(p.ranges),8n);eq(intersection(p.ranges,w.groupMembers("food")),2n);eq(intersection(p.ranges,w.groupMembers("service")),2n)}
  eq(w.summary().counts.dead,8n);same(MacroWorld.fromCheckpoint(w.checkpoint()).checkpoint(),w.checkpoint());
});
const registry=makeDistrictRegistry(),start=()=>startDistrict({registry,adaptive:true}),finish=(r,budget=1000)=>{let n=0;while(!r.status().complete){r.advance({budget});a(++n<100000)}return r},pair=()=>{const o=start();o.advance();return {o,k:forkKnox(o)}};
test(()=>{
  const {o,k}=pair(),prefix=o.world.events();finish(o);finish(k);eq(districtSnapshot(o.world).living,260n);eq(k.world.total,260n);same(k.world.events(0,prefix.length),prefix);
  const seed=k.world.events().find(e=>e.reason==="Explicit fictional outbreak introduction");eq(seed.count,8n);const selected=seed.effects.flatMap(e=>e.ranges);
  for(const group of Object.values(GROUPS)){const members=k.world.groupMembers(group);a(intersection(selected,members)>0n,"Expected represented occupation")}
  a(k.world.events().some(e=>e.kind==="interaction"&&e.evidence?.identitySelection==="provider exact ranges"));
});
test(()=>{
  const {k:x}=pair(),{k:y}=pair();finish(x);finish(y,1);same(x.checkpoint(),y.checkpoint());
  const {k:z}=pair();z.advance({budget:50});const r=HistoricalRun.restore({registry,checkpoint:decodeCheckpoint(encodeCheckpoint(z.checkpoint()))});finish(z);finish(r,3);same(z.checkpoint(),r.checkpoint());same(z.history.occurrences({limit:20}),r.history.occurrences({limit:20}));
});
console.log(passed+" exact selection and adaptive district tests passed");
