# Native visibility profile P1

Diagnostic only; PZ B42.22.2 revision 3d39148846 / ZombieBuddy 2.3.4.
Base e17a266ba1f82b9b2e97913b4b8daeaa01bb45c4; terrain checkpoint 4a66bed88176285995aa292db4f598d50787fb16.

Package CV_VisibilityProfile_P1.zip SHA256: 81abe2a751e77c0d8eb34841acf816de2721dc5dc8da2d7920ec9066c20fb792
JAR SHA256: 55cd27f4f04ebb6ae294eb574f3d00a8ca751daad44f0a4a5d6340cd7bb0788a

Install the packaged CV_VisibilityProfile directory under %USERPROFILE%\Zomboid\mods; enable globally and in the save. Restart when switching configurations. Do not replace terrain mods. Check console.txt for [CV_VIS_PROFILE] ready; stop and report refusal/registration errors.

Two 35-second captures with same graphics, zoom, lighting, weather and time as practical. In vanilla disposable save with only profiler and required loader, use small windowless single-door Z0 building, door open, facing outward. Let caches settle. Run powershell -ExecutionPolicy Bypass -File .\Start-Capture.ps1 -Label native from extracted package, return to game within five seconds. Hold still ~5s, sidestep/rotate inside looking out ~12s, repeatedly walk in/out ~13s, stop ~5s. Do not toggle door. Restart with existing six M2 mods plus profiler, existing save, eastern basin ramp (13141.2653,10916), start below eye-Z0 crossing and settle. Same command with -Label m2. Still ~5s, walk across eye-Z0 repeatedly ~25s, still ~5s. Leave FaceDebug settings intact. Wait for [CV_VIS_PROFILE] complete. Upload both .csv.gz/.txt pairs from %USERPROFILE%\Zomboid\CV_visibility_profile and console.txt for each run if practical. File trigger alternatively capture.request containing native deep callers or m2 deep callers.

Measures 34 hook observations, actual fresh cache start (beginMainThread(true)), per-level invalidation, world CPU frame, render thread FBO spans/postRender, cutaway/occlusion, polygon dirtiness/recreation, lighting counter and level updates, sparse existing visibility flags, actor pose and LOS timing. No geometry, visibility, collision or lighting changes. Both optional sparse deep samples and reason-2048 caller stack attribution enabled by capture script. Guard 21 exact class resources, refuse all hooks if a mismatch before registration; no mixed versions. Per-thread bounded buffers, no per-event file I/O. Raw arrays maximum ~78 MiB across six buffers. Drop/errors in metadata. Probe overhead nonzero. No GPU completion measurement or isolated native JNI compute (lighting cycle includes waits); cross-thread events correlated by wall clock, not exact frame IDs. CPU spans inclusive. Analyzer excludes initial 3s and final 1s. Inspect metadata before interpreting results.

Build: python development/build_and_test.py <normalized engine class dir> <ZombieBuddy 2.3.4 jar> --out <directory>. Java 21 --release 17; game uses JDK25. Fixture tests 112 checks each advice ordering, exact archive hash gate and mismatch refusal, analyzer fixture passed. Game/Windows script not yet exercised. Proprietary engine classes, binary mod JAR and raw traces are not committed. The supplied ZIP contains runnable JAR and full source. 
Analysis: python development/analyze_capture.py <trace.csv.gz> --mode native --out <directory> (or --mode m2).

## P1A supersedes P1 (2026-11-29)

Native console showed zero hooks scanned yet capture ready/complete; discard P1 performance traces. ZombieBuddy dynamically appends approved mod JARs to system search and tracks known JAR paths; explicit loader scanning missed the dynamically appended package. Use its null-loader path, which enumerates known JARs. Require 34 discovered hooks before starting controller, and at least two completed frame events before reporting capture complete. Offline fixture now reproduces the discovery-relevant append and known-JAR steps, old scan 0 / corrected 34; 113 checks per advice order. Real game still unverified.

User screenshot and observation: closed windowless Z0 room leaves exterior static geometry visible; Z-level transitions do produce broad exterior concealment/revelation. This is consistent with native render eligibility inspection, not proof of bug or intent. Native comparison is now a real basement staircase from -1 to 0, repeated ascent/descent. Same native label, same 35-second duration (5 stationary / 25 motion / 5 stationary). No need to repeat same-level doorway test. Analyzer records native anchor and room changes separately. M2 test unchanged. Preserve actual basement semantics and do not treat integer Z as physical LOS.

P1A ZIP SHA256 225d60f98cbb9b36ba0187883f8c8ec26e1b1be801c5260b8a7d1feb74b1f599; JAR SHA256 4d00e00469b5ab40bc736aa595fe3d155a52faeb8d2ec03ddcea2b9691c43c1f. No gameplay modifications.
