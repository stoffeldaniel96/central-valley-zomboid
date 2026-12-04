import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {createBindingRegistry,compileBoundSchedule} from "./model-bindings.mjs";
import {createTown,townSummary} from "./heterogeneous-town.mjs";

function fixture({world= new MacroWorld({id:"binding-test",count:1n}),seed=true,threshold=3n}={}){
 if(seed)world.defineCondition({region:"world",id:"ready",value:false});
 const scheduler=new ActivationScheduler({world}),registry=createBindingRegistry();
 registry.register({id:"math.compare",version:1,kind:"operator",authority:"scalar.math",inputs:{x:"quantity",limit:"quantity"},outputs:{pass:"boolean"},run:({x,limit})=>({pass:x>=limit})});
 registry.register({id:"condition.enable",version:1,kind:"effect",authority:"MacroWorld",inputs:{region:"id"},run:({region},{expectedRevision})=>{
  assert.equal(expectedRevision,world.revision);if(!world.condition(region,"ready").value)world.setCondition({region,id:"ready",value:true,reason:"Bound condition activation"});
 }});
 registry.seal();
 const raw={version:1,id:"bound.fixture",inputs:{x:"quantity",limit:"quantity",region:"id"},operators:[{id:"compare",binding:{id:"math.compare",version:1},args:{x:"x",limit:"limit"}}],guard:"compare.pass",effect:{binding:{id:"condition.enable",version:1},args:{region:"region"}},tasks:[{key:"skip",firstAt:1n,every:null,priority:0,inputs:{x:1n,limit:threshold,region:"world"}},{key:"run",firstAt:4n,every:5n,priority:0,inputs:{x:5n,limit:threshold,region:"world"}}]};
 const plan=compileBoundSchedule(raw,registry),runtime=plan.install(scheduler,{seed});return {world,scheduler,runtime,raw,registry};
}
test("typed operator result gates authoritative effect; cadence skips idle ticks",()=>{
 const a=fixture();a.scheduler.advance(1n);assert.equal(a.world.eventCount,0);assert.equal(a.runtime.stats().skipped,1);
 a.scheduler.advance(3n);assert.equal(a.runtime.stats().activations,1);
 a.scheduler.advance(4n);assert.equal(a.world.eventCount,1);assert.equal(a.world.condition("world","ready").value,true);
 a.scheduler.advance(9n);assert.equal(a.world.eventCount,1);assert.deepEqual(a.runtime.stats(),{activations:3,operators:3,effects:2,skipped:1,tasks:2});
});
test("reject incompatible types, forward references, unregistered versions, duplicate symbols and unsealed registry",()=>{
 const a=fixture(),compile=raw=>compileBoundSchedule(raw,a.registry);
 assert.throws(()=>compile({...a.raw,guard:"x"}),/guard/);
 assert.throws(()=>compile({...a.raw,effect:{...a.raw.effect,args:{region:"x"}}}),/incompatible argument/);
 assert.throws(()=>compile({...a.raw,operators:[{...a.raw.operators[0],args:{x:"compare.pass",limit:"limit"}}]}),/incompatible argument/);
 assert.throws(()=>compile({...a.raw,effect:{...a.raw.effect,binding:{id:"condition.enable",version:2}}}),/incompatible effect/);
 assert.throws(()=>compile({...a.raw,tasks:[...a.raw.tasks,a.raw.tasks[0]]}),/schedule task/);
 assert.throws(()=>compile({...a.raw,tasks:[{...a.raw.tasks[0],inputs:{x:"1",limit:3n,region:"world"}}]}),/typed value/);
 assert.throws(()=>compileBoundSchedule(a.raw,createBindingRegistry()),/Seal/);
 assert.throws(()=>a.registry.register({id:"extra",version:1,kind:"effect",authority:"x",inputs:{},run:()=>{}}),/registration/);
});
test("operator output validation fails before effect admission",()=>{
 const world=new MacroWorld({id:"invalid-output",count:1n}),scheduler=new ActivationScheduler({world}),r=createBindingRegistry();let effects=0;
 r.register({id:"bad",version:1,kind:"operator",authority:"test",inputs:{},outputs:{n:"quantity"},run:()=>({n:-1n})});
 r.register({id:"effect",version:1,kind:"effect",authority:"test",inputs:{n:"quantity"},run:()=>{effects++}});r.seal();
 compileBoundSchedule({version:1,id:"invalid",inputs:{},operators:[{id:"op",binding:{id:"bad",version:1},args:{}}],effect:{binding:{id:"effect",version:1},args:{n:"op.n"}},tasks:[{key:"x",firstAt:0n,every:null,priority:0,inputs:{}}]},r).install(scheduler);
 assert.throws(()=>scheduler.advance(0n),/typed value/);assert.equal(effects,0);assert.equal(world.eventCount,0);
});
test("compiled checkpoint continuation and typed profile mismatch",()=>{
 const a=fixture();a.scheduler.advance(5n);const cp=a.scheduler.checkpoint(),w=a.world.checkpoint();
 const b=fixture({world:MacroWorld.fromCheckpoint(w),seed:false});b.scheduler.restoreCheckpoint(cp);
 a.scheduler.advance(24n);b.scheduler.advance(24n,{budget:100});assert.deepEqual(b.world.checkpoint(),a.world.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
 const changed=fixture({world:MacroWorld.fromCheckpoint(w),seed:false,threshold:4n});assert.throws(()=>changed.scheduler.restoreCheckpoint(cp),/Incompatible bound schedule checkpoint/);
});
test("compiled town consumption preserves complete legacy world history under ordinary and disrupted runs",()=>{
 const controls={households:4,days:4,connected:true,freight:true,financial:true};
 const a=createTown({controls}),b=createTown({controls,consumptionExecution:"compiled"});
 for(const p of [a,b]){p.scheduler.advance(24n);p.world.setCondition({region:"crossing",id:"open",value:false,reason:"Parity corridor closure"});p.scheduler.advance(72n);p.world.setCondition({region:"crossing",id:"open",value:true,reason:"Parity corridor restoration"});p.scheduler.advance(96n)}
 assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(townSummary(a),townSummary(b));assert.ok(Object.values(townSummary(b).checks).every(Boolean));
 assert.ok(b.world.events().some(e=>e.interactionId==="household.consumption.v1"));assert.ok(b.world.events().some(e=>e.activityId==="household.provisioning-shortfall.v1"));
});
test("compiled town checkpoint restores exact continuation under partitioned scheduler budgets",()=>{
 const controls={households:4,days:4,connected:true,freight:true,financial:true},a=createTown({controls,consumptionExecution:"compiled"});
 a.scheduler.advance(35n);const cp=a.checkpoint();assert.equal(cp.consumptionExecution,"compiled");
 assert.throws(()=>createTown({checkpoint:cp,consumptionExecution:"legacy"}),/Incompatible town/);
 const b=createTown({checkpoint:cp});a.scheduler.advance(96n);
 let done=false;for(let i=0;i<10000&&!done;i++)done=b.scheduler.advance(96n,{budget:7}).complete;assert.ok(done);
 assert.deepEqual(a.checkpoint(),b.checkpoint());assert.deepEqual(townSummary(a),townSummary(b));
});

test("typed live measurement and pure arithmetic feed an existing conserved resource effect",()=>{
 const world=new MacroWorld({id:"bound-stock",count:1n});world.defineResource({region:"world",id:"raw",unit:"lot",amount:5n});world.defineResource({region:"world",id:"finished",unit:"lot",amount:0n});
 const scheduler=new ActivationScheduler({world}),r=createBindingRegistry();
 r.register({id:"stock.read",version:1,kind:"reader",authority:"MacroWorld",inputs:{region:"id"},outputs:{available:"quantity"},run:({region},{expectedRevision})=>{
  assert.equal(world.revision,expectedRevision);return {available:world.resource(region,"raw").amount};
 }});
 r.register({id:"stock.limit",version:1,kind:"operator",authority:"scalar.math",inputs:{available:"quantity",limit:"quantity"},outputs:{amount:"quantity",positive:"boolean"},run:({available,limit})=>({amount:available<limit?available:limit,positive:available>0n&&limit>0n})});
 r.register({id:"stock.convert",version:1,kind:"effect",authority:"MacroWorld",inputs:{region:"id",amount:"quantity"},run:({region,amount},{expectedRevision})=>world.commitResourceFlow({expectedRevision,flowId:"bound-stock-conversion",kind:"production",inputs:[{region,id:"raw",unit:"lot",amount}],outputs:[{region,id:"finished",unit:"lot",amount}],reason:"Bound finite conversion"})});r.seal();
 const raw={version:1,id:"stock",inputs:{region:"id",limit:"quantity"},operators:[{id:"read",kind:"reader",binding:{id:"stock.read",version:1},args:{region:"region"}},{id:"limit",binding:{id:"stock.limit",version:1},args:{available:"read.available",limit:"limit"}}],guard:"limit.positive",effect:{binding:{id:"stock.convert",version:1},args:{region:"region",amount:"limit.amount"}},tasks:[{key:"world",firstAt:1n,every:2n,priority:0,inputs:{region:"world",limit:3n}}]};
 const runtime=compileBoundSchedule(raw,r).install(scheduler);scheduler.advance(5n);
 assert.equal(world.resource("world","raw").amount,0n);assert.equal(world.resource("world","finished").amount,5n);assert.equal(world.eventCount,2);assert.deepEqual(world.events()[1].causes,[1]);assert.equal(runtime.stats().skipped,1);
 const bad=structuredClone(raw);bad.operators[0].kind="operator";assert.throws(()=>compileBoundSchedule(bad,r),/incompatible operator/);
});
test("uninterrupted compiled consumption exactly preserves ordinary town outcomes",()=>{
 const controls={households:8,days:4,connected:true,freight:true,financial:true},a=createTown({controls}),b=createTown({controls,consumptionExecution:"compiled"});
 a.scheduler.advance(96n);b.scheduler.advance(96n);assert.deepEqual(a.world.checkpoint(),b.world.checkpoint());assert.deepEqual(townSummary(a),townSummary(b));assert.ok(Object.values(townSummary(b).checks).every(Boolean));
});
