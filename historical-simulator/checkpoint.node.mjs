import { createHash, randomUUID } from "node:crypto";
import { open, readFile, rename, unlink } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { encodeCheckpoint, decodeCheckpoint } from "./checkpoint.mjs";

const digest = text => createHash("sha256").update(text, "utf8").digest("hex");
async function writeCheckpoint(path, checkpoint) {
  const target = resolve(path), temp = target + "." + randomUUID() + ".tmp";
  const payload = encodeCheckpoint(checkpoint);
  const envelope = JSON.stringify({ format: "historical-simulator-file", version: 1, sha256: digest(payload), payload });
  let file, renamed = false;
  try {
    file = await open(temp, "wx");
    await file.writeFile(envelope, "utf8");
    await file.sync();
    await file.close(); file = null;
    await rename(temp, target); renamed = true;
    // Directory synchronization is supported on POSIX filesystems; Windows
    // does not generally allow opening directories as file handles.
    if (process.platform !== "win32") {
      const dir = await open(dirname(target), "r");
      try { await dir.sync(); } finally { await dir.close(); }
    }
  } finally {
    if (file) await file.close();
    if (!renamed) await unlink(temp).catch(e => { if (e.code !== "ENOENT") throw e });
  }
  return { path: target, bytes: Buffer.byteLength(envelope, "utf8"), sha256: digest(payload) };
}
async function readCheckpoint(path) {
  const envelope = JSON.parse(await readFile(path, "utf8"));
  if (!envelope || envelope.format !== "historical-simulator-file" || envelope.version !== 1 ||
      typeof envelope.payload !== "string" || digest(envelope.payload) !== envelope.sha256)
    throw Error("Invalid or corrupted checkpoint file");
  return decodeCheckpoint(envelope.payload);
}
export { writeCheckpoint, readCheckpoint };
