import test from "node:test";
import assert from "node:assert/strict";
import {MacroWorld} from "./macro-world.mjs";
import {TypedMemory} from "./typed-memory.mjs";
import {propertyAssessments} from "./actor-property-deltas.mjs";

const actor=0n, id="test.pack-weight", subject="pack.1";
const binding={id,version:1,configuration:{},policy:{type:"measurement",unit:"g"},
  read(w,{event}) {
    if (event.activityId !== "test.impression" || event.assessment) throw Error("Invalid impression");
    return event.evidence.impression;
  }};
function fixture(world=new MacroWorld({id:"delta",count:2n,initialState:"susceptible"})) {
  const assessment=propertyAssessments(world,binding);
  const memory=new TypedMemory({world,bindings:[assessment.memoryBinding()],halfLife:10n});
  const cur=()=>({actor,expectedRevision:world.revision});
  const sync=()=>{while(!memory.sync({budget:1}).complete){}};
  function sense(overrides={},who=actor) {
    const impression={subject,source:"sensed",confidence:800000n,observedAt:world.time,
      change:{code:"suspected",magnitude:"noticeable"},...overrides};
    if (Object.hasOwn(impression,"value")) delete impression.change;
    return world.recordParticipation({expectedRevision:world.revision,activityId:"test.impression",
      template:"human",state:"susceptible",region:"world",ranges:[{start:who,end:who+1n}],
      reason:"Test pack impression",evidence:{impression}});
  }
  function weigh(value,observedAt) {
    return sense({source:"observed",value,unit:"g",precision:"exact",observedAt});
  }
  return {world,assessment,memory,sense,weigh,sync,cur};
}

test("directionless suspicion is an actor-owned snapshot and an independently recallable memory",()=>{
  const f=fixture(),source=f.sense(),e=f.assessment.evaluate({...f.cur(),sources:[source.id]});
  assert.deepEqual(e.causes,[source.id]);
  const snapshot=f.assessment.replay(actor,e.id);
  assert.equal(snapshot.result.delta.symbol,"Δ?");
  f.sync();
  f.memory.encode({...f.cur(),sourceEvent:e.id,binding:id});
  f.world.advanceLifecycle(10n);
  const r=f.memory.recall({...f.cur(),binding:id,cue:{subject}});
  const view=f.assessment.recalledView(f.memory,actor,r.id);
  assert.equal(view.result.current,null);assert.equal(view.result.previous,null);
  assert.equal(view.result.delta.source,"memorized");assert.equal(view.result.delta.confidence,400000n);
  assert.equal(view.result.delta.observedAt,0n);assert.equal(view.result.delta.direction,"unknown");
  assert.equal(view.result.delta.magnitude,"noticeable");assert.equal(view.result.delta.symbol,"Δ?");
  const copy=fixture(MacroWorld.fromCheckpoint(f.world.checkpoint()));
  copy.sync();
  assert.deepEqual(copy.assessment.replay(actor,e.id),snapshot);
  assert.deepEqual(copy.assessment.recalledView(copy.memory,actor,r.id),view);
  assert.throws(()=>f.assessment.recalledView(f.memory,1n,r.id),/actor-owned/);
  assert.throws(()=>f.assessment.recalledView(copy.memory,actor,r.id),/Incompatible/);
  f.world.advanceLifecycle(11n);
  assert.throws(()=>f.assessment.recalledView(f.memory,actor,r.id),/stale/);
  f.world.advanceLifecycle(111n);
  const expired=f.memory.recall({...f.cur(),binding:id,cue:{subject}});
  assert.throws(()=>f.assessment.recalledView(f.memory,actor,expired.id),/typed recall/);
});

test("change recall withholds absolute values, amount and private evidence links",()=>{
  const f=fixture();
  f.world.advanceLifecycle(4n);
  const recent=f.weigh(14100n,3n),prior=f.weigh(14500n,0n);
  const e=f.assessment.evaluate({...f.cur(),sources:[prior.id,recent.id]});
  assert.equal(f.assessment.replay(actor,e.id).result.delta.amount,-400n);
  f.sync();f.memory.encode({...f.cur(),sourceEvent:e.id,binding:id});
  const r=f.memory.recall({...f.cur(),binding:id,cue:{subject}});
  const {result}=f.assessment.recalledView(f.memory,actor,r.id);
  assert.equal(result.current,null);assert.equal(result.previous,null);
  assert.equal(result.delta.amount,null);assert.equal(result.delta.symbol,"↓");
  assert.equal(result.delta.since,0n);assert.equal(result.delta.observedAt,3n);
  assert.deepEqual(Object.keys(f.memory.readRecall(actor,r.id).content).sort(),
    ["code","hasBaseline","magnitude","observedAt","since","subject"]);
});

test("invalid witnesses cannot commit assessments or read another actor's history",()=>{
  const f=fixture(),stale=f.cur(),a=f.sense(),b=f.sense({subject:"pack.2"}),
    other=f.sense({},1n),future=f.sense({observedAt:1n});
  const before=f.world.checkpoint();
  for(const sources of [[],[a.id,a.id],[other.id],[a.id,b.id],[future.id],[future.id+1]])
    assert.throws(()=>f.assessment.evaluate({...f.cur(),sources}));
  assert.throws(()=>f.assessment.evaluate({...stale,sources:[a.id]}),/Stale/);
  assert.deepEqual(f.world.checkpoint(),before);
  const e=f.assessment.evaluate({...f.cur(),sources:[a.id]});
  assert.throws(()=>f.assessment.replay(1n,e.id),/actor-owned/);
  f.world.advanceLifecycle(1n);
  assert.throws(()=>f.assessment.evaluate({...f.cur(),sources:[a.id]}),/contemporaneous/);
});

test("replay rejects changed result, source evidence or policy",()=>{
  const f=fixture(),s=f.sense(),e=f.assessment.evaluate({...f.cur(),sources:[s.id]});
  const altered=propertyAssessments(f.world,{...binding,policy:{...binding.policy,tolerance:1n}});
  assert.throws(()=>altered.replay(actor,e.id),/history/);
  for(const mutate of [
    events=>events[0].evidence.impression.change.code="up",
    events=>events[1].evidence.propertyDelta.result.delta.direction="up"
  ]){
    const cp=f.world.checkpoint();mutate(cp.events);
    const g=fixture(MacroWorld.fromCheckpoint(cp));
    assert.throws(()=>g.assessment.replay(actor,e.id),/history/);
  }
});
