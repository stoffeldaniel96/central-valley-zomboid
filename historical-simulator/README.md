# Historical / Live Simulator — H3K

An independent, headless simulation engine. Central Valley and Project Zomboid are its first consumers, not its dependencies. This workstream is independent of the terrain/elevation branch of development.

## Design commitments

- **World first:** Simulation De Jure supplies a frozen authored baseline, free of Knox, native tableaux and randomized scenario variance. De Facto is the realized historical/live state. Native De Jure remains separately playable under native assumptions.
- **Causal reality:** No blind meta-events. A sound, report, tableau or other observable effect must derive from an occurrence with consistent participants, state changes and discoverable or interactable consequences. Abstract resolution is valid; the absence of visible evidence is not evidence that an event was fake.
- **Proactive generation:** Establish the population and its initial history before observation. Lazy physical realization and constrained elaboration are optimizations, not the primary source of initial history.
- **Persistent identity:** Each entity is an individual particle or a member of an aggregate identity range, even when processing is batched. Humans are a template, not a privileged engine type. Relationships, locations, template-defined state and history remain associated with that identity.
- **Adaptive fidelity:** Schedule meaningful activations and evaluate local opportunities/encounters through spatial and causal indexes. Distant populations can be processed in batches; proximity is not the only relevance signal.
- **Continuous execution:** Historical acceleration and live execution use the same world rules and event semantics. Required progress must not depend on spare frame budget; optional elaboration can be preempted.
- **Runtime convergence:** Scenario configuration may constrain the starting distribution of living, infected, reanimated, deceased and migrated populations to match host capabilities. This is not arbitrary despawning or a generic requirement for non-apocalyptic scenarios.
- **Conservation:** Native hordes consume the citizen population in batches. A physical zombie is a realization of an existing citizen, never a second independent population. Host-controlled entities have exclusive ownership, and movement/death/destruction must flow back to the engine.
- **Host neutrality:** The kernel does not import Zomboid types, map formats or runtime dependencies. Stable geographic IDs and metric coordinates will be provided by adapters; do not alter the existing Turlock projection.

## Run the prototype

Requires a modern Node.js runtime with ES modules and private class fields (Node 22 recommended). No npm dependencies.

```sh
node historical-simulator/kernel.test.mjs
```

H1 is a reference implementation in JavaScript, chosen for fast iteration and portability, not a final statewide runtime language decision. Existing Python geographic tools are unaffected.

```js
import { Simulator } from "./historical-simulator/kernel.mjs";

const sim = new Simulator();
sim.addCitizen({ id: "citizen-001", region: "turlock" });
sim.schedule({
  id: "citizen-001", at: 10,
  change: { state: "infected" }, reason: "scenario exposure"
});
sim.advance(10);
sim.schedule({
  id: "citizen-001", at: 20,
  change: { state: "reanimated" }, reason: "conversion", causes: [1]
});
sim.advance(20);
const batch = sim.acquire({
  region: "turlock", state: "reanimated", limit: 100, host: "adapter-1"
});
sim.release({
  ...batch[0], host: "adapter-1",
  change: { state: "destroyed" }, reason: "host destruction"
});
console.log(sim.population("turlock"), sim.events());
```

## H1 contract and limitations

- Integer simulation time is a relative scenario tick; the time unit and wall-clock mapping are deliberately unset.
- Stable string citizen and region IDs. Region membership is indexed; counts currently scan the region. No geometry, routing or continuous position yet.
- Deterministic heap ordered by due time then insertion sequence. Budget is event count, not wall time; an incomplete advance never skips due work.
- Append-only in-memory event records carry prior/result state, time, reason, causal event IDs and source. Reasons are currently caller-supplied labels, not proof of a simulated causal mechanism.
- Leases are per citizen, granted in bounded batches, and validated by host, token and version. The prototype is synchronous, single-writer and in-memory. The host owns an acquired citizen until release; querying population still includes leased members. Pending scheduled citizens cannot be acquired and leased citizens cannot be scheduled. This coarse exclusion avoids double mutation but must be replaced with proper host event routing, lease recovery and simulation/physical handoff barriers before live integration.
- H1 permits only one pending event per citizen. No cancellation, save/load, checkpointing, migrations across processes or durable IDs across restarts.
- Biological states and transitions are a minimal illustrative Knox profile, not a final generic domain schema or verified infection model. Destroyed citizens remain indexed for historical accounting; they are never eligible for realization.
- No real citizen synthesis, scenario causality, movement/encounter simulation, horde dynamics, host adapters, graphics, concurrency or measured statewide performance yet. The prototype does not modify any native Zomboid mechanics.

## H2 — Macro-first world and local population detail

The maximum macro scope is **the entire planet and its population**, represented by the root region of one world. Regions nest and cascade without a prescribed administrative depth: world → continent → country → state/province → municipality → district → local site, or another scenario-defined hierarchy. Multiple playable and non-playable regions belong to the same world. A map boundary is a host realization boundary, not a simulation boundary.

Start at the root and progressively refine only where causal relevance, scenario detail or host activity warrants it. Regional aggregates are authoritative commitments, not an illusion awaiting player discovery. An entity may have a stable identity without an allocated individual record. Cohorts can split, move, transition and merge contiguous compatible identity ranges; finer history must respect prior aggregate commitments. Container totals, per-template totals and individual identities must be conserved across transfers and refinement. A future scheduler must cascade external events and regional effects downward, and propagate aggregate changes upward without double application. Explicit cross-region dependencies (trade, power, transport, migration) are not constrained to the hierarchy.

### Implemented components

- `macro-world.mjs`: an arbitrary-depth regional tree, BigInt population counts and stable world-relative entity ordinals, represented as half-open ranges. Supports subdivision, aggregate state transitions, cross-leaf transfers, identity lookup, range queries and compact event records. Compatible adjacent ranges coalesce. Counts have no fixed-width limit; practical complexity depends on region/range/event fragmentation, not solely on total population.
- `population.mjs`: seeded local dense synthesis for citizens, households, work/school establishments and daily routine anchors. Uses typed-array columns and shared household ranges; no per-citizen object allocation at rest. Region-local synthetic demographics and establishment capacities are illustrative, not calibrated census inputs.
- `kernel.mjs`: H1 individual scheduling/host lease reference, unchanged.

The three prototypes are not yet integrated. H3 must establish a refinement/aggregation contract mapping a macro identity to its local record, a single authoritative state and reconciliation of host leases, including migration across differently detailed regions. Dense local IDs currently depend on configuration ordering and must not be substituted for global ordinals. Macro states are template-scoped labels, optionally restricted to a declared vocabulary, not a validated biological transition graph. The current macro algorithms select ranges in traversal/ordinal order, not geographically or demographically calibrated sampling; splitting an already affected region preserves range identities but does not infer realistic local distributions. Region definitions are explicit, and no automatic refinement, cross-region event propagation, time scheduler, population births/deaths accounting, durable persistence or reversible geographic aggregation is implemented in the macro layer yet. BigInt data requires explicit encoding at serialization boundaries.

### Example: one planetary world, multiple nested regions

The counts below are deliberately fictional scenario inputs, not population estimates.

```js
import { MacroWorld } from "./historical-simulator/macro-world.mjs";

const world = new MacroWorld({ id: "earth-scenario", count: 8000000000n });
world.partition("world", [
  { id: "north-america", count: 600000000n },
  { id: "rest-of-world", count: 7400000000n }
]);
world.partition("north-america", [
  { id: "usa", count: 330000000n },
  { id: "other-north-america", count: 270000000n }
]);
world.partition("usa", [
  { id: "california", count: 40000000n },
  { id: "other-usa", count: 290000000n }
]);
world.partition("california", [
  { id: "turlock", count: 75000n },
  { id: "other-california", count: 39925000n }
]);
console.log(world.summary("world"), world.summary("turlock"));
```

Remainder regions preserve coverage until more detailed geography is supplied; these are population partitions, not geographic polygons. Scenarios can refine multiple branches independently.

### Reproduction

```sh
node historical-simulator/kernel.test.mjs
node historical-simulator/population.test.mjs
node historical-simulator/macro-world.test.mjs
node historical-simulator/population.bench.mjs 100000 100
node historical-simulator/population.bench.mjs 1000000 100
node historical-simulator/population.bench.mjs 10000000 500
node historical-simulator/population.bench.mjs 40000000 1000
```

### Measured reference results

JavaScript execution environment, December 1, 2026; timings are single runs, not production benchmarks.

| Dense citizens | Regions | Column bytes | Build ms | 100k lookup ms | Batch count | Batch ms |
|---:|---:|---:|---:|---:|---:|---:|
| 100,000 | 100 | 660,576 | 88 | 150 | 100,000 | 85 |
| 1,000,000 | 100 | 6,590,088 | 794 | 209 | 100,000 | 79 |
| 10,000,000 | 500 | 65,905,268 | 7,334 | 299 | 500,000 | 404 |
| 40,000,000 | 1,000 | 263,615,408 | 29,610 | 372 | 1,000,000 | 876 |

Column bytes omit establishment objects, runtime overhead, mutable state, events and historical residue. A synthetic macro fixture representing 10^18 citizens used three ranges after a partition and cohort state transition; the regression suite also represents 10^24 identities without dense allocation. Neither result measures live simulation throughput. The dense benchmark is a local-detail stress test, not the world's capacity ceiling.

## H2.1 — Template-neutral populations and containers

Humans, nonhuman animals, plants, microorganisms and hypothetical entity types can coexist in one simulation. A template identifies the domain-specific schema and eventual rule providers; the generic kernel handles identities, scheduling, containment, ownership, events and fidelity. The current template registry supports IDs, classification tags and optional state vocabularies; behavior, traits, reproduction, material/energy accounting and rule providers remain future work. Human-specific household, employment and routine synthesis is an optional local-detail generator, not part of the macro core.

**Containment and membership are separate axes.** Every identity belongs to exactly one owning leaf container at a time. Container kinds are application-defined (region, site, enclosure, vehicle, etc.); child containers partition their parent's population. Overlapping non-owning groups reference stable identity ranges and may mix templates (households with pets, herds, institutions, symbiotic communities). Group membership is not an additional population and does not change when the member moves or changes state. Group queries resolve current state; current membership definitions are static, with no nested group references or mutation yet. No requirement that an entire group occupy the same container.

Mixed-template partitions must explicitly allocate populations by template, optionally by state. State changes and transfers with ambiguous template selection are rejected. Adjacent ranges merge only if template and state match. An aggregate count across templates is only a count of represented entities, not a meaningful demographic or biological measure by itself; consult per-template counts. The legacy count constructor still supplies an unconstrained human template for existing H1/H2 experiments. New worlds should declare their own templates.

```js
import { MacroWorld } from "./historical-simulator/macro-world.mjs";

const world = new MacroWorld({
  id: "mixed-world",
  templates: [
    { id: "human", states: ["living", "infected", "dead"] },
    { id: "dog", states: ["living", "dead"] },
    { id: "cow", states: ["living", "dead"] }
  ],
  populations: [
    { template: "human", count: 10n, state: "living" },
    { template: "dog", count: 5n, state: "living" },
    { template: "cow", count: 30n, state: "living" }
  ]
});
world.partition("world", [
  { id: "farm", kind: "site", populations: [
    { template: "human", count: 2n },
    { template: "dog", count: 1n },
    { template: "cow", count: 30n }
  ] },
  { id: "elsewhere", populations: [
    { template: "human", count: 8n },
    { template: "dog", count: 4n }
  ] }
]);
world.defineGroup({ id: "farm-household", kind: "household", members: [
  { start: 0n, end: 2n }, { start: 10n, end: 11n }
] });
console.log(world.summary("farm").byTemplate, world.group("farm-household"));
```

H3 must retain template identity throughout refinement, ownership, scheduling and host realization. Birth/creation, lifecycle rules, nested/dynamic groups, moving containers, interactions across templates, independent geographic graphs, scalable group indexing and reversible refinement remain unimplemented. The H1 individual kernel still uses a human/Knox-specific state graph and must be generalized during integration. Do not infer that each organism must be individually activated; templates should support cohort-level rules and domain-specific fidelity policies.

## H2.2 — Shared force / motivation registry

A force is a reusable, selectable influence on a population or entity. It need not be conscious: a plant's water balance and a person's thirst can both express a viability requirement without sharing an action model. A force can express a requirement, attraction, repulsion, maintenance target, environmental pressure or other measurable condition. Do not equate subjective motivation with biological requirements.

The registry stores data-defined force IDs, descriptive tags, applicability selectors (all/any/none tags, template and state filters), metric names/units, desired lower/upper bounds, normalization scale, channel and weight. Template tags describe capabilities/requirements; contextual tags describe current phases and circumstances. A measurement provider supplies domain-appropriate metrics and optional evidence references. Explicitly missing or incompatible measurements remain unknown, not zero pressure. Pressure is a bounded normalized deficit/excess in [0,1], not an absolute physical force or probability. Weights are configurable comparative preferences, not calibrated universal values. Channels remain separate when comparing a candidate opportunity with the current state; no universal summed utility is assumed.

Reference forces cover water balance, energy balance, thermal suitability, hazard exposure and affiliation. These are illustrative, configurable examples, not a complete biological or cognitive model. In particular, metabolic phase tags must come from authoritative state/context, and water/energy ratios must be derived by species/domain-specific adapters rather than assigning every organism identical absolute requirements. Static capability tags alone cannot determine whether the entity currently needs resources.

```js
import { MacroWorld } from "./historical-simulator/macro-world.mjs";
import { registerReferenceForces } from "./historical-simulator/forces.mjs";

const world = new MacroWorld({
  id: "example",
  templates: [
    { id: "human", tags: ["requires:water", "requires:energy", "can:avoid-hazard"] },
    { id: "plant", tags: ["requires:water", "requires:energy"] }
  ],
  populations: [
    { template: "human", state: "living", count: 10n },
    { template: "plant", state: "growing", count: 1000000n }
  ]
});
const registry = registerReferenceForces();
const results = registry.evaluateWorld(world, "world", cohort => ({
  tags: ["phase:metabolic"],
  measurements: {
    waterBalance: { value: 0.4, unit: "ratio", evidence: "illustrative field reading" },
    energyBalance: { value: 0.8, unit: "ratio" }
  }
}));
console.log(results);
```

The world evaluator groups by owning leaf, template and state, and invokes the measurement provider once per such cohort, not per entity. It preserves BigInt counts; its cost scales with existing range fragmentation and applicable force definitions, not total identities. More heterogeneous conditions need additional cohort refinement or distribution-aware measurements before evaluation. It is read-only and does not consume resources, choose actions, generate events, apply transitions or independently advance time. A force's output is an explanation for a potential opportunity, not proof that an event happened.

Next integration: state/phase tags resolved by domain providers; indexed applicability caching; time-integrated requirements, reserves, resource competition and opportunity feasibility; explicit effect resolution and evidence references in the committed historical ledger. Separate mandatory constraints from competing objectives; preserve uncertainty and avoid double-counting correlated forces. Native meta-events must not be replaced by arbitrary pressure-triggered sounds.

Run:
```sh
node historical-simulator/forces.test.mjs
```

## H2.3 — Opportunity registry, feasibility and committed effects

The force registry establishes pressures. An opportunity defines a possible response, not an occurrence. Candidate offers are supplied by a domain provider (e.g., an accessible water source or reachable destination); the resolver evaluates only these offers and does not fabricate locations, routes or resource availability.

- `opportunities.mjs` shares the tag selector semantics with the force registry. An opportunity has an ID, classification tags, applicability selector, required feasibility facts, one effect kind and optional per-entity resource costs.
- The measurement/context provider supplies phase tags, explicit feasibility facts, current and projected measurements, optional evidence reference and existing causal event IDs. Missing facts or force measurements block resolution rather than silently becoming false/zero pressure.
- An offer is bounded by available population, requested batch size and all resource stocks; duplicate costs against a stock are combined. Amounts are exact BigInt integer quanta with declared units. Stocks belong to owning leaf containers.
- Default selection requires nonnegative improvement in every evaluated channel and positive total improvement. Explicit positive channel weights permit tradeoffs; a changed channel without a specified weight is blocked. Optional maximum per-force pressures are hard bounds. This is a reference policy over channel totals, not a universal utility model or per-force Pareto guarantee. Ranking uses per-member projected pressure relief, then stable opportunity/destination tie-breaks; not aggregate welfare.
- `preview` is read-only for trusted pure providers. `resolve` reevaluates offers, selects an eligible one and commits at the observed world revision. A revision check detects reentrant world mutation, but does not undo a misbehaving provider's independent writes.
- The world owns stocks, validates all debits and participant availability before applying one transition, transfer or resource-consuming activity, and records exact affected identity ranges, costs, evidence and causal references in the same macro event. No successful resolution means no event/debit. Cohort membership and overall identity accounting are retained.
- Projected force measurements are not committed facts. The event's evidence captures the projection and its basis, whereas actual population changes and stock debits are authoritative effects. H2.4 adds explicit committed reserve restoration when an activity declares it. A resource-only activity without an explicit H2.4 restoration effect does not itself persist a hydration/energy variable; a domain provider must account for actual consumption and prior participant ranges before subsequent offers. Do not interpret a favorable forecast as a fulfilled requirement.

Reference definitions: consuming accessible water and relocation along an available route. Tests also define a coarse state transition paid for by a resource stock. They are intentionally simple domain fixtures, not a biological simulation.

### Running the new regression suite

```sh
node historical-simulator/opportunities.test.mjs
```

### Remaining integration work

H2.3 is single-writer, synchronous and in-memory; the provider is a trusted application callback. No automatic opportunity discovery, time-dependent reserves, stock regeneration/transport, creation of new entities, geographic feasibility solver, multi-effect transaction, actor-level preferences, cohort heterogeneity, or asynchronous reservations yet. Stocks can be initialized only in leaves before history begins; partitioning a stocked leaf is rejected until explicit redistribution exists. An opportunity's participants are chosen from the eligible identity ranges in ordinal order, not through realistic sampling. No autonomous world-clock advancement or cross-region event propagation is implied by resolving a single offer. The H1 scheduler and local synthesis remain separate from the macro kernel.

H3 should establish unified identity and state ownership, a generic sparse activation queue, reversible refinement and committed resource/requirement state with history and domain-defined effects. H4 should use those facilities for autonomous opportunity discovery, causally grounded interactions and multi-effect events.

## H2.4 — Lifecycle constraints and persistent requirements

A force explains a pressure; a lifecycle constraint explains what happens when the underlying requirement cannot be satisfied. Involuntary transitions do not require opportunity selection, positive utility, or conscious motivation. Templates can declare a lifecycle graph and requirements. The generic world validates transition edges by source state, destination state, and channel: external, opportunity, or exhaustion. Templates without a lifecycle schema retain the earlier permissive transition behavior for compatibility.

A requirement defines active states, capacity, starting reserve, depletion per simulation tick, exhaustion state, force ID, metric, deterministic tie priority, and an optional resource-to-reserve conversion. All arithmetic uses exact BigInt quanta. For example (fictional calibration only):

```js
const human = {
  id: "human",
  tags: ["requires:energy", "can:consume-food"],
  states: ["living", "dead"],
  lifecycle: {
    transitions: [
      { from: "living", to: "dead", via: "exhaustion" }
    ],
    requirements: [{
      id: "energy",
      forceId: "viability.energy",
      metric: "energyBalance",
      states: ["living"],
      capacity: 10n,
      drain: 2n,
      onExhaustion: "dead",
      resource: { id: "food", unit: "quantum", perReserve: 2n }
    }]
  }
};
```

- Reserve balances belong to authoritative identity ranges, not an external forecast. Transfers and container subdivision preserve them; adjacent ranges coalesce only when all balances and other cohort properties match. Changing state preserves balances of requirements shared by both states and initializes newly activated requirements.
- `advanceLifecycle(target)` advances one global monotonic integer clock. It jumps to the next exhaustion deadline or requested target, applies elapsed depletion, resolves mandatory exhaustion transitions and records actual simulation tick, affected ranges, prior state, destination state, exhausted requirement/force IDs and other simultaneous exhaustion conditions. Lower priority number wins a simultaneous primary cause; ties use requirement ID order. All simultaneously exhausted requirements remain in the event evidence.
- Resource-backed opportunities may declare `effect: { kind: "activity", restore: { requirement: "energy", amount: 4n } }`. A restoration of four reserve quanta in the example requires eight food quanta per participant. The commit verifies exact conversion, availability, headroom, eligible identity ranges, and world revision; it debits resources and updates those same participants in one synchronous operation.
- Opportunity selection uses a homogeneous reserve cohort, not an average of incompatible populations. It can select a smaller batch than the requested count. The current deterministic selection chooses the first compatible range signature; future policies must handle fairness, urgency and realistic selection.
- `ForceRegistry.evaluateWorld` differentiates reserve signatures. Registered force metrics can use committed reserve/capacity ratios (rounded down to six decimal places) rather than caller-supplied values. Opportunity comparison uses actual current reserve ratios and projected ratios for the explicit reserve restoration. A relocation does not magically replenish a reserve. Context providers remain responsible for non-reserve measurements and applicable phase tags.

### Demonstration

In a synthetic fixture of ten humans with ten energy quanta each and depletion of two quanta per tick, three humans consume eight food quanta each at tick two, replenishing four energy quanta per participant. The remaining seven exhaust their energy at tick five; the replenished three exhaust at tick seven if no further food is acquired. A plant cohort can simultaneously have a different requirement, drain rate and exhaustion deadline. These are deliberately artificial test quantities, not physiological survival times.

Run:
```sh
node historical-simulator/lifecycle.test.mjs
```

### Limitations and next integration

The lifecycle model is a first-pass deterministic constraint system, not a calibrated biology or universal lifecycle ontology. Depletion is constant during active states; no variable rates, environmental exposure integration, reproduction, age progression (except a configurable non-replenishable reserve as a proxy), multi-stage physiological damage, recovery during time advance, resource regeneration, or probabilistic tolerance distributions yet. A requirement's force ID is an explanatory reference; the world does not require that a separate force registry has been loaded. The exhaustion record preserves causal evidence but does not automatically link all prior contributing events by ID. The clock is currently a full range scan at each deadline, not the eventual sparse activation scheduler; it does not autonomously discover or execute opportunities between deadlines. H3A now provides an activation scheduler to interleave opportunities with clock advancement. All state is in memory. Current units and rates are scenario-defined. No fixed biological times are implied.

## H3A — Autonomous activation scheduler

`activation.mjs` integrates the macro world clock, lifecycle constraints and opportunity resolver. The authoritative world remains the sole owner of entity ranges, reserve state, stocks and committed history. No individual H1 kernel state is duplicated into it.

- An activation rule has an ID, a trusted synchronous execution function and optionally a read-only planner returning absolute due ticks, stable task keys, integer priorities and payloads. It may target arbitrary containers, cohorts, groups, entities, environmental conditions or external signals; the scheduler does not impose a human-specific target model.
- Explicit tasks may be scheduled, canceled or chained. Planned tasks are rediscovered from world state. The heap orders by absolute tick, then ascending priority, rule ID and key. Mandatory lifecycle exhaustion is resolved before any same-tick activation, regardless of its priority.
- `advance(target, { budget })` advances the authoritative clock to the next due boundary, executes due work and returns whether the target is fully processed. One work unit is either a clock jump (including all simultaneous mandatory lifecycle effects) or a single activation. The budget is a deterministic work-count bound, **not** a CPU-time or frame-latency guarantee. Do not advance the macro clock independently after scheduling work; overdue explicit tasks are rejected rather than silently executed late.
- A no-op planned task becomes dormant until an authoritative non-clock world change or an explicit targeted `wake(rule,key)`. Mere passage of time or an arbitrary caller advance boundary does not reattempt a dormant task. Providers must model time-dependent facts via future planned/explicit activations or committed changes rather than relying on repeated polling.
- A default maintenance planner discovers registered reserve-restoration opportunities for existing template/state cohorts. It checks current stock, computes earliest headroom/optional pressure threshold from committed reserves and depletion rates, rejects deadlines at or after any active requirement's exhaustion, and targets the exact predicted reserve signature at execution. The opportunity resolver revalidates feasibility, selection and exact resource conversion. Same-signature ranges may be processed together. Actual consumption and mortality emerge from ordinary rules, not authored occurrences.

### Run

```sh
node historical-simulator/activation.test.mjs
node historical-simulator/activation.demo.mjs
node historical-simulator/activation.demo.mjs 1
```

