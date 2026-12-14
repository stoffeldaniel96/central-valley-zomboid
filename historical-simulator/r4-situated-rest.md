# R4 situated recovery

Owner reports green at `3bb080380a22e2da1547ff6e63c5313d470f09b1` (1,113 expected native cases). This checkpoint is source-reviewed only.

The daily town defaults to awayRecovery when strandedReturns is enabled. A resident may select rest at their home or at the market's authored public resting area, provided it is locally available. Home defaults to two ticks and five effort; market rest defaults to three ticks and two effort, configurable via awayRestDuration and awayRestRecovery. The same effort profile pins the permitted sites, duration and recovery in the scheduler configuration. The ledger computes the actual credit from the site rather than trusting a caller-supplied quantity. A site closure is validated against condition history and interrupts continuous rest even if reopened before the deadline. Normal early interruption and zero-recovery release remain in force. No separate shelter occupancy or effort authority is introduced.

Five native cases cover exhausted displacement, independently selected local recovery, availability and reopening, interruption and later rest, profile validation and checkpoint consistency. The reference assumes visible local public availability, not remote knowledge. Public rest capacity, safety, fees, access rights, assistance, and automatic recovery opportunity generation outside the existing cadence are not modeled. The tests exercise exhaustion through external displacement; a complete organically stranded and exhausted return loop is a follow-up gate. Legacy daily checkpoints require awayRecovery:false with their prior configuration; non-daily behavior is retained.

## Native gate (pending)

```cmd
node --test historical-simulator/town-situated-rest.test.mjs historical-simulator/activity-effort.test.mjs historical-simulator/town-early-interruption.test.mjs historical-simulator/town-stranded-return.test.mjs historical-simulator/town-stranded-cargo.test.mjs historical-simulator/town-daily-life.test.mjs
node --test historical-simulator/*.test.mjs
```

Five additional native tests, expected total 1,118. H9E/H10 and game integration deferred.
