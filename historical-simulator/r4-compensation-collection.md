# R4: Situated recognized-compensation collection

## Baseline and causal investigation

The starting tree was `e1e8822c` on `historical-simulator` (the single remote commit was fast-forwarded; all existing untracked work was preserved). The preceding readiness experiment raised earned compensation from 47 to 89 and fulfilled shifts from 13 to 24, while realized payment fell from 41 to 19 and food consumption fell from 27 to 19.

An independent trace of the readiness-enabled eight-day history reconstructed every scheduled payroll attempt. Of 24 credited work flows, 60 payroll attempts executed inside the 192-tick horizon: 5 settled and 55 failed. All 55 failures were location failures: the worker was not co-located with the debtor employer at the payroll attempt. In 54 of the 55, a previously selected `activity.destination-travel.v1` homeward leg completed at the exact payroll tick, at priority 4 (destination finish) before payroll priority 6, moving the worker from `market` to home first. The remaining failed attempt found the worker already at home. The debtor account had positive cash at every one of the 55 failed attempts (the pay provider's recorded balance query was positive in all 55; final employer balances were also positive). Accounts were eligible, and no acceptance, duplication or liquidity failure occurred in this sample. Failed attempts were retried at `issuedAt + payDelay + 24*(attempt-1)` up to four times, but workers were at home at those clocks too.

The confirmed actor-2 example at tick 56 is one instance of this common mechanism, not a separate case. Existing payroll is correctly not an actor decision: payroll attempts payment when co-located; it cannot move the worker. The missing mechanism was that a worker who had already earned recognized compensation had no independently valued option to remain at the payment location through a scheduled payment attempt.

## Optional policy

`paymentCollection` requires the existing optional readiness chain (`workReadiness`, remote earnings and route-aware obligations) and is off by default. It is pinned in the daily-town motivation identity, the plan-verification profile (`work-readiness-collection`) and the new provider's checkpoint state. The control scenario retains the exact previous readiness-enabled policy and identity.

- **Earning, recognition and obligation.** The employment provider reports an actual credited production flow through an optional `onCredited` observer, together with the actor-owned shift-start or commute-arrival witness from that flow. The collection provider validates the full recognition payload, witness event ownership/region and schedule through `prepareCredit` before the authoritative production mutation, then stores only actual credits. Credits are indexed by actor and contract (avoiding contract-by-credit scans), have no arbitrary per-job or total cap, and schedule only the next aligned payment boundary rather than expanding the contract horizon or per-job task list. Recognition is retired when its obligation settles or its final retry boundary passes; authoritative obligations always remain in the ledger independently. `loadState` validates the profile, contract schedule, work-flow witness and cause witness, while a generic scheduler `loaded` hook verifies that every restored credit has exactly the expected pending boundary/cleanup task and rejects tampered or missing tasks. No recognition exists before the credited work flow; manually assigned or foreign work does not qualify.
- **Payment opportunity.** Candidate ticks are derived from actual credits and the employment schedule (`workAt + payDelay + retryEvery*(attempt-1) - 1`). At that tick, an eligible actor who is actually at the contracted workplace region may receive one bounded, one-tick stationary opportunity (`employment.compensation-wait-start.v1` / `...-finish.v1`). One opportunity per actor and tick aggregates only that actor's recognized, still-outstanding obligations whose next payment attempt is the following tick. No employer balance, remote condition or future outcome is read for ranking. The opportunity graph has a separate conditional receipt and optional home leg; no scenario end time gates the actor's projection.
- **Ordinary competition and temporal semantics.** The opportunity has weight 1 and competes in the same individual ranking as homeward travel, rest, provisioning and work. It consumes only one tick of time and never recovers effort, reserves work, or guarantees attendance. When the opportunity is not selected, another activity legitimately wins and no wait occurs. The wait commitment spans the scheduled payment boundary through priority 7: priority 6 payroll executes while the actor is present, then the finish activation releases the commitment after payroll. Thus same-tick admission respects the held commitment, and the projected home leg remains conditional on actual receipt. Payment-attempt and opportunity outcomes are recorded as ordinary actor-owned assessment events (`employment.compensation-outcome.v1`) with explicit categories including `settled`, `partial-settlement`, `voluntary-departure`, `external-displacement`, `incompatible-commitment`, `counterparty-absent`, `insufficient-liquidity`, `failed-economic-settlement`, ineligibility and non-co-location. A completed presence interval records `outcome: "presence-completed"` in its evidence; displacement is recorded explicitly instead of being inferred from a missing finish event.
- **Conditional projection.** The ranking graph projects a separate follow-up receipt with the outstanding amount at 8,000 bps (the same illustrative pay-success convention already used by readiness), plus, when the actor already knows a directed home route and is still an adult member of the authoritative household at that residence, a separate conditional home leg after that receipt. The whole optional route shape (types, positive ticks/effort, success range, nodes, edges and causes) is validated before attachment, and a malformed or unavailable continuation is omitted rather than suppressing the opportunity. The stay root itself never contains cash and the plan verifier reconstructs the exact obligations, schedule, causes, actor decision-location event, authoritative household destination, route witness and action chain; tampering is rejected. Receipt remains conditional on actual debtor presence, acceptance and ledger settlement.
- **Failure atomicity.** Recognition capacity and witness validation happen before `commitResourceFlow`; if preflight rejects, no production flow, obligation or pay task exists. Authoritative continuation (local commitment release, commute return or next work task) is scheduled even if an optional post-commit observer throws, so a failed recognition observation cannot strand the worker or leave the continuation inconsistent.
- **Authority separation.** Selection records only an assessment; the existing payroll provider still initiates the scheduled attempt at priority 6 and the economic ledger still checks accounts, eligibility, acceptance, method and custody. Moving the debtor away makes the attempt fail and leaves the obligation outstanding even after a completed wait interval. Outcome assessments are retrospection over authoritative events and never settle, reserve or alter debt.

Rejected alternatives included remote or guaranteed settlement, forced waiting or home return, changing wages, weights, prices or retry schedules, and adding a second payroll authority. None was needed once the actual location timing was measured.

## Temporary policy coupling and future direction

`paymentCollection` remains explicitly coupled to the existing optional readiness chain and `strandedReturns` (validated in `townDailyLife` with a specific policy error). This is deliberate for the current increment: the collection projection shares readiness's directed home-route witnesses and relies on the home metric only when a conditional home leg is present. It is temporary scaffolding rather than the target composition. Future increments should replace the long prerequisite chain with capability-based policy composition (an actor can recognize, value and pursue an obligation only when the required observation/navigation capabilities and authorities are present), and should generalize the payment-attempt outcome assessment and rolling schedule lifecycle into reusable temporal/appointment machinery when a second concrete application exists. The existing HE authorities—obligations, commitments, activity competition, destination travel, storage continuation and the checkpoint codec—are preserved; no generic appointment abstraction was extracted during this first application.

## Focused verification

`historical-simulator/compensation-collection.hardening.test.mjs` now has 14 native tests covering lazy rolling schedules without arbitrary caps, lifecycle retirement, aligned boundary rescheduling after late recognition, partial-settlement reconstruction, 40 aligned obligations, malformed/throwing continuation omission, wrong-location verifier rejection, incompatible-commitment outcome recording, finish-validation commitment release, the explicit `strandedReturns` policy dependency, exact restoration beyond the original eight-day horizon, in-flight wait restoration, tampered checkpoint task rejection, and displacement/failed-settlement distinction. `r4-autonomy.test.mjs` has 14 tests including the matched pair, in-flight restoration, competing wins, tampering, pre-recognition exclusion and failed-settlement negative control; `activation.test.mjs` exercises rule-indexed explicit-task discovery and the restore validation hook (18 custom assertions); `settlement.test.mjs` adds preflight failure, post-commit observer failure and observable payroll refusal/attempt tests.

Full native suite (`node --test *.test.mjs`): 1,323 tests, 1,320 passed, 3 failed — all three failures are the known environment `cogr-corpus-sync.node.test.mjs` `spawnSync git EPERM` fixture errors unrelated to this change; no simulation test failed.

## Matched eight-day pair result

Command: `node historical-simulator/run-r4-autonomy.mjs 8 payment-collection-pair` (local Windows, Node v26.4.0). Both histories passed every daily conservation, exact reconstruction and final audit gate. The control exactly reproduces the previous readiness-enabled metrics (earned 89, paid 19, outstanding 70, produced 48, consumed 19; readiness offered 80, selected 67).

| Metric | Collection disabled (control) | Collection enabled |
| --- | ---: | ---: |
| Fulfilled duties (of 48) | 24 | 20 |
| Work flows / production | 24 / 48 | 20 / 40 |
| Food consumed | 19 | 36 |
| Earned wages | 89 | 73 |
| Paid wages | 19 | 69 |
| Outstanding wages | 70 | 4 |
| Decision choices / selected | 563 / 301 | 575 / 353 |
| Rest completions | 56 | 56 |
| Readiness offers / selected | 80 / 67 | 17 / 16 |
| Collection offers / eligible | 0 / 0 | 11 / 11 |
| Collection selected / not selected | 0 / 0 | 9 / 2 |
| Collection waits started / finished | 0 / 0 | 9 / 9 |
| Recorded outcomes | none | 19 settled, 11 incompatible-commitment, 3 parties-not-co-located |
| Journal events | 1,292 | 1,448 |
| Elapsed local wall time | 45.5 s | 34.6 s |

Settlement improved substantially: realized payment rose from 19 to 69 and outstanding compensation fell from 70 to 4 while earned compensation stayed close (73 versus 89). The enabled history completed somewhat fewer shifts and produced less, and consumed more food (36 versus 19); this is a real trade-off of spending time on collection and changed downstream paths, not an unconditional economic improvement. Two of eleven collection offers were declined in favor of competing activities, and four units remained genuinely unpaid at close.

## Scaling and extended-horizon verification

A diagnostic probe over increasing population and duration (collection enabled, eight households allowed by the workload) produced:

| Workload | Advance wall time | Events | Pending collection tasks | Retained credits | Checkpoint bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 8 days, 4 households | 14.3 s | 1,448 | 3 | 3 | 29.3 MB |
| 8 days, 8 households | 45.5 s | 2,913 | 7 | 7 | 60.2 MB |
| 28 days, 4 households | 67.4 s | 5,096 | 2 | 2 | 104.2 MB |
| 8-day horizon, restore at 180, continue to 240 | 17.4 s | 1,652 | 1 | 1 | 36.8 MB |

The last row continues 48 ticks beyond the original 192-tick experiment horizon and restores to an exactly equal checkpoint; it is also covered as a native regression. The scaling probe is a diagnostic (local wall clock, concurrent machine state not controlled), not a formal performance benchmark.

## Limitations and next increment

This increment only offers collection when the actor is already at the contracted workplace at the tick before a payment attempt (including retries that align with later work occurrences). It does not yet offer return travel from home or elsewhere to a known payment location, multi-tick waiting, compatible activities specifically valued for awaiting payment (ordinary rest can still win and happen to preserve co-location), partial payment valuation, or learned estimates of employer liquidity/reliability. Payment-attempt outcomes are recorded for recognized credits; unrecognized or already-retired credits are not observed. The plan verifier proves each offered obligation's schedule, witness, amount and graph but does not independently reconstruct every historical credit that an offer might have omitted; the provider itself always includes all eligible recognized obligations. Dynamic replacement jobs can register into the provider, but their schedules inherit the same assumptions. Next: extend recognized-outstanding collection to an independently ranked return-to-payment-location journey and compatible waiting activities, preserving the same conditional settlement and replay checks.
