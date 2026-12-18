import test from "node:test";
import assert from "node:assert/strict";
import {verifyReadinessGraph} from "./work-readiness.mjs";
import {verifyCollectionGraph} from "./compensation-collection.mjs";
import {validateRemoteEarningsGraph} from "./work-earnings-journey.mjs";
import {verifyEarningsUse} from "./earnings-use.mjs";
import {nextProvisioningEncounter} from "./household-journeys.mjs";
import {runR4Reference,createR4Town,provisioningOpening,auditR4Town} from "./r4-autonomy.mjs";
test("R4 eight-day ordinary town preserves conservation and exact replay with combined objective policies",()=>{
 const progress=[],r=runR4Reference({scenario:"ordinary",days:8,onProgress:e=>progress.push(e)});
 assert.deepEqual(progress.map(e=>[e.phase,e.day]),[...Array.from({length:8},(_,i)=>["day",i+1]),["audit",8],["complete",8]]);
 assert.ok(progress.every(e=>e.scenario==="ordinary"&&e.days===8&&e.compare));
 assert.equal(r.summary.time,192n);assert.equal(r.daily.length,8);
 assert.ok(r.counts.workFlows>0&&r.counts.restCompletions>0);
 assert.equal(r.liveness.classification,"economic-activity-observed");
 assert.equal(r.liveness.food.consumed,r.summary.consumed);
});
test("R4 eight-day obstructed journey selects a substitute and preserves durable objective history across restores",()=>{
 const r=runR4Reference({scenario:"substitute",days:8});
 assert.equal(r.summary.time,192n);assert.ok(r.counts.obstructions>0&&r.counts.dispositions>0&&r.counts.journeyArrivals>=2);
 // Preserve the intentionally biased stress case as a visible negative control.
 assert.equal(r.liveness.classification,"economic-liveness-not-demonstrated");
 assert.ok(r.liveness.warnings.includes("no-production")&&r.liveness.warnings.includes("no-consumption"));
});

test("R4 mixed stress isolates the obstructed resident's high energy valuation while other residents sustain actual economic activity",()=>{
 const r=runR4Reference({scenario:"mixed",days:8});
 assert.equal(r.summary.time,192n);
 assert.ok(r.counts.obstructions>0&&r.counts.dispositions>0&&r.counts.journeyArrivals>=2);
 assert.equal(r.liveness.classification,"economic-activity-observed");
 assert.ok(r.summary.produced>0n&&r.summary.consumed>0n);
});

test("integrated provisioning comparison has identical opening reality and exact one-day continuation across restoration",()=>{
 const a=createR4Town({scenario:"provisioning"}),m=createR4Town({scenario:"provisioning-moderate"});
 provisioningOpening(a);provisioningOpening(m);
 assert.deepEqual(a.world.checkpoint(),m.world.checkpoint());
 for(const [scenario,t] of [["provisioning",a],["provisioning-moderate",m]]){
  const b=createR4Town({scenario,checkpoint:t.checkpoint()});
  t.scheduler.advance(12n);while(!b.scheduler.advance(12n,{budget:31}).complete){}
  assert.deepEqual(t.checkpoint(),b.checkpoint());
  const restored=createR4Town({scenario,checkpoint:b.checkpoint()});
  t.scheduler.advance(24n);while(!restored.scheduler.advance(24n,{budget:31}).complete){}
  assert.deepEqual(t.checkpoint(),restored.checkpoint());
  const before=t.checkpoint(),r=auditR4Town(t,{requireSelection:false});
  assert.deepEqual(auditR4Town(restored,{requireSelection:false}),r);assert.deepEqual(t.checkpoint(),before);
  assert.equal(r.provisioning.actors.length,4);assert.equal(r.provisioning.holdings.length,4);
  assert.ok(Object.values(r.summary.checks).every(Boolean));
  for(const p of r.provisioning.actors){assert.equal(p.presentDemand,p.consumed+p.shortfall);assert.ok(p.storageArrivals<=p.storageLegs);}
  for(const h of r.provisioning.holdings){assert.ok(h.collection>=0n&&h.heldByBuyer>=0n&&h.pantry>=0n);}
 }
});

