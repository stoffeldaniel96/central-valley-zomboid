# R4: Scheduler execution progress and restoration-tick integrity

Baseline: `3e345b6` (which includes the separately committed `historical-simulator/AGENTS.md`; implementation baseline is `90de27c`). This increment closes the restoration-tick ambiguity recorded in [R4 authoritative payroll reconstruction](r4-payroll-reconstruction.md): a boundary exactly on the restoration tick could be either executed or still pending, so payroll and compensation collection validation accepted both and could allow one repeated attempt or one omitted final attempt/credit. It adds no actor behaviour, changes no wage, weight, retry or probability, and leaves the matched eight-day histories behaviourally identical (see Verification).

## Execution cursor semantics

The scheduler total order is `(at, priority, rule, key)`: priority ascending (lower values execute first), then deterministic string tie-breaks on rule id and key. A tick number alone is not an execution cursor: the same tick can contain several ordered activations, dynamically inserted same-tick tasks, and cancelled work.

The generic scheduler (`activation.mjs`) now records per-tick execution progress:

- `cursor`: the greatest `(at, priority, rule, key)` identity actually executed during the current tick under the heap's own comparator; `null` when nothing executed at that tick.
- `executed`: the exact sorted set of activation identities actually executed during the current tick (payload-free `{at, priority, rule, key}` records).
- The record is updated only after `rule.execute` returns successfully, reset when the scheduler tick changes, and represented only for the current tick; older ticks are discarded.
- A single order watermark is deliberately not the whole story. A planner or callback can insert a same-tick task ordered before a cursor that already advanced, and `cancel` removes a pending task without executing it. Therefore:
  - `hasExecuted(rule, key, at, priority)` answers exact membership in the current tick's executed set. Collection uses this so a legitimate same-tick inserted boundary below the cursor remains pending, while an already executed boundary cannot be repeated.
  - `hasExecutionPassed(rule, key, at, priority)` answers whether the cursor has reached the identity's total-order position. Payroll uses this because payroll tasks are always scheduled for strictly later ticks (positive `payDelay`/`retryEvery`), so a pending payment task at or below the cursor can only be a duplicate or invalid state.
  - Cancellation never advances either query; an absent task above the cursor is not claimed executed.
- Read-only queries assert the settled scheduler boundary exactly like `pendingExplicit`/`getExplicit`; they do not refresh, mutate or invoke providers. No economic or domain concepts are present in the scheduler; it knows only rule/key/priority/position.

## Checkpoint format and compatibility

The activation scheduler checkpoint is now `format: "activation-scheduler", version: 2` with an explicit `executionProgress: {cursor, executed}` field. Restore validation is strict and happens before scheduler/provider state mutation:

- version 1 checkpoints are rejected with a dedicated error (version 1 lacks execution progress; ambiguous restoration state is not accepted) and unknown versions are rejected; no legacy migration guesses state;
- `executionProgress` must have exactly `cursor` and `executed`; every identity must have exactly `at, priority, rule, key`, belong to a saved rule, and match the checkpoint tick; duplicate/unsorted identities and a cursor inconsistent with the greatest executed identity are rejected;
- an empty executed set requires `cursor: null`; a non-empty set requires a cursor equal to its maximum;
- `payrollRule` is pinned in the compensation collection provider profile (`version: 1` state), so older provider states or mismatched configurations fail explicitly rather than silently restoring.

The codec already round-trips BigInt values structurally at any depth; a regression now exercises encode/decode restore of `executionProgress` bigint fields. The checkpoint remains a trusted snapshot: consistently forging both an executed identity and cursor has no external cross-evidence and is documented as a residual trust boundary, not silently assumed away.

## Payroll and compensation reconstruction

`payroll-reconstruction.mjs` no longer guesses an ambiguous boundary:

- `payrollPhase(job, issuedAt, time, boundaryExecuted)` requires a boundary resolver whenever an attempt boundary equals `time`, throwing otherwise. With resolver result `false` it reports `phase: "boundary"` with the due attempt required (`required: true`, `creditRequired: true`, including the final attempt). With resolver result `true` it rolls forward: non-final attempts produce `phase: "scheduled"` with the next attempt required, and the final attempt produces `phase: "exhausted"` with neither task nor credit required.
- `reconstructPayroll({ledger, world, job, time, execution})` passes the obligation context (`job, worker, contract, workEvent, issuedAt, attempt, at`) to the generic resolver; production callers supply scheduler execution progress and no other state authority changes.
- `employment.mjs` resolves payment boundary execution via `hasExecuted(rule, payKey(job.id, workEvent), at, payPriority)`. Forward validation rejects an omitted unexecuted boundary task, including the formerly ambiguous final attempt. Reverse validation rejects any pending payment task whose identity has been passed by the execution cursor (a repeated same-tick execution), while keeping the existing ledger/journal/attempt-boundary checks.
- `compensation-collection.mjs` resolves its own collection boundary at `time` via `hasExecuted(id, key(actor, at), at, priority)` and derives exactly one expected pending boundary (the due boundary, next boundary, or cleanup retirement boundary) instead of accepting a set of candidates. An unexecuted boundary demands its pending task; an executed boundary advances expectation; cleanup executes only when its task actually executed and retires recognition. Completeness uses `reconstructPayroll` with the payroll activation identity (`payrollRule`, default `"employment"`, and `paymentPriority`, matching the default employment payment priority) to distinguish an outstanding unexecuted final payment attempt from an executed exhausted one. Coordinated omission of credit/task/pay task and repeated collection or payroll boundaries at the restoration tick are now rejected; a genuinely exhausted/other-accrual/partially-settled obligation with no attempt ahead still restores cleanly.

