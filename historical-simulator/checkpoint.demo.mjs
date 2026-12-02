import { captureCheckpoint, restoreWorld, encodeCheckpoint } from "./checkpoint.mjs";
import { writeCheckpoint, readCheckpoint } from "./checkpoint.node.mjs";
import { createSupplyFixture } from "./network.fixture.mjs";

const scenario = "supply-v1";
const [mode, path] = process.argv.slice(2);
if (!path || !["save", "resume", "verify"].includes(mode)) {
  throw Error("Usage: node checkpoint.demo.mjs save|resume|verify <checkpoint.json>");
}
if (mode === "save" || mode === "verify") {
  const fixture = createSupplyFixture({ outage: true });
  fixture.scheduler.advance(4);
  const data = captureCheckpoint({
    world: fixture.w, scheduler: fixture.scheduler, scenario, configuration: { outage: true }
  });
  console.log(await writeCheckpoint(path, data));
  if (mode === "verify") {
    fixture.scheduler.advance(12);
    const saved = await readCheckpoint(path);
    const world = restoreWorld(saved, scenario);
    const resumed = createSupplyFixture({ ...saved.configuration, restoredWorld: world });
    resumed.scheduler.restoreCheckpoint(saved.scheduler);
    resumed.scheduler.advance(12);
    if (encodeCheckpoint(fixture.w.checkpoint()) !== encodeCheckpoint(world.checkpoint()))
      throw Error("Restart diverged from uninterrupted history");
    console.log("Verified exact authoritative history and state after restart.");
  }
} else {
  const saved = await readCheckpoint(path);
  const world = restoreWorld(saved, scenario);
  const fixture = createSupplyFixture({ ...saved.configuration, restoredWorld: world });
  fixture.scheduler.restoreCheckpoint(saved.scheduler);
  fixture.scheduler.advance(12);
  console.log(JSON.stringify({ time: world.time, summary: world.summary(), events: world.events() }, (_, v) => typeof v === "bigint" ? String(v) : v, 2));
}
