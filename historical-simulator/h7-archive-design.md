# H7 — Durable historical archive and compaction

Status: initial source audit and proposed implementation order, 2026-12-10.
H6 reference acceptance is recorded in README. Engine baseline:
7e9f91d497004013cf2e2b500743e6f9fee616da (757/757 native tests,
five scale gates); browser baseline a6b707c8cce3004e0edb10cb425c60090c46ddd1
(both suites passed). H7 must preserve those semantics.

## Existing infrastructure and constraints

- checkpoint.mjs already provides a versioned lossless codec for plain
  data, BigInt and undefined, and captures synchronized world/scheduler
  revisions. Do not create another authoritative checkpoint schema
  just to change its storage representation.
- checkpoint.node.mjs writes a v1 SHA-256 envelope using a temporary
  file, file sync, rename and POSIX directory sync. It reads the entire
  envelope and payload. It has no segmented storage, incremental save,
  bounded streaming decode, generation catalog or recovery protocol.
- MacroWorld.checkpoint() includes full authoritative current state,
  events and changes and returns a structured copy. Restoration
  validates and reconstructs indexes, checks revision/change counts,
  and relies on event IDs, group ledger replay and detail provenance.
  Event IDs are one-based and densely contiguous within a branch.
  The effect-revision journal is separate from the event sequence.
- HistoricalRun.fork currently obtains a full checkpoint and restores
  a child, retaining parent branch, event count, time and revision.
  Branches have a common prefix but do not physically share that
  prefix through persistent storage yet.
- HistoricalArchive is a derived projection, not a second ledger.
  It reads event pages, builds residue/hook indexes and retrieves
  individual source events. Citizen and other domain projections
  also depend on exact historical evidence. Some consumers scan
  the entire history. Audit these before introducing a lazy store.
- history.bench.mjs already measures archive generation, encoded
  checkpoint size, world restoration and archive replay. Extend
  this baseline rather than replace it with unrelated fixtures.

## Invariants

Storage compaction is lossless for committed causal history. It is
not permission to forget prior events or rewrite their granularity,
IDs, order, participants, quantities, source evidence or subjective
perspectives. Model-level aggregation and constrained retrospective
elaboration are separate operations. An explicitly authored coarse
occurrence stays coarse; no archival mechanism invents finer facts.

Preserve exact round-trip data, provider/version bindings, scheduler
state and fork provenance. Historical reads remain non-mutating.
A missing or corrupt required segment is an explicit error, never
an empty history or a reason to fabricate state. Integrity hashes
detect corruption but are not signatures or protection against a
malicious writer who can recompute every hash. Keep native Node
storage adapters out of the host-neutral world kernel.

## Proposed staged delivery

1. Establish an opt-in segmented checkpoint storage adapter with
   explicit version, stable ranges, content digests, bounded segment
   size and a manifest. Preserve existing v1 read/write entry points.
   Reconstruct the exact existing checkpoint before passing it to
   the existing validators. Start without altering runtime event
   storage. Verify lossless codec behavior, malformed manifests,
   missing/corrupt/reordered segments and file interruption.
2. Publish durable immutable chunks and a manifest/generation pointer
   only after dependencies are durable. Specify single-writer or
   concurrency rules, crash recovery, orphan handling, filesystem
   limits, and bounded decoding. Avoid claiming power-loss durability
   beyond the underlying filesystem guarantees. Support explicit
   migration/import/export of legacy v1 files.
3. Reuse unchanged chunks for subsequent saves and common branch
   prefixes, while keeping divergent histories isolated. Verify
   parent prefix equality, identical replay and no cross-branch
   leakage. Measure written bytes and read cost independently.
4. Inventory event/change consumers, including historical ledgers,
   resource/condition/group lookups, scheduler revision cursors,
   citizen indexes and host inspection. Introduce a compatible
   page-backed event interface and incremental indexes only after
   native parity. Keep the exact change-cursor semantics until a
   separately validated compaction contract exists.
5. Add bounded archive reconstruction, explicit index rebuild and
   long-history diagnostics. Compare full and segmented restore,
   ordinary and disrupted branches, and repeated checkpoint
   continuation on existing workloads. Measure disk, peak RSS,
   restore, index catch-up and incremental save cost. Treat
   timing as measured evidence, not an arbitrary acceptance target.

