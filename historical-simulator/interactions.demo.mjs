import { MacroWorld } from "./macro-world.mjs";
import { ActivationScheduler } from "./activation.mjs";
import { InteractionRegistry, InteractionEngine } from "./interactions.mjs";

// Synthetic contact fixture, not a calibrated epidemiological model.
const world = new MacroWorld({
  id: "contact-demo",
  templates: [{
    id: "human", tags: ["host"], states: ["susceptible", "infected"],
    lifecycle: { transitions: [{ from: "susceptible", to: "infected", via: "interaction" }] }
  }],
  populations: [
    { template: "human", state: "infected", count: 1 },
    { template: "human", state: "susceptible", count: 7 }
  ]
});
world.partition("world", [
  { id: "a", populations: [
    { template: "human", state: "infected", count: 1 },
    { template: "human", state: "susceptible", count: 3 }
  ] },
  { id: "b", populations: [{ template: "human", state: "susceptible", count: 4 }] }
]);
const registry = new InteractionRegistry();
registry.register({
  id: "contact",
  roles: [
    { id: "source", selector: { all: ["host"], states: ["infected"] } },
    { id: "target", selector: { all: ["host"], states: ["susceptible"] }, to: "infected" }
  ],
  period: 1, maxBatches: 100
});
const scheduler = new ActivationScheduler({ world });
const engine = new InteractionEngine({ world, registry });
engine.install(scheduler);
if (process.argv.includes("--travel")) {
  scheduler.register({ id: "movement", execute: () => world.transfer({
    from: "a", to: "b", template: "human", state: "infected", count: 1,
    reason: "fixture travel"
  }) });
  scheduler.schedule("movement", { key: "travel", at: 3, priority: -10 });
}
const budgetArg = process.argv.find(x => x.startsWith("--budget="));
const budget = budgetArg ? Number(budgetArg.slice(9)) : 100;
if (!Number.isSafeInteger(budget) || budget < 1) throw Error("Invalid budget");
let result;
do { result = scheduler.advance(10, { budget }); } while (!result.complete);
console.table(world.events().map(e => ({
  tick: String(e.at), kind: e.kind, region: e.region ?? e.to,
  interaction: e.interactionId ?? "", count: String(e.batches ?? e.count)
})));
console.log(JSON.stringify({
  time: world.time, a: world.summary("a"), b: world.summary("b"),
  historyOfFirstEntity: world.entityHistory(0)
}, (_, v) => typeof v === "bigint" ? String(v) : v, 2));
