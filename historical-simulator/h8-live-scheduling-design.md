# H8 — Live execution and host-safe scheduling

Status: H8 accepted within the native reference scope, 2026-12-10. Production host integration and hard resource guarantees are not accepted.
H7 reference acceptance recorded in h7-archive-design.md.
Verified workload baseline: 587e8d88e814b885bbdd53f3c5c66738dab177ba.
Native regression: 796/796 reported after test correction
fa04de5b4576d1e7426ef7ade40234bc30dbfaa3; exact local start
header not supplied. No engine changes in closure commit.
H8 is not host integration (H9/H10); retain generic engine.

## Objective and non-negotiable invariants

Use one authoritative world and deterministic transition semantics
in accelerated generation and live execution. Separate simulation
time from host elapsed time. Host CPU/I/O capacity determines when
work runs, not which causal outcomes happen at a given logical
boundary. An overdue mandatory activation is debt, not a dropped
event. Optional computation can be suspended, invalidated or
discarded without changing authoritative outcomes. If a seemingly
optional elaboration changes a consequential fact, it is mandatory
before the dependent decision. Never expose unsettled partial
states as a completed authoritative tick or invent history to fill
a missed budget. Existing event identity/order, exact BigInt,
ownership, branch and checkpoint semantics remain authoritative.

Host-facing schedules must be explicit about target tick, committed
or settled tick, backlog, admitted work, blocking reason, atomic
overrun and readiness. Do not label a quota on completed operations
a hard wall-clock or memory guarantee. No reliance on real-time
clock values, host load or arbitrary scheduling noise in the
authoritative model. Adaptive fidelity is a configured model
decision with deterministic inputs, not arbitrary CPU-dependent
outcome selection. Avoid adding a second simulation clock/ledger.

## Current audit (concrete starting points)

