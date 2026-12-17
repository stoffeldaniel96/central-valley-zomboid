# R4 — Local provisioning continuation parity

## Owner-supplied eight-day shopping-window result

The owner supplied `r4-shopping-window-8.json` for the independent pair at `3cc304a6`. Both 192-tick runs reported structural replay/conservation passed, but classified economic liveness as not demonstrated. The consolidated 1,283 native count was not separately reported.

| Observation (eight days) | Fixed | Flexible |
| --- | ---: | ---: |
| Eligible local shop offers | 50 | 156 (52 anchor, 104 inside) |
| Selected local purchases / settlements | 0 / 0 | 0 / 0 |
| Merchant-directed starts and arrivals | 170 | 171 |
| All destination starts and arrivals | 340 | 342 |
| Workplace destination offers / eligible | 599 / 0 | 599 / 0 |
| Fulfilled / not-started duties | 1 / 47 | 1 / 47 |
| Goods produced / consumed | 2 / 0 | 2 / 0 |
| Closing house cash / merchant goods | 27 / 10 | 27 / 10 |

The observed food demand of the four tracked adult actors while present was 22 lots, all shortfall, with eight absent periods. This does not measure intake of absent actors or every household member. Both runs paid three actual wage units with zero outstanding and had no collection, held cargo or pantry holdings at closure. Production and consumption did not increase after day one. More open sampling is not the missing mechanism in this specific comparison.

A local short-run reproduction inspected the actual ranked decisions. At tick 2 actor 2 had an eligible grocer checkout (score 1.152) and a separately preferred homeward route (1.6048001088). Merchant-directed travel projected the full conditional checkout/pickup/storage/deposit route; once there, local checkout valued only prospective collection stock and local pickup did not credit the hypothesized homeward arrival. Both policies could prefer leaving empty-handed, then reconsider the richer outbound forecast. This is a structural disparity between decision horizons, not evidence the reference prices or valuation weights should be tuned. The repeated 599 workplace destination offers with zero eligible are a separate scheduling/income question; the current work does not claim to solve it.

## Corrected reference policy

Optional `provisioningContinuation` requires local portable, merchant/storage destination and home destination policies. It retains the old controls and common motivation weights. From a co-located eligible purchase opportunity the projected root moves hypothetical tender to collection stock only. A known storage identity and actor-owned directed route may add conditional pickup limited by current free capacity, route travel charged at its known duration/effort/confidence, conditional home presence at arrival, then deposit. Shared `storageContinuation` derives the same three suffix actions used by the remote merchant forecast. At already-selected actual pickup the remaining two actions also value possible homeward arrival. No new stock, work credit, reservation, forced movement, forced purchase or actual presence is created by the projection. If the local return route is unknown, the immediate checkout opportunity has no invented continuation. Other priorities remain eligible to win.

A checkout's hypothetical pickup quantity is bounded by the projected checkout quantity and current unused portable carrying capacity; actual sellers can assent to fewer lots. The ledger independently verifies route identity, owned storage and direction witnesses, their confidence/duration/effort and choice causes, plus exact root and suffix constraints (including owned-stock and observed-need derived quantities). Actual checkout, pickup, each movement and deposit retain their own admission and causal events. The old default graphs and separately pinned earlier diagnostics are unchanged. A local route closure not yet encountered cannot retroactively alter the perceived path. A future capacity-aware multi-trip plan and geographically feasible obligations remain open.

## Verification and separate sustained comparison

Three targeted daily-town regressions cover selected checkout and pickup with their own conditional continuation, actual later transport and deposit, exact restoration/replay, missing site/route and unseen closure, and forged route/suffix rejection. An additional paired one-day regression compares identical opening towns with the flexible calendar and obligation-aware work-return policy, changing only local continuation parity. The prior 1,283 expected native tests plus four here gives 1,287 expected consolidated, pending owner verification.

Local 24-tick corrected scenario: four settled checkouts, four pickups and four deposits; six lots purchased, six consumed; one fulfilled and five not-started obligations, two lots produced, three wages paid. The unchanged control consumed zero in that same period. This demonstrates the specific corrected continuation, not sustainable food supply, adequate wages, or general schedule calibration.

Run the newly isolated eight-day pair, leaving the negative shopping-window pair reproducible:

```powershell
node historical-simulator/run-r4-autonomy.mjs 8 provisioning-continuation-pair > r4-provisioning-continuation-8.json
```

Compare actual selected local purchases, custody stages, merchant and storage/home trips, food consumed, absent periods and work obligations. Next priority is the remaining work-planning gap: feasible departure slack, conditional pay and subsequent use of earnings at the same decision horizon, without forced attendance, private remote state, or altering wages/prices merely to pass. H9E/H10 remain deferred.
