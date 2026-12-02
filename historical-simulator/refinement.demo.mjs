import { MacroWorld } from "./macro-world.mjs";
import { Population } from "./population.mjs";
import { RefinementStore, createDensePopulationProfile } from "./refinement.mjs";

// Only a tiny local population receives a dense baseline. All other identities
// remain macro ranges; the local dataset is anchored to initial global ordinals.
const total = 8000000000n;
const world = new MacroWorld({ id: "planet-demo", count: total });
world.partition("world", [
  { id: "town", count: 1000 },
  { id: "rest-of-world", count: total - 1000n }
]);
const local = new Population({ seed: 42, regions: [{ id: "town", count: 1000 }] });
const store = new RefinementStore({ world, seed: "demo", maxActive: 16 });
store.register({
  template: "human", id: "human-baseline", version: "1",
  generate: createDensePopulationProfile({
    world, population: local, dataset: "town-v1",
    regions: [{ region: "town", populationRegion: "town" }],
    fallback: ({ ordinal, random }) => ({ source: "ordinal", label: "entity-" + String(ordinal), initialTrait: random() })
  }),
  mutable: ["occupation"]
});
const batch = store.refineBatch({ region: "town", limit: 3 });
const before = batch.entities[1];
store.update({
  ordinal: before.entity.ordinal, expectedRevision: before.revision,
  expectedVersion: before.version, fields: { occupation: "fixture worker" },
  reason: "Fixture occupation established"
});
world.transferEntity({
  ordinal: before.entity.ordinal, expectedRevision: world.revision,
  to: "rest-of-world", reason: "Fixture travel"
});
const moved = store.inspect(before.entity.ordinal);
store.releaseAll();
const inactive = store.activeCount;
const restored = store.refine(before.entity.ordinal);
const result = {
  representedPopulation: world.total,
  localBaselineRecords: local.size,
  activeAfterRelease: inactive,
  activeAfterRefinement: store.activeCount,
  sparseCommittedDetailRecords: world.detailedEntityCount,
  macroSegments: world.summary().segments,
  original: before, moved, restored,
  history: world.entityHistory(before.entity.ordinal)
};
console.log(JSON.stringify(result, (_, v) => typeof v === "bigint" ? String(v) : v, 2));
