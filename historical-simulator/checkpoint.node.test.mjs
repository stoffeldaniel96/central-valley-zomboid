import { mkdtemp, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { writeCheckpoint, readCheckpoint } from "./checkpoint.node.mjs";
import { encodeCheckpoint, captureCheckpoint, restoreWorld } from "./checkpoint.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";

const dir = await mkdtemp(join(tmpdir(), "historical-checkpoint-"));
try {
  const path = join(dir, "world.json"), scenario = "supply-v1";
  const f = createSupplyFixture({ outage: true });
  f.scheduler.advance(2);
  const capture = () => captureCheckpoint({ world: f.w, scheduler: f.scheduler, scenario, configuration: { outage: true } });
  const first = capture();
  await writeCheckpoint(path, first);
  assert.equal(encodeCheckpoint(await readCheckpoint(path)), encodeCheckpoint(first));
  f.scheduler.advance(4);
  const second = capture();
  const written = await writeCheckpoint(path, second);
  assert.equal(encodeCheckpoint(await readCheckpoint(path)), encodeCheckpoint(second));
  assert.equal(written.bytes, Buffer.byteLength(await readFile(path, "utf8")));
  assert.deepEqual(await readdir(dir), ["world.json"]);
  const restored = restoreWorld(await readCheckpoint(path), scenario);
  const resumed = createSupplyFixture({ outage: true, restoredWorld: restored });
  resumed.scheduler.restoreCheckpoint(second.scheduler);
  f.scheduler.advance(12);
  resumed.scheduler.advance(12);
  assert.equal(encodeCheckpoint(f.w.checkpoint()), encodeCheckpoint(restored.checkpoint()));
  const envelope = JSON.parse(await readFile(path, "utf8"));
  envelope.payload += " ";
  await writeFile(path, JSON.stringify(envelope), "utf8");
  await assert.rejects(readCheckpoint(path), /corrupted/);
  console.log("Native file checkpoint round-trip, replacement, continuation and corruption checks passed");
} finally {
  await rm(dir, { recursive: true, force: true });
}
