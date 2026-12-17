# R4 — bounded geographic obligation slack

## Motivation and scope

The owner-supplied eight-day provisioning continuation pair passed structural
checks and exact replay. It demonstrated 22 food lots consumed versus zero,
24 units of production versus two, and 12 of 48 duties fulfilled versus one.
Wages paid were 43 versus three. The corrected case still reported persistent
present-household food shortfall, and 545 workplace-directed offers were
ineligible (480 no demonstrated delayed improvement, 65 insufficient opening
resource). These are experimental reference-town results, not an acceptance
of general economic self-sustenance or calibration.

The preceding time-only calendar treats any hypothetical action ending at a
shift start as nonconflicting. That is insufficient if it leaves a resident
away from work with no time to get there. Enable `routeAwareObligations` with
`obligationAnticipation` and `workDestinations` to distinguish known departure
slack from simple occupied time. Earlier policies remain unchanged.

## Decision contract

The optional version 2 calendar extends each own agreement window with its
workplace region and a bounded map of perceived directed travel durations.
The adapter derives those durations from the decision's already-recorded
actor-owned route offers, including complete known destination paths and
conditional return/storage routes. It uses the shortest route through that
small offered path set, not the global physical graph, unseen connections,
remote presence, or inferred reverse edges. An unrepresented route remains
unknown, not zero-duration or impossible. The calendar records the opening
region and hypothetical arrival endpoints on the corresponding action IDs.

Each explored branch tracks its projected position and resolved agreements
independently, without writing location or opportunity into physical state.
A known route whose travel time no longer leaves a strictly early arrival
loses that appointment opportunity, as does an activity crossing the start.
A movement ending exactly at the local shift start is too late in this
reference (employment admission precedes destination movement); release
already at the workplace remains the previous neutral temporal convention.
Explicitly bound compatible work covering its due boundary can fulfill the
opportunity, but a previously lost window cannot be restored by a later
hypothetical suffix. Distinct agreements remain separate. The same calendar
affects cognitive alternatives sharing the physical choice graph.

This is an opt-in planning estimate. The actual route, acquisition, shift,
work, payroll and return still execute independently and may fail. No
reservation, guaranteed attendance, forced activity, new resource,
changed motivation weight, wage or actual remembered future outcome is
introduced. Replay rebuilds the same calendar from the recorded offers and
historical agreement frontier. Existing actor-owned causes supply the route
witnesses; checkpoint policy distinguishes both versions.

## Evidence and next steps

Four new ranker tests and two adapter tests cover lost lead time, unknown
routes, strict same-tick arrival, stationary release, prospective work,
single resolution, invalid bindings, multi-edge direction and exploratory
uncertainty. A paired one-day integration regression verifies identical
opening reality, pinned policy, sliced execution and historical replay after
restoration. Both variants consumed six lots, produced two units, paid
three wages, fulfilled one duty, and offered 95 entirely ineligible workplace
journeys in the first day: the planning extension is structurally useful
but has not yet repaired the work bottleneck.

Run the isolated sustained comparison on the corrected provisioning baseline:

```powershell
node historical-simulator/run-r4-autonomy.mjs 8 route-slack-pair > r4-route-slack-8.json
```

The eight-day route-slack pair remains to be measured. Next extend the
conditional utility of earned compensation to actual affordable provisioning
and other actor-recognized uses, with independent local purchase and work
admission. Broader learned route recall outside the available offers,
flexible commitments, richer scheduling, endogenous labor demand and
empirical valuation remain separate. H9E/H10 and Zomboid/Knox integration
remain deferred.

### Same-opening diagnostic

The route-slack comparison also reports a bounded sample and per-kind counts
of score and eligibility changes. For each recorded geographic calendar
decision, compare its actual ranking with the same historical opening,
resources, motivational forces, action graph and limits, replacing only the
geographic calendar with its temporal version. The counterfactual is read-only,
not a simulated alternate history or an adjustment to actual consequences.
A day-one run compared 75 decisions and 293 candidates: 19 scores changed,
15 cognitive alternatives lost eligibility, none gained eligibility, and
the selected root never changed. Workplace candidates remained ineligible
in both rankings. This helps separate geographic evaluation from the distinct
remaining prospective-income problem.

Local Node v24.24.0 validation: the consolidated 1,294-test native suite
passed without failures or skips for the geographic-calendar increment. The
additional counterfactual regression and updated paired integration test
also passed separately (1,295 expected consolidated at the follow-up).
An uninterrupted eight-day smoke run of the enabled scenario conserved all
six summary invariants at every daily boundary: 23 food lots consumed, 22
produced, 40 wages paid, and 11/48 duties fulfilled. This is not the complete
paired/sliced historical-replay workload. Compared to the earlier
owner-supplied corrected provisioning baseline (22, 24, 43, 12), it is not
an employment improvement. Keep the isolated sustained comparison and
prospective earnings-use planning as the next steps.
