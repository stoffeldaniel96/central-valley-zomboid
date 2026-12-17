# R4 — Bounded flexible shopping windows

Owner accepted the preceding obligation-anticipation increment at `9c3cc124`: 1,276/1,276 native tests, optional browser/scale workloads not run. This increment preserves that behavior by default.

## Calendar and execution

A recurring provisioning journey can optionally declare `departureWindowTicks`, an exclusive window length relative to each authored anchor in `departureOffsets` (or the sole periodic anchor). It must be positive, divisible by the existing `stepTicks`, yield at most 64 samples per window, and not overlap the next anchor, including across periods. There is no polling against past recurrences: the next strictly later sample is derived arithmetically from the current period and bounded authored offsets. No catch-up burst or additional pending activation per journey is introduced.

The daily-town option `flexibleShopping` requires `localPurchase`; `shoppingWindowTicks` defaults to four ticks and is limited to six to preserve the existing closest anchor separation. The old offsets, merchant prices, stock, household targets, earnings, effort, and motivation weights are unchanged. The reference cadence is illustrative, not general store business hours or a claim that people can only shop in these windows.

At a sampled opportunity an occupied, absent, unqualified, unaffordable or unmotivated buyer can skip the decision or fail admission. The same provider considers the next sample if still in the window; after the end it advances to the next authored period/anchor. Existing active journey, recovery, delivery, and portable custody rules remain in their actual authority scopes (local delivery shares the original provisioning provider's home-mode cadence). No old activity is interrupted or automatically ended to create shopping access. Each later sample re-evaluates the current need and competes normally with work, rest, travel and cognition. Selection is not a sale; actual co-location, seller eligibility and assent, sufficient stock, titled tender and stock-target constraints remain necessary. Repeated failed attempts are allowed only within the finite sampled windows, not treated as proof of market supply.

A remote known-merchant plan uses the very same next strictly later sample after predicted arrival, not a guaranteed immediate purchase. It does not remotely read shelf or seller presence and cannot reserve resources. The actual local decision remains separate after travel. Existing exact-person commitment and calendar anticipation can weigh work conflicts; no need or obligation forces either shopping or work.

The optional provider checkpoint pins its window calendar and rejects altered policies. Both preview and actual home-mode task execution reject off-window boundaries. The prior default checkpoint profile is unchanged.

## Verification and diagnostic

Six new native tests exercise window arithmetic and validation, a skipped anchor followed by a real local purchase, a fully missed window without catch-up, a remote merchant forecast and actual/absent seller, a separate buyer decision after a real fulfilled shift, and restored policy/forged off-window activation rejection. A seventh compares identical integrated one-day towns with return-inclusive work, employment obligations and anticipation, changing only flexible shopping. It verifies exact budget-sliced checkpoints, structural conservation, historical replay and distinct anchor versus later-window local offers. The expected consolidated count is 1,283; full owner verification is pending.

The prior `provisioning-pair` and `work-return-pair` remain intact. Run the new independently pinned pair:

```powershell
node historical-simulator/run-r4-autonomy.mjs 8 shopping-window-pair > r4-shopping-window-8.json
```

Compare per-actor anchor/inside-window local offers, eligibility and rejection reasons, selected decisions, actual settlements and purchased quantities, fulfilled/missed duty history, work/earnings, physical supplies, food demand and household holdings. More offers are not intrinsically a success metric; failed choices and inaccessible goods are valid observations. The local one-day comparison saw 10 anchor offers in each case and 20 additional inside-window offers in the flexible case, no selected purchases or settlements in either, 1 fulfilled and 5 not-started duties each, 2 lots produced, no food consumed, and 3 wages paid each. Both journals contained 295 events; equal counts do not establish identical event contents. This is preliminary evidence of more opportunities but not demonstrated provisioning improvement. The eight-day run is not yet an accepted result. Next: location-aware schedule slack and prospective expenditure of actual conditional earnings. Preserve realistic scarcity where causally supported; do not force attendance or tune prices to produce a preferred outcome. Standalone HE priority and H9E/H10 deferral remain.