The first slice is a storage-representation experiment, not a
solution to in-memory growth. Do not conflate compressed serialized
bytes, reduced disk writes, lazy historical access and reduced
working-set memory. All four need separate evidence. Production
live scheduling and adaptive work budgets remain H8.

## H7 acceptance

Native corruption/recovery tests, exact complete state and event
parity after restore/fork, legacy compatibility, stable historical
queries and bounded archive work, plus measured sustained workloads
and the existing native H6 regression. No remote CI as primary
verification. Actual browser/host tests where interfaces change.
Do not alter main or terrain branches.

## H7A — Segmented checkpoint adapter (implementation)

The opt-in Node adapter checkpoint-segments.node.mjs supports the existing
macro-world, simulation and historical-run v1 checkpoint wrappers.
Legacy checkpoint.node.mjs and the host-neutral codec are unchanged.
The manifest is a versioned SHA-256 envelope containing separate state,
event and effect-change journals. Each journal uses fixed zero-based
start/count ranges (event IDs remain one-based); full pages are stable
across append-only saves. Pages are encoded by the existing codec, then
split into byte-bounded SHA-256-addressed objects; a second page digest
covers ordered concatenation, including UTF-8 characters crossing chunk
boundaries. Oversized pages fail explicitly under configurable budgets.

Manifest paths in the same directory share the sibling
historical-checkpoint-segments-v1 object directory. All referenced files
are verified before reuse. New objects are file-synced then published by
no-clobber hard link; the manifest is file-synced and replaced by rename
only after all object publications. POSIX directories are synchronized;
Windows directory sync is not claimed. A filesystem without hard links
is unsupported. One logical writer per manifest is recommended: racing
manifest replacements have last-rename-wins semantics, not CAS.
An error after rename may mean publication occurred. Failed saves may
leave unreferenced objects; no automatic deletion or generation recovery
is implemented. A corrupted existing object is an error, never silently
repaired or overwritten. Hashes are integrity checks, not authentication.

The writer prepares encoded pages synchronously before asynchronous I/O
to pin the input value. Restore checks bounded file lengths, manifest
and chunk digests, ranges, event IDs and change count, then reconstructs
the existing checkpoint for its usual engine validators. This is still
full-memory capture and restore. Bounds limit encoded page and manifest
sizes, not the heap expansion of decoded objects; source encoding may
allocate before detecting a limit. No runtime history paging or
compaction codec is introduced. Legacy import/export are explicit.

Write metrics count newly published unique object payload bytes and
manifest bytes, not physical disk writes or filesystem allocation.
Existing object verification still incurs read I/O; all pages are
re-encoded on save. Sibling branch manifests can share identical full
pages and chunks, but no ancestry-specific garbage collection or
generation catalog exists.

Native verification: node --test historical-simulator/checkpoint-segments.node.test.mjs
covers exact codec round trips, empty/multi-chunk pages, malformed
manifests, corruption/missing data, failed publication, reuse, legacy
conversion, budget-one continuation and actual HistoricalRun fork/query
parity. Native execution of these tests is pending at this increment.
H7A acceptance and H7B crash/recovery acceptance remain open.

## H7B — Immutable generation streams and explicit recovery (initial)

A separate opt-in generation API uses a dedicated directory of numbered
immutable manifests. Generation 1 requires expectedGeneration:0; every
subsequent writer supplies the expected committed predecessor. Atomic
no-clobber hard-link publication of the next numbered manifest is the
commit point. Two competing writers cannot replace the same generation;
the loser reports conflict and may leave harmless unreferenced chunks.
There is no mutable latest pointer or process lock to recover. A stale
writer must reread and explicitly choose whether to retry. Segment
objects are synchronized before publication and sibling generation
streams share the object directory in their parent.

