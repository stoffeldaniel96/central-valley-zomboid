# Historical / Live Simulator

The Historical Engine (HE) is an independent, headless civilization simulator. Central Valley Universe (CVU, working title) is its intended first player-facing application in Project Zomboid. Central Valley (CV) supplies the map, supporting submods and canon. See the [project boundaries](../docs/charter.md#project-boundaries). HE development remains independent of the terrain and elevation work.

## Current direction and delivery order (2026-12-10)

The [reality and shared-semantics roadmap](reality-roadmap.md) is the governing forward plan. HE pursues high-fidelity deterministic contextual reality, not narrative generation. Reuse COGR semantic tiers and shared action/affordance contracts without importing its runtime; prioritize causal density, ordinary-life observation, semantic/context interactions and measurable emergence. H1–H8 remain accepted reference scopes; H9A continues. The new R1–R6 reality expansion lane starts in parallel with host integration and does not depend on Zomboid. Older delivery notes below are historical where superseded by this plan. No runtime behavior or acceptance status changes merely from this update.

## R1 shared semantic foundation (in progress)

See [R1 source audit, compatibility and verification](r1-shared-semantics.md). The engine resolves a pinned offline snapshot of 21 actual COGR packages, recognizes 200 concepts and 26 action concepts, compiles shared contracts against sealed HE effect/affordance bindings, and pins opt-in action configurations in scheduler checkpoints. Strict registered opportunity composition separates conditional plan recognition from present availability, removes unsupported dependent projections and revalidates the selected root before authority admission. The two reference mappings are bounded local semantic expression and local navigation observation; the latter has a real candidate discovery provider. The generated inventory includes scoped optional opportunity assessment/evaluation/commit counters and explicit unknowns. Local Git source audit/candidate export does not silently adopt upstream changes. Tier A portable identity remains unresolved. No default legacy migration or game integration.

```powershell
node --test historical-simulator/shared-corpus.test.mjs historical-simulator/semantic-opportunities.test.mjs historical-simulator/cogr-corpus-sync.node.test.mjs historical-simulator/actor-semantic-knowledge.test.mjs historical-simulator/sustained-actions.test.mjs historical-simulator/local-semantic-exchange.test.mjs historical-simulator/instructional-dialogue.test.mjs historical-simulator/navigation-reports.test.mjs historical-simulator/actor-beliefs.test.mjs
node historical-simulator/run-semantic-coverage.mjs > build/semantic-coverage.json
# Optional, against a local COGR clone with the pinned commit:
node historical-simulator/run-cogr-corpus-sync.mjs C:\path\to\COGR master
```

All 16 prior focused and requested legacy regression cases were reported green. The next R1 increment adds sparse cohort-seeded actor recognition with event-backed exact overrides, strict action and thought admission, pinned cohort checkpoint configuration, shared action provenance and historical recognition reconstruction, and passive opaque foreign attachments. The 22 focused tests and requested legacy subjective/relationship/navigation regressions were subsequently reported green. Sustained shared action dispatch now reserves compatible activity channels and scoped stock claims, checks continued recognition and feasibility, and commits the domain effect only at its due boundary with direct start provenance. First R2 local signal and explicit instructional learning stages are implemented; ordinary exposure does not imply comprehension or recognition. The 36 focused native cases (including the pinned speech timing fix) subsequently passed. The next increment adds a scheduled actor-selected instructional dialogue: choose among bounded known candidate instructors, independently appraise request/response/readiness/demonstration/acquisition/use, enforce actor-owned causal context and replay recorded expression decisions. The resulting 46 focused native cases passed. This next increment implements versioned HE typed navigation questions and source-owned reports on actual COGR concepts, recipient-side comprehension and separate selected trust/age appraisal, bounded guidance sources and a scheduled question/report/acceptance loop. Accepted reports can alter actual perceived route evaluation without becoming firsthand knowledge or physical travel. All 58 focused native cases subsequently passed. The next increment adds sparse categorical actor beliefs with typed source bindings, lineage correlation, aging/contestation, owned evidence revision, actual ranker-based reappraisal, and opt-in inquiry-to-belief-to-navigation integration. All 71 focused native cases subsequently passed. The next increment adds source-linked multi-hop relays, original observation correlation, explicit altered claims and withheld attribution, candidate-specific selected payload context and scheduled independent forwarding/recipient appraisal. Eight additional native cases await execution (79 total); adapted actual-ranker/corpus/runtime test bodies and complementary actual-world/scheduler reference loop passed within documented fixture scopes. Adapted actual-source scheduler/navigation restoration, stock contention/loss and causal expression/learning checks passed within documented scope. Stock claims are controller-scoped rather than universal resource locks; the local signal is same-tick and learning uses configured examples. R1 acceptance and H9E/H10 resumption are not implied.

## Design commitments

- **World first:** Simulation De Jure supplies a frozen authored baseline, free of Knox, native tableaux and randomized scenario variance. De Facto is the realized historical/live state. Native De Jure remains separately playable under native assumptions.
- **Causal reality:** No blind meta-events. A sound, report, tableau or other observable effect must derive from an occurrence with consistent participants, state changes and discoverable or interactable consequences. Abstract resolution is valid; the absence of visible evidence is not evidence that an event was fake.
- **Proactive generation:** Establish the population and its initial history before observation. Lazy physical realization and constrained elaboration are optimizations, not the primary source of initial history.
- **Persistent identity:** Each entity is an individual particle or a member of an aggregate identity range, even when processing is batched. Humans are the primary modeling target; the kernel retains template-neutral mechanics. Relationships, locations, template-defined state and history remain associated with that identity.
- **Adaptive fidelity:** Schedule meaningful activations and evaluate local opportunities/encounters through spatial and causal indexes. Distant populations can be processed in batches; proximity is not the only relevance signal.
- **Continuous execution:** Historical acceleration and live execution use the same world rules and event semantics. Required progress must not depend on spare frame budget; optional elaboration can be preempted.
- **Runtime convergence:** Scenario configuration may constrain the starting distribution of living, infected, reanimated, deceased and migrated populations to match host capabilities. This is not arbitrary despawning or a generic requirement for non-apocalyptic scenarios.
- **Conservation:** Native hordes consume the citizen population in batches. A physical zombie is a realization of an existing citizen, never a second independent population. Host-controlled entities have exclusive ownership, and movement/death/destruction must flow back to the engine.
- **Host neutrality:** The kernel does not import Zomboid types, map formats or runtime dependencies. Stable geographic IDs and metric coordinates will be provided by adapters; do not alter the existing Turlock projection.

## Architectural direction — human civilization and subjective agency (2026-12-03)

HE is the mostly model-based counterpart to AFoBS: establish believable human civilization, introduce black swans and observe causal outcomes without prescribing a narrative. Ordinary society must function independently of Knox, a physical host or COGR. Humans are the primary design target; template-neutral mechanics may support other species where useful, not as an independent general-purpose simulation mandate. Planetary breadth and coherent, deeply explorable individual lives are complementary requirements.

### Priorities after H6 convergence

1. **Generalize execution.** Audit existing providers; versioned module/model manifests, typed shared state and effects, declared dependencies/capabilities, deterministic scheduling, bounded atomic admission. Prefer composable declarative templates compiled to indexed event/deadline/threshold/spatial activations and batch operators, not global rule scans. Specialized operators remain available. Preserve one authority for identity, conservation, occurrences and ownership; migrate incrementally with regression/benchmark parity, not wholesale rewrite.
2. **Broaden societal domains.** Connected breadth before isolated depth: demography/lifecycle, education, households, economics, health/physiology, disease, interpersonal life, law/order, violence/conflict/warfare, governance, construction/maintenance, material ownership, utilities, communications, transportation/logistics, agriculture/environment, culture and technology. Historically and geographically situated versioned parameters. Economics, health/disease, law/order and psychology provide contrasting reference models. Institutional actions attributed to authorized individuals or explicit delegated processes. Cross-domain consequences via shared facts, capacities, requirements, occurrences and opportunities, not bespoke scenario scripts.
3. **Deepen geospatial substrate.** Separate owning region hierarchy from overlapping polygons/jurisdictions, metric positions, sites/access points, fields and multimodal navigation graphs. Interruptible traversal, capacity/congestion, closures, exact individual and conserved cohort flow, spatial encounters and temporal position queries. Refine without teleportation/double counting. Versioned geometry and coordinates; preserve Turlock projection. Infrastructure may be persistent causal entities.

### Human agency and subjective existence

One persistent identity across domains. Citizen inspection should expose consequential decisions including deliberate inaction, perceived alternatives, motivations, intentions and outcomes; directed feelings toward people, places and objects; daily semantic thoughts and utterances; recipient-specific perceptions/interpretations; and autobiographical memories. Separate objective occurrences from subjective beliefs/recollections. Speaker intent, actual expression, recipient exposure, interpretation and response are distinct causal stages; no omniscience, automatic reciprocity or unobserved information transfer.

Borrow relevant COGR concepts and empirical assumptions, without importing COGR or requiring LLM inference. Versioned compatible psychological schemas and realization interfaces desirable; implementations independent. Five Factor/facets are dispositional baselines, not behavioral limits. Combine traits, affect (e.g. valence/arousal/control), biological impulses (threat, aversion, pain, hunger, fatigue), motivations, values, learned expectations, self-concept, knowledge, habits, relationships and contextual appraisal. Trait-incongruent behavior may create effort or conflict but is not automatically cognitive dissonance. Perceived cognitive inconsistency, motivational conflict, threat and unmet biological requirements contribute to appraised stress, modulated by coping/control and recovery; acute affect and cumulative stress have different time constants. Directional relationship dimensions evolve from perceived impact/intensity, frequency/recency, expectation violations, reciprocity, traits and existing associations. Familiarity is distinct from liking; positive and negative attachments may coexist.

Compose reusable operators (accumulation, decay, reinforcement, threshold, inhibition, saturation, discrepancy, appraisal, adaptation, association, competition, feedback) with bounded reproducible noise keyed to stable actor/occurrence/model identities, not query order. Noise may reflect stable individual differences, situational variability and uncertainty. Sparse state, analytical time evolution, event-driven updates and compatible cohort approximations; no mandatory per-human per-tick cognition. Capture actual semantic decisions and utterances where consequential; deterministic optional linguistic realization conveys modeled content/tone without inventing causal facts. Memory is a subjective trace (episodic, semantic, procedural, affective, autobiographical), not an objective event log: salience, accessibility, distortion and personal significance differ by participant and over time. Separate committed facts/effects, derived state, latent constrained context and projections. Inspection must not change committed history or choices; materialized details that affect subsequent reality require persistent commitments. Illustrative equations are not calibrated psychological laws.

### Delivery discipline

Finish H6I-E2 and H6 acceptance first, rather than further isolated economic features. H7 archive durability/compaction and H8 production scheduling remain cross-cutting requirements. Audit current primitives, prototype model contracts and compiled activation with existing economic/outbreak behavior, validate contrasting psychology/health/law models and spatial navigation/flow before broad expansion. No new milestone numbers assigned. Acceptance includes ordinary society, counterfactual disruptions, arbitrary citizen biographical/subjective drill-down, conservation, deterministic checkpoint/replay and sparse scale workloads. Local native verification, not remote CI, remains the release gate. This section records direction, not implemented capabilities.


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
| H6 | Reference milestone accepted (2026-12-10): native regression, B6 report integrity, deterministic restoration, HTTP/browser integration and all five reference scale gates passed |
| H7 | Accepted within reference scope: immutable content-addressed history, durable generations, bounded payload residency, exact reconstruction and continuation |
| H8 | Reference milestone accepted (2026-12-10): 860 native tests, exact cooperative and restored parity, bounded optional work and explicit resource admission |
| H9 | Next: Zomboid adapter, exclusive entity realization/return, native event ingress and population reconciliation; see h9-physical-integration-design.md |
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

### H6I-C4c — Funded compressed claim distributions

Optional economy.distributions binds a policy to a virtual personal asset pool, explicit funded account in the same claim unit, qualifying committed activity or production mechanism, region, fixed credit per actual recipient, physical credential, compatible terminal and (where applicable) historical immediate claim method and organizational distribution authority. This is a direct deposit/benefit style transfer into existing personal claims, not a merchant tender, physical cash delivery, autonomous institutional decision or wage discharge. One exact eligible human signer explicitly authorizes it; recipients derive solely from a prior qualifying committed occurrence and need not be present, accept a purchase or be fictional participants in the later authorization. All source identities must fall within the configured pool, including household-axis layouts; assessment and duplicate policy/source pairs are rejected. A configured era method must have open recipient access; sender enrollment, deployment and date are checked. Physical credential custody, rail conditions, source signer, organization scope and actual sufficient funds must all hold. No money is created. One journal occurrence debits the source and records compressed recipient ranges and a uniform credit. A sparse projection composes credits with exact individual transaction deviations without expanding recipients or changing original allocations. Pool range totals intersect recipient ranges with identity or baseline-household coordinates; exact account queries include the latest credit event for later causal dependencies. Replay recomputes evidence and source conditions. Receipt of credit does not confer payment credential access; no implicit acceptance, contractual discharge or source-event attendance is fabricated. This initial implementation indexes by pool and scans credit batches for point and range queries, not a balanced interval tree; future high-fragmentation optimization is required. Negative aggregate debits, partial recipient selection, cross-rail settlement, cohort contract liabilities and automatic commerce remain outstanding. Trusted inspector authorizedClaimDistribution exposes the explicit pinned action. Source occurrence and compressed effects provide refinement anchors, while citizen history indexing of recipient effects is future work.

### H6I-C4d — Bounded exact affordability partition

EconomicLedger.affordability({pool,minimum,ranges?,maxNodes?}) is a read-only financial qualification primitive for one personal pool and exact identity ranges (default entire pool). The result partitions candidates into affordable, unaffordable and explicitly unresolved compressed ranges, with exact counts, visited-node budget, completion flag and world revision. This is balance sufficiency, not physical custody, willingness, age/legal capacity, present location, rail access or authority to spend. Out-of-pool or overlapping input ranges fail closed. The query sweeps prior compressed credits and sparse exact account deviations into constant-delta identity segments. It recursively traverses the existing deterministic opening allocation tree using conservative integer lower/upper bounds, classifying homogeneous subtrees without resolving individuals. For household-axis pools, it maps each subtree into immutable adult/minor identity ranges and bounds weighted member allocations independently, resolving ambiguous rounding only within budget. If the threshold cannot be proven within maxNodes, remaining identities are reported unresolved, never assumed affordable. No events, account materialization, monetary reservations or state mutations result. The node budget bounds allocation traversal and exact leaf evaluations; initial credit/overlay/range processing is separate and scales with existing compressed fragmentation. Worst-case mixed wealth can require individual refinement and repeated bounded queries; no statewide sublinear guarantee for arbitrary thresholds. Inspector economicAffordability exposes the pinned read. This is a prerequisite to budget-constrained aggregate debits, not an implementation of purchases, aggregate payment authorization or spending itself. Tests compare both axes against exact account reads, cover sparse negative deviations, credits, bounded uncertainty, checkpoint replay, and classify a 40-million-identity homogeneous reference pool without individual expansion.

### H6I-C5a — Dated empirical economic reference layer

The 2020 geography remains a regression baseline, not a canon date. New offline versioned us-turlock-economic-reference.mjs retains the BLS December 2023 historical CPI-U table's annual index and published annual-average inflation for 1992–2023, national January selected commodity prices for 1993–2013 from BLS Spotlight on Statistics, and Census 2000 Turlock DP-1/DP-3/DP-4 demographic, housing, labor and income distribution controls. The actual census universe (18,408 households) and long-form income estimate universe (18,385) stay distinct. Income is nominal 1999 USD; rent is nominal 2000 USD. Sources and observation vintages are stored alongside data. Missing prices (e.g. early whole milk or 2023 in this table) are not silently substituted. Census values came from the published profile text; PDF screenshot retrieval was unavailable for that mirror. BLS annual-average values were checked against its PDF pages. CPI-U is national, not a local price level; annual average equivalents are ex-post calibration, not foreknowledge or automatic inflation of balances. No census income measure is treated as liquid wealth.

EconomicReference validates control arithmetic and provides explicit dated CPI observations, fixed-point nominal purchasing-power equivalents, observed January price queries, basket totals and exact proportional apportionment of income-band sample estimates to a modeled household total. Open-ended bands remain open; no fabricated upper bounds, personal incomes or deposit balances. qualifyBasket composes the dated basket with the existing compressed affordability query using an explicitly supplied pool unit and USD cents per unit (not an inferred exchange rate), without mutating balances or committing purchases. Actual merchant quotes, tender possession, acceptance and economic state remain authoritative; the basket is a reference constraint only. Additional local price series, regional wage/occupation distributions, wealth/liquidity surveys (e.g. SCF), consumer expenditure data and era-specific population geography are needed before calibrated automatic commerce. No forced canon year or 2020 population rescaling is introduced. Next: use dated references to calibrate configurable merchant/budget inputs, then authorized compressed debits and finite-stock acquisition.

### H6I-C5b — Reference-anchored opening quotes and household expenditure plans

EconomicReference.merchantQuote compiles an observed January commodity price into an explicit merchant opening quote using authored lot size, positive local/merchant price multiplier in basis points, and an explicit USD-cent value per tender unit. Round up to the configured indivisible tender unit; no implicit change, denomination conversion, or automatic inflation. The returned price fits settlement.merchants[].prices directly and retains dataset, item/reference unit, date, observed nominal price, assumptions and source URL. Settlement validates calibration arithmetic, retains the authored snapshot in each checkout's evidence, and checks it during replay. The adapter validates actual observations; the ledger checks the snapshot and arithmetic, not external source authenticity. Existing static merchant profiles are unchanged. This is a scenario authoring bridge, not live price-setting, geographic price estimation, or a claim every store charges the reference average. Scenario authors must bind the correct lot and period; the ledger does not automatically update or reject a historical quote merely because the scenario calendar advances.

EconomicReference.monthlyBudget computes a reference expenditure plan from explicit nominal annual income, monthly commitments, savings reserve, and observed-price basket quantities assumed to be monthly. Annual income is divided by twelve with floor rounding, including negative income. The result expresses planning capacity and shortfall, not an actual receipt, account, wage or cashflow. qualifyBudget independently checks an exact personally owned account's title balance in explicitly mapped USD cents; both budget and balance must qualify. It neither pools another member's money nor asserts physical custody, consent or operational payment rails. Household commitments, quantity choices, savings and income are currently supplied scenario/individual assumptions, not automatically generated from Census medians. The 1999 Census income distribution remains a dated statistical control, and monthly commitments can reference dated rent only when appropriate. Next: derive coherent household budget profiles from empirical distributions (including expenditure/wealth sources), and implement bounded authorized aggregate spending against actual balances and stock.

### H6I-C5c — Deterministic Census-conditioned baseline household profiles

EconomicReference.householdProfiles({region,referenceDate,seed,homes,openBandBounds?,ownerCountsByBand?}) constructs a bounded pure provider for immutable baseline household identities, with no roster or individual account allocation. The reference region/date must match the selected Census dataset. Explicit home bindings (sorted by stable ID) form one joint household rank space; all homes jointly conserve the modeled income-band counts and owner/renter marginals, rather than independently rounding each home. A versioned seeded affine permutation is a bijection over household ranks. It assigns income bands exactly in the apportioned counts and supports deterministic random-access reconstruction. A second bijection per band assigns tenure with proportional default joint counts; this is a synthetic conditional model, not an observed income-tenure cross-tabulation. Authors may supply explicit owner counts per band that preserve the owner total. Within finite income bands, a domain-separated hash supplies a uniform nominal-cent estimate; open-ended tails remain unresolved unless authors explicitly bound both ends. The values are generated estimates, not measured income, employment history, actual receipt or liquid wealth. Rent is exposed only as a dated regional median reference, not an assigned housing commitment; ownership category is modeled baseline tenure, not a dwelling or legal title.

HouseholdIndex.referenceDate and baselineMembership expose immutable origin independently of current membership. The profile's forCitizen validates the baseline date and bound household count, resolves the same profile for baseline members, excludes group quarters and leaves unbound homes unresolved. Household departure/foundation does not resample the citizen's baseline history; newly founded households are outside the Census baseline profile. The provider configuration is serializable and stable across query order and checkpoint replay, but must be explicitly supplied by the scenario author and preserved with scenario configuration; no automatic inspector or live budget mutation is added. No canonical scenario date selected, no 2020 demographics mixed silently with 2000 controls, and no correlation with asset pool balances, occupations or current earnings asserted. Next: join empirical occupation/expenditure and liquidity controls with actual historical outcomes, and implement bounded authorized aggregate debits.

### H6I-C5d — Dated occupational and liquidity reference reconciliation

New us-economic-livelihood-reference.mjs transcribes selected national private-industry all-worker hourly wage percentiles from BLS 1999 NCS supplementary table 2.1 (printed p.27), and national SCF 2001 family transaction-account holding incidence and conditional medians by housing status and national income percentile from Federal Reserve Bulletin January 2003 table 5B (printed p.13). Both source tables were checked against PDF page images. These are national observations, not Modesto/Turlock-specific wages or household balance measurements. Historical local OES archive links redirected; a regional wage import remains needed. SCF families are economic units, not identical to Census households; renter-or-other survey group is used as a reference for modeled renters, and conditional median is not a mean or population total.

LivelihoodReference.wage resolves observed percentiles or explicitly derived interpolation within p10–p90, not unsupported tails. reconcile binds existing baseline work-group membership to explicit wage occupation/annual-hour assumptions and an optional percentile (otherwise stable identity-domain hash within supported percentiles). It uses immutable HouseholdIndex.baselineMembers and historical membership at journal boundary 1, never current membership to rewrite background. Wage year must match the household income reference year. One qualifying adult assignment produces a modeled earnings estimate; unbound or multiply bound adults remain unresolved, and minor assignments are rejected pending a separate model. The signed residual relative to household income remains explicit, not invented employment, pension, benefit or transfer. Baseline assignments are proxies for 1999 work, not proof of past attendance. Income/open tails remain unresolved where appropriate. No money, employment, contract or journal event is created.

Liquidity controls expose published incidence and conditional medians by tenure or explicitly supplied national income percentile (not a local rank). compareLiquidity uses an explicitly dated snapshot and selected declared claim units with authored USD-cent mappings to sum current personally titled claims of baseline members and compare them to the tenure reference. It does not assume account access, full SCF transaction accounts, household legal ownership, or inferred cash. Snapshot year is caller asserted, not enforced by a calendar. No opening wealth distribution is yet fitted to the SCF median/participation rate; the comparison provides calibration diagnostics rather than a second invented asset state. Next: use actual regional wage and joint liquidity controls to constrain authored pool generation, then authorized aggregate spending and provisioning.

### H6I-C5e — Local survey-fitted sparse opening liquidity

LivelihoodReference.compileLiquidityPools is a bounded scenario-authoring adapter (maximum 100,000 baseline households, explicit budget). It uses existing Census-conditioned tenure profiles, immutable baseline adult identity, and the 2001 national SCF transaction-account incidence/conditional medians by tenure. It rounds modeled holder counts to nearest integer per tenure, ranks households by domain-separated stable hashes, and chooses the first baseline adult as the sole modeled individual title holder for each selected household. This ownership choice is a synthetic assumption, not observed joint title or a claim about actual first-adult financial responsibility. A separate deterministic rank assigns positive balances to symmetric outer groups (floor 40% each) and a central median group, with authored lower/upper multipliers. Exact conditional median is preserved for every nonempty holder stratum. Aggregate opening quantity follows from this synthetic distribution, not an observed SCF total or mean. National SCF family data are a proxy for local Census households, and 2000 baseline tenure is explicitly projected to a 2001 reference snapshot. Income-percentile correlations, empirical tails, joint ownership and dynamic account opening remain unresolved.

The compiler returns at most six sparse fixed-opening asset pools and a provenance/control manifest, including the exact required balancing boundary opening. The author must explicitly bind the unit to a nominal USD-cent claim, include balanced boundary accounts, and preserve the manifest. No generated cash or credentials are added by a query. The local authoring pass temporarily enumerates households and sorts ranked candidates; this is not a statewide sublinear allocator. The ledger's generic he.asset-pool.sparse-fixed.v1 accepts canonical disjoint member ranges, positive fixed per-member opening and exactly conserved total, with no layout or skew. Only member identities have these virtual accounts, including after replay; nonholders are not zero-balance account holders. Range sums, credit eligibility, individual resolution, stats and affordability use the sparse membership rather than the bounding interval; exact transaction overlays remain sparse and compatible. Other asset pools or explicit accounts are independent, so the fitted incidence refers only to this generated account family. No automatic merchant authorization, enrollment or account-opening workflow. Next: authorized compressed spending, with physical tender and individual assent remaining independent gates.

### H6I-C6a — Bounded standing-mandate compressed claim collection

Optional economy.collections binds a policy to a claim pool, explicit recipient account, actual prior activity mechanism, fixed rate, region, receiving individual's physical credential and terminal, and explicitly authored standing paper mandate group/source/archive stock and unit. Where era or organizational authority is configured, the rail must be an immediate claim method with open sender access and the recipient's valid access; the actual recipient representative must have current collection authority. The mandate group is a trusted scenario or adapter assertion of scoped prior individual signed assent, not inferred from account ownership, income, attendance, or affordability. The archive is a real world resource with at least one signed-paper unit per current mandate group member; this is a coarse physical aggregate, not exact document custody or cryptographic signature verification. Existing generic group changes can remove a mandate; callers must only add signed mandates after real authorization. The policy binds one group to one fixed recipient/rate/mechanism, and collection does not imply a new payer interaction or contractual discharge. No aggregate card-present transaction, cash withdrawal or point-of-sale shortcut.

Collection intersects the exact prior committed activity participants, historically current mandate group ranges and pool coverage. It evaluates actual balance sufficiency using bounded affordability at the pre-event ledger state. Unresolved qualification rejects the entire attempt; unaffordable and unmandated participants are excluded. A successful collection closes that policy/source pair, including any excluded participants (partial retries require a separate future mechanism). If nobody qualifies, no event is recorded. One exact authorized collecting human records the receipt, and the signed compressed balance adjustment plus explicit recipient posting conserve the full amount. Prior relevant monetary batches, individual postings, mandate group changes, archive and rail changes are causal predecessors. MacroWorld.groupMembersBefore reconstructs compressed historical group membership with the existing journal. Replay recomputes qualification without recursive synchronization; individual balances, pool sums, affordability and future credits compose with negative adjustments. Stats distinguish positive credited and debited quantities. Inspector authorizedClaimCollection exposes pinned trusted action. The source occurrence establishes activity, not evidence of a debt, and standing mandate validity currently does not automatically terminate on payer lifecycle changes. No dynamic paper mandate signing workflow, expiry, exact archive possession/identity verification, failed-attempt journal, or arbitrary aggregate shopping implemented. Next: bounded actual individual purchase opportunities with finite inventory and consumption, then integrated economic scenario.


### H6I-C6b — Bounded motivated exact purchase opportunities (candidate)

EconomicLedger.previewCheckout is a pinned read using the same exact merchant, tender, authority, acceptance, custody, era and stock planner as checkout. An optional versioned purchase intent compiles an authored motivation template with explicit goods and tender reserve ratio bindings. Observations derive from the buyer's actual configured collection and delivery-route resource balances and personally titled tender, not a fabricated pantry or household-wide account. The model compares the projected acquisition and cost; outstanding goods count toward the target, and excess quantity or insufficient titled tender cannot authorize the modeled checkout. Actual physical tender or payment credential possession remains an independent gate. The policy, stock snapshots and projection are recorded for selected checkout and recomputed on replay; relevant stock event predecessors are retained. Existing explicit checkout remains unchanged without intent.

selectPurchase evaluates at most 64 exact, already co-located alternatives for one buyer, merchant, tender account and identical authored intent, ranks only feasible and motivated candidates by configured score and stable candidate ID, and optionally commits at most one checkout at the pinned revision. Rejected previews are not fabricated checkout attempts. Candidate enumeration, target/reserve choice, actual seller assessment, current authority and route bindings are trusted domain inputs; no automatic travel, cross-merchant search, household consent, household pantry allocation, currency conversion, or automatic scheduler integration yet. Ratios use bounded six-decimal fixed-point projections; tender reserve is in the selected tender unit. Verification: new native regression cases included; run node --test historical-simulator/settlement.test.mjs before promotion. Next: wire bounded individual opportunities to historical activations, derive targets from dependent/household consumption and expose budget-consistent multi-merchant offers.


### H6I-C6c — Household-conditioned exact provisioning (candidate)

provisioning-target.mjs derives a deterministic resource target for one bounded current household roster from an explicitly dated/scenario-sourced requirement template. Rates are exact nonnegative resource units per configured period by age class and state. Zero must be explicit; missing rates make the target unresolved, not zero. Target includes current members who are away (future household provisioning rather than immediate presence), and reports present members separately against the explicitly bound delivery region. The period length and planning horizon are policy assumptions, not automatically scheduled consumption. The buyer must be a current adult household member; membership alone is not legal authority to use others' funds.

planHouseholdPurchase binds one exact household identity, buyer, merchant, and real final delivery stock; it never infers a dwelling from the household's geographic identity origin. It reads the current HouseholdIndex and ledger route at the pinned revision, counts goods already collected/in transit separately from delivered stock, and constructs C6b purchase intents only when the requirement is fully resolved and stock is insufficient. No separate pantry or money is generated. Alternatives still share one merchant, buyer, and titled tender account. The resulting checkout carries the bounded roster, requirements and binding snapshot; replay recalculates its target and validates the actual ledger route and preceding membership occurrence (if any), but the ledger does not independently reconstruct the historical roster from the geography data. The trusted adapter supplies that observation from current HouseholdIndex. Explicit buyer refusal now fails closed instead of being overwritten by the modeled decision.

This is a one-route provisioning adapter, not yet a persistent household-wide stock registry: scenario authors must not assign one stock to several unrelated households or assume independent routes share a reserve. It does not implement nutrient intake, periodic consumption, payment on behalf of other members, travel scheduling, alternate merchants or aggregate automatic commerce. Tests cover absent members, explicit missing rates, bound stock, no double replenishment, membership departure, refusal and checkpoint replay. Native regression execution remains required before promotion. Next: add exact, causal household consumption against the delivered stock and time-integrated activation; then tie replenishment to the existing generic scheduler without synthesizing transactions.


### H6I-C6d — Bounded recurring household consumption (candidate)

household-consumption.mjs adds an opt-in periodic resource consumer for at most 4,096 detailed households. Each binding names a household identity, actual delivered stock, versioned age/state requirement table, first due boundary and period length. Household identity is not inferred residence. Only present members with positive configured requirements receive allocations; absent members do not consume this stock or acquire a shortage assessment elsewhere. Missing present rates fail closed. The provisioning planning horizon is not multiplied into one consumption period.

Allocation uses exact integer proportional shares with largest-remainder rounding and stable ordinal tie-breaking. This is a reference allocation policy, not a claim about family authority, actual dietary distribution, nutritional adequacy, or psychological state. One committed interaction debits finite delivered stock and names actual allocated consumers. Unmet modeled requirements are recorded separately as administrative assessments by state, not as fictitious meals, illness or conscious complaints. No new goods, money or lifecycle reserve restoration is implied. Stock, membership and prior recorded period predecessors establish causality. Replay recomputes shares, validates debit, participant ranges, batch completeness and causal links. The roster is supplied by the trusted current HouseholdIndex, not independently reconstructed at historical boundaries. Multi-event batches are synchronous but do not provide rollback on unexpected failure.

installHouseholdConsumption registers recurring explicit tasks; their next due times survive scheduler checkpoint restore when rebound with seed:false. No automatic integration into geographic scenario providers, no catch-up of skipped periods, no general away-from-home intake model or statewide performance claim. The caller must preserve the configuration and bind the actual merchant delivery stock; duplicate stock and household/unit bindings within a provider are rejected. No global registry or cross-household duplicate intake prevention yet. Unknown-rate and zero-demand periods advance scheduling without journaling a consumption event. Native regression execution remains required before promotion. Next: integrate a selected local household cohort with purchase, carry and consumption activations.


### H6I-C6e — Scheduled bounded provisioning journeys (candidate)

household-journeys.mjs installs explicit recurring household provisioning tasks for up to 4,096 authored buyer/route bindings. It derives current household requirements at home and at the merchant, distinguishes delivered from outstanding purchased stock, and uses the bound titled account and declared quote to decide whether to attempt a trip. It does not inspect actual merchant stock at home. Each activation moves at most one route edge, resolves at most one exact checkout, or waits. Route stops/conditions/quote come from EconomicLedger.purchaseRoute; reverse traversal uses the same authored edge requirements (reference symmetric route assumption). Positive step/idle intervals are authored ticks, not measured geographic travel times. Buyers and stock bindings are unique within a provider. A changed household membership or externally moved buyer suspends automatic home departures rather than commandeering another individual.

At the merchant the trusted offer provider supplies independent seller assessments and exact candidate payment instruments; only co-located eligible sellers are considered. C6b/C6c select actual feasible purchases within configured quantity and carry capacity, with explicit refusal excluded. No purchase is recorded for hypothetical alternatives. Successful checkout can carry a verified exact outbound journey event as a causal predecessor; replay validates its movement mechanism, buyer, destination, and merchant. Existing checkout callers remain compatible. Actual purchased cargo is moved only through ledger carryPurchase; when a shelf or personal tender runs out, no new stock or money appears. Pending cargo can trigger recovery trips. Blocked edges defer movement, preserving the actual current location. Empty-handed movement remains a real committed transfer.

This is a bounded reference provider, not a general human scheduling model: no cross-merchant search, individual travel opportunity arbitration, empirical travel duration, independent seller decision generation, wage generation, or autonomous restocking. A trip can repeat after idle delay until household demand is satisfied or actual funds are exhausted; no failed hypothetical checkout event. The same authored offer provider and configuration must be rebound on restore with seed:false. Native tests exercise an explicitly finite multi-period purchase/delivery/consumption fixture, route closure and replay, and are pending full Node regression execution. Next: consolidate native regression validation, broaden the pilot with earned income and finite merchant replenishment, then scale via local cohort opportunity scheduling.


### H6I-C7a — Direct economic regression gate

Remote CI is optional and is not a prerequisite for historical simulator development or verification. Run the native, dependency-free Node regression suites from the repository root:

```sh
node --test historical-simulator/settlement.test.mjs historical-simulator/household-consumption.test.mjs
node --test historical-simulator/*.test.mjs
```

The second command uses shell glob expansion; on shells that do not expand globs, pass the test file paths explicitly. Use the same Node version as the project's existing local verification instructions. No remote services or workflow dispatch are needed for these commands.

Verification at 04261155ccde6bcfcc78be9e3ba2f1b0dd384a6d: all 49 settlement and all 3 household-consumption test bodies passed in a direct JavaScript execution harness using the actual repository MacroWorld, EconomicLedger, HouseholdIndex, ActivationScheduler, motivation, provisioning and journey implementations. The harness loaded the exact homeGroup helper from local-activity.mjs without initializing unrelated local-activity modules, adapted ESM imports/exports, and supplied synchronous test/assert and structured-clone equivalents. This is a direct integration regression result (52/52), not a native Node test runner result or full repository regression. No remote CI was dispatched. The wider suite remains pending native local execution. Next: earned income and finite merchant replenishment, preserving the same local testability.


### H6I-C7b — Recurring productive work and wage settlement (candidate)

employment.mjs installs bounded explicit work and payroll activations for up to 4,096 individually contracted workers. The contract must already exist through bilateral agreement (with organizational representative authority if applicable), specify automatic accrual, and qualify actual production. No agreement, employee assignment, compensation amount or payment instrument is invented. Each work boundary checks the exact current worker, workplace, optional assigned group, conditions and finite inputs, then commits one actual production flow. Output and other contract clauses are enforced by the existing automatic accrual projection. No boundary input or stock creation without a declared conversion is allowed. Earned compensation remains an outstanding obligation until actual settlement. Separate delayed payroll tasks consult a trusted offer provider, require explicit debtor assent and co-location, and defer to the existing economic ledger for authority, acceptance, method, custody, funds and exact debt reduction. Unpaid obligations survive bounded retries; no money is minted to balance accounts. Checkpoint rebind uses seed:false and the same authored configuration and offer provider.

Scope is a reference productive-work adapter, not universal employment: no commute, shift-duration accounting, labor motivation, cross-provider scheduling conflict resolution, nonproduction services, actual empirical wage calibration, or general payroll batching. Rates are inherited from existing contracts; one production occurrence is one compensation unit, not automatically an hourly wage. Authorized payroll provider must decline when organizational authority is unavailable; malformed proposals fail loudly. Explicit tasks may accumulate for accrued obligations until processed; no population-scale efficiency claim. Next: finite merchant procurement and integrated work-to-purchase scenario. Added three native regression cases; execute directly, not through remote CI.


### H6I-C7c — Finite local merchant procurement (candidate)

Procurement is an explicit settlement binding between a merchant's real stock and a distinct, co-located supplier stock, with authored exact quotes and access conditions. Independent human buyer and seller assent/acceptance, actual money, period-specific payment methods, custody and infrastructure are enforced by the existing settlement planner. Organizations can use claim accounts only, with separate procurement and sale grants for their representatives. Stock and money transfer atomically through the same committed encounter; insufficient funds, stock, failed conditions or refusal do not change either. Replay recomputes evidence, stock debits/credits, postings and causal predecessors. Supplier stock may feed multiple merchants if its unit and owner are consistent, but cannot overlap retail/collection/delivery inventory. Procurement appears in occurrence projections with actual resource effects and account postings.

A bounded explicit scheduler adapter observes reserve targets, real available tender and supplier inventory at the shared procurement site, then asks a trusted individual offer provider for a proposal. No automatic grant, assent, pricing or money is created. One policy per retailer per provider; checkpoint rebind with seed:false. This is co-located handoff, not geographic shipping; reserve target and quote are authored assumptions, not a demand forecast or empirical wholesale price. No remote freight, supplier credit, multi-supplier competition, or organization-owned physical cash. Authority errors are explicit, not automatically retried. Next: validate direct regression and organizational cases, integrate production, earnings, merchant purchases and household consumption in one scenario.


### H6I-C7d — Integrated 28-day reference economy (candidate)

reference-economy.mjs composes actual MacroWorld, EconomicLedger, HouseholdIndex, ActivationScheduler, production/payroll, procurement, provisioning journey and consumption providers. A four-person synthetic fixture has one household worker/shopper and dependent, a retailer and a producer/employer at the same market site. Six opening physical tender units and 56 finite raw input lots are explicit; the merchant starts with two goods. One daily production occurrence converts two raw lots to two wholesale lots and earns two tender units. Retail and wholesale prices are both one tender unit per lot, deliberately zero retail margin to isolate conserved circular cash. An authored daily activation alignment places the household worker at the workplace during a provisioning trip, with payment and procurement before return. This is a narrowly synchronized reference scenario, not an employment commute or general market model. No new money, raw stock or household income is introduced after opening.

The demo outputs baseline and a three-day workplace interruption (days 8–10), with weekly cumulative summaries and conservation invariants for money, raw inputs, goods, compensation and population. Tests assert normal circulation, causal propagation of lost production to household shortages, and exact mid-journey checkpoint continuation under different activation budgets. All inputs and timings are synthetic, calendar anchor April 2000 only; empirical price and wage references are not applied to this fixture. Run locally with `node historical-simulator/reference-economy.demo.mjs` and `node --test historical-simulator/reference-economy.test.mjs`. No CI dependency. Next: remove artificial schedule alignment with independent work/travel arbitration and broaden procurement and merchant choice.


### H6I-C7e — Independent commute and detailed activity commitments (candidate)

activity-commitments.mjs adds a small explicit scheduler state provider for per-person exclusive commitments and bounded recurring protected windows. A projected-duration commitment cannot begin across another owner's protected window; actual commitments remain held until explicitly released even when the estimated duration has elapsed. This avoids commandeering a person stranded on a route. Windows are authored opportunities, not proof of attendance or an economic preference. The owner is a scoped scheduler rule/job identifier. State is checkpointed alongside explicit activations; restoring requires the same registered windows. The existing macro cohort opportunity allocator remains independent.

Employment optionally supplies a route, edge duration and shift duration; independent departure, travel, work completion, payroll and return activations use real locations and route checks. A blocked outward edge cancels or returns; a blocked return retains exclusive commitment and retries. Work completion is not earned simply by reserving time. Household provisioning optionally checks and acquires the same shared commitment before departure and releases on return; it cannot overlap a protected window on its nominal duration or commandeer an already occupied buyer. Legacy providers without commitments remain compatible. This is detailed-cohort arbitration, not a general motivation-based calendar optimizer: no preemption, empirical travel times, daily full time accounting, or arbitration of other independent providers yet.

The reference economy has an opt-in independent mode with an explicit commute and separate shopping trip, preserving the old fixture for comparison. Synthetic schedules and rates remain test inputs. New tests cover exclusivity, checkpoint replay and four-week circulation. Native Node regression remains pending; direct execution is required before promotion. Next: independent competing alternatives and temporal scoring using the existing generic opportunity competition layer.


### H6I-C7f — Simultaneous detailed activity competition (candidate)

activity-competition.mjs connects the existing motivation compiler and generic opportunity allocator to exact-person departure opportunities. Sources register read-only previews of due explicit activations; the first due source for an actor considers the other simultaneously pending registered sources, scores them with one shared configured motivation template and trusted measurements, and chooses at most one. The choice is cached for the current tick and checkpointed (including a pause between losing and winning activations). It is not a historical occurrence. Only the selected source may acquire a commitment, and existing domain checks still gate actual movement and work. No automatic assent or financial transaction follows from selection. Protected windows and active commitments continue to constrain availability; a competitive employment contract opts out of its authored exclusive protected window, not the obligation itself. Legacy behavior is preserved unless a competition provider is explicitly installed.

The reference economy offers an additional synthetic mode with simultaneous work and shopping departures and configurable income/goods preference weights. Its measurement adapter uses actual titled cash and delivered/outstanding stock, with deliberately simplified hypothetical changes. This is a bounded greedy simultaneous-choice adapter, not full time optimization or a labor market: it considers due tasks only, not future opportunities; no preemption, global provider integration, cross-merchant comparison or rescheduling of missed work; source previews scan pending explicit tasks (bounded detailed use only, not scalable statewide). If a selected opportunity becomes infeasible before execution no fallback is fabricated. Measurements are trusted deterministic projections, not inferred emotions. Tests exercise both selection directions and checkpointing between decisions and effects. Run directly with `node --test historical-simulator/activity-competition.test.mjs`. Next: expand competing suppliers/merchants, improve measurements and time opportunity discovery, and consolidate direct regression results.


### H6I-C8a — Bounded instrumental opportunity projection (candidate)

instrumental-opportunities.mjs evaluates one explicitly offered departure root followed by bounded hypothetical steps. A data-only graph names exact nonnegative quantities, minimum requirements, signed effects, explicit predecessor actions, durations and ratio measurements. It rejects unknown quantities, cyclic predecessor graphs and negative projected resources, and never executes or journals a forecast. Each distinct action may occur once per search path; other simultaneous roots cannot be executed as later steps unless represented by a separate explicit future opportunity. It discounts marginal force relief by elapsed ticks, permits zero/negative intermediate scores only where existing tradeoff policy permits them, preserves hard pressure constraints and unknown-measurement rejection at every step, and requires positive cumulative improvement. A root that exhausts its deterministic node budget fails closed rather than ranking a partial search. Search is bounded by horizon, depth, nodes and graph size.

Activity competition optionally accepts a shared instrumental graph provider instead of immediate measurements. Each due departure is scored against the same opening quantities and metric mapping; the selected root alone can request an actual commitment. Diagnostic projections persist in the current-tick checkpoint, not the historical journal. The future path is explanatory, not an accepted plan or promised consequence. The existing immediate scorer remains the default.

Reference mode "instrumental" assumes an explicit shared local inventory report at the decision boundary, forecasts one small production/payment/procurement/purchase sequence, and uses the same goods-oriented weights as the immediate model. Exact quotes, hypothetical effects and delays are synthetic; the reference graph is not a general supply-chain planner, a calibrated knowledge model, or permission to read private stocks in production. No learning, cross-tick plan persistence, uncertainty distributions, general action discovery or multi-person forward simulation yet. Tests exercise neutral instrumental actions, conservation, cyclic/budget rejection, the earlier deadlock and checkpoint restoration. Run `node --test historical-simulator/instrumental-opportunities.test.mjs`. No CI dispatch. Next: causal observation and experience-based expectations rather than omniscient projections.


### H6I-C8b — Direct observation and bounded experience-based expectations (candidate)

experience-ledger.mjs provides opt-in sparse actor/topic histories for explicit observable local stock thresholds. A direct observation requires exact eligible co-location, a declared public stock binding, and a pinned revision. It commits one participation event with the observed Boolean threshold, not the hidden exact balance. Replay validates the actor, stock snapshot, causal predecessors and observation, then reconstructs the last configured number of samples per pair. Same-tick repeated views are idempotent. An age-limited Beta-style count estimate uses explicit positive prior counts; unknown or expired observations revert to the prior, not authoritative reality. Samples and prior evidence are distinct. No inferred conversation, emotion, or fabricated memories. Existing social-ledger report handling remains separate.

Instrumental actions optionally specify successBps; cumulative path probability discounts marginal relief under the assumption that failure terminates the path with no modeled further effects. Hypothetical conditional success quantities still obey existing nonnegative/resource and pressure constraints. This is not a calibrated stochastic planner: conditional probabilities and failure costs are not learned or simulated, and successive trials are not necessarily statistically independent. Existing deterministic projections default to 10000 bps.

Provisioning can explicitly invoke an observation adapter on arrival before checkout. The experienced reference mode uses own cash/route stock and a local observation-derived probability for a shopping threshold. Other people's balances and current remote stock are replaced by authored synthetic one-cycle assumptions, not read from world reality by that forecast. Other domain feasibility checks still use authoritative reality. Future restocking/purchasing probabilities are configured hypotheses. The reference mode is not calibrated, does not transmit reports, and does not yet integrate the existing social ledger. Rebuild experience from actual committed events on restore; no independent memory state can silently diverge from history. Tests cover divergent experience, stale samples, remote observation rejection, replay tampering, uncertainty scoring and checkpoint continuation. Run `node --test historical-simulator/experience-ledger.test.mjs`. No remote CI. Next: information transfer with source lineage and competing merchant discovery using distinct per-person expectations.


### H6I-C8c1 — Sourced reports and competing merchants (candidate)

ExperienceLedger optionally accepts a report policy (attenuation per hop, bounded hops). A share is an explicit co-located two-human interaction, not global dissemination. The sender must have retained the original direct observation or a retained sourced report. The listener's estimate incorporates discounted evidence once per original source, expires by original observation time (not hearsay time), rejects return to the original observer, and retains at most the configured number of newest source events per actor/topic. Replay reconstructs both direct and received evidence from committed occurrences and checks participant roles, content and causal lineage. Direct evidence remains distinct; no fabricated message content or false-report generation.

Merchant delivery profiles can opt in with sharedFinal:true. Only an identical final region/stock, buyer and goods unit may share a slot; intermediate stock and retail source bindings remain exclusive. The ledger counts all opted-in routes' outstanding stock plus the final pantry exactly once in purchase intent, including replay. Household planning exposes routeOutstanding independently so recovery targets the correct route. A single provisioning provider with activity competition may offer several such routes for one buyer/household/requirements; the selected journey alone moves and buys. Existing exclusive routes remain compatible. New choice context exposes the merchant identifier for configurable price, route and individual expectation measurements.

The reference competition test uses two distinct inventories with a common seller/site to isolate the information effect; the source report changes the selected departure and actual stock settlement. It does not yet model endogenous price competition, merchant discovery outside authored routes, independent retailers in different locations, spontaneous report exchange, misinformation, or multiple buyers sharing a household pantry. Reports require explicit participation and use synthetic attenuation rather than calibrated trust. No CI. Native tests remain locally executable; direct regression validation is required.


### H6I-C8c2 — Independent competing market reference (candidate)

installCompetingProcurement is an optional bounded co-located supplier-choice adapter. It compares up to 64 independently supplied proposals for the same merchant, using exact read-only ledger settlement previews and a trusted configurable scoring callback. Only one feasible selected proposal can commit per activation; no hypothetical transaction is recorded. Existing single-supplier scheduling remains compatible. Provisioning journeys optionally use a common absolute departure cadence, avoiding drift between winning and losing merchant opportunities.

competing-market.mjs provides a synthetic 14-day seven-person fixture: two distinct households, two geographically separate retailers, three local suppliers, explicit opening cash and goods, distinct retail and wholesale prices, daily finite physical operating inputs and no new cash or finished goods. Buyer choices use their own available tender, quoted prices and observation-derived availability estimates. Retail procurement uses a synthetic quantity/price score and actual supplier feasibility. The access interruption blocks both household routes to one site for days 5–8; no special redistribution behavior is scripted. Summary checks exact currency, goods, operating inputs, population and merchant cash reconciliation. Net cash flow is not accounting profit (no inventory valuation, rent, wage expenses or depreciation). No production or household wages in this finite fixture; the earlier circular-economy reference remains separate. The two suppliers at A are co-located; no freight assumed. Run `node --test historical-simulator/competing-market.test.mjs` locally. No CI. Next: more diverse household decision profiles, demand and supply dynamics, and performance measurement.


C8c2 measured reference results (14 days): baseline A sells 24 lots and B zero; A uses 4 cheap supplier lots and 18 backup lots, then exhausts supply, leaving four daily household requirements unfulfilled. The configured learned availability and price tradeoff retains A customers even through the two final stockout days. With the four-day A access interruption, customers choose B and continue choosing it after reopening: A sells 8 and B 20; all 28 household requirements are met, with each household retaining 2 of its original 40 tender units. All five conservation checks hold in both runs. These outcomes illustrate path dependence under the authored preference and evidence-window settings, not a universal prediction about real markets. Further exploration, switching incentives, working capital and income are necessary. The baseline intentionally does not assert positive market share for every retailer.


### H6I-C8c3 — Bounded information-value exploration (candidate)

opportunity-exploration.mjs provides an optional deterministic score multiplier for feasible, already motivationally eligible opportunities. Configured maximum bonus (0–10000 basis points) is multiplied by the greater of evidence scarcity (1/(1+sample count)) and normalized evidence age. No samples or stale evidence permit the maximum multiplier; dense fresh evidence reduces it. This is a heuristic information-value term, not a new need, a probability estimate, or a forced exploratory action. It cannot authorize an ineligible projection, circumvent exact commitments/route checks, or manufacture an opportunity. Activity competition optionally requests an explicit evidence adapter, records current-tick ranking diagnostics in scheduler checkpoints, and preserves legacy behavior when disabled. An adapter may return null to opt a domain out. Future physical outcomes are not assumed. The competing market has an opt-in exploration scenario using per-person direct observations, 50% maximum bonus and a seven-day stale interval. These are synthetic parameters, not empirically calibrated human behavior. The policy does not yet account for opportunity-specific risk budgets, individual learning traits, or strategic sampling of negative-value opportunities. Run `node --test historical-simulator/opportunity-exploration.test.mjs`. No remote CI.


### H6I-C8c4 — Competing standing employment opportunities (candidate)

A single employment provider can now register multiple distinct bilateral automatic service agreements for one worker, bounded to 64 and only when all are explicitly competitive commute opportunities. Duplicate contract bindings and mixtures with exclusive jobs remain rejected. Service contract scope/overlap checks still apply. Same-tick departures share the existing opportunity competition and exclusive activity commitment state. The preview exposes contracted rate/unit, workplace, travel and shift time; it does not expose the employer's private tender balance. Actual work, resources, compensation accrual and payment remain independent ledger operations. This does not create jobs, resign from contracts, or assume that missing a contractual commitment has no consequence in the wider world; the fixture represents nonexclusive optional work offers, not full-time employment with mandatory attendance.

labor-market.mjs adds a seven-day four-person synthetic reference with two employers, two workers, different opening liquidity, compensation and commute/shift durations. Both workers have actual pre-existing agreements at both workplaces. The same motivation model compares projected own cash reserve against lost time, with no employment-specific preference. The interruption closes the higher-paying employer for two days. The reference has finite production and employer cash, no new money, no worker expenses, and an authored reserve target; travel cost is time, not fuel or fare. It measures exact work, paid wages, outstanding debt and conservation. Run node --test historical-simulator/labor-market.test.mjs locally. No CI. This is a standing-offer pilot, not a labor-market matching or job-search implementation. Next: household income and expenses in a common integrated market, and economic viability.


### H6I-C8c5a — Fixed recurring expenses and exposure (candidate)

Opt-in deferred.recurring:true enables explicitly accepted bilateral fixed-installment agreements for detailed individuals. The opening agreement commits exact parties, tender unit, amount, first delay, cadence, bounded installment count and purpose. The agreement is not a payment, nor proof of tenancy, delivery of service or future entitlement to resources. A creditor recognizes the next due installment in an actual participation record, wherever the creditor is currently present; debtor attendance is not fabricated. Late recognition retains the original due time. Duplicate, early and out-of-order installments are rejected. The existing obligation ledger owns payable/receivable and repayment, with original agreement and preceding recognition as causal sources. Projections of upcoming scheduled but unrecognized installments remain distinct from already issued debt. recurringExposure combines outstanding recognized balances and unrecognized amounts through a requested horizon without committing money or debt. Exact amounts remain unit-specific.

An optional scheduler recognizes due claims and separately attempts bounded payment using actual bilateral co-location, assent, accepted tender, custody and funds. A missing creditor delays recognition; failed payment does not forgive debt. A retry limit bounds automatic attempts, not enforceability. Checkpoint restoration rebinds scheduler state. The tests exercise forecast vs actual debt, late/duplicate rejection, partial payment, replay tampering, cash exhaustion, and actual retail revenue funding an expense. This is a fixed personal agreement, not automatic autonomous creditor activity, eviction, bankruptcy, compound interest, tax, organization-issued invoices, remote bill pay, accrual accounting or general legal enforceability. No dynamic price changes or complete household working-capital market yet. Next integrate scheduled obligations with household income/retail expense motivations and test sustained working-capital viability. No remote CI.


### H6I-C8c5b — Integrated fixed-expense financial cycle (candidate)

financial-position.mjs provides a bounded, unit-specific view of one personally titled account and explicitly known recurring debtor agreements. It separates recognized debt, scheduled but unrecognized amounts, a chosen liquidity buffer, reserve target, free cash and shortfall. Foreign agreements, duplicate bindings and unit mismatches are rejected. No reserve is escrowed or spent by the forecast. The provisioning provider optionally accepts a trusted dynamic reserve callback at checkout; the selected reserve target is persisted in existing purchase-intent evidence, but its derivation is not independently replayed as a financial forecast. A revision guard prevents unnoticed world changes during evaluation.

The opt-in financial reference mode extends the independent four-week circular economy, leaving earlier modes unchanged. Opening cash is 11 tender units (worker 4, retailer 2, producer 5); daily production earns 5 units, groceries cost 4, household fixed expense 1, wholesale stock costs 2 and retail fixed expense 2. Actual recurring agreements are made at opening. The worker evaluates a one-day expense horizon plus buffer at checkout; the retailer declines replenishment if it would spend the current reserve for due expenses. This is an authored policy choice, not legal priority or a mandatory hold on funds. Payments occur at explicitly scheduled local encounters. The summary separately reconciles wages, recognized fixed expenses and actual cash flows by actor, alongside currency, goods and population conservation. Three-day workplace disruption tests outstanding liabilities, not scripted recovery. These deliberately balanced synthetic rates, static prices, single creditor, and fixed schedule test cash flow, not representative rent, profit, a legal rental relationship, or statewide financial sustainability. No remote CI. Next: more independent creditors and income sources, adaptive prices/expense negotiation, longer differentiated household runs, and compression.


### H6I-C8c5c — Bounded bilateral inventory credit (candidate)

A procurement binding may optionally declare credit (one quoted tender unit, outstanding principal limit, maximum due delay). For individual parties only and an enabled obligation ledger, creditProcure checks explicit buyer/creditor assent, exact local actors, binding ownership, finite supplier stock, requirements and available credit. A committed issue transfers physical inventory and creates a paired payable/receivable; no cash posting, document, or new money. The original contractual due date is recorded; early repayment is allowed, overdue debt stays outstanding. Repayment of this claim requires exact same-unit tender equal to the reduction, with existing acceptance/custody/era/funds checks. A bounded per-binding index reconstructs exposure from committed issues and their real repayments; limit is revolving principal, with a separate 4096 lifetime record cap in this detailed prototype. Replay verifies stock, principal, terms and causal predecessors. Credit issuance is not counted as a cash settlement.

An opt-in separate activation provider offers credit only after ordinary procurement in the reference schedule, then retries actual repayment at bounded intervals; no assent is generated by the engine. This is local trade credit, not a loan of currency, bank deposit creation, general bankruptcy or debt renegotiation. The reference mode assumes explicit synthetic creditor willingness, a four-unit cap, one-day term and a repayment policy that prioritizes outstanding credit before current daily procurement. No calibrated underwriting or interest. Test both normal and disrupted financial reference, compare goods consumption and debt, preserve prior modes and verify checkpoint continuation. Native commands: node --test historical-simulator/credit-recovery.test.mjs historical-simulator/settlement.test.mjs. No remote CI.


C8c5c measured 28-day outcomes: no disruption, no credit issued, 56 goods consumed and 140 wages paid, no outstanding liabilities. Disruption without credit: 50 produced, 16 consumed, 60 wages paid, 103 outstanding liabilities (65 wages, 36 operating expenses, 2 household expenses). Disruption with credit: 50 produced and consumed, 125 wages paid, 36 lots delivered on credit, 34 principal repaid, 2 credit outstanding against a 4-unit revolving cap, 2 retail and 2 household expense arrears. Opening currency remains 11 units. Weekly cumulative consumption 14/22/36/50 vs 14/16/16/16 without credit. Credit is not cash, and credit availability is an authored scenario assumption, not a calibrated underwriting decision. The initial candidate had an omitted scenario wiring flag; corrected before the integrated run. All seven reference checks passed in both scenarios. The focused harness uses adapted JavaScript execution, not native Node or remote CI.


### H6I-C8c5d — Bilateral financial decisions and bounded term extensions (candidate)

financial-agreements.mjs provides a two-sided adapter to the generic motivation compiler and optional instrumental graph evaluator. Each actor has a distinct subject, observations, policy and forecast; both must independently prefer a proposal for mutuallyPreferred. A forecast is not actual assent. Providers remain responsible for explicit decisions, physical feasibility and execution. The optional adaptive reference credit offer evaluates inventory relief against exposure for the retailer and anticipated receipts against exposure and own liquidity for the supplier. The assumed future receipt probability and risk weights are synthetic. This does not read the other party's private account in the creditor forecast. Credit issuance still uses existing explicit bilateral authority and finite stock/credit bounds.

Opt-in deferred.extensions (maxExtraTicks from original due date, maxAmendments <=32) permits an existing individual recurring or trade-credit obligation's due date to be postponed by eligible co-located parties with explicit bilateral assent. Original origin, unit, principal, status and credit utilization remain unchanged; only effectiveDueAt, amendments and lastEvent change. The historical event contains original/prior/new due date, remaining principal and causal predecessor, and replay verifies all of them. No automatic forgiveness, interest, balance transfer or new agreement is created. An amended due date is currently contractual evidence only: existing automatic repayment schedulers retain their authored attempt cadence (early voluntary repayment is allowed); recurringBudget still conservatively reserves all outstanding debt. Follow-on work must introduce due-aware scheduling and liquidity forecasts before relying on extensions as a recovery strategy. No remote CI; focused tests verify bounded consent, principal, replay and adaptive reference restoration.


C8c5d measured adaptive-reference results: with the same 28-day rates and three-day closure, the independent retailer/supplier scoring policies accept the same credit issues as the earlier unconditional-assent fixture (50 goods consumed, 125 wages paid, 36 credit principal issued and 34 repaid; 6 total outstanding liabilities). Normal operations require no credit, with 56 consumed and no liabilities. All seven reference checks hold. This verifies preservation of successful recovery under this particular forecast configuration, not improved recovery or observed creditor refusal in that run. The generic bilateral regression tests separately exercise disagreement and delayed conditional benefit. The initial candidate omitted adaptive mode wiring; corrected before the successful integrated run. No remote CI. Extension scheduling and liquidity effects remain explicitly unimplemented.


### H6I-C8c5e — Due-aware repayment and temporal liquidity (candidate)

The opt-in temporal-liquidity module separates recognized outstanding principal, recognized amounts due now/through a selected horizon, scheduled but unrecognized recurring installments, and recognized amounts deferred beyond that horizon. It requires a personally titled unit-specific account and explicit known recurring agreements/trade-credit obligation IDs, bounded to 4096 records. It rejects stale revisions, duplicate references and foreign obligations. Reserves are decision inputs, not escrow, cash transfers or debt forgiveness. A hypothetical competing expenditure reports post-spend immediate and horizon shortfalls without assuming any future income or executing a payment. Future unrecognized installments outside the horizon are not included in deferred outstanding principal.

Recurring and trade-credit activation providers accept optional dueAware:true. Trade-credit first automatic payment is no earlier than the original due date; both providers postpone an automatic attempt before the effective amended due date to the first eligible slot on the authored payment cadence. Skipped slots do not consume attempts; actual failed attempts remain bounded. Voluntary early repayment is unchanged and old provider configurations retain their exact scheduling. Slot state is part of scheduler activation payloads and checked against the original cadence and current effective due date. Extensions still require actual bilateral consent; no autonomous negotiation or inferred future payments. An extension may therefore delay automatic repayment beyond its exact due tick by less than one retry interval; providers model scheduled encounters rather than an unconditional right to pay remotely.

The optional temporal reference mode enables extensions, due-aware payments and a combined known recurring/trade-credit reserve for ordinary procurement and checkout. Existing reference modes and their checkpoints remain compatible; referenceSummary retains the legacy conservative recurring-only diagnostics for comparisons. The new mode is an authored policy, not an optimized liquidity strategy. No calibrated rates, automatic renegotiation or full working-capital competition yet. Five native Node focused projection/timing tests passed using an isolated module and mock ledger. The actual-ledger reference/checkpoint integration test is added but not yet executed: native repository checkout was unavailable in the session. No remote CI. Run node --test historical-simulator/temporal-liquidity.test.mjs historical-simulator/temporal-reference.test.mjs and the existing financial/credit/settlement regressions locally before promotion. Next: validate integrated outcomes, then add independent competing expenditure and repayment decisions with bounded expectations about future income and negotiated extensions.


### H6I-C8c5f — Competing capital uses (candidate)

capital-allocation.mjs ranks up to 64 explicitly offered present uses of one actor's cash against a single opening position, one generic motivation model and a bounded instrumental graph. Each root must bind one distinct offered choice and exactly match its nonnegative cash expenditure; all forecasts share the same opening balance. Future receipts are conditional hypothetical steps, not money, and only the selected present request is dispatched. A partial search fails the entire decision closed. No eligible improvement means retaining the existing cash, without an invented saving transaction. The scheduler validates actor, cadence and revision and requires trusted domain preview/execute adapters; actual bilateral assent, settlement, ownership and feasibility remain the domain's responsibility. No fallback if execution fails, no cross-provider global optimization, no automatic negotiated extension or hidden monetary creation.

The opt-in allocation reference mode replaces ordinary wholesale procurement with one daily retailer decision boundary comparing finite cash procurement, up to eight known outstanding claims due within one day, and retaining cash. The retailer uses its own balance, local stock, quoted price and known claims; the hypothesized sale at a configured 75% success probability is not a read of the customer's balance. Existing recurring and trade-credit repayment and credit-issue providers still operate separately, so this is not full arbitration of all financial opportunities. Rates, horizon, priority and motivations are synthetic. The duplicate referenceCreditAssessment declaration inherited from C8c5d was removed; the retained function is the second declaration. Added focused projection/dispatch tests and integrated four-week conservation and checkpoint tests. The five focused tests passed in an adapted V8 execution of the actual module and project dependencies (not native Node). No remote CI. Integrated tests remain pending native checkout and execution. Next: validate integrated outcomes and introduce explicitly offered bilateral term-extension roots and broader co-temporal arbitration.


### H6I-C8c5g — Negotiated extensions as competing opportunities (candidate)

The deferred ledger exposes a read-only, consent-free preview of exact extension terms with the same original date, amendment count, principal, eligibility, co-location and revision checks as the actual amendment. The historical evidence format is unchanged. extension-opportunities.mjs binds an offered extension to a known near-term liability, evaluates an independently supplied creditor preference with the generic motivation/instrumental model, and offers a zero-cash root only if the creditor prefers the proposed terms. The root moves principal from the due bucket to the deferred bucket; it does not reduce principal, mint cash or release credit capacity. Actual execution requires separately supplied explicit assent from both parties, fresh revision and unchanged terms; refusal or stale terms produce no amendment. The creditor measurement adapter is given terms, not the debtor's position. A trusted adapter may still access information through its own closure; this is not a security sandbox.

Opt-in negotiation mode extends the existing synthetic capital-allocation reference: proposals are bounded to the existing eight candidate claims, require near-term shortfall, use the existing three-day original-date cap and two-amendment cap, and offer a date one day beyond the forecast horizon. The synthetic creditor compares 25% versus 75% anticipated collection with a waiting penalty that depends on its own liquidity. The debtor separately compares due pressure, deferred exposure, inventory and cash. These are authored assumptions, not learned probabilities, a bargaining protocol or an optimized real-world policy. Existing automatic credit and payment providers remain separate. Focused adapted V8 tests passed for extension choices and existing capital ranking (nine tests); native Node and integrated economy tests remain pending. No remote CI. Next: verify end-to-end results and unify co-temporal financial providers, then model explicit renegotiation encounters with experience-based expectations.


### H6I-C8c5h — Unified retailer financial opportunities (candidate)

credit-opportunities.mjs previews exact finite stock and credit terms without assent or issuing an obligation, using the authoritative ledger feasibility calculation. A creditor-only preference gates the zero-cash stock-plus-liability root. The new principal enters the appropriate due/deferred bucket and actual issuance requires fresh unchanged terms and explicit bilateral assent. No forecast creates cash or releases credit capacity. Recurring recognition-only configuration allows externally arbitrated debt settlement without suppressing contractual accrual or creating automatic payment activations; existing agreements retain legacy behavior.

Opt-in unified reference mode uses a single capital allocator at each of three authored daily retailer encounters (ticks 17, 18, 19). Each encounter recomputes the common opening position and ranks cash procurement, inventory credit, due repayments and extensions, or retains cash; no standalone retailer procurement, credit issue or repayment provider runs in this mode. Existing creditor recognition still occurs, and household and employment decisions remain independent. Actual repayments consider only liabilities whose effective due date has arrived; future known claims affect forecast pressure. This is a detailed retailer-only consolidation, not a statewide arbitrator or cross-actor matching algorithm. Three daily encounters are a synthetic throughput assumption; forecasts remain authored, no general market negotiation or learned expectations. Five new focused tests plus nine existing capital/extension tests passed in an adapted V8 module runner; integrated reference tests added. No remote CI. Full native regressions remain pending. Next: measure unified outcomes and generalize shared opportunity composition across independently registered providers and actors.

Integration execution was attempted but the connector's per-script fetch limit prevented loading the complete dependency graph; the native checkout also failed because the container cannot resolve github.com. The integration test explicitly requires a feasible credit preview, all 28 retail installments recognized, and at least one actual unified financial occurrence. These are unverified assertions, not measured results.


### H6I-C8c5i — Integrated verification and marginal liability pressure correction (candidate)

Assembled the actual pinned reference economy dependency graph in an adapted JavaScript runner by batching source reads. No remote CI. Native Node checkout is still unavailable. The initial unified reference had a major recovery defect: the upper-bound debt force saturates when due principal exceeds its fixed four-unit measurement scale, so partial repayment can produce zero measured improvement and cash remains idle. Increasing the scale alone diluted marginal relief. Unified mode now fixes a common scale at the opening of each decision, at least four and at least recognized outstanding plus credit limit; both due and deferred measurements use it, and their channel weights scale proportionally to preserve the original relative marginal valuation. The change is confined to unified reference policy, not the generic force semantics. Existing non-unified modes preserve their previous scale. This is not empirical calibration.

Measured actual-module 28-day results, all seven conservation checks hold: normal corrected mode consumes 56 lots, pays 140 wage units, and ends with zero liabilities and original balances. Three-day disruption before correction: consumes 20 lots, pays 65 wages, 102 liabilities. After correction: consumes 50 lots, pays 125 wages, 6 liabilities (2 household expense and 4 retailer expense arrears). Weekly cumulative consumption before 14/19/19/20, after 14/22/36/50. Both produce 50 lots, issue no trade credit, and conserve 11 currency units. Recovery comes from circulating existing cash, not scripted aid, new money or forgiveness. The corrected unified integration tests (3), temporal reference (1), capital reference (2), and negotiation reference (2) pass in the adapted runner, including checkpoint equality. The exact measured recovery is added as a native regression assertion. Full native Node suite (including settlement and broader simulator tests) remains unverified. Next: independently registered opportunity composition and further test coverage before scaling populations.


### H6I-C8c5j — Registered opportunity composition

Added registered-opportunities.mjs: bounded, deterministic independent providers (32 providers, 64 present choices, 128 actions). One actor-owned opening quantity vector and metric binding is cloned for every discover callback. The world is revision/time guarded, not sandboxed. Provider IDs determine discovery order; globally unique action and choice IDs retain existing deterministic ranking tie-breaks. A present root must be owned by its provider and have no prerequisites. Follow-ups may explicitly depend on actions from other providers but must ultimately depend on exactly one present root. Detached forecasts, ambiguous roots, duplicates, cycles and stale dispatch are rejected. The registry seals registrations on first composition. Dispatch uses an encounter-local, single-use closure with the original captured choice; only the selected eligible present root is sent to its owning provider. The registry does not infer assent, execute projected follow-ups, or manufacture historical occurrences. Executable callbacks are trusted and rebound when constructing a simulator, not serialized. The reference's static registry composition preserves existing checkpoint behavior.

Reference capital allocation now registers repayment, extension, cash procurement and credit procurement independently, removing its former kind switch. All allocation modes use this composition while the original explicit callback API remains compatible. General composition is domain-neutral; the current scheduler/ranker still enforces capital-specific cash constraints. No household/employment/social migration or statewide activation changes in this pass. Future work should extract a domain-neutral ranking/activation boundary and support independently discovered compatible resource/time constraints without losing individual authority or bounded evaluation.

Verification: 33 tests passed in the adapted actual-module JavaScript harness (5 registry, 4 unified finance, 5 other integrated reference, 19 focused financial regressions). The recovery assertion is unchanged: 56 lots/140 wages/0 liabilities normal; 50 lots/125 wages/6 liabilities after the three-day disruption, all conservation checks and deterministic checkpoint replay pass. Full native Node suite still unavailable. No remote CI.


### H6I-C8c5k — Domain-neutral individual decision boundary

Added individual-decision.mjs with exact actor-owned opening quantity vectors and configurable constrained resource keys. Each present choice declares nonnegative costs; every constrained resource's cost must equal the negative portion of its root delta, and its minimum must cover that cost. Opening quantities must exactly match the projection graph; insufficient resources cannot be supplied by hypothetical future income. Admission adapters can exclude opportunities using current authoritative geography, commitments, physical feasibility or other domain facts. Admission is read-only by contract and guarded by world revision/time checks; adapters are trusted, not sandboxed. Excluded alternatives retain their roots in the graph, so they cannot be borrowed as future actions. Ranking and dispatch are generic and execute only the selected present choice through its original provider, with no automatic resource reservation or future action execution. Domain providers still own actual resource accounting, location, commitment acquisition and assent.

Extracted the common scheduled decision boundary; capital-allocation.mjs is now a compatibility adapter that preserves its stricter cash semantics, result format, scheduler rule IDs and task payloads. Existing reference finance runs through the common boundary with unchanged behavior. Generic admission tests use actual ActivityCommitments for protected time and geography supplied by the actor's current location. No migration of employment, household, social or institutional providers to this boundary yet; their authoritative execution and current separate schedules remain intact. Generic constraints are a caller-configured projection contract, not a new universal resource ledger. Next: integrate one actual household/employment cross-domain encounter and test selection/dispatch, commitment lifecycle and checkpoint equivalence, then expand bounded activation across actors.

Verification: 39 tests passed in the adapted actual-module JavaScript harness (6 individual decision, 5 registry, 5 capital, 4 unified, 5 other integrated reference, 5 credit, 4 extension, 5 temporal liquidity). The normal 56 lots/140 wages/0 liabilities and disrupted 50 lots/125 wages/6 liabilities regressions pass; all conservation checks and checkpoint restoration pass. Full native Node suite remains unverified, no remote CI.


### H6I-C8c5l — Actual cross-domain individual activity arbitration

Opt-in competitive:"individual" reference mode routes the existing employment and household-provisioning departure providers through rankIndividualChoices via ActivityCompetition. Providers continue to own actual route, commitment, work, service accrual, payment, acquisition and delivery semantics. Shared cash and time constraints are evaluated against one opening vector; each departure root consumes its complete offered commitment duration, and all forecast actions consume projected time. The existing experience-based plan supplies bounded one-cycle forecasts, not remote omniscience or invented occurrences. Admission still uses actual co-location/route checks and ActivityCommitments. This is a ranker integration through existing scheduler-owned registered departure sources, not yet a merger of the generic registry and the activity-source scheduling API. Legacy allocation and exploration modes retain their behavior; the new mode requires unit source weights and no legacy exploration weighting. A complete/selected decision is cached for the exact actor/tick and checkpointed with its resource binding; no second departure is allowed. The 48-hour projected budget is a synthetic horizon, not an actual 48-hour free schedule; protected commitments are checked at departure, and later actions require their own admission. Cash-only nonfinancial fixture; combined financial/individual mode remains future integration.

Verified via adapted actual-module JS runner: 4 new integration tests plus all 39 prior selected tests pass. Actual simultaneous departure, route closure, active commitment checkpoint/restore, bounded continuation, and complete 28-day normal run verified. Measured 48 lots produced, 48 wage units paid, 50 lots consumed including opening stock; all 5 conservation checks pass. Unified financial normal/disruption regression unchanged (56/50 consumed, 140/125 wages, 0/6 liabilities, seven checks). Native Node full suite remains unverified; no remote CI.

### H6I convergence plan (2026-12-03)

H1–H5 reference foundations accepted as documented above; H6 is the active milestone. H6A–G inspector/daily-life pilots and H6H governance foundations are implemented; H6I A/B/C foundations and substantial D/E components are present. H6I acceptance now prioritizes convergence rather than unbounded additional financial features: (1) combine real household/work/financial activity decisions with compatible constraints and authoritative execution, preserving calibrated source provenance and experience; (2) bounded multi-actor heterogeneous town pilot, with deterministic zoom-in and causal household/individual histories; (3) integrate selected provider policies with the geographic/inspector workflow, run ordinary and disruption branches and measure sparse activation, resource/identity conservation, checkpoint equality, and historical trace coverage; (4) local full native regression and scale acceptance, then handoff to H7 archive durability/compaction and H8 production live scheduling. H9/H10 host integration remains separate, after interface review. This is a proposed near-term delivery sequence, not a claim that H6 is complete or a calendar estimate. Remaining geographic refinement, broader empirical calibration and host work are not prerequisites for inventing new closed-economy features. Preserve the macro-first independent HE and avoid CI dependence.


### H6I-C8c5m — Combined individual activity and financial world

The existing opt-in competitive:"individual" mode can now coexist with financial/recovery/adaptive/temporal/allocation/negotiation/unified reference modes. Its financial activity projection uses the worker's actual own cash, delivered stock and in-transit purchased cargo, public quoted price, offered contract wage, known household liability reserve, and observed availability expectation. No remote merchant stock or employer cash is consulted. The reserve influences the income target rather than creating a second account or a hard escrow. The 48-hour horizon, two-lot target and 80% conditional wage-settlement probability are authored fixture assumptions, not calibrated behavior. Actual checkout and payment still use authoritative domain checks; no predicted sale or wage is committed by the ranker. Household installment payment and employer wage settlement are still independent due/encounter providers; retailer capital allocation and work/provisioning arbitration are different actor-specific decision boundaries, not yet a universal simultaneous market allocator.

Introduced optional bounded periodic departureOffsets (at most 32 sorted slots beginning at zero, separated by stepTicks including wraparound) alongside departureEvery in household-journeys.mjs. Only one journey task is pending; missed slots do not accumulate and active trips retain their authoritative step cadence. The next opportunity is strictly later than the current tick, or the initial firstAt if before it. Existing fixed cadence and idle delay configurations remain compatible. The combined fixture uses daily ticks 1, 11, 17 as authored reconsideration windows, not forced shopping or a real population schedule. This resolves the observed late-checkout liquidity bottleneck: before calendar adjustment, disrupted run consumed 27 lots, paid 80 wages, ended with 71 outstanding liabilities. Corrected 28-day normal run: 56 lots produced/consumed, 140 wage units paid, zero outstanding; disruption: 50 produced/consumed, 125 wage units paid, six outstanding. Weekly disrupted cumulative consumption 14/22/36/50; no trade credit issued in either corrected run; all seven conservation checks hold; 11 opening currency units conserved. 17 actual-module integration tests passed in adapted JS (4 combined, 4 individual activity, 4 unified finance, 1 temporal, 2 capital reference, 2 negotiation reference), including exact measured outcomes and bounded checkpoint restoration. Native Node full suite remains unverified; no remote CI.

H6I convergence: first combined reference delivery completed at this bounded four-person scale. Next build a configurable heterogeneous town pilot with multiple persistent households, counterparties, varied wages/quotes/opening assets and encounter calendars. Preserve canonical identities, physical goods and title, sparse state, provenance, causality and deterministic detail. Avoid adding isolated financial mechanics before observing the multi-actor workload. Do not claim calibrated town or statewide behavior from the four-person reference.


### H6I-D1 — Bounded heterogeneous shared-town pilot

Added heterogeneous-town.mjs and four integration tests. One MacroWorld, one EconomicLedger, one ActivationScheduler, exact persistent adult/minor household membership, two producers/employers, two merchants, one shared local market and distinct homes. Layout controls allow 2–128 households and 4–28 days; measured up to 32 households for seven days. Each household has one working adult and optionally a minor; five opening cash levels, staggered opportunity slots and three explicitly authored standing employment access patterns (grower only, packer only, or both). Opening bilateral service contracts are authored encounters, not emergent labor matching. Both merchants buy from both finite producer stocks, compete for actual buyers, share final household delivery stores without duplicating purchased stock, and use the existing competing procurement provider. Existing generic individual ranker evaluates available work and shopping opportunities using own cash, household food, own purchased cargo, time, offered wages, public quotes and local shelf experience; forecast payment probability 80% and other parameters are synthetic. No read of employer cash or remote shelf in buyer forecasts. Actual work, payment, procurement, checkout, delivery and consumption remain authoritative. Opening currency is balanced; no subsequent creation, and partial wage repayment uses actual available employer cash. Six summary conservation checks: cash, goods, production, wages, population, household membership. Checkpoint includes layout controls and actual contract IDs; deterministic bounded continuation across an active commitment passed.

Adapted actual-module runner: four tests passed. Initial all-contract-access fixture sent all workers to higher wage packer and closing unused grower changed nothing. Revised authored contract access patterns produced actual work at both producers and sales at both merchants. Seven-day results: 8 households/15 citizens, 518 events, 64 produced/64 consumed, 119 wages paid; 16/26, 1007 events, 130/138, 242 wages; 32/47, 1923 events, 262/282, 488 wages. All six checks pass and no outstanding wages at these settled endpoints. Single adapted-run durations ~0.48/1.11/2.79 seconds including daily summary; not native Node or statewide performance measurements. Closing grower days 2–3 in 8-household branch: 489 events, 56 produced/65 consumed, 105 wages paid, no outstanding wages, all six checks. Household consumption normal [11,6,7,10,7,6,10,7], disrupted [8,6,7,10,7,6,14,7]; stock and cash redistribution need not produce a predetermined aggregate consumption loss. No remote CI; full native suite not run. Synthetic layout is not census calibrated, and business operators do not yet have household consumption or recurring operating liabilities. Detailed scheduling and per-buyer collection bindings are bounded and not intended as statewide allocations. Next: extend the pilot to multiple connected market areas and full households for business operators, add bounded recurring expenses/credit and generic capital choices, record individual history projections, then measure sparse activation and connect to geographic inspector. Avoid tuning to arbitrary desired disruption outcomes.


### H6I-D2 — Connected market areas and operator households

Opt-in controls.connected:true extends the same heterogeneous-town pilot to two market leaves, a crossing leaf and authored local/cross-area routes. Same exact citizens and personally titled accounts as D1; four existing producer/merchant operators now also have separate persistent single-adult households, pantry stocks and actual consumption. Each market contains its own producer and merchant; wholesale stays co-located and finite. Workers can commute and shop across the crossing, with explicit edge conditions and actual per-buyer carried stock, and operator households can acquire food from the opposite market without self-trading. Operator presence affects actual counterpart availability, not a fabricated always-open business. Separate authored operator departure windows (west tick 11, east tick 16) follow replenishment and avoid simultaneous absence of both shop owners; no guarantee of purchase, consumption, or unlimited food. The operator household uses the same personal cash account as its business role, counted only once for conservation. Operator residence at workplace region, opposite-market-only shopping, synthetic wage/price/contract access and calendar assumptions are fixture constraints, not empirical settlement patterns. Cross-area wholesale freight and local operator shopping within a single market leaf are not implemented. No separate business title/account, recurring operating claims or credit/capital choice migration in this increment.

Verified in adapted actual-module JS: all five connected-town tests plus four original heterogeneous-town tests passed. Actual cargo movements cross the corridor; no transfer into/out of crossing during tested closure; crossings resume after reopening. Active commitment checkpoint and bounded continuation are exact. Seven-day 8-worker-household/4-operator-household/15-citizen normal: 873 events, 72 produced, 82 consumed, 133 wages paid, zero outstanding wages. Corridor closure days 2–3: 794 events, 72 produced, 78 consumed, 134 wages paid, zero outstanding wages. Operator consumption in layout order grower/packer/grocer/market-shop normal 7/2/7/1 and blocked 5/3/5/1; inadequate access despite wealth is an actual observed shortfall, not adequate nutrition. 32 worker households plus four operator households/47 citizens, normal seven days: 2825 events, 282 produced/consumed, 526 wages paid, zero outstanding. All six conservation checks hold. No native Node suite or remote CI used. Next H6I-D3: explicit cross-area replenishment/transport and business financial commitments, then citizen history projection and sparse activation measurement/inspector integration. Preserve independent authority and physical cargo; do not teleport wholesale stock or invent transactions to satisfy demand.


### H6I-D3a — Owner-carried cross-area wholesale freight

Added supplier-freight.mjs: a bounded opt-in transport provider uses an exact eligible supplier identity, existing ActivityCommitments, finite source/reserved/transit/destination stock and explicit route edge conditions. Both endpoint stock titles must match the carrier's individual supplier bindings in the existing procurement profile; destination buyer must match the merchant owner. Dedicated initially empty transit/destination stocks cannot overlap shelf/household delivery stock. No separate money or stock ledger is introduced. Dispatch callback selects a bounded quantity from the supplier's own available stock above a reserve; the fixture uses all available surplus up to capacity and no remote balance/shelf observation at dispatch. Actual cargo and the carrier move together via MacroWorld.transferRanges; movement evidence identifies route, quantity, carrier, procurement binding and checked conditions, with resource and condition causality. Destination sale requires co-located eligible parties and current quote, stock, cash, conditions and assent through existing ledger.procure. Unsold cargo returns with its owner; corridor closure pauses travel without teleporting or liquidating the shipment. Recurrence is bounded, one pending activation per route, no catch-up bursts, checkpoint continuation restores active commitment and phase. External removal/incapacity of carrier leaves stranded inventory in place; no rescue or title reassignment implemented. Route ownership checks are trusted provider configuration; MacroWorld replays physical stock transfers, not a separate freight-specific title-validation replay engine.

Optional controls.freight:true requires connected:true. Pilot adds one west packer to east grocer route with a dedicated crossing stock and supplier-owned destination stock, quoted surplus price 1 currency unit/lot, one-hour edge steps and household-count capacity. Local procurement remains unchanged; packer shopping window moves from tick 11 to 19 to leave time for freight. This schedule change confounds a pure comparison against the earlier connected-only fixture. No transport fuel/vehicle costs, wage for freight labor, negotiated dispatch, business accounting separation or operating liabilities yet. Controlled tests disable local packer wholesale to generate surplus; first actual dispatch occurs at tick 35, not day one. Mid-transit closure and checkpoint restoration preserve unsold cargo and zero sale until reopening; unavailable destination sale returns exact stock and does not change carrier balance. All 4 freight tests and 9 previous town tests passed in adapted actual-module JS, no native Node suite or remote CI. Seven-day 32-worker-household/4-operator-household/47-citizen normal run: 2814 events, 282 produced, 292 consumed, 526 wages paid, 8 freight moves, 21 freight lots sold, zero outstanding wages/cargo. Corridor closure days 2–3: 2604 events, 266 produced, 277 consumed, 492 wages paid, 8 freight moves, 18 freight lots sold, zero outstanding wages/cargo. 8-worker-household normal: 868 events, 72 produced, 82 consumed, 133 wages paid, no freight (no surplus); disrupted: 799 events, 72 produced, 79 consumed, 134 wages paid, four moves and one lot sold. All six conservation checks passed. Packer operator food access remains poor, including zero consumption in the small normal run; this is a model limitation, not acceptable nutritional behavior. Next D3b: connect recurring business/household financial commitments and capital choices using existing providers, preserving household access and physical freight; then progress to citizen-level historical projection and inspector/scale acceptance.


### H6I-D3b — Recurring claims and merchant capital in the connected town

Opt-in controls.financial:true requires connected:true and is compatible with freight. Authored bilateral recurring contracts bind each worker household to its first standing employer as creditor (one unit/day), each merchant to the local producer (two units/day), and each producer to its local merchant (one unit/day). These are synthetic fixed claims, not claims that a real utility, rent or service was delivered. Opening people, goods and cash remain unchanged. Recognition and settlement are separate; actual co-location, acceptance and available tender are checked by EconomicLedger. Unpaid liabilities persist. Producer payments retain recurring attempts. Household due claims are recognized at tick 1 and one oldest due claim can be paid at the actual matching workplace/payroll encounter, while the actor holds the employment commitment and both parties are co-located. The authored buffer is the remaining household food target times the cheapest public quote; this is not a guarantee of access or an optimized household repayment policy. Household decision forecasts include near-term claim reserve. A creditor who is no longer visited may remain unpaid; no invented collection encounter or forgiveness. Merchant recurring claims are recognition-only; independently registered replenishment and repayment providers use the existing generic capital ranker at ticks 10, 15 and 18, with bounded candidate quantities, exact local stock/tender/party feasibility and conditional sale/repayment forecasts. At freight arrival the merchant compares the offered shipment with due claims using the same ranker; only a selected shipment offer is returned to the freight provider, and an alternate selected action is not executed inside that callback. Future projections never settle transactions. Old town modes remain available. Town summaries distinguish wage and recurring-claim payments and enforce a seventh conservation check for obligations. No new credit/extension mechanisms, separate corporate title, calibrated real-world expense rates or universal decision scheduler in this increment.

Verification: 5 new financial-town tests and all 13 previous town/freight tests passed using the adapted actual-module JavaScript runner. Native Node suite remains unverified; no remote CI. For 32 worker households + four operator households (47 citizens), seven-day normal financial/freight run: 3151 events, 306 produced, 276 consumed, 539 wages paid, zero wage arrears, 20 freight lots sold, 266 recurring units recognized, 147 paid, 119 unpaid (all household). Corridor closure days 2–3: 2939 events, 294 produced, 270 consumed, 519 wages paid, zero wage arrears, 27 freight lots sold, 266 recurring recognized, 142 paid, 124 unpaid (all household). Seven checks hold in both. Earlier fixed-calendar version left 184 household units unpaid in the normal branch and consumed 284 lots; the revised due timing and actual workplace encounter policy reduces arrears but competes with consumption. Results are not calibrated, and food shortfalls remain. Do not tune outcomes merely to force universal solvency. Next D4: bounded deterministic citizen-level historical reconstruction from actual events, exact actor identities and causality, with contextual elaboration clearly distinguished from evidence. Then H6I-E inspector/scale acceptance rather than additional isolated finance mechanisms.


### H6I-D4a — Evidence-grounded citizen reconstruction

Added citizen-history.mjs and exposed CitizenHistory as citizenHistory in createTown. Read-only bounded pages select an exact citizen from committed occurrence roles and narrowly typed relevant evidence, preserving stable event IDs, exact role ranges, assessment flags and explicit causes. Remote debt recognition, automatic service accrual and individual household allocation rows are relevant without asserting physical participation. Automatic accrual is verified against the ledger and original contract/work event; only immutable issuance fields are projected, not future outstanding state. Household allocation appears once per actual committed plan, with absent members unmeasured rather than assigned imaginary consumption. Personally titled account postings, service/recurring agreements, issue/payment/amendment records, trades, movement/state/membership effects and explicit counterparties are projected. No division of cohort resource totals, inferred friendship, kinship, unrecorded activity or fictitious transactions. Current profile has a separate explicit time/event boundary with current identity, baseline membership context, current household and personally titled accounts. Unresolved biographical fields remain explicit. summarizeCitizen derives exact account flows, outstanding claim balances, work/movement, individual resource requirement/shortfall and counterpart relations from contiguous pinned pages; partial pages expose the unscanned frontier. The page cursor advances by inspected event ID, supports bounded 1–10000-event scans and 1–1000 rows per page, and pins a historical event-count cutoff across append and checkpoint restore. This is currently a bounded linear scan, not yet an interval-indexed statewide citizen search or a durable materialized biography. Explicit personal accounts only; general pooled-account projections and all deferred tender types are not yet covered. Current profile is not a historical as-of snapshot. Claims and relationship coverage are limited to the typed facts above; no claim of complete personal history beyond available evidence. The town's synthetic branch label is used by default; independent counterfactual instances should be assigned distinct branch identifiers at the query boundary in later integration.

Verification: six citizen reconstruction tests plus all eighteen previous financial/freight/town tests passed in adapted actual-module JS. Full 15-person fixture reconciles each personal balance with the ledger, each issued/paid/outstanding claim with its opposite party and the authoritative obligation, total individual allocations with actual consumption, and work participation with production. Query does not mutate checkpoint; different scan/page sizes match; pinned histories remain identical after append and restoration. Example eight-worker-household plus four-operator-household seven-day financial/freight run has 1034 committed occurrences; citizen 0 has 95 relevant occurrences (88 direct role records), four recorded work shifts, 48 recorded movements including authored initial encounters, cash 3 opening + 12 inflow - 13 outflow = 2 closing, 7 recurring units recognized/3 paid/4 outstanding, 12 earned/paid wages and no wage receivable, three modeled food units allocated of seven required, four shortfall. Shares household with minor citizen 1, no invented family relationship. Native Node suite unverified; no remote CI. Next D4b: sparse range-aware participant and typed relevance indexing with branch-safe cursors, bounded deterministic contextual elaboration constrained by household/contract/occurrence evidence, and query metrics at scale; then H6I-E inspector integration and consolidated acceptance. Preserve macro-first identities, keep elaboration distinct from committed history and do not introduce synthetic narrative events to fill gaps.


### H6I-D4b — Sparse citizen occurrence index and deterministic contextual identity

Added citizen-index.mjs, citizen-context.mjs, and optional indexedPage/context APIs on CitizenHistory. The append-only derived index represents committed role ranges with aligned dyadic blocks (no ordinal enumeration), plus typed exact relevance for recognized claims, contract counterparties, automatic service accrual references, personally owned account postings, trades and committed household allocation rows. Point lookup merges sorted event-ID postings from the relevant ancestor blocks, deduplicates overlaps, and uses the existing exact projection as the final filter. Index construction and candidate examination have independent bounded per-call budgets; the inspected logical frontier may advance over irrelevant events without projecting them, and a cold rebuild behind a continuation may report index progress without cursor advance. Continuations pin world, explicitly supplied branch, actor and event-count cutoff; distinct branches must have distinct supplied labels (not a cryptographic history fingerprint). Index is a rebuildable in-memory derived structure, not a durable archive. Account ownership lookup is now keyed by actor. Original linear page API remains available as a parity oracle. The index covers the current typed reconstruction contract, not arbitrary future evidence schemas; new projection kinds must update relevance indexing and parity tests together.

Optional versioned contextual policy uses deterministic field-specific identity keys independent of query order, time, branch and checkpoint to choose illustrative given/family names and birth date constrained by baseline adult/minor classification at the declared reference date. Stable baseline household context keys agree for co-members; surnames do not establish kinship. Generated fields are explicitly contextual, not committed identity, and unknown age classification remains unresolved. Context policy and seed must remain stable for stable output; a policy change is a deliberate regeneration/version change. The town example has a small authored illustrative name pool and age bands 18–85/0–17, not empirical demographic calibration or employment-age modeling; exact names/ages from authoritative sources must supersede such elaboration in eventual integration. No generated biography events, addresses, relationships, private beliefs or unrecorded activity. The context API does not change world state or authoritative identity.

Verification: all seven new index/context tests plus six citizen history and eighteen town/financial/freight regressions passed (31 total) in adapted actual-module JS. Range of 2^40 identities represented in one posting; arbitrary small intervals tested for exact non-overlapping coverage. Pinned continuation survives append/restore, cold index catch-up and rejects explicitly different branch or actor. Context age tested across leap days, narrow bands and old calendar years. All-citizen parity measured in 15-person/1034-event and 47-person/3151-event seven-day financial/freight fixtures: 1344 vs 15510 and 4262 vs 148097 candidate/linear inspections, respectively; identical rows for every citizen. Pre-final account-lookup optimization single adapted-run measurements: 15-person index build+first query 80 ms, warm all-citizen query 104 ms vs linear 1013 ms; 47-person 220 ms, 357 ms vs 10016 ms. Timings are illustrative, not native Node or statewide benchmark; exact event/candidate counts are the meaningful result. Native Node suite remains unverified; no remote CI. Next H6I-E: integrate indexed citizen profile/context/history and causal source navigation into inspector, add a bounded geographic/sparse workload and explicit branch provenance, consolidate acceptance. H7 remains durable archival indexing/compaction, H8 production live scheduling. Do not add arbitrary biography filler in lieu of modeled evidence or treat synthetic contextual pools as census-calibrated demographics.


### H6I-E1 — Indexed citizen investigation in the geographic inspector

Added citizen-inspection.mjs as a transport-neutral, read-only bounded query adapter. GET /api/citizen-history is wired through SimulatorInspector.citizenHistory to per-world cached CitizenHistory instances, using the existing settled boundary, optional economic ledger, authoritative HouseholdIndex and branch. Continuation tokens contain exact ordinal strings, world, branch, inspector generation, pinned event-count cutoff and inspected cursor; malformed, wrong-actor, cross-branch, cutoff-mismatched and stale-generation continuations are rejected. Existing revision pins apply to the current observation; a caller may intentionally continue a pinned historical cutoff on a later settled snapshot of the same generation, and the current profile retains its separate explicit time/event boundary. Index building and projection budgets are bounded separately. Only a complete first page supplies a full derived summary, not partial-page totals misrepresented as complete. Constructor contextPolicy is optional, normalized, and included in checkpoint profile matching when enabled. No synthetic name/age distribution is silently applied to geographic datasets. Default legacy checkpoints remain compatible. Existing participant history and HE realization interface remain intact.

Browser citizen view now includes independently paged Indexed citizen history, optional labeled contextual identity, current personally titled accounts, direct participation vs recorded relevance, typed evidence, counterpart navigation, committed occurrence links and causal predecessor links. An empty bounded index step is distinguished from complete history. Existing browser acceptance and HTTP tests extended for the new panel/endpoint. UI JavaScript syntax verified with adapted async-module parse. Native HTTP server and Playwright execution are not available in this session; authored HTTP/browser checks are not claimed as passed.

Verification: 3 new transport-neutral adapter tests against actual financial/freight town; 2 geographic inspector tests against actual SimulatorInspector and synthetic ring; all 31 previous index/history/town/finance/freight selected regressions passed in adapted actual-module JS (36 total). 4,000-person ring ordinary/Knox indexed event IDs match legacy history, each source occurrence is navigable, and reads preserve checkpoints. 4,000,000-person ring (four districts, six ticks) conserves population, produces 78 occurrences, 637 interval blocks, 1169 postings across 20 levels; actor 0 query examines one candidate, returns one row and completes. Rebuilt index after inspector restore reproduces rows; stale continuation rejected. This is a compressed macro geographic workload, not a detailed four-million-person financial simulation. No remote CI. No native Node full suite or browser run performed. The connected financial town is exercised through the same query adapter in tests, but is not yet a selectable browser inspector scenario; geographic simulation and town economy are still distinct fixtures. Legacy participant view remains a linear scan, and index remains derived in-memory. Next H6I-E2: expose the connected town through a bounded inspector scenario/adapter (including aggregate financial/food/freight metrics and household drill-down), then consolidated native local acceptance and handoff to H7. Do not claim statewide economic calibration or H6 complete before the remaining acceptance checks.


### H6I-E2 — Connected town laboratory (implementation candidate)

The local inspector now links to /town, a separate synthetic connected financial/freight town scenario; no invented map coordinates or claim of geographic integration. TownInspector owns one bounded run (2–128 worker households, 4–28 days, hour-like fixture ticks), lazily created per local server instance. Absolute target and bounded work budgets allow continuation; unsettled reads and interventions are rejected. Explicit corridor closure/reopening changes the existing authoritative condition, not a second route or economy. Reset increments generation. Settled status caches the derived town summary by world revision; household detail resolves authoritative membership, recorded economics and food evidence. Food totals count only sequence-zero committed consumption/shortfall plans, including shortfall-only plans, and do not infer requirements of absent members or unrecorded plans. Indexed citizen history uses the same existing pinned continuation adapter, with direct occurrence and causal predecessor navigation. HTTP commands retain the existing local session token and origin checks. The geographic laboratory remains intact; both use separate worlds. The town UI does not yet support checkpoint import/export, counterfactual side-by-side comparisons or map geometry.

Run locally:
```sh
node historical-simulator/inspector-server.mjs
# Open http://127.0.0.1:8787/town or use the geographic inspector link.
node --test historical-simulator/town-inspector.test.mjs historical-simulator/town-inspector-http.test.mjs
```

Verification in this session: adapted JS syntax checks for the new adapter, tests, server and browser script passed. Fourteen adapter-control assertions passed using the actual pre-food-extension adapter source with stubbed dependencies, not the underlying town model. New native tests cover direct-vs-bounded town parity, food evidence reconciliation, membership, history/occurrence links, stale generation/revision, actual corridor changes, conservation, HTTP session protection and endpoint wiring. These integration tests are authored but not executed: local Node 22 is available, but the checkout cannot be retrieved from the container (DNS/network), and connector dependency retrieval exceeded the per-call tool limit. No remote CI used. Do not claim H6 acceptance, browser verification or native integration success. Next: run these two suites and existing native local regression/benchmark gate, exercise the browser, fix any issues, evaluate inspector query cost at the bounded maximum, then consolidate H6 acceptance and begin the module/model execution audit per the new architectural direction. Do not add more isolated economic features. The new direction is recorded near the top of this README.



### H6I-E2 verification continuation — selected integration gate

Staged retrieval of exact source at 00b4794cbc9ec90e08830d4b5ae3ec054dfc6066 through the GitHub connector recovered the entire 63-module town-test dependency graph. To stay within per-call limits, source bundles were stored as detached Git blobs (not files on the branch). Adapted actual-module V8 execution used ESM import/export adaptation and synchronous test/assert/structuredClone equivalents, not mocked domain modules. All 37 selected test bodies passed: town-inspector 3, heterogeneous-town 4, connected-town 5, supplier-freight 4, financial-town 5, citizen-history 6, citizen-index 7, citizen-inspection 3. This supersedes the prior stub-only adapter verification but is not a native Node or browser test result.

Bounded inspector measurements from a single adapted execution; times are illustrative, not native Node or statewide throughput:

| Worker households | Days | Citizens | Occurrences | Advance + summary ms | 25 cached status ms | 25 household reads ms | Cold citizen page ms |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 8 | 7 | 15 | 1034 | 768 | 3 | 5 | 76 |
| 32 | 7 | 47 | 3151 | 3509 | 9 | 8 | 221 |
| 128 | 4 | 175 | 6569 | 16562 | 29 | 27 | 396 |

All seven conservation checks hold in all three cases; cold query examines 30 candidates and indexes the complete 1034/3151/6569-event stream within the explicit 10000 budget. Cached reads are cheap in these fixtures; execution and cold index construction dominate the measured costs. The 128-household maximum was exercised for four days, not the 28-day maximum duration. Do not extrapolate timings to a statewide detailed simulation.

Added native local benchmark and standalone town browser acceptance (syntax checked only). Browser checks include advancing, corridor closure/reopening, food metrics, household membership, indexed citizen drill-down, pinned actor paging, occurrence links and reset. Local commands, no remote CI:
```sh
node --test historical-simulator/town-inspector.test.mjs historical-simulator/town-inspector-http.test.mjs
node --test historical-simulator/*.test.mjs
node historical-simulator/town-inspector.bench.mjs
node historical-simulator/town-inspector.bench.mjs --max
# With INSPECTOR_PLAYWRIGHT pointing to an already installed local Playwright entry:
node historical-simulator/town-inspector.browser.mjs
node historical-simulator/inspector.browser.mjs
```

Direct local git checkout still fails DNS; native HTTP/full suite/browser and 128-household 28-day benchmark are outstanding. H6 remains an implementation candidate with selected actual-module integration verified, not accepted. The preparatory [model execution audit](model-execution-audit.md) identifies concrete seams and a conservative first migration sequence; it changes no engine behavior. Next native acceptance/fixes, then a minimal versioned model contract compiled into the existing activation and force interfaces, with temporal operators and contrasting existing-provider migration. No remote CI, no expansion of isolated economics.


### Model execution v1 — compiled regional capability composition (preparatory increment)

Added `model-execution.mjs`: a data-only, versioned model profile compiles explicit typed capabilities, exact dependency versions, model ownership, physical bindings, regional scopes and declarative force-pressure predicates into one existing ActivationScheduler delta rule. It uses ForceRegistry to evaluate normalized measurements; no new clock, identity, mutable state store, ledger or separate scheduler. This is a narrow first compiler slice, not the complete planned domain modeling language.

- External capabilities reference existing boolean conditions and exact nonnegative BigInt resource quantities with declared units. Provided capabilities currently bind existing boolean conditions only, with one declared model/rule writer per physical binding. The compiler rejects duplicate bindings/writers, unknown references, incompatible versions/types/units/scopes, invalid force declarations, unbound outputs and synchronous dependency cycles. It validates physical bindings before installation. Ownership is enforced within the model profile, not against external imperative world writers; trusted callers must respect the declared boundary.
- Declarative predicates map booleans to 0/1 or exact stock to saturated millionths of a positive reference quantity, evaluated through the existing ForceRegistry. `all`/`any` tests compare pressure against explicit thresholds. This is an administrative/regional signal, not a simulated citizen's belief or decision. Unsupported expressions fail closed; no executable code in templates.
- Compile once into deterministic dependency order and regional slot indexes. Initialize once; subsequent delta planning uses MacroWorld.changesSince and revisits only affected regional slots (global changes may invalidate all regions). No per-citizen enumeration. Same-tick output changes propagate via existing condition events. Reevaluate before commit, avoid no-op effects and retain exact input causal event IDs, model versions, bindings, quantities and pressure values in evidence. Existing world admission remains authoritative. Reads/inspection do not commit events.
- Scheduler checkpoint hooks pin the canonical normalized model profile and exact effect cursor. Reordered declarations with unchanged semantics restore; changed versions or thresholds reject. No additional committed state. Current scopes are explicit/static, not automatically expanding with geography. Current execution has only same-tick dependency propagation: temporal/delayed feedback, capability-specific rather than region-wide invalidation, individual/cohort state bindings, typed specialized operator registry, broader effect types and migration of existing domain providers remain future work.

Local demonstration and tests (no remote CI):

```sh
node historical-simulator/model-execution.demo.mjs
node --test historical-simulator/model-execution.test.mjs historical-simulator/activation.test.mjs historical-simulator/forces.test.mjs
```

The example JSON profile composes a synthetic stock-shortage rule with an access-pressure rule depending on shortage and corridor closure. Actual example execution produced resource-flow #1 and route closure #2, shortage #3 caused by #1, and access-pressure #4 caused by #2 and #3. East true, west false. These are authored demonstration predicates, not a calibrated health/economic model or proof of new societal coverage.

Verification: 6/6 new actual-module integration tests plus 8 existing force registry and 16 activation tests passed in adapted V8 source execution (30 total). The first test attempt found an invalid one-child partition fixture; corrected fixture and reran all tests. Tests cover causal lineage and quantity preservation, pure inspection, boolean and saturating exact-quantity normalization, deterministic order, validation, bounded scheduling and checkpoint equality, changed-profile rejection, and sparse regional work. In the 500-region/1000-slot fixture, initial compilation/planning evaluated all 1000 slots; one subsequent regional condition change reevaluated exactly two slots and idle clock advance caused no additional regional evaluations. The example was also run against actual world/compiler modules with adapted filesystem loading. Native Node/full H6 regression, HTTP/browser acceptance and the maximum-duration benchmark remain pending; no claim of full H6 acceptance or production-scale performance. The preparatory compiler introduces no behavior changes to existing scenario providers unless explicitly installed.

Next: generalize temporal measurement operators (documented units, analytic decay/accumulation/thresholds, deterministic keyed variation and exact replay; preserve existing temporal measurements), then typed trusted operator/effect bindings and a parity migration of an existing provider. Psychological appraisal/relationship models should be a contrasting reference, not a separate simulation stack. Maintain native acceptance as an outstanding gate. See [model execution audit](model-execution-audit.md).


### Model temporal operators v1 — lazy trajectories and deadline-driven compiler predicates

Added `model-temporal.mjs`, a pure, versioned integer-quantity operator library. Quantity units and time units are declared; evaluation uses explicit BigInt anchors and elapsed ticks, never a hidden clock or PRNG. The supported operations are bounded signed linear drift, relaxation toward a baseline, bounded impulses, saturation/headroom reinforcement, absolute discrepancy, strict/inclusive threshold search, next threshold transition, and semantic-keyed bounded variation.

- Linear drift preserves the exact existing TemporalMeasurements semantics. It now shares the new linear operator; the old sparse identity ranges, feedback selection, checkpoint representation and public APIs remain unchanged. Saturation is detected before multiplying large elapsed intervals.
- Relaxation v1 is a deliberately explicit dyadic approximation: half the distance from baseline at each half-life boundary, linear interpolation between boundaries, integer distance truncated toward baseline. It is not an exact continuous exponential or a claim of psychological calibration. Evaluate from an unchanged anchor; do not re-anchor on observation or no-op impulses. A meaningful effect can establish a new anchor. Threshold deadlines use monotonic search, not tick-by-tick iteration. Signed quantities are supported.
- Variation v1 is deterministic bounded integer noise keyed by explicit seed/world/model/version/subject/channel/optional occurrence. It is not cryptographic, an empirical distribution, or automatically an input to every model. Separate identity-stable and occurrence-specific channels are available without query-order dependence.
- Extended `model-execution.mjs` with an opt-in `kind:"temporal"` predicate on a declared condition capability. Each truth state declares an initial quantity and a versioned temporal operator with compatible units/bounds and timeUnit `tick`. The actual last committed condition occurrence supplies the anchor time; an initial condition anchors at tick zero. Each source truth transition resets this particular trajectory to the configured initial value. This binding is intentionally narrower than a persistent cumulative individual psychological state.
- Mixed ordinary force and temporal predicates participate in the existing all/any rule. The compiler evaluates each monotonic predicate's next transition, batches simultaneous flips and schedules only a change in the combined predicate on the existing ActivationScheduler heap. Relevant world changes invalidate forecasts; actual condition effects retain source-event causality and temporal evaluation evidence. Checkpoints continue to pin the canonical profile and preserve pending deadlines; old non-temporal rule definitions and evidence shapes are unchanged. No second scheduler, mutable world store, or per-tick population scan.

Verification at 712f8a197cd8acb5061c195969740b58f39e6b0e: **46/46 selected test bodies passed** in adapted actual-module V8 execution (11 model-execution, 8 model-temporal, 3 focused legacy temporal-measurement, 16 activation, 8 force-registry). The 3 focused legacy tests exclude the 2 geographic integration tests requiring native geography files/inspector dependencies. Tests include 100 dense-vs-sparse identity feedback rounds, enormous elapsed intervals, 640 brute-force threshold comparisons, immutable anchors, deterministic variation, checkpoint parity, mixed force/relaxation deactivation, simultaneous crossings and cancellation. One billion idle ticks required no extra regional evaluations; a subsequent source change scheduled a deadline exactly five ticks later. The full legacy geography/inspector/native Node/browser/HTTP gate remains outstanding: direct GitHub checkout still fails DNS and no remote CI is used.

Local regression command when a native checkout is available:

```sh
node --test historical-simulator/model-temporal.test.mjs historical-simulator/model-execution.test.mjs historical-simulator/activation.test.mjs historical-simulator/forces.test.mjs historical-simulator/temporal-measurements.test.mjs
```

Next: typed trusted operator/effect bindings with explicit authority and a parity migration of existing domain behavior, then generalized persistent temporal state/individual and cohort bindings (including continuous history across meaningful effects). The condition-anchored reset contract is not that persistent state. Psychological appraisal, Five Factor/affect, dissonance, stress, directed relationships and subjective memory remain reference-domain targets, not implemented human cognition. Keep temporal models independent of COGR, with compatible concepts where useful. H6 full native acceptance remains an outstanding gate.


### Typed model bindings v1 — authoritative effect dispatch and first provider migration

Added `model-bindings.mjs`, a bounded compiled explicit-schedule layer over the existing ActivationScheduler. A host registers and seals versioned trusted bindings with an authority label, typed input schema, and (for pure operators and readers) typed output schema. Definitions contain ordered argument references, typed task parameters, optional boolean guard, exactly one effect binding, explicit first tick and either a positive recurrence interval or a one-shot deadline. Compilation validates references, exact versions, computation ordering, types, duplicate symbols/tasks, bounds and declared effect shape; no template text is evaluated as code. The internal data contract currently uses exact BigInt quantities/ticks, not direct JSON transport. Schema types: id, text, boolean, integer, quantity and tick.

- Pure operators receive typed values only. Trusted measurement readers additionally receive a pinned time/revision context; they can resolve observations through their host-bound authority. Computations are checked for changes to world revision and validate all typed outputs before effect admission. The runtime is a trusted integration contract, not a sandbox or rollback transaction; a malicious/incorrect host callback can still mutate closed-over state. Authority labels and versions are configuration provenance, not a separate authorization mechanism. Host registrations must be explicitly scoped to legitimate domain operations. Effect admission remains the responsibility of the authoritative provider; no new state store, ledger, or parallel scheduler.
- The compiled schedule pins a lossless canonical profile including signatures, authority/version, static parameters, recurrence and host-supplied provider configuration in scheduler checkpoint hooks. Each explicit activation is checked against the compiled task and schedule boundary. Runtime counters count dispatches/attempts rather than committed events. This explicit/deadline schedule path and the regional delta compiler remain complementary, not yet a single generalized manifest. No dynamic cohort discovery, chained mutable effects or generic effect transaction is introduced.
- A reference test composes an actual stock reader, a pure quantity-limiting operator and a finite resource conversion effect through MacroWorld. Five lots are converted in two committed flows, with the second flow causally linked to the first. A third scheduled encounter sees no stock and is skipped without an occurrence.
- First opt-in migration: `installHouseholdConsumption(...,{execution:"compiled"})` compiles the existing configured household period boundaries into typed tasks bound to the original HouseholdConsumption.consume authority. No new allocation, stock debit, shortfall, identity, replay or historical mechanism. `createTown({controls,consumptionExecution:"compiled"})` exercises this in the full financial/freight town. The default remains legacy; legacy checkpoint shape is unchanged. Compiled town checkpoints pin the execution mode, reject incompatible rebinds and retain exact continuation within their own mode. Old and new scheduler checkpoints are intentionally not interchangeable; authoritative world checkpoint and summary parity are the migration criterion.

Verification at ba65c0d0a2f5786bc1395af5512a889de41d3604: 45/45 selected actual-module test bodies passed in adapted V8 execution: eight new binding/migration tests and 37 existing town, financial, freight, history, indexing and inspection tests. Exact complete world checkpoints and town summaries agree between compiled and legacy modes in a four-day ordinary connected financial/freight town (eight worker households) and a four-day corridor interruption/reopening run (four worker households). All seven conservation checks pass; committed household consumption and shortfall events remain present. Compiled checkpoint restore at tick 35 followed by budget-7 continuation matches uninterrupted execution through tick 96 exactly. Tests also cover typed reader/operator/effect composition, guard rejection, invalid schemas/versions/references, invalid outputs, checkpoint profile mismatches and idle cadence. Node 22.16.0 is locally available but GitHub DNS resolution remains unavailable, so this is not native Node acceptance. No remote CI.

Local command:
```sh
node --test historical-simulator/model-bindings.test.mjs
node --test historical-simulator/*.test.mjs
```

Next: generalize event-sourced persistent temporal state with sparse exact identity/cohort bindings, retaining model/units and anchor provenance across actual events, and then compose typed appraisal/affect/stress/relationship reference operators. Establish bounded causal inputs and indexed subjective history rather than a disconnected personality store. Unify explicit and delta activation manifests incrementally and migrate further existing behavior only after parity. Native H6 HTTP/browser/full regression remains outstanding; no promotion of the compiled path to default yet.


### Persistent model state v1 — exact identities, event-sourced anchors and experience traces

Added `persistent-model-state.mjs`: an opt-in, rebuildable projection of the existing authoritative occurrence log. A versioned profile declares an explicit baseline identity-range scope and template, signed/bounded temporal fields, and ordered feedback rules matching actual occurrence kind, mechanism and participant role prefix. It uses the existing projectOccurrence and compileTemporal implementations. No new world events or independently authoritative mutable citizen store are introduced.

- Feedback applies exact impulses or headroom reinforcement to the resolved current value of each affected identity range. Preserve the original anchor on reads, no-op effects and unrelated events; meaningful effects create a new anchor with actual source event ID. Never rebase unaffected cohorts. Preserve prior anchor IDs in the per-occurrence change trace, including intra-event ordering when multiple authored feedback rules match. Matching roles are unioned within each rule so overlap is not double-counted. Scope is explicit baseline identity membership, not location; no inferred birth histories or dynamic admission of newborns in this increment.
- Sparse exact range partitions maintain implicit baseline trajectories and explicit changed anchors. Queries return current value, original anchor and source occurrence. Joint cohorts group by current field values, with separate anchors retained for future deadlines. Analytical nextTransition returns the earliest crossing and exact affected ranges. Explicit bounded sync scans committed events in order, stages each occurrence's changes before publishing, and rejects unsynchronized reads. Read-only inspection never consumes an occurrence or changes its outcome. History pages expose effective changes with source event, previous event, operation, before/after and range; they are modeled traces, not an assertion of what a citizen remembers. No automatic reciprocity or awareness inference.
- Checkpoints store the canonical profile, world ID, exact event count and tick, plus a deterministic 64-bit digest of projected changes; rebuild from the authoritative world and compare on restore. The digest detects changed relevant histories in regression tests but is non-cryptographic, does not authenticate unrelated world history, and is not a substitute for authoritative checkpoint restoration. Replay remains bounded by event budget per sync call, not a full archive snapshot. The current array-based write path can scan existing explicit segments, and the trace grows with effective changes. History scans a bounded number of trace events, not an identity-indexed production archive. No statewide throughput claim.
- Added `provisioning-strain-reference.mjs`: explicitly illustrative (uncalibrated) scalar projection of actual household shortfall and consumption events, with 48-tick recovery, +250000 impulse on assessed shortfall subjects, and -200000 headroom reinforcement toward lower bound on actual consumers. These are chosen demonstration parameters, not actual measured hunger, affect, stress, psychological appraisal or beliefs. The reference observes the existing financial/freight town in compiled consumption mode; it creates no new outcomes or occurrences and is not installed by default.
- This state system complements the old TemporalMeasurements linear sparse model without replacing it. The new layer is currently driven explicitly by its consumer; automatic scheduler synchronization, integrated typed reads/effects, decision feedback, individual dispositions, directed dyadic state and citizen inspector integration are not yet implemented. Build those as the next increments rather than creating an isolated psychology engine. Preserve a distinction between objective administrative assessments and subjective experiences.

Verification at 0e27d6fa1fb2bdf6e6a4fa0491f41cbdc9b2791c: **24/24 selected test bodies passed** in two adapted actual-module V8 runs of the same final implementation (7 persistent-model-state, 1 provisioning-strain-reference, 8 model-bindings, 5 financial-town, 3 town-inspector). An earlier 23-test pass preceded the digest change; a connector disconnect interrupted the combined rerun, so the final verification was split. Tests cover 120 rounds over 64 identities against dense anchored reference, signed values, overlapping ranges, no-op anchors, exact compressed 10^24 baseline identity fixture with only ten explicitly changed identities, threshold deadlines, role-specific interaction feedback, scope and profile validation, bounded replay/paging, pure inspection, and divergent histories at identical tick/event count. The real four-day eight-worker-household financial/freight town projection matches an independent dense per-person reference over actual consumption/shortfall occurrences, leaves the complete world checkpoint unchanged, preserves all seven conservation checks, and reconstructs identical values after restore. The astronomical identity fixture tests representation/compression, not detailed simulation of that many distinct humans.

Local commands:
```sh
node --test historical-simulator/persistent-model-state.test.mjs historical-simulator/provisioning-strain-reference.test.mjs historical-simulator/model-bindings.test.mjs historical-simulator/financial-town.test.mjs historical-simulator/town-inspector.test.mjs
```

Native Node/full H6 regression, HTTP/browser and scale acceptance remain outstanding; prior direct checkout DNS blocker remains unresolved, no remote CI used. Next: integrate bounded synchronization at scheduler boundaries, expose typed state readers with explicit provenance, and establish a first actual agency loop driven by persistent state. Then build versioned psychological reference operators for Five Factor dispositions, appraisal, biological impetus, conflict/dissonance, affect and stress; directed relationship state and semantic expression/interpretation can reuse those mechanisms. Keep COGR-compatible concepts independent of its implementation. Prioritize cross-domain integration and geospatial navigation alongside model generalization, not further isolated economic depth.


### Persistent agency v1 — bounded preparation, causal decision feedback and citizen evidence

Added `persistent-decision.mjs`, connecting the event-sourced PersistentModelState to the existing installIndividualDecision/rankIndividualChoices/ForceRegistry/instrumental projection stack. No replacement decision engine, global polling, or mutable psychological authority.

- The existing decision boundary now accepts optional prepare, onNoSelection and checkpointProfile hooks. A bounded preparation page may defer the decision at the same simulation tick using an explicit continuation, consuming scheduler work budget. A decision never ranks on an unsynchronized projection. Preparation must not mutate world state; no selection callback runs only for a completed evaluation with no selected candidate, not an incomplete search or unavailable input. Legacy providers without hooks retain their previous checkpoint and activation behavior.
- The persistent adapter validates world-instance ownership, tick, revision and exact actor scope; read-only observation returns the value, unit, model/field and last anchor (quantity, tick and source occurrence). registerPersistentReader exposes a typed host binding with signed value, anchorAt and anchorEvent (0 denotes implicit baseline, not an occurrence). It never synchronizes implicitly. The policy key, canonical projection profile, cadence, actor, priority and page budget are pinned in scheduler checkpoint state. Restored projections rebuild in bounded pages; this preserves the world and final scheduler checkpoint, not cache work counters.
- Added `persistent-agency-reference.mjs`, a two-person deliberately uncalibrated work-versus-recovery scenario. One authored adverse occurrence affects actor 0. Both actors have the same choice policy. Actual recovery participation applies the existing persistent feedback rule; work uses exact-worker finite resource conversion via MacroWorld, conserving four lots. A completed evaluation with no eligible improvement records the actual evaluation, not an invented action or claim of conscious refusal. Chosen action and decision evidence are committed together; alternatives are forecasts, not historical actions. Source anchor and stock event predecessors are causal links.
- In verified execution at tick 1 actor 0 resolves strain 700000 and chooses recovery, whereas actor 1 and the no-adverse control choose work. Recovery reduces actor 0 to 300000 at tick 1; at tick 5 the recovered value 150000 leads actor 0 to choose work. By tick 13 the finite stock is conserved and no-selection records exist. This is a causal feedback demonstration, not empirical psychology, an actual workplace simulation or a calibrated estimate of human behavior.
- CitizenHistory now projects version-1 decision evidence into actor-scoped typed facts only for direct participants; validates the decision boundary, selected eligible alternative and anchor causality. Alternative candidates are explicitly classified as hypothetical-at-decision-boundary. Existing participant relevance indexing suffices for exact direct/indexed parity. No new browser panel or town-wide agency policy is installed; the reference is opt-in. The decision evidence contract currently assumes a persistent observation and completed evaluation with the execution/no-selection recorded in the same event. Do not interpret all activity records as decisions or infer private beliefs.

Verification at 6c56dbef6e49842d1b47b5d6d0a7d67462f7b525: **38/38 selected actual-module test bodies passed** in two adapted V8 batches (4 persistent agency, 7 persistent state, 6 existing individual decision, 6 citizen history, 7 citizen index, 5 financial town, 3 town inspector). Tests include counterfactual no-adverse control, causal relief-to-subsequent-work feedback, resource conservation, explicit no-selection evidence, bounded same-tick catch-up, budget-1 continuation from mid-preparation checkpoint, profile mismatch rejection, typed pinned reads, exact citizen history/index parity and unchanged world under inspection. An earlier combined attempt exceeded the connector call limit and was split. Native Node/full H6 regression and browser/HTTP acceptance are still outstanding; no remote CI.

Local commands:

```sh
node --test historical-simulator/persistent-agency-reference.test.mjs historical-simulator/persistent-model-state.test.mjs historical-simulator/individual-decision.test.mjs historical-simulator/citizen-history.test.mjs historical-simulator/citizen-index.test.mjs historical-simulator/financial-town.test.mjs historical-simulator/town-inspector.test.mjs
```

Next: versioned psychological reference inputs and composable appraisal functions (Five Factor dispositions/facets, biological impetus, contextual appraisal, distinct dispositional effort and cognitive conflict, affect and stress). Distinguish objectively recorded exposure from subjectively appraised experience. Use the existing typed/temporal/agency paths and keyed variation; do not infer unrecorded experiences or make COGR a dependency. Then implement sparse directed relationship state and semantic expression/recipient interpretation with causal evidence. Follow with spatial navigation/flow and broader societal model validation rather than indefinitely deepening only psychology. Remaining limitations include explicit per-actor scheduled decision boundaries, backlog replay from start on restore, profile-specific decision evidence, unindexed persistent change trace, and no calibrated psychology or production-scale decision benchmark.


### Retrospective decision explanation v1 — recorded replay, pre-event projection and constrained hypotheses

The user requires explanations of decisions retroactively, not only the preservation of evaluations made at simulation time. HE may elaborate plausible historical reasoning on demand, but must not change an already committed decision, manufacture an unrecorded thought as fact, or let a later event become a cause of an earlier choice. Model-based explanation is distinct from autobiographical memory, a person's stated rationale, or conscious intent. Eventually these may disagree and should remain separately discoverable.

Added `decision-explanation.mjs` and explicit CitizenHistory.explainDecision(query) with four classifications:

- **verified-model-replay:** opt-in generic decision-boundary capture records versioned data consumed by the ranker (actor/subject, exact opening quantities/tick/revision, resource constraints, motivation, graph, search limits, candidates and admission blocks). The reference agency scenario captures these inputs in the same event as its actual outcome, including completed no-selection. Re-execute the original ranker within an explicit work budget; verify selected choice and all compact candidate results against committed evidence. Fail closed on disagreement. Explain force before/after pressures, channels, policy weights, discounted/reach-weighted contributions, scores and selection margin for the retained paths. No claim of replay across future incompatible implementations; preserve historical evaluator versions as the archive develops.
- **recorded-ranking:** older compact decision records or replay exceeding the work budget expose the recorded choices, scores, ineligibility reasons, margins and causal sources without pretending full scoring inputs survived.
- **retrospective-hypotheses:** for an event with no recorded evaluation for this actor, a caller can supply up to eight distinct hypotheses with explicit assumptions, versioned ranking inputs and cited pre-event occurrence IDs. Evaluate them under a shared bounded search budget, compare against an explicitly supplied interpretation of the observed action if available, retain alternatives that do and do not reproduce it. A match is conditional consistency, not probability or confirmation of a historical motive. Inputs and assumptions are supplied by trusted model/inspection code; the helper validates boundary and cited source order, not the independent historical truth or knowledge provenance of every supplied value. No automatic construction/ranking of latent historical motives yet.
- **recorded-occurrence-context-only:** when neither an evaluation nor hypotheses exist, report actual participant occurrence and bounded causal predecessor context. Administrative assessment/participation is not evidence of intentional action. Causal linkage does not imply awareness.

PersistentModelState.sync now accepts an optional explicit event frontier, and measureBefore resolves a field at the exact pre-occurrence boundary (cursor must equal eventId-1). Use a separate projection instance so live synchronized decision state is never rewound. Same-tick ordering is by event ID. Reconstruction uses the given versioned model/profile, not a claim that the model was active historically. Example: citizen 0 strain 700000 immediately before recovery #2, 300000 before work #3 at the same tick. Default live sync and measurement contracts unchanged.

Added opt-in replay capture to generic individual decision dispatch and optional detailed reasoning on instrumental evaluation. Existing non-opt-in providers retain prior evidence. Persistent-decision checkpoint profile pins capture mode. Full replay snapshots currently duplicate profile/graph data; do not enable universal capture at population scale. Later deduplicate versioned profiles, store compact evidence and reconstruct deterministic context where possible. Explanation query is explicit, not run for every history row. CitizenHistory facts expose replay availability. Exact replay verifies model scoring, not subjective recollection; future psychological operators should supply separately attributed inputs and sources.

Inspector: revision/branch-pinned GET /api/decision-explanation and /api/town-decision-explanation (id and eventId, optional causalBudget/workBudget). The town citizen history table adds Explain for directly participating actors. Legacy rows return context-only, not fabricated motivations. Programmatic hypotheses are not exposed through the GET endpoints; geographic UI has no new panel. Current two-person reference remains opt-in and not a selectable town scenario. Native HTTP regression extended, not executed; inspector/server/browser scripts adapted syntax checked.

Verification against cf5166043ac08bef4213cde894abbd3b4b5866a8: **48/48 selected test bodies passed** across adapted actual-module V8 batches (6 decision-explanation, 4 persistent agency, 7 persistent state, 6 individual decision, 6 citizen history, 7 citizen index, 3 citizen inspection, 5 financial town, 4 town inspector). Retrieval batch limits required splitting runs; a missing source bundle interrupted one legacy suite load, then the full six tests passed after including it. Exact reference score recovery 0.200 vs work 0.125, margin 0.075. Tests cover no future leakage, same-tick replay frontier, older compact records, no-selection, score tampering rejection, competing assumptions that match/do not match the interpreted action, bounded work, actor-specific evidence, stale revision and legacy town fallback. No native Node/full H6 HTTP/browser acceptance or performance claim; prior direct checkout DNS blocker remains unresolved, no remote CI used.

Local:
```sh
node --test historical-simulator/decision-explanation.test.mjs historical-simulator/persistent-agency-reference.test.mjs historical-simulator/persistent-model-state.test.mjs historical-simulator/individual-decision.test.mjs historical-simulator/citizen-history.test.mjs historical-simulator/citizen-index.test.mjs historical-simulator/citizen-inspection.test.mjs historical-simulator/financial-town.test.mjs historical-simulator/town-inspector.test.mjs
node --test historical-simulator/town-inspector-http.test.mjs
```

Next: begin versioned psychological input/appraisal reference operators, not another explanation infrastructure rewrite. Five Factor dispositions and facets, biological impetus, values/belief conflict separately from trait-incongruent effort, control/threat/aversion appraisal, affect and stress. Use stable keyed variation and bounded persistent state, preserving individual-specific causal evidence. Design retrospective elaboration to constrain latent dispositions, subjective observations, beliefs, motivations and remembered experiences against known prior commitments; allow multiple consistent histories rather than force a single explanation by hindsight. Separate subjective recollection and communicated rationale from engine attribution. Then sparse directed relationships and semantic communication/recipient interpretation, alongside geospatial and societal breadth. Native acceptance remains outstanding.


### Psychological reference v1 — dispositions, appraisal and actor-specific temporal feedback

Added `psychology-reference.mjs`: a versioned fixed-point reference profile with Five Factor dispositions, deterministic identity-keyed trait variation, occurrence-keyed bounded appraisal noise, supplied perceived threat/control/goal congruence/social safety, biological pressures (hunger, thirst, pain, fatigue, aversion), explicit trait demands and value/action or belief conflict. Trait-incongruent effort is not equated with cognitive dissonance. Each stress contribution is separately inspectable; signed valence and nonnegative arousal are independent outputs. Reference coefficients, trait distribution and functional forms are deliberately illustrative, not empirically calibrated, diagnostic or intended as scientific estimates. Five Factor facets, learned beliefs, social relationships and automatically inferred subjective perception remain future work. The typed stress composition operator uses fixed reference coefficients; no COGR dependency.

Extended PersistentModelState with opt-in evidence-bound impulse/reinforcement amounts: a rule may specify amountField instead of a constant amount. Matching committed temporalFeedback evidence must identify the model and exactly one matching actor, with an explicit BigInt amount. Reject malformed or broadcast feedback; retain staged occurrence application and old constant-rule profile/checkpoint shapes. This trusted projection contract does not independently authenticate the provider's appraisal inputs. It is not a second authoritative state store.

Added `psychology-agency-reference.mjs`: two actors share a committed exposure and have identical supplied perceptions and decision policies, but controlled different neuroticism values. Each actor receives a separately committed, causally attributed modeled appraisal. The shared exposure is not duplicated; personal appraisal produces actor-specific stress, signed valence and arousal trajectories. At the exposure boundary, modeled stress is 700000 vs 252000; at tick 1, 612500 vs 220500. The first actor selects recovery, the second work through the existing agency ranker. Recovery influences subsequent choices; finite production stock remains conserved. This is a controlled reference comparison, not a claim that actual personality determines behavior in this way. The reference initializes appraisals explicitly; it is not a generalized live perception provider or a town default.

Added `psychological-evidence.mjs` and actor-scoped citizen-history facts. Explicit decision explanations can replay a committed reference appraisal in the causal chain using recorded profile and inputs, distinguish it from objective exposure and verify its recorded result. Ordinary history does not rerun the appraisal. Direct participation in the source exposure is required for this narrow reference contract; indirect observations/reports will require a separate awareness/provenance contract. Neither modeled appraisal nor decision replay is a verbatim thought, diagnosis, reported belief or autobiographical memory.

Verification: at f21ff8319268ba81e695851934702e47d455abcf, **13/13 selected actual-module test bodies passed** in adapted V8 execution (six new psychology tests and seven persistent-state tests). Includes component separation, fixed-point values, stable traits/noise, rejection of invalid inputs, actor-scoped feedback, shared-exposure divergent agency, causal decision replay, conservation and checkpoint continuation. The subsequent appraisal-evidence projection and seventh psychology test are implemented at 9c0846b4a973e0e0e079f9b5020a2159e0efed2d, but final combined regression retrieval exceeded connector limits; **final history integration remains unverified**. No claim of native/full H6 acceptance, no remote CI. Previous direct checkout DNS blocker remains unresolved.

Local gate:
```sh
node --test historical-simulator/psychology-reference.test.mjs historical-simulator/persistent-model-state.test.mjs historical-simulator/persistent-agency-reference.test.mjs historical-simulator/decision-explanation.test.mjs historical-simulator/citizen-history.test.mjs historical-simulator/citizen-index.test.mjs
```

Next: complete final regression and native acceptance when available, then introduce sparse directed relationship state and semantic interpersonal appraisal/expression with explicit recipient awareness and interpretation. Retrospective hypothesis generation should use bounded prior evidence and stable dispositions, preserving multiple plausible histories and separating engine attribution from remembered/expressed rationale. Avoid indefinite psychology-only depth; continue geospatial navigation and additional societal domain reference models alongside generalization. No automatic appraisal of all events, calibrated psychological distributions, relationship simulation, population-scale agency or automatic generation of retrospective hypotheses in this increment.


### Directed relationship reference v1 — semantic reception, sparse feelings and retrospective state

The previously outstanding psychological appraisal-history integration gate is closed: all 37 selected test bodies passed at 5fd65c1f5d85a157b258ae7b62bbc77847ed713a (7 psychology, 7 persistent state, 4 persistent agency, 6 decision explanation, 6 citizen history, 7 citizen index). Recovered exact newer source in a detached Git blob to reduce connector calls; no branch files introduced by that retrieval. Final relationship regression below supersedes this intermediate verification.

Added `relationship-reference.mjs`, a versioned illustrative reference for directed, event-sourced relationship state, using existing exact identities, MacroWorld interaction admission and shared temporal/reinforcement operators. The projection is derived from committed records and is opt-in; it does not replace SocialLedger contact/report authority or create an independently mutable social network.

- Seven separately anchored dimensions: familiarity, affection, trust, respect, resentment, fear and obligation. Affection/trust/respect are signed, others nonnegative, all bounded in integer millionths. Zero is a reference baseline; an absent modeled pair returns null, not a confirmed neutral relationship. Per-dimension half-life, interaction strength and profile version are explicit. Default coefficients and decay assumptions are illustrative and not empirically calibrated.
- Recipient appraisal explicitly supplies interaction intensity, five-factor dispositions, perceived warmth, reliability, competence, harm, threat and benefit. Repetition reinforces familiarity; familiarity and intensity modulate impact. Extraversion influences reference familiarity gain, agreeableness/neuroticism affect selected negative-appraisal channels. The model does not equate contact frequency with friendship, require reciprocal feelings, or infer cognitive dissonance. Only explicitly received contacts update a directed pair. Multiple dimensions may evolve differently during a single interaction. A model can be evaluated against arbitrary supplied prior values without mutating world state.
- The reference semantic contact commits a single actual two-person interaction with exact same-region roles, sender intention and separately supplied recipient meaning/appraisal, or null reception. Intended support can be received as criticism. No verbatim dialogue, listener understanding, beliefs or awareness are inferred from co-location or an ordinary SocialLedger contact. No automatic semantic interpretation or generation of conversational actions yet.
- DirectedRelationshipState uses explicit bounded event synchronization, sparse directed pair map, per-actor peer and change-trace indexes; only a received contact creates a modeled pair. Each changed dimension retains its own anchor tick and occurrence; no-op dimensions preserve anchors. Query-time temporal recovery does not write state. Actor history provides prior contact, exact before/after values, signals, received appraisal and event ID. Person paging sorts that actor's existing peers (degree-dependent work, not a global pair scan); history pages binary-search actor-specific trace. Rebuild from committed history, compare profile/world/time/event frontier and non-cryptographic projected trace digest; this is not archive snapshotting or complete world authentication.
- A separate projection can sync through eventId-1 and measureBefore at that exact event tick, including same-tick contact ordering. Historical reconstruction is conditional on the versioned projection profile and explicit recorded inputs; it cannot manufacture earlier subjective history. Live reads require synchronization with the complete committed boundary.
- CitizenHistory exposes modeled semantic-expression for the sender and modeled semantic-reception for the recipient only when reception exists. Separate typed facts do not assert that either person knows the other's internal interpretation; full engine-level occurrence evidence remains available to authorized inspection. Existing participant-based exact relevance index suffices. No dedicated relationship UI or typed decision reader/feedback integration yet.

Verification at 76cb5b8cd5a31effc8732dd9a2f96ccf6f9cf05a: **44/44 selected actual-module test bodies passed** (7 relationship, 7 psychology, 7 persistent state, 4 persistent agency, 6 retrospective decision explanation, 6 citizen history, 7 citizen index) in adapted V8 execution. Includes asymmetric support/criticism, frequency/intensity and individual disposition effects, distinct trajectory recovery, no reception/no pair, one represented pair over a 10^24 identity namespace, invalid contact rejection, unrelated contact isolation, bounded replay, actor pagination, direct/indexed history parity, same-tick retrospective frontier, unchanged per-dimension source anchors and divergent projected history rejection. The astronomical fixture tests sparsity, not simulation of distinct lives at that scale. Prior direct checkout DNS blocker remains unresolved; native full H6 regression/HTTP/browser and production throughput remain outstanding. No remote CI used.

Local:
```sh
node --test historical-simulator/relationship-reference.test.mjs historical-simulator/psychology-reference.test.mjs historical-simulator/persistent-model-state.test.mjs historical-simulator/persistent-agency-reference.test.mjs historical-simulator/decision-explanation.test.mjs historical-simulator/citizen-history.test.mjs historical-simulator/citizen-index.test.mjs
```

Next: close the interpersonal agency loop: bounded pinned directed-state observations in existing opportunity ranking, actual decision selecting a semantic expression, explicit recipient awareness and interpretation (derived from contextual appraisal and prior relationship where supported), committed contact modifies the recipient relationship and affects subsequent choices. Introduce semantic thought/memory realization as separately attributed historical representations; preserve distinction between engine attribution, subjective meaning, recalled experience and expressed rationale. Avoid treating all relationships as consciously reported or all possible pairs as allocated. Then prioritize generalized geospatial navigation/flows and wider societal domain reference coverage rather than indefinite isolated psychological expansion. Current relationship equations, supplied per-contact dispositions and inputs are reference fixtures, not a calibrated lifelong personality or belief model.


### Interpersonal agency loop v1 — reference candidate

Added `interpersonal-model.mjs` and `interpersonal-agency.mjs`. The opt-in exact-person adapter uses the existing bounded individual decision scheduler and instrumental force ranking; no parallel decision authority or COGR dependency. The directed relationship projection exposes a world-bound profile and a signed typed trust reader. Reads are revision/time-pinned, require completed bounded synchronization, and do not create pairs. The signed trust anchor is recorded as an explicitly offset observation for unsigned instrumental quantities; the typed reader exposes the signed value.

The illustrative policy maps positive/negative trust above a 1% neutral band to independent affiliation/protection pressures and proposes offering support or expressing a boundary. Hypothetical relief of the actor's pressure is not a prediction of the recipient's response. Local eligible participants are required. The committed expression carries the sender's decision replay, while a separately attributed recipient appraisal uses only the recipient's own pre-contact directed trust, supplied disposition and explicit modeled awareness. It never reads the sender's private rationale as recipient knowledge. No awareness produces no reception or relationship update. The existing semantic contact event remains authoritative; no-selection records an evaluation, not an expression. The relevant dimension anchors are causal predecessor IDs; neither implicit baseline nor a missing peer generates a fictitious occurrence. Configuration is pinned in the scheduler checkpoint. No automatic social encounter discovery, dialogue, thought or memory generation, population-wide policy, or calibrated psychology is introduced.

Verification in this session: **3/3 native Node v22.16.0 standalone interpersonal-model test bodies passed** (signed pressure boundaries, immutable policy, divergent recipient interpretation, no awareness and bounded trait-sensitive outputs). The adapter and its integration test source passed native Node syntax checks only. Four actual-engine integration tests are authored (bounded pinned reads, reciprocal feedback and decision replay/actor-scoped history, adverse/unreceived control, checkpoint restoration) but **not executed**: direct checkout still fails DNS resolution in the execution container. No remote CI or adapted-runtime acceptance claimed. Treat the full loop as an integration candidate until these tests execute with the actual modules. Existing full native Node regression, HTTP/browser, scale and H6 acceptance remain outstanding.

Local commands:

```sh
node --test historical-simulator/interpersonal-model.test.mjs historical-simulator/interpersonal-agency.test.mjs historical-simulator/relationship-reference.test.mjs historical-simulator/individual-decision.test.mjs historical-simulator/decision-explanation.test.mjs historical-simulator/citizen-history.test.mjs historical-simulator/citizen-index.test.mjs
```

Next: verify actual integration, including bounded mid-preparation restore, admission and independently replayable interpretation evidence. Then establish semantic thoughts/utterances and autobiographical memory as distinct perspective-scoped representations over actual occurrences, reusing the existing experience and epistemic ledgers. Retrospective elaboration must be explicitly conditional on prior commitments/knowledge, never create a historical fact or overwrite recorded experience. Consolidate versioned psychological operators into generalized templates and shift substantial attention to geospatial routing, compressed population flows and encounters, followed by societal domain breadth.


### Interpersonal recipient explanation v1 — model replay versus historical input provenance

Added `interpersonal-evidence.mjs` and explicit `CitizenHistory.explainReception({actor,eventId,workBudget})`. Recipient-side interpretation replay recomputes the reference operator from the recorded recipient trust, disposition, intensity and expressed semantic action; rejects inconsistent meaning, signals, identity or policy. New contact commits validate their recorded interpretation before mutation. No modeled awareness remains explicitly no reception, not a belief or memory.

New agency records pin the relationship projection definition with the appraisal. The explicit inspection query can reconstruct the recipient's pre-contact trust through eventId-1 using a separate, bounded projection and compare its exact directed identity, signed value, per-dimension anchor, tick and causal edge. It distinguishes verified model output from verified pre-contact projection, missing profile and insufficient work budget. Legacy contacts without appraisal evidence expose the recorded interpretation only. Ordinary citizen history does not perform retrospective replay; recipient query is restricted to the actual recipient, not a sender's imagined view of the recipient. Verification is conditional on the recorded model definition and supplied disposition/awareness, not proof of conscious experience or historical psychological truth. Repeated bounded queries currently rebuild from the start, and a long history can exceed the query budget. No HTTP/browser endpoint added.

Verification: **6/6 native Node v22.16.0 standalone test bodies passed** across interpersonal-model and interpersonal-evidence. The three new tests cover deterministic replay, rejection of tampered signals/meaning/identity/policy, explicit no-reception, baseline source and mismatched relationship identity/tick/causal edge. The updated adapter and integration test source passed native syntax checks; the fifth full-engine integration case exercises exact pre-contact replay, actor restriction, bounded work and unchanged world after inspection. **All five full-engine tests remain unexecuted** because the complete checkout cannot be obtained in the execution container (DNS failure; archive/raw retrieval also unavailable). No remote CI, no adapted runtime pass, no H6 acceptance claim.

```sh
node --test historical-simulator/interpersonal-model.test.mjs historical-simulator/interpersonal-evidence.test.mjs historical-simulator/interpersonal-agency.test.mjs
```

Next verify the actual integrated candidate before expanding the live policy; after that, the semantic thought/utterance/autobiographical-memory layer must preserve separate source classifications rather than treating model replay as a remembered experience. Geospatial navigation, compressed movement and societal model breadth remain the next substantial areas.


### Subjective history v1 — semantic thoughts, utterances, autobiographical encoding and recall

Added `subjective-model.mjs` (typed pure semantic contracts) and `subjective-history.mjs` (authoritative event adapters and actor-scoped projection). No second world history, globally allocated mind state, natural-language transcript or COGR dependency. The version-1 semantic frame is an intentionally narrow meaning identifier, exact human referent or null, and stance (intention, evaluation, assertion, question, rationale). It does not assert that the content is objectively true. New records are explicit modeled occurrences, not inferred consciousness.

- A thought may name a prior actor-owned semantic source or have no recorded source. Memory encoding copies the actor's actual recorded semantic expression, modeled reception or explicit thought; it cannot substitute the counterparty's interpretation, an engine decision explanation, a global fact or mere participation. A later recall references an earlier encoding and can change meaning, stance and supplied confidence while retaining its referent. The original source and encoding are unchanged. All source edges precede the occurrence, including same-tick event-ID ordering. Confidence is a supplied bounded micro-ratio, not a calibrated probability of accuracy. No automatic retention, forgetting, encoding or recall schedule yet.
- Explicit utterances are committed through the existing semantic-contact authority, with separately typed semantic content and optional own prior thought/recall source. An expressed rationale can disagree with the linked private content and is not evidence of actual motive. The recipient receives only their own explicitly modeled interpretation, not the speaker's private source or rationale as accepted truth. No awareness means no reception. Existing directed relationship feedback still applies to a received contact. Direct contact admission now rejects a foreign private source, missing causal link or unknown referent before mutation.
- `CitizenHistory` adds actor-scoped semantic-thought, semantic-memory-encoding, semantic-recall and semantic-utterance facts; ordinary contact expression and reception facts remain. The sender's source link is not included in the recipient's semantic fact; engine-level causal IDs and full authorized occurrence inspection are not a subjective privacy boundary. Source validation is bounded immediate-event lookup, not recursively authenticated historical mind-state replay. Trusted adapters must supply modeled awareness, content and confidence. These exact-person records are sparse and opt-in; no universal per-citizen record generation.
- `CitizenHistory.elaborateThought({actor,eventId,hypotheses})` is read-only constrained retrospective elaboration. At most eight caller-supplied candidate frames, eight assumptions and eight distinct earlier actor-owned semantic source events per candidate. Require actor participation at the queried boundary and prior subjective evidence with the candidate's referent. Reject future evidence, another citizen's private record and replacement of an explicit recorded thought at that boundary. The result is conditional-not-recorded, not an inferred probability, recovered recollection, validated propositional truth or new historical fact. The semantic vocabulary is deliberately small; there is no automatic plausible-thought generation or consistency solver across complex beliefs yet.

Verification:
- Prior interpersonal candidate at `58b1b0a4e1e6bd0930e9fd221734daa57e309313`: three custom integration checks passed against actual retrieved source modules using adapted V8 (reciprocal contact and exact recipient source replay; adverse/unaware controls; restored scheduler/world/relationship projection equality). The five original native integration test bodies still need native execution. The full dependency retrieval attempt hit the connector tool-call cap; a reduced actual-module batch succeeded after correcting the adapted import/export loader.
- **11/11 native Node v22.16.0 standalone test bodies passed** (five new subjective model, three interpersonal model, three interpersonal evidence). The new model and test blobs match the native-tested files byte-for-byte. Initial subjective history source and test syntax checks passed.
- At `f86c9483f8c3835a72a04eb51062f50d31afc6ef`, **5/5 actual-module subjective-history test bodies passed** in adapted V8, including private thought versus spoken rationale, recipient-specific encoding, divergent recall without changing history, checkpoint reconstruction, stale/foreign/unaware/unrelated source rejection, bounded retrospective nonmutation, and direct contact admission. This uses a module-loader adaptation and a small assertion/structured-clone compatibility implementation; not native Node acceptance.
- One new `subjective-citizen-history.test.mjs` direct/indexed parity and retrospective facade regression is authored but not executed (full CitizenHistory dependency graph exceeds connector retrieval cap). Direct checkout remains blocked by DNS. No remote CI or full H6, HTTP/browser, native integration or scale acceptance claimed.

Local commands:

```sh
node --test historical-simulator/subjective-model.test.mjs historical-simulator/subjective-history.test.mjs historical-simulator/subjective-citizen-history.test.mjs historical-simulator/interpersonal-model.test.mjs historical-simulator/interpersonal-evidence.test.mjs historical-simulator/interpersonal-agency.test.mjs historical-simulator/relationship-reference.test.mjs historical-simulator/citizen-history.test.mjs historical-simulator/citizen-index.test.mjs
```

Next: verify actual native integration when checkout is available; introduce generalized typed binding registration for psychological and subjective operators, compatible with the existing model execution/temporal/decision infrastructure, without a new cognitive runtime or COGR dependency. This semantic reference is sufficient to begin shifting substantial attention toward geospatial routing, hierarchical movement and spatial encounters. Later enrich automatically generated and refined subjective history via bounded deterministic templates, actual experience, identity and prior semantic commitments; retain the distinction between objective occurrence, engine attribution, subjective appraisal, memory and expressed rationale. Avoid assuming every individual or every possible encounter is explicitly simulated.


### Generalized psychological bindings v1

Added `psychological-bindings.mjs` registering six typed, pure operators through the existing sealed model binding registry: identity-keyed dispositions, full reference appraisal (including signed affect, individual stress contributions and explicit behavioral-demand mask), directed relationship update, interpersonal pressure, recipient interpretation and semantic frame comparison. The bindings call existing mathematical models rather than reproducing their equations or creating cognitive authority. The interpretation adapter exposes a mandatory received flag; zeroed placeholders when false are not a reception and must not be committed as one. Semantic comparison distinguishes absent referent from identity zero. No automatic awareness, memory or population-wide policy is installed.

Optional registry binding configuration is now losslessly fingerprinted into the binding definition and compiled schedule checkpoint profile. Existing registrations without configuration retain their old shape. Host code must explicitly supply configuration for configurable bindings; this is not automatic hashing of callback implementation. Existing reference coefficients remain illustrative and uncalibrated, and existing decision/temporal adapters retain authority over actual commitments.

Verification at `b800f757d1ebc2d79115d666d012e5f6f24ffc00`: **4/4 selected actual-module test bodies passed in adapted V8** (identity determinism at a large ordinal, direct appraisal and relationship equivalence, signed outputs, explicit nonreception, typed configuration and compiled profile mismatch, absent/exact semantic referent). These checks use the actual modules with import/export, assertion and structured-clone adaptations, not native Node. No native integration/full H6/HTTP/browser acceptance or remote CI. Existing checkout blocker remains. Local:

```sh
node --test historical-simulator/psychological-bindings.test.mjs historical-simulator/model-bindings.test.mjs historical-simulator/psychology-reference.test.mjs historical-simulator/relationship-reference.test.mjs historical-simulator/subjective-model.test.mjs
```

Next substantial focus: generic hierarchical navigation. Keep the existing geography/population and authoritative movement contracts; distinguish topology, route planning, reservations/capacity, committed traversal and individual reconstruction. Do not treat a planned route as an actual journey.


### Hierarchical navigation v1 — explicit nested topology and exact route planning

Added `navigation.mjs`, an independent geography-neutral reference planner. One rooted hierarchy (up to 32 scope levels) represents arbitrary regional, municipal, neighborhood, parcel, building and local networks. Directed links remain inside their scope; explicit portals cross only between adjacent parent/child scopes. Invalid parents, cycles, cross-scope shortcuts, duplicate identities and invalid costs fail closed. The current graph is materialized, not a streaming map provider. It does not replace existing geographic movement, transit lanes, freight or population authority.

- Exact BigInt edge travel ticks and capacities, mode constraints and required access tags. The caller supplies an explicit plan-time availability snapshot (revision and sparse open/cost/capacity overrides, optionally citing condition occurrences). The planner validates its shape but does not authenticate world revision or causal evidence. It returns the selected path, exact cost, bottleneck capacity, scope crossings and source IDs of overrides on traversed edges only; those are not a complete explanation of alternatives excluded by closures. Capacity is a per-query feasibility filter, not a reservation or a throughput model.
- Deterministic Dijkstra search over the nested topology with a binary heap and sorted adjacency, stable ties independent of input order, no Euclidean shortcut or reliance on geographic coordinates. Explicit work budget counts queue pops and examined edges; initialization/snapshot validation and path reconstruction are separately bounded by graph size. Budget exhaustion is distinct from proven unreachability, with no partial route masquerading as a valid plan. Same-node query yields a zero-leg route. One mode per query; multimodal transfers, travel-time-dependent costs and route reservations remain future work.
- This is **hierarchical topology with exact graph search**, not yet a hierarchical acceleration algorithm. No portal summary cache, contraction/partition index, lazy real-world geometry ingestion, live rerouting, congestion or authoritative traversal provider is installed. All returned routes are hypothetical plans. Current movement providers continue to own exact identities and committed transfers; no planned journey may be presented as historical fact.

Verification at `1819ab91f77ef435156d66f40a41ebde31ccf739`: **6/6 native Node v22.16.0 standalone navigation test bodies passed**, and the same six passed in adapted V8. The native-tested source and test blob IDs were independently matched byte-for-byte to the candidate tree. Cases cover multi-level home-to-work and inter-municipal portals, directed reachability, access/mode/party capacity constraints, closure and rerouting at plan time, work-budget cutoff, deterministic ties and defensive copies, invalid topology/snapshot rejection, and exact arithmetic beyond safe Number. Direct Git checkout still fails DNS; full native regression, real geographic integration, HTTP/browser, scale and H6 acceptance are not established. No remote CI.

Local:
```sh
node --test historical-simulator/navigation.test.mjs historical-simulator/psychological-bindings.test.mjs
```

Next: derive reusable portal-to-portal summaries with exact witnesses and snapshot-sensitive invalidation (verify against this exact reference), then bind topology/conditions to the existing authoritative movement model. Design compressed manifests over exact identity ranges, shared path and time, including capacity admission, split/join, departures, intermediate transit, arrivals and disruptions. Refinement must reconstruct only compatible individual paths and never retroactively alter committed aggregate facts. Follow with spatial encounter generation over occupancy and temporal overlap. Use authored synthetic fixtures before real Central Valley road/parcel ingestion; no native acceptance claims until actually run.


### Navigation LOD v1 — coarse simulation with selective chunk refinement

User direction: background civilizations do not require full-fidelity pathfinding; use spatial LOD/chunking and concentrate detailed computation on areas of interest. Exact fine-graph search is a reference/refinement mechanism, not a prerequisite for every simulated journey.

Added `navigation-lod.mjs`. A coarse graph is an independent, authored aggregate network, with optional corridor summaries binding each aggregate edge to a versioned detail chunk and explicit fine endpoints. `NavigationLOD.plan()` searches only the coarse graph; **zero fine-chunk reads** are performed regardless of how many citizens are intended to use the route. Its result is a hypothetical coarse route with ordered segments, cumulative exact tick boundaries, capacity constraints and selected historical detail version identifiers. Aggregate costs/capacities are model assumptions, not certified fine-network connectivity or reserved throughput. Ordinary explicit coarse links do not require fine graphs.

`refine(plan,{focus,loadChunk,workBudget,maxChunks})` selectively expands only chosen chunks traversed by that plan. The provider must return the requested immutable chunk version, comprising topology and availability snapshot. Repeated references to the same chunk/version load once per refinement. Unselected chunks remain coarse; the planner never needs to materialize the entire detailed map. The selected fine path is a compatible hypothetical witness between the prescribed endpoints: it must satisfy the same mode, access and cohort capacity requirement and fit the existing segment's duration. Faster detail leaves explicitly unallocated time, not fabricated waits. Endpoints and coarse timing remain unchanged. Missing detail, unavailable paths, excessive duration and exhausted chunk/search budgets remain distinct explicit statuses, not automatic changes to earlier plans. Refinement order is canonical by route order, not focus selection order.

The first reference is intentionally conservative: one independently versioned detail chunk per summarized edge, no automatic chunk construction or persistent provider cache, no certified summary derivation, and no attempt to recover unrecorded exact physical paths. Version immutability is a trusted provider contract (no content-hash authentication yet). The detail loader must retain older topology/availability versions for historical exploration. Chunk construction and input validation are bounded by graph-size limits, separately from measured search work. The current plan validation checks shape and continuity, not historical authenticity. Only the future movement authority may commit traversal and pin the chosen route provenance. Unrefinable coarse paths must be reported or investigated; do not rewrite committed population history to force a detailed solution.

Verification at `b550632a72c342f2211280733926912f46e9f913`: **11/11 actual-module test bodies passed in adapted V8** (five new LOD and six existing exact navigation). Tests verify zero detail loads outside focus, partial refinement, preservation of timing, historical chunk version pinning, deterministic focus order, rejection of mismatched versions, missing/closed/over-duration/capacity-incompatible detail, chunk/search budgets and once-per-refinement chunk reuse. An initial adapted loader failed due to its helper name colliding with a test fixture, then all eleven passed after renaming the loader helper. Native LOD execution has not been performed; previous native exact-navigation result remains as documented. No remote CI or full H6 acceptance.

Local:
```sh
node --test historical-simulator/navigation.test.mjs historical-simulator/navigation-lod.test.mjs
```

Next: connect these coarse plans to compressed exact-identity manifests and authority-owned transit, including shared capacity accounting and explicit departure/arrival boundaries. Do not require fine graph loading to dispatch a background cohort. Establish deterministic individual exploration within committed coarse anchors, then add spatial encounters based on temporal occupancy. Versioned chunk ingestion, summary calibration/certification, reusable summary caching and mixed-resolution route choices can evolve in parallel without requiring world-wide detailed topology.


### Compressed journeys v1 — exact identities, coarse plans and authoritative transit

Added `compressed-journeys.mjs`, connecting NavigationLOD to existing MacroWorld range transfers. One opt-in provider binds preconfigured exclusive transit leaves to origin/destination world leaves and coarse navigation endpoints. Dispatch accepts exact nonoverlapping identity ranges of one template/state; computes a fresh coarse route internally with the full cohort count; checks indexed shared capacity and commits a real range transfer into transit. No fine chunk provider is called, and no independent citizen population is allocated. The departure occurrence pins the route plan, historical chunk version identifiers, count, due tick and referenced plan source events. The range transfer, not the route proposal, establishes historical ownership. An occupied or busy lane cannot be reused.

The event-backed active manifest projection retains exact canonical membership intervals and arrival remainder. `sync({budget})` rebuilds from bounded authoritative event pages, requires full synchronization before admission and rejects foreign transfers through configured exclusive lanes. `nextDue()` exposes the earliest outstanding due tick. Arrival is an explicit authority operation at or after that tick; it moves the lane's actual current lifecycle-state groups, preserving deaths, infections and other supported transitions instead of restoring the departure state. The final arrival releases capacity. All arrival events cite the departure occurrence. There is no per-identity iteration.

Sparse reservation accounting is indexed by coarse graph/edge. Admission examines only edges on the proposed route, not every active manifest. Each edge tracks total reserved population and a histogram of pinned capacity limits; admission conservatively respects the minimum of the new and all active limits. This is deliberately a whole-journey reservation, not a time-windowed capacity/throughput model. It may underutilize the network. All competing lanes for a capacity namespace must be managed by one provider instance; there is no global cross-provider lock or capacity enforcement on unrelated existing movement mechanisms. Partial arrival retains the original reservation until the last member arrives. No automatic alternative route search around saturated edges yet.

`inspectJourney(world,{departure,actor,arrival})` verifies the requested exact citizen membership against the authoritative departure and optional arrival events. It exposes committed coarse anchors and the historical planned route for subsequent selective LOD refinement. Intermediate segment timing/positions are still hypothetical, not recorded physical occupancy. No implicit arrival inferred from elapsed time. The exact event IDs must be supplied by the caller; no CitizenHistory facade/index integration yet. `NavigationLOD.validatePlan()` exposes structural plan validation for bounded manifest replay; this is not cryptographic proof of source authenticity. The provider and its topology/condition snapshot are trusted configuration. Plan snapshot revisions need not be world revisions, and condition source IDs are not independently authenticated against actual closures.

Verification at `6a86e32f0c3f27fb52aa5a1e0cdf3b64e570b2f9`: **17/17 actual-module test bodies passed in adapted V8** (six new compressed-journey, five LOD, six exact navigation). A synthetic trillion-member journey within a two-trillion-identity MacroWorld uses one range and two transfer events, with no fine graph loading; this tests cardinality compression, not realistic trillion-person throughput or performance. Other tests cover shared corridor denial and release, bounded checkpoint replay, lifecycle changes in transit, stale revisions and overlapping ranges, closed routes, foreign lane transfer rejection, indexed lower capacity persistence and actual citizen arrival evidence. No native execution of this new integration suite, remote CI, full H6 acceptance or geographic/browser integration claimed. Direct checkout remains blocked as previously documented.

Local:
```sh
node --test historical-simulator/compressed-journeys.test.mjs historical-simulator/navigation-lod.test.mjs historical-simulator/navigation.test.mjs
```

Next: scheduler-driven journey departures and arrivals, explicit intermediate coarse occupancy anchors, temporal capacity windows, split/rejoin of manifests and disruption-aware rerouting. Current dispatch/arrival are explicit host calls, not a scheduler provider; in-flight closures do not yet interrupt a committed trip. A coarse plan is not a substitute for a recorded transit segment. Then implement bounded spatial encounters over actual occupancy and temporal overlap, preserving compressed identity cohorts and refining only when necessary. Introduce authenticated versioned chunk/snapshot provenance and reusable route summaries as spatial coverage expands.


### Traveler-specific traversal and perceived route choice v1

User direction: edge restrictions and throughput should be derived where geometry exists; authored estimates are appropriate at the lowest LOD. Navigation must model time, complications and explainable adaptation, not only graph reachability. Human choice favors low perceived resistance, established or intentional paths and, when justified, improvised alternatives. Physical geometry, actual traversal, perceived conditions and subjective motives must remain separate.

Added `traversal-model.mjs`. The versioned pure operator uses integer millimeters, ticks and fixed-point millionths. A directional edge has length, smallest available width/height, obstruction width, grade, surface speed multiplier, open state and allowed modes. The traveler declares mode, physical dimensions, preferred lateral/longitudinal spacing, speed and grade tolerance. Physical clearance/mode/grade failure is deterministic and explains the rejected restriction; marginal clearance may be feasible but less comfortable. Approximate parallel lanes derive from width/spacing, simultaneous occupancy from lanes and longitudinal headway, and free-flow throughput from lanes times speed divided by headway. Fractional rates accumulate over a window using integer rational arithmetic; occupancy capacity is not throughput. Grade, surface and congestion affect expected duration. Separate fixed-point penalties expose clearance, grade, congestion and surface contributions to the likelihood of an uneventful transition. Keyed variation by world/model/actor/occurrence supplies a reproducible illustrative complication/delay, not random physical impossibility. These equations and coefficients are reference approximations, NOT calibrated traffic/pedestrian science. The smallest cross section stands in for the whole edge's packing geometry, grade is magnitude-based, congestion is a simple multiplier, and mixed mode flows, turning radius, dynamic obstacles, queues, weather, bidirectional contention and vehicle occupancy are future model inputs/operators. Do not treat the likelihood as empirical probability, or independent per-citizen draws as population flow authority.

`deriveTraversalSnapshot()` adapts physical assessments to the existing NavigationGraph/LOD snapshot interface, replacing edge travel ticks and occupancy capacity with derived values. An unmeasured edge must be explicitly declared a coarse fallback; missing non-coarse geometry fails closed. Snapshot evidence includes model profile, individual evaluations and source IDs, but provenance is caller-supplied, not independently authenticated. The present compressed reservation policy remains whole-journey and conservative; this adapter does not reserve temporal throughput, subtract existing reservations a second time, perform actual traversal or resolve the complication draw in a scheduled movement. Do not use physical facts as implicit actor knowledge.

Added `perceived-navigation.mjs`. A separate known-topology graph and explicit actor-scoped observations supply availability, expected time, effort, risk and perceived path category with observation time/source. Unknown edges are not silently assumed usable. Generalized resistance is additive and configurable: time plus weighted effort and risk plus a soft established/constructed/improvised path penalty. This deliberately permits an improvised shortcut when perceived resistance warrants it, rather than encoding a universal categorical preference as a hard rule. The selected cost is not a physical duration. Perceived mode/access restrictions and observed availability constrain the known graph. This is a deterministic least-cost reference, not a calibrated model of human choice, belief updating or exploration. It searches the supplied known graph only; at lower LOD use sparse aggregate networks, at high LOD use local detail. Candidate graph/observations are trusted; unknown topology exploration, memory of preferred routes, information acquisition, heterogeneous preferences, partial observation expiry and perceptual noise can be layered later.

A replan compares the remaining suffix of the supplied prior route from the current node. The decision records when and where it was evaluated, actor, destination, preference profile, selected expected duration and resistance components, prior route's current cost, changed components, blocked edges, and source IDs. Reasons distinguish initial choice, retained route, lower perceived resistance, prior perceived obstruction, deterministic equal-cost selection, new location, no known feasible route and incomplete search. A chosen route is still not movement or conscious rationale.

Added `route-decision-history.mjs`. `commitRouteDecision()` pins the world revision/time, exact living human, configured node-to-world-region association, trusted known-topology version, explicit observations, optional actor-owned prior decision event and model result in an authoritative participation occurrence; no population transfer occurs. The node is a modeled origin consistent with the actual region, not proof of an exact physical position. All supplied observation-source event IDs and the prior event are causal predecessors. The caller selects the prior decision (not an automatic latest-decision index). `explainRouteDecision()` is actor-scoped, checks chronology, and can replay the stored inputs with the supplied same-version navigation model without world mutation. A matching replay verifies model attribution conditional on recorded inputs, not that the actor actually observed the source, that the topology label is cryptographically immutable, or that the path was physically traversed. No automatic scheduler-driven rerouting or general CitizenHistory facade yet. This is opt-in exact-person evidence; do not allocate a per-citizen route decision for background cohorts by default.

Verification at `7e59c90bdee50beefa159a5f01573bcf153aebc8`: **17/17 actual-module test bodies passed in adapted V8** (five new traversal/snapshot, four perceived-navigation, two route-decision-history and six existing exact navigation). Tests cover narrow passable vs blocked clearance, traveler scale and mode, grade and surface, congestion and duration, fractional throughput, deterministic complications, geometry-derived path changes and explicit coarse fallback, perceived preferences vs resistance, closure/risk attribution, continuation at intermediate origin, unknown/future observations, incomplete search, historical replay/checkpoint and invalid identity/location/revision/source/profile. The historical source test intentionally exercises recorded-input attribution, not authenticated actor awareness. Native checkout and native integration remain outstanding as previously documented; no remote CI or empirical calibration claimed.

Local:
```sh
node --test historical-simulator/traversal-model.test.mjs historical-simulator/perceived-navigation.test.mjs historical-simulator/route-decision-history.test.mjs historical-simulator/navigation.test.mjs
```

Next: temporal corridor occupancy and queue/service capacity, scheduler-driven traversal with coarse checkpoints and interruptions, actual vs perceived observations at those boundaries, and replanning that commits a changed journey only when an appropriate authority admits it. Model path choice and transition operators should be configurable typed bindings, with shared aggregate evaluation at low LOD, and detailed individual evaluation only where justified. A closed/blocked edge or complication must have consequences (wait, detour, abandonment, assistance, etc.) without rewriting past departures or fabricating actual intermediate history. Then use temporal occupancy to generate spatial encounters.


### Navigation knowledge and guidance v1 — known paths versus available assistance

User direction: distinguish what an agent can navigate independently from routes made available by a device, directions, signs or maps. An engine path cache must never confer knowledge or guarantee successful translation of instructions into action. Infrastructure failures should affect assistance without automatically removing remembered routes or closing physical roads.

Added `navigation-knowledge.mjs`: a pure versioned reference guidance resolver and `GuidedNavigation` wrapper for the existing perceived route selection. The engine topology is independent of an actor's usable observations. Explicit actor-owned remembered edge observations carry recall confidence; an illustrative configurable recall threshold determines whether each is usable. No automatic promotion of assisted instructions into independent memory. Guidance sources (device, paper map, person, signage, local directions) have explicit actor access, dependency requirements and instruction packets. Source access, dependency availability, instruction translation, perceived edge availability and actual movement are distinct. Unknown dependencies fail closed; an accessible device with a failed required service is not a usable source. Offline guidance can have different dependencies from live service, e.g. local data and battery versus network and routing service. No universal GPS failure timetable is assumed.

Instructions have clarity and explicit orientation, comprehension, localization and attention requirements; supplied agent abilities determine gaps and a fixed-point reference translation likelihood. Identity/world/source/attempt/edge-keyed deterministic variation gives a translated or failed instruction. This models successful interpretation into a usable planning observation, NOT successful execution, independent knowledge, or a validated empirical probability. Failure currently withholds the observation; wrong-turn translation, localization drift, retries, corrective feedback and partial sequential guidance are not modeled yet. Inputs are trusted actor-scoped modeled evidence, not an authenticated memory/awareness ledger. A source packet can contain several edges; this first reference can combine usable edge observations across sources. Actual step-by-step delivery/route-context constraints, memory acquisition/decay, familiarity and habitual sequence retrieval remain future work.

Conflicting usable observations are retained as alternatives; deterministic selection prefers recent observations, higher confidence, then independent knowledge and stable source ID. This is an illustrative conflict policy, not general belief inference. GuidedNavigation rejects direct extra observations, passes only resolved usable observations to PerceivedNavigation and reports independent versus assisted route, insufficient usable route knowledge, or incomplete search. Loss of previously used assistance is separately flagged; no inference of a road closure from a missing observation. The existing graph search/cache may be shared computationally, but must be scoped by the resolved usable observations and relevant profile; there is no global omniscient route exposure. The reference operates on the supplied graph and bounded packets (4096 remembered or guidance instructions); no persistent knowledge cache or population-wide per-agent allocation.

Added `readGuidanceDependencies()`, reading configured world conditions at a pinned revision/time and retaining last change IDs. This reads actual service/device conditions, not evidence of conscious awareness. The existing route-decision history adapter now accepts optional guidance inputs and includes all their source IDs and the prior actor-owned route event as causal predecessors; guided choices and failures are recorded and replayable without population transfer. Replay verifies model attribution conditional on recorded inputs, not independent authentication of remembered content, device possession, observed conditions or source instruction correctness. A service outage and loss of usable guidance can be causally inspected even if the physical network has not changed. Legacy unguided route decisions remain supported.

Verification at `46f5d71a8bb6ea96be0e6ccf19cb1838419388c0`: **11/11 actual-module test bodies passed in adapted V8** (four new guidance tests, three route-history tests including the new world-condition outage case, four existing perceived-navigation tests). Covers engine cache not conferring knowledge, live versus offline dependencies, unknown/failed dependencies, retained remembered paths, accessible-but-untranslated instructions, deterministic translation, source conflicts, weak/foreign memory rejection, actual service condition change and causal replay, and unchanged world during explanation. No native execution of these new suites or full H6 acceptance; no remote CI. Direct checkout blocker remains as previously documented.

Local:
```sh
node --test historical-simulator/navigation-knowledge.test.mjs historical-simulator/route-decision-history.test.mjs historical-simulator/perceived-navigation.test.mjs
```

Next: scheduler-driven actual traversal with temporal occupancy, route checkpoints and interruption/replanning. Bind guidance and perception to actual observations at decision boundaries; distinguish an instruction being available, interpreted, attempted, successfully executed and learned. Add deterministic route familiarity/learning from experience, sequential guidance and correction when physically meaningful. At coarse LOD, use shared navigation-knowledge/assistance profiles and compressed flows with bounded deterministic refinement, not a per-citizen graph. Model assistance acquisition and alternative strategies (ask, follow, explore, return, abandon) through existing motivation and opportunity machinery rather than implicit omniscience. The reference may support these future policies but does not execute them yet.


### Scheduled traversal v1 — authoritative intermediate occupancy and service headway

Added `scheduled-traversal.mjs`, an opt-in ActivationScheduler provider. Configured navigation nodes map to existing world leaves; each directed edge maps to an exclusive transit leaf, has either explicit coarse cost/capacity/rational flow estimates or physical geometry, and may bind a world condition. Configured jobs have exact compressed identity membership, a traveler profile, departure tick and ordered alternative itineraries. Each itinerary is a continuous simple path to the declared destination. This is a traversal execution reference, not a route-discovery mechanism: itineraries are supplied by the host as intended routes, and the engine does not search its hidden topology for a replacement. Current selection checks actual next-edge admission at a node, rather than implementing an actor-specific observation/guidance cycle; supplying an itinerary is not proof of independent navigation knowledge.

At an activation, the provider checks actual membership and current corridor occupancy. Detailed edges use the geometry-derived traversal model; coarse edges use explicit configured estimates. A physically feasible single-member detailed job may incur the keyed reference complication delay. Background batches share a physical estimate, without per-member draws. Admission requires available occupancy and service headway. A batch of N travelers with rational service rate numerator/denominator consumes ceil(N*denominator/numerator) service ticks (minimum one); the batch's scheduled exit is entry tick plus traversal duration plus service ticks minus one. This is conservative batch occupancy: all members occupy the transit leaf from entry until the last modeled member can finish, not an exact per-person entry or arrival timeline. Service reservations apply to a directed edge within this provider; mixed-mode equivalent occupancy, opposite-direction shared bottlenecks, progressive admission/splitting, FIFO queue fairness and finer scheduling remain future extensions. Geometry, capacity and traveler properties are not empirically calibrated.

Every actual edge entry and exit commits exact MacroWorld range transfers, grouped by current lifecycle state. Node and edge occupancy are therefore authoritative, with earlier occurrences and condition-change IDs retained as causes. At a node, a physically or temporally inadmissible current intended next edge can cause selection of another explicitly supplied itinerary containing that node. The actual entry records alternatives examined, restriction reasons and whether the route intention changed. This does not yet commit a perceived-route decision or establish that the cohort knew/understood an alternative; the guidance/decision models must be connected at subsequent decision boundaries. If no supplied next edge is admissible, a recorded wait preserves current location. A closure encountered at the scheduled corridor exit holds the batch in that corridor until a subsequent retry sees an open condition; prior entries are never rewritten. This is an explicit reference hold policy, not a universal physical response to closure. It does not continuously detect closures between activations or model backtracking, rescue, abandonment, mid-edge diversion, or separate interruption-specific geometry. Retry cadence is configured and can create repeated wait events during long closures; event-driven wakeups are a future optimization.

Scheduler state pins configuration, active jobs and service headways; restore checks the current compressed membership of started jobs at their recorded location. No new population is allocated. Jobs are disjoint exact identity sets in this reference; repeated trips, changing ownership contracts, split/rejoin, and autonomous job generation are not implemented. Each configured edge owns its own transit leaf; do not mix unrelated movement providers in those leaves. Shared reservations from the separate legacy compressed-journeys provider are not integrated. Historical records and actual current containment are suitable anchors for future bounded spatial encounter generation, but physical proximity within a coarse leaf and genuine awareness still require their own model.

Verification at `f9bd2fecf398f5b716cad326deb529932af56a46`: **6/6 actual-module test bodies passed in adapted V8**, including exact intermediate location and service-derived duration, in-flight closure/hold/reopening, causal alternative-intention selection, competing batches and shared capacity/service gating, checkpoint parity under budgeted advancement, and geometry-derived duration/physical blockage. Native execution of this integration suite remains outstanding, as do full H6 acceptance and real geographic/browser integration. No remote CI used.

Local:
```sh
node --test historical-simulator/scheduled-traversal.test.mjs
```

Next: connect actual node-boundary observations and actor-available guidance to the route decision authority; support interruption-specific wait/seek-help/replan/abandon choices and bounded learning from actual traversal. Introduce event-driven temporal occupancy/encounter opportunities (without enumerating pairs), progressive admission and mixed traveler capacity accounting. Preserve coarse compressed movement at scale and refine actual recorded anchors only where justified.


### Guided traversal agency v1 — observation, decision, physical attempt and local feedback

Added `traversal-agency.mjs` and an opt-in guided job mode to the scheduled traversal reference. A guided job binds one exact human to a versioned known-topology model, explicit remembered observations, guidance packets, dependency conditions and abilities. At each actual node activation, the agency reads configured service conditions, resolves currently usable knowledge, and commits a route-decision activity through the existing actor-scoped history adapter. The scheduler checks that this is exactly one new decision event for the current actor, location, destination, mode and time. It attempts only the selected next edge; the engine does not inspect and substitute hidden alternatives. A dynamically selected edge outside the original static itinerary may be admitted if it is bound to the current node. Physical admission remains a separate transaction with shared occupancy, service headway and geometry checks. Background non-guided jobs retain the earlier compressed itinerary behavior; no per-member decisions are allocated for them.

A rejected physical transition records a wait at the actual node, citing the route decision, prior movement and relevant condition evidence. The agency admits a bounded set of these local failed-attempt records as feedback at that node, verifies exact actor membership and the recorded restriction, and supersedes matching perceived observations with unavailable observations citing those failures. Multiple discovered restrictions are retained across retries so the actor does not simply alternate between two known blocked edges. The feedback does not reveal other edges, permanently delete route memory, or imply that a reopening has been observed. It resets after a successful entry, and is not a lifetime learning ledger. Service-capacity waits do not imply physical impossibility. At the next actual node or retry, current source dependencies are reassessed; loss of required navigation assistance may leave no usable route despite unchanged physical topology. A subsequent restored service may enable continuation. Failed-route evaluations may be causal predecessors without being treated as previously found routes.

A configurable wait-count interruption policy permits explicit abandonment, with a separate occurrence and no fictitious destination transfer. The policy is a reference threshold, not a motivated choice among seeking help, exploration, waiting, returning or abandoning. Those require opportunity/decision bindings and new observation sources. Dependency readings and local obstruction feedback are explicitly modeled observations; the reference does not establish actual conscious awareness or resolve all perceptual errors. Guidance packets remain static authored inputs apart from dependencies and local feedback; no automatic navigation learning, stepwise instruction execution, or mislocalization is modeled. In-corridor closures still use the earlier hold/retry policy. Guided route decisions are replayable via the history adapter, which now accepts bounded contextual causal predecessors. Provider configuration, attempts, waits, prior decision reference and local feedback are pinned in scheduler checkpoint state. These are new provider checkpoint shapes; earlier scheduled-traversal checkpoint compatibility is not claimed.

Verification at `afe6cd6b93e0f3eed2690763fb55da74882b1188`: **11/11 actual-module test bodies passed in adapted V8** (six existing scheduled traversal tests and five new guided agency tests). Verified GPS service loss at a real junction without hidden route substitution, restoration and continuation, failed physical attempt leading to a previously known detour outside the original itinerary, replay of the causal decision, explicit abandonment without movement, checkpoint parity during dynamic traversal under budgeted advancement, and retention of multiple local obstructions. No native Node execution of these new integration tests, no remote CI, no full H6 or geographic/browser acceptance. The checkout blocker remains as documented earlier.

Local:
```sh
node --test historical-simulator/scheduled-traversal.test.mjs historical-simulator/traversal-agency.test.mjs historical-simulator/route-decision-history.test.mjs
```

Next: prioritize spatial encounter opportunities over authoritative node/corridor occupancy and temporal overlap, using interval selections and bounded activation rather than all-pairs enumeration. Connect the existing interpersonal/semantic and broader societal models to these opportunities. In parallel add persistent route familiarity/learning from actual traversal, motivated acquisition of guidance, event-driven interruption wakeups, and progressive cohort admission/splitting. Keep exact-person agency optional and preserve aggregate LOD for background populations.


### Sparse navigation discovery and engineering v1

User direction: exploration and route engineering should be supported without per-agent copies of the map; share global pathfinding/grid infrastructure and retain sparse differences. Added `navigation-discovery.mjs`, a local survey and event-backed observation overlay on a versioned global graph. Configured discoverable connections bind actual origin/destination nodes, visibility, path kind, observation coefficients and optional world conditions. Local paged survey exposes only visible outbound candidate connections at the actor's actual region, not a complete hidden route or remote topology. Explicit observation commits one exact living human's local observation, including estimated travel ticks, perceived availability, confidence, condition source and previous same-mode observation. A sparse actor/edge/mode projection replays bounded event pages and merges recent discoveries with baseline remembered observations. Shared topology remains authoritative; observation is neither proof of traversal nor a global state change. Other citizens do not acquire the actor's discoveries implicitly.

Engineering uses predeclared potential connections whose enabled state is a world condition. A local actor may admit an engineered opening only with their own preceding blocked discovery and subsequent configured completed-work occurrence citing that discovery. The actual condition delta affects the world, while old knowledge remains unchanged until observed again. `physicalSnapshot()` exports the sparse authoritative condition overrides for shared NavigationGraph routing; bind the same condition to traversal for actual movement. This is explicit work admission, not a construction scheduler, resource/effort simulation, grid geometry editor, or arbitrary dynamic topology creation. Geometry ingestion should provide potential grid adjacency and constructible connectors. Truly new topology, terrain modifications, material costs, labor and permissions can be supplied by later engineering providers. Current survey visibility and perceived costs are authored reference inputs; condition evidence is treated as modeled observation, not independent verification of awareness. No automatic navigation learning from every movement or per-citizen path cache.

`createTraversalAgency()` optionally binds the discovery projection and merges usable discovered observations at actual node decision boundaries. An opted-in actor (`explore:true`) who lacks a known route to the destination can select a one-edge exploratory waypoint from previously surveyed usable local connections, excluding visited nodes. Up to sixteen candidate waypoints are tried deterministically in edge ID order with existing perceived pathfinding, not a hidden global search to reveal the objective. The intent is explicitly recorded as exploration, not destination arrival; the original objective remains in the scheduler job. The agent can survey again upon reaching the actual waypoint, then use the newly found route. Surveys are explicit host/user actions, not automatically generated by autonomous actors in this reference. Exploration is bounded, with no backtracking, sophisticated exploration motive, or guarantee of eventual route discovery. Prior decision from a different waypoint objective is a contextual cause rather than comparable destination-route evidence. The per-job visited list is checkpointed. Discovery is a derived projection rebuilt from authoritative journal events; hosts should call `prepareDiscovery()` in bounded pages before advancing long restored histories. The current agency throws if more than 100000 unprocessed events remain at a decision boundary; do not treat this as an operationally resumable scheduler yield. Persistent discovery indexes and large-world integration remain future work.

Verification at `e171e0ac6b00cc8af6c09208bbbb2c8c9d59b484`: **10/10 actual-module test bodies passed in adapted V8** (three new discovery and seven guided-traversal, of which two are new). Cases cover local/hidden candidate limits, exact actor ownership, distinct per-person observations, completed-work authorization, global condition delta vs stale knowledge, sparse replay, existing guided navigation regressions, incomplete route knowledge after one discovery, and actual exploratory traversal to a waypoint followed by a second discovery and arrival at the original destination. The test loader initially omitted a dependency, then both complete selected suites passed separately with actual dependencies. No native integration claim.

### Spatial encounters v1 — continuous coarse co-occupancy

Added `spatial-encounter.mjs`, a host-driven bounded reference sampler. Capture a region leaf's compressed identities at the opening of an observation window; replay bounded pages of actual transfer events, removing any opening member who left the leaf during the window (even if they returned). Intersect the remaining exact ranges with current eligible template/state membership. New arrivals become eligible only in the next window. No inference from planned route segment or estimated travel time; continuous coarse containment is the minimum overlap anchor, not proof of precise physical proximity. A configured fixed-point illustrative opportunity rate and elapsed ticks produce a bounded number of pairs, at most one contact per participant per window. Use deterministic compressed rank-window selection and disjoint role ranges, normalize adjacent intervals and commit an observed interaction with explicit parallel-rank pairing semantics. A pair is a modeled coarse contact, not proof of awareness, conversation, semantic exchange, relationship change or disease transmission. The reference is deliberately homogeneous in template/state and uses no all-pairs enumeration. Density, activity, distance, heterogeneity, repeated familiarity and motivated contact selection should subsequently refine the rate and role selection. The sampling interval is part of model resolution and affects results. Current sampler has no scheduler binding or serialized projection checkpoint; explicit host calls and retained projection state are required. Work budget counts journal events, not total ranges/selection work.

Verification at `5e711e3eb680f6aef9ba65881bf82196a332dbd0`: **3/3 actual-module spatial encounter test bodies passed in adapted V8** after normalizing adjacent selected intervals (initial compression assertion failed because two adjacent ranges had not been merged). Synthetic trillion-member homogeneous occupancy yields 500 billion modeled pairs in one interaction, with one identity range per role; cardinality compression test, not empirical rate or runtime-scale claim. Additional tests cover bounded partial replay, leave-and-return exclusion, minimum overlap, stale revision and prevention of a second same-tick sample. Combined selected verification for this increment: 13/13 actual-module test bodies passed in adapted V8, no native Node execution, remote CI, full H6 acceptance or real geographic/browser integration. Direct checkout blocker remains.

Local:
```sh
node --test historical-simulator/navigation-discovery.test.mjs historical-simulator/traversal-agency.test.mjs historical-simulator/spatial-encounter.test.mjs
```

Next: checkpointable, scheduler-driven encounter opportunities; generalize pairing over roles, activity and density, then bind individual semantic/interpersonal decisions and information transmission to those opportunities. Retain sparse navigation discovery and engineered conditions as one possible source or consequence of contact. Add autonomous exploration and guidance acquisition through the shared motivational model rather than expanding isolated pathfinding indefinitely. Keep low-LOD flows compressed, and separate modeled coarse contact from actual refined interaction.


### Scheduled spatial encounters and interpersonal opportunities v1

Extended `spatial-encounter.mjs` with checkpoint/restore for the compressed opening occupancy window, surviving intervals and bounded journal cursor. `installSpatialEncounters()` binds configured site sampling windows to explicit ActivationScheduler tasks, with deterministic priority and cadence. A partially replayed window resumes at the same tick within the scheduler budget, not at an invented later time. Checkpoint restoration validates configuration, interval shape, cursor bounds and world identity; these are trusted saved projections, not independent proofs of the historical occupancy window. The reference still scans bounded pages of the common journal for each configured site; large-scale locality indexing, adaptive scheduling and topology remapping remain future optimization work.

`encounterPeer()` resolves one exact actor's counterpart by rank in the two recorded compressed roles, without enumerating every modeled pair. Membership in an encounter is an opportunity, not automatic awareness, mutual social engagement or relationship change.

Added `encounter-agency.mjs`, an opt-in adapter from committed spatial encounters to the existing individual motivation ranker, semantic contact authority and directed relationship projection. Configured focus actors (bounded to 4096) are checked for actual encounter membership; only selected individuals get additional decision activations. Background contacts remain compressed. Each decision is contemporaneous, rechecks both participants' eligible state and current co-location, and skips an invalidated opportunity. Bounded relationship synchronization may yield by rescheduling the same explicit task. Decisions use the existing directed-trust-dependent interpersonal opening and generic ranking function; no new relationship state authority or duplicated psychological equations are introduced. Neutral relationships can yield no improving action, recorded explicitly; positively or negatively motivated actions use the existing semantic vocabulary. Actual semantic contact records the originating encounter, directed trust anchors, candidate evidence and replay inputs. Reception is separately modeled from expression; an unreceived expression does not establish a recipient relationship. The scheduler preserves pending decision tasks and pinned configuration across checkpoints, while the relationship projection rebuilds from authoritative events.

This is intentionally an initial adapter, not a comprehensive encounter action economy. The reference motivation opening supports offer-support and set-boundary, and does not yet motivate a stranger to initiate a conversation for independent needs. Recipient awareness/intensity are configured reference assumptions, not derived from actual visibility, attention or hearing. Non-focused recipients use an explicit fallback disposition. Current co-location at dispatch does not authenticate exact physical proximity or uninterrupted co-location between same-tick events. Role pairing remains the homogeneous interval sampler, rather than heterogeneous matching by activity, density, social network, purpose, occupation or exchange compatibility. There is no generalized dialogue, assistance exchange, disease transmission or transaction dispatch in this increment. The scheduler requires explicit configured sites and does not yet automatically attach itself to every traversed corridor.

Verification: **10/10 selected test bodies passed in adapted V8**. At `67ad335a274d31d01db2cac9e1196e13aae3bd87`, three spatial sampler and two scheduled encounter tests passed, including trillion-identity compressed pairing, exact peer lookup, checkpoint continuation and partial replay with leave/return exclusion. At `bc44bc036f057c4ccc11ad35c9e9205e6a8d08c1`, five encounter agency tests passed: neutral no-selection, trust-motivated semantic action and directed relationship update, pending-task checkpoint parity, no modeled reception, and expiration when a peer leaves before execution. The connector's per-call fetch limit prevented loading the full integration dependency closure in a single direct fetch batch; the successful adapted run reconstructed the new module from its commit patch and used source literals for three previously retrieved unchanged dependency modules, with the remaining modules fetched from the candidate. No native Node execution, remote CI, full H6 acceptance or geographic/browser integration claimed. Direct checkout blocker remains as documented earlier. The sampler/scheduler tests were executed at the earlier commit before the optional agency binding; the latter is exercised by the final five integration tests.

Local:
```sh
node --test historical-simulator/spatial-encounter.test.mjs historical-simulator/scheduled-encounters.test.mjs historical-simulator/encounter-agency.test.mjs
```

Next: generalize encounter generation and action opportunity admission over reusable model templates. Separate opportunity detection, awareness, compatible roles and action ranking; add contextual contact rates (density, duration, activity, mobility mode) and heterogeneous compressed matching. Let motivational needs select among reusable actions such as asking for guidance, sharing information, exchanging resources, ignoring or avoiding, without requiring prior relationships. Bind these actions to existing authority-owning domain providers, preserve causal references to actual encounter evidence and maintain bounded deterministic refinement. Avoid an all-pairs social simulation or agent-by-agent expansion of background populations.


### Generalized bilateral encounter exchanges v1

Added `encounter-exchange.mjs`, an opt-in scheduler adapter using the existing registered opportunity composition and generic individual motivational ranker. Templates name a domain provider, requester pressure, responder pressure, hypothetical relief and typed-by-provider payload. The requester evaluates competing configured requests without access to the counterpart's private capability. A selected request is a recorded exact-person activity, then a separate contemporaneous responder activation checks current eligible co-location, configured awareness, actual provider capability and the responder's own motivation. An available capability does not compel fulfillment. No improving response, absent capability or lack of modeled awareness can prevent exchange. The responder's recorded evaluation distinguishes unavailable capability from available-but-not-selected. Both decisions preserve ranking inputs and candidate results in the exchange evidence namespace. Provider fulfillment is a separate authority-owned effect after selection, not a consequence inferred from the request or response. Only configured focus actors are dispatched from compressed encounter records. Scheduler checkpoints pin the configuration and preserve pending request/response activations.

The v1 adapter uses configured actor pressure quantities and awareness rather than automatic persistent motivation readers or a dynamic awareness model. Hypothetical relief is a reference forecast, not measured expected success, and does not directly update the actor's persistent state. Response choices are accept-or-no-selection for the particular request. No negotiation, dialogue, delay, resource reservation or general rollback across the response/effect boundary is claimed. Providers are trusted synchronous code, and should revalidate effect admission; unexpected provider failures propagate and do not roll back an already recorded response. Configuration payload shape is validated by the relevant provider. Exchange evidence has its own namespace; general historical explanation UI/index integration remains outstanding. Current local dispatch rechecks current membership, not every intervening same-tick departure and return.

The first provider, `availabilityReportProvider()`, uses the existing ExperienceLedger. Added read-only `reportCapability()` to resolve a fresh, unique direct or previously received report the responder actually possesses under the existing freshness, hop and duplicate rules. An unknown actor/topic or disabled reporting policy returns no capability. Successful fulfillment calls the existing `share()` authority with encounter, request and response causal links. Source age and attenuation are retained. No report is created if a request is ignored, the responder lacks a source, or the responder has no improving action.

Added `route-advice.mjs`, a second provider for a requested connection/mode. It reads the responder's sparse directly discovered edge knowledge, requires fresh positive observation and validates ownership of the original discovery event. Fulfillment rechecks the capability and requires the same actual rank-paired encounter, selected requester/responder activities, causal chronology and eligible current co-location. The report records its original discovery provenance and instruction clarity/requirements. `routeAdviceSources()` provides a bounded, recipient-scoped conversion of explicitly supplied report event IDs into guidance source packets for the existing GuidedNavigation model. It retains original observation age, rejects foreign ownership and invalid source/exchange chronology, and does not promote advice to independent route memory. Translation may fail; successful translation is usable planning guidance, not guaranteed traversal. This reference shares a specific requested edge rather than autonomously identifying an entire route to a destination. Automatic discovery of relevant received advice in the traversal scheduler, multi-edge guidance, retransmission and persistent learning remain future integration. The advice provider's discovery projection uses the existing bounded synchronization contract and requires preparation for very long backlogs.

Verification at `44a882aed807857785f3384fc7e9681c1da6593b`: **4/4 selected new test bodies passed in adapted V8**, using actual candidate modules. Three exchange tests exercised scheduler-driven request/response/fulfillment, information expectation update, no motivation/capability/awareness cases, and checkpoint continuation with pending work. One route-advice provider-boundary test used a genuine compressed contact and explicitly recorded test request/response activities, verified wrong chronology rejection, ownership, original source age, assisted routing, failed instruction translation and no independent-memory promotion. This is not an end-to-end scheduler test of route advice, nor an automatic lost-traveler recovery test. Initial test fixture failures (one-child partition and omitted scheduler restore) were corrected before final verification. No native Node test execution, remote CI or full H6 acceptance claimed.

Local:
```sh
node --test historical-simulator/encounter-exchange.test.mjs historical-simulator/route-advice.test.mjs historical-simulator/experience-reports.test.mjs
```

Next: generalize encounter pairing over activity, role compatibility and contextual density without expanding cohorts; integrate persistent motivational/awareness readers and domain-owned action consequences; connect actor-scoped received route advice to scheduled traversal and demonstrate the lost-traveler assistance loop end-to-end. Reuse the exchange template/provider contract for subsequent economic, institutional and service-domain interactions, rather than introducing independent subsystem-specific agency loops.


### Assistance-driven traversal recovery v1

Connected the previously separate navigation, encounter exchange and advice providers end-to-end. Scheduled guided traversal exposes a read-only `assistanceNeed(actor)` from a current, authoritative node wait whose reason is no usable route knowledge. It returns the active job, current node, objective, mode and actual wait event. It does not expose hidden routes or create a need from ordinary congestion, a completed/abandoned trip or an in-transit hold.

Registered bilateral providers can optionally supply a pure `requestContext()` gate. A null opening removes the request opportunity; admitted openings carry bounded causal event IDs into the recorded decision. A route-advice provider bound to the traversal runtime admits destination/mode requests only when matching actual current navigation difficulty. The requester need not name an unknown edge. The responder can currently supply a directly discovered connection from the current region to the requested destination; selection is restricted to that responder's own fresh observations. Multi-edge destination advice remains future work. Existing specific-edge advice remains supported. Selected exchange records now retain their domain provider/payload binding; route-advice fulfillment checks it when present, preserving legacy records. The reference still uses configured motivation and awareness rather than dynamic need magnitudes or genuine dialogue.

Added a sparse `RouteAdviceLedger` projecting received report event IDs only for configured focus actors. It retains up to 64 recent reports per actor and retrieves validated, age-limited, recipient-owned guidance packets by mode. Full history remains authoritative in the journal. Opt-in traversal actors (`adviceMaxAgeTicks`) include received guidance at subsequent actual route decision boundaries, subject to the existing source packet limit, instruction translation, perceived routing and physical admission. No promotion into independent memory and no grant of hidden topology. A report is not an immediate movement command. Recovery occurs at the existing retry cadence; there is no event-driven wakeup in this increment. On restore the projection is deterministically reconstructed from the journal. Hosts can prepare it in bounded pages using `prepareAdvice()`; an excessively large unsynchronized backlog at a decision boundary throws, as with discovery. The ledger is a reference projection rather than a production locality index.

Verified end-to-end scenario: a traveler departs with working navigation assistance, loses service while in transit, reaches an actual junction without a usable onward route, waits, encounters a local person, expresses a motivated request linked to the wait, receives an independently selected response backed by the responder's discovery, incorporates the advice as a guidance source, successfully interprets it, commits actual corridor traversal and reaches the original objective while phone service remains unavailable. In separate tests, unwilling assistance or failed interpretation leaves the traveler at the junction; a working phone produces no stranded-traveler request. Checkpoint continuation from after receipt reproduces the same world and scheduler state.

Verification at `dcfe375641c4ff0dcb91f4c96e0f000da841eac6`: **22/22 selected test bodies passed in adapted V8**, using actual candidate module sources: four assisted recovery, seven guided traversal, six scheduled traversal, one route advice, three encounter exchange, and one experience report. To accommodate the connector's per-call fetch limit, an unreferenced scratch commit `679076afd188b31daea207784b8e874383314c3f` held an exact candidate-source dependency bundle solely for verification; it is not part of the branch or its ancestry. A broader experience-ledger suite was not executed because it pulls the full reference-economy dependency closure; no full economy regression, native Node execution, remote CI, H6 acceptance or geographic/browser integration claimed.

Local:
```sh
node --test historical-simulator/assisted-recovery.test.mjs historical-simulator/traversal-agency.test.mjs historical-simulator/scheduled-traversal.test.mjs historical-simulator/route-advice.test.mjs historical-simulator/encounter-exchange.test.mjs historical-simulator/experience-reports.test.mjs
```

Next: contextual heterogeneous compressed encounter generation (compatible roles, duration, density, activity and movement mode), persistent need/capability/awareness bindings, and generalized societal model templates. Broaden destination advice to multi-edge sourced guidance and durable learning when useful, without making isolated navigation development the dominant roadmap. Preserve the demonstrated causal chain and macro-first execution.


### Contextual heterogeneous compressed encounters v2

Added `ContextualSpatialEncounterSampler` alongside the unchanged homogeneous v1 sampler in `spatial-encounter.mjs`. A scheduler site with a `roles` array opts into v2. Each site declares one compatible ordered role pair with a unique role ID, population template, eligible state, activity context, transportation mode, and optional authoritative group membership. Group selectors use the existing compressed identity membership authority; no parallel population or individual path cache is introduced. At opening capture each role's exact compressed eligibility. Bounded replay removes all members who leave the site leaf, even if they return, and removes members of a group-bound role when they leave that group, even if they rejoin. New arrivals and new role members wait for the next window. Closing eligibility is intersected with surviving opening membership. State eligibility is checked at both endpoints, not continuously across every possible state transition. Activity and mode labels are configured context, not independently verified personal activities or modes unless the caller has supplied the corresponding authoritative membership binding.

The maximum disjoint pair capacity is min(|A|, |B|, floor(|A union B|/2)). Partition the role pools into exclusive and shared compressed ranges, allocate exclusive candidates first, then deterministic rank-window selection from the shared remainder without self-pairing or identity duplication within the site window. This is one compatible role-pair allocation per site; it does not yet solve competing heterogeneous matches across multiple site definitions, share a cross-site reservation budget, implement fair/IID matching, or prevent repeated contact by the same identity across distinct overlapping sites. No individual-pair enumeration. Range normalization and world admission work still scale with compressed interval count, and journal event budget is not a bound on total CPU or range fragmentation.

The contextual rate uses distinct continuously eligible occupancy and configured area in square meters. Saturation density is specified in micro-persons/m2; the density factor is min(1, occupancy / (area * saturation density)). Fixed-point exposure combines rate per tick, elapsed ticks, density factor, spatial overlap, activity compatibility, and mode compatibility, saturating at one. Pair count is floor(capacity * exposure), capped by maxPairs. All multiplications use BigInt fixed-point arithmetic. Zero compatibility or overlap suppresses contacts. These coefficients are deliberately reference model inputs, not empirical contact probabilities, measured distances, visibility, or communication. At this LOD, shared leaf occupancy and configured spatial overlap are proxies; precise individual spatial overlap, actual dynamic activity/mode bindings, and higher-resolution encounter geometry remain future work.

V2 records preserve the same parallel rank pairing and first/second event role IDs for backwards-compatible consumers. Evidence includes the named role context, eligible counts, distinct eligible population, capacity, elapsed duration, all exposure factors, and opening/closing cursor. `encounterPeer()` accepts both versions and returns the actual named role context for each participant on v2 events, without granting awareness or communication. The existing scheduler retains configuration, opening role ranges, surviving membership, and bounded cursor in checkpoints; v1 checkpoints and events retain their original format. The existing bilateral exchange adapter consumes v2 contacts without changes to the request/response/fulfillment authority: integration test uses a group-bound customer and worker, separately motivated choices, and an actual source-backed availability report.

Verification at `1bdde3517e0582b17e42634fc518d6c26ab9c0bf`: **16/16 selected actual-module test bodies passed in adapted V8**: seven new contextual encounter cases, three original spatial sampler cases, two scheduled encounter cases, four bilateral exchange cases (one new v2 end-to-end case). Covers two trillion identities across distinct population templates represented by one range per role, overlapping and asymmetric role pools, no self-pairing, reciprocal rank lookup, density/duration/compatibility/overlap scaling, bounded replay of physical and group departure/return, scheduler dispatch and checkpoint parity, invalid configuration, legacy behavior, and causal exchange fulfillment. Two intermediate test fixture assertions were corrected: mixed-population partition syntax and assuming a deterministically selected identity must always occupy the first role. The adapter loader was corrected for aliased imports; no production source was changed for that loader issue. An unreferenced scratch commit `96a219666cbd90aad5ec5b6571cf12c5dca0c33b` contains the exact candidate dependency bundle for verification only, not branch history. No remote CI used. Native Node is available in the container but direct GitHub checkout is blocked by DNS; adapted tests are not native Node test execution. Broader economy, assisted-navigation regression on this candidate, full H6 acceptance, production-scale locality/work benchmarking, and realistic geographic integration remain outstanding.

Local:
```sh
node --test historical-simulator/contextual-encounter.test.mjs historical-simulator/spatial-encounter.test.mjs historical-simulator/scheduled-encounters.test.mjs historical-simulator/encounter-exchange.test.mjs
```

Next: add a shared contextual awareness/communication admission boundary, explicitly separate contact geometry and compatibility from perception, attention, communication channel and motivated engagement. Bind those decisions to persistent psychological state and environmental observations, preserving causal/replay inputs and configured v1 fallbacks only where explicitly selected. Extend role selection over persistent activity and movement projections and multiple compatible role channels with bounded shared allocation. Then generalize domain templates and exercise against realistic demographic/geographic configurations; no further isolated navigation expansion is required for this increment.


### Contextual perception and directed communication v1

Added `encounter-context.mjs`, a shared opt-in perception/channel reference bound to the authoritative world. It resolves the exact rank-paired contact at a contemporaneous revision and verifies current co-location. A physical contact record is not awareness, successful communication, or evidence of intent. Site visibility, target conspicuousness and observer attention combine into a fixed-point visual awareness score. Each directed communication channel separately tests sender transmission compatibility, receiver reception compatibility, current environmental condition, channel strength and receiver attention. The strongest receivable common channel wins, with stable ID tie-breaking. Hearing a request need not require prior visual awareness; the two directions can have different outcomes. An unknown actor or missing site defaults to no modeled awareness or reception, unless an explicit fallback profile is supplied. Bound absent conditions fail closed. Site and actor configurations are checkpoint-pinned by the consuming schedulers.

The pure `replayEncounterContext(input)` operator reproduces modeled perception and potential channel outcomes from the captured input. The observation retains actor/peer, time, revision, model classification, profile inputs, condition snapshots, scores, selected channels and causal IDs for actual prior condition changes. These are model attribution, not necessarily knowledge accessible to either participant. Potential reception does not imply a message was sent. Exact channel selection is a reference assumption and not an individual communication-planning decision. Visibility, attention, conspicuousness, channel strength and thresholds are currently authored fixed-point reference values; only bound environmental conditions are dynamic. They are not calibrated sensory models or persistent psychological measurements. There is no actual geometry/occlusion, language inference, recognition, repeated attention process or automatic hearing-based initiation yet. The profile fields and common channel IDs are intentionally generic so later persistent-state/environmental providers can supply these inputs.

Both `installEncounterAgency()` and `installEncounterExchange()` accept the optional world-bound `encounterContext`. Without it their legacy configured awareness behavior and checkpoint configuration are unchanged. With it the initiator must notice the peer before ranking a semantic action or request. Failure records an assessment, not a voluntary action or fabricated no-motivation result. A selected interpersonal expression can go unreceived; only modeled received expression reaches the existing interpretation and directed relationship authority. The context inputs remain attribution evidence outside the ranker's replay input.

A bilateral request is selected using the existing individual motivation ranker, without querying private responder capability. Optional template `rolePairs` restrict requests to named ordered v2 role pairs; nonmatching or absent role context fails closed for that template. These role labels are reference publicly apparent context, not independent proof that a stranger accurately recognized an occupation or hidden group membership. The compatibility filter is distinct from awareness, motivation and actual provider capability. A selected request records its modeled delivery outcome; an unheard request does not trigger a response activation. A heard request may trigger a responder decision even if the responder had not visually noticed the requester. The responder uses its own motivation and current provider capability. At the response boundary, reverse channel potential is re-evaluated against current conditions. Selected but undelivered responses do not call fulfillment. This reference requires a successfully delivered response before domain effects; noncommunicative physical help, negotiation, commitments, persistent messages and asynchronous delivery need their own explicit effect/admission semantics later. The old configured-awareness path remains available only through omitting the context binding. Current co-location checks still do not authenticate exact geometry, uninterrupted presence across same-tick leave/return, or every role-state change after sampling.

Verification at `963e7383e6661f97bd0e7a34edda6c0f818d2989`: **19/19 selected actual-module test bodies passed in adapted V8**, eleven bilateral exchange and eight interpersonal encounter agency cases, ten new tests total. Coverage includes unknown profiles, deterministic strongest channel, stale revision, sight outage with available speech, unnoticed peer assessment, motivated but unheard request, prior visual awareness unnecessary for response to a heard request, asymmetric communication, causal channel outage after request but before response, checkpoint continuation at that boundary, public role incompatibility, and semantic expression without a recipient relationship. Existing exchange/agency suites pass with no context binding. First outage test used a scheduler budget of two, which stopped before the request (clock jump + encounter); corrected to three to interrupt precisely between request and response. Adapted verification used the exact unchanged dependency sources from scratch bundle `96a219666cbd90aad5ec5b6571cf12c5dca0c33b` and fetched the remaining actual modules at this candidate. Native Node v22.16.0 is present but direct GitHub checkout was independently retried and blocked by DNS. No native Node suite, remote CI, full economy regression, assisted-navigation regression or full H6 acceptance claimed.

Local:
```sh
node --test historical-simulator/encounter-exchange.test.mjs historical-simulator/encounter-agency.test.mjs
```

Next: bind contextual perception and exchange motivation to persistent model state and actual environmental measurements through shared read-only observations, with causal anchors and bounded same-tick synchronization. Distinguish actor-known opportunities from objective role/capability eligibility; never allow attribution inputs to become privileged subjective knowledge. Use the existing generic model and psychological bindings rather than inventing a new psychology authority. Retain reference configurations only where explicitly chosen. Generalized societal domain templates and realistic geographic/demographic integration follow.


### Persistent encounter motivation, attention and capability bindings v1

Added `encounter-persistent.mjs` as a read-only bridge to the existing event-sourced `PersistentModelState` and `persistentObservation()` authority. A binding declares a bounded explicit actor scope and maps consumer-defined ratio names to existing persistent fields, optionally taking the complement of a nonnegative micro-ratio. Field units, bounds, actor scope and duplicate binding keys are checked at installation. No independent psychology store, implicit projection catch-up, world mutation or COGR dependency. Reads are pinned to the current world revision and time, return only the requested bound names with exact values and original event/time anchors, and expose causal event IDs. An unbound key returns no value, not a fabricated zero. The binding configuration includes the exact persistent model profile and synchronization budget.

The contextual perception adapter can now replace configured attention and visibility with exact actor-specific persistent measurements. Other profile attributes, including communication channel lists, remain reference configuration. Only the perception fields are read for the counterpart, not their private motivations or service capacity. Attribution evidence retains the two actors' relevant observations and original anchors; the motivation ranker is not granted the counterpart's private measurement inputs. Both interpersonal and exchange schedulers explicitly prepare the persistent projection in bounded pages before an actual decision, yielding by scheduling the same activation at the same tick when the frontier is incomplete. Each resume rechecks the actual contact boundary. The projection is rebuilt from world events after checkpoint restore; no new state authority or scheduler-local copy of personal state. Two consuming adapters may prepare the same projection; budgets are per prepare call, not a single global CPU bound.

Bilateral actors can declare `pressureFields` for their own named persistent motivational pressures, alongside nonoverlapping explicit reference pressures if desired. Persistent readings replace neither the generic choice ranker nor domain effect authority. Selected actions still forecast relief only; no pressure is changed by merely selecting, requesting or consenting. Only authoritative occurrences that match the configured persistent feedback policy affect the underlying temporal projection. Decision evidence retains the observations and the exact quantities supplied to the existing ranker. No recipient pressure/capability read is used in the requester's candidate selection. This remains the existing one-step pressure-relief ranking reference, not a comprehensive psychological utility model; costs, persistent competing commitments, trait/affect operators and broader subjective expectations need subsequent integration.

Exchange templates can optionally declare `responseMinimum` named persistent ratio thresholds. Only the actual responder is read at the contemporaneous response boundary, and a missing binding or insufficient value fails closed. A failed minimum suppresses provider capability preview and is recorded separately as persistent-minimum-not-met, not lack of motivation or absence of a domain-owned source. Passing the minimum does not prove actual capability, willingness or fulfillment; the existing provider still owns domain capability checks and effects. The reference availability and advice providers remain unchanged. The legacy configured-awareness/pressure paths continue to work when the corresponding optional bindings are omitted. A configured perception profile remains the fallback for unbound attention/visibility; a missing private capability never defaults to available. Explicit actors are limited to 4096 per binding; no whole-population iteration or automatic binding generation is added.

Verified scenario: actual need and concern activities establish separate actor pressures; a later contextual encounter creates a request and independent response; the test service provider commits an actual interaction whose explicitly configured feedback reduces the requester's persistent need. At the next encounter the requester no longer selects the request. In the refusal case the need persists and the next encounter can select the request again. Exhaustion prevents awareness despite a high configured attention profile, and a responder injury after request delivery blocks capability before the provider is queried. A separate historical projection synchronized only through the event preceding the original request reproduces its original pressure and anchor after later fulfillment. These are synthetic reference mechanisms for integration verification, not empirical models of fatigue, prosocial concern or injury, nor a new service domain.

Verification at `8bda1c9a3798b907a509e6e95c5c693c43c2f060`: **35/35 selected actual-module test bodies passed in adapted V8**: eight new persistent encounter cases, nine interpersonal agency cases (one new persistent attention integration), eleven bilateral exchange cases, seven persistent model state cases. Coverage includes event-driven changes in choice, unfulfilled attempts preserving need, causal anchors, historical reconstruction, exact private responder capacity boundary, absence of motivation, fatigue-mediated awareness, bounded synchronization and checkpoint parity, stale revisions, invalid bindings and all selected legacy behavior. Used exact unchanged module sources from previous scratch bundle `96a219666cbd90aad5ec5b6571cf12c5dca0c33b`, plus modules retrieved at the current candidate; unreferenced scratch commit `947e1b40caad03e493efe75dc5e17633458cb011` holds the candidate-source verification bundle solely to work around connector fetch limits, not branch history. No remote CI used. Native Node execution remains unverified in this increment; prior direct checkout blocker was documented above. Broader economy, assisted-navigation, real geographic integration, production-scale performance and full H6 acceptance remain outstanding.

Local:
```sh
node --test historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-agency.test.mjs historical-simulator/encounter-exchange.test.mjs historical-simulator/persistent-model-state.test.mjs
```

Next: consolidate the common opportunity/requirement/choice/authority-effect contract into reusable societal domain templates, with persistent reader bindings and explicit effect feedback rather than duplicated agency loops. Exercise at least one real economic/service provider against the existing economic ledger with causal and conservation checks; subsequently combine these with realistic geographic/demographic configurations. Continue to refine perception and psychological inputs opportunistically, including dynamic capabilities and competing commitments, without making isolated navigation development dominant.


### Reusable societal offer templates and encounter-driven merchant settlement v1

Added `societal-domain.mjs` as a declarative compiler over the existing bilateral encounter scheduler, not a new agency loop. Domains name registered authority-owning operators and bounded offer templates. Each offer declares requester and responder motivational projections, normalized domain payload, optional public role compatibility, and responder persistent minima. Optional named burdens allow an action to relieve one pressure while increasing another, so alternatives compete on their modeled net effect rather than only their largest relief. Missing required pressure fields make the candidate ineligible. The compiler validates and names offers deterministically and pins the resulting configuration through the existing scheduler. Operators retain responsibility for payload normalization, capability assessment and actual consequences. This is a bounded bilateral reference contract (32 offers/operators), not yet a universal institutional workflow or multilateral negotiation system.

Added `merchant-encounter.mjs`, the first economic integration of this compiler. An exact configured offer binds buyer, seller or human representative, merchant, quantity, tender accounts and amount to the existing ledger's configuration. The requester sees the configured public terms and checks only their own tender balance; it does not inspect merchant stock, private acceptance, or delegated authority. The actual responder boundary obtains a read-only ledger checkout preview, distinguishes infeasible stock/tender from refusal and unavailable authority, and retains bounded capability evidence and causal IDs. The responder still chooses independently through the generic ranker. After successful delivery the provider revalidates capability and commits the existing merchant checkout, which owns the stock transfer, tender postings, custody and delegation checks. Institutional receipts accrue to the organization, not its representative. No independent inventory, money, or institutional agency authority was introduced.

Added `encounter-exchange-evidence.mjs` to validate the exact contact, selected request, selected response, parties, provider, payload, delivery (where modeled), chronology and causal predecessors at an explicit journal boundary. Merchant checkout optionally records this link, pins the selected purchase terms, and reconstructs the proof on economic ledger replay. In this immediate-fulfillment reference the response must immediately precede checkout, preventing reuse after a committed occurrence. A removed causal link or changed purchase quantity/amount is rejected during replay. Ordinary non-encounter ledger checkout remains supported. Capability failure never commits a checkout on this path. A successful fixture checkout feeds the existing persistent need projection; a later encounter sees the changed need, and an unavailable stock attempt does not reduce it. The fixture uses the known exact buyer's participant role; this is not a general outcome-sensitive feedback rule for arbitrary legacy checkout attempts or arbitrary party ordering.

Reference limits: merchant offers are explicitly enumerated for a bounded focus set (up to 256 provider offers); public terms and the seller's tender assessment are configured, not automatically discovered or learned. The assessment is separate from the actual responder motivation decision but is not yet a persistent subjective tender valuation. Current requester admission checks titled balance rather than guaranteeing possession, infrastructure, stock or settlement. The provider and ledger recheck these at the authoritative boundary. No automated assignment of economic opportunities across the population, negotiated price discovery, deferred delivery, or additional service domains yet. The next increment should combine multiple domains on a common geographic/demographic scenario, introduce reusable offer discovery over compressed roles and actual local conditions, and retain explicit authority boundaries.

Verification at `17326350ab3c65a36217523c66451454f908d8d7`: **93/93 selected actual-module test bodies passed in adapted V8**: seven societal domain/merchant integration tests, all 62 settlement tests, eleven bilateral encounter exchange tests, eight persistent encounter tests and five registered opportunity tests. Includes real ledger money and stock conservation, independent consent, competing burdens, unaffordable requests, stock failure, authorized organizational deposit receipts and revocation, checkpoint continuation, replay causal integrity, and rejection of altered terms. The organizational fixture was corrected to use the existing scoped organizational deposit claim instead of unsupported organization-held physical cash. Historical condition inspection was corrected to use an explicit current event boundary. Exact unchanged dependency sources were collected in unreferenced scratch bundle `b875c9a3c34ce32db344507b4c14c61820abc998`; the changed merchant provider, economic ledger and societal tests were fetched at the verified candidate before execution. No remote CI or native Node execution claimed. Full economy/engine acceptance, realistic geographic integration and production-scale performance remain outstanding.

Local:
```sh
node --test historical-simulator/societal-domain.test.mjs historical-simulator/settlement.test.mjs historical-simulator/encounter-exchange.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/registered-opportunities.test.mjs
```


### Integrated municipal societal pilot v1

Added `societal-geographic-pilot.mjs` and its regression suite. `prepareSocietalGeography(raw, city)` selects an observed demographic municipality from the existing versioned geographic dataset, preserves its exact population and demographic controls, explicitly isolates the municipal boundary (no intercity imports/flows), and uses the existing weekly geographic refinement. It extends the first retail site's visitor window by one tick and repeats it daily to provide a full co-occupancy interval. This is an explicitly synthetic schedule variant, not a new measured retail pattern. The Turlock test uses the repository's actual 2020 geographic JSON: 72,740 inhabitants, 54,702 adults, 24,163 occupied households, and 1,979 group-quarters residents. This is a reference-date integration exercise, not a claim that 2020 figures are the project's eventual historical temporal anchor.

The pilot wraps the existing geographic scenario registry rather than replacing its population, movement, lifecycle, local production, work/school/recreation schedules, or historical archive. Focus identities are deterministically selected from compressed retail visitor and staff assignments, intersected with the existing household-derived adult ranges and initial eligible states. The visitor is selected outside the two modeled occupational cohorts to avoid an intentionally conflicting work shift. No independent roster or actor teleportation. The exact focus customer and representative must arrive through the ordinary geographic scheduler and share a full contextual contact interval. The household identities remain the same throughout travel and checkpoint continuation. The rest of the municipality continues its existing macro-first activity simulation; this increment does not automatically extend individual societal choices to all residents.

One merchant and one availability-report provider share the same societal domain compiler, perception boundary, persistent personal pressure projection, opportunity registry, and individual choice ranker. The merchant uses finite separately identified supply lots and actual deposit claims in the existing economic ledger, with scoped organizational authority held by the actual retail representative. The synthetic supply lots are not the geographic nutrition stock, and checkout allocates them to a buyer collection slot, not a delivered household pantry. The report provider uses local observations of those same supply lots through the existing experience ledger, not an omniscient source. The representative observes stock only while locally present, on the configured visitor-arrival tick. The buyer chooses between acquisition and information based on its persistent supplies/information pressures and forecast expense burden; fulfillment feeds back through actual committed occurrences. The exact buyer role is derived from ordinal ordering for the purchase feedback binding, and report relief uses the listener role. The synthetic focus economy begins with 2,000 cents and two supply lots; unit price is 500 cents, not an empirically calibrated price. Seller motivation, tender assessment, channel properties and focus offers remain explicit reference inputs. No COGR dependency.

The ordinary run has a purchase at tick 19 and an information request at tick 43. The first purchase transfers one lot to collection and 500 cents to the organization; at tick 43 the supply pressure has recovered to 240,000 micro-ratio units while information pressure is stronger. The sourced report correctly states that two lots are no longer available; its observation is causally linked to the first purchase, and the second request links to the purchase via the persistent pressure anchor. The counterfactual run forks the identical settled tick-17 prefix. Payment infrastructure alone becomes unavailable at tick 18, then available at tick 20. No other scripted consequence is supplied. The tick-19 request reaches the actual responder, but ledger preview reports infrastructure unavailability and cites the outage. No stock or money is transferred and unmet need persists. At tick 43 the buyer instead selects another purchase, which settles and cites restoration of the payment infrastructure. This demonstrates cross-domain competition and a divergent decision sequence emerging from a shared persistent history. Both branches conserve population, money and supply lots. The report is not fabricated in the outage branch. This is an isolated causal comparison, not a statistically calibrated citywide response or a claim of spontaneous large-scale economic reorganization.

`makeSocietalGeographicRegistry(data)` pins the geographic configuration and rebinds the original geographic scheduler plus societal operators on restore/fork. `startSocietalGeographic(data)` defaults to stages at 17, 19 and 43 model ticks. `createSocietalGeographicInspector(world,data)` exposes an independent read-only, incrementally synchronized projection, exact focus households, account balances, stock, payment condition, information expectation, and persistent pressures. Bounded reads return incomplete status/cursor and null pressures until synchronized; repeated reads advance the retained projection without changing world or scheduler history. The convenience `inspectSocietalGeographic` performs a single bounded inspection. The economic/experience/household read projections retain their existing synchronization semantics; the inspector's budget bounds persistent projection replay only, not total CPU work.

Verification at `2dc38e9770a30f5ffe176b587884985ccdbbe357`: **104/104 selected actual-module test bodies passed in adapted V8**: four new municipal societal pilot cases, seven geographic-world cases (including actual statewide Census JSON), seven societal-domain/merchant cases, 62 settlement cases, eleven bilateral exchange cases, eight persistent encounter cases, five registered opportunity cases. New tests cover observed controls and inferred household membership, actual scheduled arrival of both actors, cross-domain selection, local observation causality, ordinary/outage divergence, conservation, exact common-prefix preservation, settlement and information feedback, interrupted and settled checkpoint continuation, and incremental nonmutating inspection. The adapted runner initially executed a geographic test before its module-level helper was initialized; deferring test bodies until module loading completed eliminated the harness-only failure. No production change was required for that issue. Unchanged sources retrieved through scratch verification bundles `cabb8ea70a04444b1074fda7b190997e621120ef` and `82e64aa6c095f38ccc41f9b05aa2d8f86b89d28d` (unreferenced, not branch history); updated modules and tests retrieved at candidate. The file reader adapter supplied the actual repository JSON. No remote CI or native Node integration run claimed.

Local:
```sh
node --test historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/geographic-world.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/settlement.test.mjs historical-simulator/encounter-exchange.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/registered-opportunities.test.mjs
```

Next: generalize bounded societal offer discovery from compressed occupancy/role cohorts, avoiding per-actor explicit offer enumeration or independent conflicting allocations across providers. Expand the municipal pilot to multiple household/worker focus cohorts and interacting providers, including actual acquisition delivery, employment and alternative payment opportunities. Gradually bind motivations and capabilities to observed conditions, actual holdings/obligations and contextual opportunity knowledge, preserving deterministic retrospective evidence. Compare ordinary and disrupted scenarios under increasing population/detail/work budgets. Native integration, full H6 acceptance and production performance remain open.


### Compressed cohort discovery and shared contextual allocation v1

Added optional `sharedAllocation: {id,maxPairs}` to `installSpatialEncounters` for up to 256 contextual channels. Channels registered under the same scheduler and sharing a region and closing tick draw from one finite pair budget and one compressed union of already allocated participants. A later channel subtracts those participants from both eligible role sets before matching. Exposure still derives from gross continuously co-located occupancy, not the artificially reduced population remaining after allocation. Events retain the shared pool and scheduler IDs, remaining budget before selection, available role counts and previous allocation events as causal links. This prevents duplicate participants across those channels while keeping rank pairing compressed. No per-person candidate graph. The reference allocation order is the existing deterministic scheduler priority/key order; it is not a globally optimal or unbiased matching algorithm. It does not exclude overlapping windows with different closing ticks, different regions, or independent scheduler pools. Legacy samplers and unpooled contextual sites are unchanged. A pool exhausted at a sample boundary closes that channel's window normally without inventing an encounter or refusal.

The scheduler checkpoints the allocation event IDs, not a second expanded identity roster. Restore reconstructs the used ranges and checks the original event sequence, budget, disjointness and causal links. It also verifies completeness against the authoritative current-tick journal suffix in pages of 128, rejecting a checkpoint that omits a committed current-tick allocation. This restore scan is proportional to the current tick's journal suffix; no fixed total CPU bound is claimed. The event replay budget of each sampler and the pair allocation budget are distinct.

Added `encounter-cohorts.mjs`, which discovers exact request initiators directly from compressed contextual contact participant ranges. Profiles identify a recorded role and its group. Explicit actor policies override cohort policy, including explicit no-request policy. The selected initiator count is bounded by `cohortBudget` (default 64, maximum 4096) **per contact event**, independent of the number of represented pairs. Selection uses deterministic rank windows via the existing stratified selector, not an IID sample or probability-calibrated inference. Only selected ranks are materialized; the remaining contacts are neither denied requests nor inferred refusals. The bilateral exchange scheduler checks live role membership again at execution, records the applicable cohort and group event anchor in decision evidence, and resolves the responder from the recorded counterpart rather than a roster scan. Cohort perception profiles can also be supplied to the existing contextual awareness adapter; explicit person profiles continue to take precedence. The cohort pressure and perception defaults are authored reference values, not inferred persistent psychology. Existing explicit actor/persistent bindings remain supported, but population-wide compressed persistent bindings are not yet implemented. The exact request limit applies to cohort initiations, not all explicit actors, responses, providers, or total simulation work.

A domain operator can optionally expose `resolveRequest` to transform a public template into exact request payload/causal inputs from the contemporaneous contact and requester-owned context. It is called before request admission; the existing mutation guard checks world revision. Resolved admitted candidate payloads and source IDs are retained in request evidence. The selected payload is passed unchanged through the response boundary and recorded in both decision bindings; no second resolution against changed circumstances. Existing static operators continue to use their configured payload. Actual response capability and effect admission remain the responsibility of the existing authority-owning provider. Operators are trusted code and must not leak counterpart-private data through public request resolution. The new generic resolution tests use a synthetic reference service; the production merchant provider still uses explicit configured offers. No new ledger or independent agency system was introduced.

Verification at `1739f96f4104bd00f50456209eac5b062b4c860c`: **111/111 selected actual-module test bodies passed in adapted V8**: seven new cohort/allocator tests, seven contextual encounter tests, four integrated municipal pilot tests, seven societal domain/merchant tests, all 62 settlement tests, eleven bilateral exchange tests, eight persistent encounter tests and five registered opportunity tests. The trillion-member cohort test uses three populations of one trillion human identities each, with 500 billion first-channel and 250 billion second-channel pairs in disjoint compressed participant ranges. Only three selected initiators are materialized by the discovery helper. This establishes compressed cardinality and correctness, not a production-scale timing benchmark. Smaller cases verify exact dynamic binding for multiple distinct requesters, shared caps, zero-budget semantics, explicit policy precedence, current membership loss after contact, checkpoint continuation and omitted allocation rejection. Earlier shared-allocation and discovery candidate run passed 109 selected tests before the two additional integrity cases. Exact unchanged dependency sources were retrieved from previous unreferenced verification bundles `cabb8ea70a04444b1074fda7b190997e621120ef` and `82e64aa6c095f38ccc41f9b05aa2d8f86b89d28d`; changed modules and tests were fetched at the verified candidate. No native Node run, remote CI, production performance measurement or full H6 acceptance claimed.

Local:
```sh
node --test historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/settlement.test.mjs historical-simulator/encounter-exchange.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/registered-opportunities.test.mjs
```

Next: replace fixed cohort pressures with compressed persistent scope bindings, and extend real merchant/household opportunities to dynamically resolve owned accounts and collection slots, public terms, and existing grants without per-pair offer enumeration. Exercise multiple cohorts and providers in the municipal pilot with explicit exact-work budgets, finite stock and tender competition, and meaningful alternative choices. Preserve the distinction between unexpanded modeled contacts and actual individual decisions. Further work on allocation fairness and global cross-channel scheduling should be driven by measured behavior rather than an assumption that pair cardinality alone guarantees performance.


### Compressed persistent encounter cohort bindings v1

Extended `createPersistentEncounterBindings(world,{state,actors=[],scopes=[],syncBudget})` with immutable compressed scope mappings. Each scope supplies disjoint ordinal ranges and named field mappings into the existing PersistentModelState profile. Up to 64 scope definitions and 10,000 input intervals are accepted; mappings are checked against the authoritative baseline model scope, units and ratio bounds. Ranges are sorted, overlaps rejected, and adjacent identical mappings merged deterministically. Exact ordinal lookup uses binary search; an explicit actor mapping overrides the entire matching scope mapping, not individual keys. No per-citizen state or new psychological authority is created. Existing explicit-only configuration shape remains unchanged. The normalized mapping intervals are pinned in the scheduler configuration. The exposed names and stats describe binding configuration, not a population roster or number of independently simulated agents.

Cohort exchange profiles may now specify `pressureFields` alongside nonoverlapping static pressures, mirroring the existing explicit actor path. Installation validates requested field names against the binding configuration; live admission checks exact coverage after resolving the actor from the contextual contact. Group membership and immutable model scope are distinct. A newly admitted role member outside the bound model scope receives a `reference.encounter-binding-blocked` assessment with missing field names and applicable contact/group/request causes, rather than fabricated zero pressure or a modeled refusal. Reads use the same bounded explicit synchronization, exact current revision and time, and original event anchors as the previous persistent reader. Missing pressure observations from an otherwise admitted binding fail closed. The existing attention/visibility and responder minimum paths automatically use compressed scope mappings through the same reader. Unbound perception fields retain the existing configured-profile fallback; unbound private capability minima fail closed. The requester never reads responder-private motivational or capacity values.

The reference test represents two trillion identities with two mapping intervals and no explicit actor bindings or initial anchor rows. A single compressed activity changes need for half a trillion citizens in one anchor segment; exact reads on affected and unaffected identities return different values and causal predecessors. The ordinary cohort discovery path materializes three exact requester evaluations from this scale fixture. Smaller integration cases establish distinct prior satisfaction, exhaustion, and responder injury, then verify independent request selection, blocked awareness, unavailable capability, actual fulfillment, subsequent reduced need and historical reconstruction. The other cohort members' states are not broadcast or changed by an exact fulfillment. Explicit mapping precedence, adjacent-scope canonicalization, invalid overlap/scope/field rejection, missing-coverage assessment, bounded replay, and exact checkpoint parity are verified. These are synthetic pressure and capability operators, not empirically calibrated psychological distributions or automatic individual life generation. Scope is fixed at baseline and does not automatically expand to newly created identities. Range fragmentation and journal replay work remain dependent on actual history; no constant-cost guarantee or production performance benchmark is claimed.

Verification at `6e417956194d9bafb703778f049edc6fb5ad5271`: **116/116 selected actual-module test bodies passed in adapted V8**. Focused run: five new persistent cohort tests, seven cohort allocation tests, seven contextual contact tests, eight existing persistent encounter tests and eleven bilateral exchange tests (38/38). Integration run: four municipal pilot tests, seven societal domain tests, all 62 settlement tests and five registered opportunity tests (78/78). The initial combined connector/runner invocation failed at the tool layer; splitting the verification into these two groups completed successfully without modifying the candidate. The unchanged dependency sources came from scratch bundles `cabb8ea70a04444b1074fda7b190997e621120ef` and `82e64aa6c095f38ccc41f9b05aa2d8f86b89d28d`, with updated modules and relevant tests fetched at candidate. Native Node execution, remote CI, full H6 acceptance and production performance remain unverified.

Local:
```sh
node --test historical-simulator/encounter-persistent-cohorts.test.mjs historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-exchange.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/settlement.test.mjs historical-simulator/registered-opportunities.test.mjs
```

Next: connect dynamic economic opportunities to actual owner-derived accounts, public terms, collection slots and human delegated authority using existing domain ledgers. Then expand municipal integration from a fixed focus pair to multiple compressed household/worker cohorts with finite competing stock, tender and alternative opportunities. Maintain bounded exact decisions, avoid per-pair preconfiguration and preserve historical reconstruction. Calibrated baseline heterogeneity and live scope extension are separate subsequent improvements.


### Dynamic merchant acquisition templates v1

`merchantCheckoutProvider` now accepts `templates` alongside the existing exact `offers`. Each template defines a merchant, quantity, tender unit, receipt account and reference acceptance assessment, optionally a sale grant, terminal and historical payment method. It contains no buyer, seller, source account, credential or per-pair transaction. The public template is selected through the existing societal-domain compiler and resolved against an exact contact only when its requester is evaluated. The authoritative merchant quote determines the amount; the existing merchant collection binding supplies the collection stock and any configured delivery route. Exact personal accounts, including applicable virtual pool accounts exposed by the existing ledger, are discovered through `citizenAssets`. A reconstructed index of explicit personal accounts avoids scanning all explicit accounts or materialized pool deviations for each requester; the existing pool lookup still visits configured pools. Credential and collection indexes are built from the immutable existing settlement configuration. Selection uses deterministic account and credential order, not a calibrated tender preference or optimization model.

Discovery requires personally titled, authorized, affordable tender and sufficient cash or credential possession according to the existing custody authority. It also excludes payment methods outside their public introduction/withdrawal dates. The reference adapter assumes the requester knows its own balance and possession. Discovery does not inspect merchant stock, the responder's current grant membership, receipt signing authorization, acceptance policy or terminal condition. A public template can therefore generate a request that cannot be fulfilled. At response the exact counterpart is checked against the existing individual merchant owner or organizational sale authorization, acceptance policy and receipt signer. Current infrastructure, method deployment/enrollment, custody, available stock, and payment are checked by existing ledger preview; independent responder motivation and consent still apply. The v1 dynamic adapter supports threshold tender assessments, not the ledger's whole-offer motivational assessment mode; missing or unsupported seller bindings produce unavailable capability rather than a fabricated refusal. The grant is a configured role-specific authorization route, not an inferred private authority grant.

The selected payload pins exact buyer, counterpart, amount, source and receipt accounts, credential, grant, rail, collection stock and configured delivery route. Response and fulfillment retain the selected binding; they do not resolve a different account or rail if the original becomes unavailable. Economic replay checks the pinned collection/route when supplied in addition to the existing exact exchange-term proof and authoritative settlement replay. No parallel money, stock, ownership or authorization authority. Acquisition allocates goods to collection stock only, not automatic delivery or consumption. A household-linked delivery route can be pinned where already configured, but household membership, shared expenditure authorization, provisioning targets and actual delivery scheduling still need integration with existing household provisioning operators. No claim of unrestricted household-titled tender support: reference settlement restricts tender ownership to personal assets or scoped organizational claims. Merchant collection slots, receipt accounts, credentials and historical rail configurations remain explicit authority inputs; this removes pairwise offer enumeration, not all per-identity bindings. The municipal reference fixture still has one focus pair and its new provider configuration is not an automatic migration of old scheduler checkpoints.

Converted the Turlock municipal pilot to one public purchase template; no explicit buyer/seller offer is configured. Both existing ordinary and payment-outage branches retain the original behavioral sequence, conservation and checkpoint parity. A separate four-person cohort test exercises two distinct exact buyers, two workers, distinct personal accounts and credentials, independently authorized human sellers and one finite shared lot. Both requests resolve from one template; only one settles and the second observes stock exhaustion at the responder boundary. Additional cases cover physical/claim tender, missing possession despite balance/title, authority loss after request, unavailable stock, pinned collection replay and interrupted checkpoint continuation.

Verification at `5332a369aefd0f70ce736f649ab96686cce1210f`: **121/121 selected actual-source test bodies passed in adapted V8**: 12 societal domain/merchant, 62 settlement, four geographic integration, five registered opportunity, five persistent cohort, seven cohort allocation, seven contextual encounter, eight persistent encounter and eleven bilateral exchange tests. Compared the 83 scratch bundle file contents against candidate Git blob SHA-1 values; all nine mismatched files were replaced with candidate sources, and four additional current encounter cohort modules/tests were retrieved. The earlier 120-test run used an older geographic test file; the final 121-test run explicitly refreshed that file and passed all four municipal tests. Native Node v22.16.0 is available but direct Git checkout remains blocked by DNS. No remote CI used; no native test harness, full economic regression, full H6 acceptance or production performance measurement claimed. An attempted wider combined regression invocation exceeded the connector tool-call limit before execution.

Local:
```sh
node --test historical-simulator/societal-domain.test.mjs historical-simulator/settlement.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/registered-opportunities.test.mjs historical-simulator/encounter-persistent-cohorts.test.mjs historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-exchange.test.mjs
```

Next: integrate dynamic household provisioning and delivery using existing membership, provisioning and journey authorities, then broaden the municipal scenario to multiple population-derived household and employee cohorts/providers with finite supply, earnings, competing acquisition choices and infrastructure disruptions. Add direct era/rail preference and enrollment tests, account/pool discovery cost measurements and broader economic regressions. Preserve distinct ownership, possession, known opportunities, actual capability and fulfillment.


### Household provisioning through encounter acquisition v1

The dynamic merchant provider accepts optional `households` (the existing world-bound HouseholdIndex), `householdDestinations` (up to 4096 explicit household/unit-to-stock bindings), and a template-level `provisioning: {requirements,policy}`. Household identity and destination are separate authored bindings. Each selected requester is resolved to their actual current household and must be an adult member; the configured collection route must terminate at that household's bound stock and match the resource unit and carrying capacity. No buyer-seller pairs or separate household membership authority are constructed. The household binding identifies the intended beneficiary, not a household-titled payment account or legal expenditure mandate.

The existing `planHouseholdPurchase` derives the live target from current household members and configured age/state requirements, counts already purchased stock along the route and applicable shared-final reserves, and exposes the shortage without previewing seller stock or private capability. The existing `evaluatePurchaseIntent` evaluates the buyer's goods and personal tender reserve projections using the configured motivation policy. The quantity must fit the unresolved shortage and carrying capacity. Dynamic request discovery retains the normalized purchase intent, household snapshot, requirements and target along with exact tender, merchant and collection/delivery terms. Membership and reserve stock causal anchors enter request/response evidence. The existing exchange ranker chooses among admitted alternatives, then the responder makes its independent decision. At the responder boundary the current household intent is recomputed; missing membership, changed snapshot, insufficient remaining need or ineligible motivation blocks capability rather than substituting a different intent. This conservative snapshot comparison includes current member locations, not just household membership. Existing ledger preview rechecks actual economic feasibility. The checkout carries the pinned intent, and the ledger checks its exact equality against the exchange proof on live execution and historical replay, in addition to its existing target arithmetic, membership predecessor, authoritative stock, tender and settlement checks. The ledger does not independently reconstruct the entire historical household roster; that live membership validation is owned by the HouseholdIndex-backed provider. Non-provisioning templates and legacy direct purchase paths retain their behavior.

`installProvisioningJourneys` now accepts an optional positive `encounterWaitTicks` on a journey. With this flag, the journey can be installed without a direct offer callback: it travels and waits at the configured merchant, never calls the direct purchase selection/checkout path, then returns along the existing delivery route, carrying only actually purchased stock. If an encounter has already produced cargo before the arrival activation runs, the journey can return without the additional wait. The wait is included in the existing activity commitment/competition duration forecast. The journey itself does not generate, guarantee or simulate a successful contact or sale. Existing contextual contacts and bilateral decisions must be separately installed. Route failures defer carrying and do not teleport resources. Existing consumption uses only stock physically present at its household destination. Subsequent departure checks observe actual consumption and already purchased outstanding goods. This forms a recurring reserve-driven household economic loop, not a new persistent psychological projection. The reference fixture uses a static encounter pressure and explicit awareness; provisioning need and tender tradeoff are derived live from existing resource and motivation operators. 

The reference integration retains the existing detailed household/route schedule, configured departure tender account, and finite exact checkout alternatives. Encounter template quantity limits are separately configured; the journey's legacy direct-offer maxQuantity is not a global restriction on independent encounter purchases. A blocked route with no remaining activity commitment or an externally relocated buyer may still require recovery using the existing journey/navigation authorities; no generalized rerouting or household reassignment is claimed. Existing shared-final reserves are same-buyer across merchants, not a general cross-adult household stock arbitration mechanism. Destination bindings, merchant collection routes, journey plans, requirements and consumption bindings remain authored and bounded. Shared expenditure rights, household-level competing adult shoppers, pooled delivery, automatic route discovery and broader municipal cohorts remain next steps. Reserve observation work scales with the bound routes and causal evidence limits; no production throughput measurement or universal population expansion is claimed.

Four added integrated tests exercise: (1) recurring two-member household provisioning through actual contextual encounters, independent consent, checkout, delivery, consumption, subsequent replenishment and eventual finite-stock shortfall, with deterministic checkpoint continuation; (2) household departure between a selected purchase request and response, which prevents settlement; (3) a road outage after purchase, during which the goods remain upstream, the household records a shortfall and consumes nothing, then actual reopening/delivery enables later consumption, including purchase-to-delivery-to-consumption causal links and checkpoint parity; (4) historical rejection of a substituted household purchase policy despite unchanged price and quantity. The reference simulation consumes exactly three purchased lots and preserves tender and resource balances. The previous single-pair municipal pilot remains unchanged in scope and passes its four tests.

Verification at `f0bc039fa7365caea6e58c2ab2ed4f9fe911f97c`: **125/125 selected actual-source test bodies passed in adapted V8**, split into 87 economic/integration tests (66 settlement, 12 societal domain, four municipal and five registered opportunity) and 38 encounter tests (five persistent cohort, seven cohort allocation, seven contextual encounter, eight persistent encounter and eleven bilateral exchange). Used previously hash-checked scratch dependency bundles with changed modules/tests and earlier mismatched dependencies refreshed from candidate. The first candidate run failed two new tests because the fixture omitted the required explicit awareness field; corrected fixture then passed. Native Node v22.16.0 available; direct Git ls-remote failed with DNS resolution error during this increment. No remote CI, native full test harness, broader economic/navigation acceptance or production benchmarking claimed.

Local:
```sh
node --test historical-simulator/settlement.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/registered-opportunities.test.mjs historical-simulator/encounter-persistent-cohorts.test.mjs historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-exchange.test.mjs
```

Next: integrate household-wide reserve accounting and competing adult acquisition responsibilities without per-pair offers, then broaden the geographic pilot to multiple actual household and worker cohorts/providers. Connect employment, settlement, replenishment and alternative acquisition opportunities; model infrastructure disruption with independently motivated adaptations and causal feedback. Retain bounded detail budgets and existing authority ownership.


### Shared household reserves across independently acting adults v1

Added an opt-in `delivery.household: {home,index}` binding to merchant collection routes. It requires `sharedFinal: true`. Routes for the same household and resource unit must terminate at the same final stock; routes with different household identities or legacy same-buyer-only shared finals cannot alias that destination. All upstream stocks remain exclusive to their exact collection routes. The normalized configuration caps each household/unit group at 47 upstream stock references plus the one destination (48 total), allowing exact stock causal anchors to fit the existing encounter evidence budget. This is a reference detail bound, not a demographic or population bound. Legacy routes and shared-final same-buyer semantics remain unchanged.

EconomicLedger reconstructs an immutable household/unit route index from normalized settlement configuration. Reserve calculations visit only the relevant household's configured routes, include each upstream stock once and the destination once, and retain the current route as the suffix for existing provisioning and delivery contracts. The ledger's existing resource history supplies both live and historical stock values and their causal predecessors. No extra inventory ledger, household-owned tender, or autonomous household decision authority was introduced. The checkout for a household-bound route requires matching provisioning intent, which the existing intent and exchange replay logic validates; the live encounter provider also checks current adult membership and matching configured destination. As previously, a trusted direct caller can supply the provisioning snapshot and the ledger does not independently reconstruct historical household membership. Static encounter offers without provisioning and non-provisioning dynamic templates cannot purchase into these opt-in routes. Purchased goods remain tied to their own exact buyer's route even when counted as outstanding for the household; membership changes do not automatically reassign cargo, ownership or delivery obligations.

Household provisioning uses the aggregated available reserve for shortage and motivational evaluation while retaining routeOutstanding for the individual shopper's own cargo recovery. Multiple adults may have independently scheduled journeys to the same household destination when their household/requirements/destination signatures match and the routes explicitly declare the household binding. A shopper with no own outstanding cargo does not travel merely to retrieve another shopper's goods. Existing same-person activity competition rules and distinct-person agency remain intact. In simultaneous contacts, both people may decide to request a purchase before either checkout. The first settlement changes the authoritative reserve; subsequent capability evaluation recomputes the shortage, blocks now-unnecessary acquisition, and includes the first sale as a causal predecessor. No assumed shared budget or financial transfer is performed. Ordering follows the existing deterministic scheduler, not a fair auction or priority inferred from psychological preference. This reference adapter assumes contemporaneous access to shared reserve information; delayed communications, differing household beliefs, voluntary task delegation, consent to shared expenditure and actual coordination conversations are not yet modeled. Independently planned journeys can therefore be redundant even though redundant checkout against the current target is prevented.

Four new integration tests establish (1) two independent adult cohort shoppers, each with their own account/credential and separate seller, competing for the same two-lot household shortage, resulting in one settlement and one reserve-blocked response, causal predecessor evidence, distinct cargo authority, and replay rejection when reserve evidence is removed; (2) rejection of conflicting destination identities, mixed legacy/household aliases and checkout without provisioning intent; (3) simultaneous independent household shopping journeys, exact checkpoint continuation mid-journey, one purchase and two lots delivered to the common pantry; (4) purchases from two separate merchants with different adult buyers, preventing excess acquisition and counting the shared pantry once after arrival. No new municipal pilot population expansion in this increment.

Verification at `75642db66c21a6aecef167da9eb1adcfc3a7e94d`: **129/129 selected actual-source test bodies passed in adapted V8**. Economic/integration group: 70 settlement, 12 societal domain, four municipal, five registered opportunity (91/91). Encounter group: five persistent cohort, seven cohort allocation, seven contextual encounter, eight persistent encounter, eleven bilateral exchange (38/38). The unchanged dependencies were retrieved from the previously hash-checked verification bundles; changed and previously mismatched modules/tests were refreshed from the candidate. Node v22.16.0 is available, but direct Git ls-remote again fails to resolve github.com in the execution container. No remote CI, native Node test harness, broader economic/navigation acceptance or production performance measurements claimed.

Local:
```sh
node --test historical-simulator/settlement.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/registered-opportunities.test.mjs historical-simulator/encounter-persistent-cohorts.test.mjs historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-exchange.test.mjs
```

Next: expand the municipal reference scenario from the single focus pair to bounded cohorts of population-derived households and workers, with distinct persistent need/wealth distributions, household destinations and route bindings, finite merchant inventories, alternative acquisition opportunities and paid employment. Preserve shared-reserve truth versus agent-known information and independent authority. Introduce voluntary delegation/coordination and realistic information propagation through the existing interpersonal/epistemic operators rather than a household controller. Integrate procurement and payroll cash flow so successful retail transactions can enable subsequent decisions by other people; test infrastructure disruption, shortfalls and deterministic fork/checkpoint behavior.


### Historical grounding, replaceable causal models and economic valuation

Agreed architectural invariants (apply across domains, not just the economy):

1. Historical observations constrain plausible distributions and calibrate mechanisms; they do not dictate individual behavior or represent universally agreed asset values.
2. Abstract models preserve relevant causal dependencies across LODs. Prefer explicit or abstract causal simulation, then empirically calibrated residual forces, then direct historical correction only if necessary. Known initial conditions and independently sourced causal events are distinct from outcome-targeting corrections.
3. Empirical corrections must be explicit, bounded, attributable and revocable, preferably affecting uncertain causal parameters rather than realized outcomes. No retrospective alteration of committed transactions or conservation bypass. Track targets, uncertainty, unresolved causes, correction magnitude and applicability.
4. Historical applicability depends on causal dependencies, geography, domain and time rather than a global chronological switch or numerical divergence alone. A counterfactual event can invalidate the relevant historical reference while leaving unrelated references applicable. Suspend invalid corrections; never use future realized outcomes as live actor knowledge.
5. The simulated objective world remains authoritative after divergence. Preserve deterministic refinement and causal consistency; never force divergent results back toward actual history.
6. Historical references, objective state, actor-specific estimation, and subjective valuation are separate. An engine-known price or balance is not necessarily an actor-known fact, and valuation is not objective market price.
7. Historical acceptance should measure outcome fidelity and causal robustness. Prefer offline calibration of plausible parameter distributions and held-out time/geography validation; measure uncorrected and corrected runs separately. Causal attribution should acknowledge nonlinear interactions and uncertainty. Reference targets can initialize historical state and priors without enforcing subsequent outcomes.
8. Simulation mechanisms should eventually be independently replaceable and parameterized at scenario configuration time, with meaningful typed input/output bindings across domains and LODs. Mathematical operators and physical/virtual simulations should share contracts, not implementation. Preserve units, timing, ownership, resource conservation, deterministic execution, provenance and pinned model versions. Different domains may operate at different LODs. Substitution may govern future execution or compatible refinement, never rewrite committed history. The full registry, resolution policy, calibration framework and historical applicability mechanism are future work; keep today's evaluation functions pure, parameterized and versioned without prematurely building the general framework.

Economic principles: ownership, authorization, physical custody, accessibility and transferability are independent. Material household reserves do not confer rights to another person's financial assets; joint accounts and independently held credentials remain future work. USD is not an internal unit of motivational utility. Money, commodities and services may be valued through direct use, future exchange, obligations, production, protection, social or emotional uses. Exchange desirability is conditional on perceived feasible future uses; the loss of a payment rail is not itself proof of monetary devaluation. A stable historical economy should approximate observed relative prices, wages, expenditures and scarcity through causally grounded mechanisms, with empirical correction only where necessary. Alternative media of exchange can emerge as counterparties' expectations change. No fixed post-outbreak currency decay rule.

### Bounded prospective subjective valuation reference v1

Added `subjective-valuation.mjs` with `compileSubjectiveValuation({version:1,id,motivation,minimumGain})`. Reuses normalized motivation templates, ForceRegistry and force comparison policy; it is a read-only, actor-relative reference operator, independent of the world, money denominations and authoritative settlement. Input explicitly names the actor, subject, observation tick, planning horizon, perceived accessible holdings (exact BigInt per typed resource/tender unit or unknown), baseline typed force measurements, hypothetical outgoing/incoming bundles, prospective uses, and a bounded menu of portfolios. The baseline measurements are supplied for the planning horizon; the caller is responsible for deriving them without double counting already allocated benefits. Each prospective use specifies exact resource costs, delay until effect, finite joint outcomes with probabilities in basis points summing to 10,000, typed measurement deltas and optional evidence anchors. Delay is relative to valuation time; uses beyond the horizon are excluded. Distinct uses are modeled as independent conditional outcomes with additive effects in this reference operator; represent correlated uses as a single joint use. Uses in the same portfolio reserve costs concurrently, not serially financing later uses out of unrealized proceeds. No arbitrary universal asset price or currency-to-utility conversion exists.

The operator compares the best supplied affordable use portfolio before and after a hypothetical exchange; the implicit retain/no-use portfolio is always available for comparison. It sums exact resource costs before projection so the same note or can cannot simultaneously finance two mutually exclusive uses. Outgoing lots must be perceived available before the offer (incoming consideration does not manufacture outgoing inventory). It evaluates the nonlinear force model separately for each joint outcome and computes expected pressures, weighted scores and per-force worst pressure rather than applying the utility function to averaged resource quantities. Portfolios prefer compliance with hard pressure limits, then lower weighted expected pressure, then deterministic ID tie break. The existing tradeoff policy checks the relative expected force change (including unapproved adverse channel changes) and hard pressure limits; the latter also inspect worst-case candidate outcomes. The supplied minimum gain is an additional threshold. Valuation intentionally does not require the motivation template's immediate activation trigger: an appraisal can be requested even when no need presently triggers activity. It does not itself initiate action. Unknown applicable measurements or unknown holdings for otherwise plausible portfolios conservatively block the appraisal. Exact snapshot, candidate rows, effects, expected and worst pressures, reasons, model definition and caller-supplied evidence IDs are returned for diagnostic reproduction; these IDs are not independently authenticated by this pure operator. Bounds: 128 holding/lot rows, 64 uses, 64 explicit portfolios of up to eight distinct uses, eight outcomes per use, 256 joint outcomes per portfolio. These are reference evaluation work bounds, not world population limits.

This introduces a replaceable model contract and genuinely derived *conditional* valuations: a note's value can change when expected purchase opportunities, obligations or time horizon change, without assigning a decay rate to the note. Direct barter uses the same evaluator. It does not yet derive the use menu or probabilities from actual markets, learn individual expectations from transactions, generate offers, negotiate prices, endogenously simulate currency acceptance, model correlated opportunities automatically or enforce actual title/custody/rail feasibility. Individual observations, horizon baselines and prospective use distributions are trusted inputs, not independently reconstructed history. The portfolio menu is bounded/authored and may omit relevant uses; selection is optimal only over that menu. This is a prospective motivational comparison, not a market-clearing optimizer or universally comparable utility. The existing merchant/settlement path is unchanged; do not confuse a favorable appraisal with actual settlement or two-party assent.

Verification at `3d3977be52fc36663cc58cd0d258220e6738cba8`: **9/9 new actual-source test bodies passed in adapted V8** using freshly retrieved valuation, test, motivation, force and opportunity modules. Tests cover cash's prospective exchange utility varying with the same denomination, preservation of tender utility through obligations, no double-spending, currency-free barter and satiation, expected nonlinear pressures versus averaged quantities, unknown measurements and holdings, exact large quantities, determinism and no mutation, typed and probability validation, hard adverse-outcome limits, horizon filtering, snapshot reproducibility and independent bilateral cash-versus-barter appraisals. No native test execution or broader regression on this increment claimed; Node v22.16.0 is installed but direct Git checkout was retried and failed to resolve github.com. No remote CI. Prior 129/129 selected regression result remains the prior increment's evidence.

Local:
```sh
node --test historical-simulator/subjective-valuation.test.mjs
```

Next: generalized economic estimation over actual historical exchange offers/results and actor-specific observations/reports. Derive bounded prospective use menus, probabilities, delays and opportunity costs from known accessible resources, needs, capabilities, past observations, credible institutions and local expected counterparties, not global omniscience. Bind independent valuation snapshots to actual exchange requests/responses and settlement replay, then implement bounded offer discovery and bargaining (monetary, commodity, mixed, service and obligation consideration). Build a small closed multi-actor market where acceptance and prices emerge from repeated exchanges, observations and changes in available goods/obligations before introducing historical calibration and withheld validation. Extend joint ownership and credentials without loosening physical custody/authority; then expand the municipal economy.


### Actor-relative economic experience and estimation v1

Added `economic-experience.mjs`, `EconomicExperience` and `estimatedExchangeUse`. The operator is bound to an authoritative EconomicLedger and MacroWorld. The new read-only `EconomicLedger.verifyHistory()` synchronizes and validates economic events without scanning account totals. The experience projection verifies underlying settlement history before deriving observations from exact participating identities. It does not expose global balances, hidden acceptance assessments, or private failure diagnostics to actors. Direct participants are assumed to observe their own attempted exchange terms and whether it completed; future contextual communication and reception modeling should relax that assumption where necessary.

Reference topics are explicitly configured by region, directional give and receive units, exact received quantity and transaction kind (two-leg reciprocal spot exchange, or merchant checkout). Exact offered amounts remain distinct; success estimation for a proposed amount uses only matching observed attempts, not a universal price or arbitrary interpolation. Immediate settlement outcomes contribute a binary completion observation; refusal and infeasibility are deliberately not equated with proof that the tender itself lost value. Both may reduce the reference estimate of successfully completing that type of exchange. Deferred instruments and mixed bundles are excluded. Retail checkout observations represent allocation for collection, not delivery or consumption, and are buyer-side only. No physical ownership, custody, access, acceptance or infrastructure requirements are changed.

Per actor/topic caches retain a configurable 1–16 direct and 1–16 reported samples, with a maximum age. Reports require current eligible co-location, explicit source acquisition, original source and prior transmission causal anchors, freshness, bounded hops and deduplication. Original evidence weight is attenuated per hop according to a configurable report policy. A reported source cannot be amplified by recirculating it through a network; origin feedback and duplicate sources are rejected. Replay reconstructs reports from verified history and rejects substituted terms. This is a bounded reference information mechanism, not universal truth, relationship-dependent credibility, deception or automatic communication. The explicit actor and topic registries (4096 actors, 128 topics) bound this reference detail operator, not world population.

The estimator returns exact nominal price quartiles over successful observed exchanges (weighted nearest-rank observations), with source evidence; refused prices do not enter realized price samples. Missing price observations return null, not an invented price. Completion probability is a configurable beta-count prior plus direct and weighted reported observations of the exact offered terms. It is a replaceable reference estimation algorithm, not a causal explanation of market prices. Prior and estimator policy are returned alongside observations and causal evidence. A sparse or expired sample returns toward the specified prior, not toward actual current world truth. The caller must distinguish low evidence from high confidence; the initial prior is an authored assumption, not historical calibration. Different actors can retain incompatible estimates of the same opportunity. This model does not yet distinguish a failed transaction due to the actor's own circumstances from future counterparty availability, or learn generalizations over different quantities, prices, places and counterparties. Nor does it automatically generate unseen opportunities or infer a distribution of opportunity arrival times.

`estimatedExchangeUse` converts an actor-relative estimate into a prospective-use definition for `compileSubjectiveValuation`, retaining exact tender cost and contributing causal IDs. The caller supplies the hypothetical effect and delay; these are not learned or independently validated against delivery. Conditional success and failure outcomes use the reference estimate without changing denomination or applying currency depreciation. The valuation operator remains read-only, and no merchant or bilateral settlement acceptance path is replaced yet. The synthetic end-to-end test demonstrates a firsthand actor whose estimate falls from 66.66% after a successful trade to 16.66% following four failures, causing a proposed tender to fail the configured valuation minimum gain, while a recipient of an earlier sourced report retains 60% and still values the same tender. These are test outcomes given authored terms, refusals, prior, memory window and force policy, not emergent prices or calibrated real-world probabilities.

Verification at `9667dcbb8f21377086f81b7d5fa666c960188fef`: **144/144 selected actual-source test bodies passed in adapted V8**. Six economic experience, nine subjective valuation, 70 settlement (85), 12 societal domain, four municipal, five registered opportunities (21), five persistent cohort, seven cohort allocation, seven contextual encounter, eight persistent encounter and eleven bilateral exchange (38). New cases cover local/direct versus unknown terms, directional and exact-quantity distinctions, merchant allocation, failed rail attempts, separate nominal price and completion evidence, sourced multi-hop report propagation, deduplication, expiration, checkpoint replay and tamper rejection, learned tender appraisal and exact large nominal amounts. Previously hash-checked source bundles supplied unchanged dependencies, with changed and previously mismatched modules refreshed from the candidate. Direct native checkout was retried; Node v22.16.0 is available, but github.com fails DNS resolution in this container. No remote CI, native Node test harness, full H6 acceptance or performance measurements claimed.

Local:
```sh
node --test historical-simulator/economic-experience.test.mjs historical-simulator/subjective-valuation.test.mjs historical-simulator/settlement.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/registered-opportunities.test.mjs historical-simulator/encounter-persistent-cohorts.test.mjs historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-exchange.test.mjs
```

Next: generate bounded prospective use menus and offer candidates from actor-known opportunities, accessible assets, capability and obligation bindings, with independently evaluated complete outgoing/incoming bundles. Pin valuation and estimation snapshots to request/response evidence and authoritative replay, preserving both assent and physical feasibility. Introduce flexible bilateral offer construction and negotiation instead of configured acceptance ratings and static prices; then run a closed multi-actor market with actual repeated transactions and learned expectations. Generalize observations to encountered unexecuted quotes, differentiated failure causes where actually perceived, quantity/price/counterparty-conditioned estimates, services, mixed bundles and compressed cohort priors. Historical causal calibration, joint ownership/credentials and municipal expansion remain subsequent work.


### Bounded exchange construction and prospective settlement v1

Added `exchange-search.mjs` with `buildProspectiveContext`, `constructExchangeOffers`, `evaluateProposal`, and `composeValuedExchange`. The reference context builder combines explicitly supplied direct-use definitions with actor-specific estimated future exchanges, enforcing observation-time alignment. It constructs all nonempty subsets of a bounded menu of at most six uses (63 portfolios), retaining the existing joint outcome work budget of 256 per portfolio. Costs, outcomes, delays, perceived accessible holdings and typed force measurements remain explicit. This is portfolio construction from an authored opportunity menu, not automatic discovery of all usable objects, tasks, or future counterparties.

Offer construction takes known directional account/instrument/unit route bindings with integer minimum, maximum and step, and optional inclusion. It searches the bounded Cartesian product (default 64, maximum 128 combinations; at most eight routes), rejects bundles with reused accounts or absent reciprocal direction, and independently appraises the initiating actor's candidate terms. It never looks up the other person's holdings, motivations, assessments or hidden willingness to accept. Ranking is by the initiating individual's gain with deterministic proposal-ID tie breaking. Mixed consideration is supported; no global monetary conversion or common interpersonal utility score is introduced. The quantity lattice and declared opportunity routes are supplied by the caller, not learned bargaining limits or automatically discovered market terms. Search is a pure bounded operator, not an encounter scheduler or autonomous negotiation.

Added an opt-in `valuation` acceptance policy to settlement, mutually exclusive with the existing threshold and motivation policies. Reference prospective settlement is limited to immediate reciprocal exchanges between two individually titled parties with custody enabled and both participants configured with prospective policies. Both participants must supply actor-specific valuation snapshots and explicit boolean assent. Settlement reconstructs each person's total outgoing/incoming unit bundle from actual account bindings and checks it against the snapshot, including actor, lifecycle subject, tags and transaction tick. It recomputes the subjective appraisal from the pinned configured model; a positive valuation alone does not imply assent. Legacy threshold/motivation paths remain unchanged. Existing actual balances, physical custody, payment rails, era restrictions, exact account postings, co-location and participant checks remain authoritative. Refusals and infeasible attempts do not transfer assets. Prospective source event IDs (including use evidence) enter settlement causal links; unknown future anchors are rejected and replay checks the recomputed decisions and causal predecessors. The full input snapshots are pinned in the settlement offer and appraisal result, not independently authenticated observations: trusted callers still supply the measurements, perceived holdings and explicit assent. This does not prove that the sources support every subjective estimate, prevent stale same-tick beliefs, or replace the separate encounter request/response authority. Future integration must bind actual communicated offers, independent decision events and authenticated experience/context snapshots to these terms.

Four integration tests exercise: (1) buyer-only search of six candidates, a one-note refusal and two-note successful exchange with seller utility derived from a sourced prior transaction report, observed refusal/success and realized price, conservation, causal anchors, checkpoint replay and substituted-terms rejection; (2) explicit refusal and physical custody failure despite positive appraisals, and perceived lack of available tender; (3) mixed bundles, exact actor/time/terms and evidence admission; (4) bounded deterministic search, no input mutation and mutually exclusive use costs. The first scenario uses a fixture-directed second proposal; its price is an accepted generated alternative, not an autonomous equilibrium or independently selected counteroffer. The economic experience module currently learns only supported spot and merchant observations, not arbitrary mixed bundles.

Verification at `538e90568b20e6a40d78273156159cf640f0fd4d`: **148/148 selected actual-source test bodies passed in adapted V8**. Four exchange-search, six economic experience, nine subjective valuation and 70 settlement (89); 12 societal domain, four municipal and five registered opportunities (21); five persistent cohort, seven cohort allocation, seven contextual encounter, eight persistent encounter and eleven bilateral exchange (38). Previously verified dependency bundles were reused, with changed and previously mismatched sources refreshed from the candidate. Native Node integration remains unverified because the earlier direct GitHub checkout was blocked by DNS; no remote CI, full H6 acceptance, or production-scale performance claim.

Local:
```sh
node --test historical-simulator/exchange-search.test.mjs historical-simulator/economic-experience.test.mjs historical-simulator/subjective-valuation.test.mjs historical-simulator/settlement.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/registered-opportunities.test.mjs historical-simulator/encounter-persistent-cohorts.test.mjs historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-exchange.test.mjs
```

Next: independently scheduled proposal/response/counteroffer decisions through contextual encounters, with bounded negotiation rounds, opportunity cost of time, perceived terms, and explicit expiry; no initiating actor access to a counterpart's private search or valuation. Pin authenticated actor-relative observation inputs and actual assent decisions to the exact settlement terms and causal replay. Introduce actor-known discovery of usable assets/opportunities, adaptive search lattices, alternative pure barter and mixed consideration, then construct a finite closed market with repeated trade, independently chosen quantities, supply and obligations, and endogenous acceptance/substitution. Preserve the existing physical asset, custody and payment infrastructure contracts. Historical calibration and joint account authorization remain subsequent work.


### Independent bounded encounter negotiation v1

Added `negotiation.mjs` (`installNegotiation`), an opt-in spatial-encounter agency adapter that schedules an individual proposal, independent response/counteroffer, acceptance, refusal or abandonment. The reference implementation uses contemporaneous same-tick turns, a configurable two-to-eight-turn bound, and a configurable incremental motivational opportunity-cost threshold. Each turn obtains only its active actor's prospective context, known route bindings, and the previously communicated public proposal through a trusted read-only provider. It independently ranks bounded offers; previously proposed economic terms cannot be repeated within a negotiation. Counteroffers use the responding individual's own candidate routes with direction converted into the original exchange orientation. No private counterpart appraisal is passed into the provider. The active actor can accept an independently worthwhile offer or select a new eligible alternative; a round limit or absence of improving untried alternatives terminates bargaining. Initial awareness, current eligible co-location and directed outbound reception are required. A contact is not treated as a persistent conversation after its tick. Opportunity cost is a reference score threshold rather than elapsed-time simulation. Both participants are currently explicitly bound focus actors (up to 4096), with deterministic initiator selection when both are configured to initiate. Provider configuration, perception configuration, model definitions and negotiation parameters are pinned in scheduler checkpoints; pending turns are explicit activations referring to their predecessor event.

Extended the acceptance profile with optional `negotiationRequired: true` for prospective valuation actors. A required settlement must present the exact encounter and immediately preceding acceptance event via the settlement options. The ledger checks the alternating exact-person same-tick chain, predecessor links, communicated proposal/counteroffer/acceptance, replayed directed perception and historical condition evidence, both final appraisal snapshots and explicit assent, and exact agreed settlement legs. Negotiation events are causal predecessors of the settlement. The immediately preceding acceptance cannot be reused for a later settlement. Existing settlement checks independently evaluate final appraisal eligibility, title, custody, quantity, infrastructure, authorization and conservation. Legacy acceptance profiles remain compatible. The proof establishes the recorded decision chain and reproduces final appraisals and perception outputs from recorded inputs; it is not independent authentication of every subjective measurement, private provider observation, earlier appraisal optimum or perception-profile input. Same-tick changes to perceived holdings are not automatically incorporated into an earlier proposal; actual settlement feasibility still applies. Current co-location is rechecked on each live turn, but continuous contact between turns is not modeled. The provider remains a trusted configured adapter, not a general object-discovery system. Relationship-driven bargaining, delayed multi-tick negotiations, autonomous communication of market information and estimation from unexecuted offers remain future work. Refused/countered proposals are recorded negotiation history, not counted as settlement attempts or realized prices by the current economic estimator.

Four new integration tests in `exchange-search.test.mjs` cover autonomous one-note proposal/two-note counteroffer/acceptance and actual settlement, exact consent/causal replay, tamper and replayed-acceptance rejection, provider privacy boundary, a communication interruption with exact checkpoint continuation, round and opportunity-cost limits, and mixed commodity-plus-cash counteroffer. These synthetic fixtures are conditional demonstrations of independently selected terms under authored opportunity sets, not calibrated or equilibrium market results.

Verification at `0078a616e2236e55bb6b3eaae4f52bb76aedaa9c`: **152/152 selected actual-source test bodies passed in adapted V8**. Eight exchange search (four new), six economic experience, nine subjective valuation (23); 70 settlement; 12 societal domain, four municipal, five registered opportunities (21); five persistent cohort, seven cohort allocation, seven contextual encounter, eight persistent encounter, eleven bilateral exchange (38). An initial combined verification used older encounter modules from the scratch verification bundle and failed six household integration tests. Refreshing the encounter exchange, persistent, cohort, context and spatial modules at the candidate resolved all six; the entire 70-test settlement group then passed, and the new bargaining/experience/valuation group was also rerun with refreshed context/spatial sources. No production fixes were needed for that verification mismatch. Unchanged dependencies were reused from prior hash-checked source bundles; native Node full integration and scale acceptance remain outstanding due to the previously documented direct GitHub checkout DNS restriction. No remote CI was used.

Local:
```sh
node --test historical-simulator/exchange-search.test.mjs historical-simulator/economic-experience.test.mjs historical-simulator/subjective-valuation.test.mjs historical-simulator/settlement.test.mjs historical-simulator/societal-domain.test.mjs historical-simulator/societal-geographic-pilot.test.mjs historical-simulator/registered-opportunities.test.mjs historical-simulator/encounter-persistent-cohorts.test.mjs historical-simulator/encounter-cohorts.test.mjs historical-simulator/contextual-encounter.test.mjs historical-simulator/encounter-persistent.test.mjs historical-simulator/encounter-exchange.test.mjs
```

Next: broaden the reference adapter to a small closed multi-actor market with repeated contextual contacts, actor-local opportunity discovery and persistent need/asset state, finite supplies, meaningful direct-use/consumption and obligations, and independently generated monetary, commodity and mixed consideration. Learn from authenticated observed proposals and counteroffers separately from completed exchange prices; avoid treating refusals as globally known liquidity failures. Test deterministic checkpoint/fork behavior and comparative disruptions without directly forcing currency depreciation, supply replacement or price trends. Continue toward heterogeneous cohorts, actual duration/commitments, causal calibration and historical applicability, joint ownership/payment access and municipal integration. Preserve the negotiated design invariants and avoid premature universal model registry construction.


### Closed finite-stock reference market v1

Added `reference-market.mjs` as a bounded four-person synthetic market (two consumers and two specialist suppliers), using the existing scheduler, contextual encounters, prospective valuation, economic experience and independent negotiation. Opening assets are finite and heterogeneous: twelve notes, eleven food lots and eleven water lots. Declared public specialty bindings constrain known offer routes; each actor observes only their own actual held quantities and individual experience. Customers can propose money, barter or mixed consideration; suppliers can also trade directly. All quantities are exact; no central price-setting authority, depreciation rule, forced monetary substitution or exogenous replacement of depleted resources. Recurring consumption every two ticks actually debits personal title and custody; previous fulfillment or shortfall changes the next projected need. Reference demand history is a trusted scenario projection, not an independently reconstructed physiological model. Direct use and future exchange opportunities remain bounded, supplied scenario assumptions; the initial prior and one-lot prospective exchange prices are authored. All participants have reference motivational policies; this is not a population-derived, historically calibrated economy.

Added opt-in physical consumption to EconomicLedger, with typed consumable-unit boundary bindings, explicit assent, exact personal account authorization, physical custody and sufficient quantity checks, conserved postings against an explicit boundary, and replay validation. History projection includes physical consumption postings. The operator does not allow arbitrary destruction of currency: only explicitly configured physical consumable units are admitted. This is a finite stock sink, not a generalized production/transformation system.

Reference results after eight ticks: intact market six completed exchanges (four barter, two monetary), eleven lots of each good consumed, ten unmet consumption requirements, twelve notes retained. Fork after tick two isolating a specialist supplier: five completed exchanges (three barter, two monetary), ten lots of each good consumed, twelve unmet requirements, one lot of each good remains held, twelve notes retained. These results arise without changing nominal tender quantities or assigning new prices. In the intact fixture trade stalls despite money remaining, partly because bounded prospective uses saturate the marginal benefit of additional notes. This demonstrates the need for richer future demand, known opportunity discovery, repeated monetary use, liquidity and production; it does not establish autonomous fiat collapse or historical price fidelity. Institutional obligations, replenishing production, multi-period planning, larger networks and observation of unexecuted negotiations remain outstanding. Four tests cover physical custody/title and conservation, repeated cash/barter exchange, disruption comparison, and exact checkpoint/budget continuation.

Verification at `4a9c3d1c8f4063f788be29cbcfed7a4722a81cb3`: **156/156 selected actual-source test bodies passed in adapted V8**: four market, eight exchange search, six economic experience, nine subjective valuation (27); 70 settlement; 12 societal domain, four municipal, five registered opportunity (21); five persistent cohort, seven cohort allocation, seven contextual encounter, eight persistent encounter and eleven bilateral exchange (38). Changed modules and previously mismatched encounter dependencies refreshed from candidate; remaining dependencies sourced from prior verification bundles. Native Node integration remains unverified due to the previously documented checkout DNS restriction. No remote CI used; full H6 acceptance and performance validation remain outstanding.

Local focused verification: `node --test historical-simulator/reference-market.test.mjs`.

Next: close the economic information loop for authenticated unexecuted proposals/counteroffers and distinguish observed refusal from failed settlement and absent opportunity. Derive future-use portfolios from multi-period requirements, opportunity arrival and actor-relative evidence; then introduce productive flows and recurring obligations so a sustainable economy can circulate tender and react to real supply/institutional disruptions without hardcoded monetary depreciation. Historical calibration, joint payment access and municipal integration remain subsequent work.


### Actor-relative communicated negotiation observations v1

`EconomicExperience.negotiationObservations(actor)` now projects the bounded recent public negotiation messages of a configured exact actor. It uses a separate sparse mechanism cursor and per-actor sample retention/expiry from existing experience settings. Proposals, counteroffers, explicit refusals and assent are recorded as distinct actions, with sender/receiver direction, exact counterpart, encounter, source event, quote event, region, tick and actor-relative aggregate outgoing/incoming unit bundles (including mixed consideration). Abandonment, unseen contact and communication failure do not become received refusals or fabricated market observations. Neither private appraisal snapshots, private motives, balances nor perception inputs are exposed by the projection. No reports or cross-actor transfer of this new observation stream are implemented yet.

The projection verifies the ledger's existing history and checks the recorded exact-person negotiation turn, contemporaneous spatial contact, alternating predecessor chain, source/condition causal anchors, directed reception replay, exact acceptance/refusal terms and account title/unit directions. It does not independently authenticate every provider perception-profile input or private snapshot measurement; an abandoned chain is closed for the projection but abandonment itself is not a positive communication proof. A same-tick chain index is retained for replay; the reference implementation is bounded per actor for observations, but no production-scale benchmark is claimed. Reconstructing the projection from world history avoids new authoritative state or checkpoint payload. Existing realized price and settlement-probability estimators deliberately remain unchanged: a communicated refusal, offer or assent is not an attempted settlement, a completed trade or a realized price. This is the observation foundation for subsequent actor-relative negotiation estimators, not yet an adaptive quote-driven market.

Implementation: `a98ddf57d137b6ea356003a0e34a010529fc61db`. Three integrated regression bodies appended to `exchange-search.test.mjs` at `4c39554eef6de727cf21f4c3ac6b000d3d650878` cover unexecuted refusal and private information isolation, mixed counteroffer/assent and interrupted communication. The candidate economic-experience source passed nine focused assertions in adapted V8 with the actual encounter-context replay operator and a minimal synthetic event/ledger harness (direction, nonparticipant isolation, incremental chain/terms, private field omission, separation from settlement estimates, reconstruction, changed refusal rejection and expiry). This is not a full engine integration test. The attempted retrieval of the complete exchange-search dependency graph exceeded the connector tool-call budget before execution; native Git checkout remains blocked by DNS despite Node v22.16.0 being available. The three newly committed integrated tests and the previous 156-test selection have not been rerun on this increment. No remote CI used.

Local focused regression:
```sh
node --test historical-simulator/exchange-search.test.mjs historical-simulator/economic-experience.test.mjs historical-simulator/reference-market.test.mjs
```

Next: verify the integrated bodies and prior regressions with a native checkout; add separately classified observed settlement outcomes and bounded actor-relative estimation of quoted terms, willingness to accept, counterparty/quantity conditions and successful fulfillment. Avoid using a refusal as an observation of global supply or treating assent as delivery. Use those estimators to drive prospective use portfolios and adaptive offer search, followed by productive flows, obligations and multi-period demand. Keep historical calibration distinct from forced price trajectories.


### Differentiated negotiation estimates and learned offer ranking v1

EconomicExperience now reconstructs a second bounded stream of negotiated settlement outcomes, independently from communicated turns. The ledger verifies authoritative settlement history; the projection additionally links each outcome to its exact observed acceptance and contemporaneous encounter. Both participants receive actor-relative bundle terms and the public outcome classification, not private diagnostic checks, balances or motivations. Issued deferred instruments remain distinct from immediate settled, refused and infeasible outcomes. Retention, expiry and reconstruction use the existing experience configuration and world events. Unnegotiated settlement/merchant estimates and their reported evidence retain their previous semantics.

`estimateNegotiation(actor,{region,counterpart?,give,receive})` admits exact positive-integer multi-unit bundles. It separates (1) received counterpart quotes of the same receive bundle and outgoing unit composition; (2) empirical responses to the actor's own exact terms, counting explicit acceptances, refusals and counteroffers separately; and (3) immediate settlement outcomes following negotiated assent. Alternative counteroffers count as nonacceptance of the preceding exact terms, not explicit refusals; the preceding sent quote must still be retained for this association. Silence, interrupted communication and abandonment are censored, not failures. Received quotes do not themselves count as acceptance of one's own offer. Deferred issuance is visible but excluded from the immediate-settlement probability denominator. The settlement statistic counts actual completed immediate exchanges versus infeasible or refused immediate attempts; it is not proof of consumption, delivery of future goods, or underlying objective feasibility. Estimates use the existing configurable beta-count prior and finite observation window, with exact counterpart/region/quantity/bundle conditioning rather than interpolation or a market-wide price. Unknown terms fall back to the prior; this is a reference estimator, not calibrated historical inference.

`rankNegotiatedOffers` is an optional bounded ranking operator for independently eligible and positively valued alternatives. It multiplies intrinsic gain by estimated probability of counterpart assent and estimated immediate settlement probability conditional on a negotiated attempt. This is a reference comparative expected immediate gain approximation, not a full expected-utility model including bargaining duration, costs of failed attempts, counteroffer value, correlated uncertainty or subsequent consumption. The operator uses only the initiating individual's own evidence for the exact counterpart, with deterministic ties and no access to the counterpart's private context. It retains causal anchors from all considered alternatives, including rejected ones. The negotiation scheduler accepts an opt-in `experience` binding, pins its configuration in the checkpoint, and records the selected gain, forecast and relevant evidence in the proposal/counteroffer turn. Independent appraisal, eligibility, explicit acceptance and physical settlement checks remain authoritative and unchanged. Prior policies and reference-market fixtures remain unchanged unless explicitly opted in. Selection metadata is recorded, but the existing authoritative settlement proof does not independently reconstruct the learned ranking or authenticate each forecast; that remains a replay-hardening task. The actor sample and candidate bounds constrain work; production-scale performance has not been measured.

Verification: five committed focused test bodies in `negotiation-estimate.test.mjs` passed in adapted V8 at `31edc32a2f4a68b8516bb28e0b67dd2d8cd083b1`, using the actual candidate experience, exchange-search, spatial encounter peer and perception replay operators with synthetic event storage and a minimal ledger. They cover counteroffers/refusals, explicit assent versus classified outcomes, counterpart and mixed-bundle isolation, expiry, reconstruction, bad outcome linkage, defensive copies and a changed offer ranking driven by observed refusal. The harness does not exercise authoritative ledger execution or actual scheduler integration. Two new full-engine tests at `3d7001130d15703553f812f3335bf56714c35fb1` exercise adaptive next-tick offer selection with checkpoint continuation and an agreed exchange failing physical custody; these and the prior three integrated observation tests remain unexecuted. The previous 156/156 selected regression result is historical, not a result for this candidate. Native Node v22.16.0 is available; direct Git checkout was retried and github.com still fails DNS resolution. No remote CI was used.

Local:
```sh
node --test historical-simulator/negotiation-estimate.test.mjs historical-simulator/exchange-search.test.mjs historical-simulator/economic-experience.test.mjs historical-simulator/reference-market.test.mjs
```

Next: run integrated and broad native regressions, harden replay of learned forecast provenance and compare ranking policies in the closed reference market. Introduce a less sparse actor-relative estimator for nearby terms, quantity and counterpart characteristics with explicit uncertainty; learn from public counteroffer alternatives without equating them with realized prices. Then derive multi-period prospective uses from recurring requirements and actual opportunities, introduce productive flows/obligations, and evaluate emergent monetary circulation and historical calibration without forced price trajectories.


### Historical learned-offer forecast audit and comparative market v1

Learned proposal/counteroffer records now use a version-2 proof. The existing bounded search returns a compact ordered list of eligible alternatives with candidate identity, exact actor-relative outgoing/incoming unit bundles, leg count, intrinsic gain and forecast. The negotiation turn pins the sample retention window, maximum age and priors, selected forecast and the union of decision-relevant causal predecessors. The experience projection evaluates the proof against the observation prefix immediately before the turn (including prior events in the same tick, excluding the turn itself and all subsequent observations). It recomputes exact-bundle response and immediate settlement forecasts, their score product, deterministic ordering, selected terms and causal evidence. `verifyNegotiationLearning()` reports verified, legacy and different-policy counts. Older version-1 learning records remain readable but are not certified; independent experience consumers with different configured windows can read public messages but cannot certify those forecasts. The audit uses the current projection's configured exact actors and does not audit untracked actors. No new authoritative state is introduced.

The audit establishes consistency of the recorded eligible alternatives, forecasts and ranking with recorded prior history. It does not establish completeness of the candidate menu, independently authenticate intrinsic appraisal scores, prove that a learning policy was used on a turn without recorded proof, or authenticate a changed policy window as the original configured policy. The authoritative settlement ledger's existing agreement/fulfillment proof remains separate; the forecast audit runs through EconomicExperience, not inside ledger replay. Bounded proof size is at most 128 compact alternatives per learned turn; macro compression and production throughput for this audit are not established.

`createReferenceMarket({learning:true})` now selects the optional experience-driven ranking policy with otherwise identical initial assets, demand, opportunities, encounter configuration and consumption. The default control variant is unchanged. `learningSummary()` reports the number of choice turns, audited choices, choices supported by prior experience, and choices whose recorded ranking differs from the independent intrinsic-gain ordering. These are reference scenario metrics, not historical calibration or guaranteed improvements in welfare. Policy choice is pinned through the existing scheduler configuration/checkpoint, and restore must specify the matching learning variant. Added two full-engine tests covering comparison/conservation, replay, checkpoint budget parity, supplier disruption and rejection of a mismatched policy checkpoint. No comparative numerical outcomes are claimed until those tests run.

Verification: **7/7 focused actual-source test bodies passed in adapted V8** at `bcaae4ce583347f4e2f258d3be247c84116d3a6d`, including the previous five negotiation-estimate cases and two new historical audit cases. The new cases test same-tick prefix replay, later outcome independence, reconstruction, different-policy classification and rejection of six altered forecast/ordering/term/evidence variants. The harness uses candidate economic experience, exchange search, spatial peer and perception replay code with synthetic event storage and a minimal ledger; it does not execute the full engine. Reference market integration and tests committed at `d32967eb5e511d17d3b2707c79b0ff7a2c3f6ce7` and `2e59fed43977ccac51956d1a0c2f87b6eca2d7dd`; their execution remains outstanding, as do previous integrated learning regressions and broad native acceptance. Native Node v22.16.0 is installed; direct git ls-remote retried and failed because github.com cannot resolve in the container. **No GitHub Actions/remote CI invoked.**

Local:
```sh
node --test historical-simulator/negotiation-estimate.test.mjs historical-simulator/exchange-search.test.mjs historical-simulator/economic-experience.test.mjs historical-simulator/reference-market.test.mjs
```

Next: execute native integrated regressions and measure the two market variants when checkout access permits. Extend actor-relative estimation to cautious inference over nearby quantities and counterpart characteristics, with separate support/confidence and exact evidence; preserve distinct forecasts for assent and conditional settlement. Integrate received counteroffer terms into bounded adaptive search, then multi-period requirements, productive flows and obligations. No forced depreciation or price trajectory.


### Bounded actor-relative negotiation generalization v1

EconomicExperience accepts an opt-in `generalization: {quantityDistanceBps,nearbyWeightBps,otherCounterpartWeightBps}` policy. The exact estimator and its output remain unchanged when this is absent. Generalization uses only the querying individual's retained observations, within the same region, with identical directional unit composition in both bundles. Each leg's relative quantity distance is absolute difference divided by the larger quantity, in basis points rounded up using exact BigInt arithmetic. The largest leg distance determines admission under the configured threshold. A nonexact quantity observation receives a fractional weight that decreases linearly with distance; an exact local observation receives 10000 basis points of sample weight. Evidence from a different counterpart is optionally discounted again, or excluded when the counterpart weight is zero. When the query does not specify a counterpart, exact observations retain the existing pooled local semantics. This operator does not assume that paying more guarantees acceptance, convert heterogeneous units into a common currency, or infer another person's observations. No geographic transfer, actual counterpart characteristic model, temporal similarity beyond existing expiry, or historical calibration is claimed.

The existing beta-count prior is combined with fractional evidence in separate assent and conditional immediate settlement estimators. Each exposes the original exact probability, adjusted probability, exact counts, direct/inferred weighted support, success/failure/prior weight, and classified inference rows with source terms and causal event identifiers. Direct counts and exact settlement observations are not inflated. Received alternatives still count as nonacceptance of the original known sent terms, not explicit refusal; silence and abandonment remain censored. Deferred issuance does not enter the immediate-settlement estimate. Inferred support is an evidence-strength measure, not a calibrated confidence interval. The symmetric distance kernel is a replaceable reference approximation, not a universal economic law.

The policy is included in the historical learning window, so the existing v2 forecast replay recomputes learned rankings using exactly the same inference policy and pre-event observations. A different configured policy is classified as not certifiable by that consumer. This still does not authenticate completeness or intrinsic gain of the recorded offer candidates. The optional reference market variant `createReferenceMarket({learning:true,generalization:{...}})` binds this policy to the existing learning scheduler and checkpoint configuration; exact-learning and nonlearning variants remain available. A new full-engine regression tests policy pinning, conservation, audit and checkpoint budget parity, including rejection of a mismatched restored policy. The market still has its original bounded fixed-quantity routes; quantity-generalization effects are demonstrated in focused tests, not yet measured in a varied-quantity integrated market.

Verification: **10/10 focused actual-source test bodies passed in adapted V8** at `93e5546c0a15f293f1c2f6e567d78ff22222c197`. Three added tests cover fractional nearby refusal evidence, same-unit and regional isolation, optional cross-counterpart evidence, absence of cross-actor knowledge, distinct conditional settlement inference, deferred issuance exclusion, expiry, exact large-integer distance and policy-bound replay. The example one-note refusal yields a 3333 BPS exact assent estimate, 4494 BPS for a two-note nearby offer (2250 BPS inferred sample weight), and 4545 BPS for the same one-note offer to another counterpart (2000 BPS inferred sample weight), against a 5000 BPS prior. These are synthetic reference estimates, not measured market probabilities. The harness executes candidate experience, exchange-search, contact and perception code with synthetic event storage and a minimal ledger. Market integration and its additional full-engine regression are committed at `d6ec9ef208ceefbd696c15503e2b2acf32900e37` and `d7fb235711aed65e52f30654353f17cc0c415b7b`; not executed. Native Node v22.16.0 available; direct git ls-remote retried and failed with github.com DNS resolution. Previous integrated learning tests and full regression remain outstanding. No remote CI was invoked.

Local:
```sh
node --test historical-simulator/negotiation-estimate.test.mjs historical-simulator/exchange-search.test.mjs historical-simulator/economic-experience.test.mjs historical-simulator/reference-market.test.mjs
```

Next: expand bounded known candidate menus using received alternative terms, keeping exact route/rail constraints and independent appraisal. Introduce heterogeneous quantity lattices and compare the control, exact-learning and generalized-learning market variants after native integration verification. Add separately modeled observed counterpart characteristics, time/environment-dependent similarity and multi-period prospective needs before productive flows, recurring obligations and historical calibration.


### Experience-informed construction of complete exchange candidates v1

`constructExchangeOffers` accepts optional actor-attributed received quote bundles alongside its authored base lattice. A route may declare a `discovery: {min,max,step}` envelope that contains its existing lattice and aligns its increments; this is a separate hard quantity admission boundary, not an instruction to enumerate the wider lattice. Without an envelope the route retains its original discrete admissible quantities. Each fresh quote must match the exact current counterpart, region, purpose, and received proposal/counteroffer classification. It contributes at most one complete alternative, with all mandatory routes satisfied, both reciprocal directions present, and no reused accounts. A directional unit/quantity must map to exactly one compatible current known route; ambiguous or missing mappings are skipped. Routes, instruments, terminals and credentials come exclusively from the current trusted opportunity provider, never copied from historical quotes. A quoted mixed bundle is preserved as a whole; no Cartesian product of learned quantities, cross-counterparty discovery, substitution of unknown units, automatic new account discovery or assumption of current counterpart willingness/stock. The authored base enumeration retains its raw Cartesian work budget; only remaining candidate budget can admit novel complete quotes, up to the existing 16 retained observations, newest-first with deterministic deduplication. Every candidate undergoes the same independent appraisal. The search helper is pure given the supplied context and observations; the trusted scheduler obtains those observations from EconomicExperience.

`installNegotiation({...,experience,discoverQuotes:true})` opts into this path. Its policy is checkpoint-bound, and historical learned choice proofs include source identifiers for admitted eligible discovered alternatives, alongside the existing forecast evidence. EconomicExperience now includes the public purpose in negotiation observations and verifies each recorded discovery source against the actor's retained pre-event received messages, exact counterpart/region/purpose and candidate bundle. This verifies provenance and recorded ranking consistency, not completeness of the provider's route/quantity envelopes or appraisal truth. Historical proof omission is not independently detected if other recorded evidence suffices, and settlement authority is unchanged. No new persistent authoritative market store.

The reference market accepts `variedQuantities:true` and optional `discoverQuotes:true` (the latter requires learning and varied quantities). The reference heterogeneous monetary menus let customers initially search one-note amounts and suppliers one or two, with explicitly admitted discovery envelopes up to two notes. Goods routes and other scenario mechanics remain unchanged. `learningSummary()` adds discovered alternative and selection counts when discovery is enabled. Original fixed-lattice, nonlearning, exact-learning and generalizing defaults remain available. Added a scheduler test of an observed two-note counteroffer followed by communication interruption, later candidate construction outside the buyer's original lattice, and checkpoint parity. A separate market regression covers the heterogeneous control/exact/generalizing-discovery variants, conservation, policy pinning and checkpoint continuation. No numerical market comparison is asserted until these full-engine tests run.

Verification: **13/13 focused actual-source test bodies passed in adapted V8** at `670936b0300521f00b2ec53a89e1ec0f0386fc49`. The three added tests cover exact quote scope, independent appraisal and changed learned ranking, explicit envelope/budget constraints, complete mixed consideration, ambiguous/unknown routes, current payment bindings, deduplication, and historical discovery provenance rejection (including own sent quote, refusal, future event and duplicated or foreign candidate references). The harness uses actual candidate experience, exchange-search, contact and perception code with synthetic event storage and a minimal ledger. The scheduler integration test at `214867142bb07cc5b13ffa905a8e34899dd43826`, market variant at `7a84f1e0552b2e862e4f647ed1ec57076c1ac570`, and market test at `29e2982e790fc9c13521bdde108c8ddd9e898d61` are committed but not executed against the full engine. Native Node v22.16.0 was confirmed and git ls-remote retried this increment; github.com DNS resolution failed. Previous integrated regressions remain outstanding. No GitHub Actions or other remote CI was invoked.

Local:
```sh
node --test historical-simulator/negotiation-estimate.test.mjs historical-simulator/exchange-search.test.mjs historical-simulator/economic-experience.test.mjs historical-simulator/reference-market.test.mjs
```

Next: broaden prospective valuation into multi-period requirements and opportunity arrivals rather than narrow one-off future uses, preserving actual consumption and asset/capability constraints. Follow with time- and context-sensitive inference, productive transformations and recurrent obligations. Run native integration and market policy comparisons when repository checkout is available; retain explicit distinction between authored priors, inferred opportunities and emergent realized prices.


### Multi-period prospective valuation v1

The subjective valuation model now supports an opt-in `temporal:{version:1}` definition and a snapshot timeline. The unchanged v1 terminal-pressure mode remains the default. A temporal snapshot has at most eight strictly ordered weighted checkpoints (including the horizon), typed exogenous metric changes and up to 16 optional reserve bindings. Each requirement debit and hypothetical use effect applies at its scheduled delay; effects persist across the remaining modeled checkpoints. Expected pressure is evaluated for each joint outcome and checkpoint, weighted by the checkpoint weights, with worst pressure taken over all modeled outcomes and checkpoints. Thus a late opportunity cannot retrospectively satisfy an earlier requirement. Constraints are sampled at checkpoints, not continuous throughout the interval. Metric changes represent reference service accounting, not a physiological process, literal stock consumption, or authoritative changes to resources. More detailed processes can supply different typed projected effects. Effects at the same checkpoint are combined before its assessment.

A reserve binding associates a distinct metric with an exact perceived holding and an explicit safe integer measurement cap. Its metric value is derived from remaining holdings after scheduled prospective costs (and the considered immediate exchange), not supplied by a hypothetical effect. Unknown holdings fail closed. All plan costs must still fit the current perceived post-offer holdings in exact BigInt quantities, even if scheduled later; this conservative budget avoids double-spending and does not model conditional cost refunds, future incoming assets, borrowing, or contingent replanning. Reserve projections subtract costs at their scheduled use delay in all outcome branches. No arbitrary money pressure is added to the reference market. The reserve feature is available to scenarios with a defined motivational reserve metric.

`buildRecurringTimeline` expands actor-attributed periodic requirements from an explicit next absolute due tick, cadence and typed metric delta, aggregates coincident deadlines, attaches requirement evidence and includes the horizon. Default checkpoint weights are equal (per-deadline, not duration weighting). `buildTemporalProspectiveContext` constructs bounded repeated future opportunity occurrences, separating the supplied arrival probability from the existing conditional exchange-attempt estimate. The joint reference probability is their product rounded down in basis points. Each use snapshot retains the versioned arrival and conditional factors and topic; replay validates that the outcomes agree with their product. This checks arithmetic and typed valuation, not the independent truth of the provider's future arrival forecast or the authenticity of every input. The actual `EconomicExperience` estimator remains unchanged. Prospective use outcomes are independent under the existing reference assumption; correlated outcomes require a joint use representation. At most six generated uses and 63 nonempty plans in the bounded builder, eight uses per authored portfolio, 256 joint outcomes per plan, eight temporal checkpoints. No exhaustive long-horizon decision tree.

`createReferenceMarket({temporal:true})` opts into the four-tick planning variant with the same opening assets, actual periodic consumption, encounter and ledger mechanics. It builds two scheduled direct consumption options per good, recurring service requirements every two ticks and a prospective exchange option per good. The known cadence determines the next due date; when a future encounter falls after demand in the same tick, its hypothetical service credit cannot satisfy that earlier demand. The reference arrival factor is explicitly 10000 BPS (idealized opportunity prior), not measured availability; settlement remains uncertain according to experience. This variant does not yet project the production of additional stock or introduce recurring income. Temporal policy is pinned in acceptance definitions and provider checkpoint configuration, and mismatched restores are rejected. New integration regression covers snapshot schema, learned forecast audit, conservation and checkpoint parity. Comparative market results are not claimed.

Verification: **14/14 actual-source valuation test bodies passed in adapted V8** at `cc37f71f24aaccad6375825ed6e14f26641c5a29`, comprising all nine existing subjective valuation cases and five new temporal cases. Actual valuation, force registry, motivation, opportunity scoring, recurring builder, and estimated exchange-use source were executed with a structuredClone adapter and an actor-local synthetic estimate provider for the arrival fixture. New cases cover early versus late service, worst deadline pressure, typed recurring aggregation and bounds, exact unspent reserve projections, unknown holdings, no forged reserve effects, large integer holdings, distinct arrival and conditional factors, inability to fund two occurrences with the same note, arithmetic mismatch rejection and deterministic snapshot reconstruction. The early/late fixture yields gains 1 and 0.5 respectively against two equally weighted deadlines. The arrival fixture combines 5000 BPS arrival and 5000 BPS conditional success into 2500 BPS. These are modeled reference results, not calibrated market observations. The reference-market integration test is committed but not executed; the final demand-before-contact timing correction at `50e1f4a28c6cf3c011938fe5dc48309c60443db3` affects only that unexecuted variant. Native Node v22.16.0 was confirmed; direct git ls-remote was retried and github.com DNS resolution failed. Earlier full-engine regressions remain outstanding. No remote CI invoked.

Local:
```sh
node --test historical-simulator/subjective-valuation.test.mjs historical-simulator/temporal-valuation.test.mjs historical-simulator/exchange-search.test.mjs historical-simulator/reference-market.test.mjs
```

Next: introduce prospective asset inflows and outcome-conditional costs, contingent resource allocation and rolling-horizon decisions. Reuse the existing authoritative recurring obligation, custody and service contract machinery rather than duplicating it. Implement a bounded productive transformation operator with explicit material inputs, labor/capability, delays and actual outputs; then evaluate sustained closed-loop resource and monetary circulation. Continue native regression verification when checkout access permits.


### Temporal v2: branch-local prospective asset budgets and known receivables

The opt-in `temporal:{version:2}` subjective valuation policy now supports scheduled uncertain asset inflows and outcome-specific costs and receipts. Existing terminal and temporal v1 policies retain their prior behavior and schemas. A v2 timeline may include up to eight explicitly supplied inflows, each with an exact delay, probability distribution over receipt bundles, and causal evidence included in the base snapshot evidence. Inflows remain hypothetical: they neither modify the ledger nor imply actual payment.

In v2, each plan is a bounded sequence of scheduled intentions evaluated over branch-local exact BigInt holdings. At each event delay, declared external inflows are realized first; prospective uses then execute in stable identifier order. A use's declared costs are its maximum required exposure, checked against the branch's current holdings before its outcome is sampled. An unfunded intention is skipped without sampling an outcome or inventing debt. Each realized outcome may debit a subset of the declared exposure and credit an exact receipt bundle. Credits from uses become available after that delay's entire use phase, so two simultaneous uses cannot form a circular funding chain. A failed no-cost attempt leaves its funds available for a subsequent use. Checkpoint pressures and reserves are derived from realized branch effects and holdings, including paths with missed opportunities. Outgoing immediate offer legs still require current holdings before incoming offer legs are applied. Unknown required holdings fail closed. Inflows and use outcomes retain the reference independence assumption; raw joint branch work is capped at 256. Stable use order is a reference priority approximation, not an optimized contingent policy or a complete scheduling model. There is no credit creation, future-income guarantee, or discretionary reoptimization within a branch. Scheduled intentions can respond to realized affordability, not to unobserved future outcomes.

`buildTemporalProspectiveContext({cashflow:true,inflows:...})` generates v2 contexts with explicit inflow causal anchors and optional prospective receipt bundles on successful exchanges. Its reference failed exchange outcome has zero cost and zero receipt; other fee/refund contracts require explicitly authored uses and outcome costs. Arrival and conditional success factors remain separately recorded. The generated probabilities are projections, not authority. Use costs continue to be exact asset lots, not a common monetary valuation.

`projectKnownObligationReceipts({world,ledger,actor,at,horizon,claims})` provides a read-only bridge to existing deferred, recognized recurring, trade-credit and earned service claims. The caller explicitly identifies a known outstanding claim and its last known event revision, expected collection tick, amount and probability. The bridge verifies the ledger binding/current tick, creditor identity, outstanding status, known revision, remaining principal, contractual earliest/effective due time and expiry. Each claim can appear at most once, and projected collection cannot exceed outstanding principal. The supplied probability is an actor/provider forecast, not inferred from private debtor assets or guaranteed from the existence of the claim. The bridge neither enumerates private claims nor silently updates stale actor knowledge. A claim outside the horizon produces no inflow. Returned forecasts identify their source and terms; inflow evidence is carried into valuation snapshots. The authoritative debt and service mechanisms remain unchanged. Scheduled unrecognized future installments, future wages not yet earned, recurring outgoing commitments, uncertain payment timing distributions and creditor-specific collection experience remain subsequent work. No automatic reference-market v2 policy is installed yet.

Verification: **20/20 actual-source valuation test bodies passed in adapted V8** at `e5a602aaccc6986ec976c6e0f524ece3b014a2c5` (nine existing subjective cases, five temporal v1 cases, six new v2/receivable cases). The harness executes actual subjective valuation, force registry, motivation, opportunity scoring, exchange search and estimated-use source with a structuredClone adapter. Actor-local synthetic estimate and minimal claim-ledger fixtures supply only the external observations. New tests verify receipt-before-use timing, probabilistic cashflow, pre-outcome affordability, no negative balances, contingent fallback after a no-cost failed attempt, realized resource output, no same-phase use-receipt financing, exposure validation, builder probability and receipt evidence, deterministic snapshot reconstruction, creditor and revision isolation, outstanding principal, amended due dates, horizon filtering and duplicate-claim rejection. The 50% income fixture produces 0.5 expected pressure versus zero with certain timely income and 1 with income arriving after the scheduled use. This is modeled reference behavior, not historical calibration. The actual ledger-backed integration and prior full-engine regression suite remain unexecuted. Native Node v22.16.0 was confirmed and direct git ls-remote retried; github.com DNS resolution failed. No GitHub Actions or other remote CI invoked.

Local:
```sh
node --test historical-simulator/subjective-valuation.test.mjs historical-simulator/temporal-valuation.test.mjs historical-simulator/exchange-search.test.mjs historical-simulator/reference-market.test.mjs
```

Next: use actual recurring agreements, earned service claims and deferred receipts to test v2 valuation in a scheduled integrated scenario, with actor-known revisions and explicit collection uncertainty. Add anticipated outgoing installments without converting unrecognized future commitments into present liabilities. Develop a reusable bounded productive transformation operator with authoritative material/custody debits, labor/capability, elapsed time and typed outputs, and use those actual events to sustain the closed reference economy. Native full regression verification remains a priority.


### Personally titled productive transformation v1

Existing MacroWorld resource-flow, ResourceNetwork, employment and service accrual operators remain unchanged. The new `physical-production.mjs` bridges productive activity into personally titled physical assets used by the negotiated market, without a second ledger. An opt-in economy configuration `production` binds up to 4096 finite recipes to exact actors, region, positive duration, optional capability group, infrastructure conditions and explicit input/output account-boundary pairs. Each side has distinct physical units, input and output units are disjoint, and no claim/currency is implicitly created by a production rule. The scenario author controls eligible physical units and conversion ratios; this is a typed accounting transformation, not a general mass/energy conservation law. Currency is not an output in the reference scenario.

`EconomicLedger.previewProduction` is read-only. `producePhysical` commits exact start or finish activity through MacroWorld with fresh revision and explicit actor assent. Start checks actor identity, location, eligibility, configured capability/conditions, available titled balance and actual personal custody, consumes finite inputs through balanced per-unit postings, and establishes a due tick. Finish requires the exact recorded start, same recipe/actor, exact due tick, eligible location and unchanged condition/group observations; output title and personal custody are credited atomically within the journal event. Production-local exclusion prevents overlapping unfinished cycles for a given actor. A missed/interrupted completion expires after its due tick; consumed inputs remain spent, no output or refund is invented, and a later start may supersede the expired work. This intentionally conservative reference loss policy is not a claim about all interrupted work. No separate cancellation occurrence is emitted. A dependency revision, including an unrelated change in a bound capability group, conservatively invalidates the work. Only start/finish identity and location are checked: continuous presence, cross-provider labor reservation, intervening travel/state changes, material work-in-progress custody, partial completion, repair/salvage and time/capability effort costs are not yet implemented.

Ledger replay recomputes each production phase against its exact historical condition/group boundaries, the prior production state, exact postings and custody; start event and account/condition predecessors are causal anchors. History occurrence projection exposes both phases' account postings. Output custody is planned against pre-event title state through AssetCustody, not generated by a separate inventory store. The configured recipe is authority for the finite conversion; an activity cannot supply arbitrary output quantities. These mechanisms are distinct from MacroWorld resource-flow stocks and do not automatically convert between macro stocks and personally titled goods. Existing automatic service compensation for resource-flow employment remains separate.

`installPhysicalProduction` is an explicit bounded scheduler adapter with checkpoint-bound cadence, recipe and decision-provider configuration. It obtains a fresh feasible start preview, requests a boolean individual decision from a trusted provider, checks that observation did not mutate world revision, and schedules the due completion only after committed inputs. Expected feasibility failures skip the action; unexpected errors propagate. A completed cycle is not independently re-negotiated. The scheduler does not itself model why an actor chooses work; a provider must supply that decision, and no production event is committed for refusal. No remote payroll or new monetary assets are created.

The opt-in `createReferenceMarket({productive:true})` variant adds twelve finite bean-input lots to the bean supplier and twelve water-input lots to the water supplier, with explicit balancing boundaries. Each eligible assigned supplier can transform one input lot into two specialty lots over one tick every two ticks; completion precedes consumption on the due tick. The standing decision provider intentionally assents to every feasible start; it is an authored control rather than endogenous production choice. Actual outputs enter the existing negotiation/consumption loop through title/custody accounts. The original finite-stock control and other optional valuation/learning policies remain available. The variant records starts, finishes and produced quantities separately from consumption and currency holdings. It is replenishing but finite: raw inputs are not renewable, and indefinite sustainable operation is not established. Added two full-engine tests for exact stock reconciliation, output timing, interruption and recovery, mid-cycle checkpoint/budget parity, occurrence projection and forged posting rejection. These tests are committed but unexecuted; no comparative reference-market numerical result is claimed.

Verification: **4/4 focused actual-source test bodies passed in adapted V8** at `2af8dd049688761ccaad473eec9f8d76e128fc05`. The harness executes the actual physical production planner, AssetCustody and production activation modules with synthetic account/event storage and a minimal scheduler/ledger adapter. Tests cover finite input debit, due-tick output credit, duplicate/early completion rejection, real custody restrictions, capability and infrastructure revision interruption, expired input loss, explicit decision and cadence, and checkpoint configuration rejection. The ledger integration at `11e7197c47f1d355b8d7ce69e8d4e167b272f036`, reference variant at `dc6d5af89d5d112f32a09edfaa3487936d0745dc` and full-engine regression tests at `0251b7a351957ec4da9113ecdecfe99fefd1f130` remain unexecuted against native Node. Native Node v22.16.0 confirmed; git ls-remote attempted and failed with github.com DNS resolution. No GitHub Actions or other remote CI invoked. Previous native and broad integration regressions remain outstanding.

Local:
```sh
node --test historical-simulator/physical-production.test.mjs historical-simulator/reference-market.test.mjs historical-simulator/temporal-valuation.test.mjs historical-simulator/settlement.test.mjs
```

Next: establish full-engine integration verification, then bind production opportunities to temporal v2 prospective valuation and branch-local expected receipts, enabling resource and time allocation among production, consumption, exchange and retention. Reuse existing activity commitments and capability/psychological providers for competing work, interruptions and effort. Incorporate recurring payable/receivable projections and closed-loop input replenishment using explicitly sourced resource flows; do not presume production is always worthwhile or create unlimited raw goods. Measure conservation, shortage, labor, monetary circulation and historical causality under ordinary and disruption scenarios before calibration.


### Productive opportunity appraisal and shared activity commitments v1

Temporal v2 prospective uses can optionally specify a `completionDelay` no earlier than their starting delay. Starting costs are debited at the start boundary, but receipts and typed effects only become available at completion. Delayed work requires identical initial costs in every outcome, including failure. Earlier work completions precede new starts at their completion tick; instantaneous use receipts still cannot finance other uses within the same phase. Unfunded starts do not generate completion outcomes. The branch trace records attempted start and later completion separately, without exposing the future outcome in the start action. The bounded independent-outcome reference assumption remains unchanged; no dynamic conditional plan search or additional authoritative holdings are introduced.

`production-valuation.mjs` builds a productive use from known exact input/output bundles, elapsed duration and an actor-attributed completion probability, then compares the best eligible productive portfolio with the best nonproductive portfolio under the existing temporal v2 pressure model. The bounded menu permits up to five other uses and one production use, with exhaustive subsets within that menu only. Output has no intrinsic production bonus: its value depends on what the individual can subsequently do with the produced resources. All branches of a selected productive portfolio must actually afford its start; unknown plans fail closed and hard pressure constraints precede expected gain. Where both portfolios satisfy constraints, gain must strictly exceed the pinned model's minimum gain; a productive portfolio that alone meets a hard limit can also qualify without a fabricated numerical gain.

An optional recipe `valuation` pins a temporal v2 definition in authoritative economic configuration. A pure feasible preview does not require a valuation proof, while committing that recipe's start requires explicit assent and a replayable eligible proof. The ledger recomputes the assessment from the recorded snapshot, checks actor/subject/time, exact configured input/output bundles and duration, and attaches prior causal evidence. Model and recipe terms cannot be silently changed by the decision provider. The proof verifies consistency of the supplied menu, perceived holdings, forecasts and selection, not the factual truth of every actor-attributed perception, completeness of the opportunity menu, or an empirically calibrated probability of successful work. Actual authority, input title, custody and condition/group checks remain independent and mandatory. Standing-intent recipes and finish requests retain their original contracts.

`installPhysicalProduction` optionally uses the existing ActivityCommitments instance to reserve a worker from start through the due tick. Protected or active conflicting commitments suppress starts. The reservation is released on completion or blocked completion; an opted-in completion must have the matching active owner. The scheduler validates boolean assent for standing recipes and an explicit valued decision for appraisal-bound recipes, and pins the commitment option and provider configuration on restore. Other providers must consult the same commitment instance to respect the exclusion. This does not establish continuous labor, physiological effort, travel exclusion, universal activity competition, salvage or partial work. The ledger's separate production-local constraints remain authoritative.

The optional reference-market configuration `createReferenceMarket({productive:true,productionChoice:true})` uses the same needs model with a four-tick temporal v2 appraisal. Each specialist considers two future consumption uses per good, an experience-weighted prospective reciprocal barter with the other specialist, and a finite production opportunity; no stock target, price nudge or reward for production is added. The barter probability combines the existing actor-local assent and settlement estimates, and the hypothetical direct service is credited only after its scheduled opportunity. Completion probability is an explicitly idealized 10000 BPS reference prior. Supplier negotiation is unavailable while either participant holds a production commitment. The original standing-assent productive control and other market modes remain available; `productionChoice` requires `productive`. Exchange valuation remains independently configured by the existing `temporal` option. The integrated test depletes initial supplier stocks to exercise positive production appraisal, checks surplus nonproduction, proof enforcement, active-work checkpoint parity, conservation and tampered appraisal rejection. It is committed but not yet executed against the full engine.

Verification: **29/29 focused actual-source test bodies passed in adapted V8**, comprising 24 valuation tests at `31f66dcf2153ab96bb990822668c56272832f6e9` and five physical production/custody/activation tests at `f7dfffc49959c222f02614ced82bbc92260ac380`. The valuation run includes the previous 20 cases, one delayed-completion case and three production-appraisal cases. The initial run passed 22/24; canonical structural equality corrected historical proof comparison where object insertion order differed. Subsequent tests pass, including rejection of changed gain, actor, receipt quantity, timing, evidence boundary and candidate plans. The scheduling run includes four existing cases and one shared-commitment case exercising a protected window, exclusive active ownership, interrupted completion release and later recovery. Actual selected source modules execute with adapted imports/exports and a structuredClone equivalent; synthetic observation, account/event and scheduler fixtures supply external state. Full authoritative ledger, reference-market integration and earlier broad native regressions remain unexecuted. Native Node v22.16.0 is present; direct git ls-remote was retried and failed due to github.com DNS resolution. No GitHub Actions or other remote CI invoked.

Local:
```sh
node --test historical-simulator/subjective-valuation.test.mjs historical-simulator/temporal-valuation.test.mjs historical-simulator/production-valuation.test.mjs historical-simulator/physical-production.test.mjs historical-simulator/reference-market.test.mjs
```

Next: prioritize full-engine integration verification and repair any outstanding regressions before broadening the market further. Then unify productive and other time-consuming opportunities under the shared activity competition mechanism, introduce actor-known upstream procurement and replenishment, and connect actual output/receipt and interruption history to production forecasts. The current productive pilot still has finite raw inputs; sustainable circulation has not been demonstrated.


### Native regression consolidation (2026-12-09)

User-supplied native Windows Node regression output (`historical-engine-regression.txt`, following the local full-suite command) reports **598 passed / 599 reported tests**, one failure, zero cancelled/skipped/todo, total runtime 10219.5991 ms. This run covers the previously outstanding native negotiation, discovery, learning, reference-market, temporal valuation, cashflow, physical production, productive appraisal, conservation and checkpoint tests, all of which passed. The log includes the test names and outcomes but not the checkout SHA or Node version; it is consistent with branch HEAD `8f63238a9713f182dc3950bb65ae9750d97a9862` and includes the latest needs-driven production test. Some legacy files report their own internal assertion counts in addition to the Node runner's reported total.

The sole failure was `settlement.test.mjs:1190`, "shared household reserve rejects conflicting pantry identities and unbound checkout": missing expected `Invalid delivery stop` exception. Source inspection identified a test-fixture alias: both collection routes reference the same `hh` object, and structuredClone preserves shared object identity. Mutating the second route's household index also mutated the first; both became index 1, so the purported conflicting identities did not conflict. An adapted execution of the actual `normalizeMerchants` source reproduced acceptance of the aliased mutation and rejection of the corrected distinct-index mutation in both route orders, as well as rejection of conflicting pantry and missing-household variants. The correction at `5f162d2996c747ad1f93bce85edf723fa3c1d543` replaces only the second household binding, explicitly asserts distinct indices, and verifies reversed route order. No production settlement behavior was changed. This fixes the demonstrated test setup error, not general validation of household existence (which would require household authority). The corrected native suite has not yet been rerun; do not claim 599/599 until confirmed. No remote CI invoked.

Rerun locally:
```powershell
git pull --ff-only
node --test historical-simulator/settlement.test.mjs
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

The native run substantially closes the prior integration verification backlog. Once the isolated test correction is confirmed, continue with production experience and upstream procurement using the existing authoritative economic mechanisms and shared activity competition.


Native confirmation (2026-12-09): the user's second full Windows Node regression log, `historical-engine-regression(1).txt`, reports **599/599 passed**, zero failures, cancelled, skipped or todo, in 10942.4368 ms. The corrected shared household reserve regression passes along with all previously outstanding native economic and production integration tests. This establishes the clean native regression baseline for the tested source (consistent with `19c37d09d2f9b0eb92d0f0492d2f376eaec73b8d`; the log itself does not print HEAD or Node version). No remote CI was used. Continue production experience, upstream procurement and shared activity competition; use periodic user-run native regression checks for subsequent increments. This is regression acceptance, not proof of complete H6 feature coverage or historical calibration.


### Production experience and completion forecasts v1

Physical production recipes optionally pin an `experience: {version:1,samples,maxAgeTicks,priorSuccess,priorFailure}` policy (1–16 retained resolved samples; positive age in ticks; integer prior counts 1–1000). The default unconfigured recipe behavior is unchanged. PhysicalProduction projects bounded, recipe- and actor-specific completion experience from its already validated production journal. Successful finishes produce one observation anchored to the start and finish events. An active start without completion is unresolved through its due tick, including partial same-tick scheduling; only after that deadline passes does it contribute one missed-completion observation, resolved at due+1. A superseding start archives the expired observation without counting it twice. Declined, infeasible, blocked or merely forecast starts produce no observations. Older samples expire and retention is bounded per configured recipe, not per population. The missed-completion observation does not attribute a subjective explanation, precise failure cause, or continuous awareness; this is an actor-local work outcome projection, not a general autobiographical memory model.

`EconomicLedger.productionEstimate(actor,recipe)` returns a defensive current-prefix estimate containing policy, resolved observations, counts, basis-point probability and causal anchors. The reference estimator uses floor(10000 * (priorSuccess + completed) / (priorSuccess + priorFailure + completed + missed)); these are prior-weighted empirical forecasts, not calibrated physical reliability. No information about other actors' work or global future outcomes is incorporated. Learned recipe starts record the forecast and its causes in the authoritative activity evidence, even in standing-assent control mode. Ledger replay recomputes that forecast at the exact historical prefix. For a valued start, the productive use's outcome probability and causal anchors must match the independently reconstructed forecast in addition to the existing appraisal and authority checks. A coherent appraisal calculated with a substituted success probability therefore cannot authorize work under this policy. No new random failure mechanism, output quantity adjustment, or price nudge is introduced.

The reference market supports `createReferenceMarket({productive:true,productionChoice:true,productionLearning:true})`. Learning may also be enabled with standing-assent production to isolate experience from selection effects. The optional reference policy uses eight samples, age 24 ticks, and prior counts 2 success / 1 failure (6666 BPS initially). One observed successful cycle gives 7500 BPS; one missed cycle gives 5000 BPS. Productive valuation uses the forecast and causal evidence from the current feasible preview. Recipe and scheduler configuration pin the learning choice. Existing fixed-probability market variants remain controls. These forecasts are illustrative, not historical calibration; no assumption that a particular real industry has these failure rates is intended.

Verification: seven of seven focused physical production/custody/activation test bodies passed in adapted V8 at `56cf25d29aaf50eeef97905006e0a732a4a7462c` (five prior cases and two new experience tests, actual source with synthetic external-state fixtures). New cases exercise unresolved deadline boundaries, missed and completed outcomes, archive deduplication, defensive copies, actor isolation, expiry, bounded retention, failed previews and policy validation. Two additional full-engine regression tests at `ad521a0c781f95c719b5640851fee242809f8a62` cover independent supplier outcomes, same-tick checkpoint replay, historical forecast tampering, a substituted independently valid appraisal, and conserved assets; these await native execution. The last native baseline remains 599/599, before this increment. No remote CI was invoked.

Local confirmation:
```powershell
git pull --ff-only
node --test historical-simulator/physical-production.test.mjs historical-simulator/reference-market.test.mjs
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

Next: connect upstream material acquisition to productive plans using existing exact bilateral exchange, custody, and temporal v2 delayed-use mechanisms. Extend learned forecasts with observed context only as needed; avoid universal reliability estimates or fabricated interruption causes. Add real competing activity/effort costs, then test extended ordinary and disrupted circulation.


### Instrumental upstream input procurement v1

`projectKnownProductionUse({actor,at,horizon,recipe,startAt,probabilityBps,evidence})` translates an explicitly known personal production recipe into a prospective temporal-v2 use with exact typed input and output bundles, a future start, and delayed completion. It requires the recipe to belong to the actor, positive duration and quantities, bounded lots/evidence, and an explicit forecast; a completion outside the horizon yields no projected use. The existing present-work appraisal remains unchanged. Unlike an authoritative start preview, this projection does not require current input feasibility: incoming consideration in a proposed exchange can enable later work. Inputs are debited only in affordable projected start branches and outputs are credited only at projected completion. The same input cannot be spent twice, and an unfunded projected start creates no output. This operator neither discovers capabilities nor reserves labor or authorizes execution.

A negotiated exchange can now derive value from acquiring otherwise nonconsumable production inputs. The same opportunity menu is evaluated against both current holdings and holdings after the exact considered offer; no price multiplier or intrinsic raw-material utility is added. A future production use can enable downstream direct consumption or other supplied prospective uses. The other individual must independently appraise the offered consideration and assent; the existing negotiation, settlement, title and custody machinery executes actual exchange. A later actual production start still requires fresh authority, inputs, custody, feasible timing, commitment and appraisal. The hypothetical chain is not dispatched as a guaranteed sequence. The fixture demonstrates that a finished good can be exchanged for a raw input that produces two future goods, with positive independent appraisal for both participants, while zero completion probability, a late start, or 50% completion probability removes the buyer's positive eligibility in that specific fixture.

The optional `createReferenceMarket({productive:true,productionChoice:true,temporal:true,upstream:true})` reallocates the same twelve opening lots of each raw material to the two existing customer individuals (six each), rather than opening them in the specialists' inventories. Specialists have no initial raw input. The existing twelve-note monetary supply and eleven lots of each finished good are unchanged. The variant pins temporal v2 exchange acceptance and provider configuration, and requires productive, motivated production and temporal modes. Customers can supply the advertised raw input in addition to their existing consideration; specialists may offer finished goods or notes. All offers remain bounded, bilateral and subject to independent motivation and real available title/custody. The generic search admits mixed consideration, including procurement-only exchanges where both parties benefit; it does not consult counterpart private holdings during search. The maximum lattice work is bounded at 128 candidates, with up to six prospective uses and 63 nonempty portfolios per supplied menu.

In the colocated synthetic market the actor's known recipe, locally available condition and group observations, next scheduled work opportunity (strictly later than the present negotiation), and optional actor-local production history determine a future productive use. These are reference provider assumptions about the actor's known opportunity and cadence, not global future access or a comprehensive epistemic model. A supplier considers four scheduled direct consumption uses, a future work use when currently locally eligible, and a prospective note exchange for the alternate good. Customers consider direct consumption and future note exchanges. Exchange success projections retain the existing reference arrival prior. Production learning can be enabled independently; the forecast is actor-local when enabled. The temporal-v2 exchange snapshot retains the supplied projected use and causal evidence, and settlement replays its valuation; unlike the actual valued production start, it does not independently certify the future recipe schedule or learned probability from the ledger at each historical negotiation prefix. The actual production journal still verifies its pinned recipe and start forecast. No new resource extraction or renewable input source is introduced. The upstream summary reports actual input trades, holdings, and input debits separately from finished production and consumption.

Verification: **26/26 focused actual-source valuation test bodies passed in adapted V8** at `e7809226cc92600e4f5d8a8328cce1a1e1580794` (nine original subjective, twelve temporal, five production-valuation cases). The two new cases exercise the actual opportunity projection, bounded offer search, independent appraisal, delayed output, insufficient expected gain, horizon and scope validation, snapshot reconstruction and defensive copying. The integrated reference-market test at `96cc7897f1c00ca2325e9f64c21ae3dde61af9ac` exercises a controlled scarcity and restored communication scenario, actual raw acquisition, causal linkage to later starts and completions, conservation and checkpoint slicing. It is committed but not yet executed natively. The last native baseline remains 599/599; the four previous production-learning tests and three new upstream tests should be included in the next native run (expected 606 reported tests if no new failures or test-count changes). No remote CI invoked.

Local:
```powershell
git pull --ff-only
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

Next: confirm the native integration tests and measure the actual transaction/production chain before extending the upstream pilot. Then introduce real raw-material sourcing and replenishment, actor-known procurement opportunities beyond fixed public bindings, and compatible cross-provider activity arbitration and effort costs. Finite upstream inventories still exhaust; sustainable economic circulation and historical calibration have not yet been demonstrated.


Native confirmation (2026-12-09): the user reports **606/606 passing** after the production-learning and instrumental upstream procurement increments, consistent with the expected suite at `e95d38f58eb9f76ff8107c3b7ee0635c94fdc693`. This is a user-reported full native result, without a newly attached detailed log or independently printed checkout SHA. It supersedes the 599-test baseline and closes the previous seven-test verification backlog. No remote CI used.

### Environmental sourcing and finite reserve recharge v1

Physical production recipes now optionally declare bounded local environmental `sources` (region, stock id, unit and positive exact amount). The extraction variant permits empty personally held inputs, but must name at least one finite environmental stock. Environmental source units and their total quantities must exactly match the titled output units and quantities; a recipe cannot claim more extracted material than it commits. Distinct optional personal consumable inputs remain supported. Sources must be co-located with the worker and unique within the recipe. The scheduler validates actual configured stock units; pure previews reject missing, incompatible or insufficient stock.

At the start boundary, the ledger uses the existing MacroWorld `commitInteraction` with a single exact worker role, real stock costs, and no population creation or state transition. This is a committed resource-consuming occurrence, not a social encounter or an observation. The ordinary production-start activity contract remains unchanged for recipes without environmental sources. The extraction start consumes environmental stock at once, before another worker can commit the same material; optional personal input postings and custody debits replay from the same journal event. It does not credit personal output until the normal production finish at the exact due tick. The ledger verifies the exact participant, resource debit, historical pre-stock, prior stock cause, recipe, conditions, postings and custody. Forged or missing extraction debits fail replay. The finish references the start; interruption or expiration loses committed stock under the existing conservative work-loss policy. No refund, salvage or uncommitted reserve is fabricated. The material is considered committed work-in-progress/loss for reconciliation, not a separately transferable work-in-progress inventory.

The opt-in `createReferenceMarket({productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true})` variant starts with zero raw input in all personal accounts. Each of two environmental reserve stocks contains twelve exact lots, while accessible stock starts empty. Existing ResourceNetwork finite-input recipes move one lot of the same unit per two ticks into accessible stock, capped at two accessible lots, subject to an independent recharge-access condition. The two existing customer individuals each have a standing-assent one-tick extraction recipe, at the same two-tick cadence, requiring the extraction-access condition and assigned group. The scheduler uses the shared activity commitments, so extraction can preclude negotiation during its active work window. Completion makes raw lots available to the existing upstream market. Specialists still appraise procurement and transformation endogenously; extraction itself intentionally uses a standing-assent control, not a learned choice or a complete opportunity-cost model. Optional production learning also records extractor work reliability. The existing twelve monetary notes and initial finished-goods stocks are unchanged. Source stocks do not appear in personal title holdings until completion. Prior reference modes retain their behavior.

Reference summaries separate environmental reserve, accessible stock, committed stock, extracted output and pending-or-lost quantity from personal upstream inventory, input trades, conversion consumption and finished production. Exact material reconciliation per raw unit is opening environmental stock = remaining reserve + accessible stock + cumulative committed extraction; committed extraction = completed output + pending-or-lost stock; extracted output = remaining titled raw stock + actual conversion input consumption (in this scenario without other raw sinks). The ledger's ordinary per-unit balancing accounts continue to reconcile independently. Neither recharge nor extraction can mint currency. The reserve recharge operator is deliberately a finite transfer, not a calibrated rainfall, ecosystem, geology, agriculture or infinite-resource model; no claim of indefinite sustainability is made. Its cadence, opening quantities and standing work policy are explicit synthetic reference assumptions.

Verification: **9/9 focused production/custody/activation test bodies passed in adapted V8** at `86d1145a44355ac715e43ccfc544bd3b12f33bb6` (seven previous, two new). Tests exercise actual source with synthetic stock/account/event and scheduler fixtures; new cases cover preview purity, competing workers for one finite stock, delayed output, custody, exact source/output equality, invalid source bindings, expired work and depletion. Two additional native full-engine regressions at `c9cdf9f3964e3f762ebe7d106c877de734b216f6` exercise ResourceNetwork recharge, actual world stock debits, causal links, timed extraction, checkpoint restoration, finite reserve exhaustion, material reconciliation, forged evidence rejection and independent recharge/extraction outages. These are committed but not executed natively in this increment. Expected full-suite count is 610. No remote CI invoked.

Local:
```powershell
git pull --ff-only
node --test historical-simulator/physical-production.test.mjs historical-simulator/reference-market.test.mjs
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

Next: connect extraction choice to competing personal activities, including future exchange utility, actual work effort and observed resource availability. Introduce physically bounded renewal with explicit source/sink budgets and environmental rates, and compare extended circulation in finite and renewable scenarios without hidden inventory creation. Continue actor-known procurement discovery and historical forecast authentication; calibrate only against observed outcomes after the mechanisms are integrated.


### Motivated extraction and exclusive prospective activities v1

Temporal v2 prospective uses optionally declare `exclusive:true`. An attempted exclusive use reserves branch-local activity time from its start until completion (an instantaneous use occupies its start tick). Another exclusive use starting before that reservation ends is skipped as `committed-elsewhere` before any outcome is sampled or asset spent. Unfunded or previously blocked actions acquire no reservation. Work reserves time regardless of its eventual success; a completed delayed use releases the projected reservation at its completion boundary, before newly starting uses. Simultaneous intentions retain deterministic identifier order; the bounded portfolio search can omit competing uses rather than depend on that order alone. Unmarked uses retain their existing behavior, and the reference mechanism does not claim to model all possible concurrency, effort or multi-resource labor constraints.

Productive appraisals can now pin `exclusive:true` on a valued recipe. The historical proof includes that exact work-use property and replay rejects substitution or omission. Existing nonexclusive recipes retain their contracts. The authoritative ActivityCommitments instance still independently arbitrates actual work and participating negotiation availability; projected time does not create an actual reservation. Physical extraction still requires finite stock, exact worker authority, condition/group eligibility and a fresh feasible preview, even if perceived benefit is positive.

The optional `createReferenceMarket({productive:true,productionChoice:true,temporal:true,upstream:true,sourcing:true,extractionChoice:true})` variant replaces standing extraction assent with independently replayable temporal v2 appraisal. Each extractor considers three scheduled consumption opportunities, an immediate note purchase and a later exchange of their own raw material for a finished good, plus the present extraction opportunity. The reference trade menu is deliberately narrow: one public counterpart and one exact lot, with the actor's own exact assent and settlement experience combined into a forecast. Trade opportunities are included only when the locally observed speech channel is available; actual negotiation remains independent. Extraction completion yields raw inventory, not direct need fulfillment. An exclusive extraction start competes with immediate commerce; later trade can use extracted raw stock only after completion. Trade receives finished goods into the branch budget, which subsequent consumption may use. Failed trade retains tender. No intrinsic utility or price is assigned to raw stock. The work appraisal uses a strictly positive gain threshold (minimumGain zero), an explicitly chosen synthetic decision policy, not a calibrated effort cost or a price adjustment. A nonzero configured threshold remains available in general valued recipes. Optional production learning supplies completion probability from own work history, otherwise the previous idealized reference certainty is retained. Local source, condition and experience anchors are carried in work evidence.

The actual extraction recipe continues to consume environmental material at start and credit title and custody only at completion. Standing-assent extraction remains a comparative control. The new reference option requires sourcing and pins the valuation and exclusivity policy in recipe configuration and scheduler restoration. No automatic trade or future use is authorized by the appraisal. The future barter forecast is a supplied actor-attributed projection, not independent historical authentication of all negotiation observations or a guaranteed counterpart opportunity. Actual protected commitments and current availability still gate execution. Physiological exertion, rest, variable labor hours, competing travel/employment providers, and more general opportunity discovery remain separate development work. Finite recharge is unchanged; no renewable stock is created.

Verification: **28/28 focused actual-source valuation test bodies passed in adapted V8** at `2d367a2d9d32228a2969422d2c82bceab827f2a0` (26 prior, two new), covering competition between immediate trade and extraction, use of completed output in a later exchange, rejection when existing commerce is equally useful, absent downstream demand or failed completion, exclusion during work, release at completion, unfunded attempts, invalid exclusivity and historical work proof substitution. One additional full-engine test at `4e400cd5029f6213eefd0b0b58898883a780238b` uses a zero-note control to isolate barter, checks available but unused stock in surplus/communication-loss cases, positive appraised extraction in scarcity after communication restoration, mandatory proof, causal stock links, checkpoint parity, conservation and tamper rejection. It remains unexecuted natively. The last user-confirmed native baseline is 606/606; the four extraction/recharge tests from the preceding increment and three tests in this increment await native confirmation (expected 613 tests). No remote CI invoked.

Local:
```powershell
git pull --ff-only
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

Next: confirm native extraction and motivated sourcing integration. Extend shared activity competition to actual effort, rest and other productive/nonproductive alternatives using bounded actor-attributed schedules, rather than independently rewarding work. Model physically bounded environmental renewal and explicit environmental budgets; compare finite and renewable reference scenarios over longer periods. The current economy remains exhaustible.


### Native extraction regression corrections (2026-12-09)

The user's native run of the 613-test candidate reported two failing reference-market tests. The recharge outage assertion expected two post-recovery cycles by tick 8, although the outage persisted through the settled tick 5 boundary. The actual scheduler correctly executes only the tick 7 recharge before tick 8. The corrected regression asserts one resumed cycle at tick 8, a second by tick 10, and the exact recharge event ticks [1,7,9] for each unit. No resource-network or scheduler behavior was modified.

The motivated extraction failure was a real reference-appraisal defect, not an incorrect expectation. When the last consumption was unmet, the reference extraction provider initialized the cumulative service metric at zero. Subsequent due debits drove the value negative, saturating its lower-bound pressure at one. Even successfully obtaining and consuming a future meal could leave the pressure unchanged. Extraction now uses an explicitly prospective service-fulfillment index: start at the model target of two, subtract one per future due requirement, add one per projected fulfilled requirement. Past unmet consumption remains historical evidence; it is not silently carried as an unlimited negative physiological balance. This changes the extraction reference provider only, not the generic force registry, other reference market policies, exchange forecast probabilities, or productive eligibility threshold. A physiological debt model requires separate explicit state and recovery behavior. The corrected provider's service-accounting contract is pinned in scheduler configuration, intentionally rejecting extraction-choice scheduler checkpoints produced with the old policy rather than silently resuming under changed semantics.

An adapted execution of the actual extractionDecision source and actual force/valuation/search/appraisal modules reproduced the old scarcity gain of zero and the corrected gain of 0.08333333333333326 using a controlled zero-inventory observation, prior missed requirements, and 5000 BPS assent and settlement forecasts (2500 BPS combined). Stocked, unavailable-channel and already-owned-raw-material controls all retain zero gain and decline. The native integration regression now also checks the recorded prospective measurement baseline. No remote CI used. The amended full native suite still contains 613 tests and awaits rerun; do not claim full acceptance until confirmed.


Native confirmation (2026-12-09): the user reports all tests passing after the recharge timing and extraction-service accounting corrections, consistent with the expected **613/613** suite at `4ecc32cea6a398da9b834a4132b1a740e5c46c59`. No new detailed log or printed checkout SHA was supplied. This is the current user-confirmed native baseline; no remote CI invoked.

### Bounded environmental renewal v1

`resource-renewal.mjs` provides an opt-in stock-dependent renewal operator over existing MacroWorld stocks. It does not replace ResourceNetwork transfers, extraction, title/custody or production. Each explicitly configured stock has one renewal policy with a named external boundary, carrying capacity, positive rational growth coefficient, per-step maximum, optional cumulative boundary budget, explicit cadence and optional environmental condition requirements. Up to 4096 distinct stock policies are supported per installation. Exact BigInt arithmetic determines the discrete stock increment:

```
room = capacity - stock
growth = floor(stock * room * growthNumerator / (capacity * growthDenominator))
renewal = min(room, growth, maxPerStep, remainingBoundaryBudget)
```

Zero stock and stock at or above capacity receive no renewal. An insufficient fractional increment rounds down rather than inventing a minimum growth quantum; scenarios must choose appropriate units/resolution. There is no hidden reseeding, catch-up growth after outages, unlimited per-step injection or depletion reset of the cumulative budget. A null cumulative budget explicitly models ongoing external supply subject to the stock-dependent rate, cadence and carrying capacity, not a closed mass/energy system. The stock is a scalar reference quantity, not a biological population simulator, hydrology model or empirically calibrated resource process. A future scenario may select alternative operators or use explicit material/energy transformations. No universal operator registry is introduced.

`ResourceRenewal` derives issued quantity and previous renewal from the validated authoritative resource-flow journal, using an incremental mechanism cursor. Pure previews do not mutate world state. Successful execution commits a workerless MacroWorld production flow with the named external boundary, exact output stock credit, conditions and causal anchors. Evidence pins the normalized policy, preceding cumulative issued quantity, new total, increment and preceding renewal event. Replay independently recomputes each successful event at its historical pre-stock and pre-condition boundary, rejects duplicate successful renewal at the same tick, incorrect cadence, inconsistent boundary/quantity/policy, exhausted budget, missing causes or forged evidence. It does not assert that every omitted eligible renewal was executed; scheduler execution and checkpoint parity cover that separate contract. `installResourceRenewal` schedules periodic activations, pins normalized policies on checkpoint restoration and reconstructs issued totals from world history rather than trusting a separately serialized budget counter. External source/sink reconciliation is exact in declared stock units; it does not claim general physical conservation across differently typed stocks.

The reference market adds optional `renewable:true` (requires `sourcing:true`) and `renewalBudget` (null or nonnegative BigInt, per raw unit). The finite sourcing control is unchanged. Each existing reserve begins with twelve lots, has carrying capacity twelve, growth coefficient 2/1 per two-tick step and maximum increment one lot. Renewal runs before existing finite recharge and extraction, and depends on independent renewal-access. These are explicit synthetic reference parameters, chosen to exercise a continuing rate-limited supply and eventual exhaustion under finite budgets, not inferred California ecological rates. Existing extraction choices, custody, negotiation and transformations are unchanged. When renewal is enabled, each source summary includes journal-verified `renewed` and the physical raw-unit identity is opening reserve + external renewal = reserve + accessible + committed extraction. Existing reconciliation of completed extraction and titled material continues. Currency is unaffected. Standing extraction is used in the integrated long-duration supply controls to isolate environmental throughput; this does not establish an indefinitely viable endogenous economy or an empirically realistic renewal rate.

Verification: **3/3 new renewal test bodies passed in adapted V8** at `dfbed935a122df819ab06c05edb43238d9651728`. The harness recursively loaded the actual MacroWorld, ActivationScheduler, history, lifecycle, selection, ownership, and renewal source modules with adapted module imports, structuredClone and Node assertion/test adapters; no synthetic world or scheduler fixture substituted for these modules. Tests cover growth arithmetic, extinction, carrying cap, finite budget across harvest and outage, exact historical reconstruction, no duplicate same-tick renewal, checkpoint slicing/restore, mismatched policy rejection and forged budget evidence. Two additional reference-market integration tests at `e3499480546c6dd88f6144b6e15c8b2d37dfc9cb` exercise extraction beyond initial reserves, explicit external flux, title/material and currency reconciliation, independent renewal outage and finite budget exhaustion, and restored scheduling. Those two tests await native execution. Expected native count: 618. No remote CI invoked.

Local:
```powershell
git pull --ff-only
node --test historical-simulator/resource-renewal.test.mjs historical-simulator/reference-market.test.mjs
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

Next: introduce explicit individual effort and recovery in competing activities (distinct from cumulative service fulfillment), with a reusable bounded work/rest operator and persistent physiological state. Extend opportunity discovery and upstream supplier selection beyond fixed bindings. Then use comparative multi-horizon experiments to examine the actual coupled economy: extraction, renewal, consumption, specialization, unmet need, material losses, trade and money circulation under finite/renewing supply and disruption. Do not equate ongoing resource supply with economic sustainability or tune prices to targets before testing the coupled behavior.


### Persistent nonlethal effort and timed recovery v1

The existing lifecycle reserves continue to govern survival and exhaustion state transitions. Nonlethal activity capacity is separate from those reserves and from the prospective service-fulfillment metric. `activity-effort.mjs` defines bounded, explicitly modeled individual effort profiles: actor, capacity, initial available effort, rest duration and rest recovery. Up to 4096 configured individuals are supported, with sparse state only for those whose activities commit. This is not a per-population enumeration. Exact integer quantities are reference effort units, not calories, hours of sleep or an empirically calibrated physiology. Zero available effort is a work-feasibility restriction, not a lifecycle transition.

The optional economic configuration `effort` pins these profiles and requires a positive, capacity-bounded effort cost on every physical production recipe assigned to a configured actor. A recipe cannot declare an effort cost without its actor's profile. `EconomicLedger.previewProduction` evaluates current capacity and outstanding work/rest before commitment; committed work debits effort in the same production-start journal event as material and custody debits. A failed or interrupted completion does not refund effort. Actual work remains reserved through its due tick even if production finishes earlier within that tick; no overlapping rest or other effort-bound work can bypass the reserve. The scheduler treats unavailable effort as ordinary infeasibility, not an error. Existing unconfigured recipes remain unchanged.

`EconomicLedger.effortState(actor)` returns a defensive current-prefix state; `rest({actor,phase,start,assent:true},{expectedRevision})` commits exact rest start or finish participation. Start reserves a bounded duration but provides no immediate recovery. Finish must reference the exact start, occur at its due tick, retain the same region and involve an eligible human; only then is available effort restored, capped at capacity. A missed finish expires without credit and a later rest can be attempted. Both phases retain previous effort event as a causal predecessor. Ledger replay reconstructs work debits, rest timing, recovery and capacity from validated history; it does not trust scheduler counters. Direct ledger methods enforce the effort-local work/rest exclusion independently of scheduler commitments. Rest checks location and eligibility at endpoints, not continuous presence, interruption between endpoints, actual sleep, nutrition, health or biological recovery.

`installEffortRecovery` provides a separate reusable decision adapter over the existing ActivityCommitments instance. It requests explicit boolean assent from a configured provider, rejects world mutation during that decision, respects protected and active commitments, schedules recovery only after a committed rest start, and releases the shared reservation on completion or blocked completion. Its profiles, cadence, priority and provider policy are checkpoint-bound. Other activity providers must participate in the shared commitment system to be excluded; the ledger is not yet a general arbiter of unrelated travel, commerce, employment or all physiological costs.

The opt-in reference market `effort:true` requires productive and productionChoice modes. Four individuals have capacity and initial effort 3; each extraction/manufacturing start costs 2. A one-tick rest restores 2, with the explicit reference policy to request rest at available effort <=1. The rest adapter checks once per tick before work and market activity. This intentionally authored recovery threshold is a control, not a claim of endogenous rest choice. Productive appraisals retain their current needs model and do not yet compare explicit prospective effort balances or recovery trajectories. Actual fatigue restricts feasibility; rest competes through shared commitments. No passive replenishment, arbitrary effort refund, inventory creation or change to prior modes is introduced. The summary exposes current individual effort and completed rest count. Future work should bind prospective effort and recovery to motivational appraisal and shared activity competition rather than rely on fixed thresholds.

Verification: **3/3 focused actual-source test bodies passed in adapted V8** at `c0b700146b23f0eef0d6920e8b923022ae50110c`, exercising the real effort operator, ActivityCommitments and rest activation adapter with a synthetic external ledger/scheduler fixture. Cases cover exact debit, nonlethal depletion, invalid actor/cost, exclusive work/rest, delayed bounded recovery, interruption, expiry, defensive reads, protected commitment conflicts and release. Two additional full reference-market tests at `a8f16f3a3842cf186a666461519af8ee0f2c6d30` cover actual effort-bound extraction, rest recovery, stock conservation, checkpoint continuation, interrupted relocation and tampered work/rest evidence. These are committed but unexecuted. Attempted recursive loading of the complete reference-market dependency graph exceeded the connector's per-call tool limit; no claim of end-to-end execution is made. The 613/613 native baseline remains the last user-confirmed result; five renewal tests and five new effort tests await native consolidation (expected 623 reported tests). No remote CI invoked.

Local:
```powershell
git pull --ff-only
node --test historical-simulator/resource-renewal.test.mjs historical-simulator/activity-effort.test.mjs historical-simulator/reference-market.test.mjs
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

Next: confirm native renewal and effort integration. Extend temporal-v2 portfolio budgets with separate exact physiological effort availability and delayed recovery; verify productive appraisal against authoritative current reserve and actor-known competing activities. Replace the reference rest threshold with an explicit comparison of work, recovery and other opportunities. Then expand discovery and run comparative longer-horizon economic experiments. Do not confuse the reference effort unit with the existing survival reserve or claim physiological calibration.


### Prospective effort budgets and motivated recovery v1

Temporal v2 optionally accepts `timeline.effort: {capacity,available,metric?}` as a separate exact BigInt physiological capacity, never a tradeable holding. The capacity is positive and bounded by Number.MAX_SAFE_INTEGER for optional measurement conversion; availability is an exact nonnegative quantity at or below capacity, or null for unknown. The optional metric binds the effort quantity to a configured motivational measurement. It cannot also be an asset-reserve binding, an independently supplied measurement, an exogenous checkpoint change or an ordinary use effect. Without a metric, effort constrains feasibility but adds no intrinsic pressure. Existing snapshots without effort retain their public result shapes.

An exclusive delayed use may declare a positive `effortCost` to be debited at its start in every attempted outcome, even if work ultimately fails. Material affordability and activity availability are checked before spending. An explicit delayed exclusive rest use (`effortRest:true`) may have outcome-specific positive `effortRecovery` credited only at completion, capped at capacity. Rest is skipped when no recovery is needed. Projected work reserves effort-dependent activities through its completion tick, matching ActivityEffort; successful rest frees that capacity on completion, while missed rest retains the effort commitment through the due tick. Unfunded or insufficient-effort intentions create neither expenditure nor reservation. The branch trace and sampled checkpoints expose separate effort quantities when configured. Unknown effort fails closed for dependent actions. General exclusive time, actual ActivityCommitments and authoritative production/rest feasibility remain separate constraints. No automatic passive recovery, monetary conversion, or fictitious transferable effort asset is introduced.

`production-valuation.mjs` extends the existing work appraisal and known future productive-use projection with exact effort costs. The new `recoveryUse`, `assessRest` and `verifyRestValuation` operators appraise explicit rest against bounded competing portfolios using the same temporal v2 pressure, constraints and expected benefit comparison. Both work and rest proofs record the supplied opportunity menu and selected with/without-action portfolios. Work appraisal requires the exact configured effort cost, exclusivity, current authoritative effort capacity/availability and causal predecessor when the recipe is effort-bound. Optional effort profile `valuation` and `metric` pin a rest policy; committing rest under this policy requires an eligible replayable proof with exact duration, configured recovery, actor/subject/time, current effort state and historical anchors. Rest recovery probabilities remain actor-attributed projections. For both action types, independent feasibility and actual journal effects still govern execution. The supplied future competing menu is not an authenticated complete future schedule, and alternative opportunities' costs/probabilities are not independently certified merely by replaying their appraisals.

The existing effort-enabled reference control now includes exact effort in productive appraisal and prospective upstream manufacturing uses; its threshold rest policy remains available. A new `effortChoice:true` option requires `effort:true` (and motivated extraction if sourcing is enabled). It uses a four-tick bounded menu of three scheduled consumption opportunities, one possible later barter from actor-local history, and a competing rest or known work opportunity. The reference model adds a distinct effort pressure (target 3, scale 3, channel weight 0.25 relative to need weight 1); future service accounting starts at its requirement target rather than accumulating clipped debt. Both work and rest use strict positive gain rather than a fixed fatigue threshold. Rest can relieve fatigue directly or enable future work; a sufficiently beneficial work opportunity can instead justify exertion. The choice provider remains deliberately narrow and synthetic: known counterpart and cadence, local condition observations, idealized certainty of rest, no full day-plan search, no empirical physiological calibration, no nutrition-dependent recovery, and no universal arbitration across travel/employment and other providers. Upstream exchange projections do not yet enumerate future rest plans; they respect the observed effort budget. Earlier effort-enabled work proofs lacking effort binding may not replay under the changed policy; prior non-effort reference modes are unchanged.

Verification: **35/35 selected actual-source test bodies passed in adapted V8** at `4fcb85d5942735dcce4f4b7fd9fbe3c3019e7a66`: 28 existing subjective/temporal/production valuation cases, four new effort-valuation cases, three existing effort/recovery cases. The recursive harness loaded 19 actual modules with adapted ESM imports, structuredClone and Node test/assert adapters. New cases cover delayed uncertain recovery enabling work, failed-rest boundary, work effort expenditure despite failure, cap, missing/unknown reserve, no double spending, rest versus urgent work, and tampered current effort/work cost/recovery terms. The full market test at `3df356125cac87a507af5db96fe57105b52520eb` exercises actual fatigued supplier recovery, later work, checkpoint parity and proof tampering; it awaits native execution. Attempts to load larger dependency graphs in one connector call hit its per-call tool limit, so no full-market or full-suite execution is claimed. Available older regression logs contain 599-test results, not a new 623-test run. Last user-confirmed native baseline remains 613/613. Five renewal tests, five effort/recovery tests and five tests in this increment await native consolidation (expected 628). No remote CI invoked.

Local:
```powershell
git pull --ff-only
$tests = Get-ChildItem historical-simulator -Filter "*.test.mjs" -Recurse
node --test $tests.FullName 2>&1 | Tee-Object -FilePath historical-engine-regression.txt
```

Next: consolidate native verification before expanding. Establish a comparative experiment runner for the coupled reference economy, with finite/renewing supply, standing/motivated extraction and recovery policies, disruption branches, material/effort/time reconciliation, throughput, consumption deficits and monetary circulation across horizons. Use those measurements to identify the next architectural bottlenecks rather than presume sustainable circulation. Then expand actor-known opportunity discovery, independently authenticate important forecasts, and integrate further activity providers and explicit biological recovery inputs.


Native confirmation (2026-12-09): the user reports all tests passing after prospective effort and motivated recovery, consistent with the expected **628/628** suite at `28329d5a8ef411820276a9fea23becd3a2b9c949`. No detailed new log or independently printed checkout SHA accompanied this confirmation. This closes the fifteen-test renewal/effort verification backlog and supersedes the 613-test baseline. No remote CI invoked.

### Comparative reference-market experiment harness v1

`market-measurement.mjs` reads the existing reference-world journal, current validated market summary and initial configuration without modifying economic behavior. It distinguishes observed requirement opportunities from fulfillment, unmet requirements and per-person/per-good consecutive missed requirements. A miss run counts consecutive observed due requirements, not elapsed starvation time or unobserved requirements after loss of eligibility. Settlement outcomes and negotiation actions are counted separately. Settled outgoing account debits measure units transferred, and the sum of note debits measures realized monetary turnover (each debit counted once, not added to its matching credit); it is not GDP, income, a price index or an estimate of unrecorded exchange. Per-actor note sends and receipts remain separate. Production and extraction are counted separately from recovery, with starts, matched completions, pending starts through the due tick, missed completions after the due tick, and scheduled elapsed commitment ticks (not measured work attendance). No inactivity is fabricated into a declined or failed attempt.

Each sample reconciles per-unit ledger balances, unchanged reference note supply, opposing note flows, observed fulfilled requirements against actual consumption, unmet/settled counts, environmental opening stocks plus explicit renewal against remaining stocks plus cumulative committed extraction, completed extraction against committed and pending/lost quantities, raw title inventories against completed extraction and production input consumption, finished goods against initial stocks, production and consumption, and individual effort against work expenditure and completed recovery. Exact quantities remain BigInts. These are reference-scenario accounting identities, not a proof of general physical conservation or arbitrary economic domain validity. A nonzero residual stops an experiment instead of smoothing or repairing the observations.

`market-experiment.mjs` supplies `normalizeExperiment`, `runMarketExperiment`, `compareExperiments` and `referenceExperimentSuite`. An experiment has an explicit named market configuration, up to 64 strictly increasing positive sample ticks (maximum horizon 1000), and up to 32 nonoverlapping nonadjacent outages per condition. The runner applies an outage or restoration **after** all activations at the specified tick; effects begin on subsequent activations. It collects cumulative samples and interval deltas, scheduler work counters, learning diagnostics, exact intervention event IDs, and final world/scheduler checkpoints. It can use a bounded scheduler budget and reconstruct world and scheduler at a selected intermediate tick. Comparisons require matching sample times. Execution counters count scheduler activity and exclude the separately logged intervention mutations. Reference measurements are derived by scanning cumulative event prefixes; the bounded small-population harness is not a scalable streaming analytics subsystem.

The standard suite contains seven progressively coupled controls: finite-standing, renewable-standing, renewable-motivated, renewable-learning, renewable-threshold-rest, renewable-valued-rest, renewable-valued-rest-outage. Standing describes extraction, not manufacturing: manufacturing is still independently appraised in all seven. Finite versus renewable changes renewal alone; the next contrast adds motivated extraction; the learning contrast enables both negotiation and production learning (their separate effects require additional ablations); subsequent contrasts add effort feasibility with threshold recovery, then the joint effort/rest appraisal policy, then a speech interruption. Default sample ticks are 4, 12, 24, 36 in the library suite, with speech disabled after 12 and restored after 24. These are synthetic scenario controls, not claims of historical calibration or a randomized causal study. Individual runs are deterministic under the same initial configuration and interventions. The harness does not yet run multiple seeds, derive statistical confidence, track prices of heterogeneous bundles, or attribute all causal differences to one mechanism.

Native Node CLI:
```powershell
git pull --ff-only
node --test historical-simulator/market-measurement.test.mjs historical-simulator/market-experiment.test.mjs
node historical-simulator/run-market-experiments.mjs --horizon=36 > market-experiments.json
```

The CLI defaults to seven scenarios and samples at one-quarter, one-half, three-quarters and the full horizon, with a speech outage from the settled one-third boundary through the settled two-thirds boundary. `--scenario=renewable-valued-rest` restricts execution to one control; `--budget=100` and `--restore=12` exercise execution slicing and restoration. Progress and compact outcome summaries go to stderr; stdout is a JSON report with decimal strings for BigInts, numbers for ordinary counts/rates, cumulative and interval diagnostics, configurations and adjacent comparisons. Final full checkpoints remain available in the library API but are omitted from the CLI report to limit size. Upload the JSON report for analysis of real coupled behavior; no simulated outcome is asserted merely from configuration. For the complete native regression, use the existing recursive Node command. Expected test count is 633.

Verification: two actual-source measurement test bodies passed in adapted V8 at `d3c34a0c805d36bddd76b1ab3830ce1aacb6247c` using synthetic journal/summary fixtures. One additional actual-source specification test passed at `fd60a9271b83f4f501d8369dd6d08d2cb9dd053c`; CLI syntax checked. Two full-engine tests at `055057cf2319bedd34771486c996daaef3dc5167` cover real market execution, scheduler slicing and checkpoint parity, and independently interrupted speech with continued standing extraction. They await native execution. The full coupled seven-scenario experiment has not yet been executed in this environment because the complete reference-market dependency graph exceeds the connector's per-call tool limit. The last confirmed native baseline remains 628/628. No remote CI invoked.

Next: collect the native experiment report, inspect per-interval and individual results for persistent material or liquidity bottlenecks, missed requirements despite available productive capacity, unproductive reservation/recovery cycles, and stalled trade. Use those observations to select the next implementation changes (particularly opportunity discovery, coherent future activity schedules, or physical production/consumption constraints), rather than impose price or throughput targets. Extend the harness with explicit ablations and historical data calibration only after examining the observed coupled behavior.


### First coupled economic experiments: upstream deadlock (2026-12-09)

The user supplied native CLI reports `market-experiments.json` (36 ticks) and `market-experiments-long.json` (100 ticks) for the seven original controls. All 70 sampled states reconciled. All seven controls consumed precisely the opening 22 finished lots, fulfilled 22/144 requirements at tick 36 and 22/400 at tick 100, and completed zero manufacturing cycles and zero raw-material trades. Standing finite/renewable extraction completed respectively 24/36 lots at tick 36 and 24/100 at tick 100; all motivated variants completed zero extraction. All 12 notes remained in the system; gross note transfers totaled two. Standing scenarios settled six trades, motivated variants seven, all by tick 9; no subsequent sample interval recorded further consumption or settlement. In the 100-tick learning controls without outage, 127 learning choices replayed, 114 experience-driven, three changed rankings, without restarting circulation. Effort-enabled controls retained full effort and completed no rest. The outage control therefore measures interruption of an already stalled economy rather than successful economic recovery. These are reported native experiment observations, not a full native regression log; last confirmed full-suite baseline remains 628.

Actual-source controlled appraisal reproduced a concrete defect: upstream negotiation and non-effort-choice manufacturing still initialize the service measurement to zero after a missed requirement. At saturated pressure, subsequent requirement debits and partial future fulfillment produce no marginal benefit. At the existing four-tick horizon, unchanged need weights and minimumGain 0.1, a manufacturer with one note, no finished goods or raw materials and an available known future work opportunity values acquisition of one raw lot for one note at zero with the old baseline, versus 0.75 at tick 10 and 1/3 at tick 11 using the prospective-service target of two. Given one raw lot, actual productive appraisal gain changes from zero to 0.75/5/6 respectively. These are controlled appraisal experiments with certain completion and no alternative trade forecast, not evidence that an actual counterparty will assent.

The optional reference flag `prospectiveService:true` (requires upstream) corrects only the two remaining reference measurement initializers, using target two for future service accounting. Existing controls remain reproducible and the new negotiation and production provider policies are pinned on checkpoint restore. Extraction and effort-choice work/rest already use future-service accounting. No generic force, minimum gain, forecast probability, monetary supply, recipe output, production cadence or demand adjustment is made. The flag is an explicit comparison, not a claim of restored circulation.

The reports reveal further independent hypotheses to test: a raw seller with ample notes may see no benefit from additional notes over a bounded horizon; direct exchange of raw input for finished goods cannot bootstrap after all finished stocks are depleted; immediate purchase forecasts may displace useful extraction despite unavailable finished stock. Actor-known opportunity evidence and contingent exchange/production chains require further examination; the aggregated reports alone do not establish the exact refusal cause. Also the configured two manufacturers each produce at most two finished lots per two-tick cycle, while four actors require eight total lots per cycle: even perfect execution has a 50% steady-state physical throughput ceiling under these synthetic parameters. That is separate from the current zero throughput and must not be disguised by motivational nudging.

Run the isolated service correction against the saved original reports:
```powershell
git pull --ff-only
node --test historical-simulator/market-service-accounting.test.mjs historical-simulator/reference-market.test.mjs historical-simulator/market-experiment.test.mjs
node historical-simulator/run-market-experiments.mjs --horizon=36 --service=prospective > market-experiments-service.json
```
The new CLI switch applies the flag to each selected control and suffixes scenario IDs with -prospective-service. It leaves the original CLI default unchanged. Focused actual-source regression passed 1/1 in adapted V8 at `851e54163f0a24e47541845c99e674b3b82ba028`; one additional native reference checkpoint policy regression remains unexecuted. Expected full native count is 635. No remote CI invoked. Next inspect the corrected experimental report before altering exchange behavior, focusing on whether procurement resumes and whether a bilateral value/coordination deadlock remains. If it does, capture actor-attributed refused/abandoned offer appraisals and relevant opportunity menus, then test evidence-grounded multi-stage exchange, procurement and future monetary use rather than inventing a guaranteed return or preset price.


### B4d4 intentional agency and active market contact

The generic intention, arrangement and directed-contact mechanisms now
support an end-to-end reference loop: form a goal, deliberately pursue
contact, communicate a proposal, independently appraise and respond,
reappraise both parties at performance, execute an actual occurrence,
and separately recognize goal fulfillment. Failure, refusal, cancellation,
missed attendance, changing fatigue, retry and inconclusive completion
are explicit alternatives. Intentions and arrangements reconstruct
from committed history; active search consumes exclusive actor time and
does not reserve the target or guarantee awareness or cooperation.

The opt-in reference-market `--contact=directed` policy integrates
persistent acquisition intentions, bounded search experience and
conditional physical acquisition forecasts. It requires
`--service=prospective --purchase=prior --extraction=remembered`
with a compatible non-effort scenario. Passive alternatives use the same
remembered route, terms and explicit contact prior. The 18-tick actual
coupled active/passive ablation completed in adapted V8 with exact
reconciliation and restoration parity: both fulfilled 26/72
requirements, settled seven exchanges, completed four extraction and
two manufacturing cycles and conserved all 12 notes. No directed search
was selected (32 appraisals, maximum gain 0.02085 against unchanged
minimumGain 0.1). A controlled positive-choice regression separately
exercises intention formation, exclusive search and observed acquisition
feedback; its exchange observer is synthetic, not a physical settlement.
See [prospective-agency-design.md](prospective-agency-design.md) for
implementation boundaries, verification commits and native commands.
Native full-suite execution remains pending for B4d4; no remote CI
used. Next extend deliberate arrangements to future supply exchanges
and dynamic motivational/psychological feedback, rather than force
search through threshold changes.


### B5a and first B6 candidate acceptance matrix (2026-12-09)

The optional `--preferences=contextual` policy binds actor-local
persistent shortfall-salience observations to effective downside
weights in negotiation, production, extraction and directed acquisition.
Dated source/version/anchor snapshots support deterministic historical
replay. Per-force mappings are authored illustrative operators;
elapsed-time relaxation and actor-specific experience change preference
without changing objective holdings or forecast probabilities. The
derived-product cache uses declared context identity and expiry, not
global world revision. This is a first contextual preference binding,
not the full dynamic belief/memory model.

The named `--suite=prospective` experiment matrix provides fourteen
scenarios and thirteen explicitly matched contrasts, including the
rotated standing positive controls. All fourteen actual-source
18-tick scenarios completed in adapted V8, all seventy sampled states
reconciled, all conserved twelve notes. Matched motivated extraction
reduced standing extraction from 18 to 4 cycles with the same 26/72
fulfilled requirements and two completed manufacturing cycles.
Observed ordinary purchase forecasts improved 22/72 to 26/72 and
zero manufacturing to two; later stages did not improve final
throughput. The speech outage did not alter final totals, so recovery
is not established. Contextual preferences produced nonzero actor
state in 61 of 92 negotiation menus and changed appraisals; exact
checkpoint, sample and diagnostic parity held after restoration.
Twenty-eight focused regression bodies plus the B6 matrix structure
test passed in adapted V8. No remote CI used.

```powershell
node historical-simulator/run-market-experiments.mjs --suite=prospective --horizon=18 --diagnostics=decisions > market-b6.json
```

The matrix pins policy switches; use `--scenario=motivated-contextual`
to run one named case. See [prospective-agency-design.md](prospective-agency-design.md)
for all results, scope, and local regression commands. B6 is now
executable but not accepted: explicit future supply arrangements,
broader dynamic context, informative disruption and long-horizon
checks, native full regression, geographic/browser and scale
acceptance remain outstanding. Do not treat isolated adapted runtime
passes as full H6 completion.


### B6 staged supply and capacity extension

The prospective-agency candidate now includes optional physical input
advances against agreed future output. Exact independently appraised
terms, real balanced title/custody transfers, ordinary manufacturing,
future delivery, missed repayment and deterministic checkpoint replay
are covered by controlled regressions. The coupled market uses remembered
capability and bounded funded-return experience; it does not compel
funding, manufacture or repayment. The original B6 matrix is preserved;
`--suite=prospective-supply` adds staged supply and capacity controls.
The capacity control doubles manufactured output per input from two
to four lots without changing the extraction policy, input or cadence.

At tick 18, the original-capacity contextual staged market fulfills
26/72 requirements; the capacity-sufficient version fulfills 44/72.
At tick 36 the corresponding totals are 26/144 and 80/144. The latter
continues manufacturing (16 completed cycles) and settles 29 immediate
trades. Neither staged market selects an advance under the unchanged
0.1 minimum gain. Seven new test bodies passed using actual-source
adapted V8; the native suite still needs rerunning. See
[prospective-agency-design.md](prospective-agency-design.md) for
mechanisms, matched results, limitations and native commands.


### B5b/B5c and repeated physical financing

The opt-in contextual importance policy independently changes
effective per-force pressure weights using dated actor-specific
persistent observations. It does not change the objective deficit,
hard constraints, outcome probabilities or minimum gain. The
commitment-readiness policy adds a soft preparatory concern for an
actual funded, open one-lot promise; it affects production,
negotiation and discretionary consumption without restricting title
or guaranteeing repayment. In the original-capacity market, importance
alone produces two advances and two defaults at tick 18. Adding
readiness produces four advances, four actual repayments, four
manufacturing cycles and 28/72 fulfilled requirements. At tick 36
eight advances have all returned, with eight manufacturing cycles
and 38/144 fulfilled requirements. An actual post-funding speech
outage from tick 8 to 12 produces two defaults and stagnation
through tick 36; recovery is not yet established. Combining downside
sensitivity and importance remains a negative financing result.
The parameters are illustrative and the original gain threshold
and return prior remain unchanged.

`--suite=prospective-context` adds independent importance cases;
`--suite=prospective-commitment` adds readiness and the funded-return
outage (25 cases, 28 matched contrasts at horizon 18). The original
suites remain unchanged. Thirty-four focused/new and existing
actual-source adapted V8 regression bodies passed at af65ff0.
Native full-suite and expanded matrix verification remain pending.
See [prospective-agency-design.md](prospective-agency-design.md)
for exact scope, results, limitations and commands. The next
behavioral gap is extraction appraisal of future staged financing
opportunities after default; H6 integration gates remain open.


### B6 staged extraction and post-default recovery candidate (2026-12-09)

Native confirmation: the user reported all tests passing and supplied
market-b6-commitment.json. The 25 scenarios and all 125 sampled
states reconcile at the CLI's 0/4/9/13/18 boundaries. The reported
importance-only, readiness, and funded-return outage cases match
the previous adapted execution: respectively 2/0/2, 4/4/0, and
2/0/2 advances/returns/defaults, with 26, 28, and 26 fulfilled
requirements of 72. The report is an experiment report, not a
separate enumerated native test log.

The optional stagedExtraction policy adds an actor-known future
physical advance as an extraction opportunity, alongside direct
barter and ordinary sale/manufacture/purchase. Failed contact or
formation spends no raw material; actual projected funding
spends it even if return fails. A later receipt is conditional on
successful funding and scoped joint return experience. It is not
a reservation, new asset, enforced promise, or guarantee of
post-default recovery. Wide conditional work portfolios retain
distinct route choices under the existing 512-plan cap. The
original commitment matrix and threshold/prior remain unchanged.

--suite=prospective-recovery adds five matched forecast variants
(30 scenarios, 34 contrasts at the default disrupted horizon).
--diagnostics=recovery retains compact extraction forecasts,
work selections, staged transfers and preparedness decisions
without full negotiation menus or combinatorial proof snapshots.
See [prospective-agency-design.md](prospective-agency-design.md)
for assumptions, verification and native commands. Four new
actual-source focused tests and the isolated matrix structure
test passed, along with eleven existing subjective valuation
tests; native coupled execution and full regression remain
outstanding. No remote CI used.


### B6 native recovery result and contact-timed extraction ablation

The supplied native prospective-recovery report executed all 30 cases
and 34 matched comparisons at tick 18; all 150 samples reconciled.
The separate 36-tick outage run reconciled all five samples. None of
the five staged-extraction variants changed its matched control's final
fulfillment, extraction, manufacturing, immediate settlements or
arranged supply totals. In 90 extraction choices across those variants,
neither best portfolio selected staged funding. The longer outage run
remains at 26 fulfilled of 144 requirements, two extraction and two
manufacturing completions, two funded defaults and no further exchange.
After restoration at tick 12, the route is estimated but work gain is
nonpositive. Aging out default evidence does not restart extraction.

The older extraction menu evaluates a delay-zero note purchase using
conditional exchange experience without establishing a current contact,
while raw barter and staged funding are delayed. The opt-in
contactTimedExtraction flag replaces both direct tenders with
same-completion-tick, contact-adjusted alternatives, grounded in own
recorded messages and remembered capability. This is an isolated
opportunity-construction correction, not a changed gain threshold,
physical yield or reliability prior. The reference does not read
counterparty stock or assert contact is guaranteed.

--suite=prospective-contact-timed adds five matched variants (35 cases,
40 contrasts with the default disruption). Recovery diagnostics now
include best feasible per-opportunity portfolios with and without
work, attempt/receipt probabilities and gain against best retention,
excluding portfolios where the use is only listed and never attempted.
These diagnostic views do not alter or enter the replayable proof.
See [prospective-agency-design.md](prospective-agency-design.md) for
verification and native commands. Full new coupled execution is pending.


### B6 contact-timed native result and bounded service continuation

The supplied native contact-timed matrix has 35 cases and 40 contrasts;
all 175 samples reconcile, as do the five samples of the 36-tick outage
run. Importance-only and outage variants each extract four rather
than two lots by tick 18; importance+readiness extracts six rather than
four and fulfills 30 rather than 28 requirements. Downside+readiness
and sufficient-capacity variants retain their final totals.

The long outage variant recovers after extended stagnation, with
34/144 fulfilled versus 26/144 previously, eight extraction completions
versus two, six manufacturing completions versus two, and six funded
arrangements with four returns and the two original defaults.
The extractors fund again at tick 26 from retained raw stock, then
extract again at ticks 29 and 35. Currency remains conserved and
untransferred. The result is neither full recovery nor evidence
that financing was selected in the extraction portfolio itself.

The next opt-in terminalServiceExtraction policy appends one bounded
subsequent service episode to the reference extraction appraisal.
Residual stock can enable a later option instead of receiving a
fixed intrinsic material bonus. The episode selects one known
exchange or retention after each observable prefix outcome, before
sampling its own outcome, then consumes actual remaining projected
lots against explicit service requirements. The same force registry,
importance, downside and constraint policies score that episode.
No event or authoritative asset is created by the forecast.

--suite=prospective-terminal preserves all 35 prior controls and 40
contrasts, adding five single-flag variants and the matched outage
comparison (40 cases, 46 contrasts). Recovery traces include the
terminal policy and chosen work/retention route distributions and
expected physical service. See prospective-agency-design.md for
scope, invariants, verification and commands. Full native coupled
execution of the new continuation remains pending.


### B6 reference behavior consolidation and local H6 verification (2026-12-09)

Native terminal-service reports supplied by the user:
`market-b6-terminal.json` (40 scenarios, 46 contrasts, 200 samples)
and `market-b6-terminal-outage-36.json` (one scenario, five samples).
All 205 sampled states reconcile. Independent inspection of the
uploaded reports recomputed physical material balances, note balances,
actor work totals, all 46 comparison rows at each of their five
checkpoints, and the terminal route selection/receipt masses. The 35
previous contact-timed scenario reports are structurally identical,
including diagnostics, to the corresponding runs in the new matrix.

Matched terminal continuation results at tick 18:

| Control | Extraction before/after | Manufacture | Fulfilled / 72 |
| --- | --- | --- | --- |
| Importance | 4 / 4 | 2 | 26 |
| Importance + readiness | 6 / 8 | 4 | 30 |
| Downside + readiness | 4 / 6 | 2 | 26 |
| Sufficient capacity | 8 / 10 | 6 | 44 |
| Outage + readiness | 4 / 4 | 2 | 26 |

Settlement, monetary transfer and arranged-supply counts are unchanged
in all five contrasts. The 36-tick outage result retains 34/144
fulfilled, eight extraction completions, six manufacturing completions,
six advances, four returns and two historical defaults. These are
matching aggregate outcomes, not identical event histories.

At tick 5 actor zero's terminal service expectation increases from
0.1197875 to 0.125 with new extraction; the current best retention
portfolio falls back to note tender in 0.125 of prefix probability
mass, whereas the work portfolio has raw barter available in all
branches. Gain changes from zero to 0.000434375. This shifts work
earlier in all five variants; three finish with two additional raw
lots without forcing further transactions. The 90 standard and 36
extended terminal forecasts include 34 and 12 selected work or
retention portfolios respectively with multiple conditional terminal
routes. No further outcome tuning is indicated by these results.

The B6 behavioral experiment scope is sufficiently demonstrated to
enter final acceptance. B6 is NOT yet marked fully accepted: the
latest native regression and long-horizon checkpoint replay are
pending. More elaborate adaptive policies, recursive instrumental
motives, unknown opportunities, carrying/effort composition,
physiological calibration and sustained real-world economic modeling
are deferred extensions, not requirements to make this reference
economy prosperous. H6's broader geographic, HTTP/browser, and
production-scale gates remain independent.

New `market-acceptance.mjs` independently audits compact reference
reports; verifies sample boundaries, opening and ongoing material
balances, physical service, actor work, notes, recorded residuals,
activity counts, interval deltas, arranged-supply counts, outage
interventions, selected terminal choices and exact forecast terms,
probability mass and report/matrix coverage. It checks a reference
four-actor production/sourcing fixture only. It does not authenticate
event anchors, independently replay a world journal, or establish
psychological or historical truth from compact JSON. The verifier
is read-only and does not add output targets. The native
`verify-market-acceptance.mjs` CLI reads the uploaded reports in UTF-8
or BOM-marked UTF-16LE and pins the actual suite configuration.

New `market-acceptance-integration.test.mjs` exercises the audit
against actual generated runs and verifies full final checkpoint,
trace, sample and intervention parity under budget-one restoration at
tick 26 of the extended outage. The existing tick-8 restore/diagnostic
parity tests remain included. The latest acceptance audit unit tests
passed 4/4 actual-source test bodies in adapted V8; the five new
modules/entry points were syntax checked with import/export adaptation.
Independent Python checks of the actual uploaded reports are distinct
from execution of the new JavaScript verifier. New native audit CLI,
native coupled tests and full regression have not yet been executed.

Local native verification driver `run-h6-verification.mjs` discovers
all .test.mjs files recursively (including HTTP tests), records Git
HEAD, tracked worktree changes, Node/platform and test file count,
and propagates native gate failures. Optional --browser and --scale
run existing browser and integrated geographic/town workloads.
Omitted gates are explicitly reported as not-run. Workloads record
measurements and validate their invariants; wall-clock performance
and full H6 feature acceptance require separate review.

```powershell
git pull --ff-only
node historical-simulator/verify-market-acceptance.mjs market-b6-terminal.json market-b6-terminal-outage-36.json
node historical-simulator/run-h6-verification.mjs 2>&1 | Tee-Object -FilePath historical-engine-h6-regression.txt
# With local Playwright configured, run the remaining gates:
node historical-simulator/run-h6-verification.mjs --browser --scale 2>&1 | Tee-Object -FilePath historical-engine-h6-acceptance.txt
```

No remote CI was used. Full B6 acceptance requires successful native
report audit and coupled regression/replay; broader H6 acceptance
requires reviewing all native integration, browser and scale evidence
and explicitly tracking remaining architecture limitations.


### Native H6 regression and scale evidence (2026-12-10)

The supplied Windows Node v26.4.0 verification output reports
757/757 native tests passed (117164.9898 ms), zero failed, skipped,
cancelled or todo. This closes the latest coupled regression and
extended restoration test gate, subject to the tested checkout:
the supplied excerpt does not include the driver's opening Git HEAD
and worktree metadata. It is consistent with the preceding B6
acceptance candidate, not an execution of subsequent changes.

All five scale workloads exited successfully. The native results
below are measurements on the user's machine, not throughput
guarantees or population-level detailed simulation.

| Workload | Population | Ticks | Events | Advance ms | RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ring (128 areas) | 40,000,000 | 18 | 8,150 | 2320.56 | 333.09 |
| California (4 areas) | 39,538,223 | 24 | 437 | 166.33 | 69.84 |
| Counties (60 areas) | 39,538,223 | 24 | 3,187 | 949.03 | 177.55 |
| Stress (32 areas) | 32,000 | 48 | 11,918 | 6175.25 | 344.92 |

Ordinary and outbreak branches satisfy the workload invariants;
the stress outbreak reaches 11 areas. The compressed statewide
runs do not represent distinct fully simulated individual lives.

| Town worker households | Days | Citizens | Events | Advance + summary ms | Cold history ms | Indexed | RSS MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 7 | 15 | 1,034 | 245 | 19 | 1,034 | 89 |
| 32 | 7 | 47 | 3,151 | 846 | 40 | 3,151 | 141 |
| 128 | 4 | 175 | 6,569 | 3711 | 84 | 6,569 | 170 |
| 128 | 28 | 175 | 41,003 | 29066 | 147 | 10,000 | 326 |

All town workloads reconcile; each cold citizen query examines
30 candidates. The largest cold query reaches the 10,000 index
budget, not proof that the whole 41,003-event history is indexed.
These are bounded reference workload baselines, not calibrated
performance thresholds. Event-level execution remains the larger
cost in the detailed town.

Both browser processes exited before launching Chromium because
INSPECTOR_PLAYWRIGHT was unset. This is a setup blocker, not a
passed browser test or observed simulator defect. The report
auditor CLI result was not included in the supplied excerpt; retain
that separate B6 acceptance check. Native regression and scale
evidence are now available; H6 browser acceptance remains open.

The browser harness now shares inspector-playwright.mjs, which
honors an explicit INSPECTOR_PLAYWRIGHT entry path, otherwise
resolves a locally installed playwright package via Node module
resolution. It never installs packages or downloads browsers
automatically. Seven standalone native Node v22.16.0 resolver
assertions passed against a source file matching Git blob
31838c80987b5253b57eb5ec00b4a8943b992b27, including explicit
override, package resolution, missing dependency, error propagation,
CJS/ESM fixture imports and invalid export rejection. These are
resolver checks, not actual browser execution.

The driver accepts --browser-only to rerun just the two browser
gates; other gates are reported not-run for that invocation.
No engine source or benchmark policy changed in this increment.
If Playwright is not already installed in a local workspace, use
an isolated temporary installation rather than adding a production
simulator dependency:

```powershell
git pull --ff-only
$pw = Join-Path $env:TEMP "he-playwright"
npm install --prefix $pw --no-save playwright
$env:INSPECTOR_PLAYWRIGHT = Join-Path $pw "node_modules\playwright\index.js"
node (Join-Path $pw "node_modules\playwright\cli.js") install chromium
node historical-simulator/run-h6-verification.mjs --browser-only 2>&1 | Tee-Object -FilePath historical-engine-h6-browser.txt
node historical-simulator/verify-market-acceptance.mjs market-b6-terminal.json market-b6-terminal-outage-36.json
```

If an existing Playwright install is available, reuse it instead
and ensure its Chromium binary is installed. No remote CI was used.


### B6 accepted; exact native H6 baseline confirmed (2026-12-10)

The complete user-supplied historical-engine-h6-regression.txt and
historical-engine-h6-acceptance.txt establish the same exact clean
tracked checkout: 7e9f91d497004013cf2e2b500743e6f9fee616da,
Windows x64, Node v26.4.0, 174 test files. Two independent native
invocations each report 757/757 passing, no failures, skips,
cancellations or todos (119703.054 and 117164.9898 ms).
Both explicitly pass the B6 coupled acceptance and extended
post-outage budget-one restoration cases, terminal matrix and
coupled checkpoint cases, and town/geographic HTTP integration.
All five scale gates pass in the second invocation as documented
above. Both browser gates remain setup-blocked in that invocation;
neither reached Chromium. No new browser result is supplied.

The separately supplied native verify-market-acceptance.mjs JSON
reports status report-integrity-passed: 40 matrix runs, 200 samples,
46 comparisons, 90 terminal choices, 34 adaptive portfolios;
one extended outage run, five samples, 36 terminal choices and
12 adaptive portfolios. The extended result is 34/144 fulfilled,
eight extraction and six manufacturing completions, six advances,
four returns and two defaults. The standalone audit output itself
does not print a Git SHA or Node version.

**B6 reference behavioral and native acceptance: CLOSED.**
All previously specified B6 gates are now evidenced. This does
not promote opt-in reference policies to defaults or claim
historical calibration, general stochastic planning, arbitrary
resource/motivation recursion or composition of terminal service
with effort and carrying. Preserve these as deferred extensions.

**H6:** native regression, HTTP integration and reference scale
gates passed at the pinned source; browser acceptance remains
open. Subsequent browser harness changes are not part of that
native regression baseline; engine source is unchanged. Run only
the two browser gates after configuring Playwright, using
run-h6-verification.mjs --browser-only. Do not repeat the market
matrix, report audit or full native suite solely to resolve
browser setup. After actual browser success, review H6 scope
and close the milestone. The existing roadmap then proceeds to
H7 durable versioned archive/checkpoints, compaction and
integrity, followed by H8 host-safe live scheduling and budgets.
No new behavioral expansion or milestone renumbering is needed.


### H6 final reference acceptance (2026-12-10)

The user-supplied browser-only run at clean tracked HEAD
a6b707c8cce3004e0edb10cb425c60090c46ddd1, Node v26.4.0,
Windows x64, 174 test files, passed both browser gates:
town 1179 ms and geography 10598 ms. The town suite verifies
controls, disruption, household inspection, citizen paging,
occurrences and reset. The geography suite verifies authored
geography, nine views, citizen/occurrence selection, branch
fork and timeline restore, detailed city, weekly schedules,
commerce, competing opportunities, temporal forces, institutional
capacity, organizations, interpersonal contacts, epistemic
diagnostics and consolidated governance. No browser failures.

Together with the two clean 757/757 native regression runs
and five scale passes at
7e9f91d497004013cf2e2b500743e6f9fee616da, and the separately
passed 41-run B6 report audit, all eight driver gates have
now passed across the two pinned revisions. The intervening
changes are limited to browser harness/driver and documentation;
no engine or benchmark policy changes. This is combined
evidence, not a claim that one invocation passed all eight
gates or that the entire native suite ran at the browser SHA.
No remote CI used.

**H6 reference milestone: ACCEPTED. H7 is the active milestone.**
This closes the defined reference delivery, not every societal
domain, historical calibration, full biographical reconstruction,
production-scale detailed simulation or host integration. The
existing optional model policies and all documented limitations
remain. The detailed town maximum case is a baseline, not
a frame-time guarantee. H7 must preserve exact authoritative
occurrences, identities and causal relations, even if their
storage representation changes. H8 and H9/H10 remain separate.
No merge to main or terrain changes.

### H7A — Opt-in segmented checkpoint storage (2026-12-10)

Added checkpoint-segments.node.mjs without changing the authoritative
world, scheduler, codec, history projections or existing v1 file API.
The new adapter stores a versioned hashed manifest and immutable,
content-addressed byte chunks in a shared sibling directory. Event and
change ranges are independent; completed pages remain stable across
append-only saves. It verifies all required data before returning the
ordinary checkpoint, and supports explicit legacy import/export.

The initial publication protocol uses file sync, no-clobber hard links
and manifest rename (POSIX directory sync; Windows directory durability
not guaranteed). No recovery catalog, GC, runtime paging or incremental
encoding CPU claim yet. See h7-archive-design.md for limits, concurrency
semantics and byte metrics. Native H7A verification is pending:

```powershell
node --test historical-simulator/checkpoint-segments.node.test.mjs
```

### H7B — Generation publication and explicit recovery

The opt-in writeCheckpointGeneration(directory, checkpoint,
{expectedGeneration}) API publishes immutable numbered manifests.
No-clobber publication gives one winner per predecessor even with
competing writers. readCheckpointGeneration selects latest or a
specified generation; recoverCheckpointGeneration explicitly reports
failed newer candidates and catalog gaps. No implicit fallback, GC,
generation pruning or historical mutation. See the H7 design for
bounded scans, platform caveats and recovery semantics.

Five isolated H7A native storage test bodies passed on Linux Node
v22.16.0 against verified source blobs. The two full-engine test
bodies and generation tests require subsequent verification.

### H7B/C — Native storage checks and incremental benchmark

Ten isolated native storage test bodies passed against verified
source blobs at b393f60dafda03e4183cbcc435fee5956c134ae9. New
process-exit and independent process contention tests cover the
generation publication boundary. An optional --segmented flag on
history.bench.mjs measures initial/incremental/unchanged generations,
retained file sizes and exact restore/query parity. No new runtime
history paging or compaction claim.

```powershell
node --test historical-simulator/checkpoint-segments.node.test.mjs
node --expose-gc historical-simulator/history.bench.mjs --segmented
```

Native isolated verification at 80953e7922a01cced2516fb917f5f847a88a0516:
13/13 selected storage test bodies passed under Linux Node v22.16.0,
including abrupt child exit and independent-process contention.
Exact adapter/test/codec blobs verified; unused engine imports
stubbed. The two real engine integration bodies and native
reference benchmark remain unverified. See H7 design for an
isolated incremental byte-count smoke measurement and limitations.
H7A/B/C implementation is present but reference acceptance is
pending; do not begin modifying runtime history representation
until native continuation/fork parity is established.

### H7D — Runtime journal abstraction

Windows native segmented tests passed 15/15 and both reference history
benchmarks passed. Use --archive-page-rows=32 to exercise prefix reuse.
MacroWorld now uses host-neutral append-only paged journals with explicit
budgeted encoding, bounded decoded cache, unchanged IDs/cursors and
checkpoint shape. See H7 design for limits; native regression pending.

Seven focused runtime journal/index tests and opt-in --compact
reference benchmark added. Existing queries remain synchronous
and exact; syncPage({budget}) offers explicit bounded index catch-up.

```powershell
node --test historical-simulator/history-journal.test.mjs historical-simulator/checkpoint-segments.node.test.mjs
node --expose-gc historical-simulator/history.bench.mjs --segmented --archive-page-rows=32
node --expose-gc historical-simulator/history.bench.mjs --ticks=120
node --expose-gc historical-simulator/history.bench.mjs --ticks=120 --compact
```

Five selected new test bodies passed actual-source adapted V8
execution; two full-engine bodies and native regression remain
pending. See H7 design for exact verification scope. Run
node historical-simulator/run-h6-verification.mjs for the
periodic full native regression after the focused tests.

### H7D — External page storage

22/22 focused native tests and user-reported full regression passed.
The 32-row reference archive reused 13 objects on incremental save.
In-memory compaction preserved exact history but increased measured
peak RSS and query cost; it remains opt-in.

Added synchronous host-neutral archiveHistory({store,budget}) and
NodeHistoryPageStore (shared immutable checkpoint chunk namespace).
Explicit eviction, verified read-back, bounded decoded cache and no
GC. Native tests and external benchmark pending:

```powershell
node --test historical-simulator/history-page-store.node.test.mjs historical-simulator/history-journal.test.mjs historical-simulator/checkpoint-segments.node.test.mjs
node --expose-gc historical-simulator/history.bench.mjs --ticks=120 --external
```

### H7E — Streamed generation capture

New checkpointParts APIs pin immutable journal prefixes and copied
state, and writeCheckpointGenerationFromParts publishes bounded
pages without building all journal arrays or retaining all encoded
payloads. openCheckpointGeneration reads a pinned generation one
verified page at a time; full world restore is still materialized.

```powershell
node --test historical-simulator/checkpoint-stream.node.test.mjs historical-simulator/history-page-store.node.test.mjs historical-simulator/history-journal.test.mjs historical-simulator/checkpoint-segments.node.test.mjs
node --expose-gc historical-simulator/history.bench.mjs --ticks=120 --external
node --expose-gc historical-simulator/history.bench.mjs --ticks=120 --external --streamed
```

Seven source-level checks passed in adapted V8, including pinned
prefix and failed-publication preservation against a test store.
The expanded 32-body focused native suite, external/streamed
benchmark diagnostics and periodic full native regression remain
pending at this increment. See H7 design for exact scope.

### H7E — Paged restoration and direct immutable references

32/32 focused native tests passed before this increment. External
eviction reduced live heap by about 37% versus expanded journals.
New restoreCheckpointGenerationPaged validates every row through
the shared world validator without constructing complete journal
arrays. Streamed generation writer directly reuses aligned verified
archived pages and re-audits their chunks without decoding rows.
Native tests and longer diagnostics pending.

```powershell
node --test historical-simulator/checkpoint-stream.node.test.mjs historical-simulator/history-page-store.node.test.mjs historical-simulator/history-journal.test.mjs historical-simulator/checkpoint-segments.node.test.mjs
node --expose-gc historical-simulator/history.bench.mjs --ticks=120 --external --streamed --paged-restore --persistence-only
node --expose-gc historical-simulator/history.bench.mjs --ticks=480 --external --streamed --paged-restore --persistence-only
```

Added opt-in paged HistoricalRun fork, zero-cache sequential
validation, and periodic stage samples for persistence-only
diagnostics. Eight selected adapted-V8 source checks passed.
39 focused native bodies and full regression pending at this
increment. See H7 design for limits and verification scope.

### H7 — Native regression and sustained workload gate

796/796 native tests passed after the pinned-prefix test correction.
Browser and geographic scale gates not rerun. Remaining gate:
sustained reference workload and performance review.

```powershell
node historical-simulator/run-h7-acceptance.mjs
```

Optional `--expanded-control` adds a 480-tick expanded comparison.
No engine changes; does not rerun the completed native regression.

### H7 — Accepted (2026-12-10)

796/796 native regression tests reported passed. Clean tracked
HEAD 587e8d88e814b885bbdd53f3c5c66738dab177ba passed both
paged reference workloads and the 480-tick expanded control.
At 48,573 events and 96,458 residue records, external storage
reduced retained live heap by 69.1% (124.3 to 38.4 MiB) and
measured peak RSS by 66.4%; historical queries and validation
cost more. All 378 complete pages were external and directly
referenced, only two partial tails encoded, unchanged generation
published 91,751 manifest bytes. Exact bounded row/state parity
and archive replay passed. See h7-archive-design.md for measurements,
limitations and verification provenance. H8 is now the next
milestone; see h8-live-scheduling-design.md. No engine changes in
the acceptance/handoff commit.

### H8A — Cooperative work admission

The opt-in scheduler path charges planner reconciliation separately
from lifecycle jumps and activations, checks admission before expensive
work, and reports logical debt, readiness and atomic overrun telemetry.
The legacy advance contract and checkpoint format are unchanged.
Host logical demand is explicit; no elapsed-time-dependent causal rules.

```js
import { LiveSimulationDriver } from "./historical-simulator/live-scheduling.mjs";
const driver = new LiveSimulationDriver({ scheduler });
driver.requestThrough(120n);
const slice = driver.slice({ workBudget: 32, timeBudgetMs: 4, clock: () => performance.now() });
// Only slice.ready proves the current boundary settled; slice.complete
// additionally requires the requested target to have been reached.
```

Use the scheduler directly or the driver for live slices, not
HistoricalRun.advance/history (which still synchronously catch up).
These are soft admission limits, not preemption or an I/O guarantee.
H8B will split large mandatory operations; H8C will manage archive
readiness. See h8-live-scheduling-design.md for full semantics.

```powershell
node --test historical-simulator/live-scheduling.test.mjs historical-simulator/activation.test.mjs historical-simulator/scenario.test.mjs
```

Native integration and full regression pending.

### H8B — Resumable lifecycle deadline phases (initial)

Cooperative scheduling now resolves at most one due lifecycle leaf
per admitted unit, retains existing hierarchy order and blocks
same-tick activations until every due leaf is processed. The world
rejects public state reads, mutation, checkpoint and legacy advance
while the phase is pending. Only identity, raw logical time and
phase status are available; use the scheduler's readiness result.
A pending phase cannot be checkpointed; a failed phase requires
restoration from a prior settled checkpoint. Legacy lifecycle advance
and checkpoint formats are unchanged. A single leaf is still atomic.
Planner reconciliation subdivision remains open.

Seven H8A test bodies passed actual-source adapted V8 verification
before this increment. Native focused and full regression pending:

```powershell
node --test historical-simulator/live-scheduling.test.mjs historical-simulator/activation.test.mjs historical-simulator/scenario.test.mjs
node historical-simulator/run-h6-verification.mjs
```

See h8-live-scheduling-design.md for precise scope and safeguards.

### H8B — Bounded planner reconciliation

Cooperative refresh is staged across admitted units. Each unit visits
at most reconcileBatch items (default 64) and invokes at most one
provider. Wakeup, task/removal validation and heap application resume
without executing an activation against a partially reconciled queue.
World and scheduler checkpoint/read/write guards cover the phase;
admitted planners retain read-only access to world facts. Provider
callbacks and individual payloads remain atomic, and large raw
planner results can still consume memory. Exact causal rules and
checkpoint formats remain unchanged.

Eleven focused bodies passed in adapted V8 through the due-leaf
increment; four additional focused bodies now exercise reconciliation.
Use the native focused command above and the full regression driver
with no arguments. See H8 design for limitations and next gate.

### H8A/B — Ordered demand and native mandatory-work diagnostic

LiveSimulationDriver retains accepted logical target boundaries rather
than coalescing them based on host speed. A bounded queue rejects excess
demand explicitly; retain and retry rejected boundaries in order.
demand() exports pending targets for separate host persistence.
The latest 15 focused and 16 legacy activation bodies passed adapted
V8 before this increment. Four more focused bodies cover wake/revisit,
fast versus overloaded demand, backpressure and restored demand.

```powershell
node --test historical-simulator/live-scheduling.test.mjs historical-simulator/activation.test.mjs historical-simulator/scenario.test.mjs
node historical-simulator/run-h6-verification.mjs
node --expose-gc historical-simulator/live-scheduling.bench.mjs --ticks=120 --work-budget=32 --reconcile-batch=64 --time-budget-ms=4
```

The diagnostic compares exact state, journal rows and scheduler state
against legacy acceleration with the same logical boundaries, and
reports slice/atomic latency and backlog. Memory is combined for
two worlds; no optional work, persistence or production deadline
claim. Native gate pending. See h8-live-scheduling-design.md.

### H8A/B — Source-level verification and integration gate

19 focused scheduling bodies passed adapted V8, and the reduced
coupled diagnostic reproduced exact state, every journal row,
scheduler state and queue statistics (100 regions, 24 ticks,
13,777,000 individuals, 563 events, 588 changes). It admitted
2313 work units across 73 slices and ended with zero debt.
No native timing or memory result. The direct cooperative API
also now rejects changing an unfinished accepted target.
Twenty focused bodies, full native regression and the 120-tick
native diagnostic above are the next integration gate. H8B operator
subdivision and H8C/D/E are not accepted or complete.

### H8A/B — Native mandatory reference gate passed

816/816 native regression passed; clean diagnostic HEAD cec1963,
139,516,000 represented individuals, 4971 events / 4996 changes,
exact legacy/cooperative parity and zero final debt. 637 slices,
P50/P95/P99/max 0.780/1.154/1.462/16.005 ms with one overrun.
Largest atom was reconciliation (12.283 ms); no specific provider
attribution yet. See H8 design for complete provenance and limits.

### H8C — Separate mandatory stages and derived archive readiness

`HistoricalRun.advanceCooperative(options)` completes authoritative
stages without eager index sync. `historyReadiness()` reports settled
ledger target and indexed cursor. `syncHistoryCooperative(options)`
admits bounded occurrence catch-up only when no accepted mandatory
target remains. `slice({workBudget,timeBudgetMs,clock,historyBudget})`
shares a single budget, mandatory first; historyBudget defaults to 0.
`queryHistoryReady(method,input,{allowPrefix:true})` can explicitly
read the indexed historical prefix without catch-up. Present
availability requires a complete index. Legacy APIs are unchanged.
Per-event hook work and query/I/O costs remain atomic.

```powershell
node --test historical-simulator/live-history.test.mjs historical-simulator/live-scheduling.test.mjs historical-simulator/scenario.test.mjs historical-simulator/history-journal.test.mjs
```

### H8C — Optional derived jobs

`run.optionalWork.submit({key,priority,basis,step})` queues trusted,
synchronous derived steps. Default revision basis invalidates
stale projections; explicit `{kind:"prefix",throughEvent}` jobs
receive a capped immutable event reader. A step returns
`{done:boolean,value?}`; completed/failed/invalidated results
are returned to the host, not persisted. Higher priority first,
equal-priority rotation, cancel/reprioritize and capacity rejection.
Optional callbacks cannot mutate world or scheduler through
public execution APIs. Queue capacity defaults to 256;
`run.configureOptionalWork({capacity})` changes an empty queue.

`run.slice({workBudget,timeBudgetMs,clock,historyBudget,optionalBudget,
optionalOrder:"history-first"})` shares one admission; mandatory
work always precedes archive/jobs, optional defaults to zero.
Jobs can also be serviced explicitly at a settled boundary without
accepted mandatory debt. See H8 design for trust and cost limits.

### H8D — Page admission and operator profiling (initial)

`HistoryPageService({scheduler,store,capacity})` provides bounded,
deduplicated prefetch requests and explicit archive maintenance
outside mandatory execution. Service options include work/time,
prefetchPages, archivePages, maxReadBytes (known prefetch bytes)
and maxDecodedPages (prefetch residency). Required reads retain
their synchronous fallback. Publication/read failures are explicit;
opaque byte sizes block finite prefetch byte admission. This is
soft, synchronous maintenance, not asynchronous or hard memory I/O.

```powershell
node --test historical-simulator/live-history.test.mjs historical-simulator/optional-work.test.mjs historical-simulator/history-page-service.test.mjs historical-simulator/live-scheduling.test.mjs
node --expose-gc historical-simulator/live-scheduling.bench.mjs --ticks=120 --profile-operators
```

### H8D — Explicit checkpoint publication

`CheckpointPublicationService({scheduler,captureParts,publishParts,capacity})`
queues bounded requests, admits one settled parts capture at a time,
and leaves publication to an explicit async host call. No publication
on simulation slices; pinned captures survive subsequent simulation.
Failure retains the same parts and expected generation for explicit
retry or discard. No kernel Node dependency or hard capture/I/O bound.

```js
const saves = new CheckpointPublicationService({
  scheduler: run.scheduler,
  captureParts: () => run.checkpointParts(),
  publishParts: (parts, {expectedGeneration}) =>
    writeCheckpointGenerationFromParts(directory, parts, {expectedGeneration})
});
saves.request({key:"save-1", expectedGeneration:0});
saves.capture({workBudget:1}); // only at settled boundary without debt
// Separate host persistence service, outside simulation execution:
await saves.publish();
```

See H8 design for failure and admission semantics.

### H8C/D — Native integration gate

The new coupled diagnostic covers mandatory-first archive debt,
optional revision invalidation and prefix progress, bounded page
publication/prefetch, exact historical queries, pinned checkpoint
publication while simulation continues, and paged restoration.

```powershell
node historical-simulator/run-h6-verification.mjs
node --expose-gc historical-simulator/live-scheduling.bench.mjs --ticks=120 --profile-operators
node --expose-gc historical-simulator/live-history.bench.mjs --ticks=120
```

23 new focused test bodies since the 816 native baseline.
Adapted source checks passed at each implementation increment;
native regression and actual filesystem diagnostic pending.
See H8 design for remaining resource and acceptance limitations.

### H8D — Async page transfer

839/839 native tests and both 120-tick diagnostics passed at
d053bc8. The native archive path produced 19 overruns in 38
sync page publications; interaction planning produced the
largest mandatory atom (13.821 ms). See H8 design for details.

AsyncHistoryPageService separates prepare (admitted immutable
encoded page), transfer (explicit asynchronous put/get/read-back)
and finish (admitted residency install). The Node page store
supports async methods with the same content-addressed format.
Required reads remain synchronous; encoding, hashing and decode
are still atomic. Failed or stale publication cannot evict the
original page. Native filesystem validation pending.

### H8B — Resumable interaction planner

The interaction planner now uses the same deterministic delta
iterator in legacy and cooperative execution. Cooperative
admission resumes at most one provider step per unit; planBatch
(default 32) guides candidate scan subdivision. Unfinished
planner phases remain protected/noncheckpointable. Profile
planner-step:interactions reports resume costs. Individual
preview and world scan helpers remain atomic.

### H8D — Derived index residency and bounded scans

`run.configureHistoryResidency({maxResidue,release})` caps the
optional derived residue index by record count and can release
it for rebuild. Insufficient capacity reports index-capacity;
mandatory stages remain independent. `run.beginHistoryScan(
{mode:"discover"|"available",site,region,after,throughEvent})`
returns a host-owned cursor with `step({workBudget,maxResults})`
for bounded-output exact scans without a full index. Discover
pins a historical prefix, availability pins the current revision.
The scan is linear and each event projection remains atomic.

### H8D — Decoded cache cost policy

`world.configureHistoryCache("events",{cachePages,cacheCodeUnits})`
or the changes journal applies a per-journal LRU page/count
and encoded-code-unit retention proxy, including mandatory
reads. `world.historyCacheResidency()` reports the cost.
Oversized required pages are still read exactly without
retaining them. Reapply host policies after restoration.
This is not a hard JavaScript heap or transient allocation bound.

### H8D/E — Refined native integration gate

Async page transfer, resumable interaction planning, capped
derived index with exact scan fallback, and cache retention
policy are implemented. Native integration includes actual
paged run restore and provider continuation under differing
budgets; 256 simultaneous lifecycle leaves exercise overload.

```powershell
node historical-simulator/run-h6-verification.mjs
node --expose-gc historical-simulator/live-scheduling.bench.mjs --ticks=120 --profile-operators --plan-batch=16
node --expose-gc historical-simulator/live-history.bench.mjs --ticks=120 --async-pages --bounded-index --cache-code-units=1000000 --plan-batch=16
```

Expected 860 native tests. Reference acceptance and actual
measurements pending; synchronous required-read fallback and
atomic work limitations remain explicit in the H8 design.

Refined source checks: 19 new host-neutral bodies passed at
their respective increments. A 100-region, 24-tick comparison
of previous scheduler/interaction source, new unrestricted and
new cooperative execution proved exact encoded checkpoint and
queue-stat parity (13,777,000 represented, 563 events, 588
changes). Native filesystem/restore bodies and performance
diagnostics remain pending.

### H8 — Final reference acceptance (2026-12-10)

Accepted implementation fa519935ab0c7c38f3e8dfb830cc991a9dba8408:
860/860 native tests and both refined native diagnostics passed.
139,516,000 represented individuals, 1000 regions, 120 ticks,
4971 events / 4996 changes, exact parity and zero final debt.
Profiled maximum interaction planner atom fell from 13.8213
to 0.4705 ms and maximum mandatory slice from 17.6557 to
4.1358 ms. Coupled maximum mandatory slice was 6.7317 ms.
38 pages archived; 39 verified async transfers, derived cap
64 then zero, four bounded scans matching 256 records.
Checkpoint manifest digest identical to previous native
diagnostic; native restored-run continuation tests passed.
See h8-live-scheduling-design.md final acceptance for provenance,
complete measurements and residual constraints.

H1-H8 accepted in their respective reference scopes. Hard frame
latency/memory bounds, synchronous mandatory-read fallback,
atomic encoding/verification and host-specific load/recovery
remain explicit limitations. No H9/H10 production game acceptance.
Next: h9-physical-integration-design.md. Closure is documentation
only; prior in-progress status in chronological sections is
historical, not current.

### H9A — Cooperative host boundary (initial)

HostService uses H8 ordered demand and cooperative slices; status
never refreshes planners. No authoritative tick/revision/event cursor
or new command while demand or reconciliation is unsettled. Explicit
settlement after causal ingress; exact latest-command retry is still
available. Version 2 host checkpoints migrate v1; exact tagged wire
format is opt-in alongside legacy JSON lines. Poll uses per-host
ordered lease cursors and observation pins, events support pinned
prefixes; bounded writer and demand capacities refuse overload.
The caller must retain the ordered input suffix from the last durable
checkpoint for recovery. No durable input log or actual game adapter
yet. See h9-physical-integration-design.md for details and limitations.

```powershell
node --test historical-simulator/host-service.test.mjs historical-simulator/host-service-cooperative.test.mjs historical-simulator/host-service.node.test.mjs
node historical-simulator/run-h6-verification.mjs
```

Native verification pending.

### H9A extension — Host-directed temporal inquiry (design)

Hosts may request scoped past/future intervals at a desired resolution,
including committed queries, exact reconstruction, constrained
elaboration, causal explanation, forecasts and isolated branch
simulation. These are distinct from authoritative advancement. Reuse
existing archive, citizen explanation, checkpoint and cooperative
optional-work primitives; preserve pinned basis/provenance, explicit
unknowns and authority classification. See H9 design extension for
invariants, delivery scope and acceptance. Proposed, not implemented.

### H9A — First executable temporal inquiry provider

HostService.inquiryBasis and inquiry expose budgeted pinned historical
interval scans, exact recorded causal traces and constrained occurrence
elaboration without building the derived residue index. Continuations
are caller-owned, no authoritative effects. As-of reconstruction and
forecasting are not yet supported. See H9 design for exact scope.

```powershell
node --test historical-simulator/host-temporal-inquiry.test.mjs
```

### H9A — Master timeline / conditional future render windows

Timeline view, authority frontier, logical boundaries and cached render
coverage are separate. The first optional future window uses an isolated
paged HistoricalRun fork and explicit logical boundaries/signals; it
cooperatively renders bounded selected region/identity projections and
supports cached scrubbing, cancellation, stale-basis reporting and
mandatory-work precedence. Historical inquiry remains pinned/read-only.
No canonical edits or arbitrary as-of reconstruction yet. The H9 design
describes non-destructive clips, constrained paste/override, causal
invalidation and explicit branch adoption as later capabilities.

```powershell
node --test historical-simulator/host-timeline-preview.test.mjs historical-simulator/host-temporal-inquiry.test.mjs historical-simulator/host-service-cooperative.test.mjs historical-simulator/host-service.node.test.mjs
```

Native verification pending.

### H9B — Managed realization lifecycle (initial)

Bounded candidate selection and atomic exact reservation share the
legacy exclusivity map. Explicit beginSpawn/spawnAck, failure/absence,
beginReturn/teardownAck; stale anchors retain exclusivity pending
teardown. Native session/handle uniqueness, read-only reconciliation,
v3 host checkpoints with v1/v2 migration. No causal delegation or
Zomboid hook. See H9 design for recovery limits.

```powershell
node --test historical-simulator/host-realization.test.mjs historical-simulator/host-service-cooperative.test.mjs historical-simulator/host-service.node.test.mjs
```

Native H9B integration coverage includes a returning lease across a
JSON-lines process save/restart. Native test execution remains pending.

### H9C — Initial scenario-admitted physical ingress

Managed active native representations may submit reported observations,
attempts or exact movement/lifecycle effects only under versioned
scenario-owned admission contracts. Exact anchor, handle, lease token,
revision, logical tick and per-lease observation sequence are checked.
Existing exact range operators commit effects with structured provenance;
observations/attempts are assessments, not physical truth. Movement
updates projection anchor; state transition requires native teardown.
Macro execution remains active; provider-specific exclusive delegation,
damage/continuous navigation and durable synchronization remain open.
Host checkpoints v4 read v1-v3. See H9 design for scope and limitations.

Physical contracts explicitly declare ordinal scope, and reference
leaf transfer refuses transit containers; last physical observation
sequence is checked against its retained ledger event on restore.

### H9C — Provider-owned traversal handoff

Opt-in exact single-member scheduled traversal edges may delegate
completion to an active managed physical host. HE retains lane
admission, occupancy, service headway, minimum due, exit conditions
and subsequent itinerary. At due, unresolved delegation holds the
lane without periodic retry; explicit provider-validated arrival or
return resumes execution. Independent lifecycle/environment activity
continues. Active grant evidence and native lease cross-checks
survive checkpoint restore. Generic movement cannot bypass bound
scheduled jobs. See H9 design for limitations.

Managed active native projections can explicitly acknowledge a
macro-driven region change (reanchor), without emitting a second
movement event. Held traversal checkpoint validation includes grant/
hold provenance and pending scheduler task consistency.

```powershell
node --test historical-simulator/host-traversal-handoff.test.mjs historical-simulator/scheduled-traversal.test.mjs
```

Provider-handoff adapted checks: 9/9 new and 6/6 ordinary scheduled
traversal regression bodies passed. Added a fork-isolation test;
native regression remains pending.

### H9D — Paged durable host generations and accepted-input journal

HostService checkpointParts/restoreParts compose host metadata with
H7 paged generations. DurableHostSession publishes accepted commands
and targets before acknowledgment, then replays the hash-pinned
suffix on restart. Ambiguous publication fail-stops. Native save
pins are distinct from native publication. Reference JSON-lines
--durable-new DIRECTORY STREAM / --durable-load DIRECTORY (wire v2).
External single-writer fencing, bounded retained journal, no
implicit rollback or distributed atomic commit. See H9 design.

Explicit missing-object recovery planning and re-synchronization of
recovered publication directories added. Seven initial adapted tests
passed; native filesystem/process tests pending.

```powershell
node --test historical-simulator/durable-host.test.mjs historical-simulator/durable-host.node.test.mjs historical-simulator/checkpoint-stream.node.test.mjs
```

### H9D focused native acceptance / H9E native audit

User-reported Windows Node v26.4.0: 10/10 H9D focused tests passed.
H9D reference scope accepted; full updated regression pending.
H9E starts with a read-only local bytecode inventory rather than
unverified native population suppression. See runtime/historical_host/README.md
and the H9 design. No existing Java/Lua patches changed.

### Development priority change — standalone HE first

Owner direction (2026-12-10): defer H9E/H10 until HE is fully
self-sustaining. H9A–D generic reference infrastructure stays;
the Java transport fixture passed on Windows, one audit unit
test passed and its JDK-dependent companion skipped; actual native
class audit not performed. No further native setup required now.
See reality-roadmap.md §6a for proposed standalone acceptance
criteria. Next implementation: R1 shared semantic/model registry,
coverage inventory and strict recognition; R2–R5 and standalone
timeline work follow. No new game dependencies or changes to
terrain/main.
