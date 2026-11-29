# M2 handoff artifact provenance

Exact package SHA256 (verified against the delivered archives):
 
| Archive | SHA256 |
|---|---|
| B01_M2_cross_level_strip.zip | d580333f39b3d948b8dadb745e28e7dc175577b54bd3032b148c07433cbc4907 |
| B01_M2_R2_discontinuity_debug.zip | 24bdecea6d67b569654ecfdf972939f7641361803ef4ca7bb653f0b4f2976b08 |
| B01_M2_R3_boundary_collision.zip | 5ebb7e10c2edcc0141ff9320388f356b366c6ca6bfc48d149c874f8b9b6442a7 |
| B01_M2_R5B_visibility_delta.zip | 16dcea916ec119d9389439bbbf8ff4764c68ac9cacefaa815895ff77c85f7eae |
| B01_geometry_stage_F_continuous.zip | c33c502ad4fb038f155739159d133431f497dedf33ce948611209900b3eba361 |
| B01_stage_F2_signed_visual.zip | f7de8af257de612c2213dbfad298051c64fe351d7e6a2889b7bb1bcd21852191 |
| B01_stage_F3_lighting.zip | 9639c79968a968d6dab757af9fe474f933dd4069625ae0663f4491fb2c11056e |
| B01_M1C_authored_placement.zip | 3768bd1bc923ae13042a87ebfd03eb61df625b64a5ed1f4c3af9d54c77e5ca71 |
| B01_M_multilevel_fixture.zip | 7181116084b3970147124bea8a57d8c22ccd06305b114691b34cc133d6724183 |

Current M2 lotpack 4edbff7212a9bd2ad35c31f6acc0121825c70a564adbd78f796f354d24c71903; R3 geometry JAR 92dad43ebc446ffe726b919a3372fe24f796cede761f30b66c1feaf95e421df7; original occupancy JAR 230729d74ba2b6687fd4dac1a55c6b00a0332efa6685640b9b62b54787d9ae9b; original placement JAR c2472614478b1d52bd659a4a142eafae8db16cb9eeb0610886b74ff8cb0ad166; R5B View JAR 8cd6ec9544db9ab80b45d59dccddaf6eee645e839974bb65529ab0e4c3d45bae; R5B FaceDebug Lua 492208fa009b8aa0b2ad28691dab86529c0805f58c63ca74aafcbd4f9daa089f.

Source layout inside archives: original M2 M2_development/source + build_m2.py + build_b01_asset_mod.py; R3 development/source + tests + build_and_test.py (updated full geometry/occupancy/placement snapshot); R5B M2_R5B_development/source/cvterrain/m2view + tests + build_and_test.py, including TerrainSightRef and BenchSight; R2 M2_R2_development/build_faces.py, face_runtime.lua, mock.lua, m2_report.json, faces.json at archive root; R5B final Lua in installed mod path, face/mock.lua test. Preserve these original snapshots. R5B build expects M2 root containing delivery/CV_B01_M2_Strip, delivery/CV_B01_M2_Geometry and source/cvterrain/m2geometry, plus ZombieBuddy JAR; use original M2 delivery map and R3 geometry sources/jar, not historical geometry. Source fixture hashes substituted for synthetic tests only. Local JDK21 --release17; actual game JDK25. No new compile claimed at handoff.

Private inputs in handoff (not committed): exact engine archives, original handoff with compiler data, ZombieBuddy 2.3.4 original JAR, raw console logs, collectors. Latest runtime evidence console(20261129-115709).txt SHA256 5020a8471e12bef239a5374a80eeee0bbc807a894a7350778580c20a8f14f60c; visibility pipeline inspection archive SHA256 2c198f4aad968e424dc1aa5a895079166bdfd406266018a135f3b3b434e3fb91; terrain rendering archive SHA256 51cd6bfa47a5719736d02ab2c57e778337ea68c9e7beea6964e53511c5c0a56a. Full manifest accompanies local handoff bundle. Source-bearing ZIPs remain authoritative for untracked M2 code; repo does not yet contain complete source tree. No change to shipped runtime.