The optional demo argument is a positive work-unit budget per advance call. Both invocations produce identical event history. The demo contains four synthetic humans, three cattle and three plants with finite food and water stocks; the only configured behaviors are lifecycle requirements and discoverable replenishment opportunities. Its output has eight committed occurrences: three consumptions at tick 2, then mortality at ticks 5, 6, 7 and 8. These are deliberately fictional units and an intentionally closed, non-regenerating system, not an estimate of real-world mortality.

Regression coverage includes ordering, same-tick exhaustion precedence, budget zero/one, sliced versus uninterrupted advancement, inaccessible opportunities, explicit wake signals, missed deadlines, exact cohort selection, malformed reserve conversion, state-change reactivation and aggregate lifecycle advancement for 10^24 identities. Tests exercise the source in the available JS execution environment; local Node module execution remains a separate verification step.

### Remaining H3 work

H3A is a reference scheduler, not yet the production incremental scheduler. Planners and lifecycle deadlines still scan existing ranges and the heap is rebuilt when world revision changes. No full-range scan per citizen or per elapsed tick is required, but range fragmentation and simultaneous deadline bursts are not bounded by the work-unit budget. Indexed per-region activation, dirty dependency tracking, regional event cascading, lateral dependency graph, autonomous encounters, resource regeneration and transport, lifecycle births, reversible geographic refinement, dense local identity mapping, durable snapshots, parallel execution and host leases on the macro world remain outstanding. The original H1 scheduler is still a separate reference prototype.

Trusted planner and context callbacks must be pure; revision checks detect but cannot roll back unauthorized independent writes. Activation handlers must use atomic world operations, and an exception after a handler writes is not rolled back. No-op wake signals should be causally grounded. Explicit/planned tasks are mandatory scheduled simulation work; discretionary historical elaboration and wall-time budgets need separate queues and policies so hardware speed does not change committed world history. Tie-breaking is deterministic and can favor earlier lexical keys; fairness and heterogeneous tolerance policies are not calibrated. Resource access in the demo is an explicitly supplied fixture fact, not a geographic or institutional model.

## H3B — Connected worlds, production and resource flows

`network.mjs` adds a directed, typed region dependency graph alongside the existing containment hierarchy. Arbitrary lateral and cross-level edges can be registered and traversed in either direction; downstream queries are cycle-safe and optionally filter edge kind. The general adjacency graph is informational unless a domain rule consumes it. Resource routes use directed edges, while derived service conditions have their own indexed condition dependency graph. These are explicit scenario definitions, not inferred roads or actual utility infrastructure.

### Authoritative resource and condition contracts

- `MacroWorld.commitResourceFlow` validates all declared stocks, integer quantities, units, conditions, available workers, causal references and revision before applying the net stock transaction and recording a single occurrence. Same-resource transport conserves quantity exactly. Production uses a configured input/output recipe or an explicitly named boundary source. A boundary inflow is an abstraction of a domain source (e.g., renewable harvest); it is not a claim of physically conserving material or energy across species and processes.
- Stock changes record the previous and new balance, debit, credit and latest prior event references. Opportunity consumption also links to prior stock change events. This supports inspection of supply chains, but the references are stock-history ancestry, not exact lot-level provenance.
- Boolean conditions can be initialized on any container, including an ancestor region. An external condition change is a committed event. Derived condition rules compute AND/OR requirements across arbitrary containers, reject logical dependency cycles and duplicate target writers within a network, and record changed conditions with references to upstream condition events. Flow gating evaluates explicit conditions, not implicit geographic proximity. The planner settles upstream derived conditions before downstream ones using topological priorities.
- Production recipes are capped by batch capacity, available inputs, optional output target stocks, and optional worker availability. Worker participants are selected from existing eligible identity ranges; workforce availability is a capacity constraint, not an exclusive time reservation, assignment or autonomous decision to work.
- Routes have capacity, source stock floor, destination target, resource identity, period and conditions. A transfer moves stock instantaneously at its configured execution tick. Transit times, in-transit inventories, travel routes and physical delivery vehicles are not modeled yet.
- The network installs periodic tasks in H3A's scheduler; production, delivery and maintenance can execute in that order using explicit priorities. Derived conditions must have precedence over configured flows; scenario external signals should use an earlier priority. An infeasible flow does not create a resource event. Periodic flows still recheck on their configured cadence; no-op flow retries are not yet dependency-indexed. Configuration freezes after installation. Direct `execute` is a low-level synchronous operation and does not enforce the scheduler cadence; use scheduled execution for time-based simulations.

### Reproducible connected-world fixture

`network.fixture.mjs` defines two regions with two people each, shared energy requirements, a renewable source abstraction, a bounded farm production recipe, a stock-conserving farm-to-town route and a planetary grid → farm power → town delivery condition chain. The scheduler discovers consumption opportunities. No mortality events are authored.

```sh
node historical-simulator/network.test.mjs
node historical-simulator/network.demo.mjs
node historical-simulator/network.demo.mjs --outage
node historical-simulator/network.demo.mjs --outage --budget=1
```

Normal operation: all four survive through tick 20, with ten production events, ten transports and twenty consumption events. The fixture produces and consumes 160 food quanta. Outage: an explicitly scheduled grid failure at tick 5 causes two derived condition transitions at the same tick, stops production and delivery after tick 4, and all four exhaust reserves at tick 9. Restoring power before exhaustion can resume supply. These quantities and time scales are intentionally artificial and the source is inexhaustible for the fixture; this is a test of coupled systems, not a real mortality prediction.

### Remaining work

The current network is single-writer and in-memory. It has no general mass/energy accounting, ecological regeneration limits, workforce exclusivity, physical routing, transit inventories, multi-network global condition ownership, checkpoint recovery or per-dependency activation invalidation. Derived condition propagation still scans configured rules, and the scheduler still rebuilds its heap. Indexed graph traversal is implemented but incremental processing remains a later optimization. Region/group/citizen identity refinement, births, encounters and macro-to-host leases remain outstanding. Exhaustion records identify the actual exhausted requirement; they do not yet prove every upstream cause of deprivation. The fixture's causal stock and condition chains are independently inspectable. Keep environmental and institutional rules reusable and avoid assuming all world interactions are economic.

## H3C — Co-location interactions and persistent creation

The interaction registry defines reusable multi-role occurrences independently of voluntary opportunity choice. An occurrence may be cooperative, involuntary, biological or mechanical. Role selectors share the force/opportunity tag syntax and currently match template tags and state, not contextual individual traits. A lifecycle may declare an explicit `interaction` transition edge. Templates may declare `creationStates` to permit new identities in particular states; no runtime creation is allowed by default.

- `InteractionEngine.preview` discovers candidate role cohorts within one owning leaf container, subject to optional container-kind restrictions and explicit local/remote condition requirements. No interaction crosses leaf boundaries by default. Co-location is an abstract contact condition, not proof of physical contact; choose a suitable contact container scale or an explicit calibrated domain model.
- Each role requires an integer number of participants per batch. The matcher searches template/state combinations, pooling demand when roles share a cohort, to maximize feasible batches up to a declared cap and stock limits. Search is bounded (4096 candidate visits by default, configurable); exceeding the bound throws rather than silently truncating. Each selected role uses one homogeneous template/state combination, but can span reserve signatures. It does not enumerate individual pairs or optimize participant preferences.
- The world selects exact disjoint identity ranges from pre-event state, validates transition channels, creation permission, resource debits, conditions, causal references and revision, and prepares the new state before committing a single event. New identities append to the world ordinal space with initialized reserves. The total represents all identities, including dead ones; living population counts must be read from state summaries. Created ranges may merge with equivalent adjacent ranges without erasing their creation history.
- A rule can change multiple roles, create multiple cohorts and debit local resource stocks in one occurrence. Parent/source roles and created identity ranges are recorded; the event is aggregate ancestry, not a fully specified per-child genealogy. Reserve restoration, exchange of goods between participants, and exclusive action durations are not yet implemented for interactions.
- The scheduler discovers currently eligible interactions across existing leaves (including newly partitioned leaves), at a fixed cadence anchored to the rule's initial tick. At most one batch occurrence per rule/leaf/cadence is attempted; it cannot repeatedly use newly converted or created entities at the same tick within that rule. Different rules can interact at the same tick according to explicit scheduler priority. Ineligible tasks do not generate events. Tie-breaks are deterministic, not calibrated fairness. Direct engine execution is a low-level commit and does not enforce cadence.
- `entityHistory(ordinal, after)` queries actual recorded identity ranges, including historical interactions, creation, movement, lifecycle, activities and workforce participation, even after ranges coalesce. It scans the in-memory event ledger, not a durable index; it does not infer missing individual events or parent-child pairings.

### Reproduce

```sh
node historical-simulator/interactions.test.mjs
node historical-simulator/interactions.demo.mjs
node historical-simulator/interactions.demo.mjs --travel --budget=1
```

The synthetic contact fixture starts with one infected and three susceptible identities in region A, plus four susceptible identities in region B. Without movement, A ends with four infected, while B remains unaffected. With one explicit movement at tick 3, the new contact cohort in B resolves transmission events at ticks 3, 4 and 5; A ends with three infected and B with five. All eight original identities remain accounted for. These are artificial deterministic contact rules, not an epidemiological or Knox calibration.

A separate creation fixture uses five eligible adults, two distinct adults per batch and a limited food stock. Two offspring are created with new ordinals, no parent is duplicated across roles, and the stock debit and creation commit together. A synthetic test also doubles an aggregate population of 10^24 identities in one occurrence without individual allocation. This measures compact representation, not biological plausibility or heterogeneous throughput.

### Remaining H3 work

Contact discovery currently scans leaves and summaries, not geometric collision or spatial proximity indexes. Shared-region eligibility can overstate encounters without appropriate spatial/demographic constraints. Rates are fixed batch caps, not probability distributions, age/sex/fertility models or heterogeneous contact networks. No force-driven pair negotiation, gestation, maturation timer, ecological carrying capacity, predation reserve replenishment, host realization or independently simulated dense local identities yet. Scheduler cadence state is in memory. Historical event references include stock/condition ancestry and optional explicit causes; entity histories preserve participant identity but do not automatically establish every causal edge. The original H1 scheduler and human dense synthesis remain separate reference components. Continue toward reversible refinement, incremental activation, geography and host ownership before claiming planetary production readiness.

## H3D — Reversible individual detail and global identity mapping

`refinement.mjs` adds a bounded, template-neutral individual detail layer. The macro world retains sole authority over identity, template, state, reserves and location. An active refinement is a materialized profile, not a second population entity, a live agent or a host lease. Inspecting, refining or releasing an identity does not add a historical event, change its simulation state, split a macro range or change the world's revision. The same aggregate rules continue to operate on refined and unrefined identities.

- A template profile declares an ID, version, generator and mutable extension field names. The generator receives only immutable world ID, global ordinal, template and a deterministic random stream keyed by the world/profile/seed/identity. Generation order, current region and activation history are not seed inputs. A profile may implement its own deterministic baseline mapping. Generation must be pure, versioned and consistent with scenario commitments; deterministic synthesis alone is not evidence that an independent historical event occurred.
- `RefinementStore.inspect` reads an individual without activating it; `refine` and `refineBatch` materialize bounded active profiles. Batches filter by region/template/state and page by exclusive global ordinal cursor, with bounded individual allocation. Capacity overflow rejects the batch before activation. The world can contain huge ranges with no per-identity object allocation. The cache stores only the immutable baseline; every snapshot reads authoritative current macro state and sparse committed facts.
- `update` commits explicitly declared mutable extension fields against the observed world revision and detail version. Immutable generated baseline fields are distinct from committed extension facts. The macro ledger records exact identity, before/after detail values, reason and causal references. Sparse records stay in the world after release and are visible after later refinement. Releasing an active profile drops its cache, not its history or established facts. Values must be plain deterministic data. The world binds one profile key per template (including seed/version); conflicting bindings require a future migration rather than silently changing a profile. This is an in-memory configuration guard; providers with identical IDs/versions must still implement the same generation rules.
- `MacroWorld.transitionEntity` and `transferEntity` select an exact global ordinal and perform authoritative external-channel transitions/movement with revision and causal validation. Only affected ranges split, and equivalent adjacent ranges merge again. The old aggregate methods continue to operate normally. The detailed layer cannot bypass lifecycle constraints or update macro state through profile fields. Extension facts are not yet consumed by opportunity/interaction planners, so detailed profile activation does not itself change behavioral fidelity.
- `createDensePopulationProfile` connects the existing local human household/work/school synthesis to an initial snapshot of global identity ranges. The world is still generic. Explicit region bindings validate template counts, non-overlapping world spans and full local dataset coverage. A compact interval map translates global ordinals to the existing dense one-based IDs. Household and establishment IDs are namespaced by dataset; age, home region, role and routines are labeled baseline facts, not current conditions. Transfers and births cannot remap a prior citizen; unmapped identities use an explicit fallback. Binding is only permitted at tick zero before committed history. Mapping descriptors and profile code must be retained with future checkpoints.

### Run

```sh
node historical-simulator/refinement.test.mjs
node historical-simulator/refinement.demo.mjs
```

The demo represents eight billion identities in two regions, synthesizes a dense local dataset of 1,000 people, refines three profiles, commits one occupation fact, moves that exact individual, releases all active profiles and then refines it again. Its original demographic profile and committed occupation survive; the current region and two actual historical occurrences remain inspectable. The test suite also pages three identities from the end of a 10^24-identity range without allocating the intervening population. These tests demonstrate identity and allocation semantics, not statewide behavioral throughput.

### Remaining work

H3D is reversible **detail materialization**, not reversible geographic partitioning or agent control handoff. No independent micro-level executive scheduler, sparse behavioral trait integration, physical host ownership, region consolidation with dependency preservation, durable profile registry, provider migration, indexed ordinal/history lookup or parallel execution yet. Macro lookup and batch range discovery still scan ranges; local dense synthesis is optional and bounded by its original fixed-width IDs. Active caches are separately limited per store, not a distributed memory budget. The low-level macro mutation APIs are trusted single-writer operations, not a security boundary. A generator must not mutate the world; revision checks detect but cannot roll back such writes. Treat unmodeled historical facts as unknown rather than using generated profiles to contradict established evidence.

## H3E — Indexed ownership and incremental regional planning

The world now maintains a sparse ownership interval treap (`ownership.mjs`) independent of lifecycle/reserve ranges. It maps global BigInt identity ordinals to owning leaves. The initial world is one ownership interval; partition, transfers (aggregate, exact identity, or opportunity), and creation assign only affected intervals. Adjacent equal owners coalesce. State changes do not alter this index. `locate` and exact-identity transactions use indexed ownership and binary search over the leaf's sorted cohort ranges. Expected treap lookup/update complexity is logarithmic in ownership fragmentation (not citizen count); the deterministic 64-bit priority mixer does not guarantee worst-case balance for adversarial arbitrary-precision ordinals. The index is derived in-memory state and will require reconstruction/verification on checkpoint load.

The world exposes `changesSince(cursor)` over a regional change journal, aligned to effectRevision. It reports touched containers, topology changes, and a conservative global invalidation signal. Population effects, transfers, stock changes, conditions, details, and topology changes are recorded. Mere time passage without a lifecycle effect does not mark a region dirty. Group definitions currently trigger global invalidation. Journal storage and cursor processing are in-memory and unbounded until checkpoint/compaction work.

- Encounter planning caches eligible leaf/rule pairs. It re-matches only dirty leaves, new leaves, or rules that explicitly depend on a changed remote condition region. Topology changes remove obsolete leaf plans. Absolute cadence is recalculated from the eligible cache, and execution rechecks feasibility. A remote dependency currently invalidates all leaves for its affected rule, conservatively even when a different fact in that region changes.
- Maintenance planning caches absolute future deadlines per leaf. Constant depletion leaves these predictions valid across clock jumps. Local effects invalidate affected leaves; overdue blocked tasks refresh their reserve signatures. The scheduler's legacy global no-op wake semantics remain unchanged, including for external context providers. No claim of dependency-specific wake suppression is made yet.
- Existing scheduler order, mandatory lifecycle precedence, resource conservation, exact identity assignment and deterministic historical outcomes are retained in regression fixtures.

### Validation

```sh
node historical-simulator/indexing.test.mjs
```

Nine new tests cover random interval updates against a 500-element oracle (1,000 updates), arbitrary-precision ranges, transfer/partition/creation ownership consistency, opportunity transfers, change journal semantics, regional encounter invalidation, remote dependencies, topology changes and cached maintenance deadlines. A 100-region fixture initially matches 100 leaf/rule pairs; a clock-only advance adds zero matches, and a transfer affecting two leaves adds just two matches (98% fewer than full rematching). This measures planner invocation counts, not elapsed runtime or whole-engine speedup. The consolidated 128-test suite passed against the committed source in the available JS execution environment; actual Node module execution remains unverified.

### Remaining H3 work

The scheduler still rebuilds its global activation heap and visits cached eligible tasks on refresh, and mandatory lifecycle depletion/deadline discovery still scans existing ranges. Stock transactions, local range array operations, topology changes, remote dependency fan-out and ledger queries retain their current costs. Full regional activation heaps, lazy reserve clocks/deadline indexing, geometric proximity, automatic fidelity policies, reversible geographic consolidation, durable checkpoints and host leases remain outstanding. Next prioritize indexed lifecycle deadlines and bounded scheduler updates before increasing population heterogeneity or adding live host integration.

## H3F — Lazy lifecycle clocks and persistent deadline queues

Each owning leaf retains a reserve snapshot timestamp. Constant drain is evaluated lazily as a function of elapsed world time. Read-only identity/range queries return current reserves without materializing a leaf or changing its revision. Mutations materialize the affected leaf at the current clock, apply the existing authoritative rules and reindex its next lifecycle deadline. Transfers materialize both leaves before merging; creation starts at the actual creation tick. No internal timestamp leaks into the event ledger's reserve snapshots.

- `deadlines.mjs` is an indexed minimum heap with one entry per leaf containing active lifecycle requirements. Each entry is updated or removed in place; minimum lookup is constant time, updates logarithmic in indexed leaves. Same-tick ties follow the existing geographic hierarchy's child order, including nested subdivisions, rather than lexical IDs. The world clock advances directly to the earliest due deadline or requested target. Only due leaves materialize and resolve mandatory transitions. All same-tick exhaustion effects still precede voluntary activations.
- `lifecycleStats()` exposes cumulative leaf reindexes, leaf materializations, due-leaf processing and the current indexed-leaf count. The counters are diagnostics, not world facts. The 101-leaf fixture records no materialization/reindex during a clock-only advance to tick 4 and exactly one due leaf materialization/reindex at tick 5; 100 later-deadline leaves stay untouched. Queries of remote reserve balances remain current.
- `ActivationScheduler` now maintains a persistent indexed activation heap. Refresh computes desired tasks from existing planners and reconciles by stable rule/key, with structural comparison of payloads, rather than rebuilding the heap. Unchanged entries are retained; canceled, blocked or no-longer-eligible tasks are removed. `queueStats()` exposes refreshes, changed/new upserts, reconciled removals and pending count (executed pops are not included in the removals counter). A 100-task fixture retains all 100 entries across clock advancement with no upserts/removals, then updates just the canceled/replaced task.
- Lazy reserves preserve exact integer quantities, prior lifecycle graph semantics, historical snapshots, deterministic ties, resource-backed restoration and cohort merging. Baseline assumptions are constant depletion rates; any future domain-dependent rates must be committed at a time boundary with old reserves materialized and deadlines updated.

### Validation

```sh
node historical-simulator/deadlines.test.mjs
```

Twelve new tests include 2,000 randomized indexed heap operations against a reference map, clock-only advancement, one due region among 101 leaves, stale/invalid mutation handling, relocation of live deadlines, nested topology ordering, reserve replenishment, creation at nonzero time, exact identity transition, sliced versus uninterrupted histories, arbitrary-precision time and queue retention/updates. All 140 tests across twelve suites passed against committed source in the available JS evaluation environment. Node module execution has not yet been independently verified.

### Remaining H3 work

This removes global lifecycle scans during ordinary time advancement and avoids rebuilding the activation heap, but planner refresh still traverses desired/cached tasks to reconcile them; the scheduler does not yet receive keyed deltas directly. Local mutations and due processing still scan affected leaf ranges. Simultaneous deadlines remain one atomic clock work unit and can exceed a frame budget. No timing benchmark or heterogeneous planetary throughput claim follows from operation counters. Journal compaction, durable snapshots, reversible geographic consolidation, physical geometry, dependency-specific wake policies, automatic fidelity selection, host leases and parallel execution remain outstanding. Prioritize reproducible heterogeneous benchmarks and direct dirty-task delta processing before expanding live physical integration.

## H3G — Heterogeneous scaling benchmarks

`heterogeneous.mjs` builds deterministic mixed-template worlds with varied regional population counts, hierarchical geographic containers, food production, transport, shared stock consumption, a service dependency outage/recovery, contact interactions, exact-identity migration and short-lived seedling cohorts. Most regions are deliberately dormant in the sparse workload. Counts are synthetic, and template rates, stocks, contact and time units are fixtures, not calibrated ecological, demographic or epidemiological values.

Run each case in a fresh Node process for comparable memory snapshots:

```sh
node historical-simulator/heterogeneous.test.mjs
node historical-simulator/heterogeneous.bench.mjs --regions=1000 --pairs=4
node historical-simulator/heterogeneous.bench.mjs --regions=10000 --pairs=4
node historical-simulator/heterogeneous.bench.mjs --regions=100000 --pairs=4
node historical-simulator/heterogeneous.bench.mjs --regions=1000 --pairs=128
node historical-simulator/heterogeneous.bench.mjs --regions=1000 --pairs=4 --ticks=120
node historical-simulator/heterogeneous.bench.mjs --burst --regions=10000 --budget=1
```

Defaults: seed 42, 1,000 population multiplier, 12 ticks, 32 work units per advance call, four active source/destination pairs. `--scale`, `--seed`, `--ticks`, `--budget`, `--regions`, and `--pairs` are configurable. The benchmark separates world construction, initial planning, simulation advancement and audit; ledger serialization/hash occurs after the audit timer. The Node runner records high-resolution timings, memory snapshots (bytes) and process peak RSS (KiB). The tests check conserved ownership, committed stock arithmetic, transport conservation, mixed event types, exact region counts, deterministic history hash across execution budgets and synchronized deadline bursts. The hash is a reproducibility diagnostic, not cryptographic proof of equivalence.

### Initial measured baseline (December 1, 2026)

One run per configuration in the available V8 evaluation environment with Date.now milliseconds. These are not native Node, calibrated hardware, wall-time frame guarantees, or controlled repeated measurements; memory measurements were unavailable in that environment. Node CLI execution remains to be verified locally. The following measurements are actual results rather than estimates.

Sparse activity (eight active leaves; same workload, different world sizes):

| Leaves | Represented identities | Build ms | Initial plan ms | Advance ms | Audit ms | Events | Worst slice ms |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | 139,516,000 | 50 | 67 | 114 | 22 | 216 | 22 |
| 10,000 | 1,403,243,000 | 437 | 646 | 104 | 204 | 216 | 18 |
| 100,000 | 14,017,667,000 | 5,261 | 6,553 | 113 | 2,143 | 216 | 20 |

Each case: 220 work units, 210 activations, 267 post-initial encounter checks, 73 lifecycle materializations, 202 leaf reindexes and eight due leaves. The largest case contains 300,037 final cohort segments and 300,012 ownership intervals. Initial matching grows with leaf count; subsequent work in this sparse fixture does not. Population counts are not independent active-agent counts.

Activity density at fixed 1,000 leaves:

| Active pairs | Active leaves | Events | Advance ms | Worst 32-unit slice ms | Ledger JSON chars |
|---:|---:|---:|---:|---:|---:|
| 4 | 8 | 216 | 114 | 22 | 207,703 |
| 16 | 32 | 901 | 816 | 43 | 883,578 |
| 64 | 128 | 3,660 | 8,618 | 138 | 3,617,704 |
| 128 | 256 | 7,294 | 32,519 | 295 | 7,216,193 |

The dense results are superlinear in committed events, consistent with global desired-task reconciliation on every revision. This is a suspected major bottleneck based on code and scaling, not a CPU profiler attribution. The 120-tick run (1,000 leaves, four active pairs) produced 4,971 events in 4,167 ms of advancement; its serialized ledger was 5,420,514 characters, not an in-memory byte measurement.

