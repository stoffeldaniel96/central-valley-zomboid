# R4 integrated eight-day diagnostic results

Source: owner-supplied r4-provisioning-8.json, run against the corrected paired reference at 6a4ea5a5. Both cases completed 192 ticks and passed the structural replay and reference scenario assertions, all six conservation checks and sliced/restored checkpoint comparisons. A separate consolidated native test summary was not supplied with the diagnostic. The same opening familiarity and capabilities are used in both cases; home preference is 2 versus 0.5.

| Measure | Default | Moderate |
|---|---:|---:|
| Events | 1113 | 1033 |
| Cognitive decisions / selected | 430 / 295 | 429 / 268 |
| Work flows | 20 | 18 |
| Goods produced | 40 | 36 |
| Lots purchased / picked up / deposited / consumed | 38 / 38 / 38 / 38 | 35 / 35 / 35 / 35 |
| Present food demand / shortfall | 41 / 3 | 41 / 6 |
| Wages paid / outstanding | 65 / 0 | 62 / 0 |
| Household cash opening / ending | 24 / 4 | 24 / 4 |
| Workplace destination offers / eligible / selected | 338 / 0 / 0 | 326 / 0 / 0 |
| Rest completions | 63 | 58 |
| Runtime ms | 60906 | 64286 |
| Reported process RSS MiB | 474 | 533 |

Observed present-household food sufficiency was 92.7% / 85.4%, compared with the earlier ordinary reference's 22/48 (45.8%). That earlier comparison is descriptive, not a controlled capability ablation. Neither new case is a demonstrated sustainable civilization or a nutrition model. There were six household members and 48 possible member-periods under continuous presence, but only 41 present-demand lots in each case. Seven member-periods are outside the present-household demand measure; no inference of eating, relief or starvation is warranted from absence. The default also has two household periods with no consumption/shortfall plan (home-001). All daily snapshots show zero pantry and pending purchase custody; this is sampled stock, not a claim that pantry or custody was empty throughout each day. The stage quantities are aggregate totals, not individually traced purchase cohorts.

Default home-003 accounts for all 3 observed shortfall lots (11/14). Moderate home-003 accounts for 5 (7/12), with home-000 accounting for 1 (12/13). All four purchasing adults work in each case. Work is selected only when co-located: no workplace-directed start or arrival is recorded. Actor 0 works all eight grower shifts in both. At final boundary all purchasing adults are home, with 12/12 effort except moderate actor 3 at 11/12. There are no incomplete cognitive decisions. Merchant stock remains 10 / 8 lots, employer supplier stock 0 / 1, and no wage arrears. Household cash outflows are 85 / 82 (opening cash + paid wages - closing cash); cash is conserved across other parties. This is evidence of a financial-flow imbalance for households, not a proof of persistent exhaustion, absolute food scarcity or infinite-horizon bankruptcy.

## Next increment

1. Preserve both measured scenarios, weights, rates and opening stock as controls. Compare an opt-in work forecast with a separately recognized, actor-known conditional home return; use the existing perceived route provider and independently selected return authority. No wages before work/pay, no speculative home credit, no actual admission from a forecast. Record original/alternative ranked scores and causal sources; do not assume all rejected offers become eligible.
2. Where useful, investigate bounded subsequent use of earned income to satisfy known provisioning needs, separating cash from food and never assuming remote stock, compensation or checkout success. Compare changes separately from return-only valuation.
3. Report full member-period coverage separately from observed present demand, without treating absence or missing plans as a meal or physiological shortfall. Eventually support actual away-from-home consumption and biological need evolution.
4. Report household budget feasibility and income/spending distribution. The reference grower shift pays 3 and two food lots cost at least 4; a two-member household with only that one daily shift cannot cover full food demand at current rates indefinitely. Do not force employment, increase wages, or lower food prices merely to pass a liveness target. A separate explicitly labeled affordability control can distinguish structural resource constraints from decision quality.

The current workplace forecast stops at conditional cash after a shift/pay boundary, whereas a merchant forecast can include return and deposit. This is a concrete architectural asymmetry, not yet an isolated causal explanation for all workplace rejections. Lower home preference alone did not resolve any of those rejections and worsened observed aggregate food sufficiency in this pair. Next native changes should target forecast completeness and evidence, not arbitrary preference calibration. H9E/H10 remain deferred.