test("work-return diagnostic comparison retains identical opening reality with separately pinned return forecast policy",()=>{
 const variants=["work-return-control","work-return-enabled"],a=variants.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:variants[1],checkpoint:a[0].checkpoint()}),/Incompatible/);
 for(const [i,t] of a.entries()){
  const scenario=variants[i],b=createR4Town({scenario,checkpoint:t.checkpoint()});
  t.scheduler.advance(24n);while(!b.scheduler.advance(24n,{budget:31}).complete){}
  assert.deepEqual(t.checkpoint(),b.checkpoint());
  const r=auditR4Town(t,{requireSelection:false});assert.deepEqual(auditR4Town(b,{requireSelection:false}),r);
  assert.ok(Object.values(r.summary.checks).every(Boolean));
  const workOffers=t.world.events().flatMap(e=>(e.evidence?.cognitiveChoice?.offers??[]).filter(o=>o.input?.context?.journey?.destination?.kind==="workplace"));
  assert.ok(workOffers.length);
  assert.equal(workOffers.some(o=>!!o.input.context.journey.activity?.homeRoute),i===1);
 }
});

test("shopping-window pair isolates flexible sampling in identical obligation-aware towns and restores both exactly",()=>{
 const scenarios=["shopping-window-control","shopping-window-enabled"],a=scenarios.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:scenarios[1],checkpoint:a[0].checkpoint()}),/Incompatible/);
 for(const [i,t] of a.entries()){
  const scenario=scenarios[i],b=createR4Town({scenario,checkpoint:t.checkpoint()}),shoppingWindow=i===1?4n:1n;
  for(const target of [12n,24n]){t.scheduler.advance(target);while(!b.scheduler.advance(target,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),b.checkpoint());}
  const r=auditR4Town(t,{requireSelection:false,shoppingWindow});assert.deepEqual(auditR4Town(b,{requireSelection:false,shoppingWindow}),r);
  assert.ok(Object.values(r.summary.checks).every(Boolean));
  assert.ok(r.shopping.actors.some(p=>p.anchor.offered>0||p.inside.offered>0));
  assert.equal(r.shopping.actors.some(p=>p.inside.offered>0),i===1);
  assert.equal(Object.values(r.shopping.duties).reduce((a,b)=>a+b,0),t.contracts.length);
 }
});

test("local provisioning continuation repairs the reproducible empty-return loop without tuning the integrated town",()=>{
 const scenarios=["provisioning-continuation-control","provisioning-continuation-enabled"],a=scenarios.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:scenarios[1],checkpoint:a[0].checkpoint()}),/Incompatible/);
 for(const [i,t] of a.entries()){
  const scenario=scenarios[i],b=createR4Town({scenario,checkpoint:t.checkpoint()});
  t.scheduler.advance(12n);while(!b.scheduler.advance(12n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),b.checkpoint());
  const restored=createR4Town({scenario,checkpoint:b.checkpoint()});
  t.scheduler.advance(24n);while(!restored.scheduler.advance(24n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),restored.checkpoint());
  const r=auditR4Town(t,{requireSelection:false,shoppingWindow:4n});assert.deepEqual(auditR4Town(restored,{requireSelection:false,shoppingWindow:4n}),r);
  assert.ok(Object.values(r.summary.checks).every(Boolean));
  assert.equal(r.summary.consumed,i===1?6n:0n);
  if(i===1)assert.ok(r.provisioning.actors.every(p=>p.checkout>0&&p.pickup>0&&p.deposit>0));
  else assert.ok(r.provisioning.actors.every(p=>p.checkout===0&&p.pickup===0&&p.deposit===0));
 }
});

test("route slack pair shares opening reality and pins directed calendar projections across historical replay",()=>{
 const variants=["route-slack-control","route-slack-enabled"],a=variants.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:variants[1],checkpoint:a[0].checkpoint()}),/Incompatible/);
 for(const [i,t] of a.entries()){
  const scenario=variants[i],b=createR4Town({scenario,checkpoint:t.checkpoint()});
  t.scheduler.advance(12n);while(!b.scheduler.advance(12n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),b.checkpoint());
  const restored=createR4Town({scenario,checkpoint:b.checkpoint()});
  t.scheduler.advance(24n);while(!restored.scheduler.advance(24n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),restored.checkpoint());
  const r=auditR4Town(t,{requireSelection:false,shoppingWindow:4n,routeSlack:true});assert.deepEqual(auditR4Town(restored,{requireSelection:false,shoppingWindow:4n,routeSlack:true}),r);
  assert.ok(Object.values(r.summary.checks).every(Boolean));
  const calendars=t.world.events().flatMap(e=>e.evidence?.cognitiveChoice?.input?.graph?.calendar??[]);
  assert.ok(calendars.length);assert.ok(calendars.every(c=>c.version===i+1));
  if(i===1){
   assert.ok(calendars.some(c=>c.windows.some(w=>Object.keys(w.travel).length)&&Object.keys(c.arrivals).length));
   assert.equal(r.routeSlack.decisions,calendars.length);
   assert.ok(r.routeSlack.compared>0&&r.routeSlack.scoreChanged>0);
   assert.ok(r.routeSlack.byKind["destination.workplace"].candidates>0);
  }else assert.equal(r.routeSlack.decisions,0);
 }
});

