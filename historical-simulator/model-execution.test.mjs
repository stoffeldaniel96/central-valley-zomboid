import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {ActivationScheduler} from "./activation.mjs";
import {compileModels,ruleId} from "./model-execution.mjs";
const cap=(id,binding,regions,kind="condition",unit="boolean")=>({id,version:1,kind,unit,binding,regions});
const req=({id,version,kind,unit})=>({id,version,kind,unit});
const pred=(id,c,extra={})=>({id,capability:c.id,channel:"pressure",lower:1,scale:1,above:0,...extra});
function profile(regions=["east","west"]){
 const stock=cap("economy.food","food",regions,"resource","lot"),route=cap("transport.open","route-open",regions),short=cap("economy.shortage","shortage",regions),alert=cap("health.access-pressure","alert",regions);
 const shortage={id:"economy",version:1,requires:[req(stock)],provides:[short],rules:[{id:"shortage",output:short.id,combine:"all",when:[pred("food-deficit",stock,{reference:"10",above:0.5})]}]};
 const health={id:"health",version:1,requires:[req(route),req(short)],provides:[alert],rules:[{id:"alert",output:alert.id,combine:"all",when:[pred("food-shortage",short,{lower:0,upper:0}),pred("route-closed",route)]}]};
 return {version:1,external:[stock,route],models:[health,shortage]};
}
function fixture(regions=["east","west"],{amount=10n}={}){
 const w=new MacroWorld({id:"model-fixture",count:BigInt(regions.length)});
 w.partition("world",regions.map(id=>({id,count:1n})));
 for(const region of regions){
  w.defineResource({region,id:"food",unit:"lot",amount});w.defineResource({region,id:"spent",unit:"lot",amount:0n});
  for(const [id,value] of [["route-open",true],["shortage",false],["alert",false]])w.defineCondition({region,id,value});
 }
 return w;
}
function attach(w,p=profile()){const scheduler=new ActivationScheduler({world:w}),plan=compileModels(p),runtime=plan.install(scheduler);return {w,scheduler,plan,runtime}}
function useFood(w,region,amount){return w.commitResourceFlow({expectedRevision:w.revision,flowId:"fixture-use",kind:"production",inputs:[{region,id:"food",unit:"lot",amount}],outputs:[{region,id:"spent",unit:"lot",amount}],reason:"Fixture stock transformation"})}
function close(w,region){return w.setCondition({region,id:"route-open",value:false,reason:"Fixture route closure"})}
test("compiled regional capabilities propagate real stock and condition causes in dependency order",()=>{
 const {w,scheduler,plan,runtime}=attach(fixture());assert.deepEqual(plan.order(),["economy","health"]);
 scheduler.advance(0n);assert.equal(w.eventCount,0);
 const a=useFood(w,"east",6n),b=close(w,"east"),r=scheduler.advance(0n);
 assert.equal(r.complete,true);assert.equal(w.condition("east","shortage").value,true);assert.equal(w.condition("east","alert").value,true);
 assert.equal(w.condition("west","alert").value,false);assert.equal(w.resource("east","food").amount,4n);assert.equal(w.total,2n);
 const [,,s,h]=w.events();assert.deepEqual(s.causes,[a.id]);assert.deepEqual(h.causes,[b.id,s.id]);assert.equal(h.evidence.model,"health");
 assert.equal(s.evidence.inputs[0].amount,"4");assert.equal(s.evidence.inputs[0].lastEvent,a.id);
 const before=w.checkpoint(),stats=runtime.stats();const p=runtime.inspect({model:"economy",rule:"shortage",region:"east"});assert.equal(p.desired,true);assert.deepEqual(w.checkpoint(),before);assert.deepEqual(runtime.stats(),stats);
 w.setCondition({region:"east",id:"route-open",value:true,reason:"Fixture route restored"});scheduler.advance(0n);assert.equal(w.condition("east","alert").value,false);
});
test("one regional change does not scan all bound slots or enumerate identities",()=>{
 const regions=Array.from({length:500},(_,i)=>"r"+i),{w,scheduler,runtime}=attach(fixture(regions),profile(regions));
 scheduler.advance(0n);assert.equal(runtime.stats().regionalEvaluations,1000);
 const before=runtime.stats().regionalEvaluations;close(w,"r12");scheduler.advance(0n);
 assert.equal(runtime.stats().regionalEvaluations-before,2);assert.equal(w.eventCount,1);assert.equal(runtime.stats().slots,1000);
 scheduler.advance(100n);assert.equal(runtime.stats().regionalEvaluations-before,2);
});
test("bounded activation and exact checkpoint continuation match uninterrupted execution",()=>{
 const a=attach(fixture()),b=attach(fixture());
 for(const {w,scheduler} of [a,b]){scheduler.advance(0n);useFood(w,"east",6n);close(w,"east");useFood(w,"west",7n);close(w,"west")}
 a.scheduler.advance(10n);
 const partial=b.scheduler.advance(10n,{budget:1});assert.equal(partial.complete,false);
 const world=b.w.checkpoint(),saved=b.scheduler.checkpoint();
 const c=attach(MacroWorld.fromCheckpoint(world));c.scheduler.restoreCheckpoint(saved);
 let r;for(let i=0;i<100;i++){r=c.scheduler.advance(10n,{budget:1});if(r.complete)break}
 assert.equal(r.complete,true);assert.deepEqual(c.w.checkpoint(),a.w.checkpoint());assert.deepEqual(c.scheduler.checkpoint(),a.scheduler.checkpoint());
});
test("model ordering and semantic profile canonicalization are stable; changed configuration rejects restore",()=>{
 const p=profile(),q=structuredClone(p);q.models.reverse();q.external.reverse();q.models[1].requires.reverse();q.models[1].rules[0].when.reverse();for(const c of [...q.external,...q.models.flatMap(m=>m.provides)])c.regions.reverse();
 assert.deepEqual(compileModels(p).definition(),compileModels(q).definition());
 const a=attach(fixture(),p);a.scheduler.advance(0n);const world=a.w.checkpoint(),saved=a.scheduler.checkpoint();
 attach(MacroWorld.fromCheckpoint(world),q).scheduler.restoreCheckpoint(saved);
 for(const mutate of [x=>x.models[0].version++,x=>x.models[1].rules[0].when[0].above=0.6]){
  const changed=structuredClone(p);mutate(changed);const b=attach(MacroWorld.fromCheckpoint(world),changed);assert.throws(()=>b.scheduler.restoreCheckpoint(saved),/Incompatible compiled model checkpoint/);
 }
 const bad=structuredClone(saved);bad.rules.find(r=>r.id===ruleId).state.cursor--;assert.throws(()=>attach(MacroWorld.fromCheckpoint(world),p).scheduler.restoreCheckpoint(bad),/Incompatible compiled model checkpoint/);
});
test("invalid dependencies, duplicate writers, unknown expressions and mismatched units fail closed",()=>{
 const invalid=[
  [p=>p.models[0].requires[0].version++,/incompatible capability/],
  [p=>p.models[0].requires[0].unit="lot",/incompatible capability/],
  [p=>p.models[0].requires[0].id="missing",/incompatible capability/],
  [p=>p.external.push(structuredClone(p.external[0])),/Duplicate capability/],
  [p=>p.external.push({...p.external[0],id:"alias"}),/Duplicate capability binding/],
  [p=>p.models[1].rules.push({...p.models[1].rules[0],id:"another"}),/duplicate rule output/],
  [p=>p.models[1].rules[0].when[0].capability="transport.open",/Undeclared force capability/],
  [p=>p.models[1].rules[0].when[0].code="arbitrary()",/Invalid force predicate/],
  [p=>p.models[1].rules[0].when[0].reference="0",/Invalid positive reference/],
  [p=>p.external[0].regions=["east"],/scope mismatch/],
  [p=>p.models[1].requires.push(req(p.models[0].provides[0])),/dependency cycle/],
  [p=>p.models[1].rules[0].when.push({...p.models[1].rules[0].when[0],id:"other",reference:"9"}),/Inconsistent capability normalization/],
 ];
 for(const [mutate,re] of invalid){const p=profile();mutate(p);assert.throws(()=>compileModels(p),re)}
 const p=profile();p.external[0].binding="spent";p.external[0].unit="wrong";p.models[1].requires[0].unit="wrong";
 const w=fixture(),scheduler=new ActivationScheduler({world:w});assert.throws(()=>compileModels(p).install(scheduler),/incompatible resource capability/);assert.equal(scheduler.checkpoint().rules.length,0);
});
test("boolean combinations and exact bounded quantity normalization",()=>{
 const p=profile(),r=p.models[0].rules[0];r.combine="any";
 const a=attach(fixture(["east","west"],{amount:10n**30n}),p);a.scheduler.advance(0n);
 assert.equal(a.runtime.inspect({model:"economy",rule:"shortage",region:"east"}).inputs[0].ratio,1);
 close(a.w,"east");a.scheduler.advance(0n);assert.equal(a.w.condition("east","alert").value,true);assert.equal(a.w.condition("east","shortage").value,false);
});

