"""Compile/test the host-neutral Java transport, no PZ dependency."""
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["javac", "--release", "17", "-encoding", "UTF-8", "-d", tmp,
                    *map(str, sorted((root / "src").rglob("*.java"))),
                    str(root / "tests" / "Run.java")], check=True)
    subprocess.run(["java", "-cp", tmp, "Run"], check=True, timeout=30)
