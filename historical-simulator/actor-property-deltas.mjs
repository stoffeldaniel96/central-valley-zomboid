// Opt-in HE assessment over a bounded set of current actor-local witnesses.
// Historical events require an explicit fresh recall or consultation first.
import {encodeCheckpoint} from "./checkpoint-codec.mjs";
import {resolveProperty} from "./property-delta.mjs";

const mechanism = "shared.property-delta.v1";
const living = new Set(["susceptible","resistant","incubating","ill"]);
const token = x => typeof x === "string" && /^[a-zA-Z][a-zA-Z0-9._:-]{0,127}$/.test(x);
const canonical = x => Array.isArray(x) ? x.map(canonical) : x && typeof x === "object"
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k,canonical(x[k])])) : x;
const same = (a,b) => encodeCheckpoint(canonical(a)) === encodeCheckpoint(canonical(b));

function owned(world,actor,id,before) {
  if (!Number.isSafeInteger(id) || id < 1 || id >= before || id > world.eventCount)
    throw Error("Invalid property event chronology");
  const e = world.events(id-1,1)[0];
  if (e?.id !== id || e.kind !== "activity" || e.template !== "human" || !living.has(e.state) ||
      e.count !== 1n || e.ranges?.length !== 1 || e.ranges[0].start !== actor || e.ranges[0].end !== actor+1n)
    throw Error("Property evidence must be actor-owned");
  return e;
}

// A trusted versioned reader validates the source semantics and identifies
// the subject. It must project only information available to this actor.
export function propertyAssessments(world,{id,version,policy,configuration,read}) {
  if (!token(id) || configuration === undefined || version !== 1 || typeof read !== "function") throw Error("Invalid property binding");
  const binding = structuredClone({id,version,policy,configuration});
  resolveProperty(binding.policy,[]);
  function build(actor,sources,at,before) {
    const revision = world.revision;
    if (!Array.isArray(sources) || !sources.length || sources.length > 64 ||
        new Set(sources).size !== sources.length) throw Error("Invalid property evidence window");
    let subject;
    const rows = [...sources].sort((a,b)=>a-b).map(eventId => {
      const event = owned(world,actor,eventId,before);
      if (event.at !== at) throw Error("Property evidence requires contemporaneous access");
      const row = read(world,{actor,event});
      if (world.revision !== revision || !token(row.subject) ||
          subject !== undefined && row.subject !== subject || row.observedAt > at)
        throw Error("Invalid property subject, time or reader");
      subject = row.subject;
      return row;
    });
    const result = resolveProperty(binding.policy,rows);
    return {version:1,actor,binding:structuredClone(binding),subject,result};
  }
  function evaluate({actor,sources,expectedRevision}) {
    if (world.revision !== expectedRevision) throw Error("Stale property assessment");
    const record = build(actor,sources,world.time,world.eventCount+1);
    const p = world.locate(actor);
    if (!living.has(p.state)) throw Error("Ineligible property actor");
    return world.recordAssessment({expectedRevision,region:p.region,activityId:mechanism,
      template:p.template,state:p.state,ranges:[{start:actor,end:actor+1n}],causes:sources,
      reason:"Actor comparison of accessible property evidence",evidence:{propertyDelta:record}});
  }
  // Administrative replay only. Never use this as the actor's memory.
  function replay(actor,eventId) {
    const event = owned(world,actor,eventId,world.eventCount+1);
    if (event.activityId !== mechanism || !event.assessment) throw Error("Invalid property assessment");
    const record = build(actor,event.causes,event.at,event.id);
    if (!same(record,event.evidence?.propertyDelta)) throw Error("Invalid property delta history");
    return record;
  }
  // A deliberately lossy TypedMemory binding. Recalling the change does
  // not grant access to the original values or the assessment's causes.
  function memoryBinding() {
    return {id,version:1,configuration:structuredClone(binding),forget:{},
      fields:{subject:"id",code:"id",magnitude:"id",observedAt:"quantity",
        hasBaseline:"boolean",since:"quantity"},
      read(w,{actor,event}) {
        if (w !== world) throw Error("Foreign property memory");
        const {subject,result:{delta}} = replay(actor,event.id);
        if (delta.confidence === null) throw Error("No assessed change to encode");
        const {code,magnitude,observedAt,since} = delta;
        return {content:{subject,code,magnitude,observedAt,hasBaseline:since !== null,since:since ?? 0n},
          confidence:delta.confidence};
      }};
  }
  function recalledView(memory,actor,eventId) {
    const e = owned(world,actor,eventId,world.eventCount+1);
    if (e.at !== world.time || !memory.boundTo(world) ||
        !memory.configuration().bindings.some(b => b.id === id && same(b.configuration,binding)))
      throw Error("Incompatible or stale change recall");
    const r = memory.readRecall(actor,eventId);
    if (r.binding !== id) throw Error("Wrong change recall");
    const {subject,code,magnitude,observedAt,hasBaseline,since} = r.content;
    const result = resolveProperty(binding.policy,[{source:"memorized",observedAt,
      confidence:r.confidence,since:hasBaseline ? since : null,change:{code,magnitude}}]);
    return {subject,result};
  }
  return {evaluate,replay,memoryBinding,recalledView};
}
