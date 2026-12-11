# H9E — Native historical host integration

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