Normal load scans a bounded catalog, rejects gaps and validates the
selected generation (latest by default). It never silently falls back.
Explicit recoverCheckpointGeneration searches newest to oldest within
a configured attempt budget and returns the selected generation,
failed candidate IDs/reasons, missing ranges and ignored staging-file
count. A missing terminal generation cannot be inferred from the
remaining directory alone. Staging names are ignored, not automatically
removed; other unexpected catalog entries fail explicitly. Generation
records are independently restorable, not a hash chain or a complete
audit of earlier generations. No deletion, pruning or repair API exists.
An error after linking but before directory sync is publication-ambiguous.
POSIX sync and same-filesystem hard-link support are required for the
stated publication protocol; Windows directory durability is not claimed.

Native isolated H7A storage checks (five test bodies) passed on Linux
Node v22.16.0 against adapter, codec and legacy adapter files whose
Git blob hashes matched 0651ede5f06161c3862623368bab2309c354140f.
The local harness stubbed unused engine imports and did not run the
two simulation integration bodies. New generation tests and native
Windows/complete repository verification remain pending.

## H7B/C — Publication-boundary tests and reference workload diagnostics

The generation reader accepts optional expectedLatestGeneration to
detect loss of a known terminal manifest. Explicit recovery reports
a missing terminal range when that expected value is provided. Without
an external known generation, deletion of the last numbered file is
not distinguishable from a stream that never committed it.

The native suite now includes independent process contention and
abrupt child exit immediately before/after the actual generation
hard link, with no production fault-injection hooks. This tests
process exit and publication visibility, not filesystem power loss.
Ten isolated storage test bodies passed on Linux Node v22.16.0 at
b393f60dafda03e4183cbcc435fee5956c134ae9, including the first five
H7A tests, legacy conversion, reader limits, generation publication,
concurrency and explicit corrupt/missing recovery. New process tests
and full-engine continuation/fork tests await execution.

history.bench.mjs --segmented adds three retained generations to
the existing archive fixture: the settled pre-mutation checkpoint,
the post-mutation checkpoint, and an identical re-save. It measures
capture, publication, restoration, archive replay, logical encoded
bytes, newly published and reused unique object bytes, retained
object and manifest file sizes, and RSS snapshots. It verifies
legacy-codec equality and historical discovery/availability parity.
This is opt-in and does not change the ordinary benchmark workload.
The reported stored bytes are file lengths, not allocated filesystem
blocks; reported writes exclude metadata, temporary file churn and
filesystem write amplification. Existing-object verification still
reads those bytes and the writer still encodes every page. Peak RSS
includes the entire benchmark, including both legacy and segmented
restoration, not an isolated storage-mode comparison. Native reference
benchmark measurements are still pending.

### Native isolated storage verification at 80953e7

The exact committed adapter and test file (Git blobs
7c0b6288092f7dae9e6542784b7967e0f7dad70e and
937269c6931e9d2be898059ad5a8053f0c6eba8c), plus unchanged
codec and legacy adapter, ran in an isolated native Linux Node
v22.16.0 harness. All 13 selected storage test bodies passed,
including legacy conversion, malformed/missing/corrupt objects,
immutable generation conflicts, terminal-loss detection, abrupt
child exit before/after the actual link, and independent process
contention. Engine-only imports were stubbed and the two real
simulation integration bodies were deliberately not selected.
This is not the full repository regression or Windows verification.

A separate isolated adapter smoke measurement used 16,384 synthetic
event/change pairs, appended 256 pairs, then saved the same state.
Default page/chunk sizes; no compression algorithm. File lengths
and logical publication bytes (not physical device writes):

| Save | Events | New objects | Reused objects | Published bytes | Retained bytes |
|---|---:|---:|---:|---:|---:|
| Initial | 16,384 | 66 | 0 | 3,395,105 | 3,395,105 |
| Append | 16,640 | 2 | 65 | 85,129 | 3,480,234 |
| Identical | 16,640 | 0 | 67 | 31,615 | 3,511,849 |

Save times were 251, 155 and 106 ms; full latest restore 171 ms,
with exact codec equality. These are one isolated synthetic
storage observation, not a reference engine workload, throughput
guarantee, or proof of reduced working-set memory. Repeated change
pages happened to deduplicate strongly in this fixture. Reference
history.bench --segmented output remains required.

