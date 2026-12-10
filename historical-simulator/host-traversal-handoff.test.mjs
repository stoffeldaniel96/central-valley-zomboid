import test from "node:test";
import assert from "node:assert/strict";
import {HistoricalRun,ScenarioRegistry} from "./scenario.mjs";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {HostService} from "./host-service.mjs";
import {installScheduledTraversal} from "./scheduled-traversal.mjs";
import {encodeCheckpoint,decodeCheckpoint} from "./checkpoint-codec.mjs";

const registry=new ScenarioRegistry(),native={nativeSession:"session",nativeHandle:"handle"};
const nodes=["a","b","c"].map(id=>({id,region:id})),edges=[
 {id:"ab",from:"a",to:"b",lane:"lane.ab",condition:{region:"a",id:"road"},geometry:null,coarse:{ticks:3n,capacity:1n,flow:{numerator:1n,denominator:1n},modes:["walk"]}},
 {id:"bc",from:"b",to:"c",lane:"lane.bc",condition:null,geometry:null,coarse:{ticks:3n,capacity:1n,flow:{numerator:1n,denominator:1n},modes:["walk"]}}
];
const job=(id,actor,destination="b",physicalHandoff)=>({id,origin:"a",destination,template:"human",members:[{start:actor,end:actor+1n}],
 traveler:{mode:"walk"},firstAt:1n,routes:destination==="b"?[["ab"]]:[["ab","bc"]],...(physicalHandoff?{physicalHandoff}: {})});
registry.register({id:"handoff",version:"1",physicalIngress:[{id:"generic",version:"1",hosts:["a"],template:"human",subjects:"all",
 movement:[{state:"living",from:"a",to:"b"}],lifecycle:[{region:"lane.ab",from:"living",to:"dead"}]}],
 initialize:()=>{
  const w=new MacroWorld({id:"handoff-world",templates:[{id:"human",states:["living","dead"]}],populations:[{template:"human",state:"living",count:2n}]});
  w.partition("world",[{id:"a",count:2n},{id:"b",count:0n},{id:"c",count:0n},...edges.map(e=>({id:e.lane,kind:"transit",count:0n}))]);
  w.defineCondition({region:"a",id:"road",value:true});return w;
 },bind:({world,resume,configuration})=>{
  const s=new ActivationScheduler({world});
  s.register({id:"environment",execute:({world,activation})=>world.setCondition({region:"a",id:"road",value:activation.payload,reason:activation.key})});
  s.register({id:"biology",execute:({world})=>world.transitionEntity({ordinal:0n,expectedRevision:world.revision,to:"dead",reason:"independent lifecycle"})});
  const policy={hosts:["a"],states:["living"]};
  installScheduledTraversal(s,{nodes,edges,jobs:[job("one",0n,configuration?.destination??"b",policy),job("two",1n)],seed:!resume,retryTicks:1n});
  if(!resume&&configuration?.closure){s.schedule("environment",{key:"closure",at:3n,payload:false});s.schedule("environment",{key:"reopen",at:7n,payload:true})}
  if(!resume&&configuration?.death)s.schedule("biology",{key:"death",at:5n});
  return s;
 }});