- activation.mjs ActivationScheduler.advance(target,{budget})
  counts clock jumps and rule activations. It calls next() (and
  therefore #refresh()) before checking remaining budget. Refresh
  can run multiple expensive planner callbacks; even budget zero
  can do planner work. One execute callback is an atomic unit and
  may do arbitrary computation. next() gives lifecycle deadlines
  precedence over activations at the same time. Preserve that order.
- macro-world.mjs advanceLifecycle advances time and resolves all
  due leaves at that tick in hierarchy order. A single clock jump
  can resolve many leaves and run transitions; returns copied
  events since the starting cursor. A resumable mandatory phase
  requires careful treatment of intermediate clock/revision
  state, read visibility, checkpoint validity and exact order.
- scenario.mjs HistoricalRun.advance calls scheduler.advance,
  then synchronously catches history up via #history.sync before
  marking a stage complete/playable. HistoricalRun.history getter
  also synchronizes. These are unbounded derived work entry
  points despite the scheduler budget.
- history.mjs HistoricalArchive.syncPage already accepts a row
  quota but requires a settled boundary and one event can fan out
  into many records. Existing public queries synchronize eagerly.
- history-journal.mjs and history-page-store.node.mjs have
  explicitly bounded page-count maintenance and synchronous
  decoded-cache misses. Eviction/write/read-back are not hard
  time bounded; checkpoint capture and validator remain
  potentially expensive, and generation publication verifies
  immutable data across the full manifest. Derived historical
  indexes still scale with records and source descriptors.

## Proposed staged implementation

H8A: Host-neutral cooperative work admission and observability.
Inventory all mandatory and derived work surfaces. Start with an
opt-in runtime driver around existing scheduler contracts; separate
logical target/debt from per-call admission. Inject a monotonic
clock only at host policy boundary; deterministic work quotas
remain usable without a clock. Report mandatory progress and
atomic overrun, avoid reentrant calls, do not claim deadline
preemption inside an existing indivisible callback. Preserve
legacy interfaces and native parity. Add fake-clock tests and
budget-zero behavior checks.

H8B: Resumable mandatory phases and planner admission. Make same-
tick lifecycle processing and planner reconciliation cooperative
at stable, explicit boundaries without changing chronological
or hierarchy order. Preserve commit semantics and continuation.
Explicitly decide how partial state is protected from queries,
forks, checkpoint capture and host realization; either forbid
these at unsafe boundaries or implement an exact validated phase
snapshot. Avoid partial mutation masquerading as settled time.
Profile and split expensive domain operators incrementally,
not via wholesale provider rewrite.

H8C: Bounded derived/optional work. Separate authoritative tick
completion from archive/index catch-up and optional elaboration
readiness. Pin revisions and targets, make optional work
preemptible/resumable, invalidate stale projections, bound queue
growth and expose incomplete reads explicitly. Use syncPage and
history cursors rather than rebuilding or scanning per frame.
Relevance is configurable (causal obligations, active areas,
interactions, user requests, age), not only proximity.
Required dependencies cannot be starved by optional work.

H8D: Host resource and I/O policy. Explicit per-service CPU/work
and memory/IO admission, backpressure, decoded page prefetch,
bounded queues, checkpoint publication outside the critical
simulation loop, failure propagation, and optional index/cache
eviction. Keep Node facilities behind adapters. Prioritize
correctness and observable debt when mandatory work exceeds
the available budget; do not promise real-time when overloaded.
Measure scheduling, queue refresh, lifecycle and archive work
independently. No async work may commit out of causal order.

H8E: Native acceptance. Compare unrestricted acceleration,
small work slices, zero budget, interrupted/resumed execution
and jittered host clocks using exact checkpoint/event/query
parity. Include simultaneous mandatory deadlines, competing
rules, overdue work, optional saturation, cache misses,
publication failures, paused/restarted providers and long
history. Demonstrate progress under sustainable mandatory load,
explicit debt under overload, and no optional work interference.
Report worst atomic work, slice distribution, backlog, retained
memory and I/O. Use actual local Node/browser/host-relevant
diagnostics as appropriate; no remote CI as primary verification.
Host-specific entity realization/return remains H9, event/tableau
integration H10. No empirical calibration claim.

## First increment guidance

Implement H8A first, not an all-encompassing task framework.
An initial wrapper can make the actual current limits measurable
while preserving exact existing outcomes. Before changing
ActivationScheduler or MacroWorld internal behavior, enumerate
existing tests for same-tick deadlines, blocked/planned tasks,
checkpoint continuation, and settled-read contracts. Keep
zero-budget probes distinct from potentially expensive refresh,
and report rather than hide work that exceeds requested host
time. Do not repeatedly run the 796-test suite for documentation
only; run selected native tests per meaningful implementation,
full regression at integration gates. The H7 reference benchmark
is a useful reusable pressure workload, not a production frame
budget target.

## H8A — Cooperative scheduler admission (initial implementation)

Opt-in `ActivationScheduler.advanceCooperative(target, options)` uses
the same internal lifecycle/activation step as legacy `advance`.
`workBudget` defaults to 64 admitted units; one reconciliation pass
or one existing lifecycle/activation step is a unit. The legacy
`budget` still counts only clock jumps and activations and retains
its eager refresh behavior. Zero cooperative budget cannot invoke a
planner, lifecycle jump or execute callback. A clean heap/deadline
peek can establish completion without admission; a dirty queue reports
unknown readiness rather than pretending its cached tasks are current.

`timeBudgetMs` is optional; finite values require an injected monotonic
`clock` returning milliseconds. Time is checked before every atomic
admission; the end is sampled to report per-kind counts, total/max
atomic duration, slice elapsed time and overruns. Clock values never
reach providers or checkpoints. Invalid clocks fail explicitly;
an exception after an admitted operation does not roll back its effects.
These are soft budgets: planner reconciliation, lifecycle deadlines,
provider execution and synchronous archive reads remain indivisible.
Elapsed telemetry is measured through the last sample, not an outer
host frame duration. No implicit retry or automatic clock-to-tick mapping.

`LiveSimulationDriver` retains a monotonic requested logical target and
calls the cooperative scheduler without HistoricalRun's eager history
synchronization. It is single-writer, rejects reentrant slices and target
reversal, and does not own or persist causal state. On restore the host
resubmits its logical target. Reports distinguish world time, tick debt,
current-boundary readiness, reconciled queue count, known next due tick,
settled time/debt (null when unknown), and blocking reason. Previously
proven earlier boundaries can be reported; a same-tick invalidation
revokes current readiness. A zero tick debt is not proof of readiness.
Queue count includes future work and is stale when unreconciled; it is
not a count of all mandatory work remaining. No authoritative query
should treat a non-ready slice as a settled current boundary.

Existing world and scheduler checkpoint formats remain unchanged.
H8A does not introduce partial lifecycle or reconciliation phases.
The old direct world and HistoricalRun APIs still exist and can do
unbounded work; hosts must not use them as frame-budgeted interfaces.
HistoricalRun stages and optional derived catch-up remain H8C work.
H8B must split planner reconciliation and lifecycle deadlines, establish
enforced partial-boundary access protections, and then audit expensive
domain operators. No host latency or production frame guarantee yet.

Focused native tests: zero admission, fake-clock overrun and per-kind
telemetry, same-tick invalidation, varying quota/jitter, driver debt,
reentrancy/clock validation, and exact checkpoint continuation.
Run `node --test historical-simulator/live-scheduling.test.mjs
historical-simulator/activation.test.mjs historical-simulator/scenario.test.mjs`
(on one command line). Native integration and full regression pending.

## H8B — Resumable simultaneous lifecycle deadlines (initial)

H8A's seven focused test bodies passed against 14 actual repository
source modules in adapted V8 at d0ed8c37b61344504d31962064c7680da423307a.
The Node test/assert wrappers were adapted; no native integration or
full regression result is implied.

The existing leaf-resolution body is shared by legacy advanceLifecycle
and opt-in advanceLifecycleSlice. The latter admits one logical clock
jump and at most one deadline leaf, then one leaf per continuation.
It uses the existing heap/hierarchy order, records exactly the same
events/revisions, and returns counts rather than copying journal rows.
The scheduler must finish that deadline before reconciliation or any
same-tick activation, including a higher-priority activation. Requests
may grow while a phase is pending, but cannot bypass its boundary.
A single leaf, including chained state transitions, is still atomic;
this is not a hard frame-time bound.

A pending lifecycle phase is deliberately not a serializable state.
MacroWorld's public state reads, mutation, history maintenance,
checkpoint and legacy advancement reject access while it is pending;
the only public metadata permitted is world identity, raw logical time
(work cursor, not settled time), and lifecyclePending. Range iterators
check at each yielded row; already captured immutable checkpoint
prefixes remain valid. Scheduler state access/queue mutation, next,
checkpoint and legacy advance reject before touching planners; queue
stats remain stale telemetry. HistoricalRun fork/archive calls fail
through these guards. A leaf exception leaves a failed phase, requiring
recovery from an earlier settled checkpoint rather than retrying an
unknown partial mutation. No checkpoint schema change, no mid-phase
snapshot and no implicit rollback. External adapters must respect the
single-writer contract and may not call the world phase API independently
of their active scheduler.

Cooperative telemetry includes lifecycleLeaves and lifecyclePending;
pendingAtCurrent is true and nextDue is the raw current tick while
pending, even though the activation queue is unreconciled. Zero-budget
calls cannot advance the phase. The H8A work-unit convention is
extended: each continuation leaf counts as one admitted mandatory
unit; clockJumps counts only actual clock changes. Legacy units remain
unchanged. Current-boundary readiness still requires reconciliation
and no due activation after the lifecycle phase finishes.

Four additional native bodies exercise multi-leaf budget-one execution,
exact world/scheduler/stats parity and same-tick precedence, protected
read/mutation/checkpoint boundaries and pinned-prefix access, increasing
host demand, and direct phase deadline validation. Planner reconciliation
and domain-operator subdivision are still outstanding H8B work.
Native verification of the complete H8A/B increment is pending.

## H8B — Resumable planner reconciliation

The 11 focused bodies through the due-leaf phase passed in adapted
V8 against 14 actual repository modules at
6ab819da0da47845055d16bbe32cd44c2b3fc78f. Native verification pending.

Cooperative refresh stages blocked-key wakeup, rule discovery,
provider invocation, task validation, removal/revisit validation and
heap application. One admitted reconciliation unit visits at most
reconcileBatch items (default 64) and invokes at most one provider.
Staged deltas are all validated before heap application, preserving
registration order, revisit semantics, heap tie-breaks and queue
statistics. Legacy refresh remains synchronous and uses the same
task-validation and heap-application helpers. A provider callback,
revisit input copy, individual payload validation/copy and heap
operation remain atomic; providers returning huge arrays can still
consume substantial CPU/memory in a single call. Trusted provider
results must remain stable until consumed. An item count is not a
byte, CPU or latency bound.

MacroWorld supplies a private-owner reconciliation capability used by
the scheduler: between slices, public state reads, writes, checkpoint
and history maintenance fail closed. During the admitted provider
callback, world facts and existing scheduler read-only provider
queries are available; world mutation and scheduler queue mutation
remain forbidden. The phase token is not serializable or host-owned.
Legacy/custom worlds without this capability retain atomic refresh
and report null reconciliation item/callback counts. No new
checkpoint format. A failed cooperative refresh is explicitly
unrecoverable in place (provider cursors may have advanced);
restore a prior settled checkpoint. Zero admission cannot invoke
a provider or advance the phase. Telemetry includes plannerPending,
reconciliationPhase, reconciliationItems and plannerCallbacks;
partial heap size is stale until ready. No same-tick activation
or optional archive catch-up is admitted during reconciliation.

Four additional focused native bodies cover saturation, item bounds,
registration/order and exact checkpoint/stats parity, fake-clock
overrun, read/write guards, failure and invalid options. Native
regression is a meaningful integration gate before further domain
operator subdivision and optional scheduling. The existing H6
driver runs native regression with no arguments; no --native-only
flag is needed.

## H8A/B — Ordered logical demand and mandatory diagnostic

At 7c136058bbeb7d4eadfa0bd2648e676f237c71a6, all 15 focused
live-scheduling bodies and all 16 legacy activation test bodies
passed in adapted V8 against actual source (14 and 16 modules).
No native Node result is implied.

A requested logical boundary is input, not merely an elapsed-time
watermark: a clock jump can trigger a time-sensitive planner and
changes the world revision. The initial driver coalesced targets,
which could make outcomes depend on whether an earlier request had
already completed. LiveSimulationDriver now retains every strictly
increasing accepted target in insertion order. One slice completes
at most one target; its report distinguishes sliceTarget/sliceComplete
from the overall requested target/complete, pendingTargets and
settled debt. "target-boundary" means the next accepted boundary is
waiting, not resource starvation. Same-target repeats are idempotent.
The bounded queue defaults to 4096 targets; capacity rejection
does not change accepted demand. Hosts must retain rejected demand
and retry in order, not skip boundaries under overload. The host owns
the logical target policy; equality is required for identical ordered
logical inputs, not arbitrary changes to input cadence.

demand() explicitly copies accepted pending targets and capacity
for host persistence; the driver is not authoritative checkpoint
state. Resume a valid settled checkpoint by resubmitting the saved
pending targets in order. Do not replace the list with its high
watermark. The host clock is a trusted, monotonic, side-effect-free
millisecond source. It cannot be used as a model input.

Four additional tests cover budget-one blocked task wake/revisit
semantics, target-sensitive fast/overloaded host parity, bounded
demand rejection and settled checkpoint with restored pending demand.

New local live-scheduling.bench.mjs uses the existing heterogeneous
reference workload and identical ordered targets in a legacy control
and cooperative execution. All requested targets are queued first
to expose debt. It reports per-kind atomic counts/durations and
overruns, p50/p95/p99/max slice latencies, reconciliation and lifecycle
counts, incomplete slices, pending targets, debt and combined memory.
It requires exact world state, every journal row, scheduler checkpoint
and queue-stat parity. No archive catch-up or external I/O in this
diagnostic. Both worlds coexist, so process memory is not an isolated
per-world working set. Single-run timing is not a performance threshold.

Native integration gate:
```powershell
node --test historical-simulator/live-scheduling.test.mjs historical-simulator/activation.test.mjs historical-simulator/scenario.test.mjs
node historical-simulator/run-h6-verification.mjs
node --expose-gc historical-simulator/live-scheduling.bench.mjs --ticks=120 --work-budget=32 --reconcile-batch=64 --time-budget-ms=4
```
Use the native start header and complete diagnostic JSON for review.
H8B domain-operator subdivision and H8C optional work remain open.

## H8A/B — Source-level reference verification and target contract

At 7d1f303f78d20e7a1199ff2e1f79e17294dda3c5, all 19 focused
test bodies passed in the adapted V8 harness (14 repository modules).
The coupled diagnostic also returned exact-parity against 19 actual
source modules: 100 regions, four pairs, scale 1000, seed 42,
24 ticks, 13,777,000 represented individuals, 563 events and
588 change rows. Cooperative policy: workBudget 32, reconcileBatch
64, no finite host time budget, two 12-tick target boundaries
submitted before execution. 73 slices, 2313 admitted units,
1728 provider invocations, 15357 reconciliation items, eight
deadline leaves, 563 commits, 71 unready slices and 26 planner-
pending slices; final tick debt zero. Exact bounded state/journal,
scheduler checkpoint and queue stats comparison passed. Node
assert/clock/process facilities were adapted, so no native
timing, memory, I/O or full regression claims are made.

The direct advanceCooperative API now retains its accepted target
until completion (even a zero-admission request). A different
target is rejected instead of silently coalescing. Legacy advance
can finish the same target outside protected phases; it cannot
replace it. The scheduler target is execution policy metadata,
not checkpoint data. For changing demand, use LiveSimulationDriver;
for restoration, resubmit accepted targets in order. One additional
focused test covers the direct contract.

A substantive native integration gate is now appropriate: both
mandatory phase state machines and broad world access protections
have changed. Run the focused suite, complete native regression,
and actual 1000-region/120-tick diagnostic above. Do not infer
production latency or H8 acceptance from adapted-source results.

## H8A/B — Native integration result (2026-12-10)

User supplied 816/816 native regression passes, zero fail/skip/todo,
125695.44 ms test duration and 125958 ms driver duration. Native
start header not supplied; browser and all five scale gates not run.
The independently supplied mandatory diagnostic identifies clean
tracked HEAD cec1963421c1d2e41f40879e0c4354c4de5db397, Windows
x64 Node v26.4.0, explicit GC. 1000 regions, four pairs, scale
1000, seed 42, 120 ticks, ten ordered 12-tick targets, represented
139,516,000. Exact world state, 4971 events, 4996 changes,
scheduler state and queue statistics match unrestricted execution.
Cooperative work budget 32, reconciliation batch 64, 4 ms soft
time limit. 637 slices, 20229 admissions, 15144 planner calls,
187227 reconciliation items, eight deadline leaves, 622 unready
slices, three planner-pending slices, zero final debt. Legacy
560.91 ms versus cooperative 528.46 ms, single-run diagnostic.
Slice p50/p95/p99/max 0.780/1.154/1.462/16.005 ms. One time
overrun (11.641 ms past budget). Largest atomic reconciliation
12.283 ms, activation 0.724 ms, lifecycle 0.089 ms, continuation
leaf 0.054 ms. Combined two-world peak RSS 144044 KiB; post-
cooperative heap 28649336 bytes. No archive or external I/O.
H8A and H8B mandatory core reference gate passed; not a latency
guarantee or H8E acceptance. The outlier is reconciliation, not
evidence that any specific provider requires subdivision; gather
provider-level costs before making that decision.

## H8C — Independent archive readiness and admission (initial)

ActivationScheduler.readiness() is a non-refreshing O(1) queue/
deadline observation: dirty, running or protected phase means
unknown current readiness. It never copies a payload or calls a
planner. acceptedTarget is execution demand, not checkpoint state.

HistoricalRun.advanceCooperative advances the same ordered
authored stages without archive catch-up. Stage completion/playable
retains the existing meaning (an authoritative stage reached);
live adapters must additionally inspect current readiness and
history readiness. After the last stage it can settle the current
tick without creating another stage. Legacy advance/history
remain eager compatibility APIs.

HistoricalArchive receives a distinct cheap isReady predicate
for explicit live operations. readiness() reports cursor, current
settled ledger target, remaining and revision/time; target and
remaining are unknown while unsettled. syncReadyPage admits
bounded occurrence rows, optionally through a pinned event ID;
no legacy settlement refresh or implicit catch-up. Projection
and hook evaluation complete before publishing event-derived
counters/availability. HistoricalRun.syncHistoryCooperative
charges one occurrence per WorkAdmission unit; it refuses to
perform optional work with an unfinished accepted mandatory
target. HistoricalRun.slice shares one admission across mandatory
stage execution and optional history catch-up, only after that
target completes, with historyBudget default zero. Subsequent
stages take priority on subsequent calls. One occurrence can
still fan out into many hooks/residue and read external pages
synchronously. No hard bound on per-event CPU or bytes.

queryHistoryReady explicitly returns unsettled, index-lag, ready,
or prefix (opt-in immutable indexed historical prefix). No
implicit catch-up; current availability and residue state
require complete index. Prefix occurrence pagination is limited
to the indexed cursor; wrapper indexComplete describes full
ledger readiness, inner complete describes prefix pagination.
Requests for known unindexed event IDs and unknown residue IDs
during lag report index-lag, not absence. Existing query
semantics/shape are unchanged on the eager API. Query CPU,
payload reconstruction and external cache misses still atomic;
the new query path bounds catch-up, not query latency. No
authoritative decisions may depend on optional index readiness;
use the underlying authoritative facts instead. No checkpoint
format change; archive rebuild is still derived after restore.

Six focused native test bodies cover independent stage progress,
restore, zero budgets, explicit prefix/current availability,
shared mandatory-first admission, accepted target debt, and
residue mutation invalidation. Native gate pending. General
optional job admission, invalidation and prioritization follow.

## H8C — Bounded optional job admission and invalidation

The initial archive path's six focused bodies and the previous
20 scheduling bodies passed actual-source adapted V8 at 3abc1b6.
OptionalWorkQueue adds bounded, keyed synchronous resumable jobs
(default capacity 256, configurable). Higher numeric priority
is selected first; equal-priority unfinished jobs rotate. Hosts
can cancel or reprioritize. Capacity rejection is explicit and
does not evict other jobs. Selection, invalidation and callback
steps all consume admission; zero budget does not scan the queue.
A finite queue selection scan is still an atomic cost. Completed,
failed and invalidated results are returned to the caller and
not retained indefinitely; pending closure/payload bytes are
not bounded by job count alone.

Default revision-scoped jobs pin the current settled revision;
explicit basis can be supplied while unsettled. A mismatching
revision invalidates before invocation. Immutable-prefix jobs
can resume across later revisions and receive a bounded event
reader capped at their pinned event cursor, not a mutable-world
argument. Prefix operators must only use facts in that prefix.
A job is a trusted synchronous derived operator, not a sandbox;
closures must not mutate provider-private state or other external
systems in a way that affects authority. The scheduler/world
read-only capability rejects public mutation, scheduling,
checkpoint and recursive execution during the callback; it
is released even on failure. Failed jobs are removed and reported,
not retried or committed. Async callbacks are unsupported.
Optional job state/results and priority are not serialized;
restore/fork rebuilds only authoritative state and starts empty.

Optional service refuses unsettled boundaries or accepted
mandatory debt. HistoricalRun.slice now accepts optionalBudget
(default zero) alongside historyBudget, with shared admission.
Mandatory stage completion always precedes optional work;
optionalOrder selects history-first (default) or jobs-first.
Hosts may use relevance and bounded service budgets to prevent
optional category starvation. No guarantee that optional work
will progress under mandatory saturation; debt takes precedence.
No optional result may be required by a causal decision.

Six further focused bodies cover capacity, priority and rotation,
revision invalidation and prefix continuation, guarded mutation
and failures, mandatory saturation, fake-clock overrun and
shared archive/job quotas with restore. Native gate pending.

## H8D — Explicit synchronous page maintenance and operator attribution

At a4f45ae07772ee29be240b973ad9abf20b6dbd94 all 32 focused
scheduling/history/optional bodies passed in adapted V8 against
20 actual modules. Native verification remains outstanding.

Operator profiling is opt-in (profileOperators:true); nested
planner and activation attribution reports per-rule counts and
elapsed/max time without charging another admission or passing
clock data into providers. The reference mandatory diagnostic
supports --profile-operators. Profiling adds clock samples and
does not identify whether a measured outlier was GC or provider
algorithm work; no unconditional subdivision justified yet.

Historical journal pageInfo is metadata-only. Explicit prefetch
decodes a single requested page into the existing LRU, never
decodes a resident/expanded page again, and does not read when
cache capacity is zero. Separate prefetchStats avoid changing
legacy storage-stat shape. HistoryPageService is an opt-in
host-neutral FIFO request queue (default capacity 256), with
deduplication, explicit backpressure and cancellation. One
admitted maintenance unit publishes one full archive page or
inspects/prefetches one page request. It refuses unsettled
boundaries and accepted mandatory debt. Publication failures
remain explicit and leave the failed page resident; missing or
corrupt authoritative data still fails required reads.

maxReadBytes admits prefetch using known external reference
byte lengths; finite policy rejects opaque/oversized references
before reading and retains the blocked request. maxDecodedPages
limits additional prefetch residency across both journals; it
does not evict existing cache or bound decoded bytes. The
underlying per-journal LRU still governs eviction. Archive
publication quota is page-count only, since encode/put/read-back
byte cost is unknown beforehand. No claim of hard byte, CPU or
latency limits on synchronous host callbacks. Queue head
resource blocking is reported; host may retry or cancel. Required
authoritative reads never depend on optional prefetch admission.
The optional event reader is now revoked when its admitted step
returns and pins its end cursor during invocation.

Six new focused tests cover page admission, cache hits, read
byte/residency refusal, opaque store behavior, disabled cache,
failed publication/read, mandatory debt and operator attribution.
No asynchronous page store, byte-accounted decoded cache,
checkpoint publication scheduling or derived index eviction yet.

## H8D — Explicit checkpoint capture/publication service

At 083b6f92e0b2e8400b06ca8f42cd148b8fce9ec0 all six new page
service/profiling bodies passed in adapted V8 against 15 modules.
The 32 earlier focused bodies passed at the preceding revision;
the combined native regression remains outstanding.

CheckpointPublicationService separates a bounded FIFO request
queue, admitted synchronous parts capture, and explicit async
host publication. Default capacity four requests including one
retained capture; only one capture can be pinned at a time.
Capture requires cheap settled readiness and no accepted
mandatory target, consumes one WorkAdmission unit and reports
atomic overrun. Zero admission never invokes capture. The
host supplies trusted synchronous captureParts (e.g.
HistoricalRun.checkpointParts) and publishParts (e.g.
writeCheckpointGenerationFromParts). Publication is explicitly
started by the host outside simulation slices, not implicitly
started by capture or request. No platform facility imported
by the kernel.

A captured mutable-state copy and immutable ledger prefix stay
pinned while live simulation advances. One publication in flight;
concurrent requests may queue but cannot capture until that slot
is released. Failure retains the exact capture and expected
generation; explicit retry or discard is required. No silent
recapture or generation rebasing. On ambiguous failure the host
must inspect durable generation state before retry/discard.
Capture failures retain the pending request. Pending requests
may be canceled, captures discarded only while not publishing.
Service state is host policy, not authoritative checkpoint data.

The capture callback remains atomic; pinned state size and
publisher CPU/I/O are not bounded by request count. The existing
Node publisher asynchronously writes/verifies chunks, but encoding
and live source reads can still block the event loop. This service
does not claim background threads, a hard memory limit, or
asynchronous mandatory history reads. A worker-backed adapter
or finer-grained capture/publication would be a later refinement.
Five focused tests cover debt/zero budgets, pinned asynchronous
publication concurrent with simulation, failure and exact retry,
capacity/cancel/discard, and capture overrun.

## H8C/D — Coupled native history/persistence diagnostic

At 6672b7918e81c6cd53d2cdce210651cb16a326a5 all five new
checkpoint publication service test bodies passed in adapted V8
against 16 actual modules, including async callback sequencing.
The earlier six page-service/profiling tests and 32 prior focused
bodies passed at their respective increments. No native filesystem
or full regression claim follows from those adapted runs.

New live-history.bench.mjs exercises a coupled reference world
against unrestricted legacy control. All ordered targets are
accepted before execution, archive catch-up and optional jobs
are withheld until mandatory debt reaches zero. A revision-scoped
job submitted at the first completed intermediate target must
invalidate without invocation; a prefix job must read its exact
pinned prefix. The bounded optional queue rejects overflow.
Full archive backlog and final catch-up are explicit. The
benchmark externalizes full pages via the actual Node content-
addressed store, refuses a zero-byte prefetch, then admits and
checks a cache hit. It compares full world and scheduler state,
every journal row, archive stats and sample discovery/availability.
A bounded checkpoint capture is published using the existing
async generation writer while simulation advances to another
ordered target; the paged restore must match the earlier pinned
world, scheduler snapshot and historical queries exactly, while
the live continuation matches legacy control. Restored scheduler
provider rebinding is covered separately by focused tests, not
this diagnostic. Reports per-phase latency, admission counts,
atomic maxima, overruns, archive/optional debt, storage statistics,
prefetch and publication outcomes, and combined memory. No hard
deadline, isolated I/O latency, per-world memory or empirical
calibration claim.

Meaningful native integration gate for H8C and the first H8D
resource services:
```powershell
node historical-simulator/run-h6-verification.mjs
node --expose-gc historical-simulator/live-scheduling.bench.mjs --ticks=120 --profile-operators
node --expose-gc historical-simulator/live-history.bench.mjs --ticks=120
```
The native driver start header and diagnostic JSON should be
retained. Expect 839 test bodies if the prior 816 baseline is
unchanged (23 additional bodies). H8D still lacks asynchronous
mandatory reads, explicit decoded-byte/index residency accounting
and fine-grained capture/encode/verification admission. H8E
acceptance remains open; no claim of production real-time safety.

## H8C/D — Native integration result and async page transfer

User-supplied native regression: 839/839, no failures/skips,
121185.968 ms tests (121476 ms driver); browser/scale gates
not run. Both diagnostics at clean d053bc817af31e5f429d9a0c2b5eb1a0fd682eaf,
Node v26.4.0 win32 x64, 139,516,000 represented, 4971 events/4996
changes, exact parity. Mandatory profiled legacy/cooperative
556.745/544.283 ms, p50/p95/p99/max 0.802/1.132/1.404/17.656 ms,
one overrun. Interaction planner max 13.821 ms; maintenance
2.845 ms, resource conditions 0.325 ms. Attribution does not
distinguish GC, startup or a large dirty scan. Interaction
planning is the first candidate for resumable subdivision.

Coupled diagnostic: 4971 archive debt recovered, 9814 residue,
608 deferred optional slices, stale job invalidated without
invocation, pinned 216-event prefix completed, overflow rejected.
38 external pages (7,129,528 unique bytes); zero-byte prefetch
refused, admitted prefetch hit. Derived p99/max 3.767/3.881 ms
with zero overruns. Sync archive 19 overruns in 38 admissions,
max atomic 11.158 ms, 176.873 ms total. Capture 2.647 ms;
generation publication 275.022 ms wall including continuation;
restore 187.577 ms. 38 reused pages, two encoded journal tails;
restored 4971 events, live continued to 6014. Exact checkpoint
and historical-query parity. Combined memory (three worlds)
and synchronous required reads remain limitations.

AsyncHistoryPageService separates one admitted immutable full
page capture, explicit asynchronous host transfer/read-back,
and one admitted installation. The original resident page
remains authoritative until install at a settled boundary with
no accepted target. Capture pins encoded text and source
identity; a competing compaction or publication makes it stale.
Weakly keyed capture tokens cannot apply to another journal.
Failure retains capture for explicit retry/discard. Prefetch
uses the external page's own async store, verifies through
that store, installs decoded rows only when still relevant;
required reads retain the synchronous fallback. There is one
retained/in-flight transfer per service, a configurable retained
encoded code-unit cap (default 16 Mi code units, checked after
encoding/read), and known external prefetch read-byte limit
(default 16 MiB). These are not hard peak allocation limits.
The service does not claim a byte bound on archive write/readback,
nor does it suspend mandatory operators on cache misses.

NodeHistoryPageStore now has async put/get using promise-based
file operations, identical chunk descriptors, immutable link
publication, fsync, read validation and aggregate digest. Hashing,
encoding/decoding and buffer allocation remain synchronous;
there is no worker or promise callback that modifies the world.
Existing sync interfaces and checkpoint formats are unchanged.
Five host-neutral focused tests and one native filesystem test
cover capture/install admission, continuation, failure/retry,
stale publication, prefetch and corruption. Native pending.

## H8B — Resumable interaction planning

All five host-neutral async page-transfer bodies passed adapted
V8 at f78a9713; native filesystem body pending. The native
interaction planner outlier motivates a deterministic provider
continuation, not a time-dependent alternative causal model.

ActivationScheduler.register accepts optional planDeltaSteps,
a synchronous iterator factory returning a final ordinary delta.
Legacy advance drains the identical iterator at a default batch
of 32. Cooperative advance resumes at most one provider step
per admitted reconciliation unit under the existing protected
read-only capability. Intermediate yielded values are ignored;
only final validated delta participates in heap application.
No provider state/checkpoint schema changes: rule mode remains
delta, provider cursors are committed as before; unfinished
iterators are noncheckpointable. Exceptions poison the phase.
planBatch (default 32) is a trusted provider subdivision hint,
not a hard item limit on arbitrary operators. It is pinned at
iterator creation. Reconciliation items count a provider step
as one item; plannerCallbacks counts logical starts and
plannerSteps counts starts plus resumptions. Profile label
planner-step:<rule> reports each atomic resume.

InteractionEngine uses the continuation for topology comparison,
dirty region/definition marking, revisit and eligibility preview.
It retains exact insertion order and original due-time formulas.
world.leafIds and changesSince, each individual preview, payload
copies and final removal array creation remain atomic. Other
providers retain existing interfaces. Four new focused bodies
cover bounded candidate previews, registration/delta parity,
failure and invalid continuation validation. The mandatory
diagnostic accepts --plan-batch=N and reports plannerSteps.

## H8D — Bounded derived residue residency and scan fallback

At fd550b93, four resumable planner, 20 scheduling and 15 legacy
interaction bodies passed adapted-source V8. Derived residue
metadata is now optionally capped by record count (default
unbounded for compatibility). An event's derived records are
projected before atomic index publication; if the entire set
cannot fit, the archive reports index-capacity without changing
its cursor, counters or availability for that event. Mandatory
progress never waits on this capacity. Explicit release drops
all derived reference maps and resets the index cursor; raising
the cap permits exact incremental rebuilding. Legacy eager
queries refuse a partial index under a finite cap rather than
silently presenting incomplete results.

A host-owned beginScan cursor provides a bounded-output fallback
without building any residue index. Discover scans the pinned
immutable event prefix in canonical hook/sequence order; available
scans the complete pinned ledger and resolves authored records
against authoritative current residue state, preserving moved/
destroyed semantics. Availability invalidates when the pinned
world revision changes; discover can continue across revisions.
Both wait for settled readiness and the optional admission
predicate. Each admitted scan step processes at most one event
(or resumes its remaining results), returns at most maxResults
per slice, and exposes progress, explicit invalidation/failure,
and completion. No result list is retained by the cursor.
The scan recomputes a partially consumed event when needed;
single-event hook projection and current residue lookup remain
atomic. Callers must retain returned pages; this is a linear
fallback, not an efficient arbitrary-access disk index.
The record count bounds derived index references, not exact
decoded bytes, transient fan-out or the authoritative residue
mutation map. Existing eager APIs/default checkpoint formats
remain unchanged. Five focused bodies cover cap, release,
exact scan parity, invalidation, and independent stage progress.

## H8D — Decoded cache residency accounting

At 847cf2f5, all 17 focused history residency, live-history and
optional-work bodies passed adapted-source V8. Decoded journal
cache entries now carry their encoded source length as a
deterministic retention-cost proxy. configureHistoryCache(name,
{cachePages,cacheCodeUnits}) applies a per-journal LRU cap on
both pages and encoded code units, including mandatory read
insertion. Oversized mandatory reads still decode exact facts
but do not retain the page; optional prefetch reports cache-budget
or cache-disabled rather than claiming a cache hit. In-flight
async prefetch checks the current policy at installation.
historyCacheResidency reports limits and accounted cost without
changing existing historyStorageStats shape. The policy is
host-owned, not serialized; reapply after restore/fork.
Encoded code units are not actual JS heap bytes or a hard peak
allocation limit. Decoding one large required page remains atomic.
Async store reads snapshot mutable reference descriptors before
yield and only register originally immutable verified references
for reuse. Legacy HistoricalRun.advance completes the stage
even when an explicitly configured derived cap prevents sync,
returning a history block only in that opt-in case. Four new
focused bodies cover LRU cost, mandatory reads, in-flight
policy changes and legacy stage progress.

## H8D/E — Refined native reference gate

At 4dead6fa, nine cache-policy and async-transfer host-neutral
bodies passed adapted V8. The native Node async store body and
filesystem integration remain outstanding. A capacity-blocked
immutable next index event now remains blocked until residency
policy changes, avoiding repeated projection on later slices.

The coupled live-history diagnostic supports --async-pages,
--bounded-index, --cache-code-units=N and --plan-batch=N.
Async mode publishes via actual Node promise file operations and
separately reports admitted preparation/installation versus
transfer wall time. Bounded index mode checks cap refusal,
explicit release and exact bounded scan results against the
full control index. A cache retention proxy applies across
mandatory/optional reads. The diagnostic retains the previous
exact checkpoint and historical-query comparisons. Transfer
wall time is not frame latency; encode/decode remain atomic.
Choose a cache cap large enough for the explicit prefetch-hit
assertion (the reference command uses 1000000 code units).

New native integration test restores a complete HistoricalRun
with actual paged generation storage, rebinds the supply fixture
providers, injects publication failure and retries the original
capture after live continuation, exercises cache-disabled
required external reads, and proves exact restored continuation
and bounded availability/discovery parity under varying budgets.
A separate 256-leaf simultaneous deadline saturation test
exercises zero budgets, ordered targets, explicit backpressure,
settlement guard and exact checkpoint parity.

Next native gate (860 expected tests from 839 + 21 new):
```powershell
node historical-simulator/run-h6-verification.mjs
node --expose-gc historical-simulator/live-scheduling.bench.mjs --ticks=120 --profile-operators --plan-batch=16
node --expose-gc historical-simulator/live-history.bench.mjs --ticks=120 --async-pages --bounded-index --cache-code-units=1000000 --plan-batch=16
```
No remote CI reliance. Native diagnostic clean HEAD and complete
JSON required. Remaining H8 limitations: synchronous fallback
required reads, atomic capture/encode/individual operator and
hook fan-out, cache size proxy rather than measured heap,
linear capped-index scan rather than disk-backed arbitrary
index, and generation verification proportional to referenced
content. Production frame safety is not established by the
reference gate; resource-policy/host-specific refinements must
not change causal facts.

### Refined source verification (before native gate)

At 5ac68393eee4c738afdb3c15d8eb4c056d74d7ba, 25 focused
scheduling/planner/deadline-saturation bodies passed in adapted
V8 against 18 repository modules. The 256-leaf saturation test
passed. The refined mandatory diagnostic returned exact parity
on 100 regions / 24 ticks / seed 42 / four pairs / scale 1000:
13,777,000 individuals, 563 events, 588 changes, 96 slices,
3056 admissions, 1728 planner starts, 2471 provider steps,
16100 reconciliation items, eight deadline leaves, zero final
debt, work budget 32, plan batch 3, no finite host time budget.
A separate actual-source comparison substituted the previous
d053bc8 scheduler and interaction modules as control: previous
unrestricted, new unrestricted and new cooperative (work quota
cycling 0..8, reconciliation batch 7, plan batch 3) produced
byte-identical encoded world/scheduler checkpoints and queue
statistics on the same ordered 12/24 targets. This is a
reduced workload, not native performance or filesystem proof.

Across this increment 19 new host-neutral bodies passed in
adapted V8 at their respective revisions. Two new native-only
bodies (async content-addressed store and full paged provider
restore/continuation) and both native diagnostics are pending.
The total native suite is expected to grow from 839 to 860.
Current readiness remains the host contract; direct legacy
world reads outside protected lifecycle/reconciliation phases
are not independently proof of settled same-tick authority.

## H8E — Final native reference acceptance (2026-12-10)

Accepted implementation HEAD fa519935ab0c7c38f3e8dfb830cc991a9dba8408.
User-supplied native regression: 860/860, zero fail/cancel/skip/todo,
157996.8636 ms test duration, 159025 ms driver elapsed. Native start
header was not included. Browser and five scale gates were not
rerun for this H8 gate; their prior acceptance is not replaced.
Both independently supplied diagnostic headers identify the clean
tracked implementation HEAD above, Node v26.4.0, win32 x64,
explicit GC. No remote CI was used as primary verification.

Reference workload: 1000 regions, four pairs, scale 1000, seed 42,
120 ticks, 139,516,000 represented individuals, 4971 events, 4996
changes; ten ordered logical targets spaced 12 ticks apart.
Both native diagnostics returned exact-parity. Policy: work 32,
reconciliation batch 64, planner batch 16, soft time budget 4 ms.

Mandatory profiled diagnostic: unrestricted 552.4357 ms,
cooperative 534.4771 ms; 645 slices, 20480 admissions, 15144
logical planner calls, 15395 planner steps, 187478 reconciliation
items, eight lifecycle leaves, 4971 commits, zero final tick debt.
Slice p50/p95/p99/max 0.7878/1.1284/1.5903/4.1358 ms; two
overruns, largest 0.108 ms beyond the admitted budget.
Max reconciliation atom 2.7524 ms, activation 0.465 ms,
lifecycle 0.1091 ms. Interaction planner max step 0.4705 ms
(previous unpartitioned native max 13.8213 ms); total interaction
planner time 112.4273 ms versus previous 112.5929 ms.
Maintenance planner max 2.7203 ms. Previous profiled max slice
17.6557 ms. These are single-run observations, not upper bounds
or evidence that GC has been eliminated. Combined two-world peak
RSS 144060 KiB.

Coupled diagnostic: mandatory 646 slices, p50/p95/p99/max
0.7877/1.1265/1.4391/6.7317 ms; three overruns, worst 2.7196 ms,
max activation atom 5.9032 ms. Full 4971-event derived backlog
recovered; 9814 residue records, 608 optional-deferred slices,
stale job invalidated without invocation, 216-event prefix
completed, overflow rejected. Derived 156 slices, p99/max
3.5784/3.6944 ms, zero overruns. All 38 full pages archived,
39 async transfers including prefetch, zero transfer failures,
97.3544 ms combined transfer wall time. Archive prepare max
atom 6.0865 ms, nine overruns in 38 preparations; install max
atom 0.0702 ms, zero overruns. Prior synchronous archive had
19 overruns in 38 publications and max atom 11.1576 ms.
Comparison is of old combined synchronous work versus new
synchronous preparation, not total publication wall latency.
Zero-byte prefetch refused, subsequent async prefetch cache hit.
Event/change caches retained 721785/38190 encoded code units
respectively under per-journal 1000000 cap and two-page cap.

Derived index cap 64 records reached at event 32 and explicitly
released to zero. Four bounded scans matched 256 returned rows
against full-index controls, 1188 admissions, 44 slices,
max 0.8366 ms, zero overruns. These were bounded sample queries,
not exhaustive full-index scans of all 9814 records. Combined
heap after index build 32894536 bytes, after release 29692544
bytes. Combined three-world peak RSS 207968 KiB; not isolated
production memory.

Checkpoint capture max atom 2.3332 ms; publication start
4.0523 ms, wall 273.0808 ms including live continuation;
paged restore 188.104 ms. 38 reused segments, two encoded
journal tails, 1152287 bytes written, 7129528 reused segment
bytes. Restored 4971 events while live progressed to 6014;
continuation 132 slices, max 1.7976 ms, zero overruns.
Manifest digest
3d78a3b7be17f638dc22fbdf12d485c368f1cb1e1ff4667a8d6fcda04093b3ce
matches the preceding native diagnostic exactly. The benchmark
compares restored scheduler state but does not rebind it; the
separate passing native h8-restored-live.test.mjs covers
provider rebinding and exact continuation under changed budgets,
cache-disabled reads, publication failure and exact-capture retry.
The native suite also includes 256 simultaneous deadline leaves,
zero and variable budgets, fake-clock jitter, ordered target
backpressure, optional invalidation/starvation, page corruption
and cache policy tests.

### Acceptance disposition

H8A: accepted — logical time independent of host clock, explicit
soft admission, zero-budget checks, observed debt/overrun.
H8B: accepted — resumable due leaves, reconciliation and selected
interaction provider, deterministic chronological/same-tick
ordering, protected intermediate phases.
H8C: accepted — optional/derived work independent of authority,
bounded queues, invalidation, readiness and mandatory precedence.
H8D: accepted within reference scope — explicit page and cache
policies, async optional transfer with verified settled install,
bounded derived residency, separately admitted checkpoint capture
and host publication, explicit backpressure and failure handling.
H8E: accepted within reference scope — native regression,
reference diagnostics and restored continuation parity. H8 is
closed for this scope; it is not acceptance of a particular
production game host, empirical calibration or all workloads.

Residual constraints (carry into H9, not hidden by acceptance):
- Required historical cache misses still synchronously read and
  decode; do not treat prefetch as a correctness dependency.
- Some mandatory operations and GC are atomic. Archive capture
  still exceeded 4 ms in nine preparations. Checkpoint capture,
  hashing, hook fan-out, world helper scans and generation
  verification can grow with workload. No hard CPU deadline.
- Optional services wait for settled boundaries without accepted
  mandatory target debt; sustained overload can defer archival
  maintenance, increase resident authoritative history and delay
  saves. The host must apply backpressure, not drop events.
- Cache code units and residue counts are retention proxies;
  transient allocations, authoritative mutation maps, page
  descriptors and other indexes are not globally byte-bounded.
  Bounded historical scans are a linear fallback.
- Only settled state is checkpointable; interrupted unsettled
  phases recover from a prior valid checkpoint and ordered inputs.
  No claim of arbitrary instruction-level crash resume.
- Node async I/O is not worker-isolated encoding, mandatory
  async reads or hard frame-time isolation.
- These are reference workloads and tests, not empirical human
  history calibration, production Zomboid multiplayer acceptance,
  or indefinite full-speed live execution proof.

No engine changes are needed in this acceptance/documentation
commit; do not rerun the native suite merely for this closure.
Proceed to h9-physical-integration-design.md for interface audit
and implementation. Preserve H1-H8 reference behavior.