Synchronized lifecycle deadlines (budget = 1):

| Due leaves | Committed events | Work units | Advance ms |
|---:|---:|---:|---:|
| 1,000 | 1,000 | 1 | 39 |
| 10,000 | 10,000 | 1 | 407 |

This confirms a work-unit budget is not a frame-time bound. Next deliver direct keyed activation deltas, localized dependency/wake invalidation and resumable same-tick mandatory phases (without allowing ordinary activations to observe an incompletely settled deadline). Profile and repeat these benchmarks, including actual native Node memory results, before claiming production readiness. No terrain or host integration is changed.

## H3H — Direct activation deltas

The scheduler now accepts keyed planner upserts/removals and retains legacy snapshot planners. Maintenance, encounters and derived conditions emit local deltas; explicit tasks directly update the heap. The dense H3G benchmark (1,000 leaves, 128 active pairs, 7,294 events) improved from 32.519 s to 3.153 s with the same history hash. These are single-run V8 measurements, not calibrated native Node benchmarks. Six targeted delta tests passed. Global dormant wake semantics and large mandatory deadline bursts remain optimization opportunities, not prerequisites for offline historical generation.

## H3I — Persistent checkpoints

`checkpoint.mjs` provides versioned lossless serialization (including BigInt and undefined), validated macro world restoration, authoritative histories, scheduler pending/dormant tasks and planner continuation hooks. Indexes are rebuilt on load. `checkpoint.node.mjs` adds checksum-verified file envelopes and temporary-file synchronization/replacement. Executable providers must be rebound; they are not deserialized from the file. Nine new core tests passed. Native filesystem round-trip/replacement/corruption tests are committed but unverified in Node.

```sh
node historical-simulator/checkpoint.test.mjs
node historical-simulator/checkpoint.node.test.mjs
node historical-simulator/checkpoint.demo.mjs verify world.json
```

## H3J — Historical initialization and branch orchestration

`ScenarioRegistry` registers versioned trusted initialize/bind providers. `HistoricalRun` advances a sequence of named absolute stage boundaries with optional work budgets, tracks stage completion and an explicitly marked playable boundary, and checkpoints the run cursor and provider version. A fork from a settled boundary clones authoritative state and pending scheduler history, records parent branch/time/event count/revision, and accepts future signals using existing registered rules. The parent is unchanged; the branch name namespaces diverging worlds with the same identity space. New rule providers or schema changes require explicit migration rather than silently swapping rules. Stage completion currently means the configured tick is fully settled, not an arbitrary scenario predicate.

The supply fixture establishes ordinary history through tick 4, then branches into normal operation and a tick-5 grid outage. The normal branch retains four living inhabitants through tick 12; the outage branch loses four at tick 9 through existing constraints. No mortality is scripted. Six scenario tests passed, including mid-stage restart, budget invariance and rejection of unsettled forks/provider version mismatches.

```sh
node historical-simulator/scenario.test.mjs
```

## H3K — Independent execution and host synchronization foundation

`HostService` exposes a single-writer service over a completed playable historical run. Simulation advancement is controlled independently from the physical host (explicit advance requests); there is no requirement to run inside a Zomboid frame or JVM. The main integration objectives are pregame historical throughput, causal consistency and temporal alignment rather than strict synchronous frame latency.

- `status` reports branch, world, committed tick, revision, event count and settled state. `advance` may be called in work slices. Host observations/commands and service checkpoints require a settled tick; no host interaction sees a partially processed ordinary activation boundary.
- `command` uses host ID, increasing sequence, world/branch, exact tick and expected revision. Supported commands acquire/release an exclusive realization lease and request exact-identity external lifecycle transitions or transfers. A retry of the latest identical request returns its original receipt; older/out-of-order/conflicting sequences reject. The revision guard is deliberately coarse. Commands are synchronous trusted single-writer operations; no historical backdating or rollback.
- Leases guarantee at most one active host representation per ordinal, not exclusive behavioral simulation. The macro world remains authoritative and continues applying ordinary aggregate effects to leased entities. Hosts must poll and reconcile location/state changes, not run an independent population. Actual physical executive authority, lease recovery/expiration, per-entity versioning and conflict policies are future integration requirements. Tokens are monotonic service-local identifiers, not authentication credentials.
- `poll` pages currently leased identities; `events` pages committed history by cursor. Host checkpointing preserves lease ownership, token counter, latest per-host receipts and the historical run. Durable retry safety extends only through the latest persisted checkpoint; no transactional write-ahead log yet.
- `host-service.node.mjs` provides a reference independent local JSON-lines process over stdin/stdout. It uses the synthetic supply scenario by default or restores a saved host checkpoint. Operations: status, advance, events, poll, command, save. Integer ordinals/ticks/tokens are decimal strings on the wire. It is not a network server, authenticated protocol, actual Zomboid adapter or production process supervisor. Native execution remains unverified.

```sh
node historical-simulator/host-service.test.mjs
node historical-simulator/host-service.node.mjs
node historical-simulator/host-service.node.mjs --load host.json
```

Example requests to stdin (one JSON object per line):
```json
{"id":1,"op":"status"}
{"id":2,"op":"advance","target":"6","budget":100}
{"id":3,"op":"events","after":0,"limit":10}
{"id":4,"op":"save","path":"host.json"}
```

Eight new host tests passed, covering playable gating, duplicate realization prevention, lease release/reacquire, stale/wrong-branch commands, exact identity transitions, retry protection, restored receipts, paginated events, unsettled boundary rejection and background lifecycle changes visible through polling.

## H4 handoff

H3J/H3K core foundations are implemented and tested in V8 source evaluation. Prioritize H4 typed causal occurrences, constrained historical elaboration and discoverable residue over further frame-centric optimization. Maintain the authored Sim De Jure versus generated De Facto distinction; no fake events or unrelated randomized narrative scenes. Build history from actual persistent entities, opportunities, environmental/institutional dependencies and consequences; do not invent contradictory history at realization time. Keep scenario/domain providers generic and separate from the host adapter. H5 is Knox/non-apocalyptic scenario calibration and H9/H10 physical integration. Do not treat synthetic supply/contact fixtures as calibrated human history. Before release, perform consolidated native Node regressions, filesystem/stdio integration tests, benchmark memory and sustained generation, and review schema/provider compatibility and checkpoint sizes. Resumable mandatory deadline phases, regional consolidation, real geographic adapters, physical ownership and production host synchronization are intentionally outstanding.

## H4A — Committed occurrences and discoverable history

`history.mjs` projects the authoritative macro event ledger into typed occurrences, preserving historical role ranges, exact ticks and region anchors, causal references, stock transactions, reserve restoration, state transitions, transfers, conditions, detail changes and creation. The mechanism is identified by existing opportunity, interaction, resource-flow, lifecycle, condition or detail identifiers; untyped external changes remain external. Reason labels are not causal evidence.

Scenario providers may declare versioned `historicalHooks` with a stable ID, residue category, facet (occurrence, participant, resource, effect) and optional exact selector. Hooks derive logical records only from matched committed facts. With no hooks, there is no residue. Each record has a deterministic event/hook/fact key, independent historical region index, and source trace. A participant trace stays at its recorded historical region after migration; a transfer arrival anchor is not a claim that workers or bystanders were present. No fabricated physical artifacts, precise routes, pairwise encounters, or narrative scenes are generated.

`HistoricalRun.history` exposes a branch-scoped archive. Completed historical stages proactively project their committed history before publishing stage completion; archive reads require a settled scheduler boundary. Live events are caught up on subsequent reads. Derived indexes are rebuilt from the existing ledger and provider hooks after restore/fork; no second authoritative event ledger or checkpoint format change. Changing hooks requires a scenario provider version change. Existing world and host checkpoints remain compatible for unchanged providers.

`elaborate({eventId,role,ordinal,count})` narrows a known occurrence to a contiguous subset of one historical role range, with exact original time, location, state and identity. This is a participant focus, not an additional occurrence, individual stock allocation or invented causal pairing. It does not mutate the world. Further constrained suboccurrence allocation, time/space witnesses, physical residue materialization and artifact lifecycle are subsequent H4 work. Discovery is by exact historical region and optional kind/time, not a query of current ownership. Sequence cursors are append-only; IDs are scoped to world and branch. Current projection retains all occurrences and residue in memory, and may be expensive for long dense histories; no statewide performance claim is made.

Run `node --test historical-simulator/*.test.mjs` for consolidated native regression coverage (including filesystem and new stdio tests). H3K baseline: all 173 core tests in 17 suites passed in V8 source evaluation. H4A adds ten history tests plus native stdio coverage. Native Node execution, filesystem/stdio and native benchmark memory remain unverified in this environment.

## H4B — Authored evidence sites, bounded elaboration, causal traces

Historical sites are declared by the scenario provider (`id`, exact baseline `region`, `medium`). A hook may target a site; an entry is generated only for a matched committed fact anchored in that exact region. An authored record is a logical entry in an explicitly authored recording feature, not a new physical object or guarantee of host availability. Sites and entries can be queried independently by site ID, region, category and historical time; no matching event means no entry. Site records are still distinct from physical realization, artifact destruction, loss and relocation, which need future world transactions. No new simulation rule is invoked by reading history.

`elaborate` includes proven role-specific state, transfer, creation, reserve or detail effects; reserve restoration is exact per participant, while aggregate stock debits are not assigned to individuals. `partitionRole` pages disjoint bounded identity ranges, even for enormous cohorts. It does not invent role pairings or new historical occurrences. `causalTrace` follows explicit ledger causes only, returning an unresolved frontier when bounded. Unrecorded causal links remain unknown.

The archive now retains compact residue references and indexes, not a duplicate of the event payloads. Facts are reprojected on retrieval. Scenario checkpoints bind the normalized hook/site contract in addition to the provider version. Legacy H3K checkpoints remain compatible for providers without history declarations; unpublished H4A checkpoints with nonempty hooks but no saved contract must be regenerated or explicitly migrated.

H4B adds eight tests covering authored sites, exact regional provenance, discovery without an occurrence ID, pagination and replay, causal ancestry, enormous cohort partitioning, creation without invented parent-child pairings, historical movement, contract mismatch and branches. Native Node 22 CI is branch-specific and verifies the original H3K baseline as well as current tests and heterogeneous benchmarks. The initial CI run (46811637991) passed 18 baseline suites and 20 H4A suites, including filesystem and host process checks. Sparse/dense/sustained heterogeneous advancement took 96 ms/2.20 s/2.10 s with peak RSS 121/142/133 MiB respectively; these are simulator baseline measurements, not archive benchmarks.

## H4C — Explicitly constrained historical batch elaboration

`history-batches.mjs` implements a versioned, opt-in elaboration rule for actual committed interactions with independent, interchangeable batches. A scenario can declare `historicalElaborations: [{id, interaction, mode:"ordered-batches-v1"}]` only when ordinal pairing is consistent with its domain constraints. The rule is not enabled automatically for arbitrary interactions. It cannot infer unknown compatibility, individual causality, parentage or interpersonal relationships.

Before historical stage publication the archive validates every matching occurrence: positive committed batch count, disjoint historical participant/creation streams, exact divisibility by batch count for each template/state stream and stock debit/credit, matching effect ranges, and resource conservation. Invalid or indivisible occurrences remain valid aggregate history but have a blocked elaboration and produce no batch-plan residue. Ready plans fix a deterministic assignment; each batch is a **consistent elaboration**, not an independently committed event. `elaborateBatch` and `partitionBatches` slice exact identities and quantities using compressed BigInt ranges; they do not mutate the world or allocate new entities. Aggregate causes are retained as aggregate causes, and no speculative intermediate stock balances are created.

A `batch-plan` historical hook can record the validated plan at an authored site or historical region, enabling independent discovery of the underlying occurrence and its consistent batch elaborations without preallocating a record per entity or per batch. Rules are bound to the scenario history contract and reproduced on restore/fork. H4B contracts without an elaboration field normalize to an empty rule set.

Seven new batch tests cover actual interaction/creation and resource accounting, independent discovery, exact batch coverage and identity conservation, invalid role/stock quotas, opt-in enforcement, 10^24 batches without dense allocation, and checkpoint/fork determinism. H4B native verification passed 21/21 suites (run 46812284773).

## H4D — Authoritative residue lifecycle

History and present discoverability are distinct. Scenario-bound authored recording sites can now contain records with mutable availability; logical traces remain nonphysical and cannot be moved or destroyed. The world binds the normalized provider history contract, and `commitResidueChange` validates the record's exact source event/hook/fact/site before admitting a transaction. A residue cannot exist just because a caller supplies an ID. The macro ledger commits typed `residue-change` events with prior/result availability, source and previous-change causal links, and affected regions. Population ownership and stock balances are unchanged. Untouched records have implicit initial availability; only changed records need authoritative overrides. Overrides are rebuilt and validated from the ledger on checkpoint load. Older checkpoints without residue changes may bind their existing scenario contract on restore.

Supported actions: explicit movement between compatible portable sites, damage (integer integrity 0–100; zero is terminal destruction), destruction, loss (unknown location, retaining last known site), and recovery at a compatible site. Sites are immovable by default; both sites must explicitly permit portable records for relocation, and media must match. There is no autonomous decay or invented physical scene. Actions are trusted domain/host evidence ingress, not proof of a particular physical mechanism or a general inventory engine.

`HistoricalArchive.discover` and `trace` still expose immutable historical provenance. `available({site|region,kind,after,limit,expectedRevision})` independently discovers present available records, with current location and integrity; subsequent pages must use the returned revision, rejecting stale snapshots. `residueState` reads authoritative availability; `changeResidue` is a settled-boundary convenience for the same macro transaction. Scheduler providers can commit changes directly during simulation. Loss/destruction removes current availability without erasing the source occurrence. Changes are branch-local and causal history persists. Current-site indexes are derived from the ledger; no second authoritative history database. Recording-site physical destruction, object realization, permissions, environmental damage models and inventory coupling remain future work.

Eight new lifecycle tests cover movement and provenance, damage/loss/recovery/terminal destruction, atomic rejection, fake IDs, logical record rejection, revision-pinned paging, checkpoint tampering, legacy restore, branches and settled boundaries.

## H4E — Locality-indexed historical hooks and archive benchmarks

Site-specific hooks are indexed by authored region. For each typed occurrence the archive considers only global hooks and hooks at its historical anchors, preserving original declaration order and the existing per-hook fact indices, residue IDs and sequences. This does not change the matching contract; sites remain exact region matches, not nearest-neighbor inference. The archive exposes cumulative event, residue, site, hook and candidate counts via `stats()`. The authoritative contract is immutable, so successful equivalence verification for availability queries is cached.

`history.bench.mjs` exercises the existing heterogeneous synthetic generator with two authored hooks at every leaf and a global transition hook. It measures settled-stage historical indexing separately from simulation advancement, paginated discovery and tracing, explicit record relocation, incremental indexing, encoded macro checkpoint size, restore and archive replay. It verifies replay equality for indexed counters and sample historical/current queries. Memory snapshots request GC under `--expose-gc`; the replayed snapshot includes both original and restored worlds. These are synthetic load tests, not calibrated history or frame-budget requirements. Run:
```sh
node --expose-gc historical-simulator/history.bench.mjs --regions=10000 --pairs=4
node --expose-gc historical-simulator/history.bench.mjs --regions=1000 --pairs=128
node --expose-gc historical-simulator/history.bench.mjs --regions=1000 --pairs=4 --ticks=120
```
All three are included in the branch-specific native workflow. The new hook-index test checks locality, global/site ordering, historical identity and replay. H4D passed the original H3K baseline and all current native suites in run 46813904869.

Native archive benchmark measurements from Node 22 CI run 46814289846 (Linux x64, one run per configuration):

| Workload | Occurrences | Residue records | Hook candidates | Archive sync | Macro checkpoint | World restore + archive replay |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 regions, 4 pairs, 12 ticks | 216 | 412 | 694 | 14.8 ms | 9.49 MiB | 585 ms |
| 1,000 regions, 128 pairs, 12 ticks | 7,294 | 14,196 | 23,416 | 252 ms | 10.54 MiB | 610 ms |
| 1,000 regions, 4 pairs, 120 ticks | 4,971 | 9,814 | 15,391 | 166 ms | 7.92 MiB | 431 ms |

The sparse case considered 694 candidates rather than 216 × 20,001 = 4,320,216 exhaustive hook/event combinations. The benchmark also committed 41/41/100 record relocations respectively and verified provenance and current-site replay. Indexed-process RSS was approximately 131/143/131 MiB; peak RSS including checkpoint serialization and simultaneous original/restored worlds was 303/263/266 MiB. Checkpoint sizes include world state, event ledger and authored history contract, not a full scheduler/host checkpoint. Results are synthetic and hardware-specific, not calibrated production capacity.

Native verification at code commit 9996623963c1da2ffc9fa9699784d2af8ef75709 passed 24/24 suites and all six heterogeneous/archive benchmark workloads. The initial H4E CI exposed a missing method-closing brace; the correction passed the full suite.

### H4 handoff to H5

The H4 baseline now covers typed occurrences, deterministic opt-in constrained elaboration, causal tracing, resource effects, independently discoverable historical residue, authoritative individual residue lifecycle, and locality-indexed archive generation/replay. H5 should begin with a generic domain calibration and explicit ordinary-world versus Knox scenario comparison, rather than add arbitrary apocalypse-specific scenes. Keep scenario/provider rules separate from core identity and history semantics. Remaining H4 extensions include general constraint-solving, bulk recording-site destruction, environmental deterioration, physical carrier/inventory coupling, more scalable present-site paging and durable archive indexing for very long histories. None should be simulated as ungrounded random meta-events.

## H5A — Synthetic ordinary district and Knox fork

`district.mjs` is a separate reference scenario provider, not an actual map or a calibrated epidemiological model. The same authored 200 human identities, farm/town/refuge, food stocks, service dependencies, roads and recording sites underpin both branches. `startDistrict()` runs ordinary history through tick 6; `forkKnox()` copies that settled prefix and introduces a declared fictional exposure at tick 7 by transitioning existing susceptible identities. No zombie population is independently spawned. `districtSnapshot` exposes regional and aggregate state counts and an optional **audit** of a maximum living target, never silently deletes people to meet a host budget.

The ordinary world uses worker-availability thresholds, bounded food production/transport, mandatory reserve exhaustion and maintenance opportunities. In the Knox branch, fictional susceptible/resistant cohorts, incubation, illness, infected death and reanimation use the existing lifecycle deadline index; contact and bite-like interactions use actual disjoint co-located participants. Resistance is to the modeled contact channel only. Alert conditions follow actual clinical/reanimated counts; bounded evacuation requires open roads and capacity at an authored refuge. Institutional staffing and supply conditions depend on population counts and declared infrastructure, not a random collapse timer. Historical records follow actual stock, condition, movement and population effects. No unrelated meta-events are created.

The parameter values, tick durations, aggregate staffing pool, food-only ordinary metabolism, deterministic exposure/contact caps and short-course infected states are **synthetic fixtures**, not historical Knox dates, biological claims or calibrated Central Valley operations. Ordinary starvation is terminal dead in this first model; only the infected corpse phase reanimates. Infected progression does not yet model separate nutrition or nonfatal recovery. Evacuation currently selects healthy cohorts and does not model vehicles, individual road travel time, outside boundary exchange, combat or horde movement. Convergence is measured explicitly and may fail; subsequent H5 passes must model those missing pathways rather than enforce a quota by fiat.

Generic macro bulk transitions/transfers and conditions now accept validated optional causal references and plain evidence; existing calls retain their original ledger shape when omitted. This supports explicit scenario evidence without changing authoritative identity semantics. Lifecycle phase ancestry is available through identity history; direct per-phase causal links are not yet synthesized.

Run `node historical-simulator/district.demo.mjs` for ordinary/Knox comparison and `node --test historical-simulator/*.test.mjs` for the consolidated regression.

## H5B — Delayed mobility, cross-region exposure and horde movement

The new `reference-district-mobile` provider (select via `startDistrict({mobile:true})`) preserves the H5A provider and checkpoints. It authors six explicit transit leaves for directed evacuation and horde routes. One cohort trip may occupy a lane at a time; departure commits actual identity transfers into the lane and schedules a persisted arrival at least `mobility.travelTicks` later (default 2). Arrival requires open roads; a closed route waits rather than teleports or discards occupants. Every arrival links the committed departures and road condition evidence. Lifecycle deadlines continue while in transit, and arrivals carry the actual current states, even if a person became ill or died. This is a travelling-cohort/carrier abstraction, not an assertion of individual vehicle or corpse handling.

Evacuation admits asymptomatic incubating citizens as well as healthy ones using exact bounded proportional cohort allocation (no targeting hidden infection); refuge capacity accounts for incoming living reservations. Horde movement is a deliberately simple fictional regional opportunity: existing reanimated cohorts may traverse declared routes toward a connected region with a larger living population, bounded by `mobility.hordeCap` (default 6). They use the same transfer and arrival machinery. Transit is a genuine co-location region for interactions and lifecycle. No new identities are allocated. Food is not carried in this reference mobility model; healthy travellers draw down existing nutrition reserves during the trip. There is no road spatial geometry, pathfinding, multi-trip lane occupancy, automatic road closure, violence/defense, or claim of calibrated mobility.

`districtSnapshot` includes transit counts in conservation and living-convergence audit. `node historical-simulator/district.demo.mjs --mobile` compares ordinary history and the mobile Knox fork. Both demo variants are included in native CI. Seven new mobility tests exercise large compressed proportional selection, ordinary controls, delayed movement, hidden exposure, cross-region contact, reservations, closure/reopening, transit lifecycle, checkpoint continuation and budget determinism.

### Verified H5A/B reference results

Native CI at code commit 59e9d314bebfd3a01c55750558c30f5e7511b71b (run 46815552404): original H3K 18/18 suites, current 26/26 suites, six heterogeneous/archive benchmarks and both scenario demos passed. The first H5B run failed an overly early test assumption: the first trip departs before secondary exposure, so the corrected test inspects the second trip and proves illness progression during travel. Per-transfer reservation evidence also now accumulates the preceding allocations in a departure.

Default configuration, at playable tick 36, from the same 200 identities and common history through tick 6:

| Scenario | Living | Reanimated | Ledger events | Residue records | Living <= 20 audit |
| --- | ---: | ---: | ---: | ---: | --- |
| Ordinary (both providers) | 200 | 0 | 117 | 151 | Not met (ordinary control, not a constraint) |
| Localized Knox (H5A) | 125 | 75 | 136 | 165 | Not met |
| Mobile Knox (H5B) | 0 | 200 | 289 | 299 | Met |

In H5A, 40 remain living at the farm, 85 at refuge, 75 reanimated at town. In H5B, 53 reanimated finish at farm and 147 at refuge; all institutions and supply dependencies are down. These are deterministic synthetic reference outcomes, not desired population quotas or canon estimates. The mobile outcome is an intentionally aggressive stress fixture with no effective defense, recovery or containment. A host's capacity audit is independent of historical simulation and must not be used to delete survivors.

### H5 continuation

H5 is not yet complete. Prioritize generic, configurable protective responses and survivor persistence; add alternative fictional disease/reanimation policy (including ordinary death during an enabled outbreak if appropriate to the scenario), explicit mortality/defense and disruption effects, and scenario parameter sensitivity. Model external movement/boundary continuity, supply transit and longer histories before claiming calibrated geographic convergence. Keep the ordinary control intact. Support actual survivors when the host can realize them; when it cannot, report the unmet convergence constraint and choose a coherent scenario policy rather than silently deleting identities. The present transit lanes are bounded cohort carriers, not individual vehicles or physical terrain routes. Do not hard-code the synthetic district rules or Knox semantics into core identity, history or terrain systems.

## H5C — Protective responses and survivor persistence

Select `startDistrict({protective:true, configuration:{protection:{...}}})` for the new versioned `reference-district-protective` provider. It extends the mobile fixture without changing the original providers or core macro-world semantics. Every district has an authored shelter and isolation leaf with independent capacity, stock and history sites. Symptomatic isolation moves existing ill people into a finite separate container; latent infection is not detected. Shelter admissions use bounded proportional selection of walking cohorts and require an authorized, secured, provisioned shelter. Ordinary nutrition drains and exact food costs remain in force; local supply routes deliver finite food using existing authoritative stock transfers. When shelter food runs low, occupants can return to the public region if food is available there. Shelter security can fail from an observed public threat combined with insufficient shelter staffing, or a declared security input; ingress moves existing reanimated identities, not arbitrary new spawns. Separate spaces do not grant immunity: contact and disease progression still occur among occupants.