function fixture(configuration={},at=1n){
 const run=HistoricalRun.start({registry,scenario:"handoff",configuration,branch:"live",stages:[{id:"playable",at,playable:true}]});
 run.advance();return {run,s:new HostService({run})};
}
function request(s,sequence,body,host="a"){
 const b=s.status();return {host,sequence,world:b.world,branch:b.branch,at:b.time,expectedRevision:b.revision,expectedProjectionRevision:b.projectionRevision,...body};
}
function cmd(s,seq,body,host="a"){return s.command(request(s,seq,body,host)).result}
function active(s,region="lane.ab",host="a"){
 const l=cmd(s,1,{kind:"reserve",candidates:[{ordinal:0n,region,template:"human",state:"living"}]},host).leases[0],p={ordinal:0n,token:l.token};
 cmd(s,2,{kind:"beginSpawn",...p,nativeSession:native.nativeSession},host);
 cmd(s,3,{kind:"spawnAck",...p,...native},host);
 return {...p,...native,provider:"scheduled.traversal",job:"one"};
}
function observed(s,host="a"){const e=s.poll({host}).leases[0].entity;return {region:e.region,state:e.state,template:e.template}}
function grant(s,p){return cmd(s,4,{...p,kind:"traversalHandoff",observed:observed(s)}).grant}
function settle(s){for(let i=0;i<1000;i++)if(s.slice({workBudget:2}).complete)return;throw Error("settlement failed")}
function advance(s,at){s.requestThrough(at);settle(s)}
test("edge handoff retains lane occupancy and headway; exact arrival is provider-owned, retryable and causally linked",()=>{
 const {run,s}=fixture(),p=active(s),g=grant(s,p);
 assert.equal(g.due,4n);settle(s);
 assert.throws(()=>cmd(s,5,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(s)}),/precedes modeled due/);
 advance(s,6n);
 assert.equal(run.world.locate(0n).region,"lane.ab");assert.equal(run.world.locate(1n).region,"a");
 assert.equal(s.poll({host:"a"}).leases[0].traversal[0].grant.waiting,true);
 const q=request(s,5,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(s),evidenceRef:"native:arrived"});
 const r=s.command(q).result;
 assert.equal(r.classification,"accepted-edge-arrival");assert.equal(r.event.movementId,"reference.scheduled-traversal.v1");
 assert.equal(r.event.evidence.traversal.physicalHandoff.grantEvent,g.grantEvent);assert.equal(r.event.at,6n);
 assert.equal(run.world.locate(0n).region,"b");assert.deepEqual(s.command(q).result,r);settle(s);
 assert.equal(s.poll({host:"a"}).leases[0].realization.anchorCurrent,true);
 assert.throws(()=>cmd(s,6,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(s)}),/ownership mismatch/);
 advance(s,10n);assert.equal(run.world.locate(1n).region,"b");assert.equal(run.world.total,2n);
});
test("release before due preserves ordinary activation; release after hold resumes provider without fabricated arrival",()=>{
 const a=fixture(),p=active(a.s),g=grant(a.s,p);settle(a.s);
 const release=cmd(a.s,5,{...p,kind:"traversalRelease",grantEvent:g.grantEvent});
 assert.equal(release.resumeAt,4n);settle(a.s);assert.equal(a.run.world.locate(0n).region,"lane.ab");
 advance(a.s,4n);assert.equal(a.run.world.locate(0n).region,"b");
 const b=fixture(),k=active(b.s),x=grant(b.s,k);settle(b.s);advance(b.s,6n);
 assert.throws(()=>cmd(b.s,5,{...k,kind:"beginReturn"}),/Release traversal/);
 const r=cmd(b.s,5,{...k,kind:"traversalRelease",grantEvent:x.grantEvent});
 assert.equal(r.resumeAt,6n);assert.equal(b.run.world.locate(0n).region,"lane.ab");settle(b.s);
 assert.equal(b.run.world.locate(0n).region,"b");assert.equal(b.s.poll({host:"a"}).leases[0].realization.anchorCurrent,false);
 cmd(b.s,6,{...k,kind:"beginReturn"});cmd(b.s,7,{...k,kind:"teardownAck",confirmedAbsent:true});assert.equal(b.s.status().leased,0);
});
test("closure blocks delegated arrival; independent lifecycle continues and stale native arrival cannot override it",()=>{
 const a=fixture({closure:true}),p=active(a.s),g=grant(a.s,p);settle(a.s);advance(a.s,4n);
 const before=encodeCheckpoint(a.s.checkpoint());
 assert.throws(()=>cmd(a.s,5,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(a.s)}),/blocked by corridor condition/);
 assert.equal(encodeCheckpoint(a.s.checkpoint()),before);
 advance(a.s,7n);cmd(a.s,5,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(a.s)});settle(a.s);
 assert.equal(a.run.world.locate(0n).region,"b");
 const b=fixture({death:true}),k=active(b.s),x=grant(b.s,k);settle(b.s);advance(b.s,5n);
 assert.equal(b.run.world.locate(0n).state,"dead");assert.equal(b.run.world.locate(0n).region,"lane.ab");
 assert.throws(()=>cmd(b.s,5,{...k,kind:"traversalArrival",grantEvent:x.grantEvent,observed:observed(b.s)}),/Stale physical anchor/);
 cmd(b.s,5,{...k,kind:"traversalRelease",grantEvent:x.grantEvent});settle(b.s);
 assert.equal(b.run.world.locate(0n).state,"dead");assert.equal(b.run.world.total,2n);
});
test("provider policy and active native binding are required; generic movement cannot bypass scheduled ownership",()=>{
 const a=fixture({},0n),p=active(a.s,"a");
 const body={kind:"physicalIngress",ordinal:p.ordinal,token:p.token,...native,observationSequence:1n,observed:observed(a.s),
 contract:"generic",contractVersion:"1",action:"movement",disposition:"effect",to:"b",reason:"bypass"};
 assert.throws(()=>cmd(a.s,4,body),/owning traversal provider/);
 assert.throws(()=>cmd(a.s,4,{...p,kind:"traversalHandoff",observed:observed(a.s)}),/admitted edge/);
 const b=fixture(),k=active(b.s,"lane.ab","b");
 assert.throws(()=>cmd(b.s,4,{...k,kind:"traversalHandoff",observed:observed(b.s,"b")},"b"),/not authorized/);
 const c=fixture(),z=active(c.s),g=grant(c.s,z);settle(c.s);advance(c.s,4n);
 assert.throws(()=>cmd(c.s,5,{...z,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(c.s),nativeHandle:"wrong"}),/Stale native handle/);
});
test("held traversal survives checkpoint and exact continuation; orphaned grants fail closed",()=>{
 const {s}=fixture(),p=active(s),g=grant(s,p);settle(s);advance(s,5n);
 const cp=s.checkpoint(),restored=HostService.restore({registry,checkpoint:cp});
 assert.deepEqual(restored.poll({host:"a"}),s.poll({host:"a"}));
 const bad=decodeCheckpoint(encodeCheckpoint(cp));bad.leases=[];
 assert.throws(()=>HostService.restore({registry,checkpoint:bad}),/no matching active native lease/);
 const raw=HistoricalRun.restore({registry,checkpoint:cp.run});
 assert.throws(()=>new HostService({run:raw}),/no matching active native lease/);
 for(const x of [s,restored]){cmd(x,5,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(x)});settle(x);advance(x,10n)}
 assert.equal(encodeCheckpoint(restored.checkpoint()),encodeCheckpoint(s.checkpoint()));
});
test("delegated intermediate arrival preserves provider itinerary and ordinary next-edge execution",()=>{
 const {run,s}=fixture({destination:"c"}),p=active(s),g=grant(s,p);settle(s);advance(s,4n);
 const r=cmd(s,5,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(s)});
 assert.equal(r.complete,false);assert.equal(run.world.locate(0n).region,"b");settle(s);
 assert.equal(run.world.locate(0n).region,"lane.bc");
 advance(s,7n);assert.equal(run.world.locate(0n).region,"c");assert.equal(run.world.total,2n);
});