const temporalOperator=(id,rate)=>({version:1,id,unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"linear",rate:String(rate)});
function temporalPredicate(id,source,rate,threshold,{relation="gte",trueInitial="0",falseInitial="0",falseRate=0}={}){
 return {kind:"temporal",id,capability:source,onTrue:{operator:temporalOperator(id+"-true",rate),initial:trueInitial},onFalse:{operator:temporalOperator(id+"-false",falseRate),initial:falseInitial},threshold:String(threshold),relation};
}
function timedProfile(){
 const regions=["east","west"],route=cap("transport.open","route-open",regions),alert=cap("health.access-pressure","alert",regions);
 return {version:1,external:[route],models:[{id:"health",version:1,requires:[req(route)],provides:[alert],rules:[{id:"duration",output:alert.id,combine:"all",when:[temporalPredicate("closure-duration",route.id,0,600000,{falseRate:120000})]}]}]};
}
test("condition-anchored trajectory schedules exact wakeup without tick polling and records causal source",()=>{
 const {w,scheduler,runtime}=attach(fixture(),timedProfile());scheduler.advance(0n);
 scheduler.advance(1000000000n);assert.equal(runtime.stats().regionalEvaluations,2);
 const c=close(w,"east"),next=scheduler.next();assert.equal(next.at,1000000005n);assert.equal(runtime.stats().regionalEvaluations,3);
 scheduler.advance(1000000004n);assert.equal(w.condition("east","alert").value,false);
 scheduler.advance(1000000005n);assert.equal(w.condition("east","alert").value,true);assert.equal(w.condition("west","alert").value,false);
 const e=w.events().at(-1);assert.deepEqual(e.causes,[c.id]);assert.equal(e.evidence.temporal[0].value,"600000");assert.equal(e.evidence.temporal[0].anchor.at,"1000000000");assert.equal(runtime.stats().commits,1);
});
test("future temporal deadline cancels on source reversal and survives exact checkpoint continuation",()=>{
 const a=attach(fixture(),timedProfile());a.scheduler.advance(0n);close(a.w,"east");a.scheduler.advance(2n);
 const saved=a.scheduler.checkpoint(),world=a.w.checkpoint();assert.equal(saved.rules.find(x=>x.id===ruleId).planned[0].at,5n);
 const b=attach(MacroWorld.fromCheckpoint(world),timedProfile());b.scheduler.restoreCheckpoint(saved);a.scheduler.advance(10n);b.scheduler.advance(10n,{budget:100});assert.deepEqual(b.w.checkpoint(),a.w.checkpoint());assert.deepEqual(b.scheduler.checkpoint(),a.scheduler.checkpoint());
 const c=attach(MacroWorld.fromCheckpoint(world),timedProfile());c.scheduler.restoreCheckpoint(saved);
 c.w.setCondition({region:"east",id:"route-open",value:true,reason:"Early reopening"});assert.equal(c.scheduler.next(),null);c.scheduler.advance(10n);assert.equal(c.w.condition("east","alert").value,false);assert.equal(c.w.events().length,2);
});
test("combined temporal predicates skip irrelevant crossings and batch simultaneous flips",()=>{
 const p=timedProfile(),r=p.models[0].rules[0];r.when.push(temporalPredicate("second",p.external[0].id,0,800000,{falseRate:100000}));
 const a=attach(fixture(),p);a.scheduler.advance(0n);close(a.w,"east");assert.equal(a.scheduler.next().at,8n);a.scheduler.advance(7n);assert.equal(a.runtime.stats().executionEvaluations,0);a.scheduler.advance(8n);assert.equal(a.w.condition("east","alert").value,true);
 const q=timedProfile(),rule=q.models[0].rules[0];rule.combine="any";rule.when.push(temporalPredicate("inverse",q.external[0].id,0,600000,{relation:"lt",falseRate:120000}));
 const b=attach(fixture(),q);b.scheduler.advance(0n);assert.equal(b.w.condition("east","alert").value,true);close(b.w,"east");assert.equal(b.scheduler.next(),null);b.scheduler.advance(100n);assert.equal(b.w.condition("east","alert").value,true);assert.equal(b.runtime.stats().commits,2);
});
test("temporal predicates validate units, scope and data-only operator definitions",()=>{
 for(const change of [
  x=>x.models[0].rules[0].when[0].onFalse.operator.timeUnit="hour",
  x=>x.models[0].rules[0].when[0].onTrue.operator.unit="other",
  x=>x.models[0].rules[0].when[0].onFalse.initial="1000001",
  x=>x.models[0].rules[0].when[0].threshold="1.5",
  x=>x.models[0].rules[0].when[0].relation="unknown"
 ]){const p=timedProfile();change(p);assert.throws(()=>compileModels(p))}
});