The current recovery API reads an older valid generation without
rewriting the corrupt one. Continuing from recovery should use a
new stream unless the original is explicitly repaired by an
operator; automatic repair/pruning is not implemented.

Next gate: run the complete native segmented test file, the
reference history benchmark with and without --segmented, then
periodic full regression. Only after the real checkpoint/fork
parity gate should H7D change authoritative in-memory history access.
The first runtime abstraction must retain dense event IDs and
independent effect-revision cursor semantics, preserve synchronous
world API behavior, and distinguish a nonresident page from missing
or corrupt authoritative data. Do not add Node I/O to MacroWorld.

## H7A-C native reference evidence (Windows Node v26.4.0)

User-supplied native run after the 0cadb9e3 handoff passed all 15
segmented tests (1954 ms), including engine continuation and
fork/query parity. Both default history benchmarks passed:
139,516,000 represented, 216 initial and 257 final events, 412
residue records, 899 final hook candidates. The output does not
itself pin HEAD or tracked cleanliness. Legacy size 1,270,619 bytes;
legacy peak RSS 157,740 KiB; combined segmented run 167,384 KiB.

| Generation | New objects | Reused objects | Published bytes | Retained bytes | Save ms |
|---|---:|---:|---:|---:|---:|
| Initial | 3 | 0 | 1,246,101 | 1,246,101 | 30.22 |
| Mutation | 5 | 0 | 1,272,481 | 2,518,582 | 22.51 |
| Unchanged | 0 | 5 | 1,576 | 2,520,158 | 13.83 |

Latest read 11.91 ms, world restore 12.17 ms, archive replay
10.40 ms. No incremental reuse on mutation: the initial event
history is shorter than the default 256-row page, and snapshot
state changed. Benchmark now accepts --archive-page-rows=32 to
exercise completed prefixes without altering defaults.

## H7D — Host-neutral append-only paged journals (initial)

MacroWorld owns separate HistoryJournal instances, preserving
one-based public event IDs and independent effect-revision cursors.
Checkpoint shape and codec version are unchanged; codec extracted
unchanged to checkpoint-codec.mjs to avoid an import cycle.
Restoration still validates the full plain checkpoint first.

Append never encodes or writes host storage. Explicit compactHistory
({budget}) seals at most that many full pages, alternating journals
and verifying exact live-value round trips before replacement.
Encoded pages are authoritative in-memory strings; bounded decoded
LRU defaults to two pages per journal, zero permitted. Partial
tails remain expanded. Missing/invalid pages throw. No disk paging,
automatic compaction or memory-reduction claim yet. Runtime page
settings are not checkpoint data. Restored worlds start expanded.
Budget counts pages rather than bytes, time or instructions; a
large page can still be expensive. Negative zero (normalized by
the existing codec) is rejected rather than changed in live history.

Private consumers audited: append, causal IDs, checkpoint validators,
scheduler changesSince, residue lookup, resource/condition histories,
group reverse replay, entity and mechanism scans, public event paging.
Resource and condition indexes retain scalar projections; group
indexes retain event IDs instead of full event objects. Entity
scans stream rows and copy only matches. HistoricalArchive, citizen
indexes and host interfaces continue to use public world APIs.
Derived index growth and full checkpoint materialization remain.
Native regression and runtime memory measurements pending.

### H7D focused validation and bounded index catch-up

Seven native test bodies cover page/cache bounds, rejection of a
non-roundtrippable value, budget-one scheduler continuation with
stock/condition/causal/entity/change cursor parity, group replay,
public copy isolation, fork and incremental archive catch-up.
HistoricalArchive.syncPage({budget}) is opt-in and reports exact
processed occurrence count, cursor, current target and completeness.
Existing sync() and queries retain their unlimited compatibility
behavior. An incomplete world event page is now an explicit error.
Budget counts events, not hooks; one occurrence can be expensive.

history.bench.mjs --compact measures explicit full-page sealing after
each settled stage and after residue mutation, clears decoded caches,
and reports compaction time, sealed pages and cache statistics.
Compare otherwise identical invocations in separate processes.
This still retains encoded history in memory, and checkpoint/replay
materializes the full history. No host-backed page eviction or
byte-bounded reconstruction yet. Native results pending.

