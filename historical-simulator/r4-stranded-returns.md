# R4 stranded employment returns

Owner reports all green at `a424ac58dbdd33a38447c981440af60f16b8e39d` (1,106 expected tests). This checkpoint is source-reviewed, not native-executed.

Daily town defaults to `strandedReturns:true`. The direct employment return encountering a closed road records an actor-owned obstruction, releases its old commitment, and schedules a new opportunity four ticks later. Each opportunity is ranked through the existing shared effort/individual decision boundary. The model adds home presence as an explicit motive (weight 2) and a separate return-direction navigation edge with a neutral prior. The encountered obstruction renews a concern but does not directly admit a belief. Forecasts use actor-owned return belief; the actual physical check is made after selection. Waiting or choosing cognition leaves the resident uncommitted. A later successful return is an actual movement with the same one-leg effort tariff and homecoming hook. A failed selected attempt renews the obstruction witness; there is no busy retry loop. Pending witnesses are validated against their original condition history.

This is a direct single-market employment reference only, with four-tick opportunity cadence rather than arbitrary route search. It does not yet handle multi-leg return rerouting, cargo-bearing shopping recovery, shelter at market, exhausted stranded residents, or fully general scheduled travel alternatives. Return recovery uses a one-tick ranked movement at the opportunity boundary. Old daily checkpoints require `strandedReturns:false` (and the appropriate earlier interruption mode). Non-daily town configuration remains unchanged.

## Native gates (pending)

```cmd
node --test historical-simulator/town-stranded-return.test.mjs historical-simulator/town-early-interruption.test.mjs historical-simulator/town-activity-interruption.test.mjs historical-simulator/town-daily-life.test.mjs historical-simulator/town-household-exchange.test.mjs
node --test historical-simulator/*.test.mjs
```

Three new tests, 1,109 expected consolidated. Inspect actual choice history if fixture timing or return selection differs. H9E/H10 and game integration deferred.
