"""Read-only PZ class/callsite inventory for H9E. Python 3.10+, JDK 17+.
No game launch, decompilation service, modifications, or redistributed classes.
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import zipfile
from pathlib import Path

GROUPS = {
    "population": [
        "zombie.popman.ZombiePopulationManager", "zombie.VirtualZombieManager",
        "zombie.popman.ZombiePopulationRenderer", "zombie.popman.ZombieSpawnRecorder",
        "zombie.ZombieSpawnRecorder", "zombie.characters.IsoZombie",
        "zombie.iso.IsoMetaGrid", "zombie.iso.IsoWorld",
    ],
    "streaming": [
        "zombie.iso.IsoCell", "zombie.iso.IsoChunk", "zombie.iso.IsoChunkMap",
        "zombie.iso.WorldStreamer", "zombie.iso.IsoGridSquare",
        "zombie.iso.IsoMovingObject",
    ],
    "identity_lifecycle": [
        "zombie.characters.IsoGameCharacter", "zombie.iso.objects.IsoDeadBody",
        "zombie.characters.IsoZombie", "zombie.iso.IsoObject", "zombie.GameTime",
    ],
    "network_save": [
        "zombie.network.GameServer", "zombie.network.GameClient",
        "zombie.network.ServerMap", "zombie.network.ZombiePacker",
        "zombie.network.NetworkZombieManager", "zombie.network.ZombieSimulator",
        "zombie.Lua.LuaManager$GlobalObject",
        "zombie.savefile.SavefileNaming", "zombie.iso.IsoWorld",
    ],
}
KEYWORDS = re.compile(
    r"zombie|population|spawn|virtual|reuse|recycle|remove|despawn|death|"
    r"dead|corpse|save|load|chunk|stream|moddata|onlineid|objectid|"
    r"native|world|update|tick|square|position|path|network", re.I
)
MAX_CLASS_BYTES = 32 * 1024 * 1024
MAX_JAVAP_CHARS = 24 * 1024 * 1024
MAX_CALLS = 3000

def class_resource(name):
    return name.replace(".", "/") + ".class"

def inspect_classpath(path):
    if path.is_dir():
        def read(name):
            p = path / class_resource(name)
            if not p.is_file():
                return None
            if p.stat().st_size > MAX_CLASS_BYTES:
                raise ValueError("Oversized class: " + name)
            return p.read_bytes()
        return read, lambda: None
    archive = zipfile.ZipFile(path)
    def read(name):
        try:
            entry = archive.getinfo(class_resource(name))
        except KeyError:
            return None
        if entry.file_size > MAX_CLASS_BYTES:
            raise ValueError("Oversized class: " + name)
        return archive.read(entry)
    return read, archive.close

def summarize(disassembly):
    # javap -p -s -c emits method headers at indentation two, descriptor
    # at indentation four, and call references as // Method or
    # // InterfaceMethod. Preserve descriptors and offsets, not guesses
    # about actual control-flow paths or behavior.
    methods = []
    current = None
    call_count = 0
    omitted_calls = 0
    for line in disassembly.splitlines():
        if re.match(r"^  \S", line) and line.rstrip().endswith((";", "{};")):
            current = None
            if "(" in line or line.strip() == "static {};":
                current = {"signature": line.strip(), "descriptor": None, "calls": []}
                methods.append(current)
        elif current is not None:
            match = re.match(r"^\s+descriptor:\s*(\S+)", line)
            if match:
                current["descriptor"] = match.group(1)
                continue
            match = re.match(r"^\s+(\d+):\s+(invoke\w+).*?//\s*(.+)$", line)
            if match and (KEYWORDS.search(match.group(3)) or KEYWORDS.search(current["signature"])):
                if call_count < MAX_CALLS:
                    current["calls"].append({"offset": int(match.group(1)), "opcode": match.group(2), "target": match.group(3)})
                    call_count += 1
                else:
                    omitted_calls += 1
    return {"methods": methods, "matchingCalls": call_count, "omittedMatchingCalls": omitted_calls}

def audit(path, javap):
    read, close = inspect_classpath(path)
    names = sorted({name for group in GROUPS.values() for name in group})
    result = {"format": "he-pz-native-audit", "version": 1, "source": path.name,
              "groups": GROUPS, "classes": [], "limitations": [
                  "Candidate classes only, not exhaustive call graph.",
                  "Bytecode references do not establish runtime thread, authority, save durability, or hook safety.",
                  "Native method bodies unavailable; inspect actual live behavior before suppression.",
                  "Only keyword-matched callsites are listed, with explicit cap."
              ]}
    try:
        for name in names:
            data = read(name)
            if data is None:
                result["classes"].append({"name": name, "status": "not-found"})
                continue
            record = {"name": name, "sha256": hashlib.sha256(data).hexdigest(),
                      "classBytes": len(data), "status": "present"}
            # javap resolves the supplied classpath only, without loading
            # or initializing game code. No dependency jars are required
            # to list ordinary bytecode descriptors.
            run = subprocess.run([javap, "-classpath", str(path), "-p", "-s", "-c", name],
                                 capture_output=True, text=True, encoding="utf-8",
                                 errors="replace", timeout=90, check=False)
            if run.returncode or len(run.stdout) > MAX_JAVAP_CHARS:
                record["status"] = "javap-failed"
                record["error"] = run.stderr[:2000] or "Output exceeded budget"
            else:
                record.update(summarize(run.stdout))
            result["classes"].append(record)
    finally:
        close()
    result["summary"] = {status: sum(c["status"] == status for c in result["classes"])
                         for status in ("present", "not-found", "javap-failed")}
    return result

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("engine", type=Path, help="PZ engine jar or root directory containing zombie/*.class")
    p.add_argument("--out", type=Path, default=Path("build/he-native-audit.json"))
    p.add_argument("--javap", default=shutil.which("javap"))
    args = p.parse_args()
    if not args.javap:
        p.error("javap is required (JDK 17+)")
    source = args.engine.resolve(strict=True)
    result = audit(source, args.javap)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(args.out), **result["summary"]}))
    if not result["summary"]["present"] or result["summary"]["javap-failed"]:
        raise SystemExit(2)

if __name__ == "__main__":
    main()