### H7D source-level verification

Five of seven new test bodies executed successfully against actual
source fetched at 1cce2ebf22f36d3777c46241bfa24d5712b92248 in
an adapted V8 harness (14 source files): journal sealing and LRU,
non-roundtrippable value rejection, group reverse replay, copy
isolation/restoration and bounded archive catch-up. Node test/assert
were adapted; network/scenario imports were unused stubs for these
five selected tests. No native Node result is implied. An attempt
to load the complete integration dependency graph exceeded the
connector's per-script tool call limit. The remaining two test
bodies require native execution, including the strengthened
actual live compacted-parent fork test in this increment.

Run the focused native test pair, reference page-size diagnostic
and compact/noncompact benchmarks documented in README. Because
MacroWorld internals and codec imports changed, run a complete
native regression before accepting H7D or introducing a host-backed
runtime page store. H7E remains open: full checkpoint capture and
validation still materialize all history; existing query calls can
perform unlimited catch-up; no external page eviction or proof
of sustained bounded memory.

## H7D native verification and reference diagnostics (2026-12-10)

User supplied fast-forward to 32053ab and 22/22 focused native tests
(1857 ms); full regression separately reported passed without counts
or pinned driver header. Windows x64 Node v26.4.0 reference workloads
passed. 32-row segmented save reused 13 objects / 272,037 bytes on
mutation, published 1,004,717 bytes vs 1,250,067 initial; identical
save reused all 19 objects and published only 4,855 manifest bytes.
State snapshot still dominates the write.

Both 120-tick runtime modes: 5,071 events, 5,096 changes, 9,814
residue, 15,891 final hook candidates, identical 8,307,627-byte
legacy checkpoint and successful replay. Expanded vs compacted:
post-mutation heap 23,249,696 vs 21,470,464 bytes, peak RSS 238,372
vs 257,744 KiB, query 174.23 vs 272.71 ms, capture 78.31 vs
117.66 ms, advance 552.39 vs 536.65 ms. 38 sealed pages (19 each),
99.57 ms maintenance. Single-run timing not a threshold. In-memory
encoding reduces expanded objects, not necessarily RSS. Native
reference parity and periodic regression clear the previous H7D gate.

## H7D — Host-backed authoritative page eviction

HistoryJournal.archiveOne(store) externalizes the earliest full
resident page, expanded or encoded. MacroWorld.archiveHistory
({store,budget}) alternates journals and limits the number of
pages per call. The trusted synchronous host store publishes
immutable encoded bytes and returns a reference; a verified
read-back precedes replacement. On failure the current page stays
resident. Earlier successful pages are retained. A decoded LRU is
bounded as before. No asynchronous I/O or Node imports in the
kernel. Reads of external pages are synchronous to preserve current
query/scheduler interfaces; cache misses may block. H8 must address
prefetch/admission/budget policy; do not advertise frame-safe I/O.

NodeHistoryPageStore uses the same SHA-256-addressed byte chunks
and default boundaries as the existing checkpoint generation store,
in the same sibling object directory. Runtime page descriptors are
immutable references, not an independent ledger. No-clobber link
publication, file sync, POSIX directory sync, verified reuse and
strict size/digest checks. Windows directory durability not claimed.
Store lifetime is caller-owned; no deletion, pruning or automatic
GC. Lost/corrupt external data fails on uncached read; a cached
decoded page does not continuously re-audit disk. A save still
captures a complete checkpoint and independently publishes its
generation. Runtime references themselves are not restart manifests.

The --external benchmark uses the same reference workload and
reports publication/read counts and retained object lengths.
Full checkpoint/restore remains materialized, and both historical
derived indexes and page metadata grow with history. Native host
store tests and measurements pending.

## H7E — Pinned-prefix streamed capture and bounded page reads (initial)

MacroWorld.checkpointParts pins a copied mutable-state skeleton and
immutable event/change prefix counts at capture time. readJournal
returns copied rows within those captured bounds. Subsequent
simulation appends and page maintenance do not change the captured
prefix; the live world/store must remain available until publication.
captureCheckpointParts and HistoricalRun.checkpointParts preserve
scheduler state, provider bindings, branch metadata and wrapper
ordering without materializing journals. The ordinary checkpoint()
API still returns the existing complete plain checkpoint.

