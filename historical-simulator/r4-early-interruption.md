# R4 early interruption and renewed activity availability

Owner reports all tests green at `33bc26d2cd6d532f2e9e6b4241af8bf1a37a508f` (1,101 expected). New checkpoint is source-reviewed only.

The ordinary opt-in daily profile now defaults to `immediateInterruptions:true`. Set `dailyLife:{immediateInterruptions:false}` to retain the prior completion-boundary reference behavior and rule configuration. Non-daily town behavior is unchanged. Existing default daily checkpoints from before this increment require the old option or regeneration because the new guard rules are part of scheduler configuration.

Two scheduler snapshot planners inspect existing explicit completion tasks, their bound activity commitments and actual history. They do not mutate history or retain a second active-task table. At priority 1, before ordinary cognitive and physical opportunities, execution revalidates the pending task and interruption witnesses. Rest cancellation uses the existing ledger authority; it clears the effort busy state without restoring units and removes the old completion. The periodic ordinary rest opportunities remain unchanged. Shift cancellation records the same actor-owned assessment as the previous reference, cancels the pending work task and schedules the actual return one edge interval later (no unearned payroll delay), or releases the commitment if already home/off route. Only completed legs debit effort.

The model recognizes workplace requirement changes as direct local interruptions; it does not expose conditions in the prospective inquiry or activity ranker. It does not yet model explicit sensory recognition of every disruption, immediate handling of all ineligible lifecycle states, partial labor, route abandonment/stranding, or unscheduled alternative activity generation. Snapshot planner cost depends on pending completions and recent journal size. The new tests require no manufactured attention or commitment; only the external condition or displacement is authored.

## Native gates (pending)

```cmd
node --test historical-simulator/town-early-interruption.test.mjs historical-simulator/town-activity-interruption.test.mjs historical-simulator/town-daily-life.test.mjs historical-simulator/town-household-exchange.test.mjs historical-simulator/town-agency.test.mjs historical-simulator/activity-effort.test.mjs
node --test historical-simulator/*.test.mjs
```

Five new native tests, expected total 1,106. Continue by addressing return interruptions and renewed opportunities for stranded residents, then partial work and autonomous recovery. H9E/H10 and game integration remain deferred.
