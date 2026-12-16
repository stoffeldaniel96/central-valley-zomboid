# R4 — conditional return-inclusive work destination planning

This opt-in reference extends remote contracted-work planning after the R4
integrated provisioning and replacement labor-market increments. It does not
change existing default scenarios, appointment calendars, production, payroll,
or employment consequences.

Enable `workReturnForecast:true` with `workDestinations:true` and
`homeDestination:true`. A reachable workplace still forecasts the next
strictly later local shift and its conditional payment, using the existing
agreement and authored job schedule. If the worker has firsthand recognition
of their own residence and a retained directed route from the workplace back
to it, append one hypothetical home-directed travel suffix after payment.
It consumes the route's time and leg effort, uses its observed probability,
and restores the hypothetical home-presence quantity only at its endpoint.
The suffix is optional; a missing route or home identity does not erase the
underlying work opportunity, invent a direct route, or imply actual inability
to return. No objective condition, remote employer availability or cash is
consulted. The same 48-tick bound applies to the complete forecast.

The ordinary ranker can consider a four-stage path (first leg, remaining
outbound legs, shift/payment, potential homecoming). Existing integrated
cargo/merchant profiles retain their six-stage bound. The selected first
edge remains the only actual admission. Shift admission, credited production,
payment, and any later home-directed travel compete and execute independently.
The forecast never schedules a future commute or makes a reservation. Home
presence is a valuation channel, not physical movement or a duty requirement.

The work forecast carries the actual bilateral agreement and the actor's
prior residence and directed navigation observations as causal witnesses.
Historical selected-travel validation checks their earlier ownership,
availability at observation, original travel ticks/effort/probability,
agreement scope, local termination evidence and exact ranked suffix quantities.
It does not establish that the modeled duration and success probabilities are
empirically calibrated, or that the worker has accurately forecast a future
shift or payment. The opt-in policy is pinned via the motivation profile and
search bound. The existing single-market fixture uses illustrative valuation,
authored schedules and opening recognition; it is not universal employment
or physiological behavior.

## Native checks

Three integrated daily-town regressions cover selected workplace travel,
independent conditional pay and return effects, checkpoint parity, missing
home or directed return information, unseen route closure and a home-origin
multi-edge forecast. The explicit low home valuation (0.1) is a test fixture
that allows selected work travel rather than a changed town default.
A fourth regression compares identical opening worlds with the return policy
disabled/enabled, runs one day, verifies structural conservation and replay
under sliced execution, and confirms that the enabled case actually offers
return-inclusive planning. No minimum realized workplace activity is asserted.

The old `provisioning-pair` remains unchanged. A separate paired diagnostic
enables home destinations and identical firsthand home recognition in both
variants, with default home valuation 2 and the return option enabled only
in the second. Run:

```powershell
node historical-simulator/run-r4-autonomy.mjs 8 work-return-pair > r4-work-return-8.json
```

Compare workplace offer eligibility, selected roots, actual travel starts and
arrivals, work/wages, food, effort and cash across the two variants. These
statistics are not matched cohorts and must not be mistaken for a guaranteed
behavior improvement. The eight-day pair has not been executed in this
editing session. Ordinary calendar awareness before a duty, alternative
shopping windows, prospective expenditure of earnings and broader endogenous
labor demand remain open. H9E/H10 and host integration remain deferred.