writeCheckpointGenerationFromParts encodes state synchronously,
then consumes one bounded journal page at a time, publishes its
chunks, and discards page buffers. The manifest format, generation
commit point and deduplication metrics are unchanged. Identical
capture and page/chunk settings produce identical generation
digests. State, page descriptors and unique chunk IDs remain
resident; bounds are not strict heap limits, and all old pages
are still read and encoded. Failed source reads never publish the
generation; orphan chunks may remain. Source providers are trusted
to return the pinned immutable prefix, not arbitrary mutable rows.
No second authoritative ledger or checkpoint version.

openCheckpointGeneration pins a validated manifest and exposes
independent verified state and single-page reads, with exact
range/count/identity checks. A valid manifest does not imply every
object has been verified. An unread corrupt page is reported when
accessed. This is a bounded historical access primitive, not full
world restoration: MacroWorld.fromCheckpoint still requires
complete arrays for its cross-history validation. That work and
direct reuse of existing page descriptors without re-encoding
remain open. No host I/O introduced into the codec or kernel.

Five new native tests cover immutable capture across append and
eviction, scheduler mutation during publication, HistoricalRun
fork continuation, pinned selective reads and failed publication.
--streamed selects the bounded journal writer in history.bench;
--external can be combined with --streamed (same object directory).
Full reference measurements and native verification pending.

### H7D/E source-level verification and native gate

At 1a672d959e75cb0da8b7c07d21f499afc5c82d27, five existing
journal test bodies plus two new source-level assertions passed
in an adapted V8 harness using 14 actual repository source files.
The new assertions verified a pinned world prefix across later
appends, compaction and externalization to an in-memory test
store, exact restored state, and retention of a resident page
when host publication/read-back fails. This is not native Node
filesystem verification or the two scheduler integration bodies.
Native tests now also explicitly exercise a missing external
authoritative chunk after cache eviction, verifying that the
world still reports the correct event count but refuses queries
or checkpoint capture until the required content is restored.

The focused native suite now contains 32 test bodies (15 existing
segmented, seven runtime journal, five host page store, five
streamed capture). Full native regression must be rerun after
these kernel/checkpoint changes. Run external and external+streamed
reference diagnostics. Existing full-history replay in the
benchmark intentionally remains a correctness oracle; its peak
RSS does not isolate streamed writer memory. Before H7 acceptance,
replace full-array restoration with a validated bounded reader
path, measure sustained longer histories and ensure derived
indexes do not defeat the intended working-set bounds. Direct
reuse of aligned archived page descriptors without re-encoding
is a subsequent optimization, not part of the current result.

## H7D/E native reference results

User supplied 32/32 focused native tests, 2185 ms, Windows Node
v26.4.0. No independent HEAD/cleanliness header or new full
regression yet. Both 120-tick external modes reproduced 5,071
events, 5,096 changes, 9,814 residue, identical 8,307,627-byte
legacy checkpoint and query parity. External-only live heap
14,628,376 bytes vs previous expanded 23,249,696 (-37.1%).
Peak RSS 237,752 KiB vs 238,372 KiB expanded; query 333.94 ms
vs 174.23 ms expanded. 38 external pages / 7,129,528 bytes,
zero resident encoded pages, one expanded tail per journal.
Maintenance 211.06 ms. External+streamed initial save reused
38 chunks; initial/incremental/unchanged published 1,127,882 /
1,191,130 / 10,189 bytes, save 165.50 / 150.33 / 145.94 ms.
The combined workload includes full legacy and full segmented
restores; peak RSS cannot isolate streaming benefits. The old
streamed writer re-read and re-encoded complete archived pages.

## H7E — Validated paged world restoration and direct descriptor reuse

