import { createInterface } from "node:readline";
import { HistoricalRun } from "./scenario.mjs";
import { makeScenarioRegistry } from "./scenario.fixture.mjs";
import { HostService } from "./host-service.mjs";
import { readCheckpoint, writeCheckpoint } from "./checkpoint.node.mjs";

// Reference local-process adapter. stdin/stdout are JSON Lines, not a network
// service. A host supplies branch, world, time, revision and sequence in commands.
// The process does not advance automatically; the controlling application sends
// advance requests on its independent simulation cadence.
const registry = makeScenarioRegistry();
const args = process.argv.slice(2);
let service;
if (args.length === 2 && args[0] === "--load") {
  service = HostService.restore({ registry, checkpoint: await readCheckpoint(args[1]) });
} else if (!args.length) {
  const run = HistoricalRun.start({
    registry, scenario: "supply", branch: "ordinary",
    stages: [{ id: "historical", at: 4, playable: true }]
  });
  while (!run.status().complete) run.advance({ budget: 1000 });
  service = new HostService({ run });
} else throw Error("Usage: node host-service.node.mjs [--load checkpoint.json]");

const json = value => JSON.stringify(value, (_, v) => typeof v === "bigint" ? String(v) : v);
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  let id = null;
  try {
    const q = JSON.parse(line); id = q.id ?? null;
    let result;
    switch (q.op) {
      case "status": result = service.status(); break;
      case "advance": result = service.advance(q); break;
      case "events": result = service.events(q); break;
      case "poll": result = service.poll(q); break;
      case "command": result = service.command(q.command); break;
      case "save": result = await writeCheckpoint(q.path, service.checkpoint()); break;
      default: throw Error("Unknown request operation");
    }
    process.stdout.write(json({ id, ok: true, result }) + "\n");
  } catch (e) {
    process.stdout.write(json({ id, ok: false, error: e instanceof Error ? e.message : String(e) }) + "\n");
  }
}
