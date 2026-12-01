import { MacroWorld } from "./macro-world.mjs";
import { registerReferenceForces } from "./forces.mjs";
import { OpportunityRegistry, OpportunityResolver } from "./opportunities.mjs";
import { ActivationScheduler, createMaintenanceRule } from "./activation.mjs";

// Deliberately fictional quantities; ticks are not biological time units.
const organism = (id, resource, metric, forceId, capacity, drain) => ({
  id,
  tags: [forceId === "viability.energy" ? "requires:energy" : "requires:water"],
  states: ["living", "dead"],
  lifecycle: {
    transitions: [{ from: "living", to: "dead", via: "exhaustion" }],
    requirements: [{
      id: resource, forceId, metric, states: ["living"],
      capacity, drain, onExhaustion: "dead",
      resource: { id: resource, unit: "quantum", perReserve: 1 }
    }]
  }
});

const world = new MacroWorld({
  id: "maintenance-demo",
  templates: [
    organism("human", "food", "energyBalance", "viability.energy", 10, 2),
    organism("cow", "food", "energyBalance", "viability.energy", 10, 2),
    organism("plant", "water", "waterBalance", "viability.water", 12, 2)
  ],
  populations: [
    { template: "human", state: "living", count: 4 },
    { template: "cow", state: "living", count: 3 },
    { template: "plant", state: "living", count: 3 }
  ]
});

world.defineResource({ region: "world", id: "food", unit: "quantum", amount: 20 });
world.defineResource({ region: "world", id: "water", unit: "quantum", amount: 8 });
const registry = new OpportunityRegistry();
for (const [resource, tag] of [["food", "requires:energy"], ["water", "requires:water"]]) {
  registry.register({
    id: "consume." + resource,
    selector: { all: [tag, "phase:metabolic"] },
    facts: ["accessible"],
    effect: { kind: "activity", restore: { requirement: resource, amount: 4 } },
    costs: [{ id: resource, unit: "quantum", perEntity: 4 }]
  });
}
const resolver = new OpportunityResolver({ world, registry, forces: registerReferenceForces() });
const scheduler = new ActivationScheduler({ world });
scheduler.register(createMaintenanceRule({
  registry, resolver,
  context: () => ({ tags: ["phase:metabolic"], facts: { accessible: true } })
}));

const budget = process.argv[2] === undefined ? 100 : Number(process.argv[2]);
if (!Number.isSafeInteger(budget) || budget < 1) throw new Error("Budget must be a positive safe integer");
let result;
do {
  result = scheduler.advance(8, { budget });
} while (!result.complete);

console.table(world.events().map(e => ({
  tick: String(e.at),
  template: e.template,
  participants: String(e.count),
  event: e.opportunity?.id ?? e.reason
})));
console.log(JSON.stringify({
  time: world.time, population: world.summary(),
  food: world.resource("world", "food"),
  water: world.resource("world", "water")
}, (_, value) => typeof value === "bigint" ? value.toString() : value, 2));
