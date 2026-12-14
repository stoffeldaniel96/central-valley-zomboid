# R4 stranded cargo and ranked delivery

Owner reports the preceding `58fbf46dc725033c654f788622f56d22f5f56bce` checkpoint green (1,109 expected native tests). New implementation source-reviewed only.

Daily town defaults to cargo return recovery when stranded employment recovery is enabled. The direct provisioning provider records a locally encountered closed approach, preserves the original purchase, releases the old commitment and schedules an opportunity four ticks later. No stock moves or effort is charged by the obstruction. Return opportunities use the same home-presence and directional belief model as employment, with owned collection quantity projected as a potential food delivery. The existing collection stock and delivery ledger remain authoritative. No duplicate checkout or abstract cargo inventory is introduced. Actual delivery is subject to membership, location, effort, road condition and individual selection. The optional return context validates the buyer, merchant, destination, amount, obstruction and committed decision against the ledger journal. The ordinary delivery evidence schema remains unchanged when context is absent.

Recovery is currently limited to one-leg scheduled-effort provisioning. A resident externally moved home may later collect goods through ordinary shopping opportunities. Multi-leg cargo rerouting, separate carrying ownership, recovery from exhausted effort away from home, and broader local activity generation remain open. No explicit new waiting action is fabricated. Older daily checkpoints may require cargoReturns:false to match prior configuration; non-daily behavior is unchanged.

## Native gates (pending)

```cmd
node --test historical-simulator/town-stranded-cargo.test.mjs historical-simulator/town-stranded-return.test.mjs historical-simulator/town-early-interruption.test.mjs historical-simulator/town-daily-life.test.mjs historical-simulator/town-household-exchange.test.mjs
node --test historical-simulator/*.test.mjs
```

Four additional native cases; expected consolidated total 1,113. H9E/H10 and game integration deferred.
