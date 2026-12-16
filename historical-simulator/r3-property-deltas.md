# R3 — Perceived property changes

A person can notice a familiar room looks different without identifying anything
that moved. They can also remember a pack getting lighter after forgetting both
weights. In either case, change is information in its own right.

This opt-in standalone HE slice supplies a shared Current / Previous / Delta
projection, a replayable assessment, a change-only TypedMemory binding and a
route availability example. Existing town decisions and saved profiles are
unchanged. No client or COGR runtime dependency.

## Reading a result

Each available value carries its source, observation time, precision, confidence
and unit. Null means unavailable. The six sources are sensed, observed, estimated,
assumed, reported and memorized. Any of these can be wrong. Confidence uses HE
millionths. It represents the actor's confidence, not an accuracy guarantee.

| Symbol | Code | Meaning |
| --- | --- | --- |
| ? | unknown | Insufficient information |
| = | unchanged | No detectable change |
| ≈ | approximate | Difference within the property's tolerance |
| Δ? | suspected | Change suspected, direction unknown |
| Δ | changed | Change recognized without a direction |
| ↑? / ↓? | maybe-up / maybe-down | Direction suspected |
| ↑ / ↓ | up / down | Increase or decrease |
| ↑↑ / ↓↓ | up / down | Substantial or extreme increase or decrease |
| ↕ | fluctuating | A source identified repeated reversals |
| ↔ | replaced | A different value or membership |
| + / − | added / removed | Only additions or only removals |
| ≠ | conflicting | Incompatible accounts of the same observation time |

Use code and magnitude for logic. Symbols are display hints. Detection,
direction, magnitude, confidence, quantification, interpretation and comparison
period are separate. Rising temperature and rising reserves can use the same
arrow. An evaluation such as "worsening" requires an interpretation. A single
pair never establishes a sustained trend or fluctuation.

## Example with no absolute values

```js
import {resolveProperty} from "./property-delta.mjs";

const view = resolveProperty({type:"measurement",unit:"g"}, [{
  source:"sensed", observedAt:45n, confidence:700000n,
  change:{code:"suspected",magnitude:"noticeable"}
}]);
// view.current and view.previous are null.
// view.delta.symbol is "Δ?", direction is "unknown", amount is null.
```

The pure helper accepts up to 64 already accessible samples for one subject
and property in acquisition order. This input is a projection boundary, never
permission to browse historical events. A row carries either a value or an
independent change. An equally recent or newer change takes precedence over
computed differences. Its comparison start (since) may itself be unknown.

* Select by original observation time. A later recall cannot refresh an old
  claim. Last acquired wins ties for display. Contradictory simultaneous
  values yield conflict. An ambiguous earlier baseline is withheld.
* The previous reading must precede the latest by at least the configured
  interval in simulation ticks. The default accepts any earlier tick.
* Pair comparisons conservatively take the lower confidence. This first
  policy is deterministic and uncalibrated. The amount is shown only when
  both inputs specify precision. Approximate inputs yield approximate amounts.
* Numeric, temporal and measurement inputs use fixed-point BigInts. Adapters
  normalize scale and units first. Mismatched measurement units are rejected.
  Tolerance and substantial thresholds are optional and property-specific.
* Ordinal ordering is explicit. Text, categorical, entity and boolean values
  support replacement. Collections compare unordered unique identifiers.
  Spatial and composite inputs use descriptive keys and only detect difference.
  A changed name alone establishes neither a legal rename nor a new person.

## HE usage and history

A trusted versioned source reader validates the semantics of each nominated
actor-owned event. It supplies the subject, source and accessible contents.
Call propertyAssessments(world,binding).evaluate with actor, sources (event IDs)
and expectedRevision to record a snapshot. Causes are sorted. The engine checks
current access, exact participation, common subject, temporal bounds and source
count. Older content needs a contemporary recall or consultation. Source
readers must be pure and must not query live truth to fill in missing facts.

The first adapter, routeAvailabilityAssessments, compares a recipient's accepted
reports and explicit typed recalls for the same edge, mode and topology. An
unseen reopening cannot change the assessment. An altered retelling of the
same observation can produce a conflict. Neither access grants the observer's
private attribution. The caller supplies the accessible evidence window.
Replay verifies that window and its result, not completeness of all perceptions.

Replay and raw historical records are administrative. To remember a change,
register the assessment's memoryBinding() on TypedMemory and explicitly encode
the assessment at its tick. A successful current retrieval can be read through
recalledView(memory,actor,eventId). Only subject, descriptor, magnitude, original
times and decayed confidence survive this binding. It deliberately drops absolute
values, signed amount, interpretation and identities of the underlying witnesses.
Memory access can expire while the historical snapshot remains verifiable.

## Consumer direction

See the [actor information design](actor-information-design.md) for the wider property, preference, inspection and documentation goals. The [health and care case](health-and-care-design.md) applies that direction to professional judgments. Both extend beyond this reference implementation.

Keep acquisition mode, refresh cadence, retention and source priority independent
of type. A future character interface should show recency and source alongside
values, allow estimates, overrides, locks, comparison periods and consultation of
accessible records, and retain the distinction between a working assumption and
objective state. Domain readers can supply errors, habits and observations.
Automatic sensing, documentation, player preferences, differentiated expertise
and action selection in response to a change remain separate work.

From the repository root, run the focused checks with

```sh
node --test historical-simulator/property-delta.test.mjs historical-simulator/actor-property-deltas.test.mjs historical-simulator/typed-memory.test.mjs historical-simulator/navigation-reports.test.mjs
```