MacroWorld.fromCheckpointParts uses the same private validator
as legacy fromCheckpoint. Journal inputs are read through
HistoryJournal instead of flat arrays. Full external references
form an immutable prefix; partial tails are decoded into owned
rows. The validator still scans all events and changes, replays
residue and groups, and checks direct detail references. Multiple
passes intentionally preserve existing validation semantics; they
can cause repeated reads. No full historical array is constructed
by the new host adapter. Mutable state and derived validation
indexes remain proportional to their own data. Generic unbacked
parts sources may still retain expanded pages; the bounded path
is specifically the verified Node generation adapter.

restoreCheckpointGenerationPaged selects and validates a committed
manifest, verifies the state, creates immutable page references
in the same object namespace and runs shared world validation
before return. For macro-world and simulation it returns the world
(the simulation scheduler snapshot is in state for provider
binding); historical-run requires registry and restores the whole
run with provider and activation checks. The decoded cache is
cleared before return. No lazy acceptance of corrupt historical
pages, no new format, no automatic GC. Host reads and validator
are still synchronous once the manifest/state are obtained; this
is bounded journal payload residency, not frame-safe scheduling.

Captured parts can now expose an aligned external page reference.
The streamed writer recognizes only the Node store's previously
verified immutable descriptors in the same object directory and
matching chunk layout. It re-verifies every referenced chunk and
aggregate digest before publication without decoding/re-encoding.
Incompatible layout/store falls back to row capture. The parts
provider remains a trusted immutable snapshot contract; this is
not an arbitrary untrusted callback API. New metrics:
referencedPages and encodedJournalPages. Existing digest, unique
chunk accounting and manifest format are preserved.

Five focused tests cover aligned direct reuse/fallback, missing
referenced content despite a cached row, paged restore/append/save,
semantic corruption rejection, and simulation/historical-run
continuation. --paged-restore selects validated paged reconstruction.
--persistence-only disables full legacy materialization and uses
bounded exact state/row comparisons as the correctness oracle.
The benchmark still retains the source and restored worlds and
their archive indexes, so peak RSS is not isolated per-world memory.
Native validation and long-history measurements pending.

### H7E — Paged fork and zero-cache sequential traversal

An opt-in HistoricalRun.fork({...,paged:true}) preserves the
parent's runtime page/cache layout, uses the same parts validator,
shares immutable external references and copies mutable state and
resident rows. Legacy fork remains the default (including its
codec-normalization behavior). No full historical array is needed
for an externally backed parent. Children have independent
journal descriptors/caches, scheduler state and mutable tails.
Store objects remain caller-owned and cannot be pruned while
any parent or child refers to them. The first validator ledger
scan now iterates pages instead of decoding per row when cache
size is zero; the two replay scans already iterate.

Eight source-level checks passed against 14 actual source files
at efbe744f2e8266fe361e6dd526cb8d3e30bc67c5 in adapted V8:
five selected existing journal tests plus external-reference
restore and append parity, legacy/parts invalid causal parity,
and missing external page rejection during restore. External
store in this harness was an in-memory test implementation, not
the native filesystem adapter. The new paged fork and zero-cache
native tests are not yet executed here.

The focused suite now has 39 bodies. Persistence-only benchmark
reports periodic retained-heap samples alongside event/residue
counts and external page residency to expose derived-index growth.
Native full regression and sustained measurement remain required
for H7 acceptance. Bounded journal payload residency is not
constant total memory: history descriptors, mutable world state,
archive indexes and current validation/replay structures grow.

### H7E native test expectation correction

User reported the original pinned-prefix test failed at its historical
assertion that readJournal must be invoked more than twice. Prior digest
and zero-new-segment assertions passed. Direct aligned reference reuse
now intentionally skips complete pages. Corrected the test to assert
exact captured tail ranges, full reference counts, and matching digest;
also explicitly disables reference reuse for a second generation stream
to verify every original bounded row range and matching checkpoint.
No production code or acceptance scope changed. Native rerun pending.

### H7E native regression and sustained workload gate

User supplied 796/796 native regression tests passed, zero failures,
122811 ms test duration, 123223 ms driver elapsed, after the pinned
prefix assertion correction. Branch observed at fa04de5b4576d1e7426ef7ade40234bc30dbfaa3.
The native driver's start header was not supplied: local HEAD and
tracked cleanliness are not independently established. Browser and
five scale gates explicitly not run; H6 accepted baseline is separate.

