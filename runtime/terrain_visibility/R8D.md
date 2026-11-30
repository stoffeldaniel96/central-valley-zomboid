# M2 R8D — integrated terrain staging (not a gameplay release)

Parent: R8B 35625f405b24a32b0c5dfd738f1bfebdfa95dce5. R7C observer/cache code untouched.

Apply all three gzip patches to the R8B development root (source, tests, build_test.py). Decompress with gzip -dc and apply with git apply. Runtime includes R8C final support and R8D walking-only step negotiation. At checkHitWall exit capture source; at doStairs entry validate traversed edges and support before slope sampling. Step intent captured from native PolygonalMap2 resolution. 0.12 storey step threshold, 0.32 tile footprint. Fail closed for unverified structure, native obstacles, other actors, vehicles, sprinting and missing support. Exact B42.22.2 class guards. Native collision remains primary.

Offline synthetic fixtures using actual ZombieBuddy transformations: final support 30394, step 6217, engine refusal 1; R8B ownership/removal 2329 accept/1849 refuse, raised columns 9, R7C seam 21 each center/north/south, R1 56, R7B 28, LOS parity 50000, Lua 967. Run python build_test.py <ZB jar> <R8B lotpack> and python run_lua_test.py. No live gameplay validation.

Authoring: python authoring/compile_surfaces.py <M2 report> <R8A placement report> <R8B common/media> <output>. Fixed map-space paving, 43 sprites, 176384 opaque pixels, exact original alpha and depth. Pack SHA256 85ea9a6e40031270547c82f131cddb08bd597bf458173a6eb7a8162a23aeb39f. Physics source: 448 tops, 96 wall placements, 500 hosts, 1080 triangles, 605 welded vertices, 104 unique combined shapes, 14544 geometry checks. OBJ uses tile XY and signed storey Z, not native Bullet coordinates.

Native physics remains blocked: IsoChunk.calcPhysics dispatches PhysicsMesh by name to Bullet, has four shape slots per square, byte index+1, FIRST_MESH ordinal 10. Need exact native shape registration, axes/scale, stock floor/wall suppression and lifecycle; inspect thrown object path separately. Do not deploy staged files as a combined test yet. Run read-only authoring/collect_r8_physics.py GAME_ROOT OUTPUT.zip outside install. Keep private engine archive out of repository.

R8B live: corner support discrepancy f2582 actual -0.1989258 vs expected -0.098925784, f2600 registry refusal after anchor restore near x13148 y10919.955. LOS staircase styling and fog deferred. Max frame interval 110.787ms vs R7C 60.7389ms, 12 vs 3 >50ms, unequal routes; no broad cache changes, compare equivalent routes in combined test.

Patch SHA256:
runtime a16c1c40b1864e06a282650fa09cf2c50897505e8e7c8fac4a528c29c242484b
tests 26dc89c29fa511a9746caa476399895d95ca551c522efff021da01f6b31c0211
authoring 8ef4760144033003c6149e89493a7f80c7b3631b619453f637500b132047c1f8