test("prospective local earnings use isolates wage-funded checkout and replays both identical openings",()=>{
 const variants=["earnings-use-control","earnings-use-enabled"],a=variants.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:variants[1],checkpoint:a[0].checkpoint()}),/Incompatible/);
 for(const [i,t] of a.entries()){
  const scenario=variants[i],b=createR4Town({scenario,checkpoint:t.checkpoint()});
  t.scheduler.advance(24n);while(!b.scheduler.advance(24n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),b.checkpoint());
  const restored=createR4Town({scenario,checkpoint:b.checkpoint()});
  t.scheduler.advance(48n);while(!restored.scheduler.advance(48n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),restored.checkpoint());
  const options={requireSelection:false,shoppingWindow:4n,routeSlack:true,earningsUse:true},r=auditR4Town(t,options);
  assert.deepEqual(auditR4Town(restored,options),r);
  assert.ok(Object.values(r.summary.checks).every(Boolean));
  assert.ok(r.earningsUse.localShiftOffers>0);
  assert.equal(r.earningsUse.wageFundedOffers>0,i===1);
  for(const e of t.world.events()){
   const d=e.evidence?.cognitiveChoice;
   for(const o of d?.offers??[]){
    const u=o.input?.context?.earningsUse;if(!u)continue;
    const g=d.input.graph,id=g.roots[o.id],pay=g.actions.find(a=>a.id===id+"-pay"),checkout=g.actions.find(a=>a.id===id+"-earnings-0");
    assert.ok(g.initial.cash<u.price*u.quantity&&g.initial.cash+pay.delta.cash>=u.price*u.quantity);
    assert.deepEqual(checkout.requires,[pay.id]);
    assert.equal(g.calendar.arrivals[id+"-earnings-2"],u.storageRoute.region);
    assert.ok(u.causes.every(c=>e.causes.includes(c)&&c<e.id));
    if(d.decision.selected===o.id)assert.equal(d.result.effect,null);
    const h=t.layout.homes.find(h=>h.actor===d.actor),contract=t.ledger.serviceContract(o.input.context.contract),
     employer=t.layout.employers.find(e=>e.id===contract.policy),job={firstAt:h.startAt+1n+employer.shift,workEvery:24n,payDelay:1n,commute:{shiftTicks:employer.shift}},
     binding={firstAt:h.startAt,departureEvery:24n,departureOffsets:[0n,10n,16n],departureWindowTicks:4n,stepTicks:1n,maxQuantity:2n},
     args={d,offer:o,job,contract,binding,quote:t.ledger.purchaseRoute(u.merchant,d.actor,"cash."+d.actor),home:h.home,leg:1n,shift:2n,duration:t.layout.duration,nextEncounter:nextProvisioningEncounter};
    assert.equal(verifyEarningsUse(t.world,args),true);
    const bad=structuredClone(args.offer);bad.input.context.earningsUse.merchantEvent=u.storageRoute.siteEvent;
    assert.throws(()=>verifyEarningsUse(t.world,{...args,offer:bad}),/Invalid ranked prospective/);
    const wrong=structuredClone(d);wrong.input.graph.actions.find(a=>a.id===checkout.id).delta.cargo++;
    assert.throws(()=>verifyEarningsUse(t.world,{...args,d:wrong}),/Invalid ranked local provisioning continuation/);
   }
  }
 }
});

