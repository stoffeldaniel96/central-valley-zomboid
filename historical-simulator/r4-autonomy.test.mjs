import test from "node:test";
import assert from "node:assert/strict";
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
