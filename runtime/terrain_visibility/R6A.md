# M2-R6A — observer-independent terrain primitives

Resume M2 after C3H checkpoint b8c2173b50f008d912633efa902838bcbd3a86f5. Original accepted M2/R3/R5B private fixture source and JARs verified against existing handoff; no modification to them. Runtime cache retention remains a separate experimental enhancement. No controlled native FPS/frame-pacing gain attributable to the cache interlude; no active clean promotion in C3G/H. GPU timing and producer comparison are diagnostic reference only.

## Source and reproduction
Apply the verified source addition from repository root:
```sh
gzip -dc runtime/terrain_visibility/r6a.patch.gz | git apply --check
gzip -dc runtime/terrain_visibility/r6a.patch.gz | git apply
python runtime/terrain_visibility/run_tests.py
```
Optional arguments to test runner: original R3 geometry JAR followed by R5B view JAR (hash-verified). JDK17+, no external dependencies. Compressed patch blob 9cb413fa353eebe55695feaa829e06cba2b425e5, SHA256 de2f319e0f5cf8840da1846e45531b3a2a4509975bf077179b23e52080b012d7; plain SHA256 c7c7db965860433f29943d70baa21df9259fd2696d1a42a7ee1e04d760278448. Applied into empty staging checkout, reconstructed files byte-identical. Source ZIP SHA256 35fc0533da672aee988f7a80aa4a847582e08d207d0a12ccbec63abff0ab8a98, CRC verified. No game/loader resources distributed. Source-only milestone, not an installable mod.

## Implementation
Heightfield: immutable bounded 8x8 chunk-aligned local window, up to 128x128 chunks, signed percent-storey NW-SE split, unknown explicitly distinct from zero. Exact piecewise-linear ray tests at grid and triangle boundaries; chunk min/max broad phase only when all tiles known; known blockers win over unknown. Exact axis-aligned grid-edge rays check both incident sides, zero-length corner-only contact ignored. Limit 128 per axis; EPS 1e-5 storey. Five-point eligibility is not per-pixel LOS. Visible/hidden/unknown masks disjoint and complete, delta as data only. Must associate with world revision, observer and chunk identity before native integration. Terrain is solid below its top; independent structure and cavity model needed.
BoundaryFaces: stable world-space edge vertices and outward normal toward lower tile. Split at crossover of linearly interpolated neighbouring edges, preserve higher owner. Unknown neighbour unresolved, continuous edge empty. No native texture encoding, draw order or material assignment yet.

## Validation
Final scripted run JDK21 Linux: 40,025 independent oracle checks PASS, 159,166 boundary face checks (40,000 randomized edges) PASS, 50,000 smooth 2D rays broadphase parity PASS (37,597 clear, 12,403 blocked). Actual M2 JAR fixture 50,000/50,000 five-sample parity (37,241 clear, 12,759 blocked); 96 faces, 137.200m2, original debug geometry count/area. Best warmed same-workload 2D bounds 18.058ms vs 102.078ms unaccelerated tile traversal (5.65x), previous run 17.610 vs100.722ms (5.72x). Original X-only M2 3.455ms vs generalized12.313ms (3.56x slower), previous run3.53x. Keep original fast path for this fixture. No game runtime performance measured; these are host synthetic microbenchmarks. No native terrain renderer modifications or Viewpoint validation.

## Next gate
Use stable exposed faces as actual native depth-tested world render inputs, not UI overlays. Inspect native depth encoding, sprite anchor, range/precision and ordering against accepted M2/F3 floor geometry. Test opaque rear/foreground faces with actor rendering before broad terrain expansion. Separate geometry revision from observer visibility. Need safe composition representation for overlapping geometry; flattened color/depth cannot recover already-overwritten contributions. No blanket dirty suppression, no stale visible redraw policy. Do not alter physical Z, collision, structural LOS, or cache reuse admission. No gameplay test required for this source-only step.
