# Stage F source snapshot

This directory records changed runtime sources relative to the E2/D/C1 baseline and the continuous map compiler. It is not a standalone build checkout. The Stage F distribution contains the complete split-module source tree, generated RegistryData, exact pinned asset helper and study, build scripts, and full mock integration tests. The compiler expects the original B01_engine_control.zip from the handoff. Use the distribution's STAGE_F_README.txt to reproduce and test the bundle. Do not mix the generated continuous registry with the old trench map. Keep historical E2 source and artifacts unchanged as the verified rollback.

Stage F uses a generated, immutable map-specific registry, not yet a dynamically loaded world-lifecycle registry. See docs/b01-geometry-stage-f.md.
