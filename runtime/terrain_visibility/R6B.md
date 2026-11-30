# M2 R6B — Native depth and composition gate

Parent 8604e001181863f26dfb3ff4c6d88b3bb16e3b84. Source-only checkpoint; no runtime hook, no changes to accepted M2 strip/collision/view or C3H, no proprietary data distributed.

Reconstruct R6A first per R6A.md, then from repo root:
```sh
gzip -dc runtime/terrain_visibility/r6b.patch.gz | git apply --check
gzip -dc runtime/terrain_visibility/r6b.patch.gz | git apply
python runtime/terrain_visibility/r6b/run_tests.py
```
Optional full test private inputs: --engine normalized exact B42.22.2 engine class root, --shaders private media/shaders directory, --geometry original R3 geometry JAR. JDK21 and Mesa EGL software OpenGL. See reconstructed r6b/README.md for detailed methodology and next integration gate. Patch blob f96a12bd6dc7228b593d83eeae3b81b68624336a, gzip SHA256 1dda8f354f2620eb3cacdd8b426ed24439907c79736c8b8de64dbdc0d35b92c0; plain SHA256 9feb0a5553bb0395aedaea65c9f01fd2d94d20c2328626470f096d78d1cb1e74. Reconstruction byte-identical. Source archive SHA256 10f10ddf5bee7b8c9e2d50f2fc906ecedb84b06d45330b253ea2246c3c74a3d9, CRC passed.

## Findings
Native chunk relative depth = (16-localX-localY)*(.023093667/16)+(2-z+pairMin)*.0028867084. Original R3 floor depth atlas uses correct horizontal/vertical coefficient ratio for native endpoints, no asset replacement needed on this evidence. Projection 64*(x-y),32*(x+y)-192*z. Encode each opaque R6A face as projected quad with nonzero depth texture ramp (RGBA8 red 1..255; final pad255); blend endpoints selected so per-vertex UV recovers actual depth. Correct winding for either boundary axis; degenerate triangle endpoint permitted. Reject invalid or clipped FBO packets, no clamping. Compose by actual native rectangle and chunkDepth, do not infer camera-relative offset from physical Z. Native composition GL_LEQUAL, depth mask true, enableDepthTest before native cached quad; EndShader then renderX/Y/W/H populated. Native cache beginRenderThread uses GL_ALWAYS for clearing and restores tracked state. Do not assume arbitrary floor insertion equivalent. Prefer composition boundary initially, with actual queue marker/rect and shader texture binding verification. No extra actor draw or opacity workaround.

## Verified
29,848 randomized face packets, 2,448,050 checks including affine interpolation, quantization, cross-chunk/level consistency, scaling/translation. 100,000 actual original IsoDepthHelper bytecode comparisons with test shims, class version header only lowered 69 to65 in temp directory; max absolute depth delta 4.76582520e-8. 96 M2 faces and 192 candidate extents fit; local depth 0..0.028867084, max nearest error bound 0.000008524. Candidate anchor authored strip tile, not necessarily higher geometric owner; actual native group admission untested. Original tileWithDepth and chunkShader vertex/fragment assets SHA guarded and executed unmodified in Mesa llvmpipe OpenGL4.5 compatibility profile. 8500 sampled pixel checks pass across cached and direct face composition, nearer/farther opaque proxy in both submission orders, linear and nearest filters. Actual max sampled gradient error 8.46500437424666e-6 for both filters (linear filtering is not assumed exact on actual GPU). Actor proxy not native character. FBO fixture uses RGBA8 and depth32F, not proof of real engine FBO format/state; only interior sample points checked, not all scene pixels. No performance result.

## Next
Integrate guarded runtime command queue adapter, preserve native state, verify actual shader/texture lifecycle and visibility membership before live test. Composition-time faces avoid requesting static cache rebuilds by themselves but do not fix the existing R5B visibility-mask invalidation, and cannot recover overwritten native contributors. Need native actor order, zoom/high-res, direct/combined paths, lighting/material and Viewpoint testing. No gameplay test requested at this checkpoint.