test("remote earnings comparison admits a real workplace journey without committing its hypothetical spending",()=>{
 const variants=["remote-earnings-control","remote-earnings-enabled"],a=variants.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:variants[1],checkpoint:a[0].checkpoint()}),/Incompatible/);
 const results=[];
 for(const [i,t] of a.entries()){
  const scenario=variants[i],b=createR4Town({scenario,checkpoint:t.checkpoint()});
  t.scheduler.advance(12n);while(!b.scheduler.advance(12n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),b.checkpoint());
  const restored=createR4Town({scenario,checkpoint:b.checkpoint()});
  t.scheduler.advance(48n);while(!restored.scheduler.advance(48n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),restored.checkpoint());
  const opts={requireSelection:false,earningsUse:true,remoteEarnings:true,routeSlack:true,shoppingWindow:4n},r=auditR4Town(t,opts);
  assert.deepEqual(auditR4Town(restored,opts),r);assert.ok(Object.values(r.summary.checks).every(Boolean));
  results.push(r.remoteEarnings);
  for(const e of t.world.events()){
   const d=e.evidence?.cognitiveChoice;
   for(const o of d?.offers??[]){
    const u=o.input?.context?.journey?.activity?.earningsUse;if(!u)continue;
    assert.equal(validateRemoteEarningsGraph(t.world,{d,offer:o}),true);
    const id=d.input.graph.roots[o.id],g=d.input.graph,checkout=g.actions.find(x=>x.id===id+"-earnings-0"),direct=g.actions.find(x=>x.id===id+"-followup-0");
    if(direct)assert.equal(direct.exclusiveGroup,checkout.exclusiveGroup);
    assert.equal(g.calendar.arrivals[id+"-earnings-2"],u.storageRoute.region);
    const tampered=structuredClone(d);tampered.input.graph.actions.find(x=>x.id===checkout.id).delta.cargo++;
    assert.throws(()=>validateRemoteEarningsGraph(t.world,{d:tampered,offer:o}),/Invalid ranked remote earnings/);
    if(direct){
     const changed=structuredClone(d);delete changed.input.graph.actions.find(x=>x.id===direct.id).exclusiveGroup;
     assert.throws(()=>validateRemoteEarningsGraph(t.world,{d:changed,offer:o}),/Invalid ranked remote earnings/);
    }
    if(d.decision.selected===o.id){
     assert.equal(d.result.effect,null);
     // At a subsequent boundary the ordinarily admitted journey has an
     // authoritative movement, not a fictitious completed shift/purchase.
     if(e.at<48n)assert.ok(t.world.events().some(m=>m.movementId==="activity.destination-travel.v1"&&m.evidence.destinationTravel.decision===e.id));
    }
   }
  }
 }
 assert.equal(results[0].wageFundedOffers,0);assert.equal(results[0].eligible,0);
 assert.ok(results[1].wageFundedOffers>0&&results[1].spendingPath>0&&results[1].wageFundedSelected>0);
});

test("remote earnings across a recognized multileg approach replays the additional leg and both post-pay branches",()=>{
 const scenario="remote-earnings-enabled",t=createR4Town({scenario}),w=t.world,nav=t.agency.discovery,actor=0n,home="home-000",junction="journey-junction";
 provisioningOpening(t,{recognizeHome:true});
 const move=to=>w.transferEntity({ordinal:actor,to,reason:"Authored opening approach survey",expectedRevision:w.revision});
 const observe=(node,edge)=>{while(!nav.sync({budget:2048}).complete){};nav.observe({actor,node,edge,mode:"walk",expectedRevision:w.revision});};
 w.setCondition({region:home,id:"route-open",value:false,reason:"Authored opening route closure"});
 observe(home,"approach."+home);observe(home,"detour."+home);move(junction);observe(junction,"junction.market");move(home);
 const restored=createR4Town({scenario,checkpoint:t.checkpoint()});
 t.scheduler.advance(3n);while(!restored.scheduler.advance(3n,{budget:31}).complete){};assert.deepEqual(t.checkpoint(),restored.checkpoint());
 let found=0;
 for(const e of w.events()){
  const d=e.evidence?.cognitiveChoice;
  for(const o of d?.offers??[]){
   const j=o.input?.context?.journey;if(!j?.activity?.earningsUse||j.route.edges.length<2)continue;
   found++;assert.equal(validateRemoteEarningsGraph(w,{d,offer:o}),true);
   const g=d.input.graph,id=g.roots[o.id],remaining=g.actions.find(a=>a.id===id+"-remaining"),work=g.actions.find(a=>a.id===id+"-activity");
   assert.deepEqual(remaining.requires,[id]);assert.deepEqual(work.requires,[remaining.id]);assert.equal(d.input.limits.maxDepth,7);
   const changed=structuredClone(d);changed.input.graph.actions.find(a=>a.id===remaining.id).successBps=0;
   assert.throws(()=>validateRemoteEarningsGraph(w,{d:changed,offer:o}),/Invalid ranked remote earnings/);
  }
 }
 assert.ok(found>0);assert.deepEqual(auditR4Town(t,{requireSelection:false,remoteEarnings:true}),auditR4Town(restored,{requireSelection:false,remoteEarnings:true}));
});

