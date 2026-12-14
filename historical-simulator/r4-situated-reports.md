# R4 situated reports

The situated discovery milestone at `2fe4a3fe731109bcbef43f8c9475f0f150dc5c2c` is owner-reported green (1,129 expected). This increment is source-reviewed, native execution pending.

The opt-in situated-site schema carries source-linked site identity, region, category and original observation tick. It cannot assert current availability. Preparation requires the speaker's own first-hand discovery. Existing local expression, transmission, exposure, perception and interpretation carry it; the separate receiver-owned appraisal retains trust, age, source and outcome. Accepted claims are reconstructed from historical payload and interpretation evidence, and are never converted into a firsthand site encounter. The reference rejects declined, stale and insufficient-trust claims. No relay or deception semantics are added.

Daily town siteDiscovery enables the new schema and report projection, with checkpoint-pinned appraisal terms. Navigation-only default schema inventories and report behavior remain unchanged. The new tests use explicitly selected speech and appraisal inputs rather than autonomously generated conversations. Accepted reports do not yet influence route selection or rest candidate generation, and site identity claims have no current availability or access guarantee. Trust is an explicit appraisal input, not yet inferred through a ranked source-credibility model. The next gate is actor-owned intake into planning and independently selected communication.

## Native gate

```cmd
node --test historical-simulator/situated-reports.test.mjs historical-simulator/town-site-discovery.test.mjs historical-simulator/navigation-reports.test.mjs historical-simulator/local-semantic-exchange.test.mjs historical-simulator/town-recovery-loop.test.mjs
node --test historical-simulator/*.test.mjs
```

Three new tests, expected 1,132. H9E/H10 and Zomboid integration deferred.