Emergency response conditions depend on observed local alert and staffing. Optional abstract defensive and care interactions use distinct co-located participants, bounded capacity and finite stock debits. They commit exact identity state transitions, and can be disabled individually. Care defaults off (fictional fatal-course baseline); the optional care variant is a synthetic sensitivity experiment, not a canon or medical claim. The reference district does not model the mechanics of real-world defensive or medical actions. All newly changed populations remain in the same world identity namespace and historical evidence derives from their actual transactions.

`districtSnapshot` includes shelters and isolation facilities in conservation and living-capacity audit. Capacity audits are read-only; even if a host cannot represent survivors, no identities are removed or transitioned to satisfy the limit. `district-sensitivity.demo.mjs` compares eight deterministic configurations from an identical ordinary prefix with 0/20/100/200 host-living budgets, including a sustained 120-tick case. `district.demo.mjs --protective` provides the full comparison. Eleven regression tests cover ordinary control, disabled-policy equivalence, capacity/provenance, persistent survivors, breach and contact, stock-limited responses, optional care, food shortage, explicit security input, budget determinism and restore.

This is still synthetic: per-tick observed staffing is an aggregate public health-state pool, not individual job assignment; isolation consumes space and holds all occupants including reanimated citizens, but does not yet model guard maintenance, release/disposal, or isolation security failure. Shelter stock transfers are abstract, not travelling supply carriers. Symptomatic people cannot yet choose individual behavior or recover except the explicitly enabled fictional care rule. All three provider versions are separate so prior checkpoints remain compatible.

## H5D — Exact compressed identity transitions and ordinary-death policy

The generic macro world now exposes `identityRanges({ranges,template,state})` to resolve specified compressed identities in their actual current ownership/state, and `transitionRanges({ranges,expectedRevision,template,from,to,reason,causes,evidence})` to atomically transition the exact disjoint ranges across one or more leaves. It uses the interval ownership index and binary search of runs, never expands individual identities, and rejects stale revisions, invalid/overlapping ranges, mismatched state, invalid lifecycle edges and causal references before committing. The same transition event format, ownership namespace, reserves and historical projection remain authoritative.

Enable `configuration.protection.ordinaryDeathReanimation:1` in the protective provider to opt into a fictional post-outbreak ordinary-death policy. It scans new ledger events incrementally, schedules one causal response per relevant ordinary human death event, and uses exact current-state identity intersections. A corpse moved after death is processed at its current location; terminally destroyed identities are excluded. Deaths committed before the outbreak activation event remain ordinary dead. The policy transitions eligible dead identities to the existing infected-corpse phase, whose mandatory lifecycle timer then handles reanimation. Default remains off and the earlier providers are unchanged. This is a configurable fictional rule, not a claim of exact Knox canon or real biology. The scheduler's event cursor and pending tasks persist through checkpoint restore. Six tests cover exact cross-leaf transitions in a 10^24-identity world, atomic rejection, ordinary control, pre/post activation distinction, corpse movement and terminal exclusion, checkpoint continuation, and actual food-exhaustion deaths after route closure.

### Verified H5C/D results

Native CI run [46818190420](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46818190420) at code commit 77abde358c834c6547935a860626ae20e4155689 passed 18/18 original H3K suites, 28/28 current suites (including 11 protective-response and 6 exact-range/death-policy tests), six heterogeneous/archive benchmarks and all scenario comparisons. The first H5D run's scarcity assertion failed because finite food stocks were sufficient at tick 36. Extending the route closure to tick 120 exercises actual resource exhaustion; the corrected suite passed.

All sensitivity cases below use the same 200 identities and ordinary prefix; ordinary control retains 200 living in each comparison.

| Configuration | Tick | Living | Reanimated | Destroyed | Sheltered living | Isolated reanimated | Events | Residue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Protection disabled | 36 | 0 | 200 | 0 | 0 | 0 | 295 | 305 |
| Default | 36 | 188 | 12 | 0 | 36 | 12 | 208 | 272 |
| Default sustained | 120 | 188 | 12 | 0 | 36 | 12 | 586 | 776 |
| No isolation | 36 | 0 | 194 | 6 | 0 | 0 | 413 | 477 |
| Limited isolation | 36 | 0 | 183 | 17 | 0 | 10 | 475 | 548 |
| Isolation only | 36 | 188 | 12 | 0 | 0 | 12 | 150 | 181 |
| Optional fictional recovery | 36 | 196 | 4 | 0 | 36 | 4 | 214 | 285 |
| Shelter supply shortage | 72 | 188 | 12 | 0 | 0 | 12 | 278 | 345 |

The default protective fixture fails a host-living budget of 20 by 168 citizens and a budget of 100 by 88; a capacity of 200 accommodates it. This is reported, never enforced by deletion or forced mortality. The result is especially sensitive to isolation: the current isolation leaves retain their reanimated occupants indefinitely and lack a maintenance/security/release lifecycle. These values are synthetic sensitivity results, not a calibrated survival target.

### H5E continuation

Prioritize generic regional boundary exchange and population continuity, then travelling resource deliveries and maintenance/security of institutional facilities (including isolation). Introduce differentiated long-term survival and ordinary mortality providers, grounded in actual resources and events; retain the ordinary control and versioned provider compatibility. Keep host admission/realization limits distinct from world truth and avoid a predetermined living quota. The reference fixtures are not geography importers, calibrated disease models, complete civilian behavior models or a native Zomboid adapter. Individual professions/relationships, real geographic routes, physical objects and host-side integration remain future work.

## H5E — Regional continuity, travelling stock, finite isolation maintenance

The fourth versioned provider, `startDistrict({regional:true,configuration:{regional:{...}}})`, adds a synthetic adjacent area with 60 authored citizens to the existing 200. The root owns nested local, adjacent and transit areas; no boundary ingress creates citizens or drops their identity. Directed boundary routes carry actual population ranges and lifecycle reserves through the existing delayed travel leaves. During ordinary history a configurable periodic gross travel demand allows bidirectional exchange; this is not a claim that the same people commute back. After a local alert, migration toward an unalerted destination is possible; horde movement uses the existing state-based route opportunity. Destination living capacity includes incoming reservations. The adjacent area has its own institutional observations, food, shelter, isolation and historical record sites.

`shipments.mjs` implements a reusable delayed resource route provider over existing macro stock transactions. One consignment per dedicated cargo lane moves actual integer stock at dispatch, owns it during transit, then delivers it after a minimum travel time. Dispatch and arrival have independently declared condition requirements; arrival can wait for an open route or destination stock room. The source retains a declared floor and cargo is never duplicated, clipped or discarded. The persisted arrival manifest is checked against the actual dispatch event and current lane stock before committing. The regional fixture uses this for farm-to-public food delivery (local shelter supply still uses the earlier abstract direct transfers). No physical vehicle, driver assignment, route geometry, concurrent consignments, cargo spoilage or loss mechanism is implied.

Regional isolation now needs finite maintenance stock and sufficient observed public workforce each occupied tick. Service converts stock into spent maintenance stock; failure changes the actual security condition and releases bounded existing ill/reanimated/corpse identities into the surrounding region. Failed isolation stops admitting patients. The fixture deliberately has no maintenance resupply/repair or corpse disposal yet; it exposes the consequence of finite support rather than guaranteeing indefinite containment. Other providers keep their previous behavior and checkpoints.

Regional snapshot includes all citizen states in all leaves, including in transit, and reports cargo stock separately. Eight regression cases cover shipment conservation, delay/closure, destination headroom, restore, manifest validation, nested area continuity, ordinary control, outbreak propagation, isolation maintenance and deterministic budget/restore behavior. Run `node historical-simulator/district-regional.demo.mjs` for the regional sensitivity comparison.

### Verified H5E results and H5F handoff

Native CI [46820034248](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46820034248) at code commit 18e256e1cadfed10eab205fe1658bcd868999ca4 passed 18/18 original H3K suites, 29/29 current native suites (including eight regional/shipments tests), six existing benchmark workloads and all district sensitivity comparisons. The independent geography workflow is not modified.

All regional comparisons start with the same 260 identities and a common ordinary prefix through tick 6. The ordinary control retains 260 living in every comparison.

| Configuration | Tick | Living | Reanimated | Awaiting reanimation | Ordinary dead | Destroyed | Isolation failures | Events | Residue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 36 | 150 | 81 | 20 | 0 | 9 | 2 | 520 | 605 |
| Default sustained | 120 | 0 | 240 | 0 | 0 | 20 | 3 | 790 | 912 |
| No isolation upkeep | 36 | 0 | 253 | 0 | 0 | 7 | 3 | 616 | 674 |
| Extended isolation upkeep | 120 | 0 | 168 | 0 | 81 | 11 | 3 | 745 | 887 |

The default tick-36 snapshot includes 33 clinically ill citizens within its 150 living. It has 57 living in protective facilities, 29 shipment dispatches and 29 arrivals, and 11 committed boundary arrivals. All totals conserve 260 identities. These are fixture outcomes rather than desired canon or gameplay quotas. Extended maintenance stock alone is insufficient because observed public staffing can still fail; collapse of the sole agricultural supply hub also leaves ordinary mortality possible. The optional ordinary-death reanimation policy is disabled in these comparisons.

The current provider uses a closed, nested synthetic two-area world, not independently federated simulation shards or arbitrary external population ingress. Boundary migration is a bounded gross demand fixture, not household/job/commuter identity behavior. The shipment service allows one outstanding consignment per dedicated route, requires whole-consignment delivery, and currently polls periodic routes and blocked arrivals. It is not yet a large-world demand-driven logistics scheduler; cargo lane mutations outside the provider are rejected at arrival by manifest consistency checks rather than reconciled as losses. Isolation maintenance is a finite local stock conversion and an aggregate public staffing threshold, not actual assigned workers, repair, resupply or staffed patient disposition.

For H5F, prioritize institutional and livelihood continuity: assigned persistent workers/roles, finite support with replenishment and restoration, alternative supply paths/local production, shelter/isolated occupant disposition and differentiated long-term survival. Build a regional (not just global) living-capacity audit that distinguishes simulation truth from host realization. Then calibrate against geographic/demographic inputs and stress multi-area scheduling; do not force any predetermined survivor count or convert ordinary deaths unless the explicit fictional policy requires it. Earlier H5A–D providers remain independent baseline controls. No Zomboid integration or terrain changes in H5E.

## H5F — Persistent occupations, livelihoods, institutional continuity and regional capacity auditing

Select `startDistrict({livelihood:true,configuration:{livelihood:{...}}})` for the fifth versioned reference provider. H5A–E providers remain unchanged. The new provider uses existing authoritative group membership to assign disjoint food-producer and service-worker occupations to exact initial citizen ranges. Membership persists across movement and all lifecycle states. Only assigned, presently healthy citizens physically in a service region count as available. Food skills are portable across public regions and (optionally) sheltered regions. The staffing condition is based on available assigned service workers rather than an undifferentiated healthy population. Assignments and rates are synthetic configuration, not actual demographics.

The generic macro API exposes `groupMembers(id)` without enumerating individual identities. `commitResourceFlow` accepts optional exact `workers.ranges` and `workers.group`; it validates current region, template, state, count, disjoint intervals and membership before committing. Earlier count-selected worker transactions remain supported. Actual worker ranges appear in the committed resource-flow participant role and individual history. Work is divided into homogeneous state batches. The livelihood provider allocates finite service labor across replenishment and repair; the maintenance/repair conversion records an exact actor, with the supporting available staff recorded in evidence rather than as additional participant roles.

Assigned local food production uses an explicit agricultural boundary, per-worker output and destination stock headroom. The former single-hub food production rule is disabled for this provider. Earlier delayed shipment routes remain supplemental. Local shelter deliveries require actual stock and security/authorization, not continued access to the central farm. The native ordinary control with the farm road closed from tick 6 conserves and sustains all 260 living through tick 120, with no further shipment dispatches and continuing local production in town, refuge and adjacent area.

Isolation replenishment converts finite repair material into maintenance stock with assigned labor, preserving integer stock balance across repair material, maintenance and spent maintenance. A failed empty facility can be restored only when the public region has sufficient assigned available staff, no observed reanimated citizens, and the required material. The security restoration links the actual committed repair transaction. Failed facilities continue bounded egress of actual occupant identities and cease admission until repaired. Recovery/terminal disposition, ongoing material manufacturing, repair beyond isolation, training and role reassignment are not yet implemented.

`regionalCapacityAudit(world,{zones,template,states})` is a read-only generic audit of disjoint geographic zones. It validates state selections and budgets, rejects overlapping zones, reports per-zone excess and uncovered living populations, and never mutates or trims authoritative citizens. Complete geographic coverage is reported separately from eligible-population coverage. It is an analytical limit, not a realization lease allocator.

### Verified H5F results

Native CI [46821733770](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46821733770) at code commit 6a0cd0e32df56e6de62eb9db0c3859be4e3bfbe8 passed the original H3K 18/18 suites, current 30/30 native suites, nine new H5F cases, all six existing benchmark workloads and every scenario comparison. The first H5F regression assumed the default outbreak would retain enough assigned service workers to replenish supplies. It did not. A separate configured success-path fixture verifies actual replenishment, while default parameters were preserved. Native tests also verify exact worker membership, atomic rejection, group continuity, ordinary control, successful repair, no-material repair rejection, material conservation, overlapping/uncovered capacity zones and deterministic checkpoint/budget continuation.

| Configuration | Tick | Ordinary living | Knox living | Reanimated | Destroyed | Food production events | Replenishment events | Isolation failures | Events | Residue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 36 | 260 | 0 | 256 | 4 | 140 | 0 | 3 | 717 | 777 |
| Default sustained | 120 | 260 | 0 | 256 | 4 | 140 | 0 | 3 | 726 | 795 |
| No repair material | 120 | 260 | 0 | 256 | 4 | 140 | 0 | 3 | 726 | 795 |
| Extended support | 120 | 260 | 0 | 256 | 4 | 140 | 0 | 3 | 726 | 795 |
| Retained workforce fixture | 120 | 260 | 0 | 248 | 12 | 367 | 43 | 2 | 1012 | 1115 |

All runs conserve 260 identities. The retained-workforce comparison changes several fixture parameters (townStaff=50, contactCap=1, evacuationCap=1, boundaryCap=0, isolationGuardStaff=1, shelterAdmission=0), so is not a single-variable causal sensitivity experiment. Successful empty-facility repair is exercised by a separate explicit fixture; it does not happen in these outbreak runs. These outcomes are not calibrated or desirable mortality rates. No host capacity limit forces an outcome. The default leaves substantial food in storage yet loses service capacity early. Deterministic contiguous ordinal selection for exposure and movement can correlate strongly with contiguous occupation allocations. This is an important modeling flaw, not proof that actual trained workers would be preferentially lost. The present assigned-group query resolves group ranges for each region; no dedicated occupational locality cache or large-area benchmark yet exists. Local production is a deliberately simplified labor-bounded boundary, without land, crop cycles, inputs or weather.

### H5G continuation

Address occupation-correlated selection first: exact-range transfer and stratified opportunity/interaction selection preserving identity without per-person enumeration; verify compressed deterministic selection does not inadvertently favor a particular occupation absent a domain rule. Add configurable recruitment/training, workforce retention and reassignment with committed role changes, patient/corpse disposition, diversified sustainable supply and meaningful survivor persistence. Avoid hard-coded Knox policy in generic core. Then focus on authored geographic/demographic inputs and measured many-area scheduling. The current reference scenario is not a calibrated statewide simulation or physical Zomboid adapter. H5F is verified; H5 remains in progress.

## H5G.1 — Exact range selection and stratified exposure

Verified code f776f76a1b3922dce6d2f8b0f75035118b0072a4, native CI [46822693427](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46822693427): 31/31 native suites, original H3K 18/18, six benchmark workloads and all comparisons passed. The generic exact transfer and interaction participant APIs accept disjoint identity ranges, validate state/location/count, preserve ownership and lifecycle reserves, and retain earlier count-based APIs. The versioned adaptive provider uses proportional quota allocation across declared disjoint occupation strata and their complement, with hashed tie breaks and circular compressed interval selection. It does not enumerate citizens or promise independent sampling or fairness for undeclared characteristics.

| Selection | Initial service/food/other exposure | Living tick 36 | Living tick 120 |
| --- | --- | ---: | ---: |
| Ordinal-first | 8 / 0 / 0 | 0 | 0 |
| Stratified | 2 / 2 / 4 | 46 | 36 |

Both begin with the same 260 identities and eight exposures. The ordinary control retains all 260. These are deterministic synthetic outcomes, not calibrated survival estimates.

## H5G.2 — Occupational evolution

Select `startDistrict({workforce:true,configuration:{workforce:{...}}})` for the seventh versioned reference provider. It retains the adaptive provider's selection and local institutions, adds exclusive occupational training groups, and records membership evolution with the generic `commitGroupChange()` transaction. Exact current leaf/template/state and disjoint membership are checked; optional instructor ranges must belong to the declared group and be distinct from trainees, and finite resource costs commit atomically. The event has a typed membership effect and member/instructor historical roles, and is discoverable through authored occupation-record hooks. Mutable groups retain initial ranges and last event references; checkpoint restore replays membership deltas and validates final membership and instructor membership. Earlier provider contracts are not changed.

Recruitment observes deficits in assigned public-region workforces; first considers unassigned healthy citizens, then a surplus from the other occupation if no unassigned candidates remain. Enrollment consumes finite local training material and has bounded cohort size/instructor capacity. One outstanding course per public region is persisted in scheduler state. Completion after the configured delay rechecks location, health, current training membership and available qualified instructors. Qualified identities enter the occupation; interrupted identities return to their previous group or unassigned status at their actual current location. All completion/interruption events causally reference enrollment. No identities are created or discarded.

### Verified H5G.2 results

Native CI [46823592378](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46823592378) at code commit 1367c1e1910fedc06cb6b55b9030cfb2a0370a20: original H3K 18/18, current native 32/32 suites, six new occupational tests, six benchmark workloads and all scenario comparisons passed. The initial timing test failed because an unrelated boundary arrival changed staffing; the focused test now disables periodic boundary exchange, while outbreak comparisons retain it.

| Configuration | Tick | Ordinary living | Knox living | Enrollments (participants) | Qualified | Interrupted | Events | Residue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 36 | 260 | 52 | 16 | 9 | 7 | 1093 | 1210 |
| Default sustained | 120 | 260 | 36 | 16 | 9 | 7 | 1261 | 1429 |
| Training disabled | 120 | 260 | 36 | 0 | 0 | 0 | 1208 | 1364 |
| Larger courses | 120 | 260 | 36 | 27 | 12 | 15 | 1246 | 1412 |

The enrollment counts are cumulative participant occurrences, not necessarily distinct people. Training does not guarantee increased survival. Larger courses alter both cap and material supply. No host population quotas force these outcomes.

Limitations: occupations are mutually exclusive for this provider; training is a synthetic short-course policy, not a detailed skill taxonomy. Instructors must be present at enrollment and completion but are not reserved throughout the course, and may perform ordinary work in the same tick. The group ledger validates membership deltas rather than reconstructing the complete historical physical world. Reassignment from a surplus occupation is implemented but lacks a dedicated regression exercising that branch. Training is not yet a general persistent household/job schedule, and no additional retention policy, patient disposition or regional demographic calibration is introduced here. The reference fixture remains small and synthetic.

### H5G continuation

Prioritize dedicated surplus-reassignment and instructor-loss fixtures, explicit labor/time opportunity constraints and sustainable survivor behavior, including patient recovery/disposition and institutional service restoration with actual supporting participants. Then move toward geographic/demographic ingestion and measured many-area workloads rather than multiplying closed-district variants indefinitely. Preserve prior versioned scenarios, independent simulation contracts and the native/terrain branch separation.

## H5G.3 — Exclusive labor and instructor continuity

Select `startDistrict({laborConstrained:true,configuration:{workforce:{...}}})` for the eighth versioned provider, `reference-district-labor`. It retains the earlier adaptive and occupational mechanisms and introduces a reusable provider-side `LaborCalendar`. Exact compressed identity ranges are reserved over half-open tick intervals, checked for overlap and world identity bounds, and excluded from subsequent available-workforce selection. Reservations follow identities across containers. The calendar is persisted in the workforce scheduler checkpoint; invalid or conflicting restored claims are rejected. It does not prevent population movement, infection or mandatory lifecycle progression.

Courses reserve their actual instructors and trainees from enrollment through the scheduled completion tick. Recruitment precedes institutional staffing observations in this provider; observations and economic/institutional work use unreserved, healthy assigned people. A periodic monitor checks original instructor membership, health and co-location. Loss of any original instructor cancels the course, releases reservations and interrupts remaining trainee memberships at their current locations; no substitution is silently assumed. Completed courses reserve their final tick, and resource-production/maintenance/repair claims last one tick. Earlier providers retain their previous course rules and output contracts.

The generic macro resource-flow API optionally accepts exact supporting worker ranges, with membership, state, location and distinctness validation before stock mutation. Supporting roles are projected into historical occurrences and individual citizen history. The constrained provider uses these roles for maintenance and repair, and claims the entire supporting workforce, not just the primary actor.

Native CI [46824946462](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46824946462), verified code 2972a69e2073d16017a657f4e0be46cf982814f0: original H3K 18/18 suites, consolidated 33/33 native suites, seven new H5G.3 tests, six existing benchmark workloads and all scenario comparisons passed. New tests cover compressed 10^24 identity reservations, overlap and invalid restore rejection, exact support roles and atomic rejection, early instructor loss despite available substitutes, surplus occupation reassignment, absence of concurrent course/economic work, maintenance/repair support history, deterministic restore and no duplicate same-tick economic workers in the outbreak fixture.

| Provider | Tick | Ordinary living | Knox living | Enrolled | Qualified | Interrupted | Instructor-loss interruptions | Support events | Events | Residue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Workforce | 36 | 260 | 52 | 16 | 9 | 7 | 0 | 0 | 1093 | 1210 |
| Workforce | 120 | 260 | 36 | 16 | 9 | 7 | 0 | 0 | 1261 | 1429 |
| Labor constrained | 36 | 260 | 45 | 21 | 7 | 14 | 14 | 17 | 1074 | 1190 |
| Labor constrained | 120 | 260 | 36 | 21 | 7 | 14 | 14 | 17 | 1219 | 1383 |

All conserve 260 citizens. Counts of training participants are cumulative occurrences. Earlier provider does not monitor instructor loss, so its zero instructor-loss count is not a comparison of observed instructor mortality. Training/production/service claims are enforced by this provider, not a universal mandatory labor law in MacroWorld; existing defensive/contact interactions, travel, personal care and external host actions are not reserved by this calendar. Staffing observations are tick-granular, instructors are observed once per tick, and labor does not represent continuous physical time. Claims are checked for overlap and validity on restore, but the calendar does not yet replay its full claim ledger or cross-validate every claim against its originating occurrence. Training interruption policy is intentionally conservative and can release labor at the interruption tick; more nuanced partial courses and substitution are future policies. The scenario remains synthetic and outcomes are not calibrated population forecasts.

### H5G.4 continuation

Prioritize patient/recovered/deceased occupant disposition, bounded institutional care and disposal services with exact identities and shared labor/material constraints. Avoid making recovery or deaths contingent on host population limits. Then introduce sustainable survivor livelihoods and generalized geographic/demographic ingestion, and benchmark many-area scheduling and locality of membership/labor queries rather than expanding closed-district examples indefinitely. H5G.1–3 are verified; remaining H5 acceptance is not complete. No native Zomboid or terrain work is modified.

## H5G.4 — Patient services and persistent disposition

Select `startDistrict({patients:true,configuration:{patients:{...}}})` for the ninth versioned provider, `reference-district-patients`. The provider extends H5G.3 with real mortuary leaves in each public area's hierarchy, bounded patient services, isolation food supplies and discoverable patient/disposition records.

The generic `commitResourceFlow` API accepts an optional exact subject effect when a production transaction has workers and finite inputs. It validates subject ownership, template/state, distinctness from workers, leaf destinations, allowed interaction lifecycle edges, resource stocks and conditions before committing. A successful occurrence can change a subject's state, transfer their exact identities or do both while committing the stock changes. Source/destination changes invalidate relevant regional planners; lifecycle reserves and the ownership index remain authoritative. Historical projection exposes subject roles, state effects and transfer effects. Existing resource-flow requests retain their old event shape.