## Routing and review

- Routing decision: the model-routing rubric suggested `deep` (difficulty 5, high risk), but the increment was completed in the parent session without ordinary delegation. The change is a single tightly coupled scheduler/checkpoint/provider workstream with shared context and immediate deterministic verification; a blank child would re-read the same modules and could not edit files concurrently, so handoff cost exceeded any benefit. One standard independent review was used as required; no premium or experimental reviewers were invoked.
- Independent review `rev-20261218T130434Z-8sn1gw` (`z-ai/glm-5.4`, max effort, 336 s, 11 API calls, 697,050 input tokens/620,672 cache reads/24,402 output tokens/21,389 reasoning, estimated $0.3757) completed rather than exhausting its budget, and wrote a preliminary written assessment early to `.../he-scheduler-review/preliminary.md`. Verdict: **sound with limitations**, no confirmed defects. Its MEDIUM coverage gap (cooperative mid-tick restoration and planner-driven same-tick insertion) was closed by parent-added regressions in `activation.test.mjs`; its LOW codec concern was closed by a checkpoint encode/decode round-trip test. Remaining limitations are recorded below.

## Verification

Environment: Windows, Node v26.4.0, `PATH="/c/Program Files/Git/cmd:$PATH"` (documented workaround).

- **Full native suite** (`node --test *.test.mjs`): **1,350 tests, 1,350 pass, 0 fail** (131.5 s; an earlier pass before the last test additions was 132.5 s). `activation.test.mjs` reports **23 activation tests passed** including new version/cursor/dynamic insertion/cancellation/planner/cooperative cases. `settlement.test.mjs` 82/82 and `compensation-collection.hardening.test.mjs` 32/32, all passing.
- **Adversarial coverage added.** Same-tick multiple tasks with priority/rule/key tie-breaking restored mid-tick; dynamic scheduling of a lower-order same-tick task after the cursor advanced; cancellation not advancing the cursor; planner-driven insertion below the cursor restored and continued; repeated checkpoint restoration across successive cooperative and budget-limited chunks; checkpoint version 1 rejection and malformed progress/cursor/order/rule/time rejection; BigInt codec round-trip; payroll boundary pending/executed/final exactness; omitted unexecuted final payroll attempt rejected; repeated executed final payroll attempt rejected; multiple same-tick payroll attempts restored; collection boundary next/cleanup/retirement exactness; repeated/omitted collection boundary rejected; coordinated final-attempt/credit omission rejected; same-tick payroll execution before cleanup and cleanup retirement restored.
- **Matched eight-day pair** (`run-r4-autonomy.mjs 8 payment-collection-pair`, run concurrently with the review, so timing is not a benchmark): both scenarios pass every conservation/replay/audit gate. Control: events 1,292, produced 48, consumed 19, earned 89, paid 19, outstanding 70, work flows 24; enabled: events 1,448, produced 40, consumed 36, earned 73, paid 69, outstanding 4, work flows 20; collection 11 offered, 9 selected, 9 completed; outcomes settled 19, incompatible-commitment 11, absent-from-payment-location 3. These are identical to the previous documented run; elapsed 43.9 s and 34.4 s (concurrent).

## Limitations

- The checkpoint remains a trusted input: a consistently forged `executed` identity and cursor can still omit an unexecuted boundary; there is no cryptographic/cross-evidence authentication of scheduler progress. This is strictly narrower than version 1's accepted-both ambiguity. Callers must trust snapshots; restoration rejects shape/order/consistency violations and provider reconstruction rejects ordinary tampering that preserves progress.
- `executionProgress.executed` is proportional to activations already executed in the current tick and is re-sorted for each snapshot; lifecycle is one tick (discarded at tick change), so it is bounded by per-tick work, but a mid-tick checkpoint on a very large same-tick workload carries that cost.
- The compensation provider's `payrollRule` (default `"employment"`) and `paymentPriority` must match the configured employment rule id and payment priority. The reference town uses defaults; a custom mismatch fails at restore (indirectly as checkpoint validation) rather than at installation.
- No version 1 scheduler checkpoint migration; old persisted checkpoints are rejected explicitly by design. The payroll reconstruction model still assumes provider-owned payment/recognition tasks are never cancelled and fixed retry scheduling; a future policy that cancels/reschedules attempts must update the reconstruction model.
- Existing prior-cycle limitations (incremental recognition retention, workplace-only collection, no return/multi-tick waiting, no independent reconstruction of omitted historical credits, competition-layer pending-task copying) remain unchanged.
