# Model execution generalization — initial source audit

Status: preparatory design, not an accepted H7/H8 implementation. Inspected H6I-E2 source at 00b4794cbc9ec90e08830d4b5ae3ec054dfc6066. Do not replace existing authority or expand isolated economy features. The human-centered requirements in README govern this work.

## Existing seams to preserve and unify

| Concern | Existing implementation | Generalization target |
| --- | --- | --- |
| Identity, ownership and physical effects | MacroWorld, exact range selection, resource/condition and group effects, revision pins | Retain authoritative commit paths; module state may reference identities but never create a second population or ledger. |
| Activation | ActivationScheduler.register(plan, planDelta, execute, saveState, loadState), explicit scheduling, lifecycle deadlines, changesSince | Compile declarative triggers to these existing interfaces; declare read/write dependencies, index requirements and wake keys. Avoid global rule scans. |
| Motivation | ForceRegistry, compileMotivation, scoreForceComparison | Reuse existing subject selectors, measured/candidate pressures and channel comparison; support typed psychological and other domain measurements without interpreting them as omniscient facts. |
| Opportunity composition | OpportunityRegistry/Resolver, registered-opportunities.mjs, rankIndividualChoices, ActivityCompetition | Distinguish discovery, evaluation, reservation/admission, execution and outcome. Unify the separate registered-provider and scheduler-owned departure seams incrementally; do not treat projections as committed effects. |
| Temporal state | TemporalMeasurements, lifecycle/deadline index, ExperienceLedger | Extract/reuse sparse lazy trajectories and bounded time-based update operators. Do not assume a linear rate, scalar ratio or specific clock fits all domains. |
| Relationships and information | SocialLedger, epistemic-context, organizational-authority, associations | Extend beyond scoped contact/report evidence with explicit directed subjective appraisal, beliefs and affect. Received reports are not proof of belief. Preserve individual authorization. |
| Evidence and inspection | projectOccurrence, historicalContract, citizen-history/index/context, pinned inspector queries | Version typed semantic decisions, thoughts, utterances and memory traces. Register relevance selectors with each new evidence type; preserve exact indexing/projection parity and read-only inspection. |
| Geography | geography, geographic-world, local activity, exact transferRanges, route conditions in town providers | Separate containment from navigation and spatial membership. Introduce a shared route/edge and traversal contract; reuse explicit conditions and exact movement before generalizing flow. |

## Proposed incremental model contract

This is a design candidate, not a runtime API. A model manifest should declare a stable model ID/version, required and provided typed capabilities, state schemas and units, activation definitions and effect/occurrence schemas, plus permitted specialized operators. Compile and validate manifests at world/profile initialization, not on each tick. Pin model versions and configuration in checkpoints. Reject unknown capabilities, incompatible schema/units, duplicate ownership, unbound effects and undeclared dependency cycles at load time. Cycles through future scheduled events are legitimate and must not be rejected as synchronous dependency cycles.

Separate model declaration, compiled plan, operator execution, committed effect and derived projection. Evaluations receive explicitly scoped read context; a candidate effect is not an occurrence. Existing world/ledger admission remains authoritative. Use stable ordering and keyed noise; no inspection-dependent randomness. Versioned model and parameter identity must be available for replay. No generic arbitrary-code execution from untrusted templates. Specialized trusted operators may remain imperative, and unsupported model expressions should fail closed.

## First migration experiments (not milestone assignments)

1. **Contract and compiler slice:** map a minimal versioned manifest into existing activation and force interfaces. Test dependency closure, deterministic order, delta activation and checkpoint profile mismatch. Begin with a read-only or already supported effect. Do not add a new generic mutable store before deciding authoritative ownership.
2. **Temporal operators:** compare current sparse fixed-point temporal measurement semantics to the needed accumulation/decay/threshold/saturation operators. Preserve exact existing behavior as a reference; introduce new operators with documented time units and numeric limits. Verify lazy-vs-step equivalence where mathematically defined, clipping, checkpoint stability, deterministic variation and range splitting.
3. **Two existing reference migrations:** select one household provisioning/work rule and one disease/lifecycle rule. Preserve baseline occurrence, identity and resource outcomes under identical input, or document intentional semantic changes separately. Compare activation counts, candidate work and memory. No blanket conversion of all providers.
4. **Psychology reference:** version Five Factor/disposition and appraisal measurements, separate transient affect from accumulated stress, model directed relational updates using observed interaction impact/frequency, record semantic decisions and communication effects only at actual activation. Do not infer beliefs/feelings from a mere contact. Calibrate later using explicit source provenance and alternate policies. Share concepts with COGR, not a runtime dependency.
5. **Navigation and additional societal domains:** share exact route execution and spatial encounter semantics across workers, goods, healthcare access, law/order and group flows. Broaden minimum connected human coverage before optimizing any one new domain in isolation.

## Verification obligations

For every migration: old/new reference comparison, deterministic restore and budget partition parity, no new silent authority, conservation, causal history, bounded sparse work, query-order invariance and explicit provenance. Distinguish actual native local tests from adapted JS source tests. H6 native HTTP/browser/full-regression acceptance remains outstanding; this audit prepares subsequent work without declaring acceptance or changing the runtime.


## Implementation continuation

The first compiler slice is now implemented in `model-execution.mjs` with a standalone data-only example and actual-module regression coverage; see the README model execution v1 increment for scope, tests and limitations. Keep this narrow contract opt-in. Next generalize reusable temporal operators and typed trusted effect admission, then migrate existing behavior with reference parity. H6 native acceptance remains pending.
