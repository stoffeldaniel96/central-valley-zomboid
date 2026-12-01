# Historical / Live Simulator — H1

An independent, headless simulation engine. Central Valley and Project Zomboid are its first consumers, not its dependencies. This workstream is independent of the terrain/elevation branch of development.

## Design commitments

- **World first:** Simulation De Jure supplies a frozen authored baseline, free of Knox, native tableaux and randomized scenario variance. De Facto is the realized historical/live state. Native De Jure remains separately playable under native assumptions.
- **Causal reality:** No blind meta-events. A sound, report, tableau or other observable effect must derive from an occurrence with consistent participants, state changes and discoverable or interactable consequences. Abstract resolution is valid; the absence of visible evidence is not evidence that an event was fake.
- **Proactive generation:** Establish the population and its initial history before observation. Lazy physical realization and constrained elaboration are optimizations, not the primary source of initial history.
- **Persistent identity:** Each citizen is an individual particle, even when processing is batched. Relationships, locations, biological state and history remain associated with that identity.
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

## Next delivery gates

| Gate | Acceptance |
| --- | --- |
| H1 | Deterministic ordering, bounded progression, identity conservation, event causality references, regional queries, exclusive host ownership, regression tests |
| H2 | Seeded synthetic households/citizens and establishments, consistent regional assignments and schedules; repeatable population benchmark at 100k, 1M, then ~40M records; measure memory and throughput before committing to a runtime |
| H3 | Spatial partitions and sparse activation scheduler, local collision/opportunity batches, batch transfer conservation and geographic adapters |
| H4 | Typed event rules and effects, causal graphs, hooks, constrained historical elaboration, independently discoverable residue |
| H5 | Configurable Knox scenario and non-apocalyptic control; infection, mortality, reanimation, evacuation and convergence constraints |
| H6 | Standalone inspector: regional populations, time controls, citizen/event traces and horde flows |
| H7 | Durable versioned checkpoints, deterministic continuation, event log compaction and integrity tests |
| H8 | Live scheduling with mandatory deadlines, preemptible optional work and host-safe resource budgets |
| H9 | Zomboid adapter, exclusive entity realization/return, native event ingress and population reconciliation |
| H10 | Replace ungrounded native meta-events and realize historical tableaux; gameplay tests for save/load, migration and duplicate prevention |

Do not merge to main until the interfaces, acceptance criteria and integration strategy are reviewed. Do not assume old native NPC/Metaworld plans will deliver a usable dependency.