test("arrival-scoped readiness independently competes with leaving and rest, and exactly restores the pending interval",()=>{
 const variants=["readiness-control","readiness-enabled"],a=variants.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:variants[1],checkpoint:a[0].checkpoint()}),/Incompatible|Missing saved rule/);
 const opts={requireSelection:false,earningsUse:true,remoteEarnings:true,routeSlack:true,shoppingWindow:4n,readiness:true};
 const control=a[0];control.scheduler.advance(48n);
 assert.equal(auditR4Town(control,opts).readiness.offered,0);
 const t=a[1],w=t.world,b=createR4Town({scenario:variants[1],checkpoint:t.checkpoint()});
 // Find an actual in-flight interval, then checkpoint it before its completion.
 let boundary=null;
 for(let tick=1n;tick<=48n;tick++){
  t.scheduler.advance(tick);while(!b.scheduler.advance(tick,{budget:31}).complete){}
  const event=w.events().find(e=>e.at===tick&&e.activityId==="employment.readiness-start.v1");
  if(event){boundary=tick;break;}
 }
 assert.ok(boundary!==null);assert.deepEqual(b.checkpoint(),t.checkpoint());
 const restored=createR4Town({scenario:variants[1],checkpoint:b.checkpoint()});
 t.scheduler.advance(72n);while(!restored.scheduler.advance(72n,{budget:31}).complete){}
 assert.deepEqual(t.checkpoint(),restored.checkpoint());
 const r=auditR4Town(t,opts);assert.deepEqual(auditR4Town(restored,opts),r);assert.ok(Object.values(r.summary.checks).every(Boolean));
 assert.ok(r.readiness.started>0&&r.readiness.finished>0&&r.readiness.restWithContinuationSelected>0);
 const rows=w.events();
 let checked=0,rest=0;
 for(const e of rows){
  if(e.activityId==="employment.readiness-finish.v1"){
   const start=rows[e.evidence.readiness.start-1];
   assert.equal(start.activityId,"employment.readiness-start.v1");assert.equal(e.at,start.at+1n);
   assert.deepEqual(e.causes,[start.id]);assert.equal(e.region,start.region);
  }
  const d=e.evidence?.cognitiveChoice;if(!d)continue;
  const source=d.offers.find(o=>o.input?.context?.kind==="workReadiness"),ready=source?.input.context.readiness;
  if(!ready)continue;
  for(const o of d.offers){
   const x=o.input,g=d.input.graph,id=g.roots[o.id];
   if(!g.actions.some(a=>a.id===id+"-ready-work"))continue;
   const h=t.layout.homes.find(h=>h.actor===d.actor),contract=t.ledger.serviceContract(ready.contract),
    employer=t.layout.employers.find(e=>e.id===contract.policy),job={firstAt:h.startAt+1n+employer.shift,workEvery:24n,payDelay:1n,commute:{shiftTicks:employer.shift}},
    u=ready.earningsUse,binding=u&&{firstAt:h.startAt,departureEvery:24n,departureOffsets:[0n,10n,16n],departureWindowTicks:4n,stepTicks:1n,maxQuantity:2n},
    args={d,offer:o,ready,job,contract,binding,quote:u&&t.ledger.purchaseRoute(u.merchant,d.actor,"cash."+d.actor),home:h.home,leg:1n,shift:2n,duration:t.layout.duration,nextEncounter:nextProvisioningEncounter};
   assert.equal(verifyReadinessGraph(w,args),true);
   const work=g.actions.find(a=>a.id===id+"-ready-work");
   assert.equal(BigInt(work.ticks)+d.at+x.duration,ready.paidAt);
   assert.deepEqual(work.requires,[id]);assert.ok(ready.causes.every(c=>e.causes.includes(c)&&c<e.id));
   const tampered=structuredClone(d);tampered.input.graph.actions.find(a=>a.id===work.id).delta.cash++;
   assert.throws(()=>verifyReadinessGraph(w,{...args,d:tampered}),/Invalid ranked workplace readiness/);
   if(x.context.kind==="rest")rest++;else assert.equal(x.duration,1n);
   if(d.decision.selected===o.id)assert.equal(d.result.effect,null);
   checked++;
  }
 }
 assert.ok(checked>0&&rest>0);
});

