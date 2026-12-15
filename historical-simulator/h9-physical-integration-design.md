# H9 — Physical entity integration (handoff and proposed design)

**Roadmap update (2026-12-10):** [Reality and shared-semantics roadmap](reality-roadmap.md) governs the parallel host-independent R1–R6 track. H9 remains the generic authority/representation/recovery boundary and H10 the game realization lane, not completion of HE. Continue H9A settlement and native verification while R1 audits the shared corpus and registries. Master timeline inquiries must pin corpus/model/LOD provenance when those contracts become available; distinguish optional rendering from authoritative semantic/lexical records. Do not make the standalone observatory or reality expansion depend on actual Zomboid integration.

Status: H9A initial implementation below; no gameplay verification. H8 accepted implementation
fa519935ab0c7c38f3e8dfb830cc991a9dba8408. See the final H8
acceptance section for verified scope and residual resource risks.

**Target-first host initialization (2026-12-14):** See [HE initialization and authored reality](target-first-initialization.md). Hosts commonly request a seeded target-date world and its preceding history before participating in live authority. Generic initialization, anchor-event inputs, configurable reverse horizon and reconciliation are standalone HE work; authored map interpretation, overlay, conditional native distributions and residue realization are later adapter work. H9E/H10 remain parked. No native hooks selected by this planning update.