test("projection reanchor follows authoritative movement without creating an event and allows another edge grant",()=>{
 const {run,s}=fixture({destination:"c"}),p=active(s),g=grant(s,p);settle(s);advance(s,4n);
 cmd(s,5,{...p,kind:"traversalArrival",grantEvent:g.grantEvent,observed:observed(s)});settle(s);
 const before=encodeCheckpoint(run.checkpoint()),st=s.status(),entries=[{ordinal:p.ordinal,token:p.token,...native}];
 const rec=s.reconcileNative({host:"a",entries,expectedRevision:st.revision,expectedTime:st.time,expectedProjectionRevision:st.projectionRevision});
 assert.equal(rec.dispositions[0].action,"reanchor-required");
 assert.throws(()=>cmd(s,6,{...p,kind:"reanchor",observed:observed(s)}),/Confirmed native placement/);
 const ack=cmd(s,6,{...p,kind:"reanchor",observed:observed(s),confirmedPlacement:true});
 assert.equal(ack.lease.realization.anchor.region,"lane.bc");assert.equal(ack.lease.realization.anchorCurrent,true);
 assert.equal(encodeCheckpoint(run.checkpoint()),before);
 const second=cmd(s,7,{...p,kind:"traversalHandoff",observed:observed(s)}).grant;
 assert.equal(second.edge,"bc");settle(s);advance(s,7n);
 cmd(s,8,{...p,kind:"traversalArrival",grantEvent:second.grantEvent,observed:observed(s)});settle(s);
 assert.equal(run.world.locate(0n).region,"c");
 assert.equal(s.poll({host:"a"}).leases[0].realization.anchorCurrent,true);
});
test("checkpoint validates held evidence, missing grant, and the exact pending activation",()=>{
 const {s}=fixture(),p=active(s);grant(s,p);settle(s);
 const pending=s.checkpoint(),missing=decodeCheckpoint(encodeCheckpoint(pending));
 const scheduler=missing.run.simulation.scheduler;
 scheduler.explicit=scheduler.explicit.filter(x=>x.rule!=="scheduled.traversal"||x.key!=="one");
 assert.throws(()=>HostService.restore({registry,checkpoint:missing}),/handoff activation mismatch/);
 advance(s,5n);const held=s.checkpoint();
 const bad=decodeCheckpoint(encodeCheckpoint(held)),state=bad.run.simulation.scheduler.rules.find(x=>x.id==="scheduled.traversal").state.states.find(([key])=>key==="one")[1];
 delete state.handoff;
 assert.throws(()=>HostService.restore({registry,checkpoint:bad}),/Missing saved traversal handoff/);
 const badHold=decodeCheckpoint(encodeCheckpoint(held)),h=badHold.run.simulation.scheduler.rules.find(x=>x.id==="scheduled.traversal").state.states.find(([key])=>key==="one")[1];
 h.last=[h.handoff.grantEvent];
 assert.throws(()=>HostService.restore({registry,checkpoint:badHold}),/hold evidence mismatch/);
});
test("macro lifecycle remains authoritative and cannot be reconciled by changing the native anchor",()=>{
 const {s}=fixture({death:true}),p=active(s),g=grant(s,p);settle(s);advance(s,5n);
 assert.throws(()=>cmd(s,5,{...p,kind:"reanchor",observed:observed(s),confirmedPlacement:true}),/unchanged type and state/);
 cmd(s,5,{...p,kind:"traversalRelease",grantEvent:g.grantEvent});settle(s);
 assert.throws(()=>cmd(s,6,{...p,kind:"reanchor",observed:observed(s),confirmedPlacement:true}),/unchanged type and state/);
});

test("forked timeline retains unresolved physical commitments without access to live lease or future host input",()=>{
 const {run,s}=fixture(),p=active(s),g=grant(s,p);settle(s);
 const before=encodeCheckpoint(s.checkpoint()),child=run.fork({branch:"alternative",stages:[{id:"preview",at:8n,playable:true}],paged:true});
 child.advance();
 assert.equal(child.world.locate(0n).region,"lane.ab");assert.equal(child.world.time,8n);
 const holds=child.world.events().filter(e=>e.evidence?.traversalHandoff?.operation==="hold");
 assert.equal(holds.length,1);assert.equal(holds[0].evidence.traversalHandoff.grantEvent,g.grantEvent);
 assert.throws(()=>new HostService({run:child}),/no matching active native lease/);
 assert.equal(encodeCheckpoint(s.checkpoint()),before);
 assert.equal(run.world.time,1n);
});