function collectionJob(t,contractId){
 const row=t.contracts.find(c=>c.id===contractId);if(!row)return null;
 const h=t.layout.homes.find(h=>h.actor===row.actor),e=t.layout.employers.find(e=>e.id===row.employer);
 return {id:String(row.actor)+"-"+e.id+(row.replaces===undefined?"":":"+row.id),contract:row.id,firstAt:h.startAt+1n+e.shift,workEvery:24n,payDelay:1n,retryEvery:24n,maxPayAttempts:4};
}
test("payment collection pair preserves opening reality, competes independently and restores an in-flight wait exactly",()=>{
 const variants=["payment-collection-control","payment-collection-enabled"],a=variants.map(scenario=>createR4Town({scenario}));
 for(const t of a)provisioningOpening(t,{recognizeHome:true});
 assert.deepEqual(a[0].world.checkpoint(),a[1].world.checkpoint());
 assert.throws(()=>createR4Town({scenario:variants[1],checkpoint:a[0].checkpoint()}),/Incompatible|Missing saved rule/);
 const opts={requireSelection:false,earningsUse:true,remoteEarnings:true,routeSlack:true,shoppingWindow:4n,readiness:true,collection:true};
 const control=a[0];control.scheduler.advance(78n);
 const cr=auditR4Town(control,opts);
 assert.equal(cr.collection.offered,0);assert.equal(cr.collection.started,0);
 const t=a[1],w=t.world,b=createR4Town({scenario:variants[1],checkpoint:t.checkpoint()});
 let boundary=null;
 for(let tick=1n;tick<=78n;tick++){
  t.scheduler.advance(tick);while(!b.scheduler.advance(tick,{budget:31}).complete){}
  if(w.events().find(e=>e.at===tick&&e.activityId==="employment.compensation-wait-start.v1")){boundary=tick;break;}
 }
 assert.ok(boundary!==null);assert.deepEqual(b.checkpoint(),t.checkpoint());
 const forged=structuredClone(t.checkpoint()),rule=forged.scheduler.rules.find(r=>r.id==="employment.collection");
 assert.ok(rule?.state?.credits?.length>0);
 rule.state.credits[0].workEvent+=1;
 assert.throws(()=>createR4Town({scenario:variants[1],checkpoint:forged}),/Invalid compensation recognition|Invalid credited/);
 const restored=createR4Town({scenario:variants[1],checkpoint:b.checkpoint()});
 const target=boundary+24n;
 t.scheduler.advance(target);while(!restored.scheduler.advance(target,{budget:31}).complete){}
 assert.deepEqual(t.checkpoint(),restored.checkpoint());
 const r=auditR4Town(t,opts);assert.deepEqual(auditR4Town(restored,opts),r);assert.ok(Object.values(r.summary.checks).every(Boolean));
 assert.ok(r.collection.offered>0&&r.collection.eligible>0&&r.collection.selected>0);
 assert.ok(Object.keys(r.collection.outcomes).length>0,"attempt outcomes are recorded in the journal");
 assert.equal(r.collection.started,r.collection.selected);assert.equal(r.collection.finished,r.collection.started);
 // Presence and collection are behavioral coverage; aggregate paid/outstanding
 // improvement is an emergent economic outcome, not a general invariant.
 const rows=w.events();
 // Each wait interval is one completed voluntary presence step; no wage is forced.
 for(const e of rows.filter(e=>e.activityId==="employment.compensation-wait-start.v1")){
  const d=e.evidence.collection;assert.ok(d.decision<e.id);assert.equal(e.at+1n,d.due);
  assert.ok(d.obligations.length>0&&d.obligations.every(o=>o.workEvent<d.decision&&o.amount>0n));assert.equal(e.causes.includes(d.decision),true);
 }
 for(const e of rows.filter(e=>e.activityId==="employment.compensation-wait-finish.v1")){
  const s=rows[e.evidence.collection.start-1];
  assert.equal(s.activityId,"employment.compensation-wait-start.v1");assert.equal(e.at,s.at+1n);assert.deepEqual(e.causes,[s.id]);assert.equal(e.region,s.region);
 }
 // Replay-verifiable recognition and rejection of tampered or guaranteed forecasts.
 let checked=0;
 for(const e of rows){
  const d=e.evidence?.cognitiveChoice;if(!d)continue;
  for(const o of d.offers){
   if(o.input?.context?.kind!=="compensationCollection")continue;
   const col=o.input.context.collection,args={d,offer:o,collection:col,ledger:t.ledger,jobForContract:id=>collectionJob(t,id),home:t.layout.homes.find(h=>h.actor===d.actor).home,leg:1n,duration:t.layout.duration};
   assert.equal(verifyCollectionGraph(w,args),true);
   if(col.homeRoute)assert.throws(()=>verifyCollectionGraph(w,{...args,home:"home-invalid"}),/Invalid ranked compensation collection/);
   const changed=structuredClone(d),pay=changed.input.graph.actions.find(a=>a.id===changed.input.graph.roots[o.id]+"-collect-pay");
   pay.successBps=10000;assert.throws(()=>verifyCollectionGraph(w,{...args,d:changed}),/Invalid ranked compensation collection/);
   const bad=structuredClone(o);bad.input.context.collection.amount+=1n;
   assert.throws(()=>verifyCollectionGraph(w,{...args,offer:bad}),/Invalid ranked compensation collection/);
   checked++;
  }
 }
 assert.ok(checked>0);
 // Neither waiting nor withdrawal duplicates or double-settles an earned obligation.
 const payroll=rows.filter(e=>e.interactionId==="economy.repayment.v1"&&e.evidence.outcome==="settled"&&!e.evidence.request.id.startsWith("recurring:"));
 assert.equal(new Set(payroll.map(e=>e.evidence.request.id)).size,payroll.length);
 assert.ok(!rows.some(e=>e.activityId?.startsWith("employment.compensation-wait")&&e.interactionId));
});
test("compensation collection cannot act before recognized work and a completed wait cannot force settlement",()=>{
 const t=createR4Town({scenario:"payment-collection-enabled"}),w=t.world;
 provisioningOpening(t,{recognizeHome:true});
 t.scheduler.advance(4n);
 assert.equal(w.events().filter(e=>e.flowId?.startsWith("town.production.")).length,0);
 assert.equal(w.events().filter(e=>e.activityId==="employment.compensation-wait-start.v1").length,0);
 let start=null,boundary=null;
 for(let tick=5n;tick<=78n;tick++){
  t.scheduler.advance(tick);
  start=w.events().find(e=>e.at===tick&&e.activityId==="employment.compensation-wait-start.v1");
  if(start){boundary=tick;break;}
 }
 assert.ok(start);assert.equal(start.at,boundary);
 const d=start.evidence.collection,first=d.obligations[0];
 assert.ok(first.workEvent<d.decision&&d.decision<start.id);
 assert.ok(Object.values(auditR4Town(t,{requireSelection:false}).summary.checks).every(Boolean));
 // The debtor leaves before the scheduled payment boundary. The resident's
 // presence interval still ends honestly, but the ledger retains the debt.
 const contract=t.ledger.serviceContract(first.contract),employer=t.layout.employers.find(e=>e.id===contract.policy);
 const person=w.locate(employer.actor),away=t.layout.homes.find(h=>h.actor!==start.evidence.collection.actor).home;
 w.transferEntity({ordinal:employer.actor,to:away,reason:"Withheld negative-control employer presence",expectedRevision:w.revision});
 t.scheduler.advance(boundary+1n);
 const rows=w.events();
 assert.ok(rows.some(e=>e.at===boundary+1n&&e.activityId==="employment.compensation-wait-finish.v1"));
 assert.equal(t.ledger.obligation(first.obligation).status,"outstanding");
 assert.ok(t.ledger.obligation(first.obligation).remaining>0n);
 assert.ok(!rows.some(e=>e.interactionId==="economy.repayment.v1"&&e.evidence.request.id===first.obligation));
});