Services are bounded by per-tick limits, currently available assigned service workers and finite local material stocks, with one worker per serviced subject. Workers reserve their tick in the shared labor calendar. Recovery is explicitly fictional and **disabled by default** (recoveryCap=0, recoveryMaterial=0); enabling it allows a configured ill-to-resistant transition only in secured isolation without modeled active infected remains. Containment is an abstract configurable fictional terminal-state service (default cap 1, material 12), distinct from recovery or ordinary-death conversion. No physical tactics are modeled. Discharge admits healthy subjects to the public district or a secured shelter with room, sufficient observed food and no modeled illness/reanimated/infected-corpse threats at the destination. Isolation food has a finite local supply route. Mortuary disposition transfers only dead/destroyed identities into an authored mortuary leaf with finite occupancy; active infected states are not eligible. Material conversion is accounted for in spent stocks. Same-tick services affecting overlapping subject intervals explicitly reference the earlier service occurrence.

### Verified H5G.4 results

Native CI [46825952871](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46825952871), code commit 3cd4c51ccec3927f0cd78d538b991fe6d393834b: original H3K 18/18 suites, consolidated 34/34 native suites, eight new patient service tests, all six existing benchmark workloads and all scenario comparisons passed. The initial test incorrectly expected the infected-corpse state at tick 15 even though mandatory reanimation occurs at that tick; the test was corrected to check corpse state at tick 14 and reanimation at tick 15. Tests also verify atomic rejection, recovery/discharge causality, containment/mortuary causality, ordinary dead identities staying dead in the ordinary world, finite mortuary capacity, zero material behavior, isolation nutrition, deterministic checkpoint restoration and no duplicate same-tick economic/service workers.

| Configuration | Tick | Ordinary living | Knox living | Reanimated | Destroyed | Ordinary dead | Recovery | Discharge | Containment | Mortuary occupants | Events | Residue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 36 | 260 | 56 | 164 | 15 | 0 | 0 | 0 | 7 | 5 | 1112 | 1243 |
| Default sustained | 120 | 260 | 36 | 209 | 15 | 0 | 0 | 0 | 7 | 5 | 1259 | 1438 |
| No containment | 120 | 260 | 36 | 211 | 13 | 0 | 0 | 0 | 0 | 5 | 1291 | 1467 |
| Optional recovery | 120 | 260 | 114 | 112 | 30 | 4 | 22 | 18 | 11 | 14 | 1508 | 1797 |

All runs conserve 260 identities; the tick-36 default also contains 25 infected corpses. Service counts are cumulative subject occurrences, not necessarily unique identities. Recovery sensitivity is a fictional alternative policy, not Knox canon, a real treatment claim or a calibrated survival forecast. Ordinary control remains 260 living in every comparison.

Limitations: service workers remain assigned to the public service region rather than physically entering an isolation room; service transactions are instantaneous within one tick and represent abstract local access, not physical movement/exposure, shifts, qualifications, clinical care or burial logistics. Mortuary occupancy is persistent but not physical grave generation. Service materials are finite initial stocks, without manufacturing/resupply. Discharge uses observed food availability rather than reserving a meal per admission, and shelter capacity is enforced but public discharge is not a public living-capacity reservation. Isolation food replenishes even when empty. Same-tick explicit patient-service causal links are present; cross-tick subject history remains discoverable by exact identity, rather than a dedicated indexed latest-subject-cause query. The optional ordinary-death policy still operates on its earlier transition-event contract; the new provider does not generate ordinary deaths via the resource-flow subject mechanism. Labor reservations do not yet govern every defensive encounter or movement. Prior provider contracts remain compatible; no host quota forces an outcome.

### H5G.5 continuation

Shift toward sustainable survivor communities: actual resource and labor continuity over longer horizons, explicit protected community access and rehabilitation of failed institutions, rather than assuming safety or guaranteed survivor quotas. Prefer one generalizable mechanism plus tests and a larger multi-area workload over another sprawling closed-district fixture. Then move toward geographic/demographic ingestion, scalable local membership/labor queries and measured many-area scheduling. H5G.1–4 are verified; H5 remains incomplete. No terrain/native adapter changes.

## H5G.5 — Sustainable material continuity and local workforce queries

Select `startDistrict({community:true,configuration:{community:{...}}})` for the tenth versioned provider, `reference-district-community`. The reusable `CommunitySupply` provider accepts explicitly declared local raw-stock capacity, renewable boundary yield, recipe input/output ratios, product stock targets, per-period batch caps, and assigned worker groups. Manufacturing consumes actual raw material and exclusive available labor. It does not reset spent stocks. The district adapter replenishes repair, training, disposition and discharge materials; recovery and fictional containment materials are deliberately excluded. Renewal is a simplified declared boundary source, not an agricultural/extraction/industrial model. Shelter rehabilitation consumes repair material and reserves validated supporting workers before changing the security condition, only when staffed and without observed active threats in public district and shelter. A focused test demonstrates restoration and subsequent replenishment of the spent material, with all 260 ordinary citizens remaining alive.

Generic `groupRanges(id,{region,template,state})` intersects the requested local runs with the sorted group membership intervals via binary search. It avoids resolving the entire group's ownership just to find a local workforce. The livelihood provider uses this query; earlier native regressions pass. Exact local membership after transfer and membership change is tested with a compressed 10^24 population. Other consumers (workforce recruitment, protection, worker transaction validation and the labor calendar) retain some global scans; the new query is not a comprehensive locality optimization.

### Verified H5G.5 results

Native CI [46827155953](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46827155953) at code commit 8180baf9e6b85a553053d94dd577a1b2827195fc: original H3K 18/18, consolidated native 35/35 suites, six new community tests, six earlier benchmark workloads, four community comparisons and two larger supply workloads passed.

| Configuration | Tick | Ordinary living | Knox living | Reanimated | Destroyed | Raw renewal | Manufactured units | Events | Residue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 120 | 260 | 36 | 208 | 16 | 129 | 33 | 1302 | 1508 |
| No renewal | 120 | 260 | 36 | 209 | 15 | 0 | 32 | 1265 | 1465 |
| No conversion | 120 | 260 | 36 | 209 | 15 | 96 | 0 | 1260 | 1438 |
| Default sustained | 360 | 260 | 36 | 208 | 16 | 129 | 33 | 1542 | 1748 |

All conserve 260 identities. No shelter rehabilitation occurs in these default outbreak comparisons; repair is exercised in the explicit ordinary failure fixture. The default sustained comparison exhibits survivor persistence, not proof of a fully self-sustaining social economy: aggregate renewal and manufacture do not increase between ticks 120 and 360. Separate controlled supply fixtures demonstrate ongoing demand of 240 units over 120 ticks with finite initial stock of two units and declared renewal, versus only two units without renewal and zero finished goods without workers. No fictional recovery is enabled and no population quota is enforced.

### Larger supply workload

`node historical-simulator/community-supply.bench.mjs <sites> <ticks>` exercises one generic manufacturing site and ongoing material demand per independent district, with 1,000 persistent identities and 100 assigned workers per district. Shared macro world, scheduler, membership lookup and labor calendar. Node 22 Linux CI:

| Districts | Population | Ticks | Activations | Events | Consumed goods | Initialization ms | Simulation ms | Peak RSS MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 128 | 128000 | 60 | 15360 | 23040 | 30720 | 13.34 | 996.66 | 128.03 |
| 512 | 512000 | 30 | 30720 | 46080 | 61440 | 41.78 | 2462.16 | 179.89 |

These workloads verify exact population and expected material throughput, not geographic realism or the performance of the complete outbreak provider. There is no interdistrict movement, lifecycle pressure, history archive projection or checkpoint replay in this particular benchmark; previous separate benchmarks and district regressions cover those mechanisms. Labor claims currently scan active claims; worker membership validation can still copy global intervals. Timing is a single CI measurement, not a hardware or frame-rate guarantee.

### H5H continuation — geographic ingestion and many-area integration

H5G.1–5 are verified. Stop expanding the closed district as the primary development target. Next introduce a versioned declarative geography/demographic input contract, nested administrative/geographic regions and explicit directed connections, population conservation and provenance validation, and a generic multi-area provider consuming authored data rather than hard-coded farm/town/refuge names. Start with synthetic fixtures and repository geographic data where appropriate; do not claim actual Turlock/California population calibration without sourced inputs and validation. Combine mobility, resources, exposure and historical archive in measured multi-area workloads. Profile remaining global membership/claim scans and improve locality on evidence. Preserve independent historical/live engine and adapter separation, no main/terrain changes. H5 is not complete until input/scale/calibration gates are addressed.

## H5H — Versioned geographic inputs and integrated many-area provider

The independent `geographic-world` provider (version 1) now consumes declarative `historical-geography` version 1 datasets. `geography.mjs` validates and canonicalizes dated provenance, a nested administrative tree rooted at world, leaf demographic/economic populations, explicit directed links, and scenario policy. Counts are exact BigInts; JSON can represent them as decimal strings using `stringifyGeography` and `parseGeography`. Parent counts must reconcile to children and do not allocate additional citizens. Reject unknown sources, duplicate IDs/links, cyclic or disconnected geography, impossible compositions and capacities, and invalid dates. Input ordering is canonical; a restored run must bind the exact normalized dataset.

`geographic-world.mjs` exposes `makeGeographicRegistry(data)`, `startGeographic(data,options)`, `forkGeographicKnox(run,options)`, and `geographicSnapshot(run)`. Ordinary simulation and the fictional Knox fork share the same historical prefix and citizens. Independent providers implement exact cohort movements with finite destination reservations, travel time and carried food; delayed conserved cargo; exclusive initial occupation groups and local worker/stock transactions; institutional staffing, alert and operating capacity; mandatory lifecycle and resource requirements; local co-location exposure and horde movement. Travel lanes and cargo locations are part of the same authoritative macro world. Route closure postpones arrivals rather than erasing identities or stocks. Typed committed effects feed historical register hooks; residue discovery remains independent from the occurrence log. No survivor quota is used. The ten versioned district providers retain their existing behavior and continue as regression controls.

```js
import {readFileSync} from "node:fs";
import {parseGeography,geographyAudit} from "./historical-simulator/geography.mjs";
import {startGeographic,forkGeographicKnox,geographicSnapshot} from "./historical-simulator/geographic-world.mjs";
const data = parseGeography(readFileSync("./historical-simulator/california-2020.geography.json","utf8"));
console.log(geographyAudit(data));
const ordinary = startGeographic(data);
ordinary.advance(); // settle the common prefix
const knox = forkGeographicKnox(ordinary,{region:"turlock",count:8,playableAt:36n});
while (!knox.status().complete) knox.advance({budget:2048});
console.log(geographicSnapshot(knox));
```

H5H native CI [46829157909](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46829157909) at code commit 0aa5173c170725935433a4070696994718da82e0 verified 18/18 original H3K tests, 41/41 consolidated native tests and eleven benchmark workloads. The first new test run failed because the test mutated a shared configuration object; independent fixture construction corrected that issue. Travel supplies are charged to origin, consumed while traveling and returned to destination on arrival.

## H5I — Sourced California input and consolidated acceptance

