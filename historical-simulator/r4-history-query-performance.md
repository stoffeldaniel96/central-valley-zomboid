# R4 — selective historical identity reads

## Owner evidence and root cause

The owner-supplied full eight-day route-slack pair passed at `780bdb2`
(control 222,676 ms; enabled 228,589 ms; total 451,265 ms).
Geographic slack changed 41 candidate scores, removed eligibility from 24
cognitive alternatives and changed one winning decision. The enabled case
consumed 23, produced 22, paid 40 and fulfilled 11/48 duties, versus 22,
24, 43 and 12/48 in the corrected control. This is not an employment
improvement. Prospective earnings uses remain the next behavioral slice.

A local Node v24.24.0 CPU profile of the same three-day paired/sliced
route-slack-enabled workload (daily checks, midpoint restoration, and
independent audits) found about 65.41 s of 93.63 s sampled time under
actor-history defensive copying. In particular, route opening repeatedly
copied large cognitive-choice graphs while looking for obstruction
observations and preceding movement boundaries that were almost always
small records. The reference simulation therefore became progressively
slower even when the population and per-day activities were bounded.

## Implementation contract

`MacroWorld.entityHistory(ordinal, after, {before, kinds, mechanisms})`
now optionally restricts the exclusive event-ID frontier and matches the
union of selected event kinds and IDs of mechanisms, before cloning
matching participant-owned records. Mechanisms match any activity,
interaction, flow, movement or opportunity identifier on the event.
Without selectors the historical query behaves as before; an empty
selector selects nothing. The prior exact membership semantics, stable
journal ordering, independent defensive copies and immutable external
page boundary remain unchanged. Invalid selectors are rejected, rather
than accepting a callback into journal internals.

Destination history, obstruction observations, work/return/rest
interruptions, employment explanations and economic re-admission guards
use the same historical predicates with the narrow query. No authority,
conditions, cause links, historical checks, ranking or replay pass is
removed. No new persistence layer, duplicated journal, index or cache is
added. The underlying bounded query still scans journal rows; a scalable
sparse mechanism/identity index is a distinct future optimization if
profiles demonstrate it is needed.

R4 now emits the completed day and elapsed wall time to stderr, including
the subsequent audit and completion phases. JSON stdout and its default
full paired execution remain unchanged.

## Validation

Local three-day profile sampled 26.52 s after the selective query (about
3.53x faster, 71.7% reduction), including concurrent focused-test load.
Time under identity-history defensive copying fell from 65.41 s to 0.14 s.
Machine-specific timings are observations, not acceptance thresholds.
An additional test checks exact identity/selector/frontier parity against
unfiltered reads on restored and compacted journal pages, including copy
isolation and invalid selectors. Existing targeted daily-town, destination,
and R4 tests passed (115 tests); the final selector validation also passed.

No changes to scenario configurations, reference valuations, employment
policy, payment, production, obligations, or diagnostic acceptance criteria
are included. H9E/H10 remain deferred.

The complete optimized local eight-day route-slack pair finished in
57,434 ms (control) and 58,724 ms (enabled), total 116,158 ms.
Its JSON matched the owner-supplied 451,265 ms result exactly after removing
only scenario elapsedMs and rssMiB. Local end-of-scenario process RSS readings were
737/812 MiB versus the owner's 699/758 MiB; machine/host comparisons are
not controlled and do not establish a memory reduction. All daily,
midpoint restore, sliced execution, and independent end-of-run audits
passed. The existing eight-day command remains the full acceptance gate.
