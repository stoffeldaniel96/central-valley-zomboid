import importlib.util
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("audit_native", Path(__file__).with_name("audit_native.py"))
audit_native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit_native)

class AuditTest(unittest.TestCase):
    def test_descriptors_and_calls(self):
        text = """Compiled from "IsoZombie.java"
public class zombie.characters.IsoZombie {
  public void removeFromWorld();
    descriptor: ()V
    Code:
       0: aload_0
       1: invokevirtual #2 // Method zombie/iso/IsoMovingObject.removeFromWorld:()V
       4: return
  public native void nativeUpdate(long);
    descriptor: (J)V
}
"""
        result = audit_native.summarize(text)
        self.assertEqual(result["methods"][0]["descriptor"], "()V")
        self.assertEqual(result["methods"][0]["calls"][0]["offset"], 1)
        self.assertEqual(result["methods"][1]["descriptor"], "(J)V")
    @unittest.skipUnless(shutil.which("javac") and shutil.which("javap"), "requires JDK")
    def test_actual_class_directory_and_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "IsoZombie.java"
            source.write_text("package zombie.characters; public class IsoZombie { public void removeFromWorld() { save(); } private void save() {} }", encoding="utf-8")
            classes = root / "classes"
            classes.mkdir()
            subprocess.run(["javac", "--release", "17", "-d", str(classes), str(source)], check=True)
            jar = root / "fixture.jar"
            import zipfile
            with zipfile.ZipFile(jar, "w") as z:
                for p in classes.rglob("*.class"):
                    z.write(p, p.relative_to(classes).as_posix())
            a = audit_native.audit(classes, shutil.which("javap"))
            b = audit_native.audit(jar, shutil.which("javap"))
            self.assertEqual(a["classes"], b["classes"])
            self.assertEqual(a["summary"]["present"], 1)
            self.assertGreater(a["summary"]["not-found"], 0)
            row = next(c for c in a["classes"] if c["status"] == "present")
            self.assertEqual(len(row["sha256"]), 64)
            self.assertTrue(any(m["calls"] for m in row["methods"]))
            json.dumps(a)

if __name__ == "__main__":
    unittest.main()
