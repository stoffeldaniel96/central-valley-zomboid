import { createSupplyFixture } from "./network.fixture.mjs";

const args = process.argv.slice(2);
const outage = args.includes("--outage");
const budgetArg = args.find(a => a.startsWith("--budget="));
const budget = budgetArg ? Number(budgetArg.slice(9)) : 1000;
if (!Number.isSafeInteger(budget) || budget < 1) throw new Error("Budget must be a positive safe integer");
const { w, scheduler } = createSupplyFixture({ outage });
const target = outage ? 12 : 20;
let result;
do {
  result = scheduler.advance(target, { budget });
} while (!result.complete);

console.table(w.events().map(e => ({
  tick: String(e.at),
  event: e.flowId ?? e.opportunity?.id ?? e.reason,
  region: e.region ?? e.resources?.map(r => r.region).join(" → "),
  participants: String(e.count ?? e.participants?.count ?? ""),
  causes: (e.causes ?? e.opportunity?.causes ?? []).join(",")
})));
console.log(JSON.stringify({
  time: w.time,
  population: w.summary(),
  farmFood: w.resource("farm", "food"),
  townFood: w.resource("town", "food"),
  grid: w.condition("world", "grid"),
  delivery: w.condition("town", "delivery")
}, (_, value) => typeof value === "bigint" ? value.toString() : value, 2));
