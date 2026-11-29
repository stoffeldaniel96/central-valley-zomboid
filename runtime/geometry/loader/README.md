# Loader diagnostic

Use only in a disposable test JVM, not in the game. Requires exact user-supplied ZombieBuddy 2.3.4 JAR and JDK 17+. Tested with JDK 21. From this directory on PowerShell:

```powershell
$zb = "C:\path\to\ZombieBuddy.jar"
javac --release 17 -cp $zb -d fixture_classes (Get-ChildItem tests -Recurse -Filter *.java).FullName
"Premain-Class: FixtureAgent`nCan-Retransform-Classes: true`nCan-Redefine-Classes: true`n" | Set-Content -Encoding ascii fixture.mf
jar cfm fixture-agent.jar fixture.mf -C fixture_classes FixtureAgent.class
java "-javaagent:fixture-agent.jar" -cp "fixture_classes;$zb" Run
java "-javaagent:fixture-agent.jar" -cp "fixture_classes;$zb" Run preloaded
```

Expected negative control RESULT 1 4 (exit 1), pre-resolved control RESULT 2 4 (exit 0). The fixture sets instrumentation on the real PatchEngine only in its isolated JVM; never use this test agent in the game. The two Main classes under source are the supported runtime lifecycle entrypoints, not agent replacements. See docs/b01-geometry-stage-b.md.
