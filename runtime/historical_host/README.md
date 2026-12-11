# H9E — Native historical host integration

**Parked:** owner direction (2026-12-10) defers game integration until standalone HE is self-sustaining and resumption is approved. Commands below are retained for future use, not current requirements.

The existing terrain extensions use version/hash-guarded ZombieBuddy
Java advice. They do not establish native population authority. This
directory is deliberately separate from the independent Historical
Engine and from terrain/cache patches.

## First native evidence gate

Use the same installed engine class directory or JAR used to build
the native geometry/cache fixtures, not the ZombieBuddy JAR. JDK 17+
with javap on PATH, Python 3.10+. From repository root:

```powershell
python runtime/historical_host/audit_native.py "C:\path\to\engine-classes-or.jar" --out build/he-native-audit.json
python -m unittest discover -s runtime/historical_host -p "test_audit_native.py"
```

Provide build/he-native-audit.json for hook selection. The report
contains class hashes, method descriptors and relevant callsite
references, not class bytes. Missing candidate classes are expected
to vary by build. No game startup or mutation is performed.

The next step is an observation-only native probe against the actual
classes/signatures and live save/load/pool/streaming behavior.
Do not enable native population suppression yet.

## Host process transport foundation

LineBridge is a dependency-free Java 17 helper. Initialize it off the
frame path with a command line for the opt-in durable Node service.
One worker performs ordered request/response I/O; trySubmit and poll
only operate on bounded in-memory queues. Pending, in-flight and
unpolled completions share the admission cap. A local completion
labels received raw lines, possibly executed requests (UNCERTAIN),
and undispatched requests (NOT_SENT). No automatic resend. The caller
must validate the exact v2 wire envelope/id and retain durable input
intent until HE confirms the receipt; RESPONSE does not mean accepted.
Stderr is discarded in this reference, and timeout/cancellation is
explicit via close. Startup and shutdown are not frame-budgeted.
No native hook, game-thread mutation, wire JSON parser, fencing,
session restart logic or installed game integration is supplied yet.

```powershell
python runtime/historical_host/build_and_test.py
```

The Java fixtures run independent child JVMs for exact UTF-8/large-ID
payload preservation, bounded queue, ordered responses, abrupt exit,
oversize response and explicit abort. This validates transport only.

Local Linux JDK 21.0.12.1 native transport fixture passed using
--release 17. Production LineBridge source blob matched repository
525bc05b2a6d514112e09f470a63dd58f4f5a65d. The test child's stdout
was made explicitly UTF-8 after an ASCII-locale negative result;
passing fixture blob 27716cd6e934ac402d746dfd5b412220a0c434e5.
No installed PZ or Windows JVM acceptance yet.

Windows user verification: LineBridge fixture PASS; Python audit
unit suite OK (one passed, one JDK-dependent test skipped). Actual
class audit unavailable because javap was not on PATH and the
example classpath was not replaced. No need to fix that now.
