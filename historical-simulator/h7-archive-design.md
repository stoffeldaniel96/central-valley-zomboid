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
