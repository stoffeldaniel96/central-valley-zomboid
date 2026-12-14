# R4 situated affordance readers

The corrected joined recovery loop has been reported passed by the owner. Consolidated count remains unconfirmed for that correction (1,120 expected). This increment extracts a reusable authority-side contract instead of creating a second model of availability.

`situated-affordances.mjs` provides three pure readers:
- `inspectConditions`: conjunctive binary requirements at the current or a historical journal frontier, with actual witnesses and cause IDs.
- `inspectSituatedAffordance`: actual presence, eligible state and provider-bound visibility before condition inspection. Remote actors receive no condition witnesses.
- `conditionDiscontinuities`: actual changed conditions since an admitted opening, including closure followed by restoration.

Rest opportunity selection uses the local reader; ledger admission and historical interruption use the same condition/history contract. Navigation observation availability uses the presence reader without traversal conditions, because surveying a blocked route remains possible. Existing action gates and authorities remain in place. No new durable state, semantic identities, or rest decision/ledger evidence format is introduced.

The pinned COGR snapshot has generic physical and perception actions, but no specific rest action. This extraction is HE-side infrastructure, not a completed shared semantic rest binding. Local visibility is a provider assumption, not demonstrated actor recognition. A subsequent gate should join actual semantic recognition and perceived/remembered affordances to candidate generation, then address access, finite site capacity and nonperiodic availability changes.

## Native gate (pending)

```cmd
node --test historical-simulator/situated-affordances.test.mjs historical-simulator/town-recovery-loop.test.mjs historical-simulator/town-situated-rest.test.mjs historical-simulator/town-stranded-return.test.mjs historical-simulator/town-stranded-cargo.test.mjs historical-simulator/navigation-discovery.test.mjs
node --test historical-simulator/*.test.mjs
```

Three new tests, 1,123 expected consolidated. Native execution pending. H9E/H10 and Zomboid integration deferred.