`california-2020.geography.json` is a standalone authored JSON dataset, not an engine hard-coded map. It contains all 58 counties with sourced 2020 Census population controls, totaling 39,538,223. Stanislaus County (552,878) splits into Turlock (72,740), Modesto (218,464), and a disjoint remainder (261,674), yielding 60 population leaves. The statewide county table comes from [Census TIGERweb](https://tigerweb.geo.census.gov/tigerwebmain/Files/bas26/tigerweb_bas26_county_2020_tab20_ca.html). The [California DOF Stanislaus 2020 Census PL 94-171 profile](https://dof.ca.gov/media/docs/forecasting/Demographics/2020-census-data/2020Census_PL942020_Profile_Calif_Stanislaus.pdf) supplies the place controls and Turlock age/housing counts: 54,702 age 18+, 18,038 under 18, 25,105 housing units, 24,163 occupied housing units and 1,979 group quarters residents. Age groups allocate persistent exact membership ranges; only assigned adults enter initial occupational groups in areas with age input. The groups persist through movement and lifecycle changes. Housing and group quarters totals are retained as descriptive controls; individual households and buildings are not yet synthesized. Unknown demographic areas are not assigned invented observed age totals.

The authored graph contains 14 directed abstract SR-99 corridor links, including Turlock and Modesto; it does not claim comprehensive statewide road connectivity. All economic quantities, occupational allocation rates, transport demands, and fictional outbreak parameters are explicitly sourced as model assumptions. Census date April 1, 2020 is a reproducible population baseline, not a choice of game canon date or a current population estimate. The earlier four-area coarse California fixture remains available for comparison. The generic engine has no California-specific provider logic. External terminal transitions from infected corpse/reanimated to destroyed remain supported in the geographic template.

Native CI [46830107914](https://github.com/stoffeldaniel96/central-valley-zomboid/actions/runs/46830107914) at implementation commit 4f15afac897310f55fa83cd5c3fb5044e5527db5 passed original H3K 18/18, consolidated native 42/42, all district comparisons and thirteen benchmark workloads (eight earlier, five integrated). New regressions cover exact administrative reconciliation and provenance rejection, ordinary and Knox common prefix, transfer/stock causality, independently discoverable residue, checkpoint continuation under varying budgets, delayed routes and JSON/statewide demographic validation. CI uses Node 22 on Linux.

| Integrated workload | Leaves | Identities | Ticks | Affected areas | Knox living | Reanimated | Events | Residue | Simulation ms | Peak RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Regional ring | 32 | 320000 | 24 | 2 | 319876 | 68 | 2899 | 4273 | 2599.40 | 181.68 |
| Statewide-scale ring | 128 | 40000000 | 18 | 1 | 39999976 | 8 | 8150 | 12309 | 5845.54 | 311.11 |
| Coarse California | 4 | 39538223 | 24 | 2 | 39538099 | 68 | 437 | 533 | 451.28 | 89.96 |
| Authored California counties | 60 | 39538223 | 24 | 2 | 39538099 | 68 | 3187 | 3917 | 2471.49 | 184.74 |
| Propagation stress ring | 32 | 32000 | 48 | 11 | 25341 | 6062 | 11918 | 17180 | 14642.75 | 321.98 |

All ordinary controls retain their entire living population; all Knox branches conserve every citizen across living, infected, dead, reanimated and destroyed states. Affected areas contain incubating, ill, infected-corpse or reanimated identities at the final observation; they are not cumulative. The stress uses a 100-identity introduction, higher synthetic interaction and route capacities, and 48 ticks, not a fitted prediction. It records 1,315 completed population transfers, 614 shipment arrivals and 97 emergency service transactions; the county workload records 178, 70 and 17 respectively. Counts refer to occurrences, not unique individuals. Simulation time covers advancement of the shared prefix, fork and completion of both branches including archive handling; initialization is excluded. These single-run measurements characterize compressed population and event workload, not full simultaneous statewide outbreak pressure, fixed tick duration, live frame-time promises, or per-individual dense simulation.

### H5 acceptance disposition

H5 reference-engine acceptance is complete at the verified H5I implementation: authored inputs, persistent demographic identities, multi-area ordinary/Knox simulation with integrated movement/resources/institutions/outbreak/history, and measured geographic and synthetic scale controls. Stop adding closed-district variants as a prerequisite for H6. Existing district policy features (training calendars, care, disposition, shelter rehabilitation, community manufacture) remain available and regression-tested but are not all composed into the geographic provider. Initial role allocation and service policies in that provider are deliberately simpler. Remaining substantive follow-on work: block/tract-scale Turlock refinement, actual facility/building and road graph import, complete age/household and occupation inputs, observed origin-destination flows and resource/institutional calibration, broader policy composition, and sustained widespread statewide pressure/fragmentation profiling. No claim of a calibrated Knox outcome, real-time California execution or native gameplay integration is made. Host realization limits must remain audits/leases rather than a mechanism to force mortality or predetermined survivor totals.

### H6 consolidated handoff

Begin the standalone inspector against the verified implementation above and this README. Use the independent simulator interfaces and preserve the versioned registry/checkpoint contracts; do not modify main, native Zomboid integration or continuous-elevation. H6 should expose the authored geography tree and source/assumption coverage, ordinary versus Knox branch comparison, settled time/bounded progression controls, regional state counts and living-capacity audits, directed travel and horde flows including in-transit cohorts, cargo stocks and conservation, institutional condition and service traces, and exact citizen/occurrence/residue discovery. Use paginated or range-backed queries; never enumerate the statewide population to draw a chart. Demonstrate a trace from one persistent Turlock identity through a transfer/lifecycle event to independent residue, plus a deterministic checkpoint restore and continuation. Keep simulation truth independent of display and host realization budgets. Use the county input as the real-geography demonstration and the ring/stress workloads as performance controls. Subsequent geographic data refinement and richer provider policies should be driven by sourced inputs or observed inspector needs, not by arbitrary survivor targets. Native De Jure remains independently playable; ordinary-world and Simulation De Jure/De Facto workflows can consume the same independent engine without requiring Knox or a Zomboid host.

Reproduction: run the complete native regression workflow on the historical-simulator branch. Individual integrated workload commands are `node historical-simulator/geographic-world.bench.mjs ring 32 10000 24`, `ring 128 312500 18`, `california 0 0 24`, `counties 0 0 24`, and `stress 32 1000 48` (same script).


## H6D–E — Map-first laboratory and run lifecycle

Launch from the repository root: `node historical-simulator/inspector-server.mjs`, then open `http://127.0.0.1:8787`. Node 22, local loopback only, no runtime npm dependencies. Optional CLI flags: `--horizon=240`, `--port=8787`, `--input=path/to/authored.geography.json`, or `--ring=32 --population=1000` for synthetic workload inspection.

The default page displays a pan/zoom, clickable California regional choropleth with 58 county polygons and Turlock/Modesto reference points, directed connections and actual in-transit cohorts. Geometry is a display-only, simplified 2015 reference from Click That 'Hood / Los Angeles Times Mapping L.A. Boundaries API; bundled source provenance and license in inspector-ui. County fills aggregate their descendant simulation areas; city points are already included in county totals. The rest of Stanislaus is disjoint in simulation but is not drawn as a fabricated polygon. No street-level positions, routes or movement trajectories are inferred. Unmatched geographic datasets fall back to a clearly labeled schematic layout.

Overlay choices: recent participant activity (meals + workers + encounter participations), activity per 1,000 currently present, living population, current affected outbreak states, reanimated, movements and event counts. Color scale is logarithmic and relative to the current view maximum; numerical values are available in area details. Repeated participations are not unique citizens. Departures and arrivals are separate committed transfer effects; route arrows show abstract authored connectivity and current transit counts, not actual road geometry. Geographic aggregate event counts may count a cross-area occurrence at each anchor. Activity projection indexes committed occurrence ranges by tick/anchor, updates append-only during advancement, and rebuilds on restore/reset. No population enumeration or display-generated actions.

Reset starts ordinary at tick zero with the chosen horizon and clears in-memory bookmarks; export first to retain a run. Extend appends future stages to both branches, including completed branches, without forking or changing prior occurrences. Both branches must be settled. Restoring a checkpoint or bookmark restores its recorded horizon, and counters/indexes rebuild. The current inspector cap is 10,000 planned ticks, not a model time limit. Playback advances the selected branch only; align branch ticks before comparing. The existing ordinary branch has no outbreak by design; introduce Knox from a selected population leaf to fork, then advance Knox. A tick has no calibrated wall-clock mapping.

Citizen detail displays exact current region/state, membership, transit origin/destination when applicable, and the latest actual participant occurrence found in a bounded newest-first scan. It explicitly distinguishes latest recorded activity from current location/action. No assertion of individual schedules is made. Historical queries remain paginated; the map shows aggregate state and causal activity, not a synthetic population animation.

California reference connectivity is 14 directed SR-99 links among eight of 60 authored population leaves. Current outbreak rates, staffing, food and mobility are synthetic; most counties lack modeled inter-area routes. Quiet statewide outbreak behavior is therefore expected, not evidence that the world is calibrated or inactive. Ordinary food production, maintenance, travel and service activity can still be observed. Richer local place geography, household/occupation schedules, contact opportunities, demand and a sourced statewide network remain separate simulator refinements; do not fabricate activity to fill the map.

Native inspector tests cover deterministic reset/extension and checkpoint horizons, activity window and conservation, source map coverage and exact identity/occurrence/residue traces. Chromium acceptance exercises map rendering, selection, zoom, layer changes, playback, fork, bookmark restore, extend/reset and all inspector views. The `inspector-activity.bench.mjs` diagnostic runs both branches to tick 120 from the authored county dataset with eight explicit Turlock exposures after tick 6.

## H6F — Local daily-life simulation (first pilot)

The default inspector now loads a refined Turlock daily-activity profile, preserving the original sourced California and city demographic totals. The original county-only profile remains available with `node historical-simulator/inspector-server.mjs --coarse=true`. Existing explicit `--input` and ring workloads are unchanged. The refined profile has a distinct dataset ID, so a checkpoint from the coarse profile cannot be silently restored into a different identity partition.

The optional version-1 `localActivity` contract on geographic inputs describes detailed cities, non-overlapping residential leaves, purpose-specific destination and transit leaves, daily periods, staff weights, school/visitor assignment percentages, and declared staffing capacities. It validates the region hierarchy, full city partition, reference source, schedule compatibility and zero baseline population of destinations. The generic provider installs local activity only when a contract is present; no Turlock-specific rules in the engine. The pilot generator preserves the observed 72,740 city residents (54,702 adults and 18,038 minors) and housing/group-quarters controls, divided into four synthetic residential pools. Its five synthetic destinations are food production, general service work, school, retail and recreation; each has a real transit leaf. The former county-level external route endpoint is assigned to a synthetic gateway residence pool. These are aggregate destination pools, not identified real schools, stores, parcels, tracts, roads, buildings or households.

Daily assignments are persistent compressed identity memberships. Food-worker destinations use the existing occupational group. Service workers are divided into general service, education, retail and recreation assignments; a declared portion of minors attend school, and subsets of residents visit retail/recreation. The illustrative 24-tick schedule launches actual departure cohorts at phase 7, settles arrival at phase 8, returns school and workplace cohorts at phases 15–17, sends retail visitors at 17/18, recreation at 20/21 and returns by 23. Capacity and health/alert gates affect admission; only ambulatory states depart, arrival preserves the cohort's current states, and return targets exact assigned residence memberships. Arrivals have departure-event causal references. No individual paths, household structure, calibrated hours, or observed attendance frequencies are implied. Ordinary work attendance is a committed exact-identity activity; group encounters are observed co-location with eligible staff/visitors and a declared visitors-per-staff capacity, not asserted pairwise meetings. The existing local contact/outbreak engine operates on actual leaves. Food stocks are finite with declared production at food workplaces and explicit conserving local stock transfers. No synthetic movement or activity is invented in the inspector.

Inspector local panel shows daily phase, actual home/destination/transit occupancy, assigned and present staff/visitors, recent attendance/education/retail/recreation participations, direct lookup of a present persistent citizen and the citizen's residence and assignments. County map overlays now include daily-life, education, retail and recreation participation. Local layout is explicitly schematic rather than fake street geometry. The city can be seeded directly with Knox across actual susceptible identity ranges. Local transit is counted separately from regional transit, conserving the total population. The `local-activity.test.mjs` tests actual daytime distribution, school, retail, recreation, homeward returns, no ordinary mortality over the tested interval, exact checkpoint replay and local Knox branching. `local-activity.bench.mjs` observes three ordinary days; native and Chromium CI validate the detailed pilot.

Remaining: finer sourced intra-city geography and actual facilities, household membership, diverse weekly/shift schedules and opportunity-driven discretionary decisions, real-world resource/commerce calibration and contact intensity, multiple destinations per category, explicit local road connectivity and host-realization adapters. Current local schedule is an authored deterministic reference, not a fitted simulation of Turlock. Other counties remain coarse. Do not conflate repeated participations with unique persons or current activity with historical records.

## H6G — Weekly multi-destination and household pilot

Default inspector launch now uses the weekly V2 local profile. The H6F profile remains independently selectable with `--daily=true`; the original statewide county fixture with `--coarse=true`. Explicit geographic input remains untouched. These are distinct dataset IDs and checkpoints are not interchangeable.

The optional local activity contract accepts V1 (one destination per purpose, daily) and V2 (multiple destination leaves per purpose, independent weekday masks and visit schedules, optional sourced facility reference). V2 has eight synthetic residential pools and twenty destinations with actual transit leaves. Twelve school facilities use approximate reference point coordinates (district names and secondary coordinate directory, links recorded in dataset source metadata). Actual enrollment, grades, catchments, site capacities and assignments are **not** observed; schools are reference-anchored model destinations. Food and general service employers, retail and recreation destinations remain synthetic. Work departure/return times vary by destination; food shifts operate daily, general service shifts differ by day, school is weekday only, and retail and leisure visitor cohorts have different days and times. Identities that are away, sick, blocked by alert or constrained by capacity cannot simply appear at an appointment. Local arrivals preserve lifecycle state and causal departure references. V1 remains available and regression-tested.

Households are deterministic compressed rank partitions of persistent residence and age group memberships. The housing controls yield 24,163 occupied households containing 70,761 residents and 1,979 group-quarters residents across the eight pools. An inferred household has at least one adult; adult and minor membership is allocated by balanced rank windows. Kinship, marriage, address, dwelling geometry, real household composition and actual household contacts are not inferred. Household membership is a reproducible read model from immutable engine identity assignments, rather than a separate mutable population store. The current household layer does not yet drive independent household economic decisions, care or within-household disease exposure. Group quarters are a separate classification, not fictional nuclear households. Household queries materialize only a bounded page or the selected household; no per-citizen statewide enumeration.

Inspector additions: a weekday clock; per-destination schedule and occupancy; a geographic school-reference point overlay with actual simulated occupancy; household pages accessible from residential cards and a Households tab; exact co-resident citizen navigation with current state/location. The local school plot is not a street map and does not show invented home locations. The previous state map remains available. Current local model still needs real parcel/land-use and facility coverage, multiple workplaces and commercial sites, demand-driven rather than fixed visitor cohorts, actual household behavior, explicit relationship/contact opportunities and calibration.

Native tests exercise v1 compatibility, v2 source controls, household conservation and stable identities across movement/checkpoint replay, weekday shifts and attendance. The weekly diagnostic advances through 168 model ticks including weekend school closures; the browser job exercises the new map and household navigation. This is an authored reference model, not a calibrated real-life schedule. Do not represent scheduled or repeated participations as unique individuals.

## H6H-A — HE as a generative virtualization and grounding space

The Historical Engine is responsible for humanity at scale, history, authoritative physical outcomes and the information necessary for live simulation. It is not intended to instantiate a full cognitive loop for every citizen. Any persistent living identity should eventually be eligible for COGR initialization, without selection as a protagonist. Unresolved detail is legitimate; once realized it must not contradict established history.

Design basis: COGR master revision [758d81c](https://github.com/stoffeldaniel96/COGR/tree/758d81cb04f83ab2a4e3b4f80a04679d453d2673), especially [DES-002/004/006 seeding and memory administration](https://github.com/stoffeldaniel96/COGR/blob/758d81cb04f83ab2a4e3b4f80a04679d453d2673/docs/design/COGR-DES-002_004_006-Corpus-Seeding-Memory-Administration-and-Situated-Reference-Amendment.md), DES-002, DES-003 and DES-007. COGR owns its living cognitive graph; host-side history is not memory. Host-defined guided seeding may choose appropriate corpus material, but the runtime owns its validation and realization. No COGR repository files were changed.

`realization.mjs` supplies an HE-owned V1 context envelope (not a COGR wire schema):
- Dataset-scoped exact ordinal identity and deterministic elaboration seed coordinates, unchanged by fork or movement within a dataset.
- Settled branch/time/revision/event-count/detail-version coordinates.
- Host-only established physical facts, lifecycle/reserves, existing age class, occupational/household affiliations and source provenance. No implied kinship, occupation competence, exact age or address. Unknown fields remain unknown. Co-resident current state and location are excluded from this packet.
- Bounded, paginated own participation evidence derived from the committed historical ledger. No omniscient causal chain, other participants, reason text or hidden lifecycle effects; state transitions and non-observational interactions excluded. Participation evidence is NOT a percept, memory, belief, or a guarantee of conscious awareness.
- Deterministic seed coordinates and unresolved cognitive domains (Five Factor, affect, memory, knowledge, concerns and intentions). No fabricated psychological values or presumed memories.
- Sparse retained opaque cognitive continuity artifact for subsequent realization.

The inspector citizen page exposes read-only inspection/export of the packet. GET /api/realization is pinned for continuation pages; each call scans at most 2,048 events by default, outputs at most 100 records and never enumerates statewide identities. The data is privileged host/adapter context, not input to a mind unfiltered. The same identity namespace is not globally unique across unrelated scenario datasets or altered data profiles; dataset migration is a later contract.

A trusted in-process adapter can return a versioned bounded JSON artifact via `retainRealization` (inspector generation and optimistic world/detail snapshot) or `retainContinuity` (settled run). This is opaque cognitive data, not authority to mutate world facts or create history hooks. Only the reserved sparse profile is written. The existing exact-identity detail ledger persists this artifact across checkpoint and fork; subsequent updates are isolated by branch. No browser mutation route, COGR import/export ABI, cognitive execution, ownership lease, world action adapter or memory injection is implemented. The direct method requires the caller to supply the intended run; the inspector generation guards resets and restoration. Legacy geographic checkpoints bind the optional profile on resume.

Next vertical slice: use a minimal COGR-inspired, host-agnostic pressure/Signal/Concern projection only where it affects world behavior, then exercise it through the ordinary household grocery economy: finite household inventory, resource demand, opportunities, intention commitment, movement, service resolution and feedback. Psychological constructs must not be collapsed into arbitrary courage/utility scores, and no static simulation-wide trait vector need be allocated to every citizen. Keep objective conditions distinct from agent-relative interpretation; actual COGR semantic references, affect/personality schema, cognitive artifact validation, realized-vs-unresolved reconciliation and live ownership handoff require an adapter and separately tested compatibility. 

## H6H-B — HE-owned emergent grocery economy

HE is an independent virtualization/generative space for human activity at scale. COGR is an optional consumer/producer at realization, suspension and background request boundaries, not a required dependency or a mandatory cognitive runtime. Historical feeds should be detailed and plausible because they faithfully represent human activity and consequences, not because every internal human process was executed live. Distinguish actual committed occurrences from consistent, unresolved elaboration. Avoid manufacturing narrative events to fill a feed.

The default inspector now uses a separate commerce profile; use --weekly=true for H6G, --daily=true for H6F, --coarse=true for statewide. No changes to COGR. The optional local commerce contract is independent of cognition. In this first vertical slice, pooled residential food stocks deplete through existing physiological meal consumption. Fixed retail visitor assignments are disabled. A pool's assigned living population establishes a reserve target and threshold, actual available adults are selected from existing identities when demand warrants a trip, and remaining stock, capacity, and alert conditions determine feasibility. Trips commit exact intentions, departures, arrivals, checkout attempts, successful or unfulfilled service, physical return and cargo delivery. Staff and shoppers must be present at checkout; limited stock and service capacity prevent fulfillment. Finite producer stock feeds retailers with a capped delivery per tick. Existing automatic local delivery directly to homes is disabled for this profile; regional supply and carried regional travel food are separate mechanisms. Packed groceries are conserved through explicit stock conversion and transport; unavailable/dead carriers cannot credit their entire purchase to a residence. Uncollected cargo remains in the lane. No individual household pantry, purchase prices, cash, exact storefronts, actual customer preferences or physical delivery vehicles are claimed. Food quantities, thresholds, capacities and timing remain synthetic. 

The inspector exposes food stocks, shopping intentions, checkout attempts, fulfilled/unfulfilled participations, carried food, deliveries and restocking. A token-protected experimental control interrupts/resumes each store's supplier access on the next tick without scripting the shoppers. A scheduled disruption changes an actual condition and its consequences are ordinary simulation outcomes. The next refinement should separate households within residential pools, introduce actual household pantry/money/resource constraints, variable intent opportunities, and physically delayed supply chains. This is a first ordinary-world economy, not a calibrated behavioral simulation.

## Next delivery gates

| Gate | Acceptance |
| --- | --- |
| H1 | Deterministic ordering, bounded progression, identity conservation, event causality references, regional queries, exclusive host ownership, regression tests |
| H2 | Planetary root and nested container cohorts, mixed-template populations and groups, shared forces, explicit opportunity resolution and lifecycle constraints, stable identity ranges, conservation, deterministic local synthesis; benchmark dense local storage independently of aggregate population scale |
| H3A | Implemented: authoritative macro clock, explicit and planned activations, automatic maintenance, deterministic bounded work and end-to-end autonomous history fixture |
| H3B | Implemented: directed region and condition dependencies, bounded resource production and transport, worker capacity, causal stock references, connected-world normal/outage/recovery fixtures |
| H3C | Implemented: generic co-location interactions, disjoint multi-role selection, atomic transitions and creation, resource costs and identity history queries |
| H3D | Implemented: bounded individual detail materialization, authoritative exact-identity transactions, sparse committed facts, stable dense-local/global mapping and reaggregation of equivalent macro ranges |
| H3E | Implemented: interval ownership index, regional change journal, cached encounter eligibility and maintenance deadlines |
| H3F | Implemented: lazy leaf reserve clocks, indexed mandatory deadlines, persistent activation heap reconciliation |
| H3G | Implemented: heterogeneous sparse/dense/sustained benchmarks, synchronized deadline stress test, reproducibility runner |
| H3H | Implemented: direct keyed activation deltas and regional dependency invalidation |
| H3I | Implemented: versioned macro/scheduler checkpoints and native file adapter |
| H3J | Implemented: staged historical orchestration and checkpoint-based branching |
| H3K | Implemented foundation: independent service, settled boundaries, exclusive realization leases, idempotent host commands and local JSON-lines adapter |
| H4 | Implemented baseline: typed causal occurrences, resource effects, explicit constrained batch elaboration, historical hooks, independent residue discovery and authoritative residue lifecycle; native archive benchmarks |
| H5 | Reference-engine acceptance complete (H5A–I verified): ordinary/Knox forks, persistent identities, causal lifecycle, mobility, resources, institutions, residue, versioned geographic/demographic ingestion, sourced statewide population controls and measured multi-area workloads; finer geography, empirical policy calibration and wider stress profiling remain follow-on work |
| H6 | Standalone inspector: regional populations, time controls, citizen/event traces and horde flows |
| H7 | Durable versioned checkpoints, deterministic continuation, event log compaction and integrity tests |
| H8 | Live scheduling with mandatory deadlines, preemptible optional work and host-safe resource budgets |
| H9 | Zomboid adapter, exclusive entity realization/return, native event ingress and population reconciliation |
| H10 | Replace ungrounded native meta-events and realize historical tableaux; gameplay tests for save/load, migration and duplicate prevention |

Do not merge to main until the interfaces, acceptance criteria and integration strategy are reviewed. Do not assume old native NPC/Metaworld plans will deliver a usable dependency.

The H6H-B Historical feed view projects selected committed commerce, movement, attendance and condition events into readable chronological entries with occurrence links. It explicitly labels compressed batches; it does not claim simulated private thoughts or conversations. The native counterfactual diagnostic reuses a shared settled checkpoint, compares three more ordinary days with both grocery supply routes interrupted, and reports stocks, demand, checkout outcomes and mortality. Browser acceptance covers the new profile, supply controls and feed navigation.

## H6H-C — Declarative interacting motivations and acquisition templates

HE models pressures on human activity, not a fixed catalog of hardcoded motivations or a mandatory per-citizen mind. The existing ForceRegistry remains the read-only force evaluator. The extracted shared force-tradeoff policy is used by both immediate OpportunityResolver decisions and the new bounded, data-only motivation template evaluator. A template declares forces (semantic channel, measured metric/unit, selector, band, scale, weight), activation thresholds, channel tradeoffs and hard projected pressure limits. Candidate projections are hypothetical; unknown applicable measurements, invalid tradeoffs or exceeded constraints cannot authorize a candidate. Evaluation and ranking never modify world state. Actual action resolution remains separate, with exact identities, availability, stock, capacity and transport effects.

The existing acquisition execution pipeline is now parameterized by a V2 JSON template. The food example is `historical-simulator/templates/residential-food-acquisition.json`; the non-food reference is `residential-maintenance-acquisition.json`. They bind resource/cargo IDs, provider and destination roles, eligible population group, unit, supply condition, initial stock provider, target and carrying/throughput constraints, force metric mappings and projected travel cost/risk (optional per-site overrides). For food, stock already belongs to the geographic resource system and declines through physiological consumption. For an independently named resource, finite initial stocks are created from the template's declared baseline quantities; no automatic production/consumption is inferred. The legacy V1 profile still executes with its original policy and event IDs. The V2 motivation activation comes from the configured force bands, not a hardcoded grocery stock threshold. Integer accounting remains exact; force measurements are bounded numeric projections. Actual stock at checkout is not exposed as perfect knowledge before departure.

Run default `node historical-simulator/inspector-server.mjs --horizon=168` for the configured food template. Use `--acquisition=historical-simulator/templates/residential-maintenance-acquisition.json` for the non-food example, or supply a modified JSON template. `--commerce=true` preserves the H6H-B reference profile; earlier flags remain available. Template fingerprints are part of the V2 dataset ID to prevent mixing incompatible checkpoint configurations. Existing checkpoint semantics and world identity are unchanged within each profile. The inspector shows configured force channels and tradeoffs, generic acquisition stock/flow counters, and committed intention evidence. Old grocery-specific counters remain food-only compatibility aliases.

Limitations: one acquisition template per local city configuration, scheduled service windows, configured projected travel risk/cost rather than a real road graph or learned beliefs, residential-pool-level demand rather than independent household inventories. The standalone motivation evaluator can rank multiple candidates, but the current execution adapter evaluates each site's scheduled opportunity when it becomes available; it is not yet a cross-domain intention competition scheduler. A new metric provider or execution primitive is still needed for qualitatively different effects (e.g. medical treatment or social affiliation). Multiple simultaneous acquisition networks and conflicts among them are future work. The non-food example proves reuse of the same executor, not a realistic maintenance industry. No COGR changes.

## H6H-D — Concurrent opportunities and shared commitments

The HE now has a read-only generic exact-range opportunity allocator, separate from force evaluation and world execution. Each candidate supplies eligible identity ranges, a maximum count, a projection function, a declared cross-opportunity weight, and finite capacity claims. It ranks initially feasible candidates, reprojects each in ranked order against remaining identities and capacity, selects compressed disjoint ranges, and reserves capacity in memory. A partial last carrying claim is explicit; exact debits cannot exceed finite demand. Ranking is deterministic and independent of candidate iteration order. It is greedy, not a globally optimal allocation algorithm. Unselected hypotheses do not create historical events.

An optional V2 local coordination profile uses the allocator for scheduled staff, school and recreation opportunities alongside the existing acquisition executor. The config supplies comparable role weights, motivation definitions and measurement bindings. At each local departure window, offers compete in the same allocation pass. Capacity claims cover destination occupancy and shared residential resource deficits. In-flight acquisition commitments are derived from existing checkpointed explicit manifests, preventing concurrent reorders of already committed quantities. Acquisition projections use expected fulfillment and configured risk/effort; actual checkout may fail. Schedules constrain opportunity availability rather than directly ordering people to leave. Physical movement and committed stock outcomes remain authoritative. Historical intentions include projected score, exact allocated count, capacity claims and overlapping alternative cohort offers. Alternative evidence is batch-level and does not claim that every selected person consciously evaluated each alternative.

Run `node historical-simulator/inspector-server.mjs --competition=true --horizon=168`. The standalone profile deliberately overlaps retail and recreation windows to make competition visible, not because those windows are observed local data. `--coordination=historical-simulator/templates/local-opportunity-competition.json` (with `--competition=true`) accepts an alternative config. The existing default acquisition and all legacy profiles remain unchanged. The inspector displays coordination weights, counts of committed and contested batches, and a filtered historical feed linking to exact causal occurrences. H6H-D does not change COGR.

Remaining limitations: only one acquisition network per city, fixed role memberships and bounded departure windows, simplified configured pressure for scheduled attendance, no long-term missed-obligation ledger or dynamic individual preferences, and no explicit reservation of future alternative time slots beyond current containment and acquisition manifests. Candidate scores are comparable only by declared policy scaling; they are not universal psychological units. Further domains should supply measured pressures, projections and execution primitives to this same allocator rather than hardcode story-specific behaviors. 

## H6H-E — Persistent temporal measurements

The HE owns a generic versioned sparse temporal measurement primitive, independent of COGR. Each field declares an initial ratio (integer millionths), signed per-tick drift, and feedback selectors on committed occurrence mechanism and participant role. Values clamp to [0, 1]. Time is evaluated lazily; an untouched identity follows an implicit trajectory, no per-person allocation or periodic materialization. Actual matching participation changes exact range-backed identities, and adjacent equivalent spans merge. A projection is read-only and cannot supply feedback. The checkpoint stores deviations and last processed event/time; fork/restore retain the same state. The local adapter explicitly accepts only actual local staff attendance and co-located visitor/staff encounter feedback (unsupported selectors rejected); further domains will require their own committed-outcome adapters. These are modeled quantities, not proven individual psychological states.

The optional temporal coordination config `templates/local-temporal-forces.json` binds two fields: affiliation satisfaction decreases through time and rises after a resolved recreational encounter; activity strain increases after actual attendance or recreational participation and dissipates through time. The acquisition/attendance competition uses configured force bands, weights and constraints. Recreation evaluates hypothetical relief and strain cost on the available cohort mean; it does not independently reason about each individual. No force is satisfied by intention or departure. The exact resulting identities retain their different values and can be inspected individually or as assignment-group means/ranges. Run:

```sh
node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-temporal-forces.json --horizon=168
````

The earlier competition profile remains unchanged. The inspector shows sparse state, means and spread, individual measurements and projected temporal evidence in the historical feed. Config fingerprint changes distinguish incompatible profile checkpoints. Reference rates are illustrative, not calibrated human physiology or preferences. Linear elapsed drift is unconditional, not context-dependent; the current local provider only applies feedback for supported attendance and encounter events. Candidate scoring aggregates available cohorts (not the exact selected subrange), so divergent identities do not yet independently compete on their own temporal value. No broad per-household memory, permanent missed-obligation ledger, or live COGR connection is implied. Native tests exercise dense-reference agreement, overlap, saturation, read-only projection, history order, actual relief, exact identity and checkpoint/fork replay; diagnostics report multi-day distribution and sparse state growth.

## H6H-F — Adaptive exact temporal cohorts

The optional `differentiation` coordination setting (version 1, `maxGroupsPerOffer`) partitions an available identity range into joint-value cohorts for precisely the temporal measurements used by that opportunity. It intersects sparse temporal intervals, preserves world range metadata and groups noncontiguous intervals with identical values. It does not enumerate identities or materialize minds. Unchanged homogeneous offers retain their candidate ID; differentiated cohorts have deterministic tuple IDs and share the parent's site capacity and the global identity exclusion constraint. Each cohort competes using its exact current measurement values and configured hypothetical deltas. The allocator still reevaluates feasibility after earlier allocations, and actual participation alone supplies feedback. There is no averaging across distinct temporal cohorts in the differentiated attendance adapter. The same exact state is available for history and subsequent opportunities.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-differentiated-forces.json --horizon=168`. The reference uses the same two temporal fields as H6H-E but raises the affiliation activation threshold to 0.55 to exercise decisions across consecutive days. This is a synthetic benchmark assumption, not a calibrated preference. Previous templates retain their behavior. The inspector shows differentiated commitment counts and records the exact values and number of cohorts in the parent offer, not fabricated private deliberation. Native tests verify conservation of interval metadata, disjointness, 40-million-identity homogeneous compression, shared-capacity selection, next-day participation divergence, and checkpoint replay.

Limits: exact-value cohorts are generated per offer, not permanently stored as new populations. The per-offer limit is explicit (reference 128; accepted 1–256), and the existing per-pass 4096-candidate limit remains. Overflow raises an error rather than silently combining potentially incompatible force constraints; large fragmented populations need a future constraint-aware approximation or budgeted partition strategy. This currently differentiates temporal-bound scheduled participation, not the pooled residential acquisition offer, whose motivations remain residential-level. Unselected possibilities are not historical occurrences. Scores still use a deterministic greedy competition; temporal drift, assignments, service windows and rates remain reference assumptions. No COGR dependency.

## H6H-G — Persistent obligations and deadline assessments

An optional `obligations` coordination config defines recurring obligation policies (ID, destination purpose, assigned role, deadline offset). The local provider opens exact living assigned rosters at the scheduled window, independently of the opportunity allocator. Actual committed staff attendance credits the roster. At the deadline, living subjects without matching evidence are missed; living subjects with evidence are fulfilled; no-longer-living subjects are cancelled. These categories partition the opening roster exactly. Administrative assessments are committed with an explicit assessment flag and an assessed-subject role, not claimed as voluntary participation or subjective experience. Fulfilled outcomes link to attendance evidence. The HE-to-COGR experiential packet excludes administrative assessments. No cause of absence is inferred from nonfulfillment.

Pending cycles are persisted in the local scheduler checkpoint, including exact rosters, credited ranges and source-event IDs. The generic temporal feedback mechanism accepts configured assessment selectors. The reference `templates/local-obligation-forces.json` models service-work attendance obligations with a two-tick deadline and persistent bounded arrears: missed +0.25, fulfilled -0.125, no passive drift. Arrears contribute to projected subsequent service-work opportunity benefit through the existing force policy. No money, employment termination, blame, or medical excuse is invented. All parameters are synthetic reference assumptions.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-obligation-forces.json --horizon=168`. The inspector displays pending rosters and credited counts, assessment counts by current subject location, and a filtered historical feed. City-level counts exclude subjects assessed outside the city; statewide occurrence queries retain those records. Earlier profiles remain opt-in and unchanged. Tests exercise exact roster partition, duplicate credit prevention, checkpoint restore, attendance evidence, persistent consequences and memory-evidence separation. The H6H-F next-day divergence fixture explicitly limits encounter service capacity to retain unsatisfied cohorts; the original unconstrained benchmark did not guarantee a second-day recreation opportunity.

Current limitations: the local adapter only binds scheduled staff attendance; other obligation providers must supply their own opening conditions and authoritative fulfillment evidence. Attendance represents a single qualifying event, not completion of an entire shift. The reference classifies subjects who die before assessment as cancelled even if they previously attended; policies for posthumous fulfillment, excuses, grace periods, partial completion, cumulative monetary consequences and reassignment remain future work. Exact cohorts have bounded fragmentation limits; the current implementation is not a globally optimized temporal planner.

## H6H-H — Institutional capacity feedback

A configured institution policy associates an existing obligation policy with an independently persisted readiness/impairment accounting stock at each assigned site. Its fixed total is one million capacity points, explicitly administrative (not money, goods, equipment or people). Initial readiness, minimum throughput, signed deltas for fulfilled/missed/cancelled assessments, and affected service channels are configurable. At the deadline the adapter verifies that committed assessment counts match the cycle's exact outcome counts, computes a roster-weighted change, clamps it to the conserved budget, and commits a reclassification through the existing resource ledger with the assessment events as causes. No additional per-person record or cognitive agent is required. Readiness and impairment survive ordinary world checkpoints and forks. A later service resolves against actual staffing, existing feasibility checks, resource supply and the configured readiness factor. Both checkout and local encounter adapters use the same generic multiplier and link the last readiness change as a cause in actual service evidence. No imagined institutional decision or material production is inferred.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-institution-forces.json --horizon=168`. The reference binds retail and recreation staff obligations to the checkout and encounter channels, respectively. The inspector includes a readiness/impairment table, current throughput factor and historical changes with exact causal occurrence links. Earlier profiles remain unaffected. Regression tests cover conservation, bounded arithmetic, invalid assessment evidence, constrained staffing, causal service effects, checkpoint replay and branch continuity. The multi-day diagnostic contrasts initially high and low readiness; it is a policy sensitivity experiment, not observed retail data.

Limitations: the institution is a site-scoped functional pool, not yet an organization with finances, membership governance, distributed facilities or private knowledge. Current outcome feedback is based on a single attendance assessment per window; subsequent throughput is modeled as a scalar multiplier, not measured lost productivity. Positive minimum throughput does not create staffing or inventory where none exists. Only supported checkout and encounter channels are admitted; other execution primitives require explicit bindings. Rates, capacity scales and assumptions are illustrative. H6H-G full native/browser/diagnostic CI succeeded before this work. No COGR changes.

## H6H-I — Organization identities and operating relationships

The optional `organizations` coordination configuration declares stable city-scoped organization identities separate from geographic facilities. A template selects operated facilities explicitly by ID or by purpose; normalization resolves those selectors to a canonical, nonoverlapping facility list. Organization identities can exist independently of facility accessibility. Workforce affiliation is derived from existing exact staff-assignment groups, not duplicated or independently inferred employment records. Physical stocks remain in the facility resource ledger; the organization directory exposes selected stocks at operated sites, not an assertion of legal ownership. The reference models a multi-facility food producer, retailer and recreation provider. Each directed supply relationship binds a named supplier, customer and resource. In the configured acquisition restocking path, only explicitly authorized active relationships and accessible source/destination sites permit stock movement. Actual restocking still requires physical stock and capacity and includes relationship/condition causal references. No contract price, payment, title transfer or delivery vehicle is invented.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-organization-forces.json --horizon=168`. The inspector lists organization identities, facilities, workforce counts, citizen affiliations and supply relationships. Token-protected explicit interventions interrupt/restore facility access or a supply relationship on the next tick, committing condition events. Facility access gates new local departures, acquisition service and acquisition restocking; homeward departures remain possible. Existing participants and stocks are not teleported or removed. Physical production and regional redistribution outside these configured service adapters retain their existing semantics. The organization feed records interventions; stock flows record supplier relationship references. All condition changes and pending signals use existing world/scheduler checkpoints and branch semantics. Native tests cover stable identity, closure, restored flow with causes, input validation and replay; browser tests cover the inspector controls. Earlier profiles remain unchanged. H6H-H completed native/browser and multi-day verification before this increment.

Current scope: static authored organization identities and facility/operator bindings, runtime mutable access and supply availability; no dynamic founding, dissolution, transfer of ownership, reassignment, separate organization balance sheets, or network-wide supply rerouting yet. The reference organizations are synthetic. The current facility access signal controls modeled service access, not a full physical lockdown or loss of every function at a site. Supply permissions apply only to the acquisition restocking adapter, not all world resource flows. Further providers can use the same typed relationships without making COGR a dependency.

## H6H-J — Individual agency and delegated authority

Organizations have no autonomous decision-making agent. An optional versioned authority configuration declares role IDs, organization, facility scope, bounded initial holders and scoped permissions. Initial holders are synthetic deterministic selections from existing exact staff assignments, persisted as ordinary world groups. Role membership is separate from current ability to act. A holder must be an eligible human, still assigned to the relevant facility, present there, and able to operate at an accessible non-alert site. There is no automatic appointment when a holder dies or is absent. Multiple individuals can hold a role. The initial selection is not evidence of actual skill, legal ownership, or earned promotion.

The trusted in-process inspector method authorizedOrganizationAction requires a pinned settled branch snapshot and an explicitly supplied individual identity. It validates role membership, current eligibility, target scope, and a non-no-op requested change before committing an exact one-person participation occurrence and causally linked organizational condition change. The two initial permission bindings are site-local service access and customer-side supply acceptance. Customer acceptance is not a bilateral negotiated contract; supplier identity, resource and endpoints stay unchanged. A supervisor cannot act at another site by virtue of this initial site-local grant. Scenario signals remain explicit external conditions, never mislabeled as a person's action. No browser mutation endpoint for the trusted action method, no autonomous policy choosing a person, no recruitment or revocation workflow, no quorum, no multi-party bargaining, no COGR integration. Routine existing stock flows continue under established permissions. H6H-K should generate opportunities for actual authorized individuals and evaluate their competing personal and role-bound pressures rather than score an institution as an independent subject.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-authority-forces.json --horizon=168`. The inspector exposes exact role holders and availability, citizen-level delegated roles and attributed historical actions. Tests cover scoped grants, rejection without side effects, stale snapshots, actor participation, causal attribution, replay and fork continuity. H6H-I's earlier feed test failure was due to the 2048-event bounded scan; the corrected test checks the event before advancing beyond its scan window rather than claiming missing history. All prior templates retain their original semantics.

## H6H-K — Individual representative opportunities

Optional `representatives` policies generate bounded opportunities for exact available delegated role holders, never for a collective cognitive subject. Each reference policy binds an organization, role, relationship, configured effort, motivation and measured force inputs. The current provider exposes the local stock deficit with a customer authorization barrier, individual temporal fields, and projected administrative effort. Removing the authorization barrier is not a projection that stock has physically arrived. The generic exact-range allocator reserves one individual and one acceptance target per pass, then the existing delegated-action executor revalidates the individual and records one-person action evidence and a causally linked condition change. Current stock evidence links to the relevant committed stock event. The reference runs before local replenishment. It does not compete with all daily activities in a unified temporal planner yet.

A supply relationship may explicitly configure `initiallyAccepted`, separating customer acceptance from external availability. Both must permit actual restocking. Scenario supply signals change external availability only; authorized customer actions change acceptance only for these links. Legacy combined-permission profiles remain unchanged. No individual can magically reopen an externally unavailable supply route. The initial policy approves an available relationship in response to observed local stock deficit; it cannot invent another supplier, negotiate a bilateral contract, or prove actual personal beliefs. Personal strain is read from existing temporal measurements; incremental administrative effort is a projected cost, not an additional committed strain feedback effect. No institution chooses a representative or acquires agency. No COGR dependency.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-representative-forces.json --horizon=168`. The inspector shows representative policy bindings and separate acceptance/availability, plus individual-attributed historical events. Native tests verify approval by an available individual, exact action attribution, physical separation from external supply interruption, no automatic approval if all holders are absent, configurable activation, population conservation, and checkpoint replay. This is a synthetic reference adapter, not calibrated commercial behavior.

## H6H-L — Sparse interpersonal contacts and report propagation

The optional `social` coordination config declares bounded contact providers by site purpose, contacts per tick and report-sharing permission. The reference provider selects distinct currently co-located eligible staff identities during service windows and commits an actual two-person non-consumptive encounter. It does not infer pairs from aggregate group encounters. Sparse ties retain first/last occurrence and contact count. These are observed interaction histories, not asserted friendships, kinship, trust, affect, or private deliberation.

The initial report provider records an individual's own automatically resolved customer acceptance action. Each contact can convey one retained report from an informed participant to another. Reports identify the topic, originally established value, source occurrence, preceding report, sender, recipient and hop count. The receiver does not obtain any global world state or a guarantee of the report's current truth. A newer source replaces an older topic record; duplicate/older reports do not propagate back. Per-person retained topics are bounded. The provider optionally repeats an existing available pair at configured intervals; otherwise it prioritizes an available report holder and selects an exact other eligible identity deterministically. Reports and ties persist as checkpointed sparse state, validated against actual source/encounter events during restore. All changes remain local to the branch. No COGR integration or invented dialogue.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-social-forces.json --horizon=168`. The inspector exposes aggregate contact/report counts, individual contact evidence and received reports, and a social feed with causal occurrence links. H6H-K's unavailable-holder fixture typo (role vs id) is corrected. Native regression coverage exercises exact participants, source attribution, nonparticipants' lack of report, checkpoint replay, branch continuity and invalid checkpoint references. Prior profiles are unchanged.

Limitations: the reference contact selection is a bounded synthetic staff-only provider, not a calibrated relationship network, and deliberately favors an available holder to exercise information diffusion. A configured repeat interval permits selection of an existing pair when both are available, retaining the exact previous contact history. It does not yet process trust, evaluate credibility, represent false or conflicting reports, infer subjective beliefs, use reports in later decisions, or cover direct observations beyond the automated acceptance action. Trusted explicit actions and external signals do not automatically seed reports. State grows with resolved contacts; durable compaction and indexed retrieval remain future work. Further providers should reuse the exact pair and provenance contracts. The next step is making knowledge-dependent opportunities and explicit social relationship evolution part of actual selection, without introducing global omniscience.

## H6H-L2 — Epistemic context and knowledge-dependent opportunities

Optional representative policy `requiresReport` declares an observed topic, qualifying boolean value, inclusive transmission-depth range and maximum age of the originating occurrence. The gate reads only the acting individual's retained report, not the authoritative current value of the prerequisite condition. Missing reports are unknown; retransmission does not refresh source age. This is an explicit policy admissibility rule, not a claim that an individual trusts or believes the report. Physical feasibility and delegated authority are still checked separately. Committed decisions link to both the originating occurrence and the actual reception event and retain the evaluated epistemic context. Social contact policies may optionally scope participants to currently available holders of an existing delegated role; contacts still require actual co-location and distinct identities.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-epistemic-forces.json --horizon=168`. The synthetic reference separates the primary and supplemental food producers, assigns a report prerequisite to supplemental purchasing authorization, and restricts information-sharing to co-located purchasing representatives. A second representative needs a received report rather than simply reading global approval or acting from their own original approval. Counterfactuals disable sharing or require a zero-age report while the primary approval and physical supplemental link remain available. The inspector shows report requirements and the historical feed identifies source and reception provenance for attributed decisions. Prior profiles remain unchanged.

Limits: the gate currently binds customer acceptance topics to delegated supply opportunities. It is not a general belief engine, false-report generator, probabilistic credibility estimator or universal knowledge model. Actual local stock/authority feasibility remains authoritative; the report is a separate prerequisite, not a replacement for world truth. The reference contact policy is synthetic. The HE remains independent of COGR. H6H-L full native/browser/workload verification passed before this increment.

The local inspector additionally exposes read-only per-holder report admissibility diagnostics (unreported, reported-value, transmission-depth, stale-source, qualifying-report), independently of availability and full action feasibility. These are inspection results, not additional committed historical events.

## H6H-M1 — Dynamic delegated role membership

An optional role-level `delegation` policy declares a bounded maximum number of holders and enables appointment, revocation and/or resignation. Mutable role-site groups have independent exclusive membership families, so overlapping roles remain valid. The trusted in-process `authorizedRoleChange` command requires a pinned settled snapshot and exact acting and subject identities. Peer appointment/revocation require a currently authorized eligible human holder and a distinct eligible co-located staff member at the same accessible site; resignation is a self-directed action. Capacity and existing membership are checked before committing. The existing audited group-change ledger records the exact member and peer actor (instructor role) and links successive membership changes; later delegated actions also link the last membership change of their grant. The original authored role roster is retained for replay. No institution acts, and no replacement is automatically appointed. Previous immutable profiles retain their group schemas. The inspector exposes mutable role counts, limits, permitted changes and the last event; the organizational feed describes individual-attributed membership actions.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-governance-forces.json --horizon=168`. The reference permits purchasing representatives to appoint/revoke peers or resign, with two initial holders and four maximum per retail facility. The command is trusted in-process only, not a browser mutation endpoint. This is administrative appointment, not a modeled negotiation or proof of consent, skill, or employment contract. This slice requires both peer participants to be eligible and co-located, so it does not yet remove an absent or deceased holder, or grant authority across roles/sites. No spontaneous recruitment, dynamic founding or dissolution, quorum, consensus or bargaining yet. Tests cover scoped rejection, stale snapshots, membership capacity, attributed changes, actual authority effects, restoration and fork continuity. H6H-L2 complete native/browser/workload CI succeeded before this work.

## H6H-M2/M3 — Motivated peer appointment and bounded collective authorization

Optional `membership` policies bind an existing mutable role, target roster size, bounded candidate sample, and independent motivation/measurement policies for peer approvers and the prospective member. Exact available role holders evaluate a configured vacancy and individual pressures; a bounded deterministic sample of currently eligible co-located nonmember staff evaluates its own role-acceptance opportunity. An appointment occurs only if the candidate and the required number of distinct existing holders independently qualify. Optional role-level `minApprovers` applies to peer appointments and revocations, not self-resignation. All approving identities are committed as exact instructor participants in the single group-change event. The trusted command validates the same quorum. No organization votes or invents a person's preference. Explicit trusted requests are distinct from engine-projected affirmative opportunities. The initial provider supports appointment only, not automatic resignation, revocation, long-lived proposals, asynchronous votes or bargaining. Role slots and the individual sample are bounded; no population-wide per-person processing. The provider runs before representative opportunities and is not yet a unified competition across all action domains. Reference targets/effort/role benefit are synthetic.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-membership-forces.json --horizon=168`. Reference roles have two initial holders, three targeted holders, four maximum, and a two-person approval requirement. Tests contrast candidate and approver rejection with affirmative selection, verify distinct approvers and scope, and replay the same exact appointments. Existing profiles remain unchanged.

## H6H-M4 — Dynamic voluntary association lifecycle

Optional `associations` configuration enables a bounded city-scoped dynamic group lifecycle. `authorizedAssociationAction` is a trusted in-process command requiring a pinned settled snapshot and explicit acting/participating identities. Formation is an atomic `commitGroupFoundation` occurrence: the new independent group family and exact founding roster are created by the same event. Restore introduces founded groups at their actual ledger occurrence rather than silently treating them as authored baseline groups. Foundation, admission, self-departure and unanimous dissolution are attributed to actual co-located eligible individuals. Admission requires an explicit new applicant plus every current member; dissolution requires every current member. Last-member departure also closes the group; an empty founded identity cannot reopen. Current and dissolved associations remain discoverable in the inspector; historical membership changes retain causal links. No group acts autonomously, inherits title to assets, gains delegated facility operation or becomes a separate person. All prior profiles retain their old group schema.

Run `node historical-simulator/inspector-server.mjs --competition=true --coordination=historical-simulator/templates/local-association-forces.json --horizon=168`. The inspector displays associations and member affiliations. Trusted commands are not browser mutation endpoints; the ordinary reference profile starts with no dynamically founded associations. Tests exercise explicit foundation, rejection, joining, leaving, dissolution, branch isolation, replay and population conservation. Limits: this is a minimal voluntary membership structure, not yet a full operating organization. It requires co-location and unanimity for admission/dissolution, so separated or deceased members can prevent those actions; estate, involuntary removal, delegation into new associations, spontaneous formation and facility/asset transfer are deferred. No invented private agreement beyond explicit supplied joint requests. M1 full CI succeeded; M2/M3 consolidated native regression passed before M4.

## H6H-M5 — Consolidation and H6I handoff

See [H6H_HANDOFF.md](H6H_HANDOFF.md) for architecture, verified baseline, acceptance gate and H6I roadmap. The consolidated profile and governance.bench.mjs combine the reference components, explicit human-founded association and independent ordinary/Knox+external supply disruption branch. This is a bounded integrated diagnostic, not calibrated population behavior or proof of spontaneous organization founding. Verify final HEAD CI before accepting H6H.

## H6I-A — Persistent household membership foundation

H6H consolidated CI run 46881117497 (ba0a151daee48ffb83fa85123a060540a165d184) passed native, browser and all reference diagnostics. Household identity is a stable compressed origin-pool/ordinal key, not a dwelling address or legal owner. Census-derived household counts and group quarters remain reference controls; generated membership is synthetic and never establishes kinship. No household agent is introduced. Baseline counts remain distinct from current membership. A household can retain an empty identity; dwelling and tenure are explicitly unknown. The legacy home and atHome fields refer to the origin residence pool, not a dwelling or changed routine assignment.

A sparse event-backed overlay handles explicit adult departure and admission to an existing household with a distinct eligible co-located adult sponsor. Admission may also transfer membership from another household atomically. These requests are trusted, pinned, in-process only, not autonomous decisions or legal authorization. The committed exact participation/interaction events carry before/after references and prior household/participant event links. Current membership, reverse roster and last change are derived from those events; checkpoint/fork preserves the world event ledger. Unattached adults remain exact citizens. Group quarters and minors retain baseline membership in this slice. No physical relocation, tenancy, relationship, property or schedule changes are implied. No eager household materialization; sparse state grows with touched identities and households. The mechanism cursor scans only new world events per index and copies matching events only; rebuilding an index after restore scans prior history once. Future archive compaction must retain this projection or its validated summary.

H6I-B will separate typed owners/accounts, physical possession, legal title, access and obligations. H6I-C will bind actual labor and trade counterparts to atomic conserved quantity/payment exchanges. H6I-D will read household reserves and obligations through configured forces; H6I-E will verify ordinary/disruption scenarios and statewide performance. New household founding, dependent transfers, guardianship, dwelling assignment and tenancy changes remain subsequent work, not inferred facts. Run `node --test historical-simulator/households.test.mjs` plus consolidated CI.

### H6I-A2 — Sparse household founding

The trusted individual household action also supports founding a new independent household. Its origin namespace is the founder's baseline residence pool and its ordinal is beyond the baseline range, derived from the committed event ID. Founding atomically changes the individual's membership; it does not create a dwelling or a new citizen. Empty identities remain discoverable. The inspector's trusted read method `foundedHouseholds` pages them separately from census controls; `households` remains the baseline ordinal page with current member counts. Membership alone does not grant property rights. No dependent transfers or group-quarters exit rules in this increment.

### H6I-B1 — Exact sparse economic accounts and attributed exchanges

Optional trusted inspector constructor option `economy` accepts version 1 with a source label and explicit account definitions (id, typed owner, unit, exact integer opening balance and authorized individual ordinals). The opening balances must sum to zero per unit including explicit negative boundary-source accounts; boundary accounts cannot participate in individual exchanges. No default cash is invented and no per-citizen account is allocated automatically. Ordinary account balances are nonnegative and fixed-point integers (e.g. USD.cent). Each transaction is a bounded set of signed postings with net zero in every unit, all checked before commit. Account balances are separate from force scores and from physical stocks, legal title and access. A quantity account may describe claims or abstract inventory, but is not a duplicate world food stock.

The generic ledger accepts individual, household, organization and public owners; no owner type has agency. Explicit authored signers and a trusted current-authority callback are required for every posting, with all signers exact, eligible and co-located. The inspector currently authorizes only self-owned personal accounts and explicitly granted household accounts whose signer is still a member. Organization/public account execution awaits actual delegated authority bindings. Transfers do not establish legal ownership or physical delivery. Both debit and credit signers are required, including separate parties for bilateral exchange. Events carry exact participants, balanced before/after postings and account causal predecessors. Checkpoints retain the optional normalized profile and validate replay; forks use the same opening commitments with independent histories. No browser mutation endpoint, dynamic money creation, debt, wage accrual, physical acquisition integration or calibrated prices yet. Tests include multi-unit exchange, insufficient balance rejection, authorization, replay, branch isolation and loss of household authority after departure.

### H6I-B2/C design constraint — physically grounded settlement and contingent acceptance

User direction (2026-12-02): Currency and payment instruments must have a physical component and can be rejected based on circumstances. A balanced accounting entry is necessary for a settled exchange but is not sufficient evidence that payment was feasible, accepted, or actually delivered.

- Distinguish denomination/unit of account, the underlying asset or claim and its issuer, the instrument used to convey it, physical possession/location, title, access/authority, and settlement. Cash is physical inventory (compressed by denomination/quantity where appropriate), not an automatically spendable bank balance. Deposits and credit are claims with counterparties; cards are credentials/instruments, not the underlying funds. Digital records, terminals, communication, clearing and institutions require physical infrastructure. No duplicate inventory or automatic conversion between cash, deposits and credit.
- Settlement feasibility is a separate authoritative check based on the actual instrument, available tender, actor access, local infrastructure, route and counterparty capabilities. Providers are configurable, not hardcoded to USD, card networks or Knox. Power loss can disable a terminal or payment rail without erasing the underlying claim; resilient/offline rails require explicitly modeled capability, limits and later reconciliation. Physical cash requires possession, delivery and, where relevant, change.
- Acceptance is an individual decision (including acting under delegated merchant rules), not a property of a currency or an autonomous institution. Configured forces can evaluate expected purchasing power, local acceptability, credible issuer/claim continuity, availability of alternatives, urgency, risk, prior transactions and the individual's actually available observations/reports. Do not give people omniscient knowledge of issuer failure or collapse. Anticipated failure may reduce acceptance before a real failure; actual failure does not impose universal or instantaneous rejection. A physically feasible payment may still be refused, and individuals may disagree.
- Barter, commodities, alternative currencies, deferred payment and locally recognized credit must be possible through the same offer/authorization/settlement contracts; no privileged universal money score or scripted switch to barter. Separate quoted valuation from contractual denomination and actual settlement quantities. No automatic exchange rate, legal-tender acceptance, or magical substitution of one payment instrument for another.
- Before integrating physical grocery acquisition or wages, implement an ordinary reference vertical slice in which exact actors propose tender, independently accept or refuse, and settle atomically with goods/claims and causal evidence only if feasible. Preserve rejected proposals as distinct from completed trade (and only record an actual attempt where resolved). Counterfactuals: normal service, disabled electronic rail with intact claims, available cash accepted, available cash rejected on individual evidence, and alternate tender/barter. Assert no stock/payment mutation for refused or infeasible attempts, conservation, deterministic replay and independent fork state. Keep B1 as an accounting primitive rather than treating its trusted abstract exchange command as a complete trade model.

Future H6K infrastructure must supply actual power/communication/service dependencies; until then use explicit synthetic condition providers with provenance and independently controlled availability. Preserve macro-first compression: physical cash lots and homogeneous claim cohorts may be batched with exact allocation; realize unique instruments/assets only where meaningful. No COGR dependency or autonomous institutional agent.

### H6I-B2a — Physically grounded tender reference

Optional economy.settlement version 1 binds each unit to a physical portable lot or institutional claim, denomination and issuer label; separate personal accounts hold each type. The reference lot account is itself the authoritative portable inventory (not an extra copy of world regional stocks); ownership and custody coincide only in this limited personal-carried fixture. Notes are counted in denomination-specific units, not automatically fungible with bank claims. Physical transfer follows the exact co-located holder. Claim transfer requires a configured physical credential carried by the payer and a compatible terminal at the encounter location with actual world condition dependencies. No fallback conversion or assumed offline operation. The profile forbids bypassing these checks through the B1 abstract command.

Trusted `resolveTender` accepts a reciprocal bilateral offer, explicitly named exact actors, legs and recipient-attributed personal assessments. Each receiver independently compares the supplied assessment (0–10000 configurable desirability, not a monetary value or a factual issuer report) against their own configured threshold. These are trusted explicit inputs, not yet autonomous force/epistemic projections. The engine independently checks actual balances, instrument bindings, terminal location and world conditions. Rejected or infeasible actual attempts have no postings; settled attempts commit both sides atomically. Malformed/unauthorized commands do not create events. Causal links include prior account and infrastructure occurrences. Checkpoints/forks reconstruct attempts and balances; condition evidence records the observed value and links its prior change where available. No global currency-collapse flag. The reference counterfactual covers electronic payment before and after power interruption, physical cash after interruption, refusal of feasible cash, alternate commodity barter, replay, branch isolation and quantity conservation.

Limitations: this slice is personal portable custody only, with static authored instruments/terminals and no theft, independent title/access or credit creation, denomination change-making, physical regional grocery-stock integration, dynamic credential possession, or automated offer generation. Real physical infrastructure is still a configurable world condition proxy; the wider asset/claim system and H6K infrastructure must extend these bindings. Legacy B1 abstract accounts remain available only without the opt-in settlement profile. Run `node --test historical-simulator/settlement.test.mjs`.

Settlement replay resolves each infrastructure requirement against the actual historical condition immediately preceding the attempt, not its present value or a possibly stale cited occurrence. The sparse condition journal is derived lazily from world history and updated as conditions change. Regression tests cover recovery, stale evidence rejection, remote terminal infeasibility, refusal by either counterparty and prohibition of implicit cross-unit conversion.

#### Whole-offer motivation-based acceptance

The reference threshold remains supported for simple explicit assessments. Alternatively, an actor's acceptance policy can declare a standard configurable motivation template (the shared ForceRegistry/motivation-template machinery). The trusted offer provides a single personal current/candidate measurement bundle for that individual, including outgoing costs as well as incoming tender; individual legs for that actor carry null threshold assessments. The complete exchange is evaluated once, with independent channel tradeoffs and pressure constraints. Unknown applicable measurements cannot be fabricated as a refusal or acceptance and reject the unresolved command. Force evaluation uses the actual participant template/state and commits the measurements, projected comparison, and decision for deterministic replay. This is still a trusted projection interface, not an automatic source of market or issuer knowledge. Physical infrastructure checks remain independently authoritative, never directly substituted for the person's measurements. Tests cover rejection of feasible cash through perceived risk, acceptance of commodity barter, a multi-tender bundle evaluated once, unresolved measurements and checkpoint reconstruction.

Inspector-level regression coverage exercises the configured geographic world, actual co-located household members, local/remote payment terminals, rejected attempt history, pinned revision rejection, checkpoint profile identity and independent ordinary/Knox settlement branches. This remains a trusted reference interaction, not a generated shopping or labor schedule.

### H6I temporal design constraint — historically situated transaction practices

Payment and transaction systems are scenario-era and locality dependent, not timeless. Separate the date a technology becomes possible, its local physical deployment, institutional eligibility and merchant enrollment, individual access and learned habits, transaction-specific preference and cost, and actual ability to settle. Do not interpret existence of a payment instrument as universal adoption. Use a configurable calendar/era binding and dated evidence for historical generation; do not hardcode a year or a US-specific payment method into the generic ledger. Profiles may differ between native-era, later Central Valley, ordinary/non-apocalyptic and other worlds. Adoption can change during historical/live simulation and vary between merchants, individuals, income groups, locations and types of transactions, with persistent infrastructure and relationships. Avoid globally switching all actors at a calendar threshold.

Illustrative US profiles (not calibrated rates): early twentieth-century cash, checks, merchant-specific charge plates/accounts and paper records; 1990s/2000s cash, checks, credit/debit cards with variable merchant coverage, signature/PIN, dial-up authorization and manual fallback where actually supported; later widespread electronic/contactless and online transactions where physical infrastructure and enrollment exist. Merchant charge plates and general-purpose bank cards are distinct instruments. Historical research references: Smithsonian National Museum of American History, Plastic Payments (https://www.americanhistory.si.edu/explore/exhibitions/value-money/online/innovations-money/plastic-payments); Federal Reserve History, Electronic Point-of-Sale Payments (https://www.federalreservehistory.org/essays/electronic-point-of-sale-payments); Federal Reserve Payments Study historical noncash series (https://www.federalreserve.gov/paymentsystems/2024-The-Federal-Reserve-Payments-Study-Initial-Data-accessible.htm). Noncash statistics cannot establish cash's share of point-of-sale transactions.

A transaction workflow is a configurable set of stages (discovery/contact, offer, acceptance, authentication/authority, delivery, settlement, record/receipt, later clearing where necessary), not a universal instantaneous electronic checkout. A check, store tab or manual card voucher may establish a pending claim rather than final settlement; model subsequent clearing, failure, deadlines and recourse without double counting funds. Physical notes, documents, terminals, credentials, communications and transport requirements should be specific to the actual workflow. Paper and offline methods are not automatically available when a network fails. Preserve exact identity, physical conservation and individual agency; institutional policies constrain individual actions but are not decision-makers.

Acceptance and selection use individual observations and configured forces, including familiarity, convenience, merchant capabilities, expected acceptance elsewhere, fees, delay, urgency, risk and trust. Age/era is context, not a deterministic individual preference. Reference counterfactuals should hold actors and resources constant while varying historically plausible instrument availability, merchant enrollment, individual habits and infrastructure; assert period-inappropriate methods cannot execute, available methods can still be refused, and alternative methods require their own prerequisites. Test paper/deferred versus immediate settlement and replay. Preserve sparse cohort/lot representation; do not instantiate every card or transaction record eagerly.

### H6I-B2c — Configurable transaction calendar and adoption

Optional settlement.era version 1 establishes an explicit scenario calendar (startDate, minutesPerTick) separate from the host date and from the dataset reference date. It declares method-specific introduction/withdrawal dates, physical/claim unit compatibility, local/portable deployment, open/enrolled sender and receiver access and immediate/deferred workflow type. Local deployment and exact participant enrollments are dated half-open windows; they can differ independently and expire. No global adoption is inferred from the introduction date. Claim terminals and credentials explicitly declare compatible methods. Existing profiles without an era retain legacy semantics.

An offer must name its method on every leg in era-enabled profiles. Pre-introduction methods and unresolved deferred workflows reject the command without creating a fictitious encounter. Actual proposed use of a known but unavailable, undeployed or unenrolled method is an infeasible attempt, with no posting. Physical feasibility, balances, instruments, and independently evaluated acceptance remain separate. Event evidence retains the scenario date and the exact method evaluation; replay recalculates it at the event tick and rejects mismatches. The reference calendar uses synthetic dates/coverage to demonstrate early-century cash/barter, 2000s partial local adoption and modern instrument compatibility; these are not calibrated historical market shares or a change to CV canon. Method selection/learned habits and dynamic individual adoption commands are not yet automated; enrollment windows are authored scenario facts. Deferred paper/credit workflows are recognized but deliberately blocked until a clearing/obligation contract is implemented. No separate eager population model is introduced.

### H6I-B3a — Independent physical custody and storage access

Optional settlement.custody version 1 partitions physical title-account quantities into exact homogeneous custody lots, not duplicate stocks. The default portable lot is in the title owner's custody; explicit opening custody may split a quantity among people and configured sites. Payment credentials are single physical units, distinct from the claim balance. Site access is independently open or restricted to authored exact individuals. A trusted individual may store or retrieve a quantity at a site they can physically access, or hand it to a distinct co-located participant. These operations change custody only; retrieval of property by a non-owner does not confer title or adjudicate legality. No invented theft/consent narrative beyond the recorded action. A title owner cannot spend an unavailable cash lot or use a credential held elsewhere. The authorized tender path still requires title and sender possession; unauthorized resale, coercion, seizure from another person, legal adjudication, title succession, ownership by groups, dynamic grants and site infrastructure remain later work.

Settled exchanges move title balances and corresponding carried custody lots in the same occurrence, never duplicating inventory. Claims retain their balances when physical credentials are inaccessible. Rejected attempts have neither title nor custody effects. Custody movement and tender events retain causal predecessors and reconstruct from the same ordered world ledger on restore or fork; replay checks the exact custody partition and event participants. Only touched assets require mutable partitions. Trusted inspector methods assetCustody and authorizedCustodyAction expose the sparse projection; no browser mutation endpoint. Tests cover inaccessible stored money, partial lots, third-party retrieval of a card, return by handoff, refused payment, conservation, fork isolation and corrupted custody evidence. Existing settlement profiles remain compatible when custody is omitted.

### H6I-B4a — Physical deferred payment and outstanding obligations

Optional settlement.deferred version 1 requires the era and custody profiles. It binds a declared deferred claim method to minimum clearing delay and presentation window in world ticks, compatible clearing fixtures, and exclusive single-use physical credentials. A reciprocal offer can include one signed deferred claim from buyer to seller against physical consideration. Issue does not require funds to be available or clearing infrastructure to be operating: those are checked at later presentation. The accepted issue atomically transfers the physical goods and document custody and creates one paired payable/receivable with the issue event as stable ID. It makes no claim-balance posting or money creation. A refused/infeasible offer does not consume its document. A used document cannot issue again. The reference document itself remains a physical custody asset; the obligation creditor and original mandate are distinct from the authored credential owner.

The named creditor explicitly presents the document at a compatible clearing site after the configured delay. The original signed mandate authorizes only the specified accounts and amount; the debtor need not participate again, and no institution autonomously decides. Actual creditor custody, terminal location, historical infrastructure conditions, time and sufficient funds are verified. Successful presentation posts the claim transfer once, discharges the payable/receivable and links its issue and intervening attempts. Missing paper, interrupted clearing, insufficient funds or expired presentation record an unpaid attempt without reversing delivered goods, destroying the debt or mutating balances. This is not a bank-agent simulation or a legal model of check law; expiry disables presentation under this instrument, not the underlying obligation. Retries are possible inside the presentation window. No partial payment, interest, fees, cancellation, recourse, negotiable endorsement, reservation, insolvency, lending or wage obligation generation yet. Existing immediate profiles remain unchanged. Trusted inspector paymentObligation and authorizedPaymentPresentation expose the new projection. Tests cover issue during disruption, single-use paper, later recovery, actual creditor attribution, stale/corrupted replay, branch isolation, refusal, insufficient funds, loss and expiry. Synthetic historical reference, not calibrated adoption.

### H6I-B4b — Alternative tender and partial obligation repayment

A named outstanding obligation can be repaid through an explicitly agreed immediate tender bundle without reusing the original document or requiring a global exchange rate. The exact debtor and creditor must be eligible and co-located; the debtor explicitly assents to a specified reduction in the obligation's own unit and the creditor assesses the tender using the configured acceptance policy. Whole-offer force policies can also evaluate the debtor's outgoing cost and expected reduction. Tender uses the existing era, deployment, enrollment, instrument, custody, balance, infrastructure and acceptance checks; all legs must convey assets from debtor to creditor, and a new deferred instrument cannot discharge the debt. Reduction must be positive and no greater than the outstanding balance. No implied conversion, goods reversal, or money creation. The original signed face-value mandate is superseded upon any successful alternative repayment, preventing duplicate collection; the remaining obligation survives and can be paid through another agreed repayment. Lost paper or an expired presentation window does not disable alternative repayment. A failed attempt leaves assets and debt unchanged. Actual repayment atomically posts tender, adjusts custody and reduces the paired payable/receivable, with original and preceding successful obligation events as causal predecessors. Replay recomputes the entire plan. Trusted inspector authorizedObligationRepayment is pinned and not exposed as a browser mutation. This is a reference repayment contract, not legal check cancellation rules. General issuance from labor, rent, lending, forgiveness, negotiated replacement instruments, interest and insolvency are still separate future work.

### H6I-B4c — Contract-backed earned obligations

Optional settlement.deferred.services defines configured service policies (activity or interaction mechanism, exact interaction role if applicable, denomination unit, fixed rate per qualifying committed occurrence, and maximum contract term in world ticks). A profile can have service policies without paper clearing rules. Exact individuals explicitly assent to an agreement in a co-located occurrence. The reference contract binds its service region and half-open active period. A later explicit worker recognition cites a real committed event within the contract term and region, with the exact worker in its eligible participant ranges and configured role. Administrative assessments, prior events, wrong roles, absent workers, out-of-term service and reused worker/event pairs cannot earn compensation. Duplicate credit is forbidden across overlapping contracts in this reference profile. Recognition can occur after the term has expired if the service actually qualified when performed. The obligation is derived from the configured rate, not a caller-invented amount; no money moves on recognition. Actual service, agreement and previous recognition provide causal evidence, replay validates them, and the paired obligation shares the existing alternative tender/partial repayment machinery. No payment document or invented debtor participation is required. The sparse projection touches only contracted/credited identities, including when the service occurrence represents millions of participants. Trusted inspector agreement, recognition and read APIs require pinned state for mutations.

This is an individually agreed fixed-per-occurrence service contract, not a complete employment/payroll or institutional representation model. The service mechanism must be explicitly configured as qualifying performed service, not attendance/scheduling; no automatic contract generation, hourly duration accounting, automatic accrual, organizational debtor authority, loan/rent issuance, employment-law rules or service production integration yet. Recognition is explicit and a qualifying service can remain unrecognized. Future integration should derive accrual from committed service and policy in bulk, not infer it from administrative completion assessments. Tests cover exact roles, chronology, double compensation, assessed-versus-performed service, term boundaries, late recognition, actual repayment, compressed ranges, conservation and corrupted replay.

### H6I-C1 — Organizational service and wage settlement reference

Service policies now recognize actual production resource-flow occurrences with exact primary worker participation and an explicit configured mechanism, in addition to activity/interaction policies. An optional settlement.authority profile binds a named organization, facility, authoritative role and staff groups, scoped permissions (service-agreement and/or repayment), and real world condition requirements. Groups can be those supplied by the existing organizational authority adapter; the generic economic core does not depend on geography or institutional agents. Authorization is explicit configuration, not inferred from membership or from an organization's existence. Exact representatives assent to service agreements; the organization is the debtor, not the signatory. Organizational claim accounts are supported only with a configured scope; physical group custody and ordinary organizational sales are not yet enabled. An authorized current representative (not necessarily the original signer) can settle an earned obligation using organization-owned claims, a compatible physical credential, a real rail and independently accepted tender. No implicit access to personal money. Static account signer and actual group authority both constrain payment. Historical membership and condition checks reconstruct authority immediately before the occurrence, including later revocation, without requiring the representative to still hold the role at restore. The lazy group journal stores only group-change events. This reference remains explicit agreement and recognition, not automatic payroll, calibrated employment, or a new autonomous organization. Automatic compressed accrual and real merchant inventory integration remain next.

### H6I-C2a — Nexus Exchange design transfer: composable service clauses

Reviewed the separate Nexus Exchange repository (main, contract registry specification and Java Contract, Clause, ContractTemplate, Outcome, Receipt, DisputePipeline records). Transfer the design, not the implementation: stable versioned clause IDs, fully explicit accepted terms, template validation and contextual authority. Historical Simulator already has stronger causal occurrence/replay and physical settlement foundations. Contract receipts should be realizable residue from actual events, never a second source of truth; enforceability/recognition, guarantors, escrow, disputes, jurisdiction and attestations are useful future extensions but not prerequisites to ordinary commerce. Do not import NeoForge, chunk influence, Nexus substrate or an external Nexus dependency.

Optional service templates now accept a composable array of typed clauses. The independent service clause registry validates required occurrence, compensation and term clauses and optional minimum net local production output and maximum credited occurrences. Unknown/missing/duplicate clause types fail closed; exact quantities and stable versioned types are normalized. Accepted contract records retain the complete clause parameters and earn evaluation uses the persisted terms, not hidden mutable template defaults. The rate remains fixed per qualifying occurrence; output threshold is an additional service qualification, not an invented per-worker share of group production. Existing flat policies and their historical journal remain compatible. The registered vocabulary is deliberately small and limited to executable service semantics, not a claim of a generalized legal enforcement system. Later templates can extend handlers rather than duplicating entire transaction/labor mechanisms. Automatic accrual, role adapters and merchant inventory integration remain next.

### H6I-C2b — Automatic service accrual from committed occurrences

Opt-in service templates (flat or clause-backed) may declare accrual:"automatic". The accepted agreement records that mode; earlier explicit-recognition contracts and journals remain valid. The economic projection consumes the same ordered world journal, including matching service mechanisms. An eligible committed activity, interaction or production flow creates an earned payable/receivable deterministically at its original event tick. No extra participation/recognition event, worker presence at query time, or institutional decision is invented. IDs are "service:<agreement event>:<service event>", separate from numeric document/recognition event IDs. Queries, checkpoint restore and forks reconstruct these obligations without changing world revision. Existing immediate tender repayment can address such IDs; repayment causality includes the agreement and actual source event. Explicit recognition is blocked for automatic agreements. Overlapping automatic/manual agreements for the same worker, region and service mechanism/kind are conservatively rejected rather than silently selecting a wage contract. Optional output/credit-limit clauses are evaluated chronologically.

A sparse index scopes contracts by region, mechanism and occurrence kind, with sorted contracted worker ordinals and binary range intersection against actual committed participant ranges. It never iterates all identities in a compressed service range. This increment supports automatic accrual for sparse individually agreed contracts (including organizational debtors), not a homogeneous workforce-wide compressed agreement or batch liability representation: each credited contract/event still creates one sparse obligation record. The trusted inspector accepts composite IDs in paymentObligation. Historical feed still shows actual service and contract events; automatic accrual is derived economic state rather than a standalone occurrence, and a future realization/feed adapter should expose its linked receipt without inventing participation. Full group contract formation, aggregate wage liabilities, payroll scheduling and merchant stock integration remain pending.

### Cross-cutting requirement — deterministic citizen-level historical refinement (H6I onward)

Compression is a representation and execution strategy, not a reduction in the fidelity of an individual citizen's life. Every citizen has a persistent identity and a potentially detailed, coherent life history, especially in configured geographic areas of focus. HE itself must be able to resolve this detail without requiring a COGR instance or Zomboid. Outside focus, bounded aggregate approximations are acceptable where exact microstate is unnecessary; in focus, progressively resolve the detail that makes the playable world and its people convincing. Do not equate "not materialized" with "did not exist", and do not require per-citizen eager execution or an exact cent ledger for every person statewide.

Design toward reversible resolution changes: coarse distributions and conserved pools; deterministic identity-conditioned disaggregation; household/workplace/network-level joint constraints; individual biographies, schedules, assets, debts and plausible historical activities; then exact materialized state where relevant to interactions or gameplay. Distinguish exact authoritative facts from aggregate constraints, deterministic generated detail, explicitly unresolved facts, and private knowledge. Immutable baseline detail should use versioned domain-separated seeds keyed by persistent identity, scenario and stable contextual coordinates, never query order or a transient cohort index. Shared history across forks must remain consistent; branch-specific changes derive from branch-divergent causal facts, not a new random biography. Relationships, transactions, joint events and property must be refined jointly from stable shared anchors, not independently sampled from opposite ends.

Coarse economic accounting may represent approximate distributions and batched liabilities rather than every historical cent. Refined allocations must conserve the represented authoritative quantity (or stay within explicitly declared aggregate uncertainty), respect already committed transfers and reservations, and never create a second inventory or freely resample funds. Before refined resources or generated facts affect a consequential action, materialize/bind the required state and provenance at the appropriate authority boundary; refinements must not rewrite committed history or previously established playable detail. Distinguish a constrained historical elaboration of a committed occurrence from newly generated background history: the latter must be compatible with known state, plausible chronology, shared participants and available resources, and must be anchored consistently before becoming authoritative. A plausible narrative alone is not evidence that an event happened or was perceived.

Acceptance targets: repeated requests for the same citizen at the same historical boundary give identical detail; different resolution orders and overlapping queries agree; household members and counterparties share consistent histories; aggregate constraints and exact committed events survive refinement; a materialized citizen can be compressed/suspended and later resumed without losing consequential facts; forks preserve common history and diverge only where caused; richer focus-area generation remains possible without statewide eager allocation. The existing realization seed, household index, exact participant ranges, temporal fields and constrained historical batch elaboration are starting points, not a complete biographical engine. H6I merchant/household economy work must preserve these refinement interfaces; H7 archive and H8 adaptive simulation must make the cross-resolution guarantees executable. No claim that full deterministic life reconstruction or approximate-account disaggregation is already implemented.

### H6I-C3a — Stock-backed merchant checkout reference

Optional settlement.merchants binds a real world resource stock at a leaf facility to a personal or organizational merchant, explicit per-lot quotes by tender unit, and sparse pre-authored exact buyer collection stock slots at that same site. There is no duplicate inventory/account for the goods. Buyer and seller are eligible exact co-located individuals; buyer explicitly assents to the quote and seller evaluates tender using the existing acceptance model (whole-bundle motivations remain supported). The payment uses real personal portable lots or claims, configured era/rail/credential/custody checks and the seller's actual account. Organizational claim sales require a current scoped representative with sale permission and account signature authority; organization-owned physical cash is not yet supported. The same committed encounter transfers a conserved quantity of existing stock into the buyer's local collection slot and records balanced monetary postings; unsuccessful checkout has neither effect. The MacroWorld localTransfers primitive allows conserved same-leaf stock transfers in observation interactions without changing population state. Historical resourceBefore uses the actual world resource journal (including other stock flows) to verify purchase state and causal predecessors on replay. No implicit delivery home, new physical asset-account copy, global exchange rate, deferred merchant sale or automatic shopping is introduced. This is a trusted sparse reference path; existing aggregate commerce can still use the same shelf stock but does not yet enforce purchasing budgets. Collection slots are local authoritative resources allocated to buyers by the profile, not a general mobile custody/parcel system, and should not be drawn from by unrelated mechanisms. Dynamic slots, household budget/refinement, aggregate checkout integration, organizational cash custody and carrying/delivery are next work. Inspector authorizedMerchantCheckout is pinned, not a browser mutation.

### H6I-C3b — Purchased cargo and physical delivery reference

Optional exact buyer collection bindings may declare delivery:{carryLimit,stops:[{region,stock,requires}]}. The ordered stops are distinct leaf regions with exclusive configured stock slots; each leg must be traversed from the previous location, with the buyer actually present, sufficient source stock, positive bounded carried amount and satisfied explicit route conditions. The exact buyer's population transfer and conserved stock relocation occur in one MacroWorld.transferRanges event with movementId and cargo resource effects. No second inventory, duplicated goods, inferred vehicle, instant home allocation or new payment. Uncarried goods remain in their prior stock slot; ordinary movement without cargo does not automatically move it. Invalid attempts fail before mutation. Historical replay verifies exact buyer/route, condition and resource state immediately before each transfer, including stock and condition causal predecessors; branches retain independent delivery state. Trusted inspector purchasedDelivery and authorizedPurchaseCarry expose this path. Existing aggregate movement and acquisition adapters remain unchanged. This is a pre-authored sparse forward-route reference, not an automated trip planner, calibrated carrying model or guarantee of physical route adjacency beyond authored stops. No elapsed travel duration enforced by this API; callers must schedule movement consistently with their geography. The final slot is buyer-bound local stock, not automatically a shared household pantry or proof of actual dwelling. General mobile custody, dynamic slots, household pooling/consumption and automatic acquisition budgets remain future work; unrelated trusted stock mechanisms must respect the exclusive slot bindings.

### H6I-C4a — Deterministic conserved personal asset refinement

Optional economy.pools declares exact aggregate opening controls over stable contiguous human identity ranges. Each pool has a unique ID, unit, inclusive start/exclusive end, conserved integer total, explicit domain seed, bounded split skew (0–5000 basis points), provenance source and normalized algorithm he.asset-pool.dyadic.v1. The versioned dyadic allocator splits the total proportionally by interval size, then applies bounded deterministic signed hash variation using the pool seed, ID, unit and interval endpoints. The two child allocations always sum to the parent. A point or interval resolves without walking all people; arbitrary query order, partitioning of requests, geography changes and branch restore cannot change opening allocations. This is synthetic constrained disaggregation, not a calibrated wealth distribution, actual biography, or recovered historical bank statement. Separate pools of the same unit are separate holdings, not duplicate aliases. Pool totals enter the same balanced opening boundary conservation check as explicit accounts. Human coverage is validated against compressed identity ranges.

Virtual personal accounts use reserved IDs pool:<pool-id>:<ordinal>. Read-only account/citizen/range inspection generates no event, changes no revision and stores no person account. First committed posting materializes only that account's exact balance overlay; later postings and replay use the same opening and event history. Totals count each pool once plus committed deviations; pool stats expose materialized count, unresolved opening quantity and current balance. The existing settlement engine can use virtual physical tender (default owner custody) and claim accounts with explicitly configured compatible physical credentials; no freely generated payment card or initial external storage partition is implied. Existing explicit accounts remain independent. Trusted inspector economicPool, citizenEconomicAssets and householdEconomicAssets expose resolution; household view sums member-owned accounts, not common legal title or universally spendable household money. This reference supports deterministic opening stock refinement and exact sparse transactions, not automatic account formation, dynamic aggregate payroll/purchases, historical cashflow synthesis or calibrated household wealth covariance. Current range aggregation scans materialized account overlays; larger fragmentation will require an interval-indexed summary. Future aggregate activity must allocate/debit the same pool-derived assets or a compatible authoritative compressed overlay, never independently invent money.

### H6I-C4b — Correlated immutable baseline household asset refinement

An optional pool.layout selects he.asset-pool.household.v1. Pool start/end are now explicitly household indices (0 through the immutable baseline household count), not citizen ordinals. Layout contains home, households, exact compressed adult/minor baseline identity ranges (excluding group quarters), correlation domain, and nonnegative member weighting (adult weight strictly positive). The same quotient/remainder partition as HouseholdIndex maps those ranges to stable household ranks without instantiating rosters. The dyadic allocator assigns conserved quantities to households first, and cumulative integer weighted shares divide each allocation among personally owned member accounts. Weights are synthetic configured assumptions, not income, legal capacity, kinship or a spending entitlement; zero minor weight is allowed. Correlated pools sharing home, correlation, seed, skew and baseline layout use the same deterministic split pattern across units while independently conserving each unit. Incompatible correlated controls fail closed. Current household changes never redistribute opening assets; actual trades change exact account overlays. Pool range results identify their household axis and aggregate only the relevant baseline households, including sparse member deviations. Stats count actual represented identities, not household count. The generic ledger consumes a plain immutable layout; HouseholdIndex.baselineAssetLayout and the inspector householdAssetLayout method expose the authoritative baseline without population expansion. Inspector validates configured layouts against the actual baseline before use. Current household views still sum member-owned balances, distinct from baseline household allocation and common title. This is a reference correlation mechanism, not calibrated joint income/wealth/life history, household budgets, or generalized shared accounts. Existing individual-axis pools retain exact algorithm and journal compatibility. Further socioeconomic conditioning, aggregate balance updates and automatic commerce remain necessary.
