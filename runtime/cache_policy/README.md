# C1A demand-cache reference policy (offline)

Compile using JDK 21 with --release 17 (no external dependencies):
```
javac --release 17 -d classes src/cvterrain/cache/DemandCache.java tests/cvterrain/cache/TestDemandCache.java
java -cp classes cvterrain.cache.TestDemandCache
```
Result locally: C1 policy PASS checks=3056.
Source SHA256 b762c255c765e66c24ef7f55126c68fc769c438aafee51571a851acb8e7a8a4f; tests SHA256 0c40fac6ae443f48eac49a640e720e13614759b8530c87f285635f1bc9a93fac.

Engine-independent, single-owner-thread, one scheduler per player/view. Not a ZombieBuddy mod. Keys are native player/chunk/group/scale identifiers; owner generation must change on native detach/recycle. Revisions conservatively aggregate changes, not yet a full native per-domain generation detector. The adapter must affirmatively prove EQUIVALENT for all relevant content dependencies; test fixtures deliberately supply this result, not evidence of native equality. canPresent means cache content usable, not permission to reveal it. HIDDEN/PREDICTED/REQUIRED must be supplied by adapter; no LOS or prediction implementation yet. Optional budget schedules predicted work; mandatory correctness/force bypass it. Resident byte and entry ceilings are soft, only evict hidden eligible records, report remaining pressure; no actual GPU allocation/reservation/fence management. No claim of measured policy throughput, VRAM or game improvement. Plan scans/sorts entries; optimize candidate queue if measured overhead warrants. Release records carry owner tokens; adapter must verify ownership and native fences and release real resources. Stale/canceled tickets must not publish. Native current presentation/cutaway/actor sight remains authoritative.

Tests: 1000 reversible crossings with both valid warmed groups and fixture-proven equivalence; 1000 hidden requests coalesced into one scheduled rebuild on reveal (further simulated in-flight lighting change rejects stale result, then retries); lighting unchanged/changed; unknown reason; forced rebuild even hidden; configuration; unload/recycle and cancellation; predicted work budget; current peripheral demand; deadline ordering; anchor hysteresis; soft eviction limits and ownership. No game execution or mod package. See docs/c1-native-integration-gates.md.