New local run-h7-acceptance.mjs reports Git HEAD/cleanliness and runs
120- and 480-tick external/streamed/paged/persistence-only workloads
in separate processes. Requires bounded resident journal payloads,
direct aligned references, manifest-only unchanged saves, growing
history and prior reference counts. Each benchmark independently
checks exact state/rows and archive replay. Reports heap, disk,
query, maintenance, publication, restoration, replay and stage samples.
Optional --expanded-control adds an independent 480-tick legacy
expanded comparison; this can require more memory. No arbitrary
performance thresholds or automatic H7 acceptance. Native driver
execution pending. No engine behavior changed; no repeat of the
796-test regression is requested for this diagnostic-only increment.

## H7 reference acceptance — 2026-12-10

Accepted within the documented reference scope. Native regression
reported 796/796 passed after fa04de5b4576d1e7426ef7ade40234bc30dbfaa3
(local start header not supplied); no engine changes between that
revision and the diagnostic driver. Sustained acceptance ran on
clean tracked HEAD 587e8d88e814b885bbdd53f3c5c66738dab177ba,
Windows x64 Node v26.4.0, with --expanded-control. All three
workloads passed. Browser and geographic scale gates were not
rerun; prior H6 reference acceptance remains separate.

Both paged workloads used 1,000 regions, four pairs, scale 1,000,
seed 42, budget 32, represented population 139,516,000. These
are compressed reference populations, not a calibrated society.

| Metric | 120 paged | 480 paged | 480 expanded |
| --- | ---: | ---: | ---: |
| Events | 5,071 | 48,573 | 48,573 |
| Changes | 5,096 | 48,598 | 48,598 |
| Residue | 9,814 | 96,458 | 96,458 |
| Live heap bytes after mutation | 14,539,528 | 40,231,672 | 130,361,080 |
| Peak RSS KiB | 253,212 | 403,920 | 1,202,428 |
| Query ms | 332.68 | 2,658.07 | 1,348.19 |
| Restore ms | 201.43 | 1,729.02 | 1,173.44 |
| Entire process ms | 2,051 | 16,691 | 10,481 |

At 480 ticks, 69.14% less retained heap and 66.41% less peak RSS
versus expanded control; query cost 1.97x and restoration 1.47x.
Process modes perform different persistence/verification work;
single-run timings are diagnostic rather than statistical or
isolated per-operation comparisons. Between 120 and 480 ticks,
event count grew 9.58x, external pages 9.95x, retained heap 2.77x.
Periodic pre-mutation retained heaps (tick: bytes):
12: 10,714,000; 120: 14,504,448; 240: 20,865,552;
360: 29,148,696; 480: 41,214,616. Index/residue growth remains
real; journal residency is bounded, not total engine memory.

All full pages externalized: 38 / 378 pages across both journals;
zero resident encoded code units, one partial tail per journal,
zero decoded cached pages immediately after restore. Every
aligned full page directly reused on publication, with full
chunk and aggregate digest verification. Only two partial
journal pages encoded in each save. At 480 ticks incremental
logical size 72,491,394 bytes, published 1,223,707 bytes
including manifest; unchanged published only 91,751 manifest
bytes (99.873% less than logical size). Capture 2.42 / 2.75 ms,
incremental / unchanged publication 158.76 / 149.82 ms.
Retained three-generation storage 73,835,154 bytes.
At 120 ticks unchanged publication 25.35 ms vs earlier
145.94 ms with full journal re-encoding (5.76x single-run
improvement). The state snapshot and manifests remain resident
and fully serialized; immutable object verification is still I/O
proportional to referenced content. No pruning or GC introduced.

Exact state and every journal row compared in bounded ranges,
archive replay and query parity checked, branch and continuation
semantics covered by native tests. H7 reference acceptance does
not certify production real-time deadlines, unrestricted scale,
arbitrary-size page decoding, empirical history, or universal
power-loss durability. Existing legacy APIs and formats remain.
H8 owns cooperative execution, mandatory deadline phases,
optional work prioritization, external I/O admission and host
resource policy. See h8-live-scheduling-design.md for handoff.