test("mixed force and relaxing temporal predicates deactivate at an analytic deadline",()=>{
 const p=timedProfile(),route=p.external[0],stock=cap("economy.food","food",route.regions,"resource","lot");
 p.external.push(stock);p.models[0].requires.push(req(stock));
 const rule=p.models[0].rules[0],t=rule.when[0];t.relation="gte";t.threshold="400000";
 t.onFalse={initial:"800000",operator:{version:1,id:"recovery",unit:"micro-ratio",timeUnit:"tick",min:"0",max:"1000000",kind:"relax",baseline:"0",halfLife:"4"}};
 rule.when.push(pred("stock-deficit",stock,{reference:"10",above:0.5}));
 const a=attach(fixture(),p);a.scheduler.advance(0n);useFood(a.w,"east",6n);close(a.w,"east");a.scheduler.advance(0n);
 assert.equal(a.w.condition("east","alert").value,true);assert.equal(a.scheduler.next().at,5n);
 a.scheduler.advance(4n);assert.equal(a.w.condition("east","alert").value,true);a.scheduler.advance(5n);assert.equal(a.w.condition("east","alert").value,false);
 assert.equal(a.scheduler.next(),null);assert.equal(a.runtime.stats().commits,2);
 const events=a.w.events();assert.deepEqual(events.at(-1).causes,[1,2,3]);assert.equal(events.at(-1).evidence.temporal[0].value,"350000");
});
