# R4 activity continuity — first interruption checkpoint

Baseline `96cc32e6da1ff852cc632599e3fd6a396d368549`: owner reports tests green (1,096 expected). This increment is source-reviewed only. No runnable checkout is available in the current session.

## Authoritative boundaries

- A selected commute remains an intention until an actual movement commits. A route closure between admission and the first edge causes no leg or shift debit.
- Scheduled-effort commuting employment uses the last outbound movement as the start of the modeled workplace interval. At completion, the witness must match the actual worker, job, time, direction, and destination. An intervening transfer, ineligible transition, or changed binary workplace requirement invalidates full-shift credit. Reopening the workplace before completion does not fabricate continuous production. An assessment cites the actual arrival and interrupting history. Existing return and payroll mechanisms remain separate; there is no partial-shift model.
- A scheduled rest finishes only if the actor remained continuously eligible and undisplaced. At its existing due time a living eligible resident with a witnessed interruption records a zero-recovery terminal ledger event, even if back in the original region. The ledger validates that interruption from actor history, both live and on journal reconstruction. The existing commitment is released. Ineligible residents still use the existing expiry path; immediate interruption and rescheduling are not implemented.
- No effort is charged for external displacement in these fixtures; it represents a forced contextual change rather than the resident's selected travel. Actual commute legs and credited shifts remain the only employment debits.

The checks use the existing world historical queries; their cost grows with the interval's journal size. This is a bounded reference model, not a general continuous labor scheduler. Group membership interruptions, partial work, indefinite blocked return policies and stronger pending task validation remain future work.

## Native gate (pending)

From Windows Command Prompt in the repository root:

```cmd
node --test historical-simulator/town-activity-interruption.test.mjs historical-simulator/town-household-exchange.test.mjs historical-simulator/town-daily-life.test.mjs historical-simulator/town-agency.test.mjs historical-simulator/activity-effort.test.mjs
node --test historical-simulator/*.test.mjs
```

Five new native tests; 1,101 expected consolidated. Verify exact restored checkpoints and actual accounting, not just the absence of an exception. No H9E/H10 or game integration.
