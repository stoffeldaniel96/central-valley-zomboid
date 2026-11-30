# R8A: offline native terrain wall authoring

Parent a3e152c8abd35bce6004218127769374f5ea4223. R7C remains untouched. No installable runtime change or live acceptance. Reconstruct R6A first per R6A.md. From repo root:

```sh
gzip -dc runtime/terrain_visibility/r8a-core.patch.gz | git apply --check
gzip -dc runtime/terrain_visibility/r8a-core.patch.gz | git apply
gzip -dc runtime/terrain_visibility/r8a-compiler.patch.gz | git apply --check
gzip -dc runtime/terrain_visibility/r8a-compiler.patch.gz | git apply
```

Core gzip SHA256 b27f4be21bd1c4bb12208b25983522cbb2e0b208ab87bdde5db8721a2800b737; compiler gzip SHA256 66647546d971716eaa4aec9432246f70aa3783cf3fc9b77d89a54fbc7ab35eb4. See reconstructed r8a/README.md for exact reproduction, results, limitations and runtime integration gates. 539909 geometry checks; actual M2 map 96 native N-edge placements, no continuous seam walls, 65536 unchanged floors, 41 unique wall sprites, 28 wall-only hosts, 688384 depth pixel checks; deterministic output. All source only; no proprietary native assets. Native collision/pathfinding, actor depth, protection and exposure remain unverified. Existing floor-only guards reject walls; do not deploy candidate assets alone. R6C remains shelved; fog below Z0 deferred until native wall integration. Targeted private collector included, synthetic extraction test passed.