**Scenario preset boundary (owner decision, 2026-12-14):** Zomboid supplies versioned scenario presets and a physical adapter, never a special HE execution mode. Knox is an optional event/model package with a scheduled or conditional introduction and aspirational black-swan designation; its realized consequences are not guaranteed. Sandbox settings resolve into generic manifest parameters, explicit constraints/interventions or host-only options with documented authority. Ordinary, pre-event and alternative-event worlds remain valid. See [target-first preset contract](target-first-initialization.md#2a-host-presets-and-event-packages--zomboid-is-not-an-he-mode). Native package mappings and implementation remain deferred with H9E/H10.

## Objective

Integrate an independent macro-first Historical Engine with a
physical host through a versioned adapter. Project Zomboid is a
consumer; engine rules and authoritative identities are host-neutral.
Preserve the same committed civilization through historical generation,
live simulation, realization, return and reload. Do not rely on
unreleased Indie Stone NPC/Metaworld systems. H10 is distinct:
historically grounded meta-events, tableaux and broad gameplay
integration. H9 is the authority and physical representation boundary.

## Existing contract audit

- host-service.mjs is the H3K reference single-writer service over a
  completed playable HistoricalRun. It owns bounded per-ordinal
  representation leases, increasing tokens, per-host sequences,
  latest identical request receipts, exact tick/revision guards,
  transition/transfer commands, polling and host-service v1 checkpoints.
- Current status() calls scheduler.next(), which can refresh planners.
  Its advance() uses the legacy scheduler. This predates H8's cheap
  readiness and ordered cooperative target contracts. An adapter
  must not use these paths as frame-budgeted observation.
- Current leases prevent multiple active host representations, NOT
  macro simulation of that entity. Leased ordinals remain in world
  counts and can experience macro transitions or transfers. This is
  a useful default for representation-only entities; explicit physical
  executive delegation needs a separate domain-specific contract.
- Current acquire scans world ranges for unleased ordinals and poll
  builds/sorts the host's lease list. Both are potentially costly
  at scale. A global revision guard is coarse; latest receipt alone
  cannot resolve arbitrary lost-response or process-crash windows.
- host-service.node.mjs is a trusted local JSON-lines reference
  process using the supply fixture, with decimal BigInt strings.
  It is not actual game integration or an authenticated network
  transport. Save uses a full host checkpoint; audit composability
  with H7 paged generation storage before modifying formats.
- Existing HostService checkpoint/restore, host process, world
  ownership, region, movement, identity and lifecycle tests are
  compatibility baselines. Review actual game bridge and save
  facilities on the branch before selecting a transport or patch.

## Invariants

1. One authoritative world and one stable identity per individual.
   A physical entity is a projection of an identity, never an
   independent population count. No double creation, disappearance,
   conversion or death caused by streaming, retries or crashes.
2. One active physical representation lease per eligible identity
   across hosts. Lease, native handle and behavioral authority are
   distinct. Realization itself is not a biological birth; unloading
   is not a death. Existing committed historical facts survive.
3. Explicit domain authority for physically resolved behavior.
   Begin with representation-only mirroring and exact external
   actions through existing world operators. Any later delegation
   must arbitrate conflicting macro/physical proposals deterministically,
   retain unavoidable lifecycle/environment effects, and never
   suspend biological causality merely because an entity is rendered.
   Neither side may silently commit the same consequence twice.
4. Host logical input sequence and boundary determine outcomes;
   CPU, wall time, client frame rate, polling and retries do not.
   No backdating; unsettled state cannot authorize host actions.
   Slow hosts see explicit lag/debt or wait at a known boundary.
5. Preserve exact BigInt identities, coordinates/region ownership,
   resources/assets, provenance and event ordering across adapter
   serialization. No conversion through lossy JS or Lua numbers.
   Host observation is not an authoritative event until validated
   and committed. An external event is not proof of a mechanism
   beyond supplied evidence.
6. Host resource exhaustion, disconnected clients, missing native
   handles and failed saves must be explicit. Reconcile through
   bounded, idempotent operations with a documented recovery policy.
   No automatic wall-clock lease expiration that changes causal facts.
7. Zomboid zombie creation must poll and realize eligible HE
   identities, not synthesize an independent zombie census. Native
   map placement is constrained by actual geography/navigation and
   eligibility; failed placement does not destroy or relocate a
   citizen. Maintain mod-compatible native behavior where possible.

## Proposed delivery order

H9A — Cooperative service boundary: adapt existing HostService
incrementally; non-refreshing readiness, explicit ordered demand,
settled observations and ingress, bounded read pages, versioned
wire semantics, exact retry compatibility and debt reporting.
Review how pending demand survives recovery; do not serialize
unfinished planner/deadline phases. Preserve legacy compatibility
where practical. Add fake-host tests before touching the game.

H9B — Realization lifecycle and identity reconciliation: scoped
eligible selection, bounded acquisition and polling, explicit
request/grant/ack/return protocol, duplicate suppression, stale
handle and reconnect recovery. Distinguish reservation from
successful physical spawn and native teardown. Authoritative
population summaries include realized and unrealized identities
exactly once. Define spatial anchor fidelity without inventing
uncommitted exact positions.

H9C — Causal ingress and authority: validated physical observations,
exact identity transitions, movement, damage/lifecycle effects
through appropriate authoritative operators, stale-observation
and conflict rules. Design delegation only for domains with
defined causal handoff, not universal physical authority. Test
same-tick macro conflicts, duplicate/out-of-order/retried input,
capacity pressure, identity and ownership conservation.

H9D — Durable host recovery: couple host mapping/receipts and
settled engine checkpoint generations through an explicit recovery
contract. Audit native save/load capabilities, distinguish confirmed
publication from ambiguous completion, retain ordered input when
needed, and reconcile host handles against authoritative grants.
Prove no duplicate/dropped identity across restart and branch
mismatch. No premature assumption of distributed atomic commit.

H9E — Actual Zomboid adapter and reference acceptance: inspect
existing Java/Lua/mod hooks, choose minimally invasive integration
and a supported process boundary. Run fake-host and native
Zomboid cases for initial population, streaming, spawn failure,
unload/return, external death, migration, disconnect/restart and
sustained overload. Measure host frame/slice behavior separately
from simulator throughput; use local native execution, not CI
alone. The engine can run independently of the game frame loop;
do not assume a fixed tick/frame relation. H8's synchronous
required-read fallback, atomic encoding, memory proxies and
maintenance starvation need host-specific measurement and policies.

Do not automatically proceed into H10 narrative realization or
replace existing native meta-events as a side effect of H9.
The above sequence is a proposed implementation order, subject to
actual game-source audit; no decision on final transport, process
ownership, persistent handle schema, physical authority arbitration,
or native hook selection has yet been made.

## H9A — Cooperative host service, initial integration increment

HostService now owns the existing LiveSimulationDriver. status is
non-refreshing; it returns contractVersion 2, diagnostic processingTime,
readiness and outstanding target/debt. time/revision/eventCount are
null until reconciled AND all accepted demand drains. Intermediate
ordered target boundaries are not authorization points. Use
requestThrough(target), demand(), slice({workBudget,timeBudgetMs,clock,
reconcileBatch,planBatch}), and inspect complete and blockedReason.
advance({target,budget}) remains a convenience, now cooperative;
budget counts admitted work, not legacy activations. Its default is
unbounded for offline callers. New ingress after a world mutation must
wait for explicit settlement (slice at the current target). Receipts
for already committed commands remain retrievable during debt; they
are historical acknowledgments, not new authoritative observations.

Targets are monotonic and bounded by maxPendingTargets. A full queue
refuses new demand without discarding accepted boundaries. Retain
refused inputs and retry; repeated latest target is a no-op. An
unfinished implicit same-tick settlement must finish before accepting
a new target. One logical demand writer owns the service; no concurrent
scheduler/world mutation outside this owner. If execution fails, stop
and recover rather than assume a partially processed slice is safe.

Recovery: host must durably record the exact ordered logical targets
and commands (including completed targets since the last durable
settled checkpoint) before submission, including requests whose
response may be lost. The service checkpoint is permitted only when
all demand has drained and contains no unfinished phases. Restore the
last confirmed checkpoint and replay the ordered suffix, reusing
command identities and exact boundaries. demand() is a transient
pending queue, NOT a durable input log. Do not reconstruct the suffix
from its latest target or current debt; this would change the logical
input. No crash-safe input log or distributed commit is supplied yet;
durable publication and ambiguous recovery belong to H9D.

The existing latest-receipt-per-host rule is retained, now with
canonical object key ordering (numeric types still exact), a receipt
query distinguishing retired/not-accepted/unknown-host, and maxHosts
(default 4096) with no silent eviction. A host must resolve its current
sequence before sending another. Rejected commands do not consume
sequence. Poll uses per-host sorted ordinal lists and binary cursor
lookup; optional expectedRevision/expectedTime/
expectedProjectionRevision pin a page to the observation. Event
pages accept a fixed through prefix. Acquisition still scans matching
macro ranges, with candidate checks bounded by grants plus occupied
leases; skipped underlying ranges and individual locate/read costs
remain atomic. Sorted array updates can shift up to the configured
lease cap. Full incremental selection is H9B.

Checkpoint v2 adds host/target caps and projection revision; v1
checkpoints migrate, including previous latest request fingerprints.
No simulation checkpoint format changes. Legacy decimal-string JSON
lines remain supported. Version 2 JSON lines use the existing exact
checkpoint codec: {id,version:2,payload:JSON.parse(encodeCheckpoint(
{op:"status"}))}; success returns the same envelope with ok:true and
encoded payload. Decode with decodeCheckpoint(JSON.stringify(payload)).
This preserves nested BigInt, strings and undefined without tag
collisions. Version 1 remains a schema-specific decimal-string
transport; unknown wire versions fail. Node supplies monotonic
performance.now for finite cooperative time budgets. New operations:
demand, requestThrough, slice, receipt. Still a trusted local reference
process, not an authenticated network service or game frame driver.

Game-side preliminary audit: root architecture preserves the native
backend, geographic projection and narrow optional extensions. The
main-branch terrain integration documents Lua diagnostics, guarded
Java/ZombieBuddy transforms and native version/hash refusal, with
source distributed across incremental archives/patches. No native
spawn/stream/kill/save hook or transport is selected by this H9A
increment. Full game-source and installed API audit is required
before H9E; HE remains independent.

## H9A extension — Host-directed temporal inquiry and refinement (design)

A host is not merely a consumer of present-state projections. It may
request arbitrary past or future intervals, bounded by declared
scenario/model capabilities and available evidence, scoped by geography,
identity/range, cohort, institution, domain, mechanism and desired
resolution. HE owns the interpretation and computation; Zomboid is
only one consumer. This extends the generic service boundary, not H10
tableau/narrative materialization.

Distinguish the following explicit request modes:
- committed-history: query immutable facts, including exact identity,
  occurrence, provenance and historical time/region;
- reconstruct: recover an as-of state from a valid checkpoint and
  replayable inputs, or exact historical projections where supported;
  report unsupported fields/intervals rather than inventing state;
- elaborate: refine coarse committed history within its constraints
  using versioned model semantics and deterministic identity/time keys;
  preserve aggregate counts, stock, ownership, chronological ordering,
  existing details and cross-boundary consequences. Distinguish exact
  derived facts, conditional compatible detail and unresolvable gaps;
- explain: trace causal links and recorded model evaluations, reconstruct
  pre-event inputs where supported, or supply explicitly conditional
  hypotheses; separate objective events, engine attribution, subjective
  experience, remembered experience and expressed rationale;
- forecast: project possible future outcomes from a pinned basis,
  declared assumptions and model version, with uncertainty and horizon;
- simulate-branch: execute an isolated hypothetical future (or a
  counterfactual from a retained past boundary) using ordinary engine
  operators and explicit scenario inputs. Its committed facts belong
  only to that branch; no automatic merge into the live world;
- advance-authority: explicitly ordered mandatory demand through the
  existing service. Not an implicit side effect of a query or forecast.

Backfill is not arbitrary canonical rewriting or mandatory dense
simulation of every past instant. Historical replay may require
dependencies outside the requested spatial/domain/time window; admit
them or report insufficient evidence. Missing events are not evidence
of non-occurrence. Do not introduce retroactive events with material
unaccounted effects. If an elaborated detail must become persistent
because it later matters, use a distinct validated deterministic
refinement/commit contract; optional job completion order must not
decide facts. A requested consequential refinement must block dependent
authoritative work until its prerequisites settle, rather than silently
substitute a lower fidelity answer. Any actual historical revision
requires a distinct branch/explicit scenario policy, not a host read.

A future projection may include already scheduled commitments,
conditional forecasts, and isolated forward replay. A committed future
in a live interactive world is not knowable without executing through
its logical inputs. Invalidate or mark live-basis forecasts stale
after relevant revision/input/model changes; do not accept forecast
results as observed facts or use speculative future evidence in past
explanations. Read-only computation must never mutate the live branch,
advance its clock, consume identity counters, acquire representation
leases or use its authoritative random streams.

Prefer a versioned declarative request descriptor (request id,
world/branch, settled basis revision/event frontier, mode, interval,
scope, resolution/model profile, assumptions and output limits).
Return bounded pages with provenance, epistemic/authority classification,
coverage, missing dependencies, continuation and explicit readiness.
Separate logical result identity from mutable execution budgets.
Requests are resumable and deduplicated, with cancellation and admission
limits; optional computations yield to mandatory work, while an
explicitly accepted consequential prerequisite is ordered mandatory
work. Pinned prefix/branch results are not mislabeled as current
observations. Forecast branch resource admission and retained snapshots
need separate policies; no assumption of unlimited clone memory.

Reuse H4 archive occurrence elaboration and causal traces, H6 citizen
and retrospective decision/subjective-history APIs, H7 checkpoint and
page facilities, and H8 history readiness/scans/optional jobs. The
existing APIs establish useful primitives, not arbitrary as-of replay
or universal explainability. Start with bounded declarative history
queries and explanations over supported providers; then evaluate
checkpoint-based reconstruction and isolated forecast/branch execution.
Do not expose arbitrary executable callbacks over the host wire.
Generic persistent refinement and broad model-specific explanation
coverage are later work; H9B/C/D/E remain separate delivery gates.

Acceptance: overlapping requests, different work budgets/order and
restart produce the same exact supported results at the same pinned
basis; no changes to live authoritative checkpoint for read-only work;
no future leakage into historical explanations; explicit stale
forecasts and incomplete coverage; bounded requests and cancellation;
isolated branch conservation and exact ordinary continuation; no
automatic promotion of conditional details to facts. A fake-host
fixture should exercise past, present and future requests without
requiring a physical game adapter. No implementation or test result
claimed by this design addition.

### H9A temporal inquiry — first executable historical provider

HostService.inquiryBasis() pins world, branch, scenario/provider version
and committed event frontier (not an as-of snapshot certificate).
HostService.inquiry({version:1,id,basis,mode,...selectors},
{workBudget,timeBudgetMs,clock,maxResults}) supports:
- committed-history: inclusive from/to BigInt ticks, after event cursor,
  scope.region (exact historical anchor), ordinal (explicit role range),
  role, kind and mechanism (exact mechanism ID). One event projection per
  admitted unit; output limit 1..1000. Repeat the same request with next.
- explain: eventId, explicit committed causal graph only; bounded node
  output and unresolved frontier. Expand frontier roots with separate
  requests; the graph is not a complete explanation of all mechanisms.
- elaborate: eventId and role/ordinal/count, or eventId/index for an
  existing declared interaction batch plan. Reuses existing exact focus
  and consistent elaboration rules, never commits an additional event.

No eager residue index is needed: HistoricalArchive.queryCommitted
projects an exact pinned row and reuses the same elaboration code.
New reads wait for full host settlement; accepted mandatory demand takes
precedence even before the scheduler starts it. Zero work performs no
event read. Node JSON lines expose inquiryBasis/inquiry in either wire
version; use v2 for typed BigInt results. Queries have no retained
server job state; caller-owned continuations can be dropped, retried,
or replayed after restore against the same retained branch and prefix.
No inferred coverage of unrecorded facts, as-of state or future interval;
identity filters cover explicit participant roles, not every possible
domain-specific evidence relationship. Single event projection and
cause fan-out remain atomic; result-count cap is not a byte or time cap.
Unsupported modes (reconstruct, forecast, simulate-branch and
advance-authority) report unsupported rather than inventing results.
Broader temporal providers and isolated forecast sessions follow.

## Master timeline and bounded render windows (H9A extension)

The master timeline is a logical coordinate space, not a dense array of
all past and future state. Keep separate: authoritative frontier, host
playhead, selected/working range, computed coverage by track/fidelity,
and render progress. Hosts may clamp and slide their working range;
moving a playhead, clipping a view, changing display sampling or evicting
a render cache must not advance/reverse the canonical clock or change
committed facts. There may be multiple independently moving host views.

Render windows carry world/branch, input basis, model/version, scope,
resolution, dependencies, coverage and classification. Cache derived
frames/chunks or reconstruct them on demand. Frames need not be uniform
ticks, complete world copies or permanent records; compressed events,
checkpoints, interval state, sparse details and temporal interpolation
(where declared safe) may all serve a track. Missing/unrendered regions
are distinct from empty or nonexistent state. Overlapping renders must
agree on exact facts under the same input basis. Cache invalidation is
based on causal dependencies, not only spatial/temporal overlap.

A crucial current constraint: H8 ordered logical targets are actual
inputs, not display samples. A preview with different declared logical
boundaries may be a different run. Scrubbing or changing display
sampling must not insert such boundaries. Exact historical rerender
requires the original checkpoint and logical input order; additional
as-of states need a model-supported read/reconstruction operation.
Do not claim arbitrary sampling invariance before proving it.

Timeline editing:
- Clip/trim: a non-destructive range/reference into a branch or render,
  including source basis, selected tracks and dependency information;
  trimming visibility/storage does not delete canonical history.
- Copy: reuse a reference or a deterministic scenario/constraint template.
  Do not duplicate people, assets, events or liabilities by copying pixels.
- Paste/move: specify time/space transformation, identity and resource
  mapping, entry/exit boundary conditions and treatment of cross-clip
  dependencies. Validate conservation, lifecycle and causal ordering.
  Incompatible clips may be refused or require additional resolution.
- Override: explicit versioned intervention/model constraint on a working
  branch; keep predecessor lineage and invalidate dependent render ranges.
  Rerender from the earliest affected valid checkpoint with required
  external dependencies, not merely replace visible rows.
- Branch adoption: choosing an edited scenario as the authoritative
  continuation is an explicit validated operation, with durable lineage,
  physical projection reconciliation and no silent merge/rewrite.
  Existing committed facts remain attributable to their original branch.

This is not a universal event splice or rollback algorithm. First expose
bounded exact committed windows and isolated future previews. Later
introduce checkpoint-backed past reconstruction, cache coverage maps,
sliding/extension and edit plans, dependency invalidation and validated
branch adoption. Consequential refinement uses ordered authority rules.

### Executable future render window v1

HostService.timelineBasis() returns the exact settled head coordinates
(world, branch, scenario/provider version, tick, revision, eventCount).
previewStart({version:1,id,basis,boundaries,signals?,scope?},policy)
admits a paged HistoricalRun.fork from that current basis in one optional
atomic admission. Boundaries are 1..64 strictly increasing BigInt ticks
not earlier than the basis; they are declared logical inputs. Signals
are up to 64 existing scenario rule inputs at ticks within the window,
not direct arbitrary state patches. Scope selects up to 8 region
summaries and 16 exact ordinals. Unallocated ordinals are explicitly
identified as such. Scope affects projection only, not branch execution.

previewSlice({id},policy) cooperatively executes one branch stage at a
time; after settlement it admits region/identity projections and final
publication separately. No frame is published from partial simulation
or partial capture. previewFrames({id,after,limit}) pages immutable
buffered projections. The host can scrub these in any order without
scheduler calls. previewStatus exposes phase, render frontier and
liveRelation current/stale/unsettled; stale results remain conditional
on their original basis. previewDrop releases optional state. Cached
conditional frames remain readable during live mandatory debt, but new
preview work is deferred. All outputs carry conditional branch scope,
not live authoritative observation or lease authority.

Default capacity two isolated sessions (configurable maxPreviewSessions
1..16 at construction/restoration); request encoded length cap 65536
code units. Identical retained request id retries return its status;
conflicting reuse fails. No session id tombstone after drop: callers
must not reuse a logical id for unrelated requests. Basis coordinates
are not cryptographic checkpoint identities; branch lineage must not
be silently reused for divergent history. H9D durable generation
binding remains outstanding. Sessions are optional, not serialized in
host checkpoints, and may be regenerated from a retained matching
settled basis and exact request. Fork and individual projection costs
remain atomic; count/encoded request limits are not total heap/time
bounds. No branch promotion, arbitrary past reconstruction, clip
editing, interpolation, automatic sliding or generalized render cache
yet. No Zomboid integration changes.

## H9B — Managed realization protocol, initial executable increment

Representation-only lifecycle shares the exact ordinal exclusivity map
with the legacy acquire/release path. New commands require a pinned
projection revision in addition to the existing world/branch/tick/
revision/host sequence. Legacy acquire remains a compatibility path
and cannot obtain an ordinal held by a managed reservation. Managed
leases cannot use legacy release, transition or transfer; causal
authority is H9C.

Optional selectionStart({id,host,region,template,state}) and
selectionSlice({id},{workBudget,maxResults,...}) pin settled time,
revision and projection revision. Traverse unfiltered regional ranges
and inspect at most one candidate or one range per admission; no
population-sized array. Region traversal next() and individual range
reads remain atomic. Return exact candidate anchors, not coordinates.
Selection sessions are bounded (default 16, configurable 1..128),
ephemeral, read-only, stale on any pinned basis change, and explicitly
dropped. Lost pages may be rediscovered by restarting; scans grant no
rights. Empty filtered results are not inferred nonexistence until
complete. No durable selection cursor or indexed spatial placement.

reserve takes 1..256 exact {ordinal,region,template,state} candidates,
validates all current anchors/exclusivity/capacity before publishing
any grant. Scope eligibility is the requested actual state/template/
leaf anchor; the host determines which supported types it can realize.
No new identities or events. Host must use current projection pin.

Lifecycle:
- reserved: exclusive token, region-only anchor, no native object;
  cancelReservation is allowed only before beginSpawn.
- beginSpawn: verify anchor still current, bind host-supplied persistent
  native session/generation, enter creating before physical creation.
  Host must durably associate world/branch/ordinal/token/session with
  its native object before acknowledging; creation is idempotent by
  lease token, not a blind second spawn on lost response.
- creating: no other host may take the identity. spawnAck binds a
  unique host/session/handle. If the macro anchor changed in flight,
  acknowledge the actual object into returning and require teardown.
  spawnFailed releases only after explicit confirmed absence; uncertainty
  is not failure. No retry of creation after release with the old token.
- active: only a representation. Macro motion, lifecycle and other
  state continue; anchorCurrent exposes mismatch, not a fabricated
  new position. beginReturn verifies exact native session/handle.
- returning: retain exclusivity until teardownAck with exact handle
  and explicit confirmed absence. No death, population removal,
  teleport or resource refund is implied by return.

Native handles are scoped by host and native session; no duplicate
binding to an outstanding managed lease. Host sequence replay retains
the latest exact receipt. No automatic timeout/reclamation; disconnected
or uncertain hosts retain exclusive claims. Reconnect uses poll and
reconcileNative with pinned revision/time/projection revision and up to
256 supplied inventory rows. It reports retain, ack-spawn,
teardown-required, quarantine-orphan or quarantine-conflict; no writes
or inference of absence from omitted entries. Duplicate inventory
handles/tokens are detected within each page and conflicts against
bound handles globally. Cross-page inventory duplicate discovery and
durable native enumeration/absence proof are adapter responsibilities;
trusted host assertions are not physical verification. Reconcile
missing native objects via explicit return/absence protocol only after
actual inventory check. No autonomous session takeover/rebinding.

Host checkpoint v3 persists managed phase, anchor, session and handle,
rebuilds uniqueness/counters, rejects malformed managed records, and
reads v1/v2 legacy records. Old v2 readers must not load v3. The v2
wire envelope is unchanged; new commands and selection/reconciliation
operations are additive. No durable cross-process commit or host save
coordination yet (H9D). Status reports exact phase counts, which are
projection counts not additional population. Native game integration
remains untouched.

Native integration test now exercises discovery in a separate fresh
process, exact managed reserve/spawn/ack/reconciliation/return, save,
restart in returning and final teardown. Native verification has not
been run in this environment. Initial adapted V8 execution: 7/7
managed realization bodies using 20 repository modules (Node test/
assert and structuredClone compatibility; unrelated inquiry/preview
constructors replaced with no-op shims due connector retrieval cap).
Two additional restart/eligibility bodies are included in the gate.

## H9C — Scenario-admitted physical ingress (initial executable increment)

ScenarioRegistry.register accepts physicalIngress contracts (default
none). These are declarative, normalized and pinned to the provider
checkpoint; restore rejects a changed contract even at the same
provider version. Each contract has id/version, trusted host IDs,
template, optional reportActions (movement/lifecycle), exact movement
edges {state,from,to} (leaf anchors), exact lifecycle edges
{region,from,to}. No arbitrary callbacks or host-defined policy.
Current scope is deliberately small: trusted reference scenarios may
admit exact external effects, not grant universal movement/biological
control. A location edge is a declared scenario admission constraint,
NOT proof of travel, route, duration, custody or collision feasibility.

Managed physicalIngress commands require active lease, exact native
session/handle, current settled world/tick/revision/projection revision,
matching current anchor and explicit observed anchor, monotonically
increasing per-lease observationSequence (starts at 1), contract
id/version, action, disposition, target and reason. Optional bounded
causal links and opaque evidenceRef are retained. Unsupported fields,
stale anchors, disallowed contracts/edges and invalid causal inputs
reject without consuming sequence or creating an event. Host's latest
exact command receipt can be retrieved even while settlement is
pending; an observation repeated with a new host sequence is rejected
by the per-lease stream. This is not durable arbitrary-request dedupe.

- reported / attempted: recordAssessment with structured physical-ingress
  evidence. Records the report or claimed attempt, not the target
  action or asserted state as truth. No physical effect is committed.
- effect / movement: exact single ordinal transferRanges, preserving
  identity/reserves and recording existing operator evidence; the
  lease anchor advances only with accepted authoritative movement.
- effect / lifecycle: exact single ordinal transitionRanges using
  existing external lifecycle edge validation; active representation
  enters returning, with no implicit native teardown. No second
  death or disappearance on native teardown.

Evidence explicitly records provider contract/version, host, branch,
lease token, session/handle, host and observation sequence, observed
tick/revisions/anchor, claimed action/target and evidence reference.
Classification is accepted-external-effect, host-reported-observation
or host-reported-attempt; source is a trusted report, not independently
verified physical proof. Future causal edges fail closed. The existing
archive projection preserves this evidence without adding a new
journal format or mutating the core lifecycle/movement operators.

Macro execution continues in every domain. Settlement orders competing
effects; stale submissions do not override prior macro consequences.
Physical movement here is scoped leaf transfer, not delegated route
execution; lifecycle effects are declared external edges, not a damage
model. Actual exclusive domain delegation must first bind a specific
macro provider's arbitration, commitments, interruption and return
semantics; no blanket suspension or transfer of physiology. Unknown
or unsupported damage, continuous coordinates, interactions, costs,
resources and shared semantic action mappings are not fabricated.
Existing legacy acquire/transition/transfer remains compatibility
only and should not be used by a new native adapter.

Host checkpoint v4 retains last accepted observation sequence for each
managed active/returning lease. v1-v3 readable, v3 readers must not
load v4. Scenario checkpoint format unchanged, additive optional
physicalIngress contract pin (old empty providers compatible).
The generic command wire envelope is unchanged. Native process
fixture has no ingress policy by default. H9D durable generation/
cross-process synchronization and H9E physical validation remain.

H9C hardening: provider contracts explicitly select compressed exact
subject ranges or "all"; no implicit broad population permission.
Report-only and effect-only contracts normalize idempotently. The
reference leaf-transfer path refuses source/destination transit
containers, even if a configured edge names one, because existing
scheduled traversal and compressed journeys own their occupancy and
capacity commitments. Other provider-specific reservations must be
excluded by the scenario's explicit subject scope; general arbitration
is not inferred by this reference path. H9C next: a real bound movement
provider handoff before any exclusive execution grant.
Host checkpoint v4 also pins the last observation event ID and
checks its physical ingress evidence against the retained lease,
native session/handle, branch and observation sequence on restore.
This is a latest evidence consistency check, not a full historical
host input log. The wire exposes physicalContracts for inspection.

## H9C — Provider-owned edge execution handoff

The scheduled traversal provider may explicitly enable physicalHandoff
per single-member job ({hosts,states}). No configuration change or
extra checkpoint fields for ordinary jobs. Trusted provider runtime
bindings are registered against the actual scheduler, not supplied
by a host. An ownership index over compressed job membership prevents
generic host transfers from bypassing active scheduled jobs, including
before departure. Other unbound movement providers remain scenario
scope constraints.

At a settled admitted corridor edge, an active managed representation
with matching native handle and current anchor can submit
traversalHandoff(provider,job,observed). The provider validates exact
subject, host, allowed state, current lane and that modeled due is
still in the future. It records an administrative grant assessment
and retains existing occupancy, service headway, itinerary and due.
At due the activation records one administrative hold and retains
containment without periodic retries or automatic timeout. Other
agents and lifecycle/environment mechanisms continue normally.

traversalArrival requires the same grant event, active native
identity, current anchor/state, settled boundary at or after modeled
due, and current exit condition. The provider commits its ordinary
exact corridor exit with structured host evidence and causal chain,
advances its itinerary and schedules the next ordinary step if any.
Early arrival and closed corridor are refused; detailed host timing
does not yet override the coarse minimum duration. This is a trusted
reported completion, not independent physical proof or continuous
path validation. Only admitted edge completion is delegated.

traversalRelease explicitly returns execution responsibility, not
arrival. It may be used despite a stale native anchor (e.g. macro
death), with exact grant/session/handle. Before due the original
activation remains; after hold it schedules normal exit evaluation
at the current logical tick. Physical return or physical lifecycle
effect cannot bypass the grant; release first. A subsequent ordinary
macro step can make the native anchor stale; reconcile normally.

Provider grant state is in existing scheduler checkpoint (opt-in
job policy pinned by configuration), with grant-event provenance
validated during provider restore. HostService additionally requires
every outstanding grant to match exactly one active managed lease
and branch on adoption/restore/checkpoint. No separate lease field
or host checkpoint version change. Forked historical runs retain
unresolved commitments; they do not silently grant a forecast access
to live physical input. A forecast can hold such an edge indefinitely.
No automatic branch adoption or host takeover.

No multi-member split, dynamic arbitrary action delegation, physical
reroute, movement time recalibration or independent verification of
native progress. Existing transit/lifecycle constraints remain.

Hardening: provider restore checks exact grant and hold assessment
evidence, and host adoption/checkpoint verifies the pending explicit
activation exists iff the edge has not reached its hold. This is
offline consistency validation, not a frame-time scan. A standalone
fork retains the provider state but cannot become a new HostService
with unresolved grants from a different branch.

Active leases can use reanchor after confirmed native placement at
the new authoritative region, only if the authoritative template and
state remain unchanged, no edge grant is outstanding, and the current
settled observation/handle matches. This is projection reconciliation,
not a transfer or historical event. Inventory reconciliation reports
reanchor-required for that case, teardown-required for changed
template/state or a stale outstanding grant. This supports repeated
edge handoffs without mandatory native respawn after each ordinary
provider step. The adapter must actually reconcile its native object;
HE does not infer exact coordinates or prove placement.

Adapted source checks: 9/9 new host-traversal handoff tests passed
against 20 actual modules, with empty history contract/archive and
unrelated optional-work, selection, timeline and inquiry shims due
connector module limits. 6/6 existing scheduled traversal regression
tests passed in a separate 18-module run with actual history model
and no domain substitutes (Node test/assert/structuredClone shims
only). A fork-isolation case is added for the native gate. Normal
(non-opted-in) job restore does not inspect historical handoff
evidence. Native regression, actual host game integration and hard
resource/latency bounds remain unverified.

## H9D — Paged host generations and accepted-input recovery (initial)

HostService.checkpointParts captures H7 immutable journal prefixes
and copied host metadata in one wrapper. H7 generation writers/readers
accept host-service v1-v4. HostService.restoreParts rebinds the
scenario and validates leases, receipts, observation evidence and
traversal claims. Existing wrappers remain supported.

DurableHostSession is an opt-in single externally fenced writer.
One settled logical input (command or target) per global consecutive
index. Apply privately, publish a checksummed immutable accepted-input
record (prior hash, stream, exact pre-input basis, input and outcome),
then expose receipt/state. The external host MUST retain durable
intent before submission and never act on an unacknowledged grant.
A crash before publication discards the private attempt; ambiguity
requires reopening the journal. This is accepted-input logging before
acknowledgment, not an engine write-ahead intent log. Invalid commands
that throw during application fail-stop the session too; restart
from the accepted prefix and correct the input.

Targets are journaled before slices run. New logical inputs require
settlement. Restore the latest committed H7 generation, audit the
retained input chain and its checkpoint cursor/hash pin, replay the
suffix in exact order, validate every replay basis and outcome, and
drain the accepted frontier. Recovery slice budget is explicit.
Exact old global-index retries recover retired host receipts;
conflicting retries are rejected. Record count/size bounded, no
pruning, compaction or implicit rollback. An externally confirmed
frontier can detect missing tails; otherwise a missing final
unacknowledged record is indistinguishable from never published.

Generation publication pins stream, input index and chain hash in
the same H7 generation. Ambiguous save publication fail-stops.
External generation identity and frontier can be pinned on recovery.
Native save pins name a confirmed current HE generation (stream,
host, nativeSaveId, manifest hash, input frontier and basis).
compareNativePin classifies foreign, ahead/behind, conflicting or
matching pins. Even a match requires native inventory reconciliation:
not proof of native publication or distributed atomic commit.

Node storage uses fsync and no-clobber hard-link publication for
numbered input records and H7 generations. POSIX directory sync;
Windows retains H7's caveat. External single-writer fencing is
required; concurrent native effects are not safe. Recovery audits
the complete retained chain; save scans catalog, not frame-budgeted.
Trusted immutable storage, no Byzantine tamper resistance.

Reference JSON-lines: --durable-new DIRECTORY STREAM or --durable-load
DIRECTORY, exact wire v2. durableSubmit({index,input:{op:"command",
command} or {op:"target",target}}), slice, durableReceipt,
durableSave, nativeSavePin, compareNativePin and read operations.
Legacy mutations/saves refused in durable mode. Reference fixture,
not actual game wiring.

Recovery hardening: re-synchronize the input directory on catalog
audit and generation directory after validated restore, including
an ambiguous previous link publication (where supported). Explicit
reconcileMissing accepts only supplied missing lease/handle claims
at a pinned settled boundary. It reports verification/cancellation/
spawn-failure/return/teardown or traversal-release requirements;
it does not infer absence from omitted rows or mutate anything.
The ordinary sequenced protocol must still confirm teardown. Legacy
JSON-lines --load refuses a durable recovery-pinned checkpoint.

Adapted source checks: 7/7 initial durable-host tests passed using
20 actual repository modules, an in-memory fault-injecting store,
test checksum shim, Node test/assert/structuredClone compatibility,
empty archive/history-contract and unrelated optional-service shims.
Additional missing-object test and two native filesystem/process
test bodies are included in the native gate. This is not native
filesystem or abrupt-process-exit validation. H9C native regression
was reported all passed before H9D work. Native adapter ownership
must transfer to DurableHostSession; do not mutate the underlying
run/service independently or retain an unfenced concurrent writer.

## H9D focused native gate / H9E audit (2026-12-10)

User reported Windows Node v26.4.0 focused H9D test output:
10/10 passed, including real H7 host generation paged suffix restore
and separate JSON-lines process recovery, duration 408.9846 ms.
H9D accepted within reference scope; full native regression at
1002673873e2f50937f5aaf68f18fa2b2d34caa1 not separately established
by this focused output.

H9E branch tree audit at that HEAD (959 entries, not truncated):
runtime/geometry, runtime/terrain_visibility, runtime/cache_observer,
runtime/cache_diff, runtime/cache_residency and runtime/visibility_profile
contain guarded Java hooks, fixtures, and native diagnostics. For example
runtime/cache_observer/src/cvterrain/cacheobserve/entry/Main.java
checks resource hashes, resolves targets before collecting an exact
patch count, then requests registration. Geometry EdgePatch uses strict
matching. These are reference integration conventions, not evidence
of any existing native population creation adapter. Actual installed
game class binaries and exact current B42 patch build are unavailable
in the repository. Do not infer a safe population suppression hook
from a method name or copy the historical cache hook hashes.

Added runtime/historical_host/audit_native.py, a read-only local
JDK javap inventory of candidate population, streaming, identity,
lifecycle, network and save classes. It fingerprints the actual
class bytes and extracts descriptors and relevant invoke callsites.
It does not load game code, patch it, or claim exhaustive call graph.
Run against the installed engine class root or jar and inspect the
report before selecting a native mutation point. Keep the initial
native hook pass observation-only and fail closed on signature/hash
mismatch. Existing terrain/cache integrations are unchanged.

First actual adapter should reconcile existing managed identities
at authoritative server/single-player boundaries, retain vanilla
placement/navigation and lifecycle where compatible, and only suppress
independent population production after all relevant native producer
paths and rollback behavior are verified. Client replicas do not
receive independent HE leases. Preserve vanilla fallback only before
managed population authority is activated; do not switch back to
independent population synthesis on ambiguous recovery. Any native
projection without valid lease must be quarantined, never counted
as another citizen. Native threading, persistent tags, load/save
order, virtual zombie pooling, corpse conversion and online identity
reuse need evidence from local native audit and runtime probes.

H9E transport foundation: runtime/historical_host/src/cvhistorical/host/
LineBridge.java supplies bounded non-I/O admission/poll with a single
ordered JSON-lines child process worker. Queue admission is not a
durable receipt; raw response correlation/codec remains the adapter's
responsibility. On exit or abort classify dispatched input as uncertain
and undispatched input as not sent, never silently retry. Capacity
includes pending, in-flight and unpolled completions; byte bounds
and UTF-8 validation prevent unbounded line retention. Process startup
and shutdown are off the frame path. Native JVM fixture passed on
Linux JDK 21 using Java 17 release target, with exact source blob
verification; test output encoding made explicit after a locale
negative control. This is a standalone transport, not a native PZ
integration or frame latency acceptance.

## H9E parked — standalone engine priority (owner direction, 2026-12-10)

The user reported Windows LineBridge fixture PASS; audit unit run
had one passing test and one skipped JDK-dependent integration test.
Actual class audit did not run (javap unavailable on PATH, example
engine path not substituted). These are recorded as limitations,
not work to resolve now. H9E and H10 are deferred until the owner
approves resumption after standalone self-sustaining HE acceptance.
Retain the native audit and Java transport sources as dormant
foundations; no game hooks, suppression, or native dependencies
are introduced. R1–R5 and ongoing R6, plus standalone timeline
development, are the active direction per reality-roadmap.md.
The generic H9A–D host interfaces remain useful for an independent
observatory and recovery. No native audit is required to proceed.
